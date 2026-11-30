'use strict';
// Input pixels remain in this worker; only model and runtime files are downloaded.
const MODELS = Object.freeze({
  ormbg: { kind:'transformers', repo:'onnx-community/ormbg-ONNX', dtype:'q8', size:'44 MB' },
  birefnet: { kind:'onnx', url:'https://huggingface.co/onnx-community/BiRefNet_lite-ONNX/resolve/main/onnx/model.onnx', resolution:1024, size:'224 MB', mean:[0.485,0.456,0.406], std:[0.229,0.224,0.225], unitScale:true, sigmoid:true },
  isnet: { kind:'onnx', url:'https://huggingface.co/skillsafe-ai/isnet-general-use/resolve/main/isnet-general-use.onnx', resolution:1024, size:'179 MB', mean:[0.5,0.5,0.5], std:[1,1,1] },
  u2net: { kind:'onnx', url:'https://huggingface.co/skillsafe-ai/u2net/resolve/main/u2net.onnx', resolution:320, size:'176 MB', mean:[0.485,0.456,0.406], std:[0.229,0.224,0.225] },
  u2netp: { kind:'onnx', url:'https://huggingface.co/skillsafe-ai/u2netp/resolve/main/u2netp.onnx', resolution:320, size:'4.6 MB', mean:[0.485,0.456,0.406], std:[0.229,0.224,0.225] }
});
const modelCache = new Map();
let ortPromise, storePromise;
async function getStore(){if(!storePromise)storePromise=import('./background-model-store.js?v=1').then(()=>self.AbkBackgroundModels);return storePromise}
async function getModel(id, preparing=false) {
  if (!MODELS[id]) throw Error('Unknown background-removal model.');
  const store=await getStore();
  if(!(preparing?await store.hasFiles(id):await store.isReady(id)))throw Error('Model is not downloaded. Download it first.');
  if (!modelCache.has(id)) {
    const config=MODELS[id];
    const promise=(async()=>{
      if(config.kind==='transformers'){
        const {pipeline,env}=await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1');
        env.useCustomCache=true;env.useBrowserCache=false;env.customCache=await caches.open(store.cacheName);
        env.allowLocalModels=true;env.allowRemoteModels=false;
        const segmenter=await pipeline('background-removal',config.repo,{device:'wasm',dtype:config.dtype,local_files_only:true,progress_callback:progress=>{
          if(progress.status==='progress'&&Number.isFinite(progress.progress))self.postMessage({type:'progress',value:Math.max(0,Math.min(100,Math.round(progress.progress)))});
          else if(progress.status==='ready')self.postMessage({type:'ready'});
        }});
        return {kind:'transformers',segmenter};
      }
      if(!ortPromise)ortPromise=import('https://cdn.jsdelivr.net/npm/onnxruntime-web@1.21.0/dist/ort.min.mjs');
      const ort=await ortPromise;ort.env.wasm.numThreads=1;ort.env.wasm.wasmPaths='https://cdn.jsdelivr.net/npm/onnxruntime-web@1.21.0/dist/';
      const response=await store.read(id,config.url);
      const bytes=await response.arrayBuffer();
      const session=await ort.InferenceSession.create(bytes,{executionProviders:['wasm']});
      self.postMessage({type:'ready'});
      return {kind:'onnx',ort,session,config};
    })().catch(error=>{modelCache.delete(id);throw error});
    modelCache.set(id,promise);
  }
  return modelCache.get(id);
}
async function runOnnx(model,src) {
  if(typeof OffscreenCanvas==='undefined'||typeof createImageBitmap!=='function')throw Error('This browser does not support image processing in a worker.');
  const response=await fetch(src);if(!response.ok)throw Error('Could not read input image.');
  const bitmap=await createImageBitmap(await response.blob());
  try {
    const {width,height}=bitmap;
    if(!width||!height||width*height>50000000)throw Error('Image is too large.');
    const size=model.config.resolution, canvas=new OffscreenCanvas(size,size),context=canvas.getContext('2d',{willReadFrequently:true});
    context.fillStyle='#fff';context.fillRect(0,0,size,size);context.drawImage(bitmap,0,0,size,size);
    const input=context.getImageData(0,0,size,size).data,plane=size*size,data=new Float32Array(plane*3);
    let max=0;for(let i=0;i<input.length;i+=4)max=Math.max(max,input[i],input[i+1],input[i+2]);max=model.config.unitScale?255:Math.max(max,1);
    for(let i=0;i<plane;i++)for(let c=0;c<3;c++)data[c*plane+i]=(input[i*4+c]/max-model.config.mean[c])/model.config.std[c];
    const tensors=await model.session.run({[model.session.inputNames[0]]:new model.ort.Tensor('float32',data,[1,3,size,size])});
    const prediction=tensors[model.session.outputNames[0]],mask=prediction?.data;
    if(!mask||mask.length!==plane)throw Error('Model returned an unsupported mask.');
    let min=Infinity,highest=-Infinity;for(const value of mask){min=Math.min(min,value);highest=Math.max(highest,value)}
    if(!Number.isFinite(min)||!Number.isFinite(highest)||(!model.config.sigmoid&&highest-min<1e-8))throw Error('Model returned an empty mask.');
    const pixels=context.createImageData(size,size);for(let i=0;i<plane;i++){const probability=model.config.sigmoid?1/(1+Math.exp(-mask[i])):(mask[i]-min)/(highest-min);const value=Math.max(0,Math.min(255,Math.round(probability*255)));pixels.data[i*4]=pixels.data[i*4+1]=pixels.data[i*4+2]=value;pixels.data[i*4+3]=255}
    context.putImageData(pixels,0,0);
    const output=new OffscreenCanvas(width,height),out=output.getContext('2d',{willReadFrequently:true});
    out.drawImage(bitmap,0,0);const rgba=out.getImageData(0,0,width,height);
    const resized=new OffscreenCanvas(width,height),resizedCtx=resized.getContext('2d',{willReadFrequently:true});resizedCtx.drawImage(canvas,0,0,width,height);
    const alpha=resizedCtx.getImageData(0,0,width,height).data;
    for(let i=0;i<rgba.data.length;i+=4)rgba.data[i+3]=Math.round(rgba.data[i+3]*alpha[i]/255);
    return {width,height,pixels:rgba.data.buffer};
  } finally {bitmap.close()}
}
self.onmessage=async event=>{
  if(!['prepare','remove'].includes(event.data?.type))return;
  try{
    const id=event.data.model||'ormbg',config=MODELS[id];if(!config)throw Error('Unknown background-removal model.');
    const preparing=event.data.type==='prepare';
    self.postMessage({type:'status',message:preparing?'Checking model…':'Loading downloaded model…'});
    const model=await getModel(id,preparing);
    if(preparing){self.postMessage({type:'prepared',model:id});return}
    self.postMessage({type:'status',message:'Removing background on your device…'});
    let result;
    if(model.kind==='onnx')result=await runOnnx(model,event.data.src);
    else{const output=await model.segmenter(event.data.src),image=output?.[0];if(!image||image.channels!==4||!image.width||!image.height)throw Error('The model returned an unsupported image.');result={width:image.width,height:image.height,pixels:new Uint8ClampedArray(image.data).buffer}}
    self.postMessage({type:'result',...result},[result.pixels]);
  }catch(error){self.postMessage({type:'error',message:error?.message||'Background removal failed.'})}
};

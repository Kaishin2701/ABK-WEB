const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../tools/abk-image/abk-background-worker.js'), 'utf8');
const messages = [];
let bitmapClosed = false, capturedTensor;
class Canvas {
  constructor(width,height){this.width=width;this.height=height}
  getContext(){
    const {width,height}=this;
    return {
      fillRect(){},drawImage(){},putImageData(){},
      getImageData(){const data=new Uint8ClampedArray(width*height*4);for(let i=0;i<data.length;i+=4){data[i]=data[i+1]=data[i+2]=255;data[i+3]=128}return {data}},
      createImageData(w,h){return {data:new Uint8ClampedArray(w*h*4)}}
    };
  }
}
const context={
  self:{postMessage:m=>messages.push(m)},OffscreenCanvas:Canvas,Uint8ClampedArray,Float32Array,Map,Object,Math,Number,Error,
  fetch:async()=>({ok:true,blob:async()=>({})}),
  createImageBitmap:async()=>({width:2,height:2,close(){bitmapClosed=true}})
};
vm.createContext(context);
const testSource=source.replace("async function getStore(){if(!storePromise)storePromise=import('./background-model-store.js?v=1').then(()=>self.AbkBackgroundModels);return storePromise}","async function getStore(){return self.testStore}");
assert.notEqual(testSource,source);
vm.runInContext(testSource+'\nthis.modelConfig=MODELS;this.runTest=runOnnx;this.prime=(id,value)=>modelCache.set(id,Promise.resolve(value));',context);
async function run(){
  assert.deepEqual(Object.keys(context.modelConfig),['ormbg','birefnet','isnet','u2net','u2netp']);
  for(const id of ['birefnet','isnet','u2net','u2netp']){
    const config=context.modelConfig[id], size=config.resolution;
    const mask=new Float32Array(size*size);mask.fill(.5);mask[0]=0;mask[1]=1;
    const model={config,ort:{Tensor:class {constructor(type,data,dims){capturedTensor={type,data,dims}}}},
      session:{inputNames:['input'],outputNames:['output'],run:async()=>({output:{data:mask}})}};
    bitmapClosed=false;
    const result=await context.runTest(model,'data:image/png;base64,example');
    assert.equal(result.width,2);assert.equal(result.height,2);
    assert.equal(result.pixels.byteLength,16);assert.equal(bitmapClosed,true);
    assert.equal(capturedTensor.dims.join(','),'1,3,'+size+','+size);
    assert.ok(Number.isFinite(capturedTensor.data[0]));
  }
  await context.self.onmessage({data:{type:'remove',model:'unknown',src:'data:'}});
  assert.match(messages.at(-1).message,/Unknown/);
  let executions=0;
  context.self.testStore={hasFiles:async()=>true,isReady:async()=>false};
  context.prime('ormbg',{kind:'transformers',segmenter:async()=>{executions++;return [{width:1,height:1,channels:4,data:new Uint8ClampedArray(4)}]}});
  await context.self.onmessage({data:{type:'prepare',model:'ormbg'}});
  assert.equal(messages.at(-1).type,'prepared');assert.equal(executions,0);
  await context.self.onmessage({data:{type:'remove',model:'ormbg',src:'data:'}});
  assert.match(messages.at(-1).message,/not downloaded/);assert.equal(executions,0);
  context.self.testStore.isReady=async()=>true;
  await context.self.onmessage({data:{type:'remove',model:'ormbg',src:'data:'}});
  assert.equal(messages.at(-1).type,'result');assert.equal(executions,1);
  console.log('ABK Image model registry and ONNX pipeline mock tests passed.');
}
run().catch(error=>{console.error(error);process.exitCode=1});

(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.AbkBackgroundModels = api;
})(globalThis, function () {
  'use strict';
  const CACHE_NAME = 'abk-image-background-models-v1';
  const base = 'https://huggingface.co/onnx-community/ormbg-ONNX/resolve/main/';
  const models = Object.freeze({
    ormbg: { label:'ORMBG', size:'44 MB', files:[base+'config.json',base+'preprocessor_config.json',base+'onnx/model_quantized.onnx'] },
    birefnet: { label:'BiRefNet Lite', size:'224 MB', files:['https://huggingface.co/onnx-community/BiRefNet_lite-ONNX/resolve/main/onnx/model.onnx'] },
    isnet: { label:'IS-Net General', size:'179 MB', files:['https://huggingface.co/skillsafe-ai/isnet-general-use/resolve/main/isnet-general-use.onnx'] },
    u2net: { label:'U²-Net', size:'176 MB', files:['https://huggingface.co/skillsafe-ai/u2net/resolve/main/u2net.onnx'] },
    u2netp: { label:'U²-NetP', size:'4.6 MB', files:['https://huggingface.co/skillsafe-ai/u2netp/resolve/main/u2netp.onnx'] }
  });
  function config(id) { if(!Object.hasOwn(models,id))throw Error('Unknown model.');return models[id] }
  function marker(id) { return new URL('./__abk_background_model_ready__/'+encodeURIComponent(id),globalThis.location.href).href }
  async function cache() { if(!globalThis.caches)throw Error('Model storage is unavailable in this browser or preview.');return caches.open(CACHE_NAME) }
  async function hasFiles(id) {
    const c=await cache();for(const url of config(id).files)if(!await c.match(url))return false;return true;
  }
  async function isReady(id) {
    config(id);const c=await cache();return !!await c.match(marker(id)) && await hasFiles(id);
  }
  async function download(id,{signal,onStatus}={}) {
    const spec=config(id),c=await cache();
    await c.delete(marker(id));
    for(const [index,url] of spec.files.entries()){
      if(signal?.aborted)throw new DOMException('Cancelled','AbortError');
      onStatus?.('Downloading '+spec.label+' ('+(index+1)+'/'+spec.files.length+')…');
      if(await c.match(url))continue;
      const response=await fetch(url,{signal});
      if(!response.ok||response.type==='opaque')throw Error('Model download failed ('+response.status+').');
      await c.put(url,response);
    }
    if(!await hasFiles(id))throw Error('Model files were not saved. Check browser storage.');
  }
  async function markReady(id) {
    if(!await hasFiles(id))throw Error('Model files are missing. Download again.');
    const c=await cache();await c.put(marker(id),new Response('ready'));
  }
  async function read(id,url) {
    if(!config(id).files.includes(url))throw Error('Invalid model file.');
    const c=await cache(),response=await c.match(url);
    if(!response)throw Error('Model files are missing. Download again.');
    return response;
  }
  return {models,cacheName:CACHE_NAME,hasFiles,isReady,download,markReady,read};
});

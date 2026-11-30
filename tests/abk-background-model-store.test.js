const assert=require('node:assert/strict');
globalThis.location={href:'https://example.test/tools/abk-image/index.html'};
const records=new Map();let fetches=0,fail=false;
const cache={
  async match(url){return records.has(String(url))?records.get(String(url)).clone():undefined},
  async put(url,response){records.set(String(url),response.clone())},
  async delete(url){return records.delete(String(url))}
};
globalThis.caches={open:async()=>cache};
globalThis.fetch=async()=>{fetches++;return new Response(fail?'failed':'model',{status:fail?500:200})};
const store=require('../tools/abk-image/background-model-store.js');
async function run(){
  assert.equal(await store.isReady('u2netp'),false);
  await store.download('u2netp');
  assert.equal(fetches,1);assert.equal(await store.hasFiles('u2netp'),true);
  assert.equal(await store.isReady('u2netp'),false);
  await store.markReady('u2netp');assert.equal(await store.isReady('u2netp'),true);
  await store.download('u2netp');assert.equal(fetches,1);
  assert.equal(await store.isReady('u2netp'),false);
  await store.markReady('u2netp');
  records.delete(store.models.u2netp.files[0]);assert.equal(await store.isReady('u2netp'),false);
  await assert.rejects(()=>store.markReady('u2netp'),/missing/);
  fail=true;await assert.rejects(()=>store.download('u2netp'),/download failed/);
  assert.equal(await store.isReady('u2netp'),false);
  await assert.rejects(()=>store.isReady('missing'),/Unknown/);
  const controller=new AbortController();controller.abort();
  await assert.rejects(()=>store.download('isnet',{signal:controller.signal}),/Cancelled/);
  console.log('ABK Image model download and cache checks passed.');
}
run().catch(error=>{console.error(error);process.exitCode=1});

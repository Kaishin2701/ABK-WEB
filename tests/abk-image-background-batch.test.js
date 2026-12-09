const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../tools/abk-image/abk-image-app.js'), 'utf8');
const start = source.indexOf("  const batchDialog=$('backgroundBatchDialog')");
const end = source.indexOf("  $('removeBg').onclick=", start);
assert.ok(start >= 0 && end > start);
const applyStart = source.indexOf('  function applyRemovedBackground(');
const applyEnd = source.indexOf('  function openBackgroundCleanup(', applyStart);
assert.ok(applyStart >= 0 && applyEnd > applyStart);
const block = source.slice(applyStart, applyEnd) + source.slice(start, end);

function createHarness() {
  const elements = {};
  for (const id of ['backgroundBatchDialog','bgBatchList','bgBatchStatus','bgBatchProgress','bgBatchCancel','bgBatchConcurrency','bgBatchSelectAll','bgBatchSelectNone','bgBatchStart','bgBatchApply']) {
    elements[id] = { value: '', disabled: false, hidden: false, textContent: '', addEventListener(){}, reportValidity(){return true}, close(){} };
  }
  elements.bgBatchConcurrency.value = '2';
  let active = 0, peak = 0, workers = 0, requestedModels = [];
  class FakeWorker {
    constructor(){ workers++; this.terminated = false; }
    postMessage({src,model}){
      requestedModels.push(model);
      active++; peak = Math.max(peak, active);
      setTimeout(() => {
        active--;
        if (this.terminated) return;
        if (src === 'fail') this.onmessage({data:{type:'error',message:'test failure'}});
        else this.onmessage({data:{type:'result',width:1,height:1,pixels:new ArrayBuffer(4)}});
      }, 5);
    }
    terminate(){ this.terminated = true; }
  }
  const context = {
    $: id => elements[id], Worker: FakeWorker, ArrayBuffer, Uint8ClampedArray, Promise, Number, Error, Set, JSON, Math,
    ImageData: class {}, document: { createElement: () => ({ width:0,height:0,getContext:()=>({putImageData(){}}),toDataURL:()=> 'data:image/png;base64,result' }) },
    batch: { busy:false, pages:[] }, storePage(){}, loadImage:async()=>({}), render(){}, notify(){}, button(){},
  };
  vm.createContext(context);
  vm.runInContext(block + '\nthis.setJob = job => { backgroundBatch=job }; this.getJob=()=>backgroundBatch;', context);
  return { context, elements, stats:()=>({active,peak,workers,requestedModels}) };
}
function entry(source){
  return {source,checkbox:{checked:true,disabled:false},thumbnail:{},status:{},result:null};
}
async function run(){
  let h = createHarness(), entries = [entry('one'),entry('fail'),entry('three')];
  h.context.setJob({entries,workers:new Set(),running:false,cancelled:false,model:'isnet'});
  await h.elements.bgBatchStart.onclick();
  assert.equal(h.stats().peak,2);
  assert.ok(h.stats().requestedModels.every(model=>model==='isnet'));
  assert.equal(h.elements.bgBatchProgress.value,3);
  assert.equal(entries.filter(item=>item.result).length,2);
  assert.match(entries[1].status.textContent,/Failed/);
  assert.equal(h.elements.bgBatchApply.disabled,false);
  assert.equal(h.context.batch.busy,false);

  h = createHarness();h.elements.bgBatchConcurrency.value='1';
  entries=[entry('one'),entry('two')];entries[1].checkbox.checked=false;
  h.context.setJob({entries,workers:new Set(),running:false,cancelled:false});
  await h.elements.bgBatchStart.onclick();
  assert.equal(h.stats().peak,1);
  assert.equal(entries[1].result,null);
  assert.equal(h.elements.bgBatchProgress.value,1);

  h = createHarness();h.elements.bgBatchConcurrency.value='5';
  entries=Array.from({length:6},(_,i)=>entry('image'+i));
  h.context.setJob({entries,workers:new Set(),running:false,cancelled:false});
  await h.elements.bgBatchStart.onclick();
  assert.equal(h.stats().peak,5);
  assert.equal(entries.filter(item=>item.result).length,6);

  h = createHarness();h.elements.bgBatchConcurrency.value='6';
  entries=[entry('one')];
  h.context.setJob({entries,workers:new Set(),running:false,cancelled:false});
  await h.elements.bgBatchStart.onclick();
  assert.match(h.elements.bgBatchStatus.textContent,/between 1 and 5/);
  assert.equal(h.stats().workers,0);

  h = createHarness();entries=[entry('one'),entry('two'),entry('three')];
  h.context.setJob({entries,workers:new Set(),running:false,cancelled:false});
  const pending=h.elements.bgBatchStart.onclick();
  vm.runInContext('stopBackgroundBatch()',h.context);
  await pending;
  assert.equal(h.context.batch.busy,false);
  assert.equal(entries.filter(item=>item.result).length,0);

  h = createHarness();
  const first={src:'one',locked:false},second={src:'two',locked:false};
  const page={layers:[first,second],undo:[],redo:['old']};
  h.context.batch.pages=[page];
  entries=[{page,layer:first,source:'one',result:'new-one'},{page,layer:second,source:'two',result:'new-two'}];
  h.context.setJob({entries,workers:new Set(),running:false,cancelled:false});
  await h.elements.bgBatchApply.onclick();
  assert.equal(first.src,'new-one');
  assert.equal(first.originalSrc,'one');
  assert.equal(first.backgroundRemoved,true);
  assert.equal(second.src,'new-two');
  assert.equal(second.backgroundRemoved,true);
  assert.equal(page.undo.length,1);
  assert.equal(page.redo.length,0);
  console.log('ABK Image batch background scheduling tests passed.');
}
run().catch(error=>{console.error(error);process.exitCode=1});

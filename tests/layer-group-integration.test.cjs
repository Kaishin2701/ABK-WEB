const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'../tools/abk-image');

function editor(){
  const downloads=[];
  class Node {
    constructor(tag='div'){this.tag=tag;this.children=[];this.style={setProperty(){}};this.classList={add(){},remove(){},toggle(){}};this.listeners={};this.queries=new Map();this.dataset={};this.hidden=false;this.value=''}
    setAttribute(){}
    append(...items){this.children.push(...items)}
    prepend(...items){this.children.unshift(...items)}
    replaceChildren(...items){this.children=items}
    before(){} after(){} remove(){} insertBefore(){} focus(){} setPointerCapture(){}
    querySelector(selector){if(selector==='dialog[open]')return null;if(!this.queries.has(selector))this.queries.set(selector,new Node());return this.queries.get(selector)}
    querySelectorAll(selector){return this.children.filter(node=>selector.split(',').includes('.'+node.className))}
    addEventListener(type,fn,capture){(this.listeners[type]??=[]).push({fn,capture:!!capture})}
    removeEventListener(){}
    getBoundingClientRect(){return {left:0,top:0,right:1000,bottom:1000,width:1000,height:1000}}
    reportValidity(){return true}
    getContext(){return new Proxy({},{get:(obj,key)=>obj[key]??(()=>{})})}
    toBlob(cb){cb(new Blob(['image'],{type:'image/webp'}))}
    emit(type,args={}){let stop=false;const event={button:0,pointerId:1,target:this,preventDefault(){},stopPropagation(){},stopImmediatePropagation(){stop=true},...args};for(const {fn} of [...(this.listeners[type]??[])].sort((a,b)=>b.capture-a.capture)){if(stop)break;fn(event)}if(!stop)return this['on'+type]?.(event)}
    click(){return this.emit('click')}
  }
  const document=new Node(),nodes=[];
  document.body=new Node();document.getElementById=id=>document.querySelector('#'+id);
  document.createElement=tag=>{const el=new Node(tag);nodes.push(el);return el};
  const sandbox={document,innerWidth:1200,innerHeight:1000,window:{innerWidth:1200,innerHeight:1000,scrollY:0},setTimeout(){},clearTimeout(){},Blob,URL:{createObjectURL(blob){downloads.push(blob);return 'blob:test'}},AbkLayerGroup:require(path.join(root,'layer-group.js')),AbkLayerEditor:require(path.join(root,'layer-editor.js')),AbkImageExportNames:require(path.join(root,'export-names.js'))};
  vm.runInNewContext(fs.readFileSync(path.join(root,'abk-image-app.js'),'utf8'),sandbox);
  const byId=id=>document.getElementById(id), key=(key,mod={})=>document.emit('keydown',{key,...mod}),rows=()=>byId('layers').children;
  const save=async()=>{byId('save').click();return JSON.parse(await downloads.at(-1).text())};
  return {byId,key,rows,save,nodes,downloads};
}

test('editor connects selection, shortcuts, context menu, drag, undo, project reopen and WebP export',async()=>{
  const ui=editor(),{byId,key,rows,save,nodes,downloads}=ui;
  byId('addText').click();byId('addText').click();
  rows()[1].emit('click',{shiftKey:true});
  key('g',{ctrlKey:true});
  const grouped=await save();assert.ok(grouped.layers[0].groupId);assert.equal(grouped.layers[0].groupId,grouped.layers[1].groupId);
  const canvas=byId('stage').children[0];
  canvas.emit('pointerdown',{clientX:500,clientY:500});canvas.emit('pointermove',{clientX:545,clientY:520});canvas.emit('pointerup');
  assert.deepEqual((await save()).layers.map(l=>[l.x,l.y]),[[545,520],[545,520]]);
  await byId('undo').click();assert.deepEqual((await save()).layers,grouped.layers);
  rows()[0].emit('contextmenu',{clientX:10,clientY:10});
  const menu=nodes.find(n=>n.className==='layer-context');menu.children.find(n=>n.textContent==='Ungroup').click();
  assert.ok((await save()).layers.every(l=>!l.groupId));
  rows()[0].emit('contextmenu',{clientX:10,clientY:10});menu.children.find(n=>n.textContent==='Group').click();
  key('g',{ctrlKey:true,shiftKey:true});assert.ok((await save()).layers.every(l=>!l.groupId));
  const project=nodes.find(n=>n.accept==='.json,application/json');
  project.files=[{text:async()=>JSON.stringify(grouped)}];await project.onchange();
  assert.deepEqual((await save()).layers,grouped.layers);
  const exporting=byId('export').click(),form=nodes.findLast(n=>n.className==='export-size-popover');
  form.querySelector('input').value='200';form.querySelector('select').value='current';
  form.onsubmit({preventDefault(){}});await exporting;
  assert.equal(downloads.at(-1).type,'image/webp');
});

test('group corner scales spacing, dimensions and font around the opposite corner; undo and redo restore both layers',async()=>{
  const {byId,key,rows,save,nodes}=editor();
  byId('addText').click();byId('addText').click();
  key('ArrowRight',{shiftKey:true});
  rows()[1].emit('click',{shiftKey:true});key('g',{ctrlKey:true});
  const before=await save(),handles=nodes.filter(n=>n.className==='selection-handle');
  assert.equal(handles.filter(h=>!h.hidden).length,4);
  assert.equal(nodes.find(n=>n.className==='selection-rotate').hidden,true);
  const handle=handles.find(h=>h.style.left==='100%'&&h.style.top==='100%');
  handle.emit('pointerdown',{clientX:835,clientY:555});
  handle.emit('pointermove',{clientX:1165,clientY:610});
  handle.emit('pointermove',{clientX:1495,clientY:665});
  handle.emit('pointerup');
  const after=await save();
  assert.deepEqual(after.layers.map(l=>[l.x,l.y,l.w,l.h,l.fontSize]),[[825,555,1300,220,116],[845,555,1300,220,116]]);
  assert.deepEqual(after.layers.map(l=>[l.id,l.groupId]),before.layers.map(l=>[l.id,l.groupId]));
  await byId('undo').click();assert.deepEqual((await save()).layers,before.layers);
  await byId('redo').click();assert.deepEqual((await save()).layers,after.layers);
  const project=nodes.find(n=>n.accept==='.json,application/json');
  project.files=[{text:async()=>JSON.stringify(after)}];await project.onchange();
  assert.deepEqual((await save()).layers,after.layers);
});

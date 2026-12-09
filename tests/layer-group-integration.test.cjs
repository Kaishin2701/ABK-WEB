const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'../tools/abk-image');

test('page thumbnail drag changes the saved order without changing the active page',async()=>{
  const {nodes,openProject,saveProject}=editor();
  await openProject({version:2,activePage:0,pages:['Home','Away','Third'].map(name=>({name,layers:[]}))});
  const strip=nodes.find(n=>n.className==='batch-items'),dataTransfer={setData(){}};
  const drag=(from,to,x)=>{
    const source=strip.children[from].children[0],target=strip.children[to];
    assert.equal(source.draggable,true);
    source.emit('dragstart',{dataTransfer});
    target.emit('dragover',{clientX:x,dataTransfer});
    assert.equal(dataTransfer.dropEffect,'move');
    target.emit('drop',{clientX:x,dataTransfer});
    source.emit('dragend',{dataTransfer});
  };
  drag(0,2,750);
  const saved=await saveProject();
  assert.deepEqual(saved.pages.map(p=>p.name),['Away','Third','Home']);
  assert.equal(saved.activePage,2);
  assert.equal(strip.children[2].children[0].children[1].textContent,'3 - Home');
  drag(2,0,250);
  assert.deepEqual((await saveProject()).pages.map(p=>p.name),['Home','Away','Third']);
});

test('Quick Edit All processes mixed pages without switching pages and supports per-page Undo',async()=>{
  const {byId,nodes,saveProject,openProject}=editor();
  const img=(id,extra={})=>({id,type:'image',src:'data:image/png;base64,AAAA',x:200,y:250,w:100,h:100,angle:0,visible:true,opacity:1,...extra});
  const pages=[
    {name:'Single',selected:null,layers:[img('single')]},
    {name:'Pair',selected:null,layers:[img('back'),img('front')]},
    {name:'Locked',selected:null,layers:[img('locked',{locked:true})]},
    {name:'Empty',selected:null,layers:[]},
    {name:'Too many',selected:null,layers:[img('a'),img('b'),img('c')]}
  ];
  await openProject({version:2,activePage:2,pages});
  const controls=nodes.find(n=>n.className==='layer-editor');
  controls.querySelector('[data-quick-type]').value='kit';
  controls.querySelector('[data-quick-all]').click();
  const saved=await saveProject();
  assert.equal(saved.activePage,2);
  assert.deepEqual(saved.pages.slice(2),pages.slice(2));
  assert.deepEqual(saved.pages[0].layers.map(l=>[l.x,l.y]),[[500,500]]);
  assert.deepEqual(saved.pages[1].layers.map(l=>l.id),['front','back']);
  assert.ok(saved.pages[1].layers[0].y<saved.pages[1].layers[1].y);
  assert.match(byId('toast').textContent,/2 updated, 3 skipped/);
  const strip=nodes.find(n=>n.className==='batch-items');
  strip.children[1].children[0].click();
  controls.querySelector('[data-quick]').click();
  assert.deepEqual((await saveProject()).pages[1].layers.map(l=>l.id),['back','front']);
  controls.querySelector('[data-quick-all]').click();
  assert.deepEqual((await saveProject()).pages[1].layers.map(l=>l.id),['back','front']);
  await byId('undo').click();
  assert.deepEqual((await saveProject()).pages[1].layers.map(l=>l.id),['back','front']);
  strip.children[0].children[0].click();await byId('undo').click();await byId('undo').click();
  assert.deepEqual((await saveProject()).pages[0].layers,pages[0].layers);
});

test('Blur commits a round click and rectangular drags, including Shift square and Undo',async()=>{
  const {byId,nodes,save,openProject}=editor();
  const image={id:'blur-target',type:'image',src:'data:image/png;base64,AAAA',x:500,y:500,w:400,h:200,angle:0,visible:true,opacity:1};
  await openProject({version:1,layers:[image]});
  nodes.find(n=>n.className==='image-effects-toolbar').children[0].click();
  const panel=nodes.find(n=>n.className==='blur-panel'),canvas=byId('stage').children[0];
  const at=(type,clientX,clientY,extra={})=>canvas.emit(type,{clientX,clientY,...extra});
  at('pointerdown',500,500);at('pointerup',500,500);
  const round=(await save()).layers[0].blur.strokes[0];
  assert.deepEqual(round.points,[{x:.5,y:.5}]);
  panel.querySelector('[data-brush="region"]').click();
  at('pointerdown',420,470);at('pointermove',550,510);at('pointerup',550,510);
  const region=(await save()).layers[0].blur.strokes[1];
  assert.equal(region.shape,'rectangle');assert.equal(region.strength,100);
  assert.deepEqual(region.points,[{x:.3,y:.35},{x:.625,y:.55}]);
  at('pointerdown',500,500);at('pointerup',500,500);
  assert.equal((await save()).layers[0].blur.strokes.length,2);
  at('pointerdown',500,500);at('pointerup',580,540,{shiftKey:true});
  const square=(await save()).layers[0].blur.strokes[2].points;
  assert.ok(Math.abs((square[1].x-square[0].x)*400-(square[1].y-square[0].y)*200)<1e-8);
  panel.querySelector('[data-save-blur]').click();await byId('undo').click();
  assert.equal((await save()).layers[0].blur.strokes.length,2);
});

test('Pages converts vertical wheel motion to horizontal scrolling only when it can scroll',()=>{
  const {nodes}=editor(),panel=nodes.find(n=>n.className==='batch-panel'),strip=nodes.find(n=>n.className==='batch-items');
  Object.assign(strip,{scrollWidth:1000,clientWidth:400,scrollLeft:0});
  function wheel(deltaY,extra={}){let handled=false;panel.emit('wheel',{deltaY,deltaX:0,cancelable:true,preventDefault(){handled=true},...extra});return handled}
  assert.equal(wheel(120),true);assert.equal(strip.scrollLeft,120);
  assert.equal(wheel(-40),true);assert.equal(strip.scrollLeft,80);
  assert.equal(wheel(80,{ctrlKey:true}),false);
  assert.equal(wheel(10,{deltaX:55}),false);
  strip.scrollLeft=600;assert.equal(wheel(120),false);
  Object.assign(strip,{scrollWidth:400,scrollLeft:0});assert.equal(wheel(120),false);
});

test('Hold B commits consecutive rectangular drags across image layers without opening the Blur panel',async()=>{
  const {byId,nodes,save,openProject,key,keyUp}=editor();
  const image=(id,x)=>({id,type:'image',src:'data:image/png;base64,AAAA',x,y:500,w:300,h:200,angle:0,visible:true,opacity:1});
  await openProject({version:1,layers:[image('left',250),image('right',750)]});
  const canvas=byId('stage').children[0];
  const at=(type,clientX,clientY)=>canvas.emit(type,{clientX,clientY});
  key('b');
  at('pointerdown',200,450);at('pointermove',270,500);at('pointerup',270,500);
  key('b',{repeat:true});
  at('pointerdown',700,460);at('pointerup',800,540);
  at('pointerdown',230,505);at('pointerup',290,560);
  keyUp('b');
  assert.equal(nodes.find(n=>n.className==='blur-panel').hidden,true);
  const result=await save();
  assert.deepEqual(result.layers.map(l=>l.blur.strokes.map(s=>s.shape)),[['rectangle','rectangle'],['rectangle']]);
  assert.deepEqual(result.layers.map(l=>[l.x,l.y]),[[250,500],[750,500]]);
  await byId('undo').click();
  assert.deepEqual((await save()).layers.map(l=>l.blur.strokes.length),[1,1]);
});

test('Hold B ignores typing and cancels unfinished rectangles on release or lost focus',async()=>{
  const {byId,save,openProject,key,keyUp,blurWindow}=editor();
  await openProject({version:1,layers:[{id:'image',type:'image',src:'data:image/png;base64,AAAA',x:500,y:500,w:300,h:200,angle:0,visible:true,opacity:1}]});
  const canvas=byId('stage').children[0];
  const at=(type,clientX,clientY)=>canvas.emit(type,{clientX,clientY});
  const drag=()=>{at('pointerdown',450,450);at('pointermove',550,550);at('pointerup',550,550)};
  key('b',{target:{closest:()=>true}});at('pointerdown',500,500);at('pointerup',500,500);keyUp('b');
  assert.equal((await save()).layers[0].blur,undefined);
  key('b');at('pointerdown',450,450);at('pointermove',550,550);keyUp('b');at('pointerup',550,550);
  key('b');at('pointerdown',450,450);at('pointermove',550,550);blurWindow();at('pointerup',550,550);
  assert.equal((await save()).layers[0].blur,undefined);
  key('b');drag();keyUp('b');
  assert.equal((await save()).layers[0].blur.strokes.length,1);
});

test('Hold R erases several rectangles on an unprocessed image without changing its source or AI status',async()=>{
  const {byId,key,keyUp,saveProject,openProject,nodes}=editor(),src='data:image/png;base64,AAAA';
  await openProject({version:1,layers:[
    {id:'photo',type:'image',src,x:500,y:500,w:400,h:200,angle:0,visible:true,opacity:1}
  ]});
  const canvas=byId('stage').children[0],at=(type,clientX,clientY)=>canvas.emit(type,{clientX,clientY});
  key('r');
  at('pointerdown',400,450);at('pointermove',500,500);at('pointerup',500,500);
  at('pointerdown',600,550);at('pointerup',500,500);
  at('pointerdown',470,480);at('pointermove',490,490);keyUp('r');at('pointerup',490,490);
  const saved=await saveProject(),layer=saved.pages[0].layers[0];
  assert.equal(layer.src,src);
  assert.equal(layer.backgroundRemoved,undefined);
  assert.equal(layer.blur,undefined);
  assert.deepEqual(layer.rectangleErasures,[[.25,.25,.5,.5],[.5,.5,.75,.75]]);
  assert.ok(nodes.some(n=>n.clearedRects?.some(rect=>String(rect)==='25,25,25,25')));
  assert.equal(nodes.find(n=>n.className==='image-effects-toolbar').children[1].textContent,'Remove Background AI');
  await byId('undo').click();
  assert.deepEqual((await saveProject()).pages[0].layers[0].rectangleErasures,[[.25,.25,.5,.5]]);
  await openProject(saved);
  assert.deepEqual((await saveProject()).pages[0].layers[0].rectangleErasures,layer.rectangleErasures);
});

test('Background cleanup previews erase and restore, then saves only on Apply and supports Undo',async()=>{
  const {byId,nodes,save,openProject}=editor();
  const src='data:image/png;base64,AAAA';
  await openProject({version:1,selected:'photo',layers:[
    {id:'photo',type:'image',src,originalSrc:'data:image/png;base64,BBBB',x:500,y:500,w:300,h:200,angle:15,visible:true,opacity:1}
  ]});
  const tool=nodes.find(n=>n.className==='image-effects-toolbar').children.find(n=>n.textContent==='Background Cleanup');
  const canvas=byId('cleanupCanvas'),dialog=byId('cleanupDialog'),apply=byId('cleanupApply');
  byId('cleanupSize').value='24';
  const paint=()=>{
    canvas.emit('pointerdown',{clientX:400,clientY:400});
    canvas.emit('pointermove',{clientX:510,clientY:490});
    canvas.emit('pointerup',{clientX:515,clientY:500});
  };
  tool.click();
  assert.equal(dialog.open,true);
  assert.equal(apply.disabled,true);
  canvas.canvasOps.length=0;
  paint();
  assert.deepEqual(canvas.canvasOps,['clip','clearRect','clip','clearRect','clip','clearRect']);
  byId('cleanupRestore').click();
  canvas.canvasOps.length=0;
  paint();
  assert.deepEqual(canvas.canvasOps,['clip','clearRect','drawImage','clip','clearRect','drawImage','clip','clearRect','drawImage']);
  byId('cleanupCancel').click();
  assert.equal((await save()).layers[0].src,src);
  tool.click();paint();await apply.click();
  const edited=(await save()).layers[0];
  assert.equal(dialog.open,false);
  assert.equal(edited.src,'data:image/png;base64,CCCC');
  assert.equal(edited.originalSrc,'data:image/png;base64,BBBB');
  assert.deepEqual([edited.x,edited.y,edited.w,edited.h,edited.angle],[500,500,300,200,15]);
  await byId('undo').click();
  assert.equal((await save()).layers[0].src,src);
});

test('The single background button switches after AI succeeds, follows selection, and resets on Undo or restore',async()=>{
  const {byId,nodes,workers,openProject,saveProject,rows}=editor();
  const layer=(id)=>({id,name:id,type:'image',src:'data:image/png;base64,AAAA',x:500,y:500,w:300,h:200,angle:0,visible:true,opacity:1});
  await openProject({version:2,activePage:0,pages:[{name:'Test',selected:'first',layers:[layer('first'),layer('second')]}]});
  const toolbar=nodes.find(n=>n.className==='image-effects-toolbar'),button=toolbar.children[1];
  assert.equal(toolbar.children.length,2);
  assert.equal(button.textContent,'Remove Background AI');
  button.click();await new Promise(setImmediate);
  assert.equal(button.disabled,true);
  assert.equal(workers[0].request.type,'remove');
  await workers[0].onmessage({data:{type:'result',width:10,height:10,pixels:new ArrayBuffer(400)}});
  assert.equal(button.textContent,'Background Cleanup');
  assert.equal(button.disabled,false);
  rows()[0].click();assert.equal(button.textContent,'Remove Background AI');
  rows()[1].click();assert.equal(button.textContent,'Background Cleanup');
  const saved=await saveProject();
  assert.equal(saved.pages[0].layers[0].backgroundRemoved,true);
  await byId('undo').click();
  assert.equal(button.textContent,'Remove Background AI');
  await openProject(saved);
  assert.equal(button.textContent,'Background Cleanup');
  byId('properties').children.find(n=>n.textContent==='Restore original image').click();
  await new Promise(setImmediate);
  assert.equal(button.textContent,'Remove Background AI');
});

test('Quick Edit centres a single image in Kit mode after trimming transparent margins',async()=>{
  const {byId,nodes,save}=editor();
  const image={id:'shirt',type:'image',src:'data:image/png;base64,AAAA',x:200,y:250,w:100,h:100,angle:25,visible:true,opacity:1};
  const text={id:'caption',type:'text',x:700,y:900,w:110,h:35,angle:0,visible:true,opacity:1};
  const project=nodes.find(n=>n.accept==='.json,application/json');
  project.files=[{text:async()=>JSON.stringify({version:1,layers:[image,text]})}];await project.onchange();
  const controls=nodes.find(n=>n.className==='layer-editor');
  controls.querySelector('[data-quick-type]').value='kit';controls.querySelector('[data-quick]').click();
  const [result,caption]=(await save()).layers;
  assert.deepEqual([result.x,result.y,result.angle],[500,500,0]);assert.ok(Math.abs(result.w-840)<1e-8);assert.ok(Math.abs(result.h-630)<1e-8);
  assert.equal(result.crop.x,.1);assert.equal(result.crop.y,.2);assert.deepEqual(caption,text);
  await byId('undo').click();assert.deepEqual((await save()).layers,[image,text]);
});

function editor(){
  const downloads=[],filenames=[],workers=[];
  class Node {
    constructor(tag='div'){this.tag=tag;this.children=[];this.style={setProperty(){}};this.classList={add(){},remove(){},toggle(){}};this.listeners={};this.queries=new Map();this.dataset={};this.hidden=false;this.value=''}
    setAttribute(){}
    append(...items){this.children.push(...items)}
    prepend(...items){this.children.unshift(...items)}
    replaceChildren(...items){this.children=items}
    before(){} after(){} remove(){} insertBefore(){} focus(){} select(){} setCustomValidity(){}
    setPointerCapture(pointer){this.pointer=pointer} hasPointerCapture(pointer){return this.pointer===pointer} releasePointerCapture(){this.pointer=null}
    showModal(){this.open=true} close(){this.open=false}
    querySelector(selector){if(selector==='dialog[open]')return null;if(!this.queries.has(selector))this.queries.set(selector,new Node());return this.queries.get(selector)}
    querySelectorAll(selector){return this.children.filter(node=>selector.split(',').includes('.'+node.className))}
    addEventListener(type,fn,capture){(this.listeners[type]??=[]).push({fn,capture:!!capture})}
    removeEventListener(){}
    getBoundingClientRect(){return {left:0,top:0,right:1000,bottom:1000,width:1000,height:1000}}
    reportValidity(){return true}
    getContext(){const node=this;node.canvasOps=[];node.clearedRects=[];return new Proxy({getImageData(_x,_y,w,h){const data=new Uint8ClampedArray(w*h*4);for(let y=20;y<80;y++)for(let x=10;x<90;x++)data[(y*w+x)*4+3]=255;return {data}}},{get:(obj,key)=>obj[key]??((...args)=>{if(['clip','clearRect','drawImage'].includes(key))node.canvasOps.push(key);if(key==='clearRect')node.clearedRects.push(args)})})}
    toDataURL(){return 'data:image/png;base64,CCCC'}
    toBlob(cb){cb(new Blob(['image'],{type:'image/webp'}))}
    emit(type,args={}){let stop=false;const event={button:0,pointerId:1,target:this,preventDefault(){},stopPropagation(){},stopImmediatePropagation(){stop=true},...args};for(const {fn} of [...(this.listeners[type]??[])].sort((a,b)=>b.capture-a.capture)){if(stop)break;fn(event)}if(!stop)return this['on'+type]?.(event)}
    click(){if(this.tag==='a'&&this.download)filenames.push(this.download);return this.emit('click')}
  }
  const document=new Node(),nodes=[];
  document.body=new Node();document.getElementById=id=>document.querySelector('#'+id);
  document.createElement=tag=>{const el=new Node(tag);nodes.push(el);return el};
  const sandbox={document,innerWidth:1200,innerHeight:1000,window:Object.assign(new Node(),{innerWidth:1200,innerHeight:1000,scrollY:0}),setTimeout(){},clearTimeout(){},Blob,URL:{createObjectURL(blob){downloads.push(blob);return 'blob:test'}},AbkLayerGroup:require(path.join(root,'layer-group.js')),AbkLayerEditor:require(path.join(root,'layer-editor.js')),AbkImageExportNames:require(path.join(root,'export-names.js'))};
  Object.assign(sandbox,{ArrayBuffer,ImageData:class{},AbkBackgroundModels:{isReady:async()=>true},
    Worker:class{constructor(){workers.push(this)} postMessage(message){this.request=message} terminate(){}}});
  sandbox.Image=class{width=100;height=100;set src(_value){this.onload()}};
  vm.runInNewContext(fs.readFileSync(path.join(root,'abk-image-app.js'),'utf8'),sandbox);
  const byId=id=>document.getElementById(id), key=(key,mod={})=>document.emit('keydown',{key,...mod}),rows=()=>byId('layers').children;
  const saveProject=async(name)=>{byId('save').click();const dialog=nodes.find(n=>n.className==='modal save-project-dialog');if(name!==undefined)dialog.querySelector('input').value=name;dialog.querySelector('form').onsubmit({preventDefault(){}});return JSON.parse(await downloads.at(-1).text())};
  const save=async()=>{const data=await saveProject();return data.pages[data.activePage]};
  const openProject=async data=>{const input=nodes.find(n=>n.accept==='.json,application/json');input.files=[{text:async()=>JSON.stringify(data)}];await input.onchange()};
  return {byId,key,keyUp:key=>document.emit('keyup',{key}),blurWindow:()=>sandbox.window.emit('blur'),rows,save,saveProject,openProject,nodes,downloads,filenames,workers};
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
  project.files=[{text:async()=>JSON.stringify({version:1,layers:grouped.layers})}];await project.onchange();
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
  project.files=[{text:async()=>JSON.stringify({version:1,layers:after.layers})}];await project.onchange();
  assert.deepEqual((await save()).layers,after.layers);
});

test('save and reopen preserve all pages, active page, groups and output names',async()=>{
  const ui=editor();
  const layer={type:'image',src:'data:image/png;base64,AAAA',angle:0,x:500,y:500,w:200,h:300,visible:true,opacity:1};
  const pages=[
    {name:'Home shirt',renameTemplate:'KFK {default}',selected:'front',layers:[{...layer,id:'front',groupId:'g',crop:{x:.1,y:0,w:.9,h:1}},{...layer,id:'back',groupId:'g'}]},
    {name:'Away shirt',selected:'away',layers:[{...layer,id:'away'}]},
    {name:'Empty page',selected:null,layers:[]}
  ];
  await ui.openProject({version:2,activePage:1,renameTemplate:'RFS {default}',pages});
  const saved=await ui.saveProject();
  assert.deepEqual(saved,{version:2,width:1000,height:1000,projectName:'abk-image-project',activePage:1,renameTemplate:'RFS {default}',pages});
  const reopened=editor();await reopened.openProject(saved);
  assert.deepEqual(await reopened.saveProject(),saved);
  const strip=reopened.nodes.find(n=>n.className==='batch-items');
  assert.equal(strip.children.length,4);
  strip.children[0].children[0].click();
  assert.deepEqual((await reopened.save()).layers,pages[0].layers);
  reopened.byId('addText').click();
  const edited=await reopened.saveProject();assert.equal(edited.pages[0].layers.length,3);assert.deepEqual(edited.pages[1],pages[1]);
  await reopened.openProject({...saved,pages:[pages[0],{name:'Bad',layers:[{...layer,id:'bad',src:'https://example.invalid/image.png'}]}]});
  assert.deepEqual(await reopened.saveProject(),edited);
});

test('Save Project uses a safe custom filename and remembers it when reopened',async()=>{
  const ui=editor(),saved=await ui.saveProject('  Bộ áo: sân nhà.json  ');
  assert.equal(ui.filenames.at(-1),'Bộ áo_ sân nhà.json');assert.equal(saved.projectName,'Bộ áo_ sân nhà');
  const reopened=editor();await reopened.openProject(saved);
  assert.equal((await reopened.saveProject()).projectName,saved.projectName);
  assert.equal(reopened.filenames.at(-1),ui.filenames.at(-1));
  reopened.byId('save').click();
  reopened.nodes.find(n=>n.className==='modal save-project-dialog').querySelector('[data-project-cancel]').click();
  assert.equal(reopened.filenames.length,1);
});

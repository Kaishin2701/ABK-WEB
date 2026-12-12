'use strict';
(() => {
  const $ = id => document.getElementById(id), S = 1000;
  const stage = $('stage'), input = $('imageInput'), preview = $('preview'), layerList = $('layers'), properties = $('properties');
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = S; canvas.setAttribute('aria-label', 'Image editor canvas');
  stage.append(canvas); preview.remove(); $('boxes').remove();
  const ctx = canvas.getContext('2d');
  let primary=null;
  const state={layers:[],drag:null,undo:[],redo:[],extra:new Set(),get selected(){return primary},set selected(id){primary=id;this.extra.clear()}};
  function members(){
    const ids=new Set([state.selected,...state.extra]);
    const groups=new Set(state.layers.filter(l=>ids.has(l.id)&&l.groupId).map(l=>l.groupId));
    return state.layers.filter(l=>ids.has(l.id)||groups.has(l.groupId));
  }
  const editable=l=>l&&!l.locked&&!['information','watermark'].includes(l.type);
  function selectMany(items){state.selected=items.at(-1)?.id??null;for(const l of items.slice(0,-1))state.extra.add(l.id)}
  function selectLayer(l,shift){
    if(!shift){state.selected=l?.id??null;return}
    if(!editable(l))return;
    const current=members().filter(editable),unit=l.groupId?state.layers.filter(x=>x.groupId===l.groupId):[l];
    if(unit.every(editable))selectMany(current.includes(l)?current.filter(x=>!unit.includes(x)):[...current,...unit]);
  }
  const canGroup=items=>items.length>1&&items.every(l=>editable(l)&&!l.groupId);
  function groupSelection(){const items=members();if(!canGroup(items)){notify('Select at least two unlocked, ungrouped layers.');return}remember();AbkLayerGroup.group(state.layers,items.map(l=>l.id),uid());state.selected=items.at(-1).id;render()}
  function ungroupSelection(){const items=members(),ids=new Set(items.map(l=>l.groupId).filter(Boolean));if(!ids.size)return;remember();for(const id of ids)AbkLayerGroup.ungroup(state.layers,id);selectMany(items);render()}
  let renameTemplate = '{default}', renameTarget = null;
  const library = [ ['KFK - New logo','New KFK WTM.png'], ['KFK - No logo','KFK WTM NO LOGO.png'], ['RFK','RFK.png'], ['RFS','RFS.jpg'], ['Germany','Germany.png'], ['DFSH','DFSH.png'], ['FCSH','FCSH.png'], ['FKDE','FKDE.png'], ['FKDI','FKDI.png'], ['FSCD','FSCD.png'], ['FSS','FSS.png'], ['PLSH','PLSH.png'], ['Empty','Empty.png'] ];
  let timer; function notify(text) { $('toast').textContent=text; $('toast').classList.add('show'); clearTimeout(timer); timer=setTimeout(()=>$('toast').classList.remove('show'),3500); }
  function selected(){const l=state.layers.find(l=>l.id===state.selected);return l?.groupId||state.extra.size?null:l}
  function serialiseLayers(layers){return layers.map(({image,...layer})=>layer)}
  function snapshot(){return JSON.stringify(serialiseLayers(state.layers))}
  function remember(){state.undo.push(snapshot());if(state.undo.length>25)state.undo.shift();state.redo=[]}
  async function restore(data){let items=JSON.parse(data);await Promise.all(items.map(async l=>{if(l.src)l.image=await loadImage(l.src)}));state.layers=items;state.selected=items.at(-1)?.id||null;render()}
  function uid(){return `${Date.now()}-${Math.random().toString(36).slice(2)}`}
  function loadImage(src){return new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=()=>reject(Error('Unable to load image'));image.src=src})}
  function fileData(file){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(Error('Unable to read file'));r.readAsDataURL(file)})}
  async function addImage(src,name,type='image'){const image=await loadImage(src);if(type==='image'&&batch.current?.name==='Design'&&!state.layers.some(layer=>layer.type==='image')&&name)batch.current.name=name;remember();const scale=Math.min(900/image.width,900/image.height,1);const layer={id:uid(),name,type,src,image,x:500,y:500,w:image.width*scale,h:image.height*scale,angle:0,opacity:1,visible:true,locked:false};state.layers.push(layer);state.selected=layer.id;render()}
  function addText(name,text,box=false){remember();let l={id:uid(),type:'text',name,text,x:500,y:box?850:500,w:box?760:650,h:box?120:110,angle:0,opacity:1,visible:true,locked:false,color:'#111111',background:box?'#ffffff':'transparent',fontSize:box?42:58};state.layers.push(l);state.selected=l.id;render()}
  function layerPriority(layer){return layer.type==='watermark'?2:layer.type==='information'?1:0}
  function drawInformationBox(target,layer){
    const spec={x:14,bottom:20,height:60,gap:12,pad:30,stroke:4,radius:30,font:32,minFont:20,maxWidth:972};
    const title=String(layer.title||''),type=String(layer.productType||''),detail=String(layer.detail||'');
    const measure=(text,size)=>{target.font=`700 ${size}px Arial, Helvetica, sans-serif`;return target.measureText(text).width};
    let typeSize=spec.font,detailSize=spec.font,typeWidth,detailWidth;
    do{typeWidth=Math.ceil(measure(type,typeSize)+spec.pad*2);detailWidth=Math.ceil(measure(detail,detailSize)+spec.pad*2);if(typeWidth+detailWidth<=spec.maxWidth)break;if(detailWidth>=typeWidth&&detailSize>spec.minFont)detailSize--;else if(typeSize>spec.minFont)typeSize--;else break}while(true);
    const scale=Math.min(1,spec.maxWidth/(typeWidth+detailWidth));typeWidth=Math.floor(typeWidth*scale);detailWidth=Math.floor(detailWidth*scale);
    const shared=Math.min(spec.maxWidth,Math.max(600,typeWidth+detailWidth,Math.ceil(measure(title,spec.font)+spec.pad*2)));typeWidth+=Math.floor((shared-typeWidth-detailWidth)/2);detailWidth=shared-typeWidth;
    let titleSize=spec.font;while(titleSize>spec.minFont&&measure(title,titleSize)+spec.pad*2>shared)titleSize--;
    const y2=1000-spec.bottom-spec.height,y1=y2-spec.gap-spec.height;
    target.save();target.lineWidth=spec.stroke;target.strokeStyle='#000';target.fillStyle='#fff';target.textAlign='center';target.textBaseline='middle';
    for(const box of [{text:title,size:titleSize,x:spec.x,y:y1,width:shared},{text:type,size:typeSize,x:spec.x,y:y2,width:typeWidth},{text:detail,size:detailSize,x:spec.x+typeWidth,y:y2,width:detailWidth}]){
      const r=Math.min(spec.radius,box.width/2,spec.height/2),x=box.x,y=box.y,w=box.width,h=spec.height;
      target.beginPath();target.moveTo(x+r,y);target.arcTo(x+w,y,x+w,y+h,r);target.arcTo(x+w,y+h,x,y+h,r);target.arcTo(x,y+h,x,y,r);target.arcTo(x,y,x+w,y,r);target.closePath();target.fillStyle='#fff';target.fill();target.stroke();target.fillStyle='#000';target.font=`700 ${box.size}px Arial, Helvetica, sans-serif`;target.fillText(box.text,x+w/2,y+h/2,Math.max(1,w-spec.pad));
    }target.restore();
  }
  const blurCache=new WeakMap();
  const rectangleEraseCache=new WeakMap(),maxRectangleErasures=1000;
  function clearRectangleErasures(context,rects,width,height){
    for(const [left,top,right,bottom] of rects||[]){
      context.clearRect(left*width,top*height,(right-left)*width,(bottom-top)*height);
    }
  }
  function imageWithEdits(layer){
    const image=imageWithBlur(layer),rects=layer.rectangleErasures;
    if(!rects?.length)return image;
    const cached=rectangleEraseCache.get(layer);
    if(cached?.image===image&&cached.rects===rects)return cached.canvas;
    const scale=Math.min(1,2048/Math.max(image.width,image.height)),output=document.createElement('canvas');
    output.width=Math.max(1,Math.round(image.width*scale));output.height=Math.max(1,Math.round(image.height*scale));
    const context=output.getContext('2d');context.drawImage(image,0,0,output.width,output.height);
    clearRectangleErasures(context,rects,output.width,output.height);
    rectangleEraseCache.set(layer,{image,rects,canvas:output});
    return output;
  }
  function imageWithBlur(layer){const blur=layer.blur;if(!blur||(!blur.whole&&!blur.strokes?.length))return layer.image;const key=JSON.stringify(blur),cached=blurCache.get(layer);if(cached&&cached.key===key&&cached.image===layer.image)return cached.canvas;const scale=Math.min(1,1024/Math.max(layer.image.width,layer.image.height)),w=Math.max(1,Math.round(layer.image.width*scale)),h=Math.max(1,Math.round(layer.image.height*scale));const output=document.createElement('canvas');output.width=w;output.height=h;const out=output.getContext('2d');out.drawImage(layer.image,0,0,w,h);function blurred(radius){const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');x.filter=`blur(${radius}px)`;x.drawImage(layer.image,0,0,w,h);return c}if(blur.mode==='whole'&&blur.whole>0){out.clearRect(0,0,w,h);out.drawImage(blurred(Math.max(0.1,blur.whole/100*25*w/1000)),0,0)}else if(blur.mode==='brush'&&blur.strokes?.length){const mask=document.createElement('canvas');mask.width=w;mask.height=h;const m=mask.getContext('2d');for(const stroke of blur.strokes){if(!stroke.points?.length)continue;m.save();m.globalCompositeOperation=stroke.erase?'destination-out':'source-over';m.globalAlpha=stroke.erase?1:stroke.strength/100;m.strokeStyle='#fff';m.fillStyle='#fff';m.lineWidth=Math.max(1,stroke.size/100*w);m.lineCap='round';m.lineJoin='round';m.beginPath();const first=stroke.points[0];if(stroke.shape==='rectangle'&&stroke.points.length===2){const [a,b]=stroke.points;m.fillRect(Math.min(a.x,b.x)*w,Math.min(a.y,b.y)*h,Math.abs(b.x-a.x)*w,Math.abs(b.y-a.y)*h);m.restore();continue}m.moveTo(first.x*w,first.y*h);for(const p of stroke.points.slice(1))m.lineTo(p.x*w,p.y*h);if(stroke.points.length===1){m.arc(first.x*w,first.y*h,m.lineWidth/2,0,Math.PI*2);m.fill()}else m.stroke();m.restore()}const overlay=blurred(Math.max(1,18*w/1000)),o=overlay.getContext('2d');o.globalCompositeOperation='destination-in';o.drawImage(mask,0,0);out.drawImage(overlay,0,0)}blurCache.set(layer,{key,image:layer.image,canvas:output});return output}
  function draw(target,showSelection=false,layers=state.layers){target.clearRect(0,0,S,S);target.fillStyle='#ffffff';target.fillRect(0,0,S,S);for(const l of [...layers.filter(item=>item.type!=='watermark'&&item.type!=='information'),...layers.filter(item=>item.type==='information'),...layers.filter(item=>item.type==='watermark')]){if(!l.visible)continue;if(l.type==='information'){drawInformationBox(target,l);continue}target.save();target.translate(l.type==='watermark'?500:l.x,l.type==='watermark'?500:l.y);target.rotate((l.type==='watermark'?0:l.angle)*Math.PI/180);target.globalAlpha=l.opacity;if(l.image){const img=imageWithEdits(l),crop=l.type==='watermark'?{x:0,y:0,w:1,h:1}:AbkLayerEditor.cropOf(l);target.drawImage(img,crop.x*img.width,crop.y*img.height,crop.w*img.width,crop.h*img.height,l.type==='watermark'?-500:-l.w/2,l.type==='watermark'?-500:-l.h/2,l.type==='watermark'?1000:l.w,l.type==='watermark'?1000:l.h)}else{if(l.background!=='transparent'){target.fillStyle=l.background;target.fillRect(-l.w/2,-l.h/2,l.w,l.h)}target.fillStyle=l.color;target.font=`bold ${l.fontSize}px Arial`;target.textAlign='center';target.textBaseline='middle';target.fillText(l.text,0,0,Math.max(1,l.w-20))}target.restore()}}
  function button(label,title,action){const b=document.createElement('button');b.type='button';b.textContent=label;b.title=title;b.addEventListener('click',e=>{e.stopPropagation();action()});return b}
  let draggedLayerId=null;
  function renderLayers(){const active=new Set(members());layerList.replaceChildren();$('layerCount').textContent=`${state.layers.length} layer${state.layers.length===1?'':'s'}`;for(const l of [...state.layers].reverse()){if(l.type==='information'){const row=document.createElement('div');row.className='layer'+(active.has(l)?' selected':'');const select=button('Information box','Edit information box',()=>{state.selected=l.id;render()});const remove=button('Remove','Remove information box',()=>{remember();state.layers=state.layers.filter(item=>item!==l);state.selected=null;render()});row.append(select,remove);layerList.append(row);continue}if(l.type==='watermark'){const row=document.createElement('div');row.className='layer';const label=document.createElement('strong');label.textContent='Watermark';const remove=button('Remove','Remove watermark',()=>openWatermarkDialog(true));row.append(label,remove);layerList.append(row);continue}const row=document.createElement('div');row.className='layer'+(active.has(l)?' selected':'');row.tabIndex=0;row.draggable=!l.locked&&!l.groupId;row.setAttribute('role','button');row.setAttribute('aria-label',`Select ${l.name}; drag to reorder`);row.setAttribute('aria-pressed',String(active.has(l)));row.onclick=e=>{selectLayer(l,e.shiftKey);render()};row.oncontextmenu=e=>openLayerMenu(e,l);row.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();row.click()}};row.addEventListener('dragstart',e=>{if(l.locked||l.groupId){e.preventDefault();return}draggedLayerId=l.id;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',l.id);row.classList.add('dragging')});row.addEventListener('dragend',()=>{draggedLayerId=null;layerList.querySelectorAll('.layer').forEach(el=>el.classList.remove('dragging','drop-before','drop-after'))});row.addEventListener('dragover',e=>{if(!draggedLayerId||draggedLayerId===l.id)return;e.preventDefault();e.dataTransfer.dropEffect='move';const before=e.clientY<row.getBoundingClientRect().top+row.getBoundingClientRect().height/2;row.classList.toggle('drop-before',before);row.classList.toggle('drop-after',!before)});row.addEventListener('dragleave',()=>row.classList.remove('drop-before','drop-after'));row.addEventListener('drop',e=>{if(!draggedLayerId)return;e.preventDefault();const before=e.clientY<row.getBoundingClientRect().top+row.getBoundingClientRect().height/2;reorderByDrop(draggedLayerId,l.id,before);draggedLayerId=null});const thumb=document.createElement('div');thumb.className='thumb';thumb.textContent=l.type==='text'?'T':'▧';const desc=document.createElement('div'),name=document.createElement('strong'),type=document.createElement('small');name.textContent=l.name;type.textContent=(l.locked?'Locked':l.type)+(l.groupId?' · Group '+state.layers.filter(x=>x.groupId===l.groupId).length:'');desc.append(name,type);const actions=document.createElement('div');actions.className='layer-actions';actions.append(button(l.visible?'◉':'○','Show or hide',()=>{remember();l.visible=!l.visible;render()}),button(l.locked?'🔒':'♢','Lock or unlock',()=>{remember();l.locked=!l.locked;render()}));row.append(thumb,desc,actions);layerList.append(row)}if(!state.layers.length){const p=document.createElement('p');p.className='muted';p.textContent='Add an image or text to start.';layerList.append(p)}}
  function field(host,label,value,type,onchange,extra={}){const wrap=document.createElement('div');wrap.className='editor-field';const lab=document.createElement('label');lab.textContent=label;const el=document.createElement('input');el.type=type;el.value=value;Object.assign(el,extra);lab.append(el);wrap.append(lab);host.append(wrap);el.addEventListener('change',()=>onchange(el));return el}
  function renderProperties(){let l=selected();properties.replaceChildren();properties.hidden=!l;$('propertyNote').hidden=!!l;if(!l){const items=members();$('propertyNote').textContent=items.length>1?items.length+' layers selected':'Select a layer to edit its properties.';return}if(l.type==='information'){const update=key=>el=>{remember();l[key]=el.value;render()};field(properties,'Product name',l.title,'text',update('title'));field(properties,'Product type',l.productType,'text',update('productType'));field(properties,'Personalisation / player',l.detail,'text',update('detail'));return}const change=(key,parse=Number)=>el=>{if(l.locked){notify('Unlock the layer first.');renderProperties();return}const value=parse(el.value);if(typeof value==='number'&&!Number.isFinite(value))return;remember();l[key]=value;render()};field(properties,'Layer name',l.name,'text',change('name',String));if(l.type==='text'){field(properties,'Text',l.text,'text',change('text',String));field(properties,'Text colour',l.color,'color',change('color',String));field(properties,'Font size',l.fontSize,'number',change('fontSize',v=>Math.max(8,Math.min(250,Number(v)))))}field(properties,'Width',Math.round(l.w),'number',el=>{if(l.locked)return;const width=Number(el.value);if(!Number.isFinite(width)||width<1)return;remember();l.h*=width/l.w;l.w=width;render()},{min:'1',max:'5000'});field(properties,'Rotation (degrees)',l.angle,'number',change('angle'));field(properties,'Opacity (%)',Math.round(l.opacity*100),'range',change('opacity',v=>Math.max(0,Math.min(1,Number(v)/100))),{min:'0',max:'100'});const actions=document.createElement('div');actions.className='property-buttons';actions.append(button('↑','Move forward',()=>move(l,1)),button('↓','Move backward',()=>move(l,-1)),button('Duplicate','Duplicate layer',()=>{remember();const clone={...l,id:uid(),x:l.x+25,y:l.y+25,name:l.name+' copy'};state.layers.push(clone);state.selected=clone.id;render()}),button('Delete','Delete layer',()=>{if(l.locked){notify('Unlock the layer first.');return}remember();state.layers=state.layers.filter(x=>x!==l);state.selected=state.layers.at(-1)?.id||null;render()}));properties.append(actions)}
  function reorderByDrop(sourceId,targetId,before){const visual=[...state.layers].reverse(),source=visual.findIndex(x=>x.id===sourceId),target=visual.findIndex(x=>x.id===targetId);if(source<0||target<0||source===target||(visual[source].locked||visual[source].groupId||visual[target].groupId)||['watermark','information'].includes(visual[source].type)||['watermark','information'].includes(visual[target].type))return;const [layer]=visual.splice(source,1);const targetNow=visual.findIndex(x=>x.id===targetId);visual.splice(targetNow+(before?0:1),0,layer);const next=visual.reverse();if(next.every((x,i)=>x===state.layers[i]))return;remember();state.layers=next;state.selected=layer.id;render()}
  function move(l,delta){if(['watermark','information'].includes(l.type))return;if(l.locked){notify('Unlock the layer first.');return}const i=state.layers.indexOf(l),j=i+delta;if(j<0||j>=state.layers.length||['watermark','information'].includes(state.layers[j].type))return;remember();[state.layers[i],state.layers[j]]=[state.layers[j],state.layers[i]];render()}
  function moveExtreme(l,front){if(!l||['watermark','information'].includes(l.type))return;if(l.locked){notify('Unlock the layer first.');return}const i=state.layers.indexOf(l),j=front?state.layers.filter(item=>item.type!=='watermark'&&item.type!=='information').length-1:0;if(i<0||i===j)return;remember();state.layers.splice(i,1);if(front)state.layers.splice(j,0,l);else state.layers.unshift(l);render()}
  function render(){state.layers.sort((a,b)=>layerPriority(a)-layerPriority(b));if(selected()?.type==='watermark')state.selected=null;stage.classList.toggle('has-image',state.layers.length>0);canvas.style.display=state.layers.length?'block':'none';draw(ctx,false);renderLayers();renderProperties();renderBackgroundRestore();updateBlurPanel();if(batch.current){storePage();renderBatch()}}
  function point(e){const r=canvas.getBoundingClientRect();return{x:(e.clientX-r.left)*S/r.width,y:(e.clientY-r.top)*S/r.height}}
  function hit(l,p){const a=-l.angle*Math.PI/180,dx=p.x-l.x,dy=p.y-l.y;return Math.abs(dx*Math.cos(a)-dy*Math.sin(a))<=l.w/2&&Math.abs(dx*Math.sin(a)+dy*Math.cos(a))<=l.h/2}
  const contextMenu=document.createElement('div');contextMenu.className='layer-context';contextMenu.hidden=true;contextMenu.setAttribute('role','menu');document.body.append(contextMenu);
  function closeLayerMenu(){contextMenu.hidden=true;contextMenu.replaceChildren()}
  function canvasLayer(p){return [...state.layers].reverse().find(l=>!['information','watermark'].includes(l.type)&&l.visible&&hit(l,p))}
  function openLayerMenu(event,layer){
    if(!layer||batch.busy||modalOpen())return;
    event.preventDefault();if(!members().includes(layer)){selectLayer(layer);render()}
    contextMenu.replaceChildren();const items=members(),index=state.layers.indexOf(layer),entries=[];
    if(canGroup(items))entries.push(['Group',groupSelection,false]);
    if(items.some(l=>l.groupId))entries.push(['Ungroup',ungroupSelection,false]);
    if(items.length===1&&!layer.groupId)entries.push(['Send backward',()=>move(layer,-1),index===0],['Send to back',()=>moveExtreme(layer,false),index===0],['Bring forward',()=>move(layer,1),index===state.layers.length-1],['Bring to front',()=>moveExtreme(layer,true),index===state.layers.length-1]);
    if(!entries.length){closeLayerMenu();return}
    for(const [label,action,disabled] of entries){const item=button(label,label,()=>{closeLayerMenu();action()});item.setAttribute('role','menuitem');item.disabled=disabled||(label!=='Ungroup'&&layer.locked);contextMenu.append(item)}
    contextMenu.hidden=false;contextMenu.style.left=Math.max(0,Math.min(event.clientX,innerWidth-contextMenu.offsetWidth-8))+'px';contextMenu.style.top=Math.max(0,Math.min(event.clientY,innerHeight-contextMenu.offsetHeight-8))+'px';
  }
  canvas.addEventListener('contextmenu',e=>openLayerMenu(e,canvasLayer(point(e))));
  document.addEventListener('pointerdown',event=>{if(!contextMenu.hidden&&!contextMenu.contains(event.target))closeLayerMenu()});document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!contextMenu.hidden){event.preventDefault();event.stopImmediatePropagation();closeLayerMenu();canvas.focus()}},true);
  function cornerAt(l,p){if(!l||l.type==='information'||l.locked||!l.visible)return null;const a=l.angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a);for(const sx of [-1,1])for(const sy of [-1,1]){const x=l.x+sx*l.w/2*c-sy*l.h/2*s,y=l.y+sx*l.w/2*s+sy*l.h/2*c;if(Math.hypot(p.x-x,p.y-y)<=25)return {sx,sy}}return null}
  canvas.addEventListener('pointerdown',e=>{if(e.button!==0)return;const p=point(e),current=selected(),corner=cornerAt(current,p),l=corner?current:[...state.layers].reverse().find(x=>!['watermark','information'].includes(x.type)&&x.visible&&hit(x,p));state.selected=l?.id||null;if(l&&!l.locked){remember();if(corner){const a=l.angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a);state.drag={kind:'resize',pointer:e.pointerId,sx:corner.sx,sy:corner.sy,anchorX:l.x-corner.sx*l.w/2*c+corner.sy*l.h/2*s,anchorY:l.y-corner.sx*l.w/2*s-corner.sy*l.h/2*c,w:l.w,h:l.h,angle:a}}else state.drag={kind:'move',id:l.id,dx:p.x-l.x,dy:p.y-l.y,pointer:e.pointerId};canvas.setPointerCapture(e.pointerId)}render()});canvas.addEventListener('pointermove',e=>{if(!state.drag||state.drag.pointer!==e.pointerId)return;const l=selected(),p=point(e),d=state.drag;if(!l)return;if(d.kind==='resize'){const c=Math.cos(d.angle),s=Math.sin(d.angle),dx=p.x-d.anchorX,dy=p.y-d.anchorY,lx=dx*c+dy*s,ly=-dx*s+dy*c,scale=Math.max(.05,Math.min(5,Math.max(d.sx*lx/d.w,d.sy*ly/d.h)));l.w=d.w*scale;l.h=d.h*scale;l.x=d.anchorX+(d.sx*l.w*c-d.sy*l.h*s)/2;l.y=d.anchorY+(d.sx*l.w*s+d.sy*l.h*c)/2}else{l.x=p.x-d.dx;l.y=p.y-d.dy}draw(ctx,false)});['pointerup','pointercancel','lostpointercapture'].forEach(type=>canvas.addEventListener(type,()=>{if(state.drag){state.drag=null;render()}}));
  $('stageAdd').onclick=()=>input.click();input.onchange=async()=>{let files=[...input.files];for(const file of files){try{await addImage(await fileData(file),file.name)}catch(e){notify(e.message)}}input.value=''};input.multiple=true;
  // Editing controls live outside the image canvas, so they can extend past the page without being exported.
  const selectionOverlay=document.createElement('div');selectionOverlay.className='selection-overlay';stage.append(selectionOverlay);
  const selectionBox=document.createElement('div');selectionBox.className='selection-box';selectionOverlay.append(selectionBox);
  const guides={x:document.createElement('div'),y:document.createElement('div')};
  guides.x.className='alignment-guide vertical';guides.y.className='alignment-guide horizontal';stage.append(guides.x,guides.y);
  let activeGuides={x:null,y:null},controlDrag=null;
  function updateOverlay(){
    const l=selected(),visible=l&&l.visible&&!['watermark','information'].includes(l.type)&&(!document.querySelector('.blur-panel')||document.querySelector('.blur-panel').hidden);
    const effects=document.getElementById('image-effects-toolbar');if(effects)effects.hidden=!(l&&l.type==='image'&&l.image);
    const collective=members(),visibleMembers=collective.filter(l=>l.visible&&l.type!=='information'&&l.type!=='watermark');
    const showGroup=collective.length>1&&visibleMembers.length>0&&blurPanel.hidden;
    if(showGroup){
      const {left,right,top,bottom}=collectiveBounds(visibleMembers);
      selectionBox.hidden=false;selectionBox.style.left=(left+right)/S*50+'%';selectionBox.style.top=(top+bottom)/S*50+'%';selectionBox.style.width=(right-left)/S*100+'%';selectionBox.style.height=(bottom-top)/S*100+'%';selectionBox.style.setProperty('--rotation','0deg');
      const resizable=collective.every(editable);
      selectionBox.querySelectorAll('.selection-handle,.selection-rotate').forEach(h=>h.hidden=!resizable||h.dataset.corner!=='true');
    }
    selectionBox.hidden=!visible&&!showGroup;guides.x.hidden=activeGuides.x===null;guides.y.hidden=activeGuides.y===null;
    if(activeGuides.x!==null)guides.x.style.left=`${activeGuides.x/S*100}%`;
    if(activeGuides.y!==null)guides.y.style.top=`${activeGuides.y/S*100}%`;
    if(!visible)return;selectionBox.style.left=`${l.x/S*100}%`;selectionBox.style.top=`${l.y/S*100}%`;selectionBox.style.width=`${l.w/S*100}%`;selectionBox.style.height=`${l.h/S*100}%`;selectionBox.style.setProperty('--rotation',`${l.angle}deg`);
    selectionBox.querySelectorAll('.selection-handle,.selection-rotate').forEach(h=>h.hidden=l.locked);
  }
  const originalRender=render;render=function(){originalRender();updateOverlay()};
  function bounds(l){const a=l.angle*Math.PI/180,c=Math.abs(Math.cos(a)),s=Math.abs(Math.sin(a)),w=c*l.w+s*l.h,h=s*l.w+c*l.h;return {left:l.x-w/2,right:l.x+w/2,top:l.y-h/2,bottom:l.y+h/2}}
  function collectiveBounds(items){
    const boxes=items.map(bounds);
    return {left:Math.min(...boxes.map(b=>b.left)),right:Math.max(...boxes.map(b=>b.right)),top:Math.min(...boxes.map(b=>b.top)),bottom:Math.max(...boxes.map(b=>b.bottom))};
  }
  function startCollectiveResize(e,sx,sy,handle){
    const items=members(),visible=items.filter(l=>l.visible);
    if(!sx||!sy||items.length<2||!visible.length||!items.every(editable))return;
    const {left,right,top,bottom}=collectiveBounds(visible),dx=sx*(right-left),dy=sy*(bottom-top);
    if(!Number.isFinite(dx*dx+dy*dy)||dx*dx+dy*dy===0)return;
    e.preventDefault();e.stopPropagation();
    controlDrag={kind:'collective-resize',pointer:e.pointerId,page:batch.current,startPoint:point(e),dx,dy,
      anchorX:sx>0?left:right,anchorY:sy>0?top:bottom,snapshots:items.map(layer=>({layer,x:layer.x,y:layer.y,w:layer.w,h:layer.h,fontSize:layer.fontSize})),scale:1,started:false};
    handle.setPointerCapture(e.pointerId);
  }
  function updateCollectiveResize(d,p){
    if(d.page!==batch.current||!d.snapshots.every(({layer})=>state.layers.includes(layer)&&editable(layer)))return;
    const raw=1+((p.x-d.startPoint.x)*d.dx+(p.y-d.startPoint.y)*d.dy)/(d.dx*d.dx+d.dy*d.dy);
    const scale=Math.max(.05,Math.min(5,raw));if(!Number.isFinite(scale)||scale===d.scale)return;
    if(!d.started){remember();d.started=true}d.scale=scale;
    AbkLayerGroup.resize(d.snapshots,d.anchorX,d.anchorY,scale);draw(ctx,false);updateOverlay();
  }
  function snapLayer(l){
    const rect=canvas.getBoundingClientRect(),threshold=8*S/rect.width,b=bounds(l),xTargets=[0,500,S],yTargets=[0,500,S];
    for(const other of state.layers){if(other===l||!other.visible||['watermark','information'].includes(other.type))continue;const q=bounds(other);xTargets.push(q.left,other.x,q.right);yTargets.push(q.top,other.y,q.bottom)}
    const closest=(values,targets)=>{let best=null;for(const value of values)for(const target of targets){const delta=target-value;if(Math.abs(delta)<=threshold&&(!best||Math.abs(delta)<Math.abs(best.delta)))best={delta,target}}return best};
    const x=closest([b.left,l.x,b.right],xTargets),y=closest([b.top,l.y,b.bottom],yTargets);if(x)l.x+=x.delta;if(y)l.y+=y.delta;activeGuides={x:x?.target??null,y:y?.target??null};
  }
  canvas.addEventListener('pointermove',e=>{if(state.drag?.kind!=='move'||state.drag.pointer!==e.pointerId)return;const l=selected();if(!l)return;snapLayer(l);draw(ctx,false);updateOverlay()});
  // While an image is being dragged, wheel zoom keeps the grabbed point under the cursor.
  document.addEventListener('wheel',e=>{
    const d=state.drag,l=selected();
    if(!d||d.kind!=='move'||!l||l.id!==d.id||l.type!=='image'||l.locked||!l.visible)return;
    e.preventDefault();
    const units=e.deltaMode===1?16:e.deltaMode===2?canvas.getBoundingClientRect().height:1;
    const desired=Math.exp(-Math.max(-240,Math.min(240,e.deltaY*units))*.0015);
    const factor=Math.max(10/Math.min(l.w,l.h),Math.min(5000/Math.max(l.w,l.h),desired));
    const p=point(e);l.x=p.x-(p.x-l.x)*factor;l.y=p.y-(p.y-l.y)*factor;l.w*=factor;l.h*=factor;
    d.dx=p.x-l.x;d.dy=p.y-l.y;activeGuides={x:null,y:null};draw(ctx,false);updateOverlay();
  },{passive:false});
  for(const type of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,()=>{activeGuides={x:null,y:null};updateOverlay()});
  for(const [sx,sy] of [[-1,-1],[0,-1],[1,-1],[-1,0],[1,0],[-1,1],[0,1],[1,1]]){
    const handle=document.createElement('div');handle.className='selection-handle';handle.style.left=`${(sx+1)*50}%`;handle.style.top=`${(sy+1)*50}%`;handle.style.cursor=sx===0?'ns-resize':sy===0?'ew-resize':sx===sy?'nwse-resize':'nesw-resize';handle.dataset.corner=String(!!(sx&&sy));selectionBox.append(handle);
    handle.addEventListener('pointerdown',e=>{if(e.button!==0||controlDrag||state.drag||batch.busy||!blurPanel.hidden)return;const l=selected();if(!l){startCollectiveResize(e,sx,sy,handle);return}if(l.locked)return;e.preventDefault();e.stopPropagation();remember();const a=l.angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a);controlDrag={kind:l.type==='image'&&(!sx||!sy)?'crop':'resize',layer:l,pointer:e.pointerId,sx,sy,w:l.w,h:l.h,a,startPoint:point(e),start:{x:l.x,y:l.y,w:l.w,h:l.h,angle:l.angle,crop:AbkLayerEditor.cropOf(l),image:l.image},anchorX:l.x-sx*l.w/2*c+sy*l.h/2*s,anchorY:l.y-sx*l.w/2*s-sy*l.h/2*c};handle.setPointerCapture(e.pointerId)});
    handle.addEventListener('pointermove',e=>{const d=controlDrag;if(!d||d.pointer!==e.pointerId)return;const p=point(e);if(d.kind==='collective-resize'){updateCollectiveResize(d,p);return}const c=Math.cos(d.a),s=Math.sin(d.a),l=d.layer;if(d.kind==='crop'){const dx=p.x-d.startPoint.x,dy=p.y-d.startPoint.y,next=AbkLayerEditor.dragCrop(d.start,d.sx,d.sy,dx*c+dy*s,-dx*s+dy*c);Object.assign(l,{x:d.start.x,y:d.start.y,w:d.start.w,h:d.start.h,crop:{...d.start.crop}});AbkLayerEditor.applyCrop(l,next)}else{const dx=p.x-d.anchorX,dy=p.y-d.anchorY,lx=dx*c+dy*s,ly=-dx*s+dy*c;if(d.sx&&d.sy){const scale=Math.max(.05,Math.min(5,Math.max(d.sx*lx/d.w,d.sy*ly/d.h)));l.w=d.w*scale;l.h=d.h*scale}else if(d.sx)l.w=Math.max(10,Math.min(5000,d.sx*lx));else l.h=Math.max(10,Math.min(5000,d.sy*ly));l.x=d.anchorX+(d.sx*l.w*c-d.sy*l.h*s)/2;l.y=d.anchorY+(d.sx*l.w*s+d.sy*l.h*c)/2}draw(ctx,false);updateOverlay()});
    for(const type of ['pointerup','pointercancel','lostpointercapture'])handle.addEventListener(type,()=>{if(controlDrag){controlDrag=null;render()}});
  }
  const rotateHandle=document.createElement('div');rotateHandle.className='selection-rotate';rotateHandle.title='Rotate layer';selectionBox.append(rotateHandle);
  rotateHandle.addEventListener('pointerdown',e=>{const l=selected();if(!l||l.locked||e.button!==0)return;e.preventDefault();e.stopPropagation();const p=point(e);remember();controlDrag={kind:'rotate',layer:l,pointer:e.pointerId,start:Math.atan2(p.y-l.y,p.x-l.x),angle:l.angle};rotateHandle.setPointerCapture(e.pointerId)});
  rotateHandle.addEventListener('pointermove',e=>{const d=controlDrag;if(!d||d.kind!=='rotate'||d.pointer!==e.pointerId)return;const p=point(e);d.layer.angle=d.angle+(Math.atan2(p.y-d.layer.y,p.x-d.layer.x)-d.start)*180/Math.PI;draw(ctx,false);updateOverlay()});
  for(const type of ['pointerup','pointercancel','lostpointercapture'])rotateHandle.addEventListener(type,()=>{if(controlDrag){controlDrag=null;render()}});
  $('addText').onclick=()=>addText('Text','Your text here');$('addBoxes').onclick=()=>{const existing=state.layers.find(l=>l.type==='information');if(existing){state.selected=existing.id;render();return}remember();const l={id:uid(),name:'Information box',type:'information',title:'PRODUCT NAME',productType:'Kids Kit',detail:'Optional Personalisation',visible:true};state.layers.push(l);state.selected=l.id;render()};
  $('addWatermark').onclick=()=>openWatermarkDialog(false);$('watermarkClose').onclick=()=>$('watermarkDialog').close();$('watermarkOther').onclick=()=>$('watermarkInput').click();$('watermarkInput').onchange=async e=>{const file=e.target.files[0];if(!file)return;try{await applyWatermark(await fileData(file));$('watermarkDialog').close()}catch(err){notify(err.message)}e.target.value=''};
  const libraryRoot='../../watermark/';for(const [name,file] of library){const b=document.createElement('button'),img=document.createElement('img'),label=document.createElement('span');img.src=libraryRoot+encodeURIComponent(file);img.alt='';label.textContent=name;b.append(img,label);b.onclick=async()=>{try{const response=await fetch(img.src);if(!response.ok)throw Error('Watermark unavailable');const blob=await response.blob();await applyWatermark(await fileData(blob));$('watermarkDialog').close()}catch(e){notify('Watermark unavailable. Use Other to upload a file.')}};$('watermarkLibrary').append(b)}
  const stageWrap=document.querySelector('.stage-wrap'),zoomLabel=document.querySelector('.stage-bottom');let workspaceZoom=1;
  function setWorkspaceZoom(value,clientX,clientY){
    const old=stage.getBoundingClientRect(),container=stageWrap.getBoundingClientRect(),x=clientX??(container.left+container.width/2),y=clientY??(container.top+container.height/2);
    const fx=(x-old.left)/old.width,fy=(y-old.top)/old.height;
    workspaceZoom=Math.max(.25,Math.min(4,value));const base=Math.min(490,Math.max(100,stageWrap.clientWidth-60),Math.max(100,stageWrap.clientHeight-84));stage.style.width=`${base*workspaceZoom}px`;
    const next=stage.getBoundingClientRect();stageWrap.scrollLeft+=next.left+fx*next.width-x;stageWrap.scrollTop+=next.top+fy*next.height-y;
    zoomLabel.textContent=`Your workspace · ${Math.round(workspaceZoom*100)}% · Ctrl + scroll to zoom`;
  }
  stageWrap.addEventListener('wheel',event=>{if(!event.ctrlKey)return;event.preventDefault();event.stopPropagation();const units=event.deltaMode===1?16:event.deltaMode===2?stageWrap.clientHeight:1,delta=Math.max(-200,Math.min(200,event.deltaY*units));setWorkspaceZoom(workspaceZoom*Math.exp(-delta*.002),event.clientX,event.clientY)},{passive:false,capture:true});
  $('fit').onclick=()=>setWorkspaceZoom(1);zoomLabel.textContent='Your workspace · 100% · Ctrl + scroll to zoom';
  $('undo').onclick=async()=>{if(!blurPanel.hidden||!state.undo.length)return;const previous=state.undo.pop();state.redo.push(snapshot());await restore(previous)};$('redo').onclick=async()=>{if(!blurPanel.hidden||!state.redo.length)return;const next=state.redo.pop();state.undo.push(snapshot());await restore(next)};
  function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)}
  function requestExportLimit(anchor){
    return new Promise(resolve=>{
      const form=document.createElement('form');
      form.className='export-size-popover';
      form.innerHTML='<strong>Export settings</strong><label>Pages<select name="scope"><option value="current">Current page (WebP)</option><option value="all">All pages (ZIP)</option></select></label><label>Maximum file size (KB)<input type="number" min="1" max="100000" step="1" value="200" required></label><p>WebP images will be compressed to fit this limit.</p><div><button type="button" data-cancel>Cancel</button><button class="primary" type="submit">Export</button></div>';
      document.body.append(form);
      const rect=anchor.getBoundingClientRect();
      form.style.left=Math.max(8,Math.min(rect.right-form.offsetWidth,window.innerWidth-form.offsetWidth-8))+'px';
      form.style.top=Math.max(8,(rect.top>300?rect.top-form.offsetHeight-8:rect.bottom+8)+window.scrollY)+'px';
      const finish=value=>{document.removeEventListener('keydown',onKey,true);form.remove();resolve(value)};
      const onKey=event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();finish(null)}};
      document.addEventListener('keydown',onKey,true);
      form.querySelector('[data-cancel]').onclick=()=>finish(null);
      form.onsubmit=event=>{event.preventDefault();const field=form.querySelector('input');if(!field.reportValidity())return;finish({limit:Number(field.value)*1000,scope:form.querySelector('select').value})};
      form.querySelector('input').focus();
    });
  }
  const defaultProjectName='abk-image-project';
  let projectName=defaultProjectName;
  function cleanProjectName(value){
    if(typeof value!=='string')return '';
    const name=value.replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').trim().replace(/(?:\.json)+$/i,'').trim().replace(/\.+$/,'').trim().slice(0,120).replace(/[. ]+$/,'');
    return /^(?:CON|PRN|AUX|NUL|COM[1-9¹²³]|LPT[1-9¹²³])(?:\.|$)/i.test(name)?'_'+name:name;
  }
  const saveProjectDialog=document.createElement('dialog');saveProjectDialog.className='modal save-project-dialog';
  saveProjectDialog.setAttribute('aria-labelledby','saveProjectTitle');
  saveProjectDialog.innerHTML='<form><h2 id="saveProjectTitle">Save project</h2><label>Project name<input type="text" name="projectName" maxlength="120" required></label><div class="modal-actions"><button type="button" data-project-cancel>Cancel</button><button type="submit" class="primary">Save</button></div></form>';
  document.body.append(saveProjectDialog);
  const projectNameField=saveProjectDialog.querySelector('input');
  $('save').onclick=()=>{
    if(saveProjectDialog.open)return;
    projectNameField.value=projectName;projectNameField.setCustomValidity('');
    saveProjectDialog.showModal();projectNameField.focus();projectNameField.select();
  };
  saveProjectDialog.querySelector('[data-project-cancel]').onclick=()=>saveProjectDialog.close();
  projectNameField.oninput=()=>projectNameField.setCustomValidity('');
  saveProjectDialog.querySelector('form').onsubmit=event=>{
    event.preventDefault();const name=cleanProjectName(projectNameField.value);
    if(!name){projectNameField.setCustomValidity('Enter a project name.');projectNameField.reportValidity();return}
    storePage();
    const pages=batch.pages.map(({name,renameTemplate,selected,layers})=>({name,renameTemplate,selected,layers:serialiseLayers(layers)}));
    const data={version:2,width:S,height:S,projectName:name,activePage:batch.pages.indexOf(batch.current),renameTemplate,pages};
    download(new Blob([JSON.stringify(data)],{type:'application/json'}),name+'.json');
    projectName=name;saveProjectDialog.close();
  };
  const open=document.createElement('button');open.type='button';open.textContent='Open project';$('save').before(open);
  const project=document.createElement('input');project.type='file';project.accept='.json,application/json';project.hidden=true;open.after(project);open.onclick=()=>project.click();
  async function readProject(data){
    const records=data?.version===1?[{name:'Design',layers:data.layers}]:data?.version===2?data.pages:null;
    if(!Array.isArray(records)||!records.length)throw Error('Invalid project');
    const pages=[];
    for(const [index,record] of records.entries()){
      if(!Array.isArray(record?.layers))throw Error('Invalid page');
      const ids=new Set();
      const layers=await Promise.all(record.layers.map(async entry=>{
        if(!entry||typeof entry.id!=='string'||ids.has(entry.id)||!['image','text','information','watermark'].includes(entry.type))throw Error('Invalid layer');
        ids.add(entry.id);
        const {image:ignored,...layer}=entry;
        for(const src of [layer.src,layer.originalSrc])if(src!=null&&(typeof src!=='string'||!/^data:image\/(png|jpeg|webp);base64,/i.test(src)))throw Error('Invalid image source');
        const rects=layer.rectangleErasures;
        if(rects!==undefined&&(layer.type!=='image'||!Array.isArray(rects)||rects.length>maxRectangleErasures||
            rects.some(rect=>!Array.isArray(rect)||rect.length!==4||!rect.every(n=>Number.isFinite(n)&&n>=0&&n<=1)||
              rect[2]<=rect[0]||rect[3]<=rect[1])))throw Error('Invalid rectangle erasure');
        if(layer.src)layer.image=await loadImage(layer.src);return layer;
      }));
      pages.push({name:typeof record.name==='string'?record.name:`Page ${index+1}`,renameTemplate:typeof record.renameTemplate==='string'?record.renameTemplate:undefined,
        layers,selected:ids.has(record.selected)?record.selected:data.version===1?layers.at(-1)?.id??null:null,undo:[],redo:[]});
    }
    const index=Number.isInteger(data.activePage)&&data.activePage>=0&&data.activePage<pages.length?data.activePage:0;
    return {pages,current:pages[index],name:cleanProjectName(data.projectName),template:typeof data.renameTemplate==='string'?data.renameTemplate:'{default}'};
  }
  project.onchange=async()=>{
    const file=project.files[0];project.value='';if(!file||open.disabled)return;
    if(batch.busy||!blurPanel.hidden){notify('Finish the current operation first.');return}
    open.disabled=true;
    try{
      const result=await readProject(JSON.parse(await file.text()));
      if(batch.busy||!blurPanel.hidden)throw Error('Finish the current operation first');
      projectName=result.name||cleanProjectName(file.name)||defaultProjectName;
      renameTemplate=result.template;batch.current=null;batch.pages=result.pages;switchPage(result.current);
      notify(`Project opened: ${result.pages.length} page(s).`);
    }catch(e){notify('Could not open project: '+e.message)}finally{open.disabled=false}
  };
$('export').onclick=async()=>{const options=await requestExportLimit($('export'));if(options===null)return;const {limit,scope}=options;if(scope==='all'){await exportPages(limit);return}const out=document.createElement('canvas');out.width=out.height=S;draw(out.getContext('2d'));const encode=q=>new Promise(resolve=>out.toBlob(resolve,'image/webp',q));let blob=await encode(1);if(!blob||blob.type!=='image/webp'){notify('This browser cannot export WebP.');return}if(blob.size>=limit){let low=0,high=1,best=null;for(let i=0;i<9;i++){let q=(low+high)/2,b=await encode(q);if(b&&b.size<limit){best=b;low=q}else high=q}blob=best}if(!blob){notify('Cannot compress this image below the limit. Increase the limit or simplify the image.');return}download(blob,AbkImageExportNames.makeName(batch.current.name,batch.current.renameTemplate||renameTemplate));notify(`Exported WebP: ${(blob.size/1000).toFixed(1)} KB`)};
  // Batch pages are independent; overlays from the current page are copied on import.
  const batch={pages:[],current:null,busy:false};
  const panel=document.createElement('section');panel.className='batch-panel';panel.setAttribute('aria-label','Pages');
  const header=document.createElement('div');header.className='batch-header';const title=document.createElement('strong');title.textContent='Batch images';
  const addBatch=button('Add batch','Import images as separate pages',()=>batchInput.click());
  const batchInput=document.createElement('input');batchInput.type='file';batchInput.accept='image/png,image/jpeg,image/webp';batchInput.multiple=true;batchInput.hidden=true;
  const batchItems=document.createElement('div');batchItems.className='batch-items';const report=document.createElement('p');report.className='batch-report';report.setAttribute('role','status');
  header.append(title,addBatch,batchInput);panel.append(header,batchItems,report);document.querySelector('.workspace').append(panel);
  panel.addEventListener('wheel',event=>{
    if(event.defaultPrevented||!event.cancelable||event.ctrlKey||event.metaKey||event.shiftKey||!event.deltaY||Math.abs(event.deltaX)>=Math.abs(event.deltaY))return;
    const max=batchItems.scrollWidth-batchItems.clientWidth;
    if(max<=0)return;
    const unit=event.deltaMode===1?16:event.deltaMode===2?batchItems.clientWidth:1;
    const next=Math.max(0,Math.min(max,batchItems.scrollLeft+event.deltaY*unit));
    if(next===batchItems.scrollLeft)return;
    event.preventDefault();batchItems.scrollLeft=next;
  },{passive:false});
  function pageDisplayName(page){return AbkImageExportNames.makeName(page.name,page.renameTemplate||renameTemplate).replace(/\.webp$/i,'')}
  function storePage(){if(!batch.current)return;Object.assign(batch.current,{layers:state.layers,selected:state.selected,undo:state.undo,redo:state.redo})}
  function switchPage(page){if(batch.busy)return;storePage();batch.current=page;state.layers=page.layers;state.selected=page.selected;state.undo=page.undo;state.redo=page.redo;state.drag=null;render()}
  const pageMenu=document.createElement('div');pageMenu.className='page-context';pageMenu.hidden=true;pageMenu.setAttribute('role','menu');document.body.append(pageMenu);
  function closePageMenu(){pageMenu.hidden=true;pageMenu.replaceChildren()}
  function openPageMenu(page,x,y){if(batch.busy)return;storePage();pageMenu.replaceChildren();const options=[['Duplicate page',()=>{storePage();const layers=page.layers.map(layer=>({...layer,id:uid()}));const copy={name:page.name+' copy',renameTemplate:page.renameTemplate,layers,selected:null,undo:[],redo:[]};batch.pages.splice(batch.pages.indexOf(page)+1,0,copy);switchPage(copy)}],['Rename page',()=>renamePage(page,x,y)],['Delete page',()=>{if(!confirm(`Delete ${page.name} and its edits?`))return;storePage();const index=batch.pages.indexOf(page);if(index<0)return;batch.pages.splice(index,1);if(!batch.pages.length)batch.pages.push({name:'Page 1',layers:[],selected:null,undo:[],redo:[]});if(page===batch.current){batch.current=null;switchPage(batch.pages[Math.min(index,batch.pages.length-1)])}else renderBatch()}]];for(const [label,action] of options){const item=button(label,label,()=>{closePageMenu();action()});item.setAttribute('role','menuitem');pageMenu.append(item)}pageMenu.hidden=false;pageMenu.style.left=`${Math.max(0,Math.min(x,window.innerWidth-pageMenu.offsetWidth-8))}px`;pageMenu.style.top=`${Math.max(0,Math.min(y,window.innerHeight-pageMenu.offsetHeight-8))}px`}
  document.addEventListener('pointerdown',event=>{if(!pageMenu.hidden&&!pageMenu.contains(event.target))closePageMenu()});document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!pageMenu.hidden){event.preventDefault();event.stopImmediatePropagation();closePageMenu()}},true);
  let draggedPage=null,markedPageCard=null;
  function clearPageDropMark(){
    markedPageCard?.classList.remove('page-drop-before','page-drop-after');markedPageCard=null;
  }
  function pageDropBefore(card,event){const rect=card.getBoundingClientRect();return event.clientX<rect.left+rect.width/2}
  function wirePageDrag(card,button,page){
    button.draggable=true;
    button.addEventListener('dragstart',event=>{
      if(batch.busy||batch.pages.length<2){event.preventDefault();return}
      draggedPage=page;event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('application/x-abk-page','page');card.classList.add('page-dragging');
    });
    button.addEventListener('dragend',()=>{draggedPage=null;clearPageDropMark();card.classList.remove('page-dragging')});
    card.addEventListener('dragover',event=>{
      if(!draggedPage||batch.busy)return;
      clearPageDropMark();if(draggedPage===page)return;
      event.preventDefault();event.dataTransfer.dropEffect='move';markedPageCard=card;
      card.classList.add(pageDropBefore(card,event)?'page-drop-before':'page-drop-after');
    });
    card.addEventListener('dragleave',event=>{if(markedPageCard===card&&!card.contains(event.relatedTarget))clearPageDropMark()});
    card.addEventListener('drop',event=>{
      if(!draggedPage||batch.busy)return;
      event.preventDefault();event.stopPropagation();
      const source=draggedPage;draggedPage=null;clearPageDropMark();const sourceIndex=batch.pages.indexOf(source);
      if(source===page||sourceIndex<0||!batch.pages.includes(page))return;
      const before=pageDropBefore(card,event);
      batch.pages.splice(sourceIndex,1);batch.pages.splice(batch.pages.indexOf(page)+(before?0:1),0,source);
      renderBatch();
    });
  }
  batchItems.addEventListener('dragover',event=>{
    if(!draggedPage||batch.busy||batchItems.scrollWidth<=batchItems.clientWidth)return;
    const rect=batchItems.getBoundingClientRect(),edge=Math.min(40,rect.width/4);
    if(event.clientX<rect.left+edge)batchItems.scrollLeft-=18;
    else if(event.clientX>rect.right-edge)batchItems.scrollLeft+=18;
  });
  function renderBatch(){batchItems.replaceChildren();for(const [index,page] of batch.pages.entries()){const display=pageDisplayName(page);const wrap=document.createElement('div');wrap.className='page-card';const b=button('',`Open page ${display}`,()=>switchPage(page));b.className='batch-item'+(page===batch.current?' active':'');b.title=display;const thumb=document.createElement('canvas');thumb.width=150;thumb.height=100;thumb.className='page-thumb';const thumbContext=thumb.getContext('2d');thumbContext.fillStyle='#fff';thumbContext.fillRect(0,0,150,100);thumbContext.save();thumbContext.translate(25,0);thumbContext.scale(.1,.1);draw(thumbContext,false,page.layers);thumbContext.restore();const label=document.createElement('span');label.className='page-name';label.textContent=`${index+1} - ${display}`;b.append(thumb,label);b.addEventListener('contextmenu',event=>{event.preventDefault();openPageMenu(page,event.clientX,event.clientY)});const more=button('⋯',`Options for ${display}`,event=>{});more.className='page-menu-trigger';more.setAttribute('aria-label',`Options for ${display}`);more.onclick=event=>{event.stopPropagation();const rect=more.getBoundingClientRect();openPageMenu(page,rect.left,rect.bottom)};wirePageDrag(wrap,b,page);wrap.append(b,more);batchItems.append(wrap)}const add=button('+','Add blank page',()=>{if(batch.busy)return;storePage();const page={name:`Page ${batch.pages.length+1}`,layers:[],selected:null,undo:[],redo:[]};batch.pages.push(page);switchPage(page)});add.className='page-add';add.setAttribute('aria-label','Add blank page');batchItems.append(add);title.textContent=`Pages · ${batch.pages.length}`}
  batch.current={name:'Design',layers:state.layers,selected:null,undo:state.undo,redo:state.redo};batch.pages.push(batch.current);renderBatch();
  const layerEditor=document.createElement('section');layerEditor.className='layer-editor';layerEditor.setAttribute('aria-label','Layer Editor');layerEditor.innerHTML='<h2>Layer Editor</h2><label>Quick Edit type<select data-quick-type><option value="shirt">Shirt</option><option value="kit">Kit</option></select></label><button type="button" data-quick>Quick Edit</button><button type="button" data-quick-all>Quick Edit All</button><label>Content padding (px)<input type="number" min="0" max="200" step="1" value="10" data-padding></label><button type="button" data-fit>Fit to content</button>';document.querySelector('aside.right').prepend(layerEditor);
  const quickStates=new WeakMap();
  function visibleContentCrop(l,padding=0){
    const crop=AbkLayerEditor.cropOf(l),source=l.image,max=1200,scale=Math.min(1,max/Math.max(source.width*crop.w,source.height*crop.h)),w=Math.max(1,Math.ceil(source.width*crop.w*scale)),h=Math.max(1,Math.ceil(source.height*crop.h*scale)),sample=document.createElement('canvas');sample.width=w;sample.height=h;const sc=sample.getContext('2d',{willReadFrequently:true});sc.drawImage(source,crop.x*source.width,crop.y*source.height,crop.w*source.width,crop.h*source.height,0,0,w,h);const b=AbkLayerEditor.alphaBounds(sc.getImageData(0,0,w,h).data,w,h);if(!b)return null;const px=padding*crop.w/l.w,py=padding*crop.h/l.h,left=Math.max(0,crop.x+b.x*crop.w-px),top=Math.max(0,crop.y+b.y*crop.h-py),right=Math.min(1,crop.x+(b.x+b.w)*crop.w+px),bottom=Math.min(1,crop.y+(b.y+b.h)*crop.h+py);return{x:left,y:top,w:right-left,h:bottom-top};
  }
  function applyQuickEdit(page,mode,swap){
    const layers=page.layers,items=[...layers].reverse().filter(l=>l.type==='image');
    if(items.length<1||items.length>2)return {error:'Quick Edit requires one or two image layers on this page.'};
    if(items.some(l=>!l.visible||l.locked||!l.image||l.groupId))return {error:'Image layers must be visible, unlocked and ungrouped.'};
    let crops;
    try{crops=items.map(l=>visibleContentCrop(l))}catch(error){return {error:'Could not inspect the images: '+error.message}}
    if(crops.some(c=>!c))return {error:'Each image needs visible content.'};
    if(page===batch.current)remember();
    else{page.undo.push(JSON.stringify(serialiseLayers(layers)));if(page.undo.length>25)page.undo.shift();page.redo=[]}
    items.forEach((l,i)=>AbkLayerEditor.applyCrop(l,crops[i]));
    let selectedId=items[0].id;
    if(items.length===1)AbkLayerEditor.quickSingleLayout(items[0]);
    else{
      const ids=JSON.stringify(items.map(l=>l.id).sort()),previous=quickStates.get(page);
      const previousFront=previous?.ids===ids&&previous.mode===mode?items.find(l=>l.id===previous.front):null;
      const front=previousFront?(swap?items.find(l=>l!==previousFront):previousFront):items[0],back=items.find(l=>l!==front);
      if(mode==='kit')AbkLayerEditor.quickKitLayout(front,back);else AbkLayerEditor.quickLayout(front,back);
      const top=mode==='kit'?back:front,bottom=mode==='kit'?front:back;
      layers.splice(layers.indexOf(top),1);layers.splice(layers.indexOf(bottom)+1,0,top);
      selectedId=top.id;quickStates.set(page,{ids,mode,front:front.id});
    }
    if(page===batch.current)state.selected=selectedId;else page.selected=selectedId;
    return {count:items.length};
  }
  function runQuickEdit(all){
    if(batch.busy||!blurPanel.hidden){notify('Finish the current operation first.');return}
    storePage();
    const mode=layerEditor.querySelector('[data-quick-type]').value;
    if(all){
      let applied=0;
      for(const page of batch.pages)if(!applyQuickEdit(page,mode,false).error)applied++;
      if(applied)render();
      notify(`Quick Edit: ${applied} updated, ${batch.pages.length-applied} skipped.`);return;
    }
    const result=applyQuickEdit(batch.current,mode,true);
    if(result.error){notify(result.error);return}
    render();
    notify(result.count===1?'Image centred.':mode==='kit'?'Kit layout applied. Click again to swap shirt and shorts.':'Quick Edit applied. Click again to swap front and back.');
  }
  layerEditor.querySelector('[data-quick]').onclick=()=>runQuickEdit(false);
  layerEditor.querySelector('[data-quick-all]').onclick=()=>runQuickEdit(true);
  layerEditor.querySelector('[data-fit]').onclick=()=>{
    const l=selected();if(batch.busy||!blurPanel.hidden){notify('Finish the current operation first.');return}if(!l?.image||l.type!=='image'||l.locked||!l.visible){notify('Select a visible, unlocked image layer first.');return}
    const paddingField=layerEditor.querySelector('[data-padding]');if(!paddingField.reportValidity())return;const padding=Number(paddingField.value);if(!Number.isFinite(padding)||padding<0)return;
    try{const crop=visibleContentCrop(l,padding);if(!crop){notify('No visible content was found in this image.');return}remember();AbkLayerEditor.applyCrop(l,crop);render();notify('Frame fitted to visible content. Drag an edge outward to restore.')}
    catch(error){notify('Could not inspect this image: '+error.message)}
  };
  batchInput.onchange=async()=>{const files=[...batchInput.files];batchInput.value='';if(!files.length||batch.busy)return;if(files.length>50){notify('Please add no more than 50 images at a time.');return}batch.busy=true;addBatch.disabled=$('export').disabled=true;storePage();const template=state.layers.filter(l=>l.type!=='image'&&l.type!=='watermark').map(l=>({...l}));const created=[];let failed=0;for(const file of files){try{const src=await fileData(file),image=await loadImage(src),scale=Math.min(900/image.width,900/image.height,1);const base={id:uid(),name:file.name,type:'image',src,image,x:500,y:500,w:image.width*scale,h:image.height*scale,angle:0,opacity:1,visible:true,locked:false};const layers=[base,...template.map(l=>({...l,id:uid()}))];created.push({name:file.name,layers,selected:base.id,undo:[],redo:[]})}catch(_){failed++}}if(created.length){if(batch.pages.length===1&&!batch.pages[0].layers.length)batch.pages=[];batch.pages.push(...created)}batch.busy=false;addBatch.disabled=$('export').disabled=false;if(created.length)switchPage(created[0]);else renderBatch();report.textContent=`Added ${created.length} image(s).${failed?` Could not read ${failed} image(s).`:''} Existing text and watermark layers were copied to each new image.`};
  async function encodePage(layers,limit){const out=document.createElement('canvas');out.width=out.height=S;draw(out.getContext('2d'),false,layers);const encode=q=>new Promise(resolve=>out.toBlob(resolve,'image/webp',q));let blob=await encode(1);if(!blob||blob.type!=='image/webp')throw Error('WebP is not supported');if(blob.size>=limit){let low=0,high=1,best=null;for(let i=0;i<9;i++){const q=(low+high)/2,b=await encode(q);if(b&&b.size<limit){best=b;low=q}else high=q}blob=best}if(!blob)throw Error('Cannot meet size limit');return blob}
  async function exportPages(limit){if(batch.busy)return;storePage();const pages=batch.pages.map(p=>({name:p.name,renameTemplate:p.renameTemplate,layers:p.layers.map(l=>({...l}))}));if(!pages.length){notify('Add an image first.');return}if(typeof JSZip==='undefined'){report.textContent='ZIP library is unavailable. Connect to the internet and reload.';return}batch.busy=true;addBatch.disabled=$('export').disabled=true;const zip=new JSZip(),lines=[],names=AbkImageExportNames.uniqueNames(pages.map(page=>page.name),pages.map(page=>page.renameTemplate||renameTemplate));let count=0;try{for(const [index,page] of pages.entries()){report.textContent=`Processing ${index+1} / ${pages.length}…`;const name=names[index];try{const blob=await encodePage(page.layers,limit);zip.file(name,blob);lines.push(`${name}: ${(blob.size/1000).toFixed(1)} KB`);count++}catch(e){lines.push(`${name}: NOT EXPORTED — ${e.message}`)}}if(count){report.textContent='Preparing ZIP…';download(await zip.generateAsync({type:'blob'}),'abk-images.zip')}report.textContent=`Exported ${count} of ${pages.length}.\n${lines.join('\n')}`}catch(e){report.textContent=`Batch export failed: ${e.message}`}finally{batch.busy=false;addBatch.disabled=$('export').disabled=false}}
  const renameTool=button('','Set the output naming formula',()=>{renameTarget=batch.current;renameScope.value='current';renameInput.value=renameTarget.renameTemplate||renameTemplate;renamePanel.hidden=false;document.querySelector('aside.left').classList.add('rename-editing');updateRenamePreview();renameInput.focus()});
  renameTool.className='tool';const renameIcon=document.createElement('span');renameIcon.className='icon';renameIcon.textContent='Aa';const renameLabel=document.createElement('span');renameLabel.className='tool-label';renameLabel.textContent='Rename files';renameTool.append(renameIcon,renameLabel);$('addWatermark').after(renameTool);
  const renamePanel=document.createElement('section');renamePanel.className='rename-panel';renamePanel.hidden=true;renamePanel.innerHTML='<h3>Rename files</h3><label>Apply to<select data-scope><option value="current">Current page</option><option value="all">All pages</option></select></label><label>File name formula<input type="text" maxlength="180" value="{default}" aria-describedby="renameHint"></label><p id="renameHint">{default} uses each page name. The .webp extension is added automatically.</p><p>Preview: <strong data-preview></strong></p><div class="rename-actions"><button type="button" data-cancel>Cancel</button><button type="button" data-save>Save</button></div>';
  document.querySelector('aside.left').append(renamePanel);const renameInput=renamePanel.querySelector('input'),renameScope=renamePanel.querySelector('[data-scope]');
  function updateRenamePreview(){renamePanel.querySelector('[data-preview]').textContent=AbkImageExportNames.makeName(renameTarget?.name,renameInput.value)}
  function closeRename(){renamePanel.hidden=true;document.querySelector('aside.left').classList.remove('rename-editing')}
  renameInput.addEventListener('input',updateRenamePreview);renamePanel.querySelector('[data-cancel]').onclick=closeRename;
  renamePanel.querySelector('[data-save]').onclick=()=>{const formula=renameInput.value.trim()||'{default}';if(renameScope.value==='all'){renameTemplate=formula;for(const page of batch.pages)delete page.renameTemplate}else if(batch.pages.includes(renameTarget)){renameTarget.renameTemplate=formula}closeRename();renderBatch()};
  const blurTool=button('','Blur an image layer',()=>{blurEdits.clear();blurPanel.hidden=false;document.querySelector('aside.left').classList.add('blur-editing');blurTool.classList.add('active');updateBlurPanel()});blurTool.className='tool';const blurIcon=document.createElement('span');blurIcon.className='icon';blurIcon.textContent='◌';const blurLabel=document.createElement('span');blurLabel.className='tool-label';blurLabel.textContent='Blur';blurTool.append(blurIcon,blurLabel);$('removeBg').before(blurTool);
  const effectsToolbar=document.createElement('div');effectsToolbar.id='image-effects-toolbar';effectsToolbar.className='image-effects-toolbar';effectsToolbar.hidden=true;effectsToolbar.setAttribute('role','toolbar');effectsToolbar.setAttribute('aria-label','Selected image tools');
  const effectsBlur=button('◌  Blur','Blur selected image',()=>blurTool.click());
  const effectsRemove=button('Remove Background AI','Remove background from the selected image',()=>{
    if(didRemoveBackground(selected()))openBackgroundCleanup();else quickRemoveBackground();
  });
  effectsToolbar.append(effectsBlur,effectsRemove);document.querySelector('.workspace-bar .spacer').before(effectsToolbar);
  const blurPanel=document.createElement('section');blurPanel.className='blur-panel';blurPanel.hidden=true;blurPanel.setAttribute('aria-label','Blur controls');blurPanel.innerHTML='<h3>Blur</h3><p class="muted" data-blur-status>Select an unlocked image layer.</p><div data-blur-controls hidden><div class="blur-actions"><button type="button" data-mode="brush">Brush</button><button type="button" data-mode="whole">Whole image</button></div><div data-brush-settings><div class="blur-actions"><button type="button" data-brush="paint">Round brush</button><button type="button" data-brush="region" title="Drag a rectangle; hold Shift for a square">Rectangle</button><button type="button" data-brush="erase">Erase</button></div><label data-brush-size>Brush size <output data-size-value>20</output><input type="range" min="1" max="100" value="20" data-size></label><label>Strength <output data-strength-value>25</output><input type="range" min="1" max="100" value="25" data-strength></label></div><label data-whole-settings hidden>Blur intensity <output data-whole-value>0</output><input type="range" min="0" max="100" value="0" data-whole></label><button class="blur-reset" type="button" data-reset>Remove blur</button></div><div class="blur-actions blur-footer"><button type="button" data-cancel-blur>Cancel</button><button type="button" data-save-blur>Save</button></div>';
  document.querySelector('aside.left').append(blurPanel);const blurSettings={brush:'paint',size:10,strength:100,stroke:null};
  let quickRectangleKey=null;
  effectsBlur.title='Blur selected image · Hold B, move the pointer, release B to blur';
  blurTool.title='Hold B, move the pointer, release B to blur · No mouse button needed';
  blurPanel.querySelector('[data-size]').value=blurSettings.size;blurPanel.querySelector('[data-size-value]').textContent=blurSettings.size;blurPanel.querySelector('[data-strength]').value=blurSettings.strength;blurPanel.querySelector('[data-strength-value]').textContent=blurSettings.strength;
  const blurEdits=new Map();
  function captureBlur(layer){if(!blurEdits.has(layer))blurEdits.set(layer,{page:batch.current,blur:layer.blur===undefined?undefined:JSON.parse(JSON.stringify(layer.blur))})}
  function finishBlur(cancel){
    if(cancel){
      storePage();const affected=new Set();
      for(const [layer,entry] of blurEdits){if(!entry.page.layers.includes(layer))continue;if(!affected.has(entry.page)){entry.page.undo.push(JSON.stringify(entry.page.layers.map(({image,...item})=>item)));if(entry.page.undo.length>25)entry.page.undo.shift();entry.page.redo.length=0;affected.add(entry.page)}if(entry.blur===undefined)delete layer.blur;else layer.blur=JSON.parse(JSON.stringify(entry.blur))}
    }
    blurEdits.clear();blurSettings.stroke=null;drawBrushPreview(null);blurPanel.hidden=true;blurTool.classList.remove('active');document.querySelector('aside.left').classList.remove('blur-editing');render();
  }
  blurPanel.querySelector('[data-cancel-blur]').onclick=()=>finishBlur(true);
  blurPanel.querySelector('[data-save-blur]').onclick=()=>finishBlur(false);
  const brushCursor=document.createElement('div');brushCursor.className='blur-cursor';brushCursor.hidden=true;brushCursor.setAttribute('aria-hidden','true');stage.append(brushCursor);let brushPointer=null;
  const brushPreview=document.createElement('canvas');brushPreview.width=brushPreview.height=S;brushPreview.className='blur-stroke-preview';brushPreview.setAttribute('aria-hidden','true');stage.append(brushPreview);const brushPreviewContext=brushPreview.getContext('2d');
  function drawBrushPreview(active){const c=brushPreviewContext;c.clearRect(0,0,S,S);if(!active?.started)return;const l=active.layer,crop=AbkLayerEditor.cropOf(l);c.save();c.translate(l.x,l.y);c.rotate(l.angle*Math.PI/180);c.beginPath();c.rect(-l.w/2,-l.h/2,l.w,l.h);c.clip();c.strokeStyle='rgba(0,239,135,.48)';c.shadowColor='rgba(0,239,135,.7)';c.lineCap='round';c.lineJoin='round';for(const stroke of active.previewStrokes){if(stroke.points.length<2)continue;c.lineWidth=l.w*stroke.size/(100*crop.w);c.shadowBlur=Math.min(28,c.lineWidth*.2);c.beginPath();stroke.points.forEach((p,i)=>{const x=((p.x-crop.x)/crop.w-.5)*l.w,y=((p.y-crop.y)/crop.h-.5)*l.h;if(i)c.lineTo(x,y);else c.moveTo(x,y)});c.stroke()}c.restore()}
  function refreshBrushCursor(){const layer=selected(),visible=!quickRectangleKey&&blurSettings.brush!=='region'&&!!brushPointer&&!blurPanel.hidden&&!!layer?.image&&!layer.locked&&layer.visible&&currentBlur(layer).mode==='brush'&&(!!blurSettings.stroke||hit(layer,point(brushPointer)));brushCursor.hidden=!visible;canvas.classList.toggle('blur-cursor-visible',visible);if(!visible)return;const rect=canvas.getBoundingClientRect(),stageRect=stage.getBoundingClientRect(),diameter=layer.w*blurSettings.size/100*rect.width/S;brushCursor.style.width=`${diameter}px`;brushCursor.style.height=`${diameter}px`;brushCursor.style.left=`${brushPointer.clientX-stageRect.left}px`;brushCursor.style.top=`${brushPointer.clientY-stageRect.top}px`}
  function exitQuickRectangle(){
    if(!quickRectangleKey)return;
    quickRectangleKey=null;stage.classList.remove('quick-rectangle-mode');
    const active=blurSettings.stroke;
    if(active?.quick){
      blurSettings.stroke=null;drawBrushPreview(null);
      if(!active.keyboard&&canvas.hasPointerCapture(active.pointer))canvas.releasePointerCapture(active.pointer);
    }
    refreshBrushCursor();
  }
  document.addEventListener('keydown',event=>{
    if(quickRectangleKey&&event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();exitQuickRectangle();return}
    const key=event.key?.toLowerCase();
    if((key!=='b'&&key!=='r')||quickRectangleKey||event.repeat||event.ctrlKey||event.metaKey||event.altKey||
        isEditing(event.target)||modalOpen()||batch.busy||quickBackgroundJob?.running||
        blurSettings.stroke||state.drag||controlDrag||groupDrag)return;
    if(!brushPointer)return;
    event.preventDefault();quickRectangleKey=key;stage.classList.add('quick-rectangle-mode');refreshBrushCursor();
    startBlurStroke({...brushPointer,button:0,shiftKey:event.shiftKey,preventDefault(){},stopImmediatePropagation(){}},true);
    if(!blurSettings.stroke)exitQuickRectangle();
  });
  document.addEventListener('keyup',event=>{if(event.key?.toLowerCase()!==quickRectangleKey)return;const active=blurSettings.stroke;if(active?.keyboard)finishBlurStroke('pointerup',{...active.end,shiftKey:event.shiftKey},true);exitQuickRectangle()});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)exitQuickRectangle()});
  window.addEventListener('blur',exitQuickRectangle);
  canvas.addEventListener('pointermove',event=>{brushPointer={clientX:event.clientX,clientY:event.clientY};refreshBrushCursor()},true);
  canvas.addEventListener('pointerenter',event=>{brushPointer={clientX:event.clientX,clientY:event.clientY};refreshBrushCursor()});
  canvas.addEventListener('pointerleave',()=>{brushPointer=null;refreshBrushCursor()});
  function currentBlur(layer){return layer.blur||{mode:'brush',whole:0,strokes:[]}}
  function updateBlurPanel(){if(blurPanel.hidden){canvas.classList.remove('blur-paint');refreshBrushCursor();return}const layer=selected(),valid=!!layer?.image&&!layer.locked&&layer.visible,controls=blurPanel.querySelector('[data-blur-controls]');controls.hidden=!valid;blurPanel.querySelector('[data-blur-status]').hidden=valid;if(!valid){canvas.classList.remove('blur-paint');refreshBrushCursor();return}const blur=currentBlur(layer);blurPanel.querySelector('[data-brush-size]').hidden=blurSettings.brush==='region';blurPanel.querySelectorAll('[data-mode]').forEach(b=>b.classList.toggle('active',b.dataset.mode===blur.mode));blurPanel.querySelectorAll('[data-brush]').forEach(b=>b.classList.toggle('active',b.dataset.brush===blurSettings.brush));blurPanel.querySelector('[data-brush-settings]').hidden=blur.mode!=='brush';blurPanel.querySelector('[data-whole-settings]').hidden=blur.mode!=='whole';blurPanel.querySelector('[data-whole]').value=blur.whole||0;blurPanel.querySelector('[data-whole-value]').textContent=blur.whole||0;canvas.classList.toggle('blur-paint',blur.mode==='brush');refreshBrushCursor()}
  blurPanel.querySelectorAll('[data-mode]').forEach(b=>b.addEventListener('click',()=>{const layer=selected();if(!layer?.image||layer.locked)return;captureBlur(layer);remember();layer.blur={...currentBlur(layer),mode:b.dataset.mode};render()}));
  for(const brush of ['paint','region','erase'])blurPanel.querySelector(`[data-brush="${brush}"]`).addEventListener('click',()=>{blurSettings.brush=brush;updateBlurPanel()});
  for(const key of ['size','strength'])blurPanel.querySelector(`[data-${key}]`).addEventListener('input',event=>{blurSettings[key]=Number(event.target.value);blurPanel.querySelector(`[data-${key}-value]`).textContent=event.target.value;refreshBrushCursor()});
  blurPanel.querySelector('[data-whole]').addEventListener('change',event=>{const layer=selected();if(!layer?.image||layer.locked)return;captureBlur(layer);remember();layer.blur={...currentBlur(layer),mode:'whole',whole:Number(event.target.value)};render()});
  blurPanel.querySelector('[data-reset]').addEventListener('click',()=>{const layer=selected();if(!layer?.image||layer.locked)return;captureBlur(layer);remember();layer.blur={mode:currentBlur(layer).mode,whole:0,strokes:[]};render()});
  function imagePoint(layer,p){const a=-layer.angle*Math.PI/180,dx=p.x-layer.x,dy=p.y-layer.y,crop=AbkLayerEditor.cropOf(layer);return{x:crop.x+((dx*Math.cos(a)-dy*Math.sin(a))/layer.w+.5)*crop.w,y:crop.y+((dx*Math.sin(a)+dy*Math.cos(a))/layer.h+.5)*crop.h}}
  function blurPoint(layer,event){
    const p=imagePoint(layer,point(event)),crop=AbkLayerEditor.cropOf(layer);
    return {x:Math.max(crop.x,Math.min(crop.x+crop.w,p.x)),y:Math.max(crop.y,Math.min(crop.y+crop.h,p.y))};
  }
  function rectangleEnd(active,event){
    const end=blurPoint(active.layer,event);if(!event.shiftKey)return end;
    const crop=AbkLayerEditor.cropOf(active.layer),sx=active.layer.w/crop.w,sy=active.layer.h/crop.h,a=active.start;
    const dx=end.x-a.x,dy=end.y-a.y,side=Math.min(Math.abs(dx)*sx,Math.abs(dy)*sy);
    return {x:a.x+Math.sign(dx)*side/sx,y:a.y+Math.sign(dy)*side/sy};
  }
  function drawRectanglePreview(active,end){
    drawBrushPreview(null);
    const l=active.layer,crop=AbkLayerEditor.cropOf(l),a=active.start,c=brushPreviewContext;
    const x=((Math.min(a.x,end.x)-crop.x)/crop.w-.5)*l.w,y=((Math.min(a.y,end.y)-crop.y)/crop.h-.5)*l.h;
    const w=Math.abs(end.x-a.x)*l.w/crop.w,h=Math.abs(end.y-a.y)*l.h/crop.h;
    c.save();c.translate(l.x,l.y);c.rotate(l.angle*Math.PI/180);
    c.fillStyle=active.quick==='r'?'rgba(255,169,68,.25)':'rgba(0,239,135,.28)';
    c.strokeStyle=active.quick==='r'?'#ffa944':'#00ef87';c.lineWidth=2;
    c.fillRect(x,y,w,h);c.strokeRect(x,y,w,h);c.restore();
  }
  function appendRectangleErasure(layer,a,b){
    const rects=layer.rectangleErasures||[];
    if(rects.length>=maxRectangleErasures){notify('This layer has reached its rectangle erasure limit.');return}
    remember();
    const clamp=n=>Math.max(0,Math.min(1,n));
    layer.rectangleErasures=[...rects,[Math.min(a.x,b.x),Math.min(a.y,b.y),Math.max(a.x,b.x),Math.max(a.y,b.y)].map(clamp)];
  }
  function appendBlurStroke(layer,stroke,quick=false){
    if(!quick||!blurPanel.hidden)captureBlur(layer);
    remember();const blur=currentBlur(layer);
    layer.blur={...blur,mode:quick?'brush':blur.mode,strokes:[...(blur.strokes||[]),stroke]};
  }
  function startBlurStroke(event,keyboard=false){
    if(event.button!==0)return;
    const quick=quickRectangleKey,p=point(event),layer=quick&&blurPanel.hidden?canvasLayer(p):selected();
    if(quick){event.stopImmediatePropagation();event.preventDefault()}
    if(quick&&!keyboard)return;
    if(blurSettings.stroke||batch.busy||modalOpen()||quickBackgroundJob?.running||
        (blurPanel.hidden&&!quick)||!layer?.image||layer.type!=='image'||layer.locked||!layer.visible||!hit(layer,p))return;
    const blur=currentBlur(layer);
    if(quick!=='r'&&blur.mode!=='brush'&&(!quick||blur.whole>0)){
      if(quick)notify('Switch to Brush before adding rectangles to a whole-image blur.');
      return;
    }
    if(!quick){event.stopImmediatePropagation();event.preventDefault()}
    const start=blurPoint(layer,event);
    blurSettings.stroke={layer,page:batch.current,quick,keyboard,end:{clientX:event.clientX,clientY:event.clientY},region:!!quick||blurSettings.brush==='region',pointer:event.pointerId,start,last:start,startX:event.clientX,startY:event.clientY,stroke:null,started:false,previewStrokes:[]};
    if(!keyboard)canvas.setPointerCapture(event.pointerId);
  }
  canvas.addEventListener('pointerdown',event=>startBlurStroke(event),true);
  canvas.addEventListener('pointermove',event=>{const active=blurSettings.stroke;if(!active||(!active.keyboard&&active.pointer!==event.pointerId))return;active.end={clientX:event.clientX,clientY:event.clientY};event.stopImmediatePropagation();if(active.region){drawRectanglePreview(active,rectangleEnd(active,event));return}if(!active.started&&Math.hypot(event.clientX-active.startX,event.clientY-active.startY)<2)return;const layer=active.layer,crop=AbkLayerEditor.cropOf(layer),size=blurSettings.size*crop.w,next=blurPoint(layer,event);if(!active.started){captureBlur(layer);remember();active.started=true}if(!active.stroke||active.stroke.size!==size||active.stroke.strength!==blurSettings.strength||active.stroke.erase!==(blurSettings.brush==='erase')){const blur=currentBlur(layer),stroke={erase:blurSettings.brush==='erase',size,strength:blurSettings.strength,points:[active.last]};layer.blur={...blur,strokes:[...(blur.strokes||[]),stroke]};active.stroke=stroke;active.previewStrokes.push(stroke)}active.stroke.points.push(next);active.last=next;draw(ctx,false);drawBrushPreview(active)},true);
  document.addEventListener('wheel',event=>{if(!blurSettings.stroke||blurSettings.stroke.region||blurPanel.hidden)return;event.preventDefault();const step=event.deltaMode===0?Math.max(1,Math.min(10,Math.ceil(Math.abs(event.deltaY)/40))):2;blurSettings.size=Math.max(1,Math.min(100,blurSettings.size+(event.deltaY<0?step:-step)));blurPanel.querySelector('[data-size]').value=blurSettings.size;blurPanel.querySelector('[data-size-value]').textContent=blurSettings.size;refreshBrushCursor()},{passive:false});
  function finishBlurStroke(type,event,keyboard=false){
    const active=blurSettings.stroke;if(!active||active.keyboard!==keyboard||(!keyboard&&active.pointer!==event.pointerId))return;
    event.stopImmediatePropagation?.();blurSettings.stroke=null;const layer=active.layer;
    const sameTarget=active.quick?active.page===batch.current&&state.layers.includes(layer):selected()===layer;
    if(type==='pointerup'&&sameTarget&&!layer.locked&&layer.visible){
      if(active.region){
        const end=rectangleEnd(active,event),a=active.start;
        if(Math.abs(end.x-a.x)>0&&Math.abs(end.y-a.y)>0){
          if(active.quick==='r')appendRectangleErasure(layer,a,end);
          else appendBlurStroke(layer,{shape:'rectangle',erase:false,strength:blurSettings.strength,points:[a,end]},active.quick);
        }
      }else if(!active.started){
        appendBlurStroke(layer,{erase:blurSettings.brush==='erase',size:blurSettings.size*AbkLayerEditor.cropOf(layer).w,strength:blurSettings.strength,points:[active.start]});
      }
    }
    drawBrushPreview(null);render();
  }
  for(const type of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,event=>finishBlurStroke(type,event),true);
  const backgroundDialog=$('backgroundDialog');let backgroundJob=null,backgroundModel='u2net';
  let quickBackgroundJob=null;
  const cleanupDialog=$('cleanupDialog'),cleanupCanvas=$('cleanupCanvas'),cleanupCtx=cleanupCanvas.getContext('2d');
  const cleanupSurface=$('cleanupSurface'),cleanupCursor=$('cleanupCursor'),cleanupSize=$('cleanupSize');
  const cleanupApply=$('cleanupApply'),cleanupStatus=$('cleanupStatus'),cleanupErase=$('cleanupErase'),cleanupRestore=$('cleanupRestore');
  let cleanupJob=null,cleanupMode='erase';

  function didRemoveBackground(layer){
    // Projects saved before this toggle kept the pre-AI source but not an explicit AI status.
    return !!layer&&(layer.backgroundRemoved===true||
      (layer.backgroundRemoved!==false&&!!layer.originalSrc&&layer.src!==layer.originalSrc));
  }
  function syncBackgroundAction(layer=selected()){
    const removed=didRemoveBackground(layer);
    effectsRemove.textContent=removed?'Background Cleanup':'Remove Background AI';
    effectsRemove.title=(removed?'Brush away leftover background':'Remove background using AI')+' · Hold R, move the pointer, release R to erase';
    effectsRemove.disabled=!!quickBackgroundJob||!layer?.image||layer.type!=='image'||layer.locked||!layer.visible;
  }
  function applyRemovedBackground(layer,source,src,image){
    layer.originalSrc=layer.originalSrc||source;
    layer.src=src;layer.image=image;layer.backgroundRemoved=true;
  }

  function setCleanupMode(mode){
    cleanupMode=mode;
    cleanupErase.setAttribute('aria-pressed',String(mode==='erase'));
    cleanupRestore.setAttribute('aria-pressed',String(mode==='restore'));
    cleanupStatus.textContent=mode==='erase'?'Brush over unwanted pixels to make them transparent.':'Brush to restore pixels from before this cleanup session.';
  }
  function openBackgroundCleanup(){
    if(batch.busy||backgroundJob||quickBackgroundJob||!blurPanel.hidden||modalOpen()){
      notify('Finish the current operation first.');return;
    }
    const layer=selected();
    if(!layer?.image||layer.type!=='image'||layer.locked||!layer.visible||!didRemoveBackground(layer)){
      notify('Select an unlocked image with its background already removed.');return;
    }
    const width=layer.image.naturalWidth||layer.image.width,height=layer.image.naturalHeight||layer.image.height;
    if(!width||!height||width*height>50000000){notify('This image is too large for the cleanup brush.');return}
    try{
      cleanupCanvas.width=width;cleanupCanvas.height=height;
      cleanupCtx.drawImage(layer.image,0,0,width,height);
      clearRectangleErasures(cleanupCtx,layer.rectangleErasures,width,height);
      cleanupJob={layer,page:batch.current,source:layer.src,image:layer.image,rects:layer.rectangleErasures,stroke:null,dirty:false,saving:false};
      cleanupApply.disabled=true;cleanupCursor.hidden=true;setCleanupMode('erase');cleanupDialog.showModal();
    }catch(_){cleanupJob=null;notify('Could not open the image for cleanup.')}
  }
  function cleanupBrushPoint(event){
    const bounds=cleanupCanvas.getBoundingClientRect(),sx=cleanupCanvas.width/bounds.width,sy=cleanupCanvas.height/bounds.height;
    if(!Number.isFinite(sx)||!Number.isFinite(sy))return null;
    return {x:Math.max(0,Math.min(cleanupCanvas.width,(event.clientX-bounds.left)*sx)),
      y:Math.max(0,Math.min(cleanupCanvas.height,(event.clientY-bounds.top)*sy)),radius:Number(cleanupSize.value)*sx/2};
  }
  function paintCleanupSegment(job,stroke,end){
    const a=stroke.last,b=end,r=stroke.radius,angle=Math.atan2(b.y-a.y,b.x-a.x);
    const c=cleanupCtx,w=cleanupCanvas.width,h=cleanupCanvas.height;
    c.save();c.beginPath();
    if(a.x===b.x&&a.y===b.y)c.arc(a.x,a.y,r,0,Math.PI*2);
    else{
      const nx=-Math.sin(angle)*r,ny=Math.cos(angle)*r;
      c.moveTo(a.x+nx,a.y+ny);c.lineTo(b.x+nx,b.y+ny);
      c.arc(b.x,b.y,r,angle+Math.PI/2,angle-Math.PI/2,true);
      c.lineTo(a.x-nx,a.y-ny);
      c.arc(a.x,a.y,r,angle-Math.PI/2,angle+Math.PI/2,true);
    }
    c.closePath();c.clip();c.clearRect(0,0,w,h);
    if(stroke.mode==='restore'){
      c.drawImage(job.image,0,0,w,h);clearRectangleErasures(c,job.rects,w,h);
    }
    c.restore();stroke.last=end;job.dirty=true;cleanupApply.disabled=false;
  }
  function showCleanupCursor(event){
    const bounds=cleanupSurface.getBoundingClientRect(),size=Number(cleanupSize.value);
    cleanupCursor.style.left=(event.clientX-bounds.left)+'px';
    cleanupCursor.style.top=(event.clientY-bounds.top)+'px';
    cleanupCursor.style.width=cleanupCursor.style.height=size+'px';
    cleanupCursor.hidden=false;
  }
  cleanupErase.onclick=()=>setCleanupMode('erase');
  cleanupRestore.onclick=()=>setCleanupMode('restore');
  cleanupSize.oninput=()=>{$('cleanupSizeValue').textContent=cleanupSize.value};
  cleanupCanvas.addEventListener('pointerdown',event=>{
    const job=cleanupJob;
    if(event.button!==0||!job||job.saving||job.stroke)return;
    const point=cleanupBrushPoint(event);if(!point)return;
    event.preventDefault();cleanupCanvas.setPointerCapture(event.pointerId);
    const stroke={pointer:event.pointerId,last:point,radius:point.radius,mode:cleanupMode};
    job.stroke=stroke;paintCleanupSegment(job,stroke,point);showCleanupCursor(event);
  });
  cleanupCanvas.addEventListener('pointermove',event=>{
    const job=cleanupJob;if(!job||job.saving)return;
    showCleanupCursor(event);
    const stroke=job.stroke;if(!stroke||stroke.pointer!==event.pointerId)return;
    const point=cleanupBrushPoint(event);if(point)paintCleanupSegment(job,stroke,point);
  });
  cleanupCanvas.addEventListener('pointerleave',()=>{cleanupCursor.hidden=true});
  for(const type of ['pointerup','pointercancel','lostpointercapture'])cleanupCanvas.addEventListener(type,event=>{
    const job=cleanupJob,stroke=job?.stroke;if(!stroke||stroke.pointer!==event.pointerId)return;
    job.stroke=null;
    if(type==='pointerup'){
      const point=cleanupBrushPoint(event);
      if(point&&(point.x!==stroke.last.x||point.y!==stroke.last.y))paintCleanupSegment(job,stroke,point);
    }
    cleanupCursor.hidden=true;
  });
  function discardCleanup(){
    cleanupJob=null;cleanupCursor.hidden=true;cleanupCanvas.width=cleanupCanvas.height=1;
  }
  $('cleanupCancel').onclick=()=>{discardCleanup();cleanupDialog.close()};
  cleanupDialog.addEventListener('close',()=>{if(!cleanupDialog.open)discardCleanup()});
  cleanupApply.onclick=async()=>{
    const job=cleanupJob;if(!job?.dirty||job.stroke||job.saving)return;
    job.saving=true;cleanupApply.disabled=true;
    try{
      const src=cleanupCanvas.toDataURL('image/png');
      if(!src.startsWith('data:image/png;base64,'))throw Error('Could not encode the image.');
      const image=await loadImage(src);
      if(cleanupJob!==job||!cleanupDialog.open)return;
      const {layer}=job;
      if(batch.current!==job.page||!state.layers.includes(layer)||layer.src!==job.source||layer.locked||!layer.visible)throw Error('The layer changed. Close the brush and try again.');
      remember();layer.src=src;layer.image=image;layer.backgroundRemoved=true;delete layer.rectangleErasures;
      discardCleanup();cleanupDialog.close();render();notify('Background cleanup applied. Use Undo to revert.');
    }catch(error){if(cleanupJob===job){job.saving=false;cleanupApply.disabled=false;cleanupStatus.textContent=error.message}}
  };
  const backgroundScan=document.createElement('div');backgroundScan.className='background-scan';backgroundScan.hidden=true;backgroundScan.setAttribute('aria-hidden','true');stage.append(backgroundScan);
  function refreshBackgroundScan(){const job=quickBackgroundJob,l=job?.layer;const show=!!(job?.running&&l&&batch.current===job.page&&state.layers.includes(l));backgroundScan.hidden=!show;if(!show)return;backgroundScan.style.left=`${l.x/S*100}%`;backgroundScan.style.top=`${l.y/S*100}%`;backgroundScan.style.width=`${l.w/S*100}%`;backgroundScan.style.height=`${l.h/S*100}%`;backgroundScan.style.transform=`translate(-50%, -50%) rotate(${l.angle}deg)`}
  const renderBeforeScan=render;render=function(){renderBeforeScan();refreshBackgroundScan()};
  async function quickRemoveBackground(){
    const layer=selected(),page=batch.current,model=backgroundModel;
    if(quickBackgroundJob||batch.busy||backgroundJob){notify('Wait for the current background removal to finish.');return}
    if(!layer?.image||layer.type!=='image'||layer.locked||!layer.visible){notify('Select a visible, unlocked image layer first.');return}
    if(!/^data:image\/(png|jpeg|webp);base64,/i.test(layer.src||'')){notify('Use an uploaded local image.');return}
    const job={layer,page,model,source:layer.src,running:false,worker:null};quickBackgroundJob=job;effectsRemove.disabled=true;
    const finish=()=>{job.worker?.terminate();job.worker=null;if(quickBackgroundJob===job)quickBackgroundJob=null;syncBackgroundAction();refreshBackgroundScan()};
    try{
      if(!await AbkBackgroundModels.isReady(model)){finish();notify('Selected model is not downloaded. Open Remove background on the left to download it.');return}
      if(batch.current!==page||!page.layers.includes(layer)||layer.src!==job.source||layer.locked){finish();notify('The image changed. Select it and try again.');return}
      job.running=true;refreshBackgroundScan();job.worker=new Worker('abk-background-worker.js?v=3',{type:'module'});
      job.worker.onmessage=async event=>{
        if(quickBackgroundJob!==job)return;const message=event.data||{};
        if(message.type==='error'){finish();notify('Background removal failed: '+message.message);return}
        if(message.type!=='result')return;
        try{
          const {width,height,pixels}=message;if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width*height>50000000||!(pixels instanceof ArrayBuffer)||pixels.byteLength!==width*height*4)throw Error('Invalid image data');
          const output=document.createElement('canvas');output.width=width;output.height=height;output.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(pixels),width,height),0,0);
          const src=output.toDataURL('image/png'),image=await loadImage(src);
          if(quickBackgroundJob!==job)return;
          if(batch.current!==page||!state.layers.includes(layer)||layer.src!==job.source||layer.locked){finish();notify('The original layer changed; the result was not applied.');return}
          remember();applyRemovedBackground(layer,job.source,src,image);finish();render();notify('Background removed. Use Undo to restore.');
        }catch(error){finish();notify('Could not apply background removal: '+error.message)}
      };
      job.worker.onerror=()=>{if(quickBackgroundJob===job){finish();notify('Unable to run the model. Check your connection and try again.')}};
      job.worker.postMessage({type:'remove',src:job.source,model});
    }catch(error){finish();notify('Could not start background removal: '+error.message)}
  }
  function renderBackgroundRestore(){const layer=selected();syncBackgroundAction(layer);if(!layer?.originalSrc||!layer.image||!didRemoveBackground(layer))return;const restoreButton=button('Restore original image','Restore the original before background removal',async()=>{if(layer.locked){notify('Unlock the layer first.');return}const page=batch.current,source=layer.src;try{const image=await loadImage(layer.originalSrc);if(batch.current!==page||!state.layers.includes(layer)||layer.src!==source){notify('The layer changed; original image was not restored.');return}remember();layer.src=layer.originalSrc;layer.image=image;layer.backgroundRemoved=false;render();notify('Original image restored.')}catch(_){notify('Could not restore the original image.')}});properties.append(restoreButton)}
  function cancelBackgroundJob(){if(backgroundJob?.worker)backgroundJob.worker.terminate();backgroundJob=null;$('backgroundApply').disabled=true;}
  backgroundDialog.addEventListener('close',cancelBackgroundJob);$('backgroundCancel').onclick=()=>backgroundDialog.close();
  function startSingleBackground(){const layer=selected();if(batch.busy){notify('Wait until batch processing finishes.');return}if(!layer?.image){notify('Select an image layer first.');return}if(layer.locked||!layer.visible){notify('Select a visible, unlocked image layer.');return}if(!/^data:image\/(png|jpeg|webp);base64,/i.test(layer.src||'')){notify('Use an uploaded local image.');return}cancelBackgroundJob();const job={page:batch.current,layer,source:layer.src,model:backgroundModel,worker:null,result:null};backgroundJob=job;$('backgroundBefore').src=job.source;$('backgroundAfter').removeAttribute('src');$('backgroundStatus').textContent='Starting background removal…';$('backgroundProgress').removeAttribute('value');$('backgroundApply').disabled=true;backgroundDialog.showModal();try{job.worker=new Worker('abk-background-worker.js?v=3',{type:'module'});job.worker.onmessage=async event=>{if(backgroundJob!==job)return;const message=event.data||{};if(message.type==='status'){$('backgroundStatus').textContent=message.message;$('backgroundProgress').removeAttribute('value')}else if(message.type==='progress'){$('backgroundStatus').textContent=`Downloading model file: ${message.value}%`;$('backgroundProgress').value=message.value}else if(message.type==='ready'){$('backgroundStatus').textContent='Model ready. Processing image…';$('backgroundProgress').removeAttribute('value')}else if(message.type==='error'){$('backgroundStatus').textContent=`Could not remove background: ${message.message}. Check your connection and try again.`;job.worker.terminate();job.worker=null}else if(message.type==='result'){try{const {width,height,pixels}=message;if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width*height>50000000||!(pixels instanceof ArrayBuffer)||pixels.byteLength!==width*height*4)throw Error('Invalid image data');const output=document.createElement('canvas');output.width=width;output.height=height;output.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(pixels),width,height),0,0);job.result=output.toDataURL('image/png');$('backgroundAfter').src=job.result;$('backgroundStatus').textContent='Preview ready. Check the edges before applying.';$('backgroundProgress').value=100;$('backgroundApply').disabled=false}catch(error){$('backgroundStatus').textContent=`Could not prepare preview: ${error.message}`}finally{job.worker.terminate();job.worker=null}}};job.worker.onerror=()=>{if(backgroundJob!==job)return;$('backgroundStatus').textContent='Unable to load or run the AI model. Check your connection and use a local server.';job.worker.terminate();job.worker=null};job.worker.postMessage({type:'remove',src:job.source,model:job.model})}catch(_){$('backgroundStatus').textContent='This browser could not start the background-removal worker.'}};
  $('backgroundApply').onclick=async()=>{const job=backgroundJob;if(!job?.result)return;$('backgroundApply').disabled=true;try{const image=await loadImage(job.result);if(backgroundJob!==job||batch.current!==job.page||!state.layers.includes(job.layer)||job.layer.src!==job.source||job.layer.locked){if(backgroundJob===job)$('backgroundStatus').textContent='The original layer changed. Cancel and try again.';return}remember();applyRemovedBackground(job.layer,job.source,job.result,image);backgroundDialog.close();render();notify('Background removed. Undo or restore the original at any time.')}catch(_){if(backgroundJob===job){$('backgroundStatus').textContent='Could not apply the result. Try again.';$('backgroundApply').disabled=false}}};
  const batchDialog=$('backgroundBatchDialog'),batchList=$('bgBatchList'),batchStatus=$('bgBatchStatus'),batchProgress=$('bgBatchProgress');
  let backgroundBatch=null;
  function openBackgroundBatch(){
    if(batch.busy)return;storePage();batchList.replaceChildren();
    const entries=[];
    for(const [index,page] of batch.pages.entries())for(const layer of page.layers){
      if(layer.type!=='image'||!layer.image)continue;
      const row=document.createElement('label');row.className='bg-batch-item';
      const checkbox=document.createElement('input');checkbox.type='checkbox';
      const usable=layer.visible&&!layer.locked&&/^data:image\/(png|jpeg|webp);base64,/i.test(layer.src||'');checkbox.checked=usable;checkbox.disabled=!usable;
      const thumbnail=document.createElement('img');thumbnail.src=layer.src;thumbnail.alt='';
      const info=document.createElement('span'),name=document.createElement('strong'),status=document.createElement('small');
      name.textContent='Page '+(index+1)+' · '+pageDisplayName(page)+' / '+layer.name;status.textContent=usable?'Ready':'Unavailable: hidden, locked or unsupported image';
      info.append(name,status);row.append(checkbox,thumbnail,info);batchList.append(row);
      entries.push({page,layer,source:layer.src,checkbox,thumbnail,status,result:null});
    }
    backgroundBatch={entries,workers:new Set(),running:false,cancelled:false,model:backgroundModel};
    $('bgBatchConcurrency').value='2';
    $('bgBatchStart').disabled=!entries.some(entry=>!entry.checkbox.disabled);$('bgBatchApply').disabled=true;
    batchProgress.value=0;batchProgress.max=1;batchStatus.textContent=entries.length?'Choose images, then press Start.':'No image layers found.';
    batchDialog.showModal();
  }
  function stopBackgroundBatch(){
    const job=backgroundBatch;if(!job)return;job.cancelled=true;
    for(const worker of job.workers){worker.terminate();worker.cancelPending?.()}
    job.workers.clear();job.running=false;batch.busy=false;backgroundBatch=null;
  }
  batchDialog.addEventListener('close',stopBackgroundBatch);
  $('bgBatchCancel').onclick=()=>batchDialog.close();
  $('bgBatchSelectAll').onclick=()=>backgroundBatch?.entries.forEach(entry=>{if(!entry.checkbox.disabled)entry.checkbox.checked=true});
  $('bgBatchSelectNone').onclick=()=>backgroundBatch?.entries.forEach(entry=>{entry.checkbox.checked=false});
  async function batchWorkerTask(worker,entry,job){
    return new Promise((resolve,reject)=>{
      worker.cancelPending=()=>reject(new Error('Cancelled'));
      worker.onerror=()=>reject(new Error('AI worker could not run'));
      worker.onmessage=event=>{
        if(job.cancelled)return;const message=event.data||{};
        if(message.type==='status')entry.status.textContent=message.message;
        else if(message.type==='progress')entry.status.textContent='Downloading model: '+message.value+'%';
        else if(message.type==='error')reject(new Error(message.message||'Processing failed'));
        else if(message.type==='result'){
          try{
            const {width,height,pixels}=message;
            if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width*height>50000000||!(pixels instanceof ArrayBuffer)||pixels.byteLength!==width*height*4)throw Error('Invalid image data');
            const result=document.createElement('canvas');result.width=width;result.height=height;
            result.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(pixels),width,height),0,0);
            resolve(result.toDataURL('image/png'));
          }catch(error){reject(error)}
        }
      };
      worker.postMessage({type:'remove',src:entry.source,model:job.model});
    }).finally(()=>{worker.cancelPending=null});
  }
  $('bgBatchStart').onclick=async()=>{
    const job=backgroundBatch;if(!job||job.running)return;
    const selectedEntries=job.entries.filter(entry=>entry.checkbox.checked&&!entry.checkbox.disabled);
    if(!selectedEntries.length){batchStatus.textContent='Select at least one image.';return}
    const input=$('bgBatchConcurrency');
    if(!input.reportValidity())return;
    const count=Number(input.value);
    if(!Number.isInteger(count)||count<1||count>5){batchStatus.textContent='Choose between 1 and 5 images at once.';return}
    job.running=true;batch.busy=true;job.cancelled=false;$('bgBatchStart').disabled=true;$('bgBatchApply').disabled=true;
    input.disabled=$('bgBatchSelectAll').disabled=$('bgBatchSelectNone').disabled=true;
    job.entries.forEach(entry=>{entry.checkbox.disabled=true;entry.result=null});
    batchProgress.max=selectedEntries.length;batchProgress.value=0;
    let cursor=0,done=0,success=0;
    async function runner(){
      let worker;
      try{worker=new Worker('abk-background-worker.js?v=3',{type:'module'});job.workers.add(worker)}
      catch(error){while(!job.cancelled&&cursor<selectedEntries.length){const entry=selectedEntries[cursor++];entry.status.textContent='Could not start AI worker.';batchProgress.value=++done}return}
      while(!job.cancelled&&cursor<selectedEntries.length){
        const entry=selectedEntries[cursor++];entry.status.textContent='Processing…';
        try{const src=await batchWorkerTask(worker,entry,job);if(job.cancelled)break;entry.result=src;entry.thumbnail.src=src;entry.status.textContent='Ready to apply';success++}
        catch(error){
          if(job.cancelled)break;entry.status.textContent='Failed: '+error.message;
          worker.terminate();job.workers.delete(worker);
          try{worker=new Worker('abk-background-worker.js?v=3',{type:'module'});job.workers.add(worker)}
          catch(_){batchProgress.value=++done;while(cursor<selectedEntries.length){const pending=selectedEntries[cursor++];pending.status.textContent='Could not restart AI worker.';batchProgress.value=++done}break}
        }
        batchProgress.value=++done;batchStatus.textContent=done+' / '+selectedEntries.length+' processed · '+success+' ready';
      }
      worker.terminate();job.workers.delete(worker);
    }
    await Promise.all(Array.from({length:Math.min(count,selectedEntries.length)},()=>runner()));
    if(backgroundBatch!==job||job.cancelled)return;
    job.running=false;batch.busy=false;$('bgBatchApply').disabled=success===0;
    batchStatus.textContent=done+' / '+selectedEntries.length+' processed · '+success+' ready. Review previews and apply.';
  };
  $('bgBatchApply').onclick=async()=>{
    const job=backgroundBatch;if(!job||job.running)return;job.running=true;batch.busy=true;$('bgBatchApply').disabled=true;
    const affected=new Set();let applied=0,skipped=0;storePage();
    for(const entry of job.entries.filter(item=>item.result)){
      try{
        const image=await loadImage(entry.result);if(backgroundBatch!==job||job.cancelled)return;
        const {page,layer}=entry;
        if(!batch.pages.includes(page)||!page.layers.includes(layer)||layer.src!==entry.source||layer.locked){skipped++;continue}
        if(!affected.has(page)){page.undo.push(JSON.stringify(page.layers.map(({image,...item})=>item)));if(page.undo.length>25)page.undo.shift();page.redo.length=0;affected.add(page)}
        applyRemovedBackground(layer,entry.source,entry.result,image);applied++;
      }catch(_){skipped++}
    }
    if(backgroundBatch!==job||job.cancelled)return;
    job.running=false;batch.busy=false;batchDialog.close();render();
    notify('Background removed from '+applied+' image(s).'+(skipped?' Skipped '+skipped+'.':''));
  };
  let closeBackgroundScope=null;
  $('removeBg').onclick=(event)=>{
    if(batch.busy||quickBackgroundJob){notify('Wait for the current background removal to finish.');return}closeBackgroundScope?.();
    const panel=document.createElement('div');panel.className='bg-scope-popover';panel.setAttribute('role','group');panel.setAttribute('aria-label','Remove background scope and model');
    const label=document.createElement('label');label.textContent='AI model';const select=document.createElement('select');select.setAttribute('aria-label','AI model');
    for(const [value,text] of [['ormbg','ORMBG · ~44 MB'],['isnet','IS-Net General · ~179 MB'],['u2net','U²-Net · ~176 MB (default)'],['u2netp','U²-NetP · ~4.6 MB']]){const option=document.createElement('option');option.value=value;option.textContent=text;select.append(option)}
    select.value=backgroundModel;label.append(select);
    const modelRow=document.createElement('div');modelRow.className='model-download-row';
    const status=document.createElement('p');status.className='model-status';status.setAttribute('role','status');status.setAttribute('aria-live','polite');
    let controller=null,prepareWorker=null,rejectPrepare=null,checkVersion=0;
    const all=button('All pages','Choose image layers across all pages',()=>useModel(true));
    const download=button('Download model','Download and check this model',downloadModel);
    function closePanel(){controller?.abort();prepareWorker?.terminate();rejectPrepare?.(new Error('Cancelled'));panel.remove();if(closeBackgroundScope===closePanel)closeBackgroundScope=null}
    closeBackgroundScope=closePanel;
    const cancel=button('Cancel','Close',closePanel);
    modelRow.append(label,download);panel.append(modelRow,status,all,cancel);
    async function refresh(){
      const version=++checkVersion,id=select.value;all.disabled=download.disabled=true;download.hidden=true;status.textContent='Checking downloaded model…';
      try{const ready=await AbkBackgroundModels.isReady(id);if(version!==checkVersion||!panel.isConnected)return;all.disabled=!ready;download.disabled=ready;download.hidden=ready;status.textContent=ready?'Ready to use.':'Not downloaded. Download this model to use it.'}
      catch(error){if(version!==checkVersion||!panel.isConnected)return;status.textContent=error.message;download.hidden=false;download.disabled=true}
    }
    async function downloadModel(){
      const id=select.value;controller=new AbortController();const operation=controller;select.disabled=true;all.disabled=download.disabled=true;
      try{
        await AbkBackgroundModels.download(id,{signal:operation.signal,onStatus:text=>{status.textContent=text}});
        if(operation.signal.aborted||!panel.isConnected)throw new DOMException('Cancelled','AbortError');
        status.textContent='Download complete. Checking the model…';
        await new Promise((resolve,reject)=>{
          rejectPrepare=reject;prepareWorker=new Worker('abk-background-worker.js?v=3',{type:'module'});
          prepareWorker.onmessage=event=>{const message=event.data||{};if(message.type==='prepared')resolve();else if(message.type==='error')reject(new Error(message.message));else if(message.type==='status')status.textContent=message.message};
          prepareWorker.onerror=()=>reject(new Error('Could not initialize the model in this browser.'));
          prepareWorker.postMessage({type:'prepare',model:id});
        });
        prepareWorker.terminate();prepareWorker=null;rejectPrepare=null;
        if(operation.signal.aborted||!panel.isConnected)throw new DOMException('Cancelled','AbortError');
        await AbkBackgroundModels.markReady(id);
        if(panel.isConnected){select.disabled=false;controller=null;await refresh()}
      }catch(error){
        prepareWorker?.terminate();prepareWorker=null;rejectPrepare=null;controller=null;
        if(panel.isConnected){select.disabled=false;download.hidden=false;download.disabled=false;status.textContent=error.name==='AbortError'?'Download cancelled.':'Download or model check failed: '+error.message}
      }
    }
    async function useModel(batchMode){
      const id=select.value;all.disabled=true;
      try{if(!await AbkBackgroundModels.isReady(id)){await refresh();return}backgroundModel=id;closePanel();if(batchMode)openBackgroundBatch();else startSingleBackground()}
      catch(error){if(panel.isConnected)status.textContent=error.message}
    }
    select.onchange=()=>{backgroundModel=select.value;refresh()};
    document.body.append(panel);const anchor=event?.currentTarget||$('removeBg'),rect=anchor.getBoundingClientRect();panel.style.left=Math.max(8,Math.min(anchor===effectsRemove?rect.left:rect.right+8,window.innerWidth-panel.offsetWidth-8))+'px';panel.style.top=Math.max(8,(anchor===effectsRemove?rect.bottom+8:rect.top)+window.scrollY)+'px';
    refresh();
  };
  const editorClipboard={layer:null,token:''};
  function isEditing(target){return !!(target?.closest?.('input, textarea, select, [contenteditable]:not([contenteditable="false"])') || target?.isContentEditable)}
  function modalOpen(){return !!document.querySelector('dialog[open]')}
  async function importClipboardImages(files){let added=0;for(const file of files){try{await addImage(await fileData(file),file.name||'Pasted image');added++}catch(_){notify('Could not read one of the images.')}}if(added)notify(`Added ${added} image${added===1?'':'s'} as layer${added===1?'':'s'}.`)}
  document.addEventListener('copy',event=>{const layer=selected();if(!layer||layer.type==='information'||isEditing(event.target)||modalOpen()||batch.busy||!event.clipboardData)return;const token=`ABK-IMAGE-LAYER:${uid()}`;try{event.clipboardData.setData('text/plain',token);editorClipboard.layer={...layer};editorClipboard.token=token;event.preventDefault();notify('Layer copied in ABK Image.')}catch(_){notify('Could not copy the layer in this browser.')}});
  document.addEventListener('paste',event=>{if(isEditing(event.target)||modalOpen()||batch.busy||!event.clipboardData)return;const files=[...event.clipboardData.items].filter(item=>item.kind==='file'&&/^image\/(png|jpeg|webp)$/i.test(item.type)).map(item=>item.getAsFile()).filter(Boolean);if(files.length){event.preventDefault();importClipboardImages(files);return}if(editorClipboard.layer&&event.clipboardData.getData('text/plain')===editorClipboard.token){event.preventDefault();remember();const l={...editorClipboard.layer,id:uid(),name:editorClipboard.layer.name+' copy',x:editorClipboard.layer.x+25,y:editorClipboard.layer.y+25};state.layers.push(l);state.selected=l.id;render();notify('Layer pasted.')}});
  document.addEventListener('keydown',event=>{if(isEditing(event.target)||modalOpen()||batch.busy)return;const key=event.key.toLowerCase(),mod=event.ctrlKey||event.metaKey;if(mod&&!event.altKey){if(key==='g'&&blurPanel.hidden){event.preventDefault();closeLayerMenu();if(!event.repeat)(event.shiftKey?ungroupSelection:groupSelection)();return}if(key==='z'){event.preventDefault();(event.shiftKey?$('redo'):$('undo')).click();return}if(key==='y'&&!event.shiftKey){event.preventDefault();$('redo').click();return}if(key==='s'&&!event.shiftKey){event.preventDefault();$('save').click();return}return}if(event.altKey)return;if(key==='escape'){state.selected=null;render();return}const layer=selected();if(!layer||layer.type==='information')return;if(key==='delete'||key==='backspace'){event.preventDefault();if(layer.locked){notify('Unlock the layer first.');return}remember();state.layers=state.layers.filter(item=>item!==layer);state.selected=state.layers.at(-1)?.id||null;render();return}const arrows={arrowleft:[-1,0],arrowright:[1,0],arrowup:[0,-1],arrowdown:[0,1]};if(arrows[key]){event.preventDefault();if(layer.locked){notify('Unlock the layer first.');return}remember();const step=event.shiftKey?10:1;layer.x+=arrows[key][0]*step;layer.y+=arrows[key][1]*step;render()}});
  const dropTarget=document.querySelector('.workspace');
  ['dragenter','dragover'].forEach(type=>dropTarget.addEventListener(type,event=>{if(![...event.dataTransfer.types].includes('Files'))return;event.preventDefault();event.dataTransfer.dropEffect='copy';dropTarget.classList.add('drag-over')}));
  dropTarget.addEventListener('dragleave',event=>{if(!dropTarget.contains(event.relatedTarget))dropTarget.classList.remove('drag-over')});
  dropTarget.addEventListener('drop',event=>{event.preventDefault();dropTarget.classList.remove('drag-over');if(batch.busy||modalOpen())return;const files=[...event.dataTransfer.files].filter(file=>/^image\/(png|jpeg|webp)$/i.test(file.type));if(files.length)importClipboardImages(files);else notify('Drop PNG, JPG or WebP image files.')});
  function renamePage(page,x,y){
    const form=document.createElement('form');form.className='export-size-popover';
    form.innerHTML='<strong>Rename page</strong><label>Editable name<input type="text" maxlength="120" required></label><p>The fixed text from Rename files stays unchanged.</p><div><button type="button" data-cancel>Cancel</button><button class="primary" type="submit">Save</button></div>';
    document.body.append(form);const field=form.querySelector('input');field.value=page.name;
    form.style.left=Math.max(8,Math.min(x,window.innerWidth-form.offsetWidth-8))+'px';
    form.style.top=Math.max(8,y+window.scrollY-form.offsetHeight-8)+'px';
    const close=()=>{document.removeEventListener('keydown',onKey,true);form.remove()};
    const onKey=e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close()}};
    document.addEventListener('keydown',onKey,true);form.querySelector('[data-cancel]').onclick=close;
    form.onsubmit=e=>{e.preventDefault();const name=field.value.trim();if(!name){field.setCustomValidity('Enter a page name.');field.reportValidity();return}page.name=name;close();renderBatch()};
    field.oninput=()=>field.setCustomValidity('');field.focus();field.select();
  }
  const watermarkScope=document.createElement('label');watermarkScope.className='watermark-scope';
  watermarkScope.innerHTML='Apply to<select><option value="current">Current page</option><option value="all">All existing pages</option></select>';
  $('watermarkDialog').insertBefore(watermarkScope,$('watermarkLibrary'));
  const removeWatermark=button('Remove watermark','Remove from selected pages',()=>{changeWatermarks(null);$('watermarkDialog').close()});
  $('watermarkOther').before(removeWatermark);
  function openWatermarkDialog(removing){
    $('watermarkDialog').querySelector('h2').textContent=removing?'Remove watermark':'Choose a watermark';
    $('watermarkLibrary').hidden=removing;$('watermarkOther').hidden=removing;removeWatermark.hidden=!removing;
    watermarkScope.querySelector('select').value='current';$('watermarkDialog').showModal();
  }
  async function applyWatermark(src){const image=await loadImage(src);changeWatermarks({src,image})}
  function changeWatermarks(asset){
    if(batch.busy)return;
    storePage();const pages=watermarkScope.querySelector('select').value==='all'?batch.pages:[batch.current];
    for(const page of pages){
      if(!asset&&!page.layers.some(layer=>layer.type==='watermark'))continue;
      page.undo.push(JSON.stringify(page.layers.map(({image,...layer})=>layer)));if(page.undo.length>25)page.undo.shift();page.redo.length=0;
      const ordinary=page.layers.filter(layer=>layer.type!=='watermark');
      if(asset)ordinary.push({id:uid(),name:'Watermark',type:'watermark',src:asset.src,image:asset.image,x:500,y:500,w:1000,h:1000,angle:0,opacity:1,visible:true,locked:true});
      page.layers.splice(0,page.layers.length,...ordinary);
      if(!page.layers.some(layer=>layer.id===page.selected))page.selected=null;
    }
    state.layers=batch.current.layers;state.selected=batch.current.selected;render();
  }
  let groupDrag=null;
  canvas.addEventListener('pointerdown',event=>{
    if(event.button!==0||batch.busy||!blurPanel.hidden||groupDrag)return;
    const p=point(event),layer=canvasLayer(p);
    if(event.shiftKey){event.preventDefault();event.stopImmediatePropagation();selectLayer(layer,true);render();return}
    if(!layer?.groupId&&!(layer&&state.extra.size&&members().includes(layer)))return;
    event.preventDefault();event.stopImmediatePropagation();
    if(!members().includes(layer))selectLayer(layer);
    const items=members();render();if(items.length<2||!items.every(editable))return;
    groupDrag={page:batch.current,pointer:event.pointerId,items,last:p,started:false};canvas.setPointerCapture(event.pointerId);
  },true);
  canvas.addEventListener('pointermove',event=>{
    const d=groupDrag;if(!d||d.pointer!==event.pointerId||d.page!==batch.current||!d.items.every(l=>state.layers.includes(l)&&editable(l)))return;
    const p=point(event),dx=p.x-d.last.x,dy=p.y-d.last.y;if(!dx&&!dy)return;
    if(!d.started){remember();d.started=true}
    for(const l of d.items){l.x+=dx;l.y+=dy}d.last=p;draw(ctx,false);updateOverlay();
  },true);
  for(const type of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,event=>{if(groupDrag?.pointer!==event.pointerId)return;groupDrag=null;render()},true);
  document.addEventListener('keydown',event=>{
    if(!blurPanel.hidden||batch.busy||modalOpen()||isEditing(event.target)||event.ctrlKey||event.metaKey||event.altKey)return;
    const offset={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[event.key],items=members();
    if(!offset||items.length<2)return;
    event.preventDefault();if(!items.every(editable))return;
    remember();for(const l of items){l.x+=offset[0]*(event.shiftKey?10:1);l.y+=offset[1]*(event.shiftKey?10:1)}render();
  });
  render();
})();

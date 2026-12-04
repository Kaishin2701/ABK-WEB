(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.AbkLayerGroup=factory()})(typeof globalThis==='object'?globalThis:this,function(){
  'use strict';
  const eligible=layer=>layer&&!['watermark','information'].includes(layer.type)&&!layer.locked;
  function group(layers,ids,groupId){
    const selected=layers.filter(layer=>ids.includes(layer.id));
    if(!groupId||selected.length<2||selected.length!==new Set(ids).size||selected.some(layer=>!eligible(layer)||layer.groupId))return false;
    for(const layer of selected)layer.groupId=groupId;
    return true;
  }
  function ungroup(layers,groupId){if(!groupId)return false;let changed=false;for(const layer of layers)if(layer.groupId===groupId){delete layer.groupId;changed=true}return changed}
  function move(layers,groupId,dx,dy){if(!groupId||!Number.isFinite(dx)||!Number.isFinite(dy))return false;const members=layers.filter(layer=>layer.groupId===groupId);if(members.length<2||members.some(layer=>!eligible(layer)))return false;for(const layer of members){layer.x+=dx;layer.y+=dy}return true}
  return {group,ungroup,move};
});

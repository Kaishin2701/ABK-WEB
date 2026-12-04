const test=require('node:test');
const assert=require('node:assert/strict');
const groups=require('../tools/abk-image/layer-group.js');
test('group, move and ungroup preserve relative positions and order',()=>{const layers=[{id:'a',type:'image',x:5,y:10},{id:'b',type:'text',x:20,y:30}];assert.equal(groups.group(layers,['a','b'],'g'),true);assert.equal(groups.move(layers,'g',10,-5),true);assert.deepEqual(layers.map(l=>[l.id,l.x,l.y]),[['a',15,5],['b',30,25]]);assert.equal(groups.ungroup(layers,'g'),true);assert.equal(layers[0].groupId,undefined)});
test('locked and special layers cannot be grouped',()=>{const layers=[{id:'a',type:'image'},{id:'b',type:'watermark'}];assert.equal(groups.group(layers,['a','b'],'g'),false);assert.equal(layers[0].groupId,undefined)});
test('group metadata survives JSON serialization',()=>{const layers=[{id:'a',type:'image'},{id:'b',type:'image'}];groups.group(layers,['a','b'],'g');assert.deepEqual(JSON.parse(JSON.stringify(layers)).map(l=>l.groupId),['g','g'])});

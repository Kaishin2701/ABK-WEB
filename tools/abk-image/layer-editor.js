(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.AbkLayerEditor=factory()})(typeof globalThis==='object'?globalThis:this,function(){
  'use strict';
  const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
  function cropOf(layer){const c=layer.crop;return c&&Number.isFinite(c.x)&&Number.isFinite(c.y)&&Number.isFinite(c.w)&&Number.isFinite(c.h)&&c.x>=0&&c.y>=0&&c.w>0&&c.h>0&&c.x+c.w<=1.000001&&c.y+c.h<=1.000001?{...c}:{x:0,y:0,w:1,h:1}}
  function applyCrop(layer,next){
    const old=cropOf(layer),x=clamp(next.x,0,1),y=clamp(next.y,0,1),right=clamp(next.x+next.w,x+0.000001,1),bottom=clamp(next.y+next.h,y+0.000001,1);
    const fullW=layer.w/old.w,fullH=layer.h/old.h,dx=((x+right)-(old.x*2+old.w))*fullW/2,dy=((y+bottom)-(old.y*2+old.h))*fullH/2,a=layer.angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
    layer.x+=dx*c-dy*s;layer.y+=dx*s+dy*c;layer.w=(right-x)*fullW;layer.h=(bottom-y)*fullH;layer.crop={x,y,w:right-x,h:bottom-y};return layer;
  }
  function dragCrop(start,sx,sy,dx,dy){
    const c=cropOf(start),minX=Math.min(c.w,2/start.image.width),minY=Math.min(c.h,2/start.image.height);let left=c.x,right=c.x+c.w,top=c.y,bottom=c.y+c.h;
    if(sx<0)left=clamp(c.x+dx*c.w/start.w,0,right-minX);if(sx>0)right=clamp(c.x+c.w+dx*c.w/start.w,left+minX,1);
    if(sy<0)top=clamp(c.y+dy*c.h/start.h,0,bottom-minY);if(sy>0)bottom=clamp(c.y+c.h+dy*c.h/start.h,top+minY,1);
    return {x:left,y:top,w:right-left,h:bottom-top};
  }
  function alphaBounds(data,width,height,threshold=16){let minX=width,minY=height,maxX=-1,maxY=-1;for(let y=0;y<height;y++)for(let x=0;x<width;x++)if(data[(y*width+x)*4+3]>threshold){minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y)}return maxX<0?null:{x:minX/width,y:minY/height,w:(maxX-minX+1)/width,h:(maxY-minY+1)/height}}
  function quickLayout(front,back){const height=Math.min(750,600*front.h/front.w,600*back.h/back.w);for(const [layer,x,y] of [[front,330,570],[back,670,410]]){const ratio=layer.w/layer.h;layer.h=height;layer.w=height*ratio;layer.x=x;layer.y=y;layer.angle=0}}
  function quickKitLayout(shirt,shorts){for(const [layer,slot] of [[shirt,{x:410,y:380,w:500,h:570}],[shorts,{x:605,y:710,w:340,h:400}]]){const scale=Math.min(slot.w/layer.w,slot.h/layer.h);layer.w*=scale;layer.h*=scale;layer.x=slot.x;layer.y=slot.y;layer.angle=0}}
  function quickSingleLayout(layer){const scale=Math.min(840/layer.w,800/layer.h);layer.w*=scale;layer.h*=scale;layer.x=500;layer.y=500;layer.angle=0}
  return {cropOf,applyCrop,dragCrop,alphaBounds,quickLayout,quickKitLayout,quickSingleLayout};
});

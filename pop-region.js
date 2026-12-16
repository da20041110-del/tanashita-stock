// Locate separated print columns in a bounded thumbnail. No code is decoded.
export function textColumn(canvas){
 const small=document.createElement("canvas"),scale=Math.min(1,130/canvas.height,850/canvas.width);
 small.width=Math.round(canvas.width*scale);small.height=Math.round(canvas.height*scale);
 const w=small.width,h=small.height,ctx=small.getContext("2d");
 ctx.drawImage(canvas,0,0,w,h);
 const pixels=ctx.getImageData(0,0,w,h).data,lum=new Uint8Array(w*h),hist=new Uint32Array(256);
 for(let i=0;i<lum.length;i++){lum[i]=(pixels[i*4]*3+pixels[i*4+1]*6+pixels[i*4+2])/10;hist[lum[i]]++}
 let total=0,lo=0,hi=255;
 for(let i=0;i<256;i++){total+=hist[i];if(total<lum.length*.05)lo=i;if(total>=lum.length*.8){hi=i;break}}
 const threshold=lo+(hi-lo)*.35,columns=new Uint16Array(w);
 for(let i=0;i<lum.length;i++)if(lum[i]<threshold)columns[i%w]++;
 const groups=[];let first=-1,last=-1;
 for(let x=0;x<=w;x++){
  if(x<w&&columns[x]>=Math.max(2,h*.04)){if(first<0)first=x;last=x}
  if(first>=0&&(x===w||x-last>h*.23)){groups.push([first,last+1]);first=-1}
 }
 const blocks=groups.map(([left,right])=>{
  let ink=0,top=h,bottom=0,changes=0;
  for(let y=Math.ceil(h*.07);y<h*.93;y++)for(let x=left;x<right;x++)if(lum[y*w+x]<threshold){
   ink++;top=Math.min(top,y);bottom=Math.max(bottom,y+1);
   if(x===left||lum[y*w+x-1]>=threshold)changes++;
  }
  const width=right-left,height=bottom-top;
  return {left,right,top,bottom,ratio:width/height,fill:ink/(width*height),runs:changes/height,width};
 });
 const dense=blocks.some(b=>b.ratio>.62&&b.ratio<1.65&&b.fill>.30&&b.runs>3);
 const choices=blocks.filter(b=>b.ratio>1.1&&b.fill<.28&&b.width>w*.09).sort((a,b)=>b.width-a.width);
 if(!dense||!choices.length)return null;
 const b=choices[0],pad=Math.ceil(h*.08);
 const x=Math.max(0,(b.left-pad)/scale),y=Math.max(0,(b.top-pad)/scale);
 return {threshold:Math.round(lo+(hi-lo)*.6),left:Math.floor(x),top:Math.floor(y),width:Math.floor(Math.min(canvas.width,(b.right+pad)/scale)-x),height:Math.floor(Math.min(canvas.height,(b.bottom+pad)/scale)-y)};
}

export function printImage(source,region){
 const out=document.createElement("canvas"),pad=16;
 out.width=region.width+pad*2;out.height=region.height+pad*2;
 const ctx=out.getContext("2d");
 ctx.fillStyle="#fff";ctx.fillRect(0,0,out.width,out.height);
 ctx.drawImage(source,region.left,region.top,region.width,region.height,pad,pad,region.width,region.height);
 const frame=ctx.getImageData(0,0,out.width,out.height);
 for(let i=0;i<frame.data.length;i+=4){
  const value=frame.data[i]<region.threshold?0:255;
  frame.data[i]=frame.data[i+1]=frame.data[i+2]=value;
 }
 ctx.putImageData(frame,0,0);
 return out;
}

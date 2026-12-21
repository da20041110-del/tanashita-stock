import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const src=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const fn=vm.runInNewContext(src.slice(src.indexOf('function decodeEntryQrFrame'),src.indexOf('function entryQrContrast'))+'\ndecodeEntryQrFrame');
const frame={x:100,y:100,right:300,bottom:300,w:400,h:400};
const candidate=(x,y,r,b)=>({data:'test',location:{topLeftCorner:{x,y},topRightCorner:{x:r,y},bottomLeftCorner:{x,y:b},bottomRightCorner:{x:r,y:b}}});
test('existing centered QR still makes only one decode attempt',()=>{
 const hit=candidate(12,12,180,180);let n=0;
 assert.equal(fn(frame,(...rect)=>{n++;assert.deepEqual(rect,[100,100,300,300]);return hit}),hit);
 assert.equal(n,1);
});
test('allows QR by the frame edge after bounded retry',()=>{
 const hit=candidate(27,48,190,210);let n=0;
 assert.equal(fn(frame,(...rect)=>++n===1?null:(assert.deepEqual(rect,[66,66,334,334]),hit)),hit);
});
test('rejects a neighboring QR even when visible in expanded crop',()=>{
 for(const hit of [candidate(201,70,258,133),candidate(0,44,62,107),{data:'unknown'}]){
  let n=0;
  assert.equal(fn(frame,()=>++n===1?null:hit),null);
 }
});
test('padding clamps at video edges and retries only once',()=>{
 const seen=[];
 assert.equal(fn({x:0,y:0,right:50,bottom:50,w:55,h:60},(...rect)=>{seen.push(rect);return null}),null);
 assert.deepEqual(seen,[[0,0,50,50],[0,0,55,59]]);
});

const pixels=vm.runInNewContext(src.slice(src.indexOf('function entryQrContrast'),src.indexOf('function entryQrReadVideo'))+'\n({entryQrContrast,entryQrReadPixels})');
test('enhanced decode uses contrast, then the QR-only reader in the exact crop',()=>{
 const rgba=new Uint8ClampedArray([80,81,82,255,99,100,101,255,109,110,111,255,120,121,122,255]);
 const out=pixels.entryQrContrast(rgba,2,2);
 assert.ok(out[0]<80&&out[3]>150);
 let alternate=0;
 class QRCodeReader{decode(){alternate++;return {getText:()=> 'QR data'}}}
 class Input{constructor(...args){this.args=args;}}
 const zxing={QRCodeReader,HybridBinarizer:Input,BinaryBitmap:Input,RGBLuminanceSource:Input};
 const jsqr=image=>{assert.equal(image[3],255);return null};
 assert.equal(pixels.entryQrReadPixels(rgba,2,2,{enhanced:true,alternate:false,jsqr,zxing}),null);
 assert.equal(pixels.entryQrReadPixels(rgba,2,2,{enhanced:true,alternate:true,jsqr,zxing}).data,'QR data');
 assert.equal(alternate,1);
});
test('unavailable secondary reader does not alter normal QR detection',()=>{
 const rgba=new Uint8ClampedArray(16);
 const hit={data:'original'};
 assert.equal(pixels.entryQrReadPixels(rgba,2,2,{jsqr:data=>{assert.equal(data,rgba);return hit}}),hit);
 assert.equal(pixels.entryQrReadPixels(rgba,2,2,{enhanced:true,alternate:true}),null);
});
function captureFixture(){
 const start=src.indexOf('async function captureEntryQr'),end=src.indexOf('qrCapture.addEventListener',start);
 const nodes=new Map();
 const context=vm.createContext({
  document:{getElementById(id){if(!nodes.has(id))nodes.set(id,{dataset:{}});return nodes.get(id);}},
  window:{jsQR(){}},setTimeout(fn,delay){context.retry=fn;context.delay=delay;},qrStream:{},qrGeneration:1,qrBusy:false,
  qrVideo:{videoWidth:640,videoHeight:480},qrCapture:{},qrMessage:{},showQrReady(){},
  entryQrReadVideo(...args){context.calls.push(args);return context.hits?.[context.calls.length-1]??null;},
  parseEntryQr(data){if(data!=='valid29')throw Error('無効なQR');return {mode:'in',shelf:'29'};},
  stopQrCamera(){context.qrGeneration++;context.qrStream=null;context.qrCapture.disabled=true;},
  resetEntryFields(){},operatorName(){return 'test';},showScreen(screen){context.screen=screen;},
  calls:[],nodes
 });
 return {context,capture:vm.runInContext(src.slice(start,end)+'\ncaptureEntryQr',context)};
}
test('burst is bounded; closing the scan ignores an in-flight retry',async()=>{
 const {context,capture}=captureFixture();
 const a=capture();
 assert.deepEqual(context.calls,[[false]]);assert.equal(context.qrCapture.disabled,true);
 assert.equal(context.delay,65);
 for(let i=0;i<6;i++){context.retry();await Promise.resolve();}
 await a;
 assert.deepEqual(context.calls,[[false],[false,true,true],[false,true,true],[false,true,true],[false,true,true],[true],[true]]);
 assert.match(context.qrMessage.textContent,/読み取れません/);
 const b=capture();
 context.qrGeneration++;context.qrStream=null;
 context.qrMessage.textContent='別画面';
 context.retry();await b;
 assert.equal(context.calls.length,8);assert.equal(context.qrMessage.textContent,'別画面');
});
test('captures a usable QR visible only briefly, without changing stock',async()=>{
 const {context,capture}=captureFixture();
 context.hits=[null,null,null,{data:'valid29'},null,null];
 const a=capture(); const duplicate=capture(); await duplicate;
 assert.deepEqual(context.calls,[[false]]);
 for(let i=0;i<3;i++){context.retry();await Promise.resolve();}
 await a;
 assert.equal(context.calls.length,4);assert.equal(context.screen,'entry');
 assert.equal(context.nodes.get('entryShelf').value,'29');
 assert.equal(context.nodes.get('entryForm').dataset.mode,'in');
});
test('a foreign decoded payload cannot enter stock registration',async()=>{
 const {context,capture}=captureFixture();
 context.hits=[null,{data:'foreign'}];const a=capture();context.retry();await a;
 assert.equal(context.screen,undefined);assert.match(context.qrMessage.textContent,/無効/);
});

const placement=vm.runInNewContext(src.slice(src.indexOf('function entryQrVideoPlacement'),src.indexOf('function layoutQrVideo'))+'\nentryQrVideoPlacement');
const bounds=vm.runInNewContext(src.slice(src.indexOf('function entryQrFrameBounds'),src.indexOf('let qrPreviewTimer'))+'\nentryQrFrameBounds');
test('9:16 video fills the square at its native ratio; the guide maps only to the visible crop',()=>{
 const fit=placement(530,530,224,397);
 assert.equal(fit.width,530);
 assert.ok(fit.height>530&&fit.top<0);
 assert.equal(fit.left,0);
 assert.ok(Math.abs(fit.width/fit.height-224/397)<1e-10);
 const crop=bounds({...fit,left:fit.left+36,top:fit.top+465},{left:62.5,top:491.5,right:539.5,bottom:968.5},224,397);
 assert.deepEqual({...crop},{x:13,y:99,right:211,bottom:298,w:224,h:397});
});
test('square frame accepts a large QR without scaling its physical reading size',()=>{
 const fit=placement(530,530,298,397);
 const crop=bounds({...fit,left:fit.left+36,top:fit.top+465},{left:62.5,top:491.5,right:539.5,bottom:968.5},298,397);
 assert.deepEqual({...crop},{x:17,y:67,right:281,bottom:330,w:298,h:397});
});
test('landscape camera and resized viewport map to the visible rectangle',()=>{
 const fit=placement(530,397,1060,794);
 assert.deepEqual({...fit},{width:530,height:397,left:0,top:0});
 assert.equal(bounds({left:0,top:0,width:0,height:397},{left:0,top:0,right:100,bottom:100},1060,794),null);
 const crop=bounds(fit,{left:114,top:48,right:416,bottom:349},1060,794);
 assert.deepEqual({...crop},{x:234,y:102,right:826,bottom:692,w:1060,h:794});
});
test('yellow read confirmation only for the current valid visible QR, no navigation or save',()=>{
 const start=src.indexOf('let qrPreviewTimer'),end=src.indexOf('function stopQrCamera',start);
 const context=vm.createContext({document:{hidden:false,getElementById:()=>context.badge},badge:{textContent:'',hidden:true},
  qrPreview:{classList:{toggle:(className,on)=>{assert.equal(className,'qr-ready');context.yellow=on}}},
  qrGeneration:9,qrStream:{},qrBusy:false,clearInterval(){},setInterval(fn){context.tick=fn;return 17;},
  entryQrReadVideo(a,b){assert.equal(typeof a,"boolean");assert.equal(b,true);return context.result;},
  parseEntryQr(data){if(data!=='29-in')throw Error('foreign QR');return {mode:'in',shelf:'29'};}});
 const init=vm.runInContext(src.slice(start,end)+'\nstartQrReadyPreview',context);
 init(9);
 context.result={data:'29-in'};context.tick();
 assert.equal(context.yellow,true);assert.equal(context.badge.hidden,false);assert.equal(context.badge.textContent,'29番・入庫を認識');
 context.result={data:'foreign'};context.tick();assert.equal(context.yellow,false);
 context.result={data:'29-in'};context.document.hidden=true;context.tick();assert.equal(context.yellow,false);
 context.document.hidden=false;context.qrGeneration++;context.tick();assert.equal(context.yellow,false);
});
test('cached older page without a yellow badge still supports opening and closing camera',()=>{
 const start=src.indexOf('let qrPreviewTimer'),end=src.indexOf('function stopQrCamera',start);
 const context=vm.createContext({document:{getElementById:()=>null},clearInterval(){},setInterval(){throw Error('no preview should start')}});
 const run=vm.runInContext(src.slice(start,end)+'\n({startQrReadyPreview,showQrReady})',context);
 assert.doesNotThrow(()=>{run.startQrReadyPreview(9);run.showQrReady(null)});
});

test('focused crops remain inside the guide and reject different shelf or direction',()=>{
 const start=src.indexOf('function entryQrFocusedTiles'),end=src.indexOf('function entryQrReadVideo',start);
 const tiles=vm.runInNewContext(src.slice(start,end)+'\nentryQrFocusedTiles');
 const box={x:5,y:20,right:310,bottom:315};
 const parse=id=>({mode:id.split(':')[0],shelf:id.split(':')[1]});
 for(const results of [['in:29',null,'in:29'],['in:29','out:29','in:29'],['in:29','in:30',null]]){
  let n=0;
  const hit=tiles(box,(x,y,r,b)=>{assert.ok(x>=box.x&&y>=box.y&&r<=box.right&&b<=box.bottom);return results[n]?{data:results[n++]}:(n++,null);},parse);
  assert.equal(hit?.data,results[1]?undefined:'in:29');
 }
});

test('close view preserves all portrait camera pixels and uses the original wide guide',()=>{
 const fit=placement(530,397,298,397,true);
 assert.deepEqual({...fit},{width:298,height:397,left:116,top:0});
 const crop=bounds({...fit,left:fit.left+36,top:fit.top+465},{left:150,top:513,right:452,bottom:814},298,397);
 assert.deepEqual({...crop},{x:1,y:51,right:297,bottom:346,w:298,h:397});
});

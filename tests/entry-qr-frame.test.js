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
test('retry is bounded; closing the scan ignores an in-flight retry',async()=>{
 const start=src.indexOf('async function captureEntryQr'),end=src.indexOf('qrCapture.addEventListener',start);
 const context=vm.createContext({window:{jsQR(){}},setTimeout(fn){context.retry=fn;},qrStream:{},qrGeneration:1,qrBusy:false,
  qrVideo:{videoWidth:640,videoHeight:480},qrCapture:{},qrMessage:{},entryQrReadVideo(){context.attempts++;return null;},attempts:0});
 const capture=vm.runInContext(src.slice(start,end)+'\ncaptureEntryQr',context);
 const a=capture();
 assert.equal(context.attempts,1);assert.equal(context.qrCapture.disabled,true);
 context.retry();await a;
 assert.equal(context.attempts,2);assert.match(context.qrMessage.textContent,/読み取れません/);
 const b=capture();
 context.qrGeneration++;context.qrStream=null;
 context.qrMessage.textContent='別画面';
 context.retry();await b;
 assert.equal(context.attempts,3);assert.equal(context.qrMessage.textContent,'別画面');
});

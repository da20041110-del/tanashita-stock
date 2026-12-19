import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const src=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const fn=vm.runInNewContext(src.slice(src.indexOf('function decodeEntryQrFrame'),src.indexOf('function captureEntryQr'))+'\ndecodeEntryQrFrame');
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

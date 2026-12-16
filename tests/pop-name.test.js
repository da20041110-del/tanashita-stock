import test from "node:test";
import assert from "node:assert/strict";
import {pickingCandidates} from "../picking-core.js";
const names=["花びらマグ ピンク","花びらマグ ブルー","CLOUD MUG WHITE","ライト AB1234","おはなのクッション"];
function results(query){return pickingCandidates({mode:"pop",query,stock:new Map(),current:new Map(names.map((n,i)=>[String(i),n]))}).map(p=>p.name)}
test("rank the named color across lines among prices and prose",()=>{
 const found=results("SALE 980円\n毎日の食卓に　花びら\nマグ　ピンク　税込");
 assert.equal(found[0],names[0]);assert.ok(found.includes(names[1]));
});
test("keep distinct products, normalize scripts, tolerate one typo",()=>{
 assert.deepEqual(new Set(results("花びらマグ / CLOUD MUG WHITE")),new Set(names.slice(0,3)));
 assert.deepEqual(results("おすすめ オハナノクッシヨン"),[names[4]]);
});
test("ignore prices and avoid guessing a one-digit model change",()=>{
 assert.deepEqual(results("SALE 税込 980円"),[]);assert.deepEqual(results("売れ筋 ライトAB1235"),[]);
 assert.deepEqual(results("品番：ライトAB1234"),[names[3]]);
});
test("separate series and type can identify variants without resolving color",()=>{
 const current=new Map([["01","ルナ デュアルヘアブラシ ピンク"],["02","ルナ オーバルヘアブラシ ブルー"],["03","ソラ オーバルヘアブラシ"]]);
 for(const query of ["ルナ\nヘアブラシ","ルナ\nヘアプブラシ"]){
  assert.deepEqual(pickingCandidates({current,stock:new Map(),mode:"pop",query}).map(x=>x.pos).sort(),["01","02"]);
 }
 assert.deepEqual(pickingCandidates({current,stock:new Map(),mode:"pop",query:"ルナ\n税込980円"}),[]);
});

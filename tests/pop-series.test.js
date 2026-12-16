import test from "node:test";
import assert from "node:assert/strict";
import {pickingCandidates} from "../picking-core.js";
const target=["シヴ デュアルヘアブラシ ピンク","シヴ オーバルヘアブラシ ブルー"];
const other=["ルナ ヘアブラシ ピンク","ルナ ヘアブラシ ブルー","シヴ ハンドミラー ピンク","シヴ ヘアブラシケース"];
function find(catalog,rows,query){
 const current=new Map(catalog.map(name=>[name,name])),stock=new Map(rows.map(name=>[name,{pos:name,name,total:1,places:[]}]));
 return pickingCandidates({current,stock,query,mode:"pop"}).map(p=>p.name).sort();
}
test("require the series in stock and catalog independently",()=>{
 for(const [catalog,rows] of [[target,other],[other,target],[[target[0],...other],[target[1]]]]){
  for(const q of ["シ ヴ\nヘア ブラ シ","シ ヴ ヘア ブラ シ","シ ヴ ーー\nヘア ブラ シ\n税込 980 円","シ\nヴ\nヘアブラシ","し ゔ\nへあぶらし\n税込 980円","シヴ\nヘアプブラシ"])assert.deepEqual(find(catalog,rows,q),[...target].sort());
 }
 assert.deepEqual(find(other,[],"シ ヴ\nヘア ブラ シ"),[]);
 assert.deepEqual(find([],other,"シヴ\nヘアブラシ"),[]);
 assert.deepEqual(find(target,other,"シブ\nヘアブラシ"),[]);
 assert.deepEqual(find(target,other,"シヴ\nピンク\n限定\n税込980円"),[]);
});
test("one short complete product name is searchable but not a category within another label",()=>{
 assert.deepEqual(find(["マグ"],[],"マグ"),["マグ"]);
 assert.deepEqual(find(["マグ","ヘアブラシ"],[],"シヴ\nヘアブラシ"),[]);
 assert.deepEqual(find(["ヘアブラシ"],[],"シ\nヴ\nヘアブラシ"),[]);
 assert.deepEqual(find(target,other,"ヘアブラシ"),[]);
});

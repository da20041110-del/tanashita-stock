import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import test from "node:test";
import assert from "node:assert/strict";

const source=readFileSync(new URL("../app.js",import.meta.url),"utf8");
// Exercise the same search-button listener and rendering used on the product screen,
// without starting the camera, fetching a catalog, or touching Firestore.
function productScreen(data,mode="name"){
 const first=source.indexOf("let productCatalog={};");
 const last=source.indexOf('document.getElementById("entryPos").addEventListener',first);
 assert.ok(first>=0&&last>first);
 class Element{
  children=[];
  events={};
  textContent="";
  append(...nodes){this.children.push(...nodes);}
  replaceChildren(){this.children=[];}
  addEventListener(name,callback){this.events[name]=callback;}
  click(){this.events.click();}
 }
 const elements=new Map();
 const element=id=>{if(!elements.has(id))elements.set(id,new Element());return elements.get(id);};
 const selections=[];
 const document={getElementById:element,querySelector:()=>({dataset:{searchMode:mode}}),createElement:()=>new Element()};
 runInNewContext(source.slice(first,last)+"\nproductCatalog=data; catalogReady=true;",{
  document,data,window:{showProductStock:(...args)=>selections.push(args)}
 });
 return {
  search(text){
   element(mode==="pos"?"productPosQuery":"productNameQuery").value=text;
   element("searchProductButton").click();
   return element("productResults").children;
  },selections,status:()=>element("catalogStatus").textContent
 };
}
const fixture={
 "1101010000001":{name:"ふんわり バスタオル ピンク"},
 "1101010000002":{name:"ふんわり ﾊﾞｽﾀｵﾙ ブルー"},
 "1101010000003":{name:"珪藻土 バスマット"},
 "1101010000004":{name:"シェル・まくらカバー Ｍ"}
};
const choices=results=>results.slice(1).map(button=>button.children[1].textContent);
test("商品名の一部は、ひらがな・カタカナ・半角・混在で同じ候補になる",()=>{
 for(const query of ["ばすたおる","バスタオル","ﾊﾞｽﾀｵﾙ","ばすタオル","ばす　たおる","ばす・たおる"]){
  assert.deepEqual(choices(productScreen(fixture).search(query)),["1101010000001","1101010000002"]);
 }
});
test("カタカナからひらがなの登録名を検索し、正しいPOSを選択できる",()=>{
 const screen=productScreen(fixture);
 assert.deepEqual(choices(screen.search("フンワリ")),["1101010000001","1101010000002"]);
 screen.search("フンワリ")[2].click();
 assert.deepEqual(screen.selections,[["1101010000002","ふんわり ﾊﾞｽﾀｵﾙ ブルー"]]);
});
test("1件の自動表示、濁点・長音・小書き文字、既存の空白・英字処理",()=>{
 const screen=productScreen(fixture);
 screen.search("しぇる マクラかばー m");
 assert.deepEqual(screen.selections,[["1101010000004","シェル・まくらカバー Ｍ"]]);
 for(const query of ["はすたおる","しえる"]){
  assert.match(productScreen(fixture).search(query)[0].textContent,/見つかりません/);
 }
});
test("未入力、50件上限、POSの13桁と全角数字対応を維持",()=>{
 const blank=productScreen(fixture);
 assert.deepEqual(blank.search(" ・ "),[]);
 assert.match(blank.status(),/入力してください/);
 const data=Object.fromEntries(Array.from({length:55},(_,i)=>[String(1101010000000+i),{name:"バスタオル "+i}]));
 assert.equal(choices(productScreen(data).search("たおる")).length,50);
 const pos=productScreen(fixture,"pos");
 pos.search("110101");
 assert.match(pos.status(),/13桁/);
 pos.search("１１０１０１００００００１");
 assert.deepEqual(pos.selections,[["1101010000001","ふんわり バスタオル ピンク"]]);
});

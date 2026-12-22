import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {renderAll,renderMap} from "../capacity-ui.js";
import {loadBaseline} from "../capacity-core.js";
class Element{
 constructor(){this.dataset={};this.children=[];this.textContent="";this.style={setProperty:(k,v)=>{this[k]=v}};}
 append(...nodes){this.children.push(...nodes)}
 after(node){this.afterNode=node}
 setAttribute(k,v){this[k]=v}
 querySelector(selector){return selector==="h2"?this.titleNode:selector===".capacity-key"?this.titleNode?.afterNode:null}
 querySelectorAll(){return this.cards}
}
test("full 79-card overview and tank map agree, counts survive, stale views are discarded",async()=>{
 const bytes=await readFile(new URL("../map-sizes-20261222.json",import.meta.url));
 const index=await loadBaseline(async()=>new Response(bytes));
 const [pos,size]=[...index].find(([,s])=>s.liters>=1&&s.liters<=5);
 const cards=Array.from({length:79},(_,i)=>{const b=new Element();b.dataset.shelf=String(i+1).padStart(2,"0");b.textContent="No."+b.dataset.shelf+" ・ 種類 / 個";return b});
 const all=new Element(),map=new Element();all.titleNode=new Element();all.cards=cards;map.titleNode=new Element();
 const mapCards=cards.map(c=>{const b=new Element();b.textContent=c.dataset.shelf;return b});
 const status=new Element(),mapStatus=new Element(),jump=new Element(),reading=new Element();
 const documentBefore=globalThis.document,fetchBefore=globalThis.fetch;
 globalThis.document={getElementById:id=>({all,map,allCapacityStatus:status,capacityMap:mapStatus,mapJump:jump,mapReading:reading})[id],createElement:()=>new Element(),querySelectorAll:()=>mapCards};
 globalThis.fetch=async url=>url.startsWith("/francfranc-product-finder/")?new Response("",{status:404}):new Response(bytes);
 try{
  const q50=Math.ceil(91.875*.50/size.liters),q80=Math.ceil(91.875*.80/size.liters);
  const items=[{shelfNo:"02",pos,quantity:q50},{shelfNo:"03",pos,quantity:q80},{shelfNo:"04",pos:"0000000000048",quantity:1}];
  await renderAll(items,()=>true);await renderMap(items,()=>true);
  assert.equal(cards.length,79);
  assert.deepEqual(cards.slice(0,4).map(b=>b.dataset.capacity),["low","middle","high","unknown"]);
  assert.deepEqual(mapCards.slice(0,4).map(b=>b.dataset.capacity),["low","middle","high","unknown"]);
  assert.ok(cards.every(b=>b.textContent.includes("種類 / 個")&&b.children.length===1));
  assert.match(cards[0].children[0].textContent,/0%/);
  assert.match(cards[3].children[0].textContent,/未計測/);
  const untouched=cards.map(b=>b.children.length);
  await renderAll(items,()=>false);
  assert.deepEqual(cards.map(b=>b.children.length),untouched);
 }finally{globalThis.document=documentBefore;globalThis.fetch=fetchBefore;}
});

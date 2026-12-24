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
  const items=[{shelfNo:"02",pos,quantity:q50},{shelfNo:"03",pos,quantity:q80},{shelfNo:"04",pos:"0000000000048",quantity:1},
   ...[...index.keys()].filter(p=>p!==pos).slice(0,250).map(pos=>({shelfNo:"03",pos,quantity:1})),
   {shelfNo:"79",pos,quantity:1}];
  assert.ok(items.length>200);
  await renderAll(items,()=>true);await renderMap(items,()=>true);
  assert.equal(cards.length,79);
  assert.deepEqual(cards.slice(0,4).map(b=>b.dataset.capacity),["low","middle","high","unknown"]);
  assert.deepEqual(mapCards.slice(0,4).map(b=>b.dataset.capacity),["low","middle","high","unknown"]);
  assert.deepEqual(mapCards.map(b=>b.dataset.capacity),cards.map(b=>b.dataset.capacity));
  assert.equal(mapCards.at(-1).dataset.condition,"known");
  assert.equal(mapCards.at(-1).dataset.capacity,"low");
  assert.ok(cards.every(b=>b.textContent.includes("種類 / 個")&&b.children.length===1));
  assert.match(cards[0].children[0].textContent,/0%/);
  assert.equal(cards[0].dataset.condition,"empty");
  assert.equal(mapCards[0].dataset.condition,"empty");
  assert.notEqual(cards[3].dataset.condition,"empty");
  assert.notEqual(mapCards[3].dataset.condition,"empty");
  assert.match(cards[3].children[0].textContent,/未計測/);
  const untouched=cards.map(b=>b.children.length);
  await renderAll(items,()=>false);
  assert.deepEqual(cards.map(b=>b.children.length),untouched);
 }finally{globalThis.document=documentBefore;globalThis.fetch=fetchBefore;}
});

test("a visible capacity screen refreshes the public sizes and updates gray without reopening",async()=>{
 const {renderAll}=await import("../capacity-ui.js?refresh-test");
 const bytes=await readFile(new URL("../map-sizes-20261222.json",import.meta.url));
 const card=new Element();card.dataset.shelf="27";card.textContent="No.27 ・ 1種類 / 1個";
 card.querySelector=s=>s==="[data-size-reading]"?card.children.find(c=>"sizeReading" in c.dataset):null;
 const all=new Element();all.cards=[card];all.titleNode=new Element();all.classList={contains:()=>true};
 const status=new Element();
 const original={document:globalThis.document,window:globalThis.window,fetch:globalThis.fetch,setInterval:globalThis.setInterval,now:Date.now};
 let tick,visible=true,active=true,time=Date.parse("2026-12-22T08:00:00Z"),calls=0,baseCalls=0,online=true;
 const pos="0000000000017",source={pos,title:"テスト用品",sourceUrl:"https://francfranc.com/products/"+pos,sourceType:"live_page_verified_pos",
  checkedAt:"2026-12-22T07:00:00Z",method:"official_product_bounding_box",confidence:"approximate",
  storageDimensionsMm:{widthMm:100,depthMm:100,heightMm:100},storageVolumeLiters:1};
 globalThis.document={get visibilityState(){return visible?"visible":"hidden"},getElementById:id=>({all,allCapacityStatus:status})[id],createElement:()=>new Element(),addEventListener:()=>{}};
 globalThis.window={addEventListener:()=>{}};
 globalThis.setInterval=(fn,delay)=>{assert.equal(delay,60000);tick=fn;return 1};
 Date.now=()=>time;
 globalThis.fetch=async(url,options)=>{
  assert.equal(options.credentials,"omit");assert.equal(options.cache,"no-store");
  if(url==="./data/storage-patterns.json"||url==="./data/storage-estimates-v2.json")return new Response("",{status:503});
  if(!url.startsWith("/francfranc-product-finder/")){baseCalls++;return new Response(bytes)}
  calls++;
  if(!online)return new Response("",{status:503});
  return Response.json({version:1,lastVerifiedSizeAt:source.checkedAt,rows:calls>1?[source]:[]});
 };
 try{
  await renderAll([{shelfNo:"27",pos,quantity:1}],()=>active);
  assert.equal(card.dataset.capacity,"unknown");
  const settle=()=>new Promise(resolve=>setTimeout(resolve,20));
  time+=60000;tick();await settle();
  assert.equal(card.dataset.capacity,"low");
  assert.match(card.children[0].textContent,/1%/);
  assert.equal(card.children.length,1);
  assert.equal(baseCalls,1);assert.equal(calls,2);
  online=false;time+=60000;tick();await settle();
  assert.equal(card.dataset.capacity,"low");assert.match(status.textContent,/確認済み/);
  visible=false;time+=60000;tick();await settle();assert.equal(calls,3);
  visible=true;active=false;tick();await settle();assert.equal(calls,3);
 }finally{
  globalThis.document=original.document;globalThis.window=original.window;globalThis.fetch=original.fetch;globalThis.setInterval=original.setInterval;Date.now=original.now;
 }
});

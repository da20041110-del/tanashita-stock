import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";

const app=readFileSync(new URL("../app.js",import.meta.url),"utf8");
const stock=readFileSync(new URL("../stock-ui.js",import.meta.url),"utf8");
const part=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i+1);assert.ok(i>=0&&j>i);return s.slice(i,j)};

test("each active product result preserves shelf detail and adds a map button for that shelf",()=>{
 const calls=[],target={children:[],replaceChildren(...c){this.children=c},append(e){this.children.push(e)}};
 const document={createElement:()=>({children:[],append(...c){this.children.push(...c)}})};
 const els={productStock:target,shelfQuery:{value:""}};
 const context=vm.createContext({$:id=>els[id],document,productSelection:{pos:"9000000000001",name:"テスト商品"},db:{},
  stop(){},query(){},collection(){},where(){},para:text=>({textContent:text}),row:(title,details)=>({title,details,children:[],append(...c){this.children.push(...c)}}),
  live(_q,_t,render){render([{shelfNo:"39",quantity:7},{shelfNo:"05",quantity:1},{shelfNo:"20",quantity:0}])},
  window:{openStockShelf:()=>calls.push(["shelf",els.shelfQuery.value]),openStockMap:id=>calls.push(["map",id])}});
 vm.runInContext(part(stock," function showProduct(){"," function showAll(){")+"\nshowProduct()",context);
 const rows=target.children.slice(2);
 assert.equal(rows.length,2);
 for(const [i,id] of ["05","39"].entries()){
  const [shelf,map]=rows[i].children;
  assert.equal(shelf.textContent,"棚を見る");assert.equal(map.textContent,"棚下マップを見る");
  assert.equal(map.type,"button");shelf.onclick();map.onclick();
  assert.deepEqual(calls.slice(-2),[["shelf",id],["map",id]]);
 }
});

test("map navigation opens the correct shelf, selects only its marker and leaves capacity untouched",()=>{
 const attrs=()=>new Map();
 const buttons=["05","39"].map(textContent=>({textContent,title:"",dataset:{capacity:"middle"},attrs:attrs(),setAttribute(k,v){this.attrs.set(k,v)},removeAttribute(k){this.attrs.delete(k)}}));
 const el={textContent:"",replaceChildren(){this.textContent=""}},mapJump={value:"",addEventListener(){}},mapViewport={clientWidth:300,clientHeight:400};
 const calls=[],frames=[],window={};const context=vm.createContext({window,requestAnimationFrame:fn=>frames.push(fn),mapJump,mapViewport,shelfMap:{clientWidth:1900,clientHeight:1160,querySelectorAll:()=>buttons},mapPositions:{"05":[78,5],"39":[95,95]},document:{getElementById:()=>el,activeElement:{blur(){}},querySelector:()=>({id:"product"})},
  showScreen:(id,options)=>{assert.equal(options.scrollTop,false);calls.push(id);mapJump.value="";el.replaceChildren()},setMapWidth:(...args)=>calls.push(args),fitMap(){mapJump.value="";for(const b of buttons)b.removeAttribute("aria-current")}});
 vm.runInContext(part(app,"function markMapTarget(id){","let mapWidth=")+part(app,"window.openStockMap=id=>{","function goBack()"),context);
 window.openStockMap("39");
 assert.deepEqual(calls,["map",[1900,false]]);assert.equal(mapJump.value,"39");assert.equal(el.textContent,"No.39");
 assert.ok(mapViewport.scrollLeft>0&&mapViewport.scrollTop>0);
 assert.equal(buttons[1].attrs.get("aria-current"),"location");assert.equal(buttons[0].attrs.has("aria-current"),false);
 window.openStockMap("05");assert.equal(buttons[0].attrs.get("aria-current"),"location");assert.equal(buttons[1].attrs.has("aria-current"),false);
 assert.ok(buttons.every(b=>b.dataset.capacity==="middle"));
 assert.equal(frames.length,2);for(const f of frames)f(); // left map: no scroll
 const n=calls.length;window.openStockMap("99");window.stockBusy=true;window.openStockMap("39");assert.equal(calls.length,n);
});


test("page scroll centers the marker below the sticky header for phone and desktop",()=>{
 const block=part(app,"function scrollToMapTarget(button){","mapJump.addEventListener");
 for(const fixture of [
  {height:568,y:200,markerTop:420,markerHeight:32,headerBottom:68},
  {height:812,y:0,markerTop:670,markerHeight:32,headerBottom:68},
  {height:800,y:120,markerTop:710,markerHeight:32,headerBottom:68},
  {height:812,y:50,markerTop:400,markerHeight:30,headerBottom:68,visual:{offsetTop:0,height:350}}
 ]){
  const events=[],window={scrollY:fixture.y,innerHeight:fixture.height,visualViewport:fixture.visual,
    scrollTo:args=>events.push(args)};
  const document={querySelector:()=>({getBoundingClientRect:()=>({bottom:fixture.headerBottom})})};
  const ctx=vm.createContext({window,document,button:{getBoundingClientRect:()=>({top:fixture.markerTop,height:fixture.markerHeight})}});
  vm.runInContext(block+"\nscrollToMapTarget(button)",ctx);
  assert.equal(events.length,1);assert.equal(events[0].behavior,"auto");
  const newMarker=fixture.y+fixture.markerTop-events[0].top;
  assert.ok(newMarker>=fixture.headerBottom+12);
  assert.ok(newMarker+fixture.markerHeight<=(fixture.visual?.height??fixture.height)-12);
 }
});

test("only the latest selected shelf may scroll the outer page",()=>{
 const frames=[],scrolls=[];
 const btn=id=>({textContent:id,title:"",setAttribute(){},removeAttribute(){}});
 const buttons=["05","39"].map(btn),mapJump={value:"",addEventListener(){}};
 let screen="map";
 const context=vm.createContext({mapJump,mapPositions:{"05":[78,5],"39":[95,95]},mapViewport:{clientWidth:300,clientHeight:400},
  shelfMap:{clientWidth:1900,clientHeight:1160,querySelectorAll:()=>buttons},
  document:{getElementById:()=>({replaceChildren(){}}),querySelector:()=>({id:screen})},
  setMapWidth(){},fitMap(){},requestAnimationFrame:fn=>frames.push(fn),scrolls});
 vm.runInContext(part(app,"function markMapTarget(id){","let mapWidth=")+"\nscrollToMapTarget=b=>scrolls.push(b.textContent);",context);
 mapJump.value="39";vm.runInContext("focusMapShelf()",context);
 mapJump.value="05";vm.runInContext("focusMapShelf()",context);
 frames.shift()();frames.shift()();assert.deepEqual(scrolls,["05"]);
 mapJump.value="39";vm.runInContext("focusMapShelf()",context);screen="product";
 frames.shift()();assert.deepEqual(scrolls,["05"]);
});

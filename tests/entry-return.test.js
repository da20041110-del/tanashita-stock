import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
import {normalizePos,normalizeShelf,normalizeQuantity} from "../stock-core.js";

const source=readFileSync(new URL("../stock-ui.js",import.meta.url),"utf8");
function fixture({mode="in",result={beforeQuantity:2,afterQuantity:5},error=null,cancel=false,screen="entry",deferred=false,mobile=false,sizeDeferred=false}={}){
 const events=[],frames=[],fields=[],listeners={},data=new Map(),timers=[];let barcodeRect={top:100,bottom:150};
 const make=attrs=>{const el={disabled:false,textContent:"",...attrs};fields.push(el);return el;};
 const qty=make({value:"3",blur(){events.push("blur");document.activeElement=null}});
 const e={
  entryPos:make({value:"1101090045410"}),entryProductName:make({value:"Test"}),
  entryShelf:{value:"07"},entryBarcodeCamera:{hidden:true},entryBarcodeMessage:{textContent:"読み取り成功"},
  startEntryBarcodeButton:make({getBoundingClientRect:()=>barcodeRect,scrollIntoView(opts){events.push(["scroll",opts.block,opts.behavior,this.disabled])}}),
  logoutButton:{},entryBackButton:{},retryStockButton:{addEventListener(_,fn){listeners.retry=fn}},
  pendingStockStatus:{textContent:""}
 };
 const form={dataset:{mode},elements:{qty},querySelectorAll:()=>fields,contains:el=>fields.includes(el)};
 const document={activeElement:qty,querySelector:selector=>selector===".topbar"?{getBoundingClientRect:()=>({bottom:68})}:{id:screen}};
 const window={stockCatalogLookup:()=>"Test"};
 if(mobile)window.visualViewport={offsetTop:0,height:320,
  addEventListener(type,fn){listeners[type]=fn},removeEventListener(type,fn){if(listeners[type]===fn)delete listeners[type]}};

 const message={textContent:""};
 let release,sizeRelease;
 const movement=async(_db,p)=>{
  events.push(["movement",p.type,p.shelfNo,p.pos,p.quantity,p.operationId]);
  if(deferred)await new Promise(resolve=>{release=resolve});
  if(error)throw error;
  return result;
 };
 const context=vm.createContext({
  window,document,form,message,$:id=>e[id],signedIn:true,busy:false,entrySizeRevision:0,checkEntrySize:async()=>{events.push(["size-check"]);if(sizeDeferred)await new Promise(resolve=>{sizeRelease=resolve});return "missing"},pendingKey:"pending",
  localStorage:{getItem:key=>data.get(key),setItem:(key,value)=>data.set(key,value),removeItem:key=>data.delete(key)},
  pending:()=>data.has("pending")?JSON.parse(data.get("pending")):null,renderPending:()=>{},
  sessionStorage:{getItem:()=>"tester"},normalizePos,normalizeShelf,normalizeQuantity,
  confirm:()=>!cancel,crypto:{randomUUID:()=>"op-1"},db:{},sdk:{},applyStockMovement:movement,
  alert:msg=>events.push(["alert",msg]),requestAnimationFrame:fn=>frames.push(fn),setTimeout:fn=>timers.push(fn)
 });
 vm.runInContext(source.slice(source.indexOf(" function setBusy"),source.indexOf(" return {signIn()")),context);
 return {events,frames,e,qty,form,window,data,message,submit:()=>window.submitStockEntry(form),
  retry:()=>listeners.retry(),resize:rect=>{barcodeRect=rect;listeners.resize?.()},expire:()=>timers.splice(0).forEach(f=>f()),document,leave:()=>{screen="home"},release:()=>release(),releaseSize:()=>sizeRelease(),flush:()=>frames.splice(0).forEach(f=>f())};
}
for (const mode of ["in","out"])test(mode+" confirmed save returns to the scanner while preserving shelf and mode",async()=>{
 const f=fixture({mode,deferred:true});
 const save=f.submit();
 assert.equal(f.window.stockBusy,true);assert.equal(f.frames.length,0);assert.equal(f.qty.value,"3");
 f.release();await save;
 assert.equal(f.window.stockBusy,false);assert.equal(f.data.has("pending"),false);
 assert.equal(f.e.entryPos.value,"");assert.equal(f.qty.value,"");assert.equal(f.e.entryProductName.value,"");
 assert.equal(f.e.entryShelf.value,"07");assert.equal(f.form.dataset.mode,mode);
 assert.match(f.e.entryBarcodeMessage.textContent,/登録しました.*次の商品のバーコード/);
 assert.equal(f.e.entryBarcodeCamera.hidden,true);
 f.flush();
 assert.deepEqual(f.events.filter(x=>x[0]!=="size-check"),[["movement",mode==="in"?"IN":"OUT","07","1101090045410",3,"op-1"],"blur",["scroll","center","auto",false]]);
 assert.equal(f.events.filter(x=>x[0]==="size-check").length,mode==="in"?1:0);
});
test("cancelled confirmation and rejected or uncertain saves preserve draft and never auto-scroll",async()=>{
 for(const options of [{cancel:true},{error:{code:"stock/rejected",message:"在庫不足"}},{error:{code:"unavailable"}}]){
  const f=fixture(options);await f.submit();f.flush();
  assert.equal(f.qty.value,"3");assert.equal(f.e.entryPos.value,"1101090045410");
  assert.equal(f.events.some(x=>x==="blur"||x[0]==="scroll"||x[0]==="size-check"),false);
  assert.equal(f.data.has("pending"),options.error?.code==="unavailable");
 }
});
test("successful duplicate confirmation returns to the scanner without a second movement",async()=>{
 const f=fixture({result:{duplicate:true,beforeQuantity:2,afterQuantity:5}});
 await f.submit();f.flush();
 assert.match(f.e.entryBarcodeMessage.textContent,/登録済みを確認しました/);
 assert.equal(f.events.filter(x=>x[0]==="movement").length,1);
 assert.equal(f.events.filter(x=>x[0]==="scroll").length,1);
});
test("do not scroll after leaving entry or opening the next camera before the frame",async()=>{
 for(const change of [f=>f.leave(),f=>{f.e.entryBarcodeCamera.hidden=false},f=>{f.e.entryPos.value="1101090045410"}]){
  const f=fixture();await f.submit();change(f);f.flush();
  assert.equal(f.events.some(x=>x[0]==="scroll"),false);
 }
});
test("successful retry on another screen only reports success, without opening or scrolling entry",async()=>{
 const f=fixture({screen:"home",result:{duplicate:true,beforeQuantity:2,afterQuantity:5}});
 f.data.set("pending",JSON.stringify({type:"IN",shelfNo:"07",name:"Test",pos:"1101090045410",quantity:3,operationId:"op-1"}));
 await f.retry();f.flush();
 assert.equal(f.data.has("pending"),false);assert.equal(f.frames.length,0);
 assert.equal(f.events.filter(x=>x[0]==="alert").length,1);assert.equal(f.events.some(x=>x[0]==="scroll"),false);
});

test("memo OUT uses the same transaction and pending operation without clearing an unrelated entry draft",async()=>{
 const f=fixture({screen:"picking",deferred:true,result:{beforeQuantity:7,afterQuantity:4}});
 const first=f.window.submitPickingStockOut({pos:"1101090045410",shelfNo:"39",quantity:3});
 assert.equal(f.window.stockBusy,true);
 const duplicate=await f.window.submitPickingStockOut({pos:"1101090045410",shelfNo:"39",quantity:3});
 assert.equal(duplicate.ok,false);
 const pending=JSON.parse(f.data.get("pending"));
 assert.equal(pending.type,"OUT");assert.equal(pending.origin,"picking");assert.equal(pending.shelfNo,"39");assert.equal(pending.quantity,3);
 f.release();const result=await first;assert.equal(result.ok,true);assert.equal(f.data.has("pending"),false);
 assert.equal(f.qty.value,"3");assert.equal(f.e.entryPos.value,"1101090045410");assert.equal(f.frames.length,0);
 assert.equal(f.events.filter(x=>x[0]==="movement").length,1);assert.equal(f.events.some(x=>x[0]==="alert"),false);
});
test("memo OUT cancel, invalid quantity and rejected or uncertain stock save",async()=>{
 for(const options of [{cancel:true},{error:{code:"stock/rejected",message:"在庫不足"}},{error:{code:"unavailable"}}]){
  const f=fixture({screen:"picking",...options});
  const result=await f.window.submitPickingStockOut({pos:"1101090045410",shelfNo:"34",quantity:3});
  assert.equal(result.ok,false);
  assert.equal(f.data.has("pending"),options.error?.code==="unavailable");
  assert.equal(f.frames.length,0);assert.equal(f.qty.value,"3");
 }
 const f=fixture({screen:"picking"});
 assert.equal((await f.window.submitPickingStockOut({pos:"1101090045410",shelfNo:"34",quantity:0})).ok,false);
 assert.equal(f.events.length,0);
 f.data.set("pending",JSON.stringify({type:"OUT",shelfNo:"34",name:"Test",pos:"1101090045410",quantity:3,operationId:"op-1",origin:"picking"}));
 assert.equal((await f.window.submitPickingStockOut({pos:"1101090045410",shelfNo:"34",quantity:2})).pending,true);
 assert.equal(f.events.length,0);
 await f.retry();
 assert.equal(f.events.filter(x=>x[0]==="movement").length,1);
 assert.equal(f.qty.value,"3");assert.equal(f.data.has("pending"),false);
});

test("mobile keyboard resize corrects an obscured scanner once after confirmed save",async()=>{
 const f=fixture({mobile:true});await f.submit();f.flush();
 f.resize({top:100,bottom:150});assert.equal(f.events.filter(x=>x[0]==="scroll").length,1);
 f.resize({top:30,bottom:80});assert.equal(f.events.filter(x=>x[0]==="scroll").length,2);
 f.resize({top:20,bottom:60});assert.equal(f.events.filter(x=>x[0]==="scroll").length,2);
});
test("mobile resize never interrupts a newly focused POS or new draft or expired correction",async()=>{
 for(const change of [f=>{f.document.activeElement=f.e.entryPos},f=>{f.e.entryPos.value="1"},f=>f.leave(),f=>f.expire(),f=>{f.e.entryBarcodeCamera.hidden=false}]){
  const f=fixture({mobile:true});await f.submit();f.flush();change(f);
  f.resize({top:30,bottom:80});assert.equal(f.events.filter(x=>x[0]==="scroll").length,1);
 }
});

test("slow intake size check never delays confirmed registration or overwrites the next scan",async()=>{
 const f=fixture({sizeDeferred:true});
 const done=await f.submit();assert.equal(done,undefined); // submitStockEntry is a UI event
 assert.equal(f.window.stockBusy,false);assert.equal(f.data.has("pending"),false);
 f.flush();assert.equal(f.events.filter(x=>x[0]==="scroll").length,1);
 f.e.entryPos.value="1101090045410";f.e.entryBarcodeMessage.textContent="次の商品を読み取りました";
 f.releaseSize();for(let i=0;i<5;i++)await Promise.resolve();
 assert.equal(f.e.entryBarcodeMessage.textContent,"次の商品を読み取りました");
});

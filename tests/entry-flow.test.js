import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";

const app=readFileSync(new URL("../app.js",import.meta.url),"utf8");
const html=readFileSync(new URL("../index.html",import.meta.url),"utf8");
function fixture(){
 const events=[],listeners=new Map(),rafs=[];
 let active=true,qr=0,barcodeStops=0,confirmations=0,confirmResult=true;
 const qty={value:"3",validity:{badInput:false},focus(options){events.push(["focus",options.preventScroll]);},closest(){return {scrollIntoView(options){events.push(["scroll",options.block]);}};}};
 const form={dataset:{mode:"in"},elements:{qty},reset(){qty.value="";for(const id of ["entryPos","entryProductName","entryShelf"])elements[id].value="";}};
 const elements={entryQty:qty,entryForm:form,entryShelf:{value:"07"},entryPos:{value:"1101090045410"},entryProductName:{value:"テスト商品"},entryBarcodeMessage:{textContent:"バーコード"},entryMessage:{textContent:"メッセージ"},entryQrStatus:{textContent:"07番棚下"},entry:{classList:{contains:()=>active}},...Object.fromEntries(["entryClearButton","entryDoneButton"].map(id=>[id,{addEventListener(type,fn){assert.equal(type,"click");listeners.set(id,fn);}}]))};
 const historyEntries=["home","scan"];
 const history={state:null,replaceState(state,title,url){events.push(["url",url]);}};
 const window={confirm(){confirmations++;return confirmResult;},stockBusy:false,pickingBusy:false,hasPendingStockEntry:()=>false};
 const document={getElementById(id){assert.ok(elements[id],id);return elements[id];}};
 const context=vm.createContext({window,document,URL,location:{href:"https://example.test/?shelf=07&mode=in"},history,screenHistory:historyEntries,stopBarcodeScanner(kind){assert.equal(kind,"entry");barcodeStops++;},showScreen(id,options){events.push(["screen",id,options.remember]);active=false;},startQrCamera(){qr++;},requestAnimationFrame(fn){rafs.push(fn);}});
 vm.runInContext(app.slice(app.indexOf("function hasEntryDraft"),app.indexOf("function openEntryFromUrl")),context);
 return {qty,form,elements,window,events,historyEntries,raf:()=>rafs.shift()(),reveal:()=>context.revealEntryQuantity(),click:id=>listeners.get(id)(),stats:()=>({qr,barcodeStops,confirmations}),cancel:()=>{confirmResult=false;},hide:()=>{active=false;}};
}
test("Clear and Finish are non-submit buttons, below the existing save button",()=>{
 const entry=html.match(/<section id="entry"[\s\S]+?<\/section>/)[0];
 assert.match(entry,/<button class="submit" type="submit">入出庫を登録する<\/button>[\s\S]+<button type="button"[^>]+id="entryClearButton">クリア<\/button><button type="button"[^>]+id="entryDoneButton">登録完了<\/button>/);
 assert.match(entry,/<input id="entryQty"[^>]+name="qty"[^>]+inputmode="numeric"/);
});
test("Clear resets product and quantity only, leaving shelf, mode and operator session",()=>{
 const f=fixture();f.click("entryClearButton");
 assert.equal(f.qty.value,"");assert.equal(f.elements.entryPos.value,"");assert.equal(f.elements.entryProductName.value,"");
 assert.equal(f.elements.entryShelf.value,"07");assert.equal(f.form.dataset.mode,"in");assert.equal(f.elements.entryQrStatus.textContent,"07番棚下");
 assert.deepEqual(f.stats(),{qr:0,barcodeStops:1,confirmations:0});
});
test("Finish confirms an unsaved draft; cancellation does not clear it or change screen",()=>{
 const f=fixture();f.cancel();f.click("entryDoneButton");assert.equal(f.qty.value,"3");assert.deepEqual(f.events,[]);assert.equal(f.stats().confirmations,1);
});
test("Finish clears old drill-in and reopens QR camera without adding a back-stack loop",()=>{
 const f=fixture();f.click("entryClearButton");f.click("entryDoneButton");
 assert.deepEqual(f.events,[["url","https://example.test/"],["screen","scan",false]]);assert.deepEqual(f.historyEntries,["home"]);assert.equal(f.stats().qr,1);assert.equal(f.stats().confirmations,0);
});
test("Neither action clears an unresolved save or navigates during an in-flight save",()=>{
 const f=fixture();f.window.hasPendingStockEntry=()=>true;
 for(const id of ["entryClearButton","entryDoneButton"])f.click(id);
 assert.equal(f.qty.value,"3");assert.match(f.elements.entryMessage.textContent,/未確認/);assert.deepEqual(f.events,[]);
 f.window.hasPendingStockEntry=()=>false;f.window.stockBusy=true;
 for(const id of ["entryClearButton","entryDoneButton"])f.click(id);
 assert.equal(f.qty.value,"3");assert.deepEqual(f.stats(),{qr:0,barcodeStops:0,confirmations:0});
});
test("Quantity waits for camera to hide, and ignores work after leaving entry",()=>{
 const f=fixture();f.reveal();assert.deepEqual(f.events,[]);f.raf();
 assert.deepEqual(f.events,[["focus",true],["scroll","center"]]);
 const g=fixture();g.reveal();g.hide();g.raf();assert.deepEqual(g.events,[]);
 assert.match(app,/stopBarcodeScanner\(kind\);\s*if\(kind==="entry"\)revealEntryQuantity\(\);/);
});

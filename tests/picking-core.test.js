import {test} from "node:test";
import assert from "node:assert/strict";
import {fold,groupStock,findProducts,itemPatch,parseNeeded,singlePickingCandidate,quantityScrollDelta,pickingQuantityKey,previewPickingCheck,visiblePickingCheck,pickingCheckAcknowledged,acceptPickingCommit,reconcilePickingSnapshot} from "../picking-core.js";
test("positive stock only, sum and shelf order, one-character search",()=>{
 const rows=[{pos:"1100000000001",name:"クッション ピンク",shelfNo:"28",quantity:5},{pos:"1100000000001",name:"クッション ピンク",shelfNo:"12",quantity:3},{pos:"1100000000002",name:"クッション ホワイト",shelfNo:"10",quantity:1},{pos:"1100000000003",name:"マグ",shelfNo:"01",quantity:0}];
 const m=groupStock(rows);
 assert.equal(m.size,2);assert.equal(m.get(rows[0].pos).total,8);assert.deepEqual(m.get(rows[0].pos).places.map(p=>p.shelf),["12","28"]);
 assert.equal(findProducts(m,"く","name").length,2);assert.equal(findProducts(m,"くっしょん ぴ","name").length,1);assert.equal(findProducts(m,rows[0].pos,"pos").length,1);assert.equal(findProducts(m,"","name").length,0);assert.equal(fold("ｸｯｼｮﾝ"),"くっしょん");
});
test("claim, complete, release, undo and quantity guard",()=>{
 const todo={state:"todo",owner:"",needed:2};const working={...todo,...itemPatch(todo,"claim","A","device-A")};
 assert.throws(()=>itemPatch(working,"claim","B","device-B"));assert.throws(()=>itemPatch(working,"done","B","device-B"));
 assert.equal(itemPatch(working,"done","A","device-A").state,"done");assert.equal(itemPatch(working,"release","B","device-B").state,"todo");assert.equal(itemPatch({...working,state:"done"},"undo","B","device-B").state,"todo");
 assert.deepEqual(itemPatch(todo,"quantity","A","device-A",5),{needed:5});assert.throws(()=>itemPatch(todo,"quantity","A","device-A",0));
});
test("needed accepts full-width numbers and rejects invalid or out-of-range input",()=>{
 assert.equal(parseNeeded("２"),2);assert.equal(parseNeeded(" 12 "),12);assert.equal(parseNeeded(9999),9999);
 for(const value of ["",0,-1,"1.5","1e2","10000","a"])assert.throws(()=>parseNeeded(value));
});

test("direct quantity entry requires exactly one unregistered candidate and complete POS",()=>{
 const a={pos:"1100000000001",name:"ポーチ"},b={pos:"1100000000002",name:"ポーチ ピンク"};
 assert.equal(singlePickingCandidate([a],[],"ポーチ","name"),a);
 assert.equal(singlePickingCandidate([a,b],[],"ポーチ","name"),null);
 assert.equal(singlePickingCandidate([a],[a],"ポーチ","name"),null);
 assert.equal(singlePickingCandidate([a],[],"110","pos"),null);
 assert.equal(singlePickingCandidate([a],[],a.pos,"pos"),a);
 assert.equal(singlePickingCandidate([a],[],a.pos,"barcode"),a);
 assert.equal(singlePickingCandidate([a],[],"　","name"),null);
 assert.equal(singlePickingCandidate([a],Array.from({length:200},()=>b),"ポーチ","name"),null);
});

test("quantity scroll centers form above keyboard and below sticky header",()=>{
 assert.equal(quantityScrollDelta({top:600,height:180},{top:0,height:800},60),260);
 assert.equal(quantityScrollDelta({top:600,height:180},{top:0,height:400},60),460);
 assert.equal(quantityScrollDelta({top:300,height:160},{top:100,height:400},60),80);
 assert.equal(quantityScrollDelta({top:100,height:100},{top:0,height:100},120),0);
});

test("custom quantity keypad replaces default, supports clear and backspace, limits to four digits",()=>{
 assert.equal(pickingQuantityKey("1","3",true),"3");
 assert.equal(pickingQuantityKey("3","2"),"32");
 assert.equal(pickingQuantityKey("32","backspace"),"3");
 assert.equal(pickingQuantityKey("1","backspace",true),"");
 assert.equal(pickingQuantityKey("32","clear"),"");
 assert.equal(pickingQuantityKey("0","4"),"4");
 assert.equal(pickingQuantityKey("9999","9"),"9999");
 assert.equal(pickingQuantityKey("12","x"),"12");
 assert.equal(parseNeeded(pickingQuantityKey("1","5",true)),5);
 assert.throws(()=>parseNeeded(pickingQuantityKey("1","clear")));
});

test("picking search modes use distinct fixed keyboard fields",async()=>{
 const {readFileSync}=await import("node:fs");
 const html=readFileSync(new URL("../index.html",import.meta.url),"utf8");
 const ui=readFileSync(new URL("../picking-ui.js",import.meta.url),"utf8");
 assert.match(html,/<input id="pickQuery" type="text" inputmode="text"/);
 assert.match(html,/<input id="pickPosQuery" type="text" inputmode="numeric"/);
 assert.match(html,/<input id="pickBarcodeQuery" type="text" inputmode="none" readonly/);
 assert.ok(ui.includes('search=searchInputs[mode]'));
 assert.ok(ui.includes('document.activeElement.blur()'));
 assert.ok(!ui.includes('search.inputMode='));
});

test("completion preview responds immediately, preserves newer shared revisions and rolls back on failure",()=>{
 const item={pos:"1100000000001",state:"todo",owner:"",worker:"",rev:4,needed:2};
 const p={preview:previewPickingCheck(item,true,"A","device-A"),confirmed:false};
 assert.equal(visiblePickingCheck(item,p).state,"done");
 assert.equal(visiblePickingCheck(item,p).rev,5);
 assert.equal(visiblePickingCheck(item,null).state,"todo");
 assert.equal(pickingCheckAcknowledged(p.preview,p),false);
 p.confirmed=true;
 assert.equal(pickingCheckAcknowledged(item,p),false);
 assert.equal(pickingCheckAcknowledged(p.preview,p),true);
 const newer={...item,rev:6};
 assert.deepEqual(visiblePickingCheck(newer,p),newer);
 const undo=previewPickingCheck(p.preview,false,"A","device-A");
 assert.equal(undo.state,"todo");assert.equal(undo.rev,6);
 assert.throws(()=>previewPickingCheck({...item,state:"working",owner:"other"},true,"A","device-A"));
});

test("single item unlocks after commit even when listener has not delivered updated revision",()=>{
 const original={pos:"1100000000001",state:"todo",owner:"",worker:"",rev:0,needed:1};
 const commits=new Map();
 const done=previewPickingCheck(original,true,"A","device-A");
 let rows=acceptPickingCommit([original],commits,done);
 assert.equal(rows[0].state,"done");
 rows=reconcilePickingSnapshot([original],commits);
 assert.equal(rows[0].rev,1);
 const undo=previewPickingCheck(rows[0],false,"A","device-A");
 rows=acceptPickingCommit(rows,commits,undo);
 assert.equal(rows[0].state,"todo");assert.equal(rows[0].rev,2);
 rows=reconcilePickingSnapshot([done],commits);
 assert.equal(rows[0].state,"todo");
 rows=reconcilePickingSnapshot([undo],commits);
 assert.equal(commits.size,0);
 const newer={...undo,rev:3,state:"done"};
 assert.deepEqual(acceptPickingCommit([newer],commits,undo),[newer]);
});

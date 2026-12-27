import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
const src=fs.readFileSync(new URL("../picking-ui.js",import.meta.url),"utf8");
const html=fs.readFileSync(new URL("../index.html",import.meta.url),"utf8");
const block=src.slice(src.indexOf(" function outItems(){"),src.indexOf(" function renderItems(){"));
const p1="9000000000001",p2="9000000000002",p3="9000000000003";
function fixture({single=false,pending=false,result={ok:true,message:"出庫登録しました。"}}={}){
 const calls=[],handlers={},status=[],alerts=[];
 const elem=(v={})=>({value:"",textContent:"",disabled:false,children:[],...v,replaceChildren(...els){this.children=els},addEventListener(k,f){this[k]=f}});
 const outProduct=elem(),outShelf=elem(),outQty=elem(),outSubmit=elem(),outMessage=elem();
 const outDialog={open:false,events:{},showModal(){this.open=true},close(){this.open=false;this.events.close?.()},addEventListener(k,f){this.events[k]=f}};
 const fields=[outProduct,outShelf,outQty,outSubmit],outForm={querySelectorAll:()=>fields,addEventListener(k,f){handlers[k]=f}};
 const els={pickOutOpen:elem(),pickOutCancel:elem(),pickOutAvailable:elem(),pickOutFeedback:elem(),pickOutSingle:elem(),pickOutSingleName:elem(),pickOutProductChoice:elem(),pendingStockPanel:elem({scrollIntoView(){calls.push("pending-panel")}})};
 const items=[{pos:p1,name:"検証商品A",needed:3,state:"todo"},{pos:p2,name:"検証商品B",needed:5,state:"done"},{pos:p3,name:"他担当",needed:9,state:"working",owner:"other"}].slice(0,single?1:3);
 const stock=new Map([[p1,{places:[{shelf:"34",quantity:3}]}],[p2,{places:[{shelf:"01",quantity:2},{shelf:"39",quantity:8}]}],[p3,{places:[{shelf:"05",quantity:4}]}]]);
 const window={hasPendingStockEntry:()=>pending,submitPickingStockOut:async x=>{calls.push({...x});return result}};
 const ctx=vm.createContext({window,document:{createElement:()=>elem()},$:id=>els[id],stock,items,owner:"me",selected:"memo",generation:1,
  outProduct,outShelf,outQty,outSubmit,outMessage,outDialog,outForm,outSaving:false,stockConfirmed:true,live:()=>true,writable:()=>true,
  clearSelection(){},renderItems(){},renderSearch(){},setStatus:s=>status.push(s),alert:s=>alerts.push(s)});
 vm.runInContext(block,ctx);
 return {ctx,els,outProduct,outShelf,outQty,outDialog,outSubmit,outMessage,stock,calls,status,open:()=>els.pickOutOpen.onclick(),
  submit:()=>handlers.submit({preventDefault(){}})};
}
test("single global colored button is directly above memo delete; single item/shelf preselected",()=>{
 const button=html.indexOf('id="pickOutOpen"'),archive=html.indexOf('id="pickArchive"');
 assert(button>html.indexOf('id="pickItems"')&&button<archive);
 assert.equal((html.match(/id="pickOutOpen"/g)||[]).length,1);
 const f=fixture({single:true});f.open();
 assert.equal(f.outDialog.open,true);assert.equal(f.els.pickOutSingle.hidden,false);assert.equal(f.els.pickOutSingleName.textContent,"検証商品A");assert.equal(f.els.pickOutProductChoice.hidden,true);assert.equal(f.outProduct.value,p1);assert.equal(f.outShelf.value,"34");assert.equal(f.outQty.value,"3");assert.equal(f.outSubmit.disabled,false);
});
test("multiple products choose item then valid shelf and quantity, no other owner's item",async()=>{
 const f=fixture();f.open();
 assert.equal(f.els.pickOutSingle.hidden,true);assert.equal(f.els.pickOutProductChoice.hidden,false);assert.deepEqual(f.outProduct.children.map(x=>x.value),["",p1,p2]);assert.equal(f.outProduct.value,"");
 f.outProduct.value=p2;f.outProduct.onchange();assert.deepEqual(f.outShelf.children.map(x=>x.value),["","01","39"]);
 f.outShelf.value="39";f.outShelf.onchange();assert.equal(f.outQty.value,"5");
 f.outQty.value="9";await f.submit();assert.equal(f.calls.length,0);
 f.outQty.value="4";await f.submit();
 assert.deepEqual(f.calls,[{pos:p2,shelfNo:"39",quantity:4}]);assert.equal(f.outDialog.open,false);assert.equal(f.els.pickOutFeedback.textContent,"出庫登録しました。");
});
test("pending operation blocks new out, stock changes are rechecked",async()=>{
 const blocked=fixture({single:true,pending:true});blocked.open();assert.equal(blocked.outDialog.open,false);assert.deepEqual(blocked.calls,["pending-panel"]);
 const f=fixture({single:true});f.open();f.stock.get(p1).places[0].quantity=2;await f.submit();
 assert.equal(f.calls.length,0);assert.equal(f.outDialog.open,true);
 const fail=fixture({single:true,result:{ok:false,pending:true,message:"保存結果不明"}});fail.open();await fail.submit();
 assert.equal(fail.outDialog.open,false);assert.equal(fail.calls.at(-1),"pending-panel");
});

test("losing an eligible selected product never silently selects a different item",()=>{
 const f=fixture();f.open();f.outProduct.value=p1;f.outProduct.onchange();
 f.stock.delete(p1);vm.runInContext("renderOutChoices()",f.ctx);
 assert.equal(f.outProduct.value,"");assert.equal(f.outSubmit.disabled,true);
});

test("losing the chosen shelf requires a new shelf choice",()=>{
 const f=fixture();f.open();f.outProduct.value=p2;f.outProduct.onchange();
 f.outShelf.value="39";f.outShelf.onchange();
 f.stock.get(p2).places=[{shelf:"01",quantity:2}];vm.runInContext("renderOutChoices()",f.ctx);
 assert.equal(f.outShelf.value,"");assert.equal(f.outSubmit.disabled,true);
});

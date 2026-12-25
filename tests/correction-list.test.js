import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
const source=readFileSync(new URL("../admin-menu.js",import.meta.url),"utf8");
const product="1101010046862",other="1101010046879";
const row=(p=product,s="54",n=3,name="登録商品")=>({id:p+"_"+s,data:()=>({pos:p,shelfNo:s,name,quantity:n,lastMovementId:"old"})});
function fixture({rows=[row()],metadata={fromCache:false,hasPendingWrites:false},error=false,delay=false,quantity=5}={}){
 const events=[];let authorized=true,finish,selectedResult=null;
 const el=()=>({hidden:false,disabled:false,value:"",textContent:"",children:[],attrs:{},listeners:{},
  append(...a){this.children.push(...a)},replaceChildren(...a){this.children=a},setAttribute(k,v){this.attrs[k]=v},
  querySelectorAll(tag){return this.children.filter(x=>x.tag===tag)},addEventListener(k,f){this.listeners[k]=f},
  focus(){},scrollIntoView(){events.push(["scroll"])}}); 
 const fields=Object.fromEntries(["correctListButton","correctRegisteredList","correctClose","correctShelf","correctPos","correctTarget","correctRead","correctSave","correctStatus","correctCurrent"].map(k=>[k,el()]));
 const shelf=fields.correctShelf,pos=fields.correctPos,target=fields.correctTarget,read=fields.correctRead,save=fields.correctSave,status=fields.correctStatus,current=fields.correctCurrent,listButton=fields.correctListButton,registeredList=fields.correctRegisteredList;
 shelf.value="54";registeredList.hidden=true;
 const correction=el(),correctionButton=el(),scanButton=el(),scanMessage=el();
 const gate={isAuthorized:()=>authorized};
 const ctx=vm.createContext({document:{createElement:tag=>({...el(),tag})},$:(id)=>fields[id],shelf,pos,target,read,save,status,current,listButton,registeredList,correction,correctionButton,scanButton,scanMessage,gate,adminDb:"admin",window:{installCorrectionBarcodeScanner:()=>{}},stopScan:()=>{},preview:null,selected:null,requestVersion:0,correctionBusy:false,
  query:(c,w)=>[c,w],collection:(db,name)=>[db,name],where:(...v)=>v,doc:(...v)=>v,
  getDocsFromServer:async q=>{events.push(["query",q]);if(delay)await new Promise(r=>finish=r);if(error)throw Error("failed");return {metadata,docs:rows}},
  getDocFromServer:async ref=>{events.push(["read",ref]);return {exists:()=>true,data:()=>({name:"最新商品",quantity,lastMovementId:"fresh"})}}
 });
 vm.runInContext(source.slice(source.indexOf(" function invalidate()"),source.indexOf(" save.onclick=async")),ctx);
 return {fields,shelf,pos,target,save,status,current,listButton,registeredList,events,ctx,correction,authorize:x=>authorized=x,release:()=>finish(),select:()=>registeredList.querySelectorAll("button")[0].onclick()};
}
test("correction panel provides a shelf-specific explicit list, selects fresh current stock",async()=>{
 assert.match(source,/id="correctListButton"[^>]*>登録済み一覧を表示/);
 const f=fixture({rows:[row(other,"54",0,"別商品"),row()]});
 assert.equal(f.events.length,0);
 await f.listButton.onclick();
 assert.deepEqual(JSON.parse(JSON.stringify(f.events)),[["query",[["admin","stock"],["shelfNo","==","54"]]]]);
 const buttons=f.registeredList.querySelectorAll("button");
 assert.equal(buttons.length,2);assert.match(buttons[0].children[0].textContent,/3個/);assert.match(buttons[1].children[0].textContent,/0個/);
 assert.equal(f.target.disabled,true);
 await f.select();
 assert.equal(f.pos.value,product);assert.equal(f.target.value,"5");assert.equal(f.save.disabled,false);assert.equal(f.registeredList.hidden,true);
 assert.match(f.current.textContent,/現在庫 5個/);
 assert.deepEqual(JSON.parse(JSON.stringify(f.events[1])),["read",["admin","stock",product+"_54"]]);
 assert.equal(f.events[2][0],"scroll");assert.equal(vm.runInContext("selected.expectedLastMovementId",f.ctx),"fresh");
});
test("empty, server failure, unconfirmed or wrong-shelf rows never allow selecting stock",async()=>{
 for(const options of [{rows:[]},{error:true},{metadata:{fromCache:true,hasPendingWrites:false}},{rows:[row(product,"55")]}]){
  const f=fixture(options);await f.listButton.onclick();assert.equal(f.registeredList.querySelectorAll("button").length,0);assert.equal(f.save.disabled,true);assert.equal(f.target.disabled,true);
  assert.match(f.registeredList.children.map(x=>x.textContent).join(" "),/ありません|取得できません/);
 }
});
test("shelf change and dialog closure clear old list and invalidate callbacks",async()=>{
 const f=fixture();await f.listButton.onclick();const stale=f.registeredList.querySelectorAll("button")[0].onclick;
 f.shelf.value="55";f.shelf.listeners.change();assert.equal(f.registeredList.hidden,true);await stale();assert.equal(f.events.length,1);
 const g=fixture({delay:true});const pending=g.listButton.onclick();g.authorize(false);vm.runInContext("resetCorrection()",g.ctx);g.release();await pending;assert.equal(g.registeredList.hidden,true);assert.equal(g.registeredList.children.length,0);
 const h=fixture();h.authorize(false);await h.listButton.onclick();assert.equal(h.events.length,0);
});

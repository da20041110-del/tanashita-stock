import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
const ui=readFileSync(new URL("../picking-ui.js",import.meta.url),"utf8");
const html=readFileSync(new URL("../index.html",import.meta.url),"utf8");
const code=ui.slice(ui.indexOf(" for(const input of [searchInputs.name,searchInputs.pos,searchInputs.pop])"),ui.indexOf(' $("pickSort").onchange=renderItems;'));
test("品出しの商品名クリアは入力イベントを通じて候補・選択・自動選択を解除し、メモを保持",()=>{
 const inputs=Object.fromEntries(["name","pos","pop"].map(key=>[key,{value:key==="name"?"ツイード":"保持",handlers:{},addEventListener(k,f){this.handlers[k]=f},dispatchEvent(e){this.handlers[e.type]()},focus(){this.focused=true}}]));
 const els={clearPickNameButton:{},pickAddFeedback:{textContent:"追加済み"}};
 const items=[{pos:"1101090000001",needed:3}];const calls=[];
 const ctx=vm.createContext({searchInputs:inputs,search:inputs.name,mode:"name",busy:false,composing:true,suppressedKey:"name|ツイード",items,Event:class{constructor(type){this.type=type}},$:id=>els[id],clearSelection(){calls.push("cancel pending selection and timer")},renderSearch(){calls.push("render")},cancelAuto(){}});
 vm.runInContext(code,ctx);els.clearPickNameButton.onclick();
 assert.equal(inputs.name.value,"");assert.equal(inputs.pos.value,"保持");assert.equal(inputs.pop.value,"保持");
 assert.equal(ctx.composing,false);assert.equal(ctx.suppressedKey,"");assert.equal(els.pickAddFeedback.textContent,"");
 assert.deepEqual(calls,["cancel pending selection and timer","render"]);assert.equal(inputs.name.focused,true);assert.deepEqual(items,[{pos:"1101090000001",needed:3}]);
 inputs.name.value="次の商品";ctx.busy=true;els.clearPickNameButton.onclick();assert.equal(inputs.name.value,"次の商品");
 ctx.busy=false;ctx.mode="pop";ctx.search=inputs.pop;els.clearPickNameButton.onclick();assert.equal(inputs.pop.value,"保持");
});
test("クリアボタンは商品名検索欄の隣にあり、他の検索方法には出ない",()=>{
 assert.match(html,/<div class="pick-name-row" id="pickNameRow"><label[^>]*><input id="pickQuery"[^>]*><\/label><button[^>]*id="clearPickNameButton">クリア<\/button>/);
 assert.match(html,/<button[^>]*id="searchProductButton"[^>]*>検索する<\/button><button[^>]*id="clearProductNameButton"[^>]*hidden>クリア<\/button>/);
 assert.match(ui,/\$\("pickNameRow"\)\.hidden=mode!=="name"/);
});

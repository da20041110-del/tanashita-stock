import test from "node:test";
import assert from "node:assert/strict";
import {canReloadForUpdate,createUpdateChecker} from "../update-core.js";
const base={visible:true,home:true,busy:false,pending:false,dialog:false,editing:false,camera:false};
test("reload only on safe visible home",()=>{assert.equal(canReloadForUpdate(base),true);for(const key of ["busy","pending","dialog","editing","camera"])assert.equal(canReloadForUpdate({...base,[key]:true}),false);for(const key of ["home","visible"])assert.equal(canReloadForUpdate({...base,[key]:false}),false)});
test("update verified, deferred when busy, no reload loop, offline safe",async()=>{let state={...base},last=null,loads=0,clock=1,ready=false,fail=false,changed=false,id="b".repeat(40);
const check=createUpdateChecker({current:"a".repeat(40),readRelease:async()=>{if(fail)throw Error("offline");return {id}},verifyPage:async()=>{if(changed)state.busy=true;return ready},readState:()=>state,readAttempt:()=>last,writeAttempt:x=>{last=x;return true},reload:()=>loads++,now:()=>clock,notify:()=>{}});
await check();assert.equal(loads,0);ready=true;changed=true;await check();assert.equal(loads,0);changed=false;state.busy=false;fail=true;await check();assert.equal(loads,0);fail=false;await check();assert.equal(loads,1);await check();assert.equal(loads,1);clock+=300001;await check();assert.equal(loads,2);id="a".repeat(40);await check();assert.equal(loads,2)});
test("storage failure prevents reload",async()=>{let calls=0;const check=createUpdateChecker({current:"a".repeat(40),readRelease:async()=>({id:"b".repeat(40)}),verifyPage:async()=>true,readState:()=>base,readAttempt:()=>null,writeAttempt:()=>false,reload:()=>calls++,now:()=>1,notify:()=>{}});await check();assert.equal(calls,0)});

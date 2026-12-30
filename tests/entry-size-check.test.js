import test from "node:test";
import assert from "node:assert/strict";
import {createEntrySizeCheck} from "../capacity-core.js";
const pos="1101090045410",other="1101090081494",furniture="1108030015175";
test("one hourly public table check for repeated and simultaneous intake; never block on errors",async()=>{
 let now=0,calls=0,complete;
 const known=new Map([[pos,{liters:1}]]);
 const check=createEntrySizeCheck(()=>{calls++;return new Promise(resolve=>complete=resolve)},()=>now);
 const first=check(pos,"Test"),second=check(other,"Other");
 await Promise.resolve();assert.equal(calls,1);
 complete({index:known,patterns:[],latest:true,patternsLatest:true,estimatesLatest:true});
 assert.equal(await first,"known");assert.equal(await second,"missing");
 assert.equal(await check(pos,"Test"),"known");assert.equal(await check(furniture,"furniture"),"excluded");assert.equal(calls,1);
 now=3600001;const later=check(other,"Other");await Promise.resolve();assert.equal(calls,2);
 complete({index:new Map(),patterns:[],latest:false,patternsLatest:true,estimatesLatest:true});assert.equal(await later,"unavailable");
});
test("network failure is unavailable, not missing; retry is throttled",async()=>{
 let calls=0,now=0;const check=createEntrySizeCheck(async()=>{calls++;throw Error("offline")},()=>now);
 assert.equal(await check(pos,"Test"),"unavailable");assert.equal(await check(other,"Other"),"unavailable");assert.equal(calls,1);
 now=300001;assert.equal(await check(pos,"Test"),"unavailable");assert.equal(calls,2);
});

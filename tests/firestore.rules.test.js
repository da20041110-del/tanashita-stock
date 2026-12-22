import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment
} from "@firebase/rules-unit-testing";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  updateDoc, runTransaction, writeBatch
} from "firebase/firestore";

import * as sdk from "firebase/firestore";
import { applyStockMovement, applyStockCorrection } from "../stock-service.js";

const PROJECT_ID = "demo-tanashita-stock";
const SHARED_UID = "0OMf8hMlmPbhApS0yYvwmkoh6WK2";
const OTHER_UID = "not-the-shared-account";
const POS = "4901234567890";
let testEnv;

before(async () => {
  const rules = await readFile(new URL("../firestore.rules", import.meta.url), "utf8");
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules }
  });
});

beforeEach(async () => {
  await testEnv.clearFirestore();
});

after(async () => {
  await testEnv?.cleanup();
});

async function createProduct(db, pos = POS, name = "テスト商品", extra = {}) {
  return setDoc(doc(db, "products", pos), {
    pos,
    name,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...extra
  });
}

describe("Firestore rules: product master", () => {
  it("allows the shared account to create a valid product with server timestamps", async () => {
    const db = testEnv.authenticatedContext(SHARED_UID).firestore();
    await assertSucceeds(createProduct(db));
    await assertSucceeds(getDoc(doc(db, "products", POS)));
  });

  it("allows the shared account to read the product list", async () => {
    const db = testEnv.authenticatedContext(SHARED_UID).firestore();
    await assertSucceeds(getDocs(collection(db, "products")));
  });

  it("allows changing only the product name and updatedAt", async () => {
    const db = testEnv.authenticatedContext(SHARED_UID).firestore();
    await createProduct(db);
    await assertSucceeds(updateDoc(doc(db, "products", POS), {
      name: "更新後の商品名",
      updatedAt: serverTimestamp()
    }));
  });

  it("denies unauthenticated reads and writes", async () => {
    const db = testEnv.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(db, "products", POS)));
    await assertFails(createProduct(db, "4901234567891"));
  });

  it("denies a different authenticated account", async () => {
    const db = testEnv.authenticatedContext(OTHER_UID).firestore();
    await assertFails(getDoc(doc(db, "products", POS)));
    await assertFails(createProduct(db, "4901234567892"));
  });

  it("rejects invalid POS values and a POS that differs from the document ID", async () => {
    const db = testEnv.authenticatedContext(SHARED_UID).firestore();
    await assertFails(createProduct(db, "123"));
    await assertFails(setDoc(doc(db, "products", "4901234567893"), {
      pos: "4901234567894",
      name: "POS不一致",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    }));
  });

  it("rejects blank names and unexpected fields such as price or staff name", async () => {
    const db = testEnv.authenticatedContext(SHARED_UID).firestore();
    await assertFails(createProduct(db, "4901234567895", ""));
    await assertFails(createProduct(db, "4901234567896", "価格付き商品", { price: 1000 }));
    await assertFails(createProduct(db, "4901234567897", "担当者付き商品", { staffName: "staff" }));
  });

  it("denies product deletion and changing the POS or createdAt", async () => {
    const db = testEnv.authenticatedContext(SHARED_UID).firestore();
    await createProduct(db);
    await assertFails(deleteDoc(doc(db, "products", POS)));
    await assertFails(updateDoc(doc(db, "products", POS), {
      pos: "4901234567898",
      name: "POS変更",
      updatedAt: serverTimestamp()
    }));
  });
});


const input = (id, extra={}) => ({type:"IN",pos:POS,shelfNo:"03",name:"テスト商品",quantity:4,staffName:"テスト担当",operationId:id,...extra});
const op = n => "test-operation-" + String(n).padStart(6,"0");
const stock = db => doc(db,"stock",POS+"_03");
const apply = (db,id,extra={}) => applyStockMovement(db,input(id,extra),sdk);
describe("Atomic stock and immutable movements", () => {
  it("creates product, stock and history atomically; retry is idempotent", async()=>{
    const db=testEnv.authenticatedContext(SHARED_UID).firestore();
    const first=await assertSucceeds(apply(db,op(1)));
    assert.equal(first.afterQuantity,4);
    const retry=await assertSucceeds(apply(db,op(1)));
    assert.equal(retry.duplicate,true);
    assert.equal((await getDoc(stock(db))).data().quantity,4);
    assert.equal((await getDocs(collection(db,"movements"))).size,1);
    await assert.rejects(apply(db,op(1),{quantity:5}));
  });
  it("supports simultaneous incoming operations, serializes outgoing operations and refuses negative stock", async()=>{
    const a=testEnv.authenticatedContext(SHARED_UID).firestore();
    const b=testEnv.authenticatedContext(SHARED_UID).firestore();
    await Promise.all([apply(a,op(1)),apply(b,op(2))]);
    assert.equal((await getDoc(stock(a))).data().quantity,8);
    const results=await Promise.allSettled([apply(a,op(3),{type:"OUT",quantity:5}),apply(b,op(4),{type:"OUT",quantity:5})]);
    assert.equal(results.filter(r=>r.status==="fulfilled").length,1);
    assert.equal((await getDoc(stock(a))).data().quantity,3);
    assert.equal((await getDocs(collection(a,"movements"))).size,3);
    await assertSucceeds(apply(a,op(5),{type:"OUT",quantity:3}));
    assert.equal((await getDoc(stock(a))).data().quantity,0);
  });
  it("refuses unauthenticated and other account reads or transactions",async()=>{
    for(const ctx of [testEnv.unauthenticatedContext(),testEnv.authenticatedContext(OTHER_UID)]){
      const db=ctx.firestore();
      await assertFails(getDoc(stock(db)));
      await assertFails(getDocs(collection(db,"movements")));
      await assertFails(apply(db,op(1)));
    }
  });
  it("rejects stock-only edits, history-only creation, history mutation, deletes and movement replay",async()=>{
    const db=testEnv.authenticatedContext(SHARED_UID).firestore();
    await apply(db,op(1));
    const ref=doc(db,"movements",op(1));
    const data=(await getDoc(ref)).data();
    await assertFails(updateDoc(stock(db),{quantity:20,updatedAt:serverTimestamp()}));
    await assertFails(setDoc(doc(db,"movements",op(2)),{...data,operationId:op(2),createdAt:serverTimestamp()}));
    await assertFails(updateDoc(ref,{staffName:"別人"}));
    await assertFails(deleteDoc(ref));
    await assertFails(deleteDoc(stock(db)));
    await assertFails(updateDoc(stock(db),{lastMovementId:op(1),updatedAt:serverTimestamp()}));
  });
  it("rejects forged before, after, negative, shelf and unexpected fields even in atomic batch",async()=>{
    const db=testEnv.authenticatedContext(SHARED_UID).firestore();
    await apply(db,op(1));
    for(const patch of [
      {beforeQuantity:0,afterQuantity:5,quantity:5},
      {beforeQuantity:4,afterQuantity:20,quantity:1},
      {type:"OUT",quantity:5,afterQuantity:-1},
      {shelfNo:"80"},{price:100}
    ]){
      const m={...input(op(2)),beforeQuantity:4,afterQuantity:5,quantity:1,createdAt:serverTimestamp(),...patch};
      const b=writeBatch(db);
      b.set(stock(db),{pos:POS,name:m.name,shelfNo:m.shelfNo,quantity:m.afterQuantity,lastMovementId:op(2),updatedAt:serverTimestamp()});
      b.set(doc(db,"movements",op(2)),m);
      await assertFails(b.commit());
    }
    assert.equal((await getDoc(stock(db))).data().quantity,4);
    assert.equal((await getDocs(collection(db,"movements"))).size,1);
  });
});


describe("Administrator access bootstrap",()=>{
 const adminUid="test-admin-uid",path=db=>doc(db,"settings","adminAccess");
 const data={uid:adminUid,email:"admin@example.invalid"};
 beforeEach(async()=>{await testEnv.withSecurityRulesDisabled(async ctx=>setDoc(path(ctx.firestore()),data))});
 it("only staff and configured admin may read",async()=>{
  for(const uid of [SHARED_UID,adminUid])assert.equal((await assertSucceeds(getDoc(path(testEnv.authenticatedContext(uid).firestore())))).data().uid,adminUid);
  for(const ctx of [testEnv.unauthenticatedContext(),testEnv.authenticatedContext(OTHER_UID)])await assertFails(getDoc(path(ctx.firestore())));
 });
 it("no client can change or enumerate roles",async()=>{
  for(const uid of [SHARED_UID,adminUid,OTHER_UID]){
   const db=testEnv.authenticatedContext(uid).firestore();
   await assertFails(setDoc(path(db),{...data,uid}));await assertFails(deleteDoc(path(db)));await assertFails(getDocs(collection(db,"settings")));
  }
 });
 it("admin regular stock movements are denied",async()=>{await assertFails(apply(testEnv.authenticatedContext(adminUid).firestore(),op(20)))});
});

describe("Backup role: only the three inventory collections, no writes",()=>{
 const uid="test-backup-uid",admin="test-admin-uid",role=db=>doc(db,"settings","backupAccess");
 beforeEach(async()=>{
  await testEnv.withSecurityRulesDisabled(async ctx=>{
   const db=ctx.firestore();
   await setDoc(role(db),{uid});
   await setDoc(doc(db,"settings","adminAccess"),{uid:admin,email:"admin@example.invalid"});
   await setDoc(doc(db,"privateOther","sample"),{value:1});
  });
  await apply(testEnv.authenticatedContext(SHARED_UID).firestore(),op(1));
 });
 it("reads stock, products and movements only",async()=>{
  const db=testEnv.authenticatedContext(uid).firestore();
  for(const [c,id] of [["products",POS],["stock",POS+"_03"],["movements",op(1)]]){
   assert.equal((await assertSucceeds(getDoc(doc(db,c,id)))).exists(),true);
   assert.equal((await assertSucceeds(getDocs(collection(db,c)))).size,1);
  }
  for(const [c,id] of [["settings","adminAccess"],["settings","backupAccess"],["privateOther","sample"]])await assertFails(getDoc(doc(db,c,id)));
  await assertFails(getDocs(collection(db,"settings")));
 });
 it("cannot create, change or delete inventory or grant access",async()=>{
  const db=testEnv.authenticatedContext(uid).firestore();
  await assertFails(createProduct(db,"4901234567891"));
  await assertFails(updateDoc(doc(db,"products",POS),{name:"changed",updatedAt:serverTimestamp()}));
  await assertFails(apply(db,op(2)));
  for(const [c,id] of [["products",POS],["stock",POS+"_03"],["movements",op(1)]]){
   await assertFails(updateDoc(doc(db,c,id),{name:"changed"}));
   await assertFails(deleteDoc(doc(db,c,id)));
   await assertFails(setDoc(doc(db,c,"new"),{name:"new"}));
  }
  await assertFails(setDoc(role(db),{uid:OTHER_UID}));await assertFails(deleteDoc(role(db)));
 });
 it("denies unrelated users and revokes access when role changes or disappears",async()=>{
  for(const ctx of [testEnv.unauthenticatedContext(),testEnv.authenticatedContext(OTHER_UID)])await assertFails(getDocs(collection(ctx.firestore(),"stock")));
  const db=testEnv.authenticatedContext(uid).firestore();
  await testEnv.withSecurityRulesDisabled(async ctx=>setDoc(role(ctx.firestore()),{uid:"replacement"}));
  await assertFails(getDocs(collection(db,"stock")));
  await testEnv.withSecurityRulesDisabled(async ctx=>deleteDoc(role(ctx.firestore())));
  await assertFails(getDocs(collection(db,"stock")));
  await assertSucceeds(getDocs(collection(testEnv.authenticatedContext(SHARED_UID).firestore(),"stock")));
 });
});

describe("Administrator inventory correction",()=>{
 const uid="test-admin-uid";
 const correction=(db,n,extra={})=>applyStockCorrection(db,{pos:POS,shelfNo:"03",expectedQuantity:4,expectedLastMovementId:op(1),targetQuantity:2,staffName:"管理担当",operationId:op(n),...extra},sdk);
 beforeEach(async()=>{
  await testEnv.withSecurityRulesDisabled(ctx=>setDoc(doc(ctx.firestore(),"settings","adminAccess"),{uid,email:"admin@example.invalid"}));
  await apply(testEnv.authenticatedContext(SHARED_UID).firestore(),op(1));
 });
 it("sets exact quantity, records correction and permits zero; retry is idempotent",async()=>{
  const db=testEnv.authenticatedContext(uid).firestore();
  const result=await assertSucceeds(correction(db,2,{targetQuantity:0}));
  assert.equal(result.afterQuantity,0);assert.equal(result.type,"CORRECTION");
  assert.equal((await getDoc(stock(db))).data().quantity,0);
  assert.equal((await getDoc(doc(db,"movements",op(2)))).data().beforeQuantity,4);
  assert.equal((await correction(db,2,{targetQuantity:0})).duplicate,true);
  await assertSucceeds(correction(db,3,{expectedQuantity:0,expectedLastMovementId:op(2),targetQuantity:7}));
  assert.equal((await getDoc(stock(db))).data().quantity,7);
 });
 it("rejects stale confirmation after another movement",async()=>{
  const db=testEnv.authenticatedContext(uid).firestore();
  await apply(testEnv.authenticatedContext(SHARED_UID).firestore(),op(2));
  await assert.rejects(correction(db,3));
  assert.equal((await getDoc(stock(db))).data().quantity,8);
 });
 it("rejects unauthorized corrections, direct writes, missing stock and invalid numbers",async()=>{
  for(const other of [SHARED_UID,OTHER_UID])await assert.rejects(correction(testEnv.authenticatedContext(other).firestore(),2));
  const db=testEnv.authenticatedContext(uid).firestore();
  await assert.rejects(correction(db,2,{targetQuantity:-1}));
  await assert.rejects(correction(db,2,{targetQuantity:4}));
  await assert.rejects(correction(db,2,{shelfNo:"04"}));
  await assertFails(updateDoc(stock(db),{quantity:2,updatedAt:serverTimestamp()}));
  assert.equal((await getDoc(stock(db))).data().quantity,4);
 });
});

import {changeItem,addPickingItem} from "../picking-core.js";

describe("Shared picking memos",()=>{
 const id="test-picking-memo-01",ownerA="test-device-owner-A",ownerB="test-device-owner-B";
 const mr=db=>doc(db,"pickingMemos",id),ir=db=>doc(db,"pickingMemos",id,"items",POS);
 const memo=()=>({title:"品出し",createdBy:"担当A",createdAt:serverTimestamp(),updatedAt:serverTimestamp(),archived:false,rev:0});
 const item=()=>({pos:POS,name:"テスト商品",needed:3,state:"todo",worker:"",owner:"",rev:0,updatedAt:serverTimestamp()});
 beforeEach(async()=>{const db=testEnv.authenticatedContext(SHARED_UID).firestore();await setDoc(mr(db),memo());await setDoc(ir(db),item())});
 it("preserves optional locations across shared reads and legacy title updates",async()=>{
  const a=testEnv.authenticatedContext(SHARED_UID).firestore(),b=testEnv.authenticatedContext(SHARED_UID).firestore();
  const ref=doc(a,"pickingMemos","test-location-memo"),location="売場<&>　".repeat(70);
  await assertSucceeds(setDoc(ref,{...memo(),pickingLocation:location}));
  await assertSucceeds(updateDoc(ref,{title:"変更後",updatedAt:serverTimestamp(),rev:1}));
  assert.equal((await getDoc(doc(b,"pickingMemos",ref.id))).data().pickingLocation,location);
  await assertSucceeds(updateDoc(mr(a),{title:"旧メモ",updatedAt:serverTimestamp(),rev:1}));
  assert.equal((await getDoc(mr(b))).data().pickingLocation,undefined);
  for(const value of [42,"場".repeat(501)])await assertFails(updateDoc(ref,{pickingLocation:value,updatedAt:serverTimestamp(),rev:2}));
 });
 it("actual add transaction appends multiple products with no stock or product records and preserves previous items",async()=>{
  const a=testEnv.authenticatedContext(SHARED_UID).firestore(),b=testEnv.authenticatedContext(SHARED_UID).firestore();
  const first={pos:"1100000000001",name:"ツイード ポーチ"},second={pos:"1100000000002",name:"リボン バッグ"};
  await assertSucceeds(addPickingItem(a,sdk,id,first,"２"));
  await assertSucceeds(addPickingItem(a,sdk,id,second,3));
  const all=await getDocs(collection(b,"pickingMemos",id,"items"));
  assert.equal(all.size,3);
  assert.equal((await getDoc(doc(b,"pickingMemos",id,"items",first.pos))).data().needed,2);
  assert.equal((await getDoc(doc(b,"pickingMemos",id,"items",second.pos))).data().needed,3);
  assert.equal((await getDoc(mr(b))).data().rev,2);
  await assert.rejects(addPickingItem(b,sdk,id,first,9));
  await assert.rejects(addPickingItem(a,sdk,id,{pos:"1100000000003",name:"商品"},0));
  assert.equal((await getDocs(collection(b,"pickingMemos",id,"items"))).size,3);
  assert.equal((await getDocs(collection(b,"stock"))).size,0);
  assert.equal((await getDocs(collection(b,"movements"))).size,0);
  await assertSucceeds(updateDoc(mr(a),{archived:true,rev:3,updatedAt:serverTimestamp()}));
  await assert.rejects(addPickingItem(a,sdk,id,{pos:"1100000000003",name:"商品"},1));
 });
 it("single product can complete and undo repeatedly using committed revision without another item update",async()=>{
  const a=testEnv.authenticatedContext(SHARED_UID).firestore(),b=testEnv.authenticatedContext(SHARED_UID).firestore();
  let current=(await getDoc(ir(a))).data();
  for(const action of ["done","undo","done","undo"]){
   const next=await changeItem(a,sdk,id,current,action,"A",ownerA);
   assert.equal(next.rev,current.rev+1);
   assert.equal(next.state,action==="done"?"done":"todo");
   assert.equal((await getDoc(ir(b))).data().state,next.state);
   current=next;
  }
  assert.equal((await getDocs(collection(a,"pickingMemos",id,"items"))).size,1);
  assert.equal((await getDocs(collection(a,"stock"))).size,0);
  assert.equal((await getDocs(collection(a,"movements"))).size,0);
 });
 it("independent completion checks can save concurrently and undo remains shared",async()=>{
  const a=testEnv.authenticatedContext(SHARED_UID).firestore(),b=testEnv.authenticatedContext(SHARED_UID).firestore();
  const second={pos:"1100000000002",name:"別商品"};
  await addPickingItem(a,sdk,id,second,2);
  const r2=doc(a,"pickingMemos",id,"items",second.pos);
  const firstItem=(await getDoc(ir(a))).data(),secondItem=(await getDoc(r2)).data();
  await Promise.all([changeItem(a,sdk,id,firstItem,"done","A",ownerA),changeItem(a,sdk,id,secondItem,"done","A",ownerA)]);
  assert.equal((await getDoc(ir(b))).data().state,"done");
  assert.equal((await getDoc(doc(b,"pickingMemos",id,"items",second.pos))).data().state,"done");
  await changeItem(b,sdk,id,(await getDoc(ir(b))).data(),"undo","B",ownerB);
  assert.equal((await getDoc(ir(a))).data().state,"todo");
  assert.equal((await getDoc(r2)).data().state,"done");
  assert.equal((await getDocs(collection(a,"stock"))).size,0);
  assert.equal((await getDocs(collection(a,"movements"))).size,0);
 });
 it("shared edits serialize across devices and cannot alter stock",async()=>{
  const a=testEnv.authenticatedContext(SHARED_UID).firestore(),b=testEnv.authenticatedContext(SHARED_UID).firestore();
  await apply(a,op(1));const before=(await getDoc(stock(a))).data().quantity;
  const initial=(await getDoc(ir(a))).data();
  const attempts=await Promise.allSettled([changeItem(a,sdk,id,initial,"claim","A",ownerA),changeItem(b,sdk,id,initial,"claim","B",ownerB)]);
  assert.equal(attempts.filter(x=>x.status==="fulfilled").length,1);
  const current=(await getDoc(ir(a))).data();assert.equal(current.state,"working");
  await assert.rejects(changeItem(b,sdk,id,initial,"done","B",ownerB));
  await changeItem(a,sdk,id,current,"done",current.worker,current.owner);
  assert.equal((await getDoc(ir(b))).data().state,"done");
  assert.equal((await getDoc(stock(a))).data().quantity,before);
  assert.equal((await getDocs(collection(a,"movements"))).size,1);
 });
 it("removes an unfinished memo from every shared list without changing stock",async()=>{
  const a=testEnv.authenticatedContext(SHARED_UID).firestore(),b=testEnv.authenticatedContext(SHARED_UID).firestore();
  await apply(a,op(1));
  const before=(await getDoc(stock(a))).data().quantity;
  const active=db=>sdk.query(collection(db,"pickingMemos"),sdk.where("archived","==",false));
  assert.equal((await getDocs(active(b))).size,1);
  assert.equal((await getDoc(ir(a))).data().state,"todo");
  await assertSucceeds(updateDoc(mr(a),{archived:true,rev:1,updatedAt:serverTimestamp()}));
  assert.equal((await getDocs(active(b))).size,0);
  await assert.rejects(changeItem(b,sdk,id,(await getDoc(ir(b))).data(),"claim","B",ownerB));
  assert.equal((await getDoc(stock(b))).data().quantity,before);
  assert.equal((await getDocs(collection(b,"movements"))).size,1);
 });
 it("rejects strangers, malformed values, stale revisions and archived item writes",async()=>{
  const a=testEnv.authenticatedContext(SHARED_UID).firestore();
  for(const ctx of [testEnv.unauthenticatedContext(),testEnv.authenticatedContext(OTHER_UID)]){const b=ctx.firestore();await assertFails(getDoc(mr(b)));await assertFails(getDoc(ir(b)));await assertFails(setDoc(mr(b),memo()))}
  await assertFails(updateDoc(ir(a),{needed:0,rev:1,updatedAt:serverTimestamp()}));
  await assertFails(updateDoc(ir(a),{needed:4,rev:0,updatedAt:serverTimestamp()}));
  await assertSucceeds(updateDoc(mr(a),{archived:true,rev:1,updatedAt:serverTimestamp()}));
  await assertFails(updateDoc(ir(a),{needed:4,rev:1,updatedAt:serverTimestamp()}));
  await assertFails(deleteDoc(ir(a)));await assertFails(deleteDoc(mr(a)));
 });
});

describe("Capacity MAP: server-only bounded inventory query",()=>{
 it("returns only positive stock up to the detection limit for staff, never for signed-out or unrelated users",async()=>{
  const queryFor=db=>sdk.query(collection(db,"stock"),sdk.where("quantity",">",0),sdk.limit(201));
  await testEnv.withSecurityRulesDisabled(async ctx=>{
   const db=ctx.firestore(), batch=sdk.writeBatch(db);
   for(let i=0;i<203;i++){
    const pos=String(4901234567000+i);
    const shelfNo=String(i%79+1).padStart(2,"0");
    batch.set(doc(db,"stock",pos+"_"+shelfNo),{pos,shelfNo,name:"模擬商品",quantity:i===0?0:1});
   }
   await batch.commit();
  });
  const allowed=testEnv.authenticatedContext(SHARED_UID).firestore();
  const snap=await assertSucceeds(sdk.getDocsFromServer(queryFor(allowed)));
  assert.equal(snap.size,201);
  assert.equal(snap.metadata.fromCache,false);
  assert.ok(snap.docs.every(d=>d.data().quantity===1));
  for(const c of [testEnv.unauthenticatedContext(),testEnv.authenticatedContext(OTHER_UID)]){
   await assertFails(sdk.getDocsFromServer(queryFor(c.firestore())));
  }
 });
});

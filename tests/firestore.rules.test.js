import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  assertFails,
  initializeTestEnvironment
} from "@firebase/rules-unit-testing";
import {
  deleteDoc,
  doc,
  getDoc,
  setDoc,
  updateDoc
} from "firebase/firestore";

const PROJECT_ID = "demo-tanashita-stock";
const SHARED_UID = "0OMf8hMlmPbhApS0yYvwmkoh6WK2";
const POS = "4901234567890";
let testEnv;

before(async () => {
  const rules = await readFile(new URL("../firestore.rules", import.meta.url), "utf8");
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules }
  });
});

after(async () => {
  await testEnv?.cleanup();
});

describe("Firestore rules: current deny-all safety gate", () => {
  it("denies reads to unauthenticated users", async () => {
    const db = testEnv.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(db, "products", POS)));
  });

  it("denies writes to unauthenticated users", async () => {
    const db = testEnv.unauthenticatedContext().firestore();
    await assertFails(setDoc(doc(db, "products", POS), {
      pos: POS,
      name: "テスト商品"
    }));
  });

  it("keeps the shared account blocked until rule tests are expanded", async () => {
    const db = testEnv.authenticatedContext(SHARED_UID).firestore();
    await assertFails(getDoc(doc(db, "stock", POS + "_03")));
    await assertFails(setDoc(doc(db, "stock", POS + "_03"), {
      pos: POS,
      shelfNo: "03",
      quantity: 4
    }));
  });

  it("denies a different authenticated account", async () => {
    const db = testEnv.authenticatedContext("not-the-shared-account").firestore();
    await assertFails(getDoc(doc(db, "products", POS)));
    await assertFails(setDoc(doc(db, "movements", "test-movement"), {
      type: "IN",
      pos: POS,
      quantity: 1
    }));
  });

  it("denies updates and deletes as well as creates", async () => {
    const db = testEnv.authenticatedContext(SHARED_UID).firestore();
    await assertFails(updateDoc(doc(db, "products", POS), { name: "変更" }));
    await assertFails(deleteDoc(doc(db, "products", POS)));
  });
});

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
  updateDoc
} from "firebase/firestore";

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

describe("Firestore rules: stock and movements remain locked", () => {
  it("denies stock and movement reads and writes even to the shared account", async () => {
    const db = testEnv.authenticatedContext(SHARED_UID).firestore();
    await assertFails(getDoc(doc(db, "stock", POS + "_03")));
    await assertFails(setDoc(doc(db, "stock", POS + "_03"), {
      pos: POS,
      shelfNo: "03",
      quantity: 4
    }));
    await assertFails(setDoc(doc(db, "movements", "test-movement"), {
      type: "IN",
      pos: POS,
      quantity: 1
    }));
  });
});

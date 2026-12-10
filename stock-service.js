// Firestore transaction; SDK injected so the identical code runs in the Emulator.
import {
  calculateStockChange,
  normalizePos,
  normalizeQuantity,
  normalizeShelf
} from "./stock-core.js";

export async function applyStockMovement(db, input, sdk) {
  const {doc, runTransaction, serverTimestamp} = sdk;
  const type = input?.type;
  if (type !== "IN" && type !== "OUT") throw new Error("入庫または出庫を指定してください。");
  const pos = normalizePos(input.pos);
  const shelfNo = normalizeShelf(input.shelfNo);
  const quantity = normalizeQuantity(input.quantity);
  const name = String(input.name ?? "").trim();
  if (!name || name.length > 120) throw new Error("商品名を1〜120文字で入力してください。");
  const staffName = String(input.staffName ?? "").trim();
  if (!staffName || staffName.length > 30) throw new Error("利用者名を1〜30文字で入力してください。");
  const operationId = String(input.operationId ?? "");
  if (!/^[A-Za-z0-9_-]{16,80}$/.test(operationId)) {
    throw new Error("操作IDが不正です。画面を再読み込みしてください。");
  }

  const stockRef = doc(db, "stock", `${pos}_${shelfNo}`);
  const productRef = doc(db, "products", pos);
  const movementRef = doc(db, "movements", operationId);

  const execute = () => runTransaction(db, async (transaction) => {
    // 同じ操作IDの再送は二重計上せず、最初の結果を返す。
    const movementSnap = await transaction.get(movementRef);
    if (movementSnap.exists()) {
      const previous = movementSnap.data();
      if (previous.type !== type || previous.pos !== pos ||
          previous.shelfNo !== shelfNo || previous.quantity !== quantity ||
          previous.name !== name || previous.staffName !== staffName) {
        throw new Error("同じ操作IDで異なる内容が送信されました。処理を中止しました。");
      }
      return { duplicate: true, ...previous };
    }

    const [stockSnap, productSnap] = await Promise.all([
      transaction.get(stockRef),
      transaction.get(productRef)
    ]);
    const currentQuantity = stockSnap.exists() ? stockSnap.data().quantity : 0;
    if (stockSnap.exists() &&
        (stockSnap.data().pos !== pos || stockSnap.data().shelfNo !== shelfNo)) {
      throw new Error("在庫データの棚番号またはPOSが一致しません。");
    }
    let change;
    try { change = calculateStockChange(type, currentQuantity, quantity); } catch (error) { error.code = 'stock/rejected'; throw error; }
    if (change.afterQuantity > 999999999) { const e=new Error('在庫数量の上限を超えています。'); e.code='stock/rejected'; throw e; }
    const productName = productSnap.exists() ? productSnap.data().name : name;

    if (!productSnap.exists()) {
      transaction.set(productRef, {
        pos, name, createdAt: serverTimestamp(), updatedAt: serverTimestamp()
      });
    } else if (productSnap.data().name !== name) {
      // 既存マスタの商品名は入出庫操作で勝手に上書きしない。
      const e = new Error("入力した商品名が商品マスタと異なります。商品名を確認してください。"); e.code="stock/rejected"; throw e;
    }

    transaction.set(stockRef, {
      pos, name: productName, shelfNo,
      quantity: change.afterQuantity,
      lastMovementId: operationId,
      updatedAt: serverTimestamp()
    });
    transaction.set(movementRef, {
      operationId, type, pos, name: productName, shelfNo, quantity,
      beforeQuantity: change.beforeQuantity,
      afterQuantity: change.afterQuantity,
      staffName,
      createdAt: serverTimestamp()
    });
    return { duplicate: false, ...change, pos, shelfNo, name: productName, type };
  });
  // Some concurrent first-time writes are rejected by the rules before the SDK
  // can report a transaction conflict. Start a fresh transaction with the same
  // operation ID; never loosen the rules or reuse a stale balance.
  for (let attempt=0; ; attempt++) {
    try { return await execute(); }
    catch (error) {
      if (!["permission-denied","aborted"].includes(error.code) || attempt>=3) throw error;
      await new Promise(resolve=>setTimeout(resolve, 100*(attempt+1)));
    }
  }
}

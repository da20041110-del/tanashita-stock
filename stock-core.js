// 棚下在庫管理の入力検証・在庫計算。Firebaseへの接続に依存しない純粋関数。
export const SHELF_MIN = 1;
export const SHELF_MAX = 79;

export function normalizePos(value) {
  const pos = String(value ?? "").replace(/\\s/g, "");
  if (!/^[0-9]{13}$/.test(pos)) {
    throw new Error("POSは半角数字13桁で入力してください。");
  }
  return pos;
}

export function normalizeShelf(value) {
  const shelfNo = String(value ?? "").replace(/^No\\.?/i, "").padStart(2, "0");
  const number = Number(shelfNo);
  if (!/^\\d{2}$/.test(shelfNo) || number < SHELF_MIN || number > SHELF_MAX) {
    throw new Error("棚下番号はNo.01〜No.79を指定してください。");
  }
  return shelfNo;
}

export function normalizeQuantity(value) {
  const quantity = Number(value);
  if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 9999) {
    throw new Error("数量は1〜9999の整数で入力してください。");
  }
  return quantity;
}

export function calculateStockChange(type, currentQuantity, quantity) {
  if (!Number.isSafeInteger(currentQuantity) || currentQuantity < 0) {
    throw new Error("現在庫データが不正です。管理者に確認してください。");
  }
  const amount = normalizeQuantity(quantity);
  if (type !== "IN" && type !== "OUT") {
    throw new Error("入庫または出庫を指定してください。");
  }
  if (type === "OUT" && currentQuantity < amount) {
    throw new Error(`在庫が不足しています。現在庫は${currentQuantity}個です。`);
  }
  const after = type === "IN" ? currentQuantity + amount : currentQuantity - amount;
  if (!Number.isSafeInteger(after)) throw new Error("在庫数量の上限を超えています。");
  return { beforeQuantity: currentQuantity, afterQuantity: after, quantity: amount };
}

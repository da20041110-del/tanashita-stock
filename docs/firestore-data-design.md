# Firestoreデータ設計案

棚下在庫管理（伊達店）の初期版向け設計案です。この文書は実装・Rulesテスト前の仕様案であり、Firestore Rulesや在庫処理を有効化するものではありません。

## 設計の前提

- POSは13桁の数字文字列として扱う。数値型にはしない（先頭ゼロや桁落ちを防ぐ）。
- 棚番号は `01`〜`79` の2桁文字列。
- 数量は0以上の整数。入庫・出庫・棚移動・訂正差分は1以上。
- 価格・個人識別情報は保存しない。利用者名は入出庫履歴の `staffName` に限って保存する。
- 履歴は新規作成のみ。後から上書き・削除できない。
- 現在庫の更新と履歴追加は必ず同一Firestoreトランザクションで行う。
- 共有アカウントUIDはアクセス制御の条件として使うが、秘密情報として扱わない。パスワードをソースコードに保存しない。

## コレクション

### `products/{POS}`

商品マスタ。ドキュメントIDと `pos` は同じ13桁文字列。

| フィールド | 型 | 条件 |
|---|---|---|
| pos | string | 13桁数字、ドキュメントIDと一致 |
| name | string | 前後空白を除いて1〜120文字 |
| createdAt | timestamp | 作成時刻。作成後変更不可 |
| updatedAt | timestamp | 作成・更新時にサーバー時刻 |

許可フィールドは上記4つだけ。価格やスタッフ情報は持たせない。POSの変更は禁止し、商品名の更新のみを許可する設計とする。

### `stock/{POS}_{棚番号}`

棚ごとの現在庫。ドキュメントID例: `4901234567890_03`。

| フィールド | 型 | 条件 |
|---|---|---|
| pos | string | 13桁数字 |
| shelfNo | string | 01〜79 |
| quantity | int | 0以上 |
| updatedAt | timestamp | 更新時のサーバー時刻 |
| lastMovementId | string | 最後に反映したmovementsのドキュメントID |

ドキュメントIDは `${pos}_${shelfNo}` と一致させる。数量0のドキュメントは残す。商品マスタが存在するPOSだけを在庫登録可能にする。

### `movements/{movementId}`

操作ごとの一意な履歴。クライアントでIDを一度だけ発行し、通信再送時も同じIDを使う。履歴は作成のみ許可し、更新・削除は禁止。

すべての履歴に共通するフィールド:

| フィールド | 型 | 条件 |
|---|---|---|
| type | string | IN / OUT / ADJUST / MOVE |
| pos | string | 13桁数字 |
| quantity | int | 1以上 |
| staffName | string | 操作したスタッフ名。1〜30文字 |
| createdAt | timestamp | サーバー時刻 |

操作別フィールドは次のとおり。操作に不要なフィールドを混在させず、各typeごとに許可フィールドを厳密に限定する。

**IN（入庫）**
- shelfNo: string（01〜79）
- beforeQty: int（0以上）
- afterQty: int（1以上）
- afterQty = beforeQty + quantity

**OUT（出庫）**
- shelfNo: string（01〜79）
- beforeQty: int（1以上）
- afterQty: int（0以上）
- beforeQty >= quantity
- afterQty = beforeQty - quantity

**ADJUST（棚卸訂正）**
- shelfNo: string（01〜79）
- beforeQty: int（0以上）
- afterQty: int（0以上）
- quantity = 絶対値(afterQty - beforeQty)
- beforeQtyとafterQtyは異なる。訂正は実棚数をafterQtyとして記録する。

**MOVE（棚移動）**
- fromShelf / toShelf: string（それぞれ01〜79、互いに異なる）
- fromBeforeQty / fromAfterQty: int（0以上）
- toBeforeQty / toAfterQty: int（0以上）
- fromBeforeQty >= quantity
- fromAfterQty = fromBeforeQty - quantity
- toAfterQty = toBeforeQty + quantity

MOVEは移動元と移動先の2つのstockドキュメントを同時更新する。履歴には両棚の変更前後数量を記録する。

## トランザクションと二重送信対策

1. 操作開始時にmovementIdを一度だけ生成する。
2. トランザクション内で対象movementと対象stockを読み込む。
3. 同じmovementIdが既に存在する場合は在庫を変更せず、既存操作として終了する。
4. 新規操作の場合、読み込んだ現在庫を基にbeforeQty/afterQtyを計算する。画面側から送られた数量をそのまま信用しない。
5. stockの更新とmovementの新規作成を同一トランザクションで確定する。
6. OUTとMOVEは在庫不足なら中止する。
7. MOVEは移動元・移動先のstock 2件とmovement 1件を同一トランザクションで確定する。
8. トランザクション失敗時は、stockとmovementのどちらも一部だけ反映されないことを確認する。

## Firestore Rulesで検証する項目

- 未ログインと共有アカウントUID以外は読み書き不可。
- 各コレクションで許可フィールドを限定し、型・長さ・POS・棚番号・数量を検証。
- stockの数量は0以上の整数。
- stockの作成・更新は対応するmovementの新規作成と同じトランザクションで行われた場合だけ許可する。
- movement作成時は `get()` と `getAfter()` で変更前後のstockと履歴の値が一致することを検証する。
- MOVEでは移動元・移動先の両stockが同じmovementと整合していることを検証する。
- movementは新規作成のみ許可し、更新・削除は禁止。
- productsの読み書き権限はstockとは分ける。商品マスタの登録・名称変更も許可フィールドと更新条件を限定する。
- createdAt / updatedAtはサーバー時刻と一致することを検証する。

## Rules実装前に確認する制約

Firestore Rulesにはドキュメントアクセス回数の上限があり、トランザクション内の複数ドキュメントを照合するときは、各操作あたりのアクセス数とキャッシュを考慮する必要がある。特にMOVEはstock 2件とmovement 1件を相互に検証するため、Rules Emulatorで正常系・異常系を確認してから公開する。

Rulesだけでクライアントの全ロジックを信頼できるわけではない。クライアントは不正な値を送れる前提で、Rulesが許可する変更の組み合わせを制限する。ADJUSTは在庫を任意の非負数へ訂正できる強い操作なので、実装時には確認画面を設け、履歴に訂正前後の数を残す。


## 初期在庫登録と数量訂正の運用仕様（追加）

### 初期在庫登録

運用開始時点ですでに棚下にある現物数量を、商品・棚ごとに登録できるようにする。これは通常の入庫と区別するため、履歴typeに `INITIAL` を追加する。

INITIALの項目:
- shelfNo: string（01〜79）
- beforeQty: int（0。未登録のstockドキュメントを前提）
- afterQty: int（1以上）
- quantity: int（初期登録する数量。afterQtyと同じ）

初期登録は該当POS・棚のstockドキュメントがまだ存在しない場合のみ許可する。すでにstockが存在する場合はINITIALを拒否し、数量訂正または通常の入庫を使う。現物が0個の棚についてはstockを作成せず、必要になった時点で初期登録または入庫を行う。初期登録履歴も通常の履歴と同様に作成後は変更・削除不可。

### 数量訂正（実棚数への合わせ込み）

出庫登録忘れ・入庫登録忘れ・定期棚卸などに対応するため、現在庫の詳細画面から「数量を訂正」を実行できるようにする。スタッフは差分ではなく、数え直した実際の数量（訂正後数量）を入力する。

ADJUSTの意味を次のように確定する:
- shelfNo: string（01〜79）
- beforeQty: int（現在庫。0以上）
- afterQty: int（実際に数えた数量。0以上）
- quantity: int（絶対値(afterQty - beforeQty)）
- beforeQtyとafterQtyは異なる
- afterQtyは0も許可する
- stock.quantityをafterQtyに更新する
- 履歴に訂正前数量・訂正後数量・差分を残す

訂正はstockドキュメントが存在する棚に対して行う。数量0のstockドキュメントは削除せず保持する。訂正時には確認表示で「訂正前」「訂正後」「差分」を明示し、確定後にstock更新とmovement作成を同じトランザクションで行う。履歴は上書き・削除しない。

### 在庫不足時の出庫制御

出庫画面では入力数量が現在庫を超えた時点で不足警告を表示し、登録ボタンを無効化する。登録処理時にもトランザクション内で最新在庫を再確認し、Firestore Rulesでも負数への変更を拒否する。画面の警告だけに依存しない。

### 履歴type一覧

- INITIAL: 運用開始時の初期在庫登録（未登録棚への一度限り）
- IN: 通常入庫
- OUT: 通常出庫
- ADJUST: 実棚数への数量訂正
- MOVE: 棚移動

INITIALとADJUSTは用途が異なるため履歴上で区別する。通常入庫・出庫の履歴を訂正で消したり書き換えたりしない。

## 現在の安全状態

- 商品マスタ（products）は共有アカウントに限定し、POS・商品名・日時の許可フィールド、POS形式、商品名の長さ、サーバー時刻を検証する段階的なRulesをDraft PRに追加した。Emulatorテストで正常系・異常系を検証する。
- 現在庫（stock）と操作履歴（movements）は引き続き全アクセス拒否。
- 入出庫履歴には操作したスタッフ名（staffName）を保存する設計とし、在庫ドキュメントや商品マスタには保存しない。
- Firestoreへの在庫データ読み書き処理は未接続。
- この設計書のstock/movements仕様は引き続き実装前の設計案。対応するRulesとEmulatorテストが揃うまでアクセス拒否を維持する。
- 本番のmainとFirestore Rulesは変更していない。

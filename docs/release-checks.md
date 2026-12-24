# Release checks
- The existing required GitHub check still runs JavaScript and PWA validation, stock and catalog unit tests, and the Firestore rules emulator on every PR.
- The live catalog freshness and official sitemap check still uses the existing 72-hour guard. It is required if the tested merge candidate changes data, catalog behavior, deployment, or anything not recognized as an isolated camera/UI change or the strictly matched local kana comparison. Missing or ambiguous change scope and non-PR runs require this check.
- The local kana comparison is limited to matching user input against the existing bundled product names. The classifier compares the entire change against this reviewed transformation; any additional changes to the product data, load logic, permissions or deployments require the live-feed check as before.
- Changes isolated to the check policy itself can be reviewed without live catalog data. Do not combine policy changes with feature or data changes.
- The Pages deployment and scheduled catalog refresh still validate the source before generating the feed. This policy does not change data, Firestore rules, deployment configuration, or the freshness limit.
- The exact reviewed picking add feedback patch is an independent UI release: sender-only pending feedback and display confirmation, with unchanged catalog logic, transactions, rules, and stock. Recognition requires the reviewed file hashes, exact cache-key substitutions, and no additional changes. A different picking patch still requires the normal catalog check.


## Shelf capacity independent data validation
The first capacity release is permitted independently of the whole-catalog 72-hour
check only for the exact pinned diff in release-scope.mjs. All other catalog,
stock writes, permissions and deployment changes remain strict. CI still runs
all stock tests and the Firestore Rules emulator, including the bounded read-only
map request. The 2026-12-20 source artifact is verified offline by SHA-256, exact
POS and calculated dimensions. Only its conservative 693-row projection is
distributed. Runtime verifies the pinned projection hash, and separately
validates bounded exact-POS observations from the public incremental size feed.
No inventory data is sent with this public read. An unavailable/untrusted feed
cannot erase the pinned measurements or turn unknown items into empty space.
Overview colors use the already loaded confirmed stock snapshot, with no new
Firestore query. Future changes to the code/base snapshot require a new
review; the feed itself can add independently validated dimensions without
waiting for a new whole-catalog date.


### December 22 eligibility expansion
The user requested less restrictive practical estimates. Accept official three-axis
external dimensions (including the bounding rectangle for round products) for
ordinary items. Keep reported package/folded dimensions ahead of external
dimensions, never use inferred thickness, and leave clearly compressible goods,
multi-item sets with ambiguous dimensions, and oversized assembled furniture/
trees without a package measurement unmeasured. Do not reject otherwise rigid
products because of textile lining or coating. The 2266-entry pinned projection
retains all 693 previously admitted rows unchanged and includes 4 individually
verified, exact-POS official product pages in a source supplement (no store stock
data). New runtime increments use the same criteria and preserve stronger prior
values. This remains a rough estimate: boxes and nesting may alter storage
space. Only the exact reviewed expansion bypasses the unrelated whole-catalog
freshness gate; all existing CI tests still run.

### December 22 size refresh
Recheck the public size observations while a capacity screen is visible, on
resume and on entering or rendering capacity views. Coalesce requests and
keep the verified static baseline for the session. On failure retain the last
validated public observations and display a notice. The map still uses its
explicitly obtained stock snapshot, never polling Firestore; this timer only
reads the small public size feed. The exact reviewed patch is independently
scoped; all stock and permission tests still run.
Only confirmed empty shelves (zero stock) have transparent backgrounds in the list and MAP; partial and unmeasured stock remains dark gray.

### December 23 store-measured storage patterns
Explicit user-supplied folded/storage dimensions in cm (W×H×D): bath towel
22×7×32, face towel 15×7×19, pillowcase 20×20×4 (including Paffle).
These are category estimates distinct from official exact-POS dimensions.
Store these patterns in data/storage-patterns.json, independently of official
size observations. Apply only when an individually verified size is absent,
using a valid POS and the existing canonical product master. Exclude sets,
distinct towel sizes, visibly bulky pillowcases and ambiguous matches.
Refresh this small public table with the existing one-minute visible-screen
refresh, no credentials, stored stock data, or new Firestore query. Validate
the complete data file and keep the last validated data on transient failure.
Future changes to only this file pass the same schema and all stock/rules
tests, independently of whole-catalog freshness. Changes to catalog data,
transactions, permissions or any other app function retain their existing
checks. No new approval or permission exception is created.

### December 24 shared official listing
Restore picking name/POP suggestions by joining the finder's retained verified
POS/name records with its last completed official product URL list. The old
whole-catalog generation time remains explicit historical evidence. Only the
complete list's original check time (at most 72h old) proves listing recency;
partial discovery, delayed refresh and stale snapshots do not renew it.
Reject invalid URLs, conflicting names and unverified product codes. Build
and CI read only the already published shared data, never the official site
directly. Preserve stock-only fallback and exact POS/master search if the
shared feed is missing or stale. No stock or picking writes/rules are changed.

### December 24 flat bag and color variant estimates
For clearly flexible bags, use verified official body width × height × user-approved
30 mm storage thickness, not unverified or inferred dimensions. Reject structured,
padded, multi-item, travel, deep-gusset (>150 mm), ambiguous dimensions or missing
textile evidence. Existing exact official package/folded sizes win. Verified
incremental records are interpreted by the same rule. The independent
data/storage-estimates.json records exact POS and original source POS, URL,
title, time and axes, with explicit estimate labels. Match color-only variants
using the retained official catalog's explicit same-product record/variant and
confirmed reference geometry; never infer from a shared name alone. The offline
generator uses the archived verified measurement and incremental snapshots,
not additional official requests. Real size data overrides estimates; a failed
refresh keeps the last validated table. No real stock, photos, transaction
records or access rules are modified.

### December 24 shape-holding pouches and bags
The flat 30 mm rule intentionally excludes shaped bags, make-up bags and
pouches. For these products use the verified product's full W × D × H
exterior, labelled an estimate, including when the older acquisition pipeline
substituted inferred folded depth. Require a complete explicitly labelled body
dimension matching the original product dimensions; reject ambiguous sets,
folding, flat covers and missing dimensions. Retain approved same-model color
links and every previously validated estimate. Exact package/folded dimensions
take precedence. Both historical estimates and future verified observations
use the same rule, without additional requests to the official site.

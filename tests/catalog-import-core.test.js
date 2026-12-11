import test from "node:test";
import assert from "node:assert/strict";
import {decodeCatalogFile,parseDelimited,previewCatalog} from "../catalog-import-core.js";
test("CSV: BOM, CRLF, commas, escaped quotes, leading zero POS",()=>{
 const rows=parseDelimited('\uFEFFPOS,商品名,価格\r\n0123456789012,"商品, ""A""",999\r\n',",");
 assert.deepEqual(rows,[["POS","商品名","価格"],["0123456789012",'商品, "A"',"999"]]);
 const p=previewCatalog(rows);assert.equal(p.added,1);assert.equal(p.canProceed,true);assert.deepEqual(p.changes,[{pos:"0123456789012",before:null,after:'商品, "A"'}]);
});
test("TSV: explicit column mapping and no header",()=>{const p=previewCatalog(parseDelimited("商品\t999\t0123456789012","\t"),{header:false,posColumn:2,nameColumn:0});assert.equal(p.added,1);assert.equal(p.changes[0].after,"商品")});
test("diff preserves unlisted items, counts duplicates, adds and renames",()=>{
 const existing={"0123456789012":{name:"旧"},"0123456789013":{name:"同じ"},"0123456789014":{name:"維持"}};
 const p=previewCatalog([["POS","name"],["0123456789012","新"],["0123456789012","新"],["0123456789013","同じ"],["0123456789015","追加"]],{existing});
 assert.deepEqual([p.added,p.updated,p.unchanged,p.retained,p.duplicates,p.invalid],[1,1,1,1,1,0]);assert.equal(p.canProceed,true);
});
test("invalid POS, conflicting names, empty names and empty input block proceeding",()=>{
 const p=previewCatalog([["POS","name"],["0123456789012","A"],["0123456789012","B"],["123","X"],["0123456789013",""]]);
 assert.equal(p.invalid,3);assert.equal(p.canProceed,false);assert.equal(previewCatalog([]).canProceed,false);
 assert.throws(()=>parseDelimited('a,"b',","));assert.throws(()=>parseDelimited('a,"b"x',","));assert.throws(()=>previewCatalog([],{posColumn:1,nameColumn:1}));
});
test("UTF8 and Shift_JIS decode",()=>{assert.equal(decodeCatalogFile(new TextEncoder().encode("商品")),"商品");assert.equal(decodeCatalogFile(new Uint8Array([0x82,0xa0])),"あ")});

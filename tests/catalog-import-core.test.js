import test from "node:test";
import assert from "node:assert/strict";
import {decodeCatalogFile,parseDelimited,parseExcelPaste,previewCatalog} from "../catalog-import-core.js";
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

test("Excel paste auto-detects known header, preserves POS and quoted names",()=>{
 const input=parseExcelPaste('POS\t商品名\r\n0123456789012\t"クッション, ""白"""\r\n0123456789013\tハンカチ\r\n');
 assert.equal(input.header,true);const p=previewCatalog(input.rows,{header:input.header});
 assert.equal(p.unique,2);assert.equal(p.invalid,0);assert.equal(p.changes[0].pos,"0123456789012");assert.equal(p.changes[0].after,'クッション, "白"');
});
test("Excel paste without header never discards first POS",()=>{
 const input=parseExcelPaste("0123456789012\tA\n0123456789013\tB");
 assert.equal(input.header,false);assert.equal(previewCatalog(input.rows,{header:input.header}).added,2);
});
test("wrong or partial Excel selection fails instead of skipping data",()=>{
 for(const text of ["","POS","POS\t商品名\t価格\n0123456789012\tA\t100","0123456789012\tA\n0123456789013"])assert.throws(()=>parseExcelPaste(text));
 const input=parseExcelPaste("1.23457E+12\tA\n0123456789013\t");
 const p=previewCatalog(input.rows,{header:input.header});assert.equal(p.invalid,2);assert.equal(p.canProceed,false);
});
test("large pasted master retains all unique rows",()=>{
 const n=16272;const text=Array.from({length:n},(_,i)=>String(1100000000000+i)+"\t商品"+i).join("\n");
 const input=parseExcelPaste(text);const p=previewCatalog(input.rows,{header:input.header});assert.equal(p.unique,n);assert.equal(p.invalid,0);assert.equal(p.added,n);assert.equal(p.canProceed,true);
});

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {measuredPattern,sizeForItem,measure,loadBaseline,parseMeasuredPatterns,createSizeRefresh} from '../capacity-core.js';
import {compactReading,summary} from '../capacity-ui.js';

const bath='1105170080056',face='1105170079869',paffle='1102020067441';
const productMaster=JSON.parse(readFileSync(new URL('../products.json',import.meta.url)));
const lookup=pos=>productMaster[pos]?.name??null;
const patternTable=JSON.parse(readFileSync(new URL('../data/storage-patterns.json',import.meta.url)));
const patterns=parseMeasuredPatterns(patternTable);
const size=(pos,name)=>measuredPattern(pos,name,patterns);
const expected=key=>{
 const d=patternTable.patterns.find(p=>p.key===key).dimensionsCm;
 return d.width*d.height*d.depth/1000;
};

test('the three store-measured patterns are in cm and calculate liters correctly',()=>{
 assert.equal(size(bath,'バスタオル').liters,expected('bath'));
 assert.equal(size(face,'フェイスタオル').liters,expected('face'));
 assert.equal(size(paffle,'パッフル まくらカバー').liters,expected('pillow'));
 assert.match(size(paffle,lookup(paffle)).label,/店頭実測パターン概算/);
});
test('sets, nonstandard sizes, accessories, bulky variants and invalid POS remain unmeasured',()=>{
 for(const name of ['バスタオル 2枚セット','ミニバスタオル','大判バスタオル','バスタオル ハンガー','バスタオル フェイスタオル','バスタオル 2枚入'])
   assert.equal(size(bath,name),null,name);
 for(const name of ['中わた入り まくらカバー','プードル×ボア まくらカバー','枕カバー 2枚組'])
   assert.equal(size(paffle,name),null,name);
 assert.equal(size(paffle,'バスタオル'),null);
 assert.equal(size('1105170080057','バスタオル'),null);
 assert.equal(size('1105170080056',null),null);
});
test('the full product master provides pattern estimates for distinct exact POS',async()=>{
 const pins=await loadBaseline(async()=>new Response(readFileSync(new URL('../map-sizes-20261222.json',import.meta.url))));
 const counts={bath:0,face:0,pillow:0};let added=0;
 for(const [pos,p] of Object.entries(productMaster)){
  const m=size(pos,p.name);
  if(!m)continue;
  counts[m.pattern]=(counts[m.pattern]||0)+1;
  if(!pins.has(pos))added++;
  assert.ok(sizeForItem(pins,pos,patterns,lookup).liters>0);
 }
 assert.ok(Object.values(counts).every(n=>n>0));
 assert.ok(added>0);
 for(const pos of ['1102020003722','1102020003715',paffle])assert.equal(sizeForItem(pins,pos,patterns,lookup).liters,expected('pillow'));
});
test('verified individual size wins and unknown/catalog unavailable never becomes free',()=>{
 const official={liters:2,label:'梱包',method:'official_package_dimensions'};
 assert.equal(sizeForItem(new Map([[paffle,official]]),paffle,patterns,lookup),official);
 assert.equal(sizeForItem(new Map(),paffle,patterns,()=>null),undefined);
 assert.equal(sizeForItem(null,paffle,patterns,lookup),undefined);
});
test('list and map measurement use the same exact-POS pattern, preserving partial unknowns',()=>{
 const original=globalThis.stockCatalogLookup;
 try{
  globalThis.stockCatalogLookup=lookup;
  const index=new Map();
  const items=[{pos:bath,quantity:2},{pos:face,quantity:3},{pos:paffle,quantity:1}];
  const m=measure('27',items,index,patterns);
  assert.equal(m.known,6);
  assert.ok(Math.abs(m.used-(2*expected('bath')+3*expected('face')+expected('pillow')))<1e-10);
  assert.match(summary(m)[1],/店頭実測パターン概算/);
  assert.notEqual(compactReading(m).state,'unknown');
  const partial=measure('27',[...items,{pos:'1105170077711',quantity:1}],index,patterns);
  assert.equal(partial.known,6);
  assert.equal(partial.total,7);
  assert.equal(compactReading(partial).state,'unknown');
  const forged=measure('27',[{pos:'1105170077711',name:'バスタオル',quantity:1}],index,patterns);
  assert.equal(forged.known,0);assert.equal(forged.used,null);
 } finally {
  if(original===undefined)delete globalThis.stockCatalogLookup;
  else globalThis.stockCatalogLookup=original;
 }
});

test('pattern table validates whole replacement, rejects malformed data, and detects ambiguous matches',()=>{
 for(const mutate of [
  x=>x.patterns[0].dimensionsCm.width=-1,
  x=>x.patterns[0].dimensionsCm.depth="32",
  x=>x.patterns[0].posPrefixes=[""],
  x=>x.patterns[0].names=[" "],
  x=>x.patterns[0].source="official",
  x=>x.patterns.push(x.patterns[0]),
  x=>x.patterns=[],
  x=>x.secret="not allowed"
 ]){
  const data=structuredClone(patternTable);mutate(data);
  assert.throws(()=>parseMeasuredPatterns(data));
 }
 const data=structuredClone(patternTable);
 data.patterns.push({...data.patterns[0],key:"ambiguous-test"});
 assert.equal(measuredPattern(bath,lookup(bath),parseMeasuredPatterns(data)),null);
});
test('data-only edits refresh without a code reload and invalid feed retains prior patterns',async()=>{
 const bytes=readFileSync(new URL('../map-sizes-20261222.json',import.meta.url));
 let now=Date.parse('2026-12-23T05:00:00Z'),reads=0,table=structuredClone(patternTable);
 const refresh=createSizeRefresh(async(url,opts)=>{
  assert.equal(opts.credentials,'omit');assert.equal(opts.cache,'no-store');
  if(url==="./map-sizes-20261222.json")return new Response(bytes);
  if(url==="./data/storage-patterns.json"){reads++;return Response.json(table)}
  return new Response("",{status:503});
 },()=>now,45000);
 const first=await refresh();
 assert.equal(first.patternsLatest,true);
 assert.equal(sizeForItem(first.index,bath,first.patterns,lookup).liters,expected('bath'));
 const bathRow=table.patterns.find(p=>p.key==='bath');
 bathRow.dimensionsCm.width*=1.1;
 now+=60000;
 const second=await refresh();
 assert.equal(second.patternsLatest,true);
 assert.ok(sizeForItem(second.index,bath,second.patterns,lookup).liters>expected('bath'));
 bathRow.dimensionsCm.width=-1;
 now+=60000;
 const third=await refresh();
 assert.equal(third.patternsLatest,false);
 assert.equal(sizeForItem(third.index,bath,third.patterns,lookup).liters,sizeForItem(second.index,bath,second.patterns,lookup).liters);
 assert.equal(reads,3);
});

test('approved folded full apron pattern covers the six named models, not bulky or set variants',()=>{
 const approved=['1104080004534','1104080004541','1104080006842','1104080006859','1104080017015','1104080017046','1104080092005','1104080103701'];
 for(const pos of approved){
  const result=size(pos,lookup(pos));
  assert.equal(result?.pattern,'apron_folded',pos);
  assert.equal(result.liters,0.874);
 }
 assert.equal(size('1104080017015','シルエ フルエプロン 2枚セット'),null);
 assert.equal(size('1104080017015','シルエ キルト フルエプロン'),null);
 assert.equal(size('1104080017015','シルエ フルエプロン キッズ'),null);
 assert.equal(size('1104080016995',lookup('1104080016995')),null);
 const official={liters:2,label:'梱包',method:'official_package_dimensions'};
 assert.equal(sizeForItem(new Map([[approved[0],official]]),approved[0],patterns,lookup),official);
});

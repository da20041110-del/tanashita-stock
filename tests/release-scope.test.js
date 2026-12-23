import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {needsCatalogCheck,classify} from '../scripts/release-scope.mjs';
const row=(path,status='M')=>({path,status});
const read=(side,path)=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const changed=(old,newValue)=>(side,path)=>side==='head'?read(side,path).replace(old,newValue):read(side,path);
test('policy-only and isolated styles/camera tests do not depend on live catalog',()=>{
 assert.equal(needsCatalogCheck([row('styles.css'),row('tests/entry-qr-frame.test.js','A')],read),false);
 assert.equal(needsCatalogCheck([row('.github/workflows/validate.yml'),row('scripts/release-scope.mjs','A')],read),false);
});
test('catalog, permissions, deployment and unknown changes default strict',()=>{
 for(const path of ['products.json','picking-current.json','picking-ui.js','scripts/build-picking-catalog.mjs','map-sizes-v2.json','auth.js','firestore.rules','stock-service.js','.github/workflows/deploy.yml','unknown.js'])
  assert.equal(needsCatalogCheck([row('styles.css'),row(path)],read),true,path);
 assert.equal(needsCatalogCheck([row('.github/workflows/validate.yml'),row('styles.css')],read),true);
 assert.equal(needsCatalogCheck([],read),true);
 assert.equal(needsCatalogCheck([row('styles.css','T')],read),true);
 assert.throws(()=>classify('wrong','HEAD'),/commit SHAs/);
});
test('eligible app entry QR code and version bump; catalog behavior changes are strict',()=>{
 assert.equal(needsCatalogCheck([row('app.js')],changed('function captureEntryQr(){','function captureEntryQr(){\n // camera UI only')),false);
 assert.equal(needsCatalogCheck([row('app.js')],changed('async function loadProductCatalog(){','async function loadProductCatalog(){\n // catalog change')),true);
 assert.equal(needsCatalogCheck([row('index.html'),row('sw.js')],changed('./app.js?v=pick14','./app.js?v=entrytest')),false);
 assert.equal(needsCatalogCheck([row('sw.js')],changed('picking-current.json','another-feed.json')),true);
});

test('kana comparison alone is independent; all data, fetch, auth and workflow changes still require freshness',()=>{
 const paths=[row('app.js'),row('index.html'),row('sw.js'),row('tests/product-name-search.test.js','A')];
 const base={
  'app.js':['async function loadProductCatalog(){','fetch("./products.json");','window.showProductStock?.(pos,name);',' const value=normalizeSearch(raw);','pos.includes(value):normalizeSearch(product.name).includes(value)'].join('\n'),
  'index.html':'<input placeholder="商品名の一部を入力"><script src="./app.js?v=entryqrsquare1"></script><script src="./auth.js">',
  'sw.js':'["./app.js?v=entryqrsquare1","./products.json"]'
 };
 const head={
  'app.js':base['app.js'].replace('async function loadProductCatalog(){',"function normalizeProductName(value){\n return normalizeSearch(value).normalize(\"NFD\")\n  .replace(/[\\u30A1-\\u30F6\\u30FD-\\u30FE]/gu,kana=>String.fromCharCode(kana.charCodeAt(0)-0x60))\n  .normalize(\"NFC\");\n}\nasync function loadProductCatalog(){")
   .replace(' const value=normalizeSearch(raw);',' const value=mode==="pos"?normalizeSearch(raw):normalizeProductName(raw);')
   .replace('normalizeSearch(product.name).includes(value)','normalizeProductName(product.name).includes(value)'),
  'index.html':base['index.html'].replace('./app.js?v=entryqrsquare1','./app.js?v=name-kana1').replace('placeholder="商品名の一部を入力"','placeholder="例：ばすたおる"'),
  'sw.js':base['sw.js'].replace('./app.js?v=entryqrsquare1','./app.js?v=name-kana1')
 };
 const readDiff=(side,path)=>(side==='base'?base:head)[path];

 assert.equal(needsCatalogCheck(paths,readDiff),false);
 for(const extra of ['products.json','picking-core.js','firestore.rules','.github/workflows/deploy.yml']){
  assert.equal(needsCatalogCheck([...paths,row(extra)],readDiff),true,extra);
 }
 for(const [path,old,next] of [
  ['app.js','./products.json','./other.json'],
  ['app.js','window.showProductStock?.','window.changeStock?.'],
  ['app.js','kana.charCodeAt(0)-0x60','kana.charCodeAt(0)-0x61'],
  ['app.js','pos.includes(value)','pos.startsWith(value)'],
  ['index.html','./auth.js','./other-auth.js'],
  ['sw.js','./products.json','./other.json']
 ]){
  const mutated=head[path].replace(old,next);
  assert.notEqual(mutated,head[path]);
  assert.equal(needsCatalogCheck(paths,(side,p)=>side==='head'&&p===path?mutated:readDiff(side,p)),true,old);
 }
});

test('picking release is strict if the exact reviewed presentation diff is absent',()=>{
 const paths=[row('auth.js'),row('index.html'),row('picking-ui.js'),row('sw.js'),row('tests/picking-add-latency.py','A')];
 const arbitrary=(side,path)=>path.endsWith('.py')?'# arbitrary':read(side,path);
 assert.equal(needsCatalogCheck(paths,arbitrary),true);
 assert.equal(needsCatalogCheck(paths.map(entry=>entry.path==='picking-ui.js'?row(entry.path,'T'):entry),arbitrary),true);
 for(const changed of ['picking-core.js','products.json','firestore.rules','stock-ui.js','.github/workflows/deploy.yml'])
  assert.equal(needsCatalogCheck([...paths,row(changed)],arbitrary),true,changed);
});


test('only the pinned capacity release can skip catalog freshness, arbitrary capacity changes fail closed',()=>{
 const paths=['app.js','auth.js','capacity-core.js','capacity-ui.js','date-shelves.js','index.html','map-sizes-20261220.json','scripts/prepare-map-sizes.mjs','stock-ui.js','styles.css','sw.js','tests/capacity-overview.test.js','tests/capacity.test.js','tests/firestore.rules.test.js','scripts/release-scope.mjs','tests/release-scope.test.js','docs/release-checks.md'];
 const additions=new Set(['capacity-core.js','capacity-ui.js','date-shelves.js','map-sizes-20261220.json','scripts/prepare-map-sizes.mjs','tests/capacity-overview.test.js','tests/capacity.test.js']);
 const rows=paths.map(p=>row(p,additions.has(p)?'A':'M'));
 const arbitrary=()=>'not the reviewed files';
 assert.equal(needsCatalogCheck(rows,arbitrary),true);
 for(const extra of ['products.json','picking-ui.js','firestore.rules','stock-service.js','.github/workflows/deploy.yml','.github/workflows/validate.yml']){
  assert.equal(needsCatalogCheck([...rows,row(extra)],arbitrary),true);
 }
 assert.equal(needsCatalogCheck([row('map-sizes-20261220.json'),row('capacity-core.js')],read),true);
});


test('arbitrary size expansion or stock/auth edits are not a freshness exception',()=>{
 const added=['map-sizes-20261222.json','data/size-supplement-20261222.json'];
 const edited=['auth.js','capacity-core.js','capacity-ui.js','index.html','scripts/prepare-map-sizes.mjs','stock-ui.js','sw.js','tests/capacity-overview.test.js','tests/capacity.test.js','scripts/release-scope.mjs','tests/release-scope.test.js','docs/release-checks.md'];
 const rows=[...added.map(p=>row(p,'A')),...edited.map(p=>row(p))];
 const arbitrary=()=> 'not the pinned change';
 assert.equal(needsCatalogCheck(rows,arbitrary),true);
 for(const p of ['products.json','firestore.rules','stock-service.js','picking-ui.js','.github/workflows/deploy.yml','.github/workflows/validate.yml']){
  assert.equal(needsCatalogCheck([...rows,row(p)],arbitrary),true);
 }
});

test('capacity recheck does not waive unrelated changes or arbitrary data logic',()=>{
 const paths=['auth.js','capacity-core.js','capacity-ui.js','index.html','stock-ui.js','styles.css','sw.js','tests/capacity-overview.test.js','scripts/release-scope.mjs','tests/release-scope.test.js','docs/release-checks.md'];
 const rows=paths.map(p=>row(p));
 assert.equal(needsCatalogCheck(rows,read),true);
 for(const p of ['products.json','map-sizes-20261222.json','firestore.rules','stock-service.js','.github/workflows/deploy.yml'])assert.equal(needsCatalogCheck([...rows,row(p)],read),true);
});


test('store-measured patterns do not waive freshness for catalog edits, arbitrary logic or permissions',()=>{
 const paths=['auth.js','capacity-core.js','capacity-ui.js','index.html','stock-ui.js','sw.js','tests/capacity-overview.test.js','tests/capacity.test.js','scripts/release-scope.mjs','tests/release-scope.test.js','docs/release-checks.md'];
 const rows=[...paths.map(p=>row(p)),row('tests/measured-patterns.test.js','A'),row('data/storage-patterns.json','A')];
 assert.equal(needsCatalogCheck(rows,read),true);
 for(const p of ['products.json','map-sizes-20261222.json','firestore.rules','stock-service.js','.github/workflows/deploy.yml'])assert.equal(needsCatalogCheck([...rows,row(p)],read),true);
});

test('only validated standalone measured table updates are independent of whole catalog freshness',()=>{
 const path='data/storage-patterns.json';
 const valid=read('base',path);
 const changed=JSON.parse(valid);
 changed.patterns[0].dimensionsCm.width+=1;
 const diff=(side,p)=>side==='head'&&p===path?JSON.stringify(changed):read(side,p);
 const rows=[row(path)];
 assert.equal(needsCatalogCheck(rows,diff),false);
 for(const other of ['products.json','firestore.rules','stock-service.js','capacity-core.js','.github/workflows/deploy.yml'])assert.equal(needsCatalogCheck([...rows,row(other)],diff),true);
 assert.equal(needsCatalogCheck([row(path,'D')],diff),true);
 changed.patterns[0].dimensionsCm.width=-1;
 assert.equal(needsCatalogCheck(rows,diff),true);
});

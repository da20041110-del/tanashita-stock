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

import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {parseMeasuredPatterns} from '../capacity-core.js';

const policy = new Set(['.github/workflows/validate.yml','scripts/release-scope.mjs','tests/release-scope.test.js','docs/release-checks.md']);
const appearance = new Set(['styles.css','print-qr.html','manifest.webmanifest','icon.svg','apple-touch-icon.png','stock-icon-v2.webp']);
const cameraTests = new Set(['tests/entry-flow.test.js','tests/entry-qr-frame.test.js']);
const mixed = new Set(['app.js','index.html','sw.js']);

function between(s,start,end){
 const from=s.indexOf(start),to=s.indexOf(end,from+start.length);
 if(from<0||to<0||s.indexOf(start,from+start.length)!==-1)return null;
 return s.slice(0,from)+'[entry UI]\n'+s.slice(to);
}
function catalogSurface(path,s){
 if(path==='app.js'){
  s=between(s,'function confirmDiscardEntry(){','function openEntryFromUrl(){');
  // hasEntryDraft is a presentation-only helper immediately before confirmDiscardEntry.
  if(s!==null)s=s.replace(/^function hasEntryDraft\(\)\{\n(?:[^\n]*\n){0,6}?\}\n/m,'');
  if(s===null)return null;
  s=between(s,'let qrStream=null','const barcodeScanners={};');
  if(s===null)return null;
  s=between(s,'async function captureBarcodeFor(kind){','function createBarcodeScanner(');
  if(s===null)return null;
  return between(s,'createBarcodeScanner("entry",','createBarcodeScanner("product",');
 }
 if(path==='index.html'){
  return s.replace(/^<section id="(?:scan|entry)" class="screen">.*<\/section>$/gm,'[entry screen]')
    .replace(/\.\/(app\.js|styles\.css)\?v=[A-Za-z0-9._-]+(?=")/g,'./$1?v=entry');
 }
 if(path==='sw.js')return s.replace(/\.\/(app\.js|styles\.css)\?v=[A-Za-z0-9._-]+(?=")/g,'./$1?v=entry');
 return null;
}

// This isolated change folds kana when comparing names already in products.json.
// Compare complete files after reversing only the reviewed pure transform and UI labels.
// Any other code, input, permissions, or release change keeps the live-feed check.
const localNameFiles = ['app.js','index.html','sw.js','tests/product-name-search.test.js'];
const kanaHelper = "function normalizeProductName(value){\n return normalizeSearch(value).normalize(\"NFD\")\n  .replace(/[\\u30A1-\\u30F6\\u30FD-\\u30FE]/gu,kana=>String.fromCharCode(kana.charCodeAt(0)-0x60))\n  .normalize(\"NFC\");\n}\n";
function localNameSearchOnly(rows,read){
 if(rows.length!==localNameFiles.length||!localNameFiles.every(path=>
  rows.some(row=>row.path===path&&row.status===(path.startsWith('tests/')?'A':'M'))))return false;
 const app=read('base','app.js');
 const load='async function loadProductCatalog(){';
 const value=' const value=normalizeSearch(raw);';
 const match='normalizeSearch(product.name).includes(value)';
 // An unexpected starting shape fails closed rather than masking a region of code.
 if(![load,value,match].every(anchor=>app.split(anchor).length===2))return false;
 if(app.replace(load,kanaHelper+load)
   .replace(value,' const value=mode==="pos"?normalizeSearch(raw):normalizeProductName(raw);')
   .replace(match,'normalizeProductName(product.name).includes(value)')!==read('head','app.js'))return false;
 const oldJs='./app.js?v=entryqrsquare1',newJs='./app.js?v=name-kana1';
 const label='placeholder="商品名の一部を入力"';
 const html=read('base','index.html'),sw=read('base','sw.js');
 if(html.split(oldJs).length!==2||html.split(label).length!==2||sw.split(oldJs).length!==2)return false;
 return html.replace(oldJs,newJs).replace(label,'placeholder="例：ばすたおる"')===read('head','index.html')
  &&sw.replace(oldJs,newJs)===read('head','sw.js');
}


// This exact patch changes when a local pending row is rendered, not the
// live catalog code, Firestore transaction, security rules, or stock writes.
// Do not extend the exception to other picking UI changes.
const pickingFeedbackFiles = ['auth.js','index.html','picking-ui.js','sw.js','tests/picking-add-latency.py'];
const pickingUiBefore = 'dea419eb383a63ae727416b71cf9cf2f17d5c28cd6b3c997260717a05c32046c';
const pickingUiAfter = '5f8efe322160f915808282d1f7f29274d2d77dc46c3d3ad63334cc6eef1c697c';
const pickingTestAfter = 'df993ef950793bfc73a463b7c1296ff7e06faf7c47cb0c88d7833067fd9c5bd0';
const digest = text => createHash('sha256').update(text,'utf8').digest('hex');
function localPickingFeedbackOnly(rows,read){
 if(rows.length!==pickingFeedbackFiles.length||!pickingFeedbackFiles.every(path=>
  rows.some(row=>row.path===path&&row.status===(path.startsWith('tests/')?'A':'M'))))return false;
 if(digest(read('base','picking-ui.js'))!==pickingUiBefore||
    digest(read('head','picking-ui.js'))!==pickingUiAfter||
    digest(read('head','tests/picking-add-latency.py'))!==pickingTestAfter)return false;
 const versions={
  'auth.js':['picking-ui.js'],'index.html':['auth.js'],'sw.js':['auth.js','picking-ui.js']
 };
 for(const [path,scripts] of Object.entries(versions)){
  let base=read('base',path);
  for(const script of scripts){
   const old='./'+script+'?v=pick14';
   if(base.split(old).length!==2)return false;
   base=base.replace(old,'./'+script+'?v=pick-pending1');
  }
  if(base!==read('head',path))return false;
 }
 return true;
}

// The first capacity release only accepts the exact reviewed UI, read-only stock
// queries, validated snapshot and tests. Product data, write transactions,
// permissions, shared picking, deploy workflow and any unrelated change stay strict.
const capacityReleaseFiles = {
 "app.js": {
  "status": "M",
  "before": "199059f2321c4d4ba49114152a0ceb94f98eeab23e211c1c1f8582540ee55f0e",
  "after": "d6a6d79f287373775b9cf45d38a8131c3e6a7544eb83445a92892ae2cf56fafd"
 },
 "auth.js": {
  "status": "M",
  "before": "ec8fab089ec0c856a904693529e229b4f3e8b844ecfaa34aee8e0a4fcef7f7c1",
  "after": "cf742baf90aab14c35ae42613293c149abb2d1641a832690674640c3183baf0c"
 },
 "capacity-core.js": {
  "status": "A",
  "before": null,
  "after": "4c787d19d557a29fa2e321add22f94bea8610bdc326a35e53f44a01f7548b045"
 },
 "capacity-ui.js": {
  "status": "A",
  "before": null,
  "after": "1f1dbbce86038940506154e9973e0c2e7788b5d167ed695665b7b299ae9b73a8"
 },
 "date-shelves.js": {
  "status": "A",
  "before": null,
  "after": "f673f083eda616003c91b5aff6a66e60042e860ca16335034e9c7707b7d2139e"
 },
 "index.html": {
  "status": "M",
  "before": "1f09ff3404db2c91d5106acf242ab5eff1b47cbd4d9b271b4cdce563debe7322",
  "after": "bbf2dd94d72a5e03442fd6129022bc6ac9e17ba514bcb812ea97de1dcfc5e855"
 },
 "map-sizes-20261220.json": {
  "status": "A",
  "before": null,
  "after": "cc27c93e1030274ed6cb9e5a49c3366ba18fa1e0b229ee2afac7f9e7a56a7766"
 },
 "scripts/prepare-map-sizes.mjs": {
  "status": "A",
  "before": null,
  "after": "eba64be608e1783fd1af22567e149d52772c4b3bf59a0e4ac3b3b697fd9f641b"
 },
 "stock-ui.js": {
  "status": "M",
  "before": "05891e93c57658297f5784f9e8888bd3f1c17a62b4ce0d403804ce7c60db13dd",
  "after": "65619d2edfe72508d8218348c227d1403987bc863d5fbdeb99e16e6d2c148877"
 },
 "styles.css": {
  "status": "M",
  "before": "585025ab67260a5a09417a4c9f8fb90edada24d17d27453b351e3e00ed20489e",
  "after": "d6746e1972442209043a27fc0d26a788a43067270cd054190ab38530b74be1e5"
 },
 "sw.js": {
  "status": "M",
  "before": "bcdd48234641e975f72d63fe8e213a8ffafc14cffd4be0293a72085dc1fe3cf6",
  "after": "9b67433dd99d23e9da2b71079a6fcbb413fb353c0c645518cfa815dc2b4221b2"
 },
 "tests/capacity-overview.test.js": {
  "status": "A",
  "before": null,
  "after": "14c71d11a193e5fae734a0cf5043e2178c02f81c35eb9f0aa57d48fc1fbd1a98"
 },
 "tests/capacity.test.js": {
  "status": "A",
  "before": null,
  "after": "fd9ba2d84731a1271026ccfd429abb94aacf104cc4f79cde67bb03fc6c1ac51a"
 },
 "tests/firestore.rules.test.js": {
  "status": "M",
  "before": "fcdbb2af2498766f1479a2e43a68e554472d97c47f84549173f56a0d68d8cb8b",
  "after": "96cf07cfb97d4f5a3e4a2bc146c38e4fb81c9beed106b789008660faa31a3908"
 }
};
const capacityPolicyFiles=['scripts/release-scope.mjs','tests/release-scope.test.js','docs/release-checks.md'];
function capacityReleaseOnly(rows,read){
 const paths=Object.keys(capacityReleaseFiles);
 if(rows.length!==paths.length+capacityPolicyFiles.length||!capacityPolicyFiles.every(path=>rows.some(r=>r.path===path&&r.status==='M')))return false;
 for(const [path,pin] of Object.entries(capacityReleaseFiles)){
  if(!rows.some(r=>r.path===path&&r.status===pin.status))return false;
  if(pin.before&&digest(read('base',path))!==pin.before)return false;
  if(digest(read('head',path))!==pin.after)return false;
 }
 return true;
}

// Exact reviewed expansion of official external-dimension eligibility. The
// only stock-ui delta is a cache-busted import path. No Firestore query or
// product catalog behavior is changed; all normal stock/rules tests still run.
const capacityExpansionFiles = {
 "auth.js": {
  "status": "M",
  "before": "cf742baf90aab14c35ae42613293c149abb2d1641a832690674640c3183baf0c",
  "after": "a4aa67dffb2e823cd874b3651b8a5dbd2e594996d62fc879c35b596c3c6be05b"
 },
 "capacity-core.js": {
  "status": "M",
  "before": "4c787d19d557a29fa2e321add22f94bea8610bdc326a35e53f44a01f7548b045",
  "after": "b618e46b457070c48d23c32b7e7f749e87f0cbc2f1d842e92c4c4e44e1e034b7"
 },
 "capacity-ui.js": {
  "status": "M",
  "before": "1f1dbbce86038940506154e9973e0c2e7788b5d167ed695665b7b299ae9b73a8",
  "after": "56a7fad0c5fc8b45b8b591b25a324e763afa84101fc571ac047ea73394a142e9"
 },
 "data/size-supplement-20261222.json": {
  "status": "A",
  "before": null,
  "after": "0a5f7bc7e563c665d94f29298ac204778304f92a3876d41d79ced09e8028e8dc"
 },
 "index.html": {
  "status": "M",
  "before": "bbf2dd94d72a5e03442fd6129022bc6ac9e17ba514bcb812ea97de1dcfc5e855",
  "after": "15af7213fab85c36a2957fcc776a6709057363c9ba3609a04a832e74f7fd03ad"
 },
 "map-sizes-20261222.json": {
  "status": "A",
  "before": null,
  "after": "72c15cf0e8b88397c7d77247f72470b3f46ba56b941b833a265444bf4bb4a831"
 },
 "scripts/prepare-map-sizes.mjs": {
  "status": "M",
  "before": "eba64be608e1783fd1af22567e149d52772c4b3bf59a0e4ac3b3b697fd9f641b",
  "after": "2dfbef50f5b01060163dbdc110203a6727674ce0716685b1885eac3f3c3f2214"
 },
 "stock-ui.js": {
  "status": "M",
  "before": "65619d2edfe72508d8218348c227d1403987bc863d5fbdeb99e16e6d2c148877",
  "after": "1760b59ea69e4d219ecd68bd736a9968fddd5f204f78cf36c888813ab75dab90"
 },
 "sw.js": {
  "status": "M",
  "before": "9b67433dd99d23e9da2b71079a6fcbb413fb353c0c645518cfa815dc2b4221b2",
  "after": "a3ed565d0b2e29fd0410da08e021615f1e3ad3ea02f0583ec3997f8d0ffa21b3"
 },
 "tests/capacity-overview.test.js": {
  "status": "M",
  "before": "14c71d11a193e5fae734a0cf5043e2178c02f81c35eb9f0aa57d48fc1fbd1a98",
  "after": "8d1c65e2e104c12baf06593a501ed600bbf5270e61f99d14ddeba5202ecb2d05"
 },
 "tests/capacity.test.js": {
  "status": "M",
  "before": "fd9ba2d84731a1271026ccfd429abb94aacf104cc4f79cde67bb03fc6c1ac51a",
  "after": "a4fff37f6f47a7e3988cee7d44cf9a287be87b4c290d33179557c9a83ab94334"
 }
};
function capacityExpansionOnly(rows,read){
 const paths=Object.keys(capacityExpansionFiles);
 if(rows.length!==paths.length+capacityPolicyFiles.length||!capacityPolicyFiles.every(path=>rows.some(r=>r.path===path&&r.status==='M')))return false;
 for(const [path,pin] of Object.entries(capacityExpansionFiles)){
  if(!rows.some(r=>r.path===path&&r.status===pin.status))return false;
  if(pin.before&&digest(read('base',path))!==pin.before)return false;
  if(digest(read('head',path))!==pin.after)return false;
 }
 return true;
}

// Exact read-only refresh of the separately validated public size feed.
// The inventory query, write rules, product catalog and deployment remain unchanged.
const capacityRefreshFiles = {
 "auth.js": {
  "status": "M",
  "before": "a4aa67dffb2e823cd874b3651b8a5dbd2e594996d62fc879c35b596c3c6be05b",
  "after": "dcc00d3f0e1b7c72d7f0434e88e37e1aa411894ddf18b2b50767a57d48ce75c5"
 },
 "capacity-core.js": {
  "status": "M",
  "before": "b618e46b457070c48d23c32b7e7f749e87f0cbc2f1d842e92c4c4e44e1e034b7",
  "after": "8e70eb2e64b06e565975df552c010c80eb150ddbf074edfd27ef85f8e6033c98"
 },
 "capacity-ui.js": {
  "status": "M",
  "before": "56a7fad0c5fc8b45b8b591b25a324e763afa84101fc571ac047ea73394a142e9",
  "after": "7a27338e1db94dc8f014111dd660af8ad970b7af1dc4ed0c4045243ca9ab841a"
 },
 "index.html": {
  "status": "M",
  "before": "15af7213fab85c36a2957fcc776a6709057363c9ba3609a04a832e74f7fd03ad",
  "after": "e7f702cf06dccaf136bf86e11609c42250cfc70c717d8f1fb99cafcc869507c4"
 },
 "stock-ui.js": {
  "status": "M",
  "before": "1760b59ea69e4d219ecd68bd736a9968fddd5f204f78cf36c888813ab75dab90",
  "after": "631668052f67ac7448feddee92c40d5fa785fc26b2c5b08a4ee74ea2b8df0a81"
 },
 "styles.css": {
  "status": "M",
  "before": "d6746e1972442209043a27fc0d26a788a43067270cd054190ab38530b74be1e5",
  "after": "8591f64b21fe16b0821bd426ace3a1a7d3faf8961ca0c7aa3efce143967a08c5"
 },
 "sw.js": {
  "status": "M",
  "before": "a3ed565d0b2e29fd0410da08e021615f1e3ad3ea02f0583ec3997f8d0ffa21b3",
  "after": "4c651e61240607c2451efb5343883efcaa6bf0aa2487c507cc8ebca10ebef365"
 },
 "tests/capacity-overview.test.js": {
  "status": "M",
  "before": "8d1c65e2e104c12baf06593a501ed600bbf5270e61f99d14ddeba5202ecb2d05",
  "after": "e45fccfd8cf9873cd02afc5f035afe91b46c28c23bf2b4286ee17f54afc5f5c1"
 }
};
function capacityRefreshOnly(rows,read){
 const paths=Object.keys(capacityRefreshFiles);
 if(rows.length!==paths.length+capacityPolicyFiles.length||!capacityPolicyFiles.every(path=>rows.some(r=>r.path===path&&r.status==='M')))return false;
 for(const [path,pin] of Object.entries(capacityRefreshFiles)){
  if(!rows.some(r=>r.path===path&&r.status===pin.status))return false;
  if(digest(read('base',path))!==pin.before||digest(read('head',path))!==pin.after)return false;
 }
 return true;
}

// Exact reviewed installation of the independent measured pattern reader.
// Product catalog, write transactions and deploy workflow stay unchanged.
const capacityMeasuredFiles = {
 "auth.js": {
  "status": "M",
  "before": "dcc00d3f0e1b7c72d7f0434e88e37e1aa411894ddf18b2b50767a57d48ce75c5",
  "after": "7058a05dbeb2e48c4f900acf639407b32dfb4a4d107a90564be8b49e31cfe18a"
 },
 "capacity-core.js": {
  "status": "M",
  "before": "8e70eb2e64b06e565975df552c010c80eb150ddbf074edfd27ef85f8e6033c98",
  "after": "0eb193ebbcfb9b534a3937e58cf78cc80ee69de7250fab96ecb7e0ca18a307ea"
 },
 "capacity-ui.js": {
  "status": "M",
  "before": "7a27338e1db94dc8f014111dd660af8ad970b7af1dc4ed0c4045243ca9ab841a",
  "after": "6b61bf99ddd032bd405b4a7082f53726e21690f3565ae0a003956460cde77aee"
 },
 "index.html": {
  "status": "M",
  "before": "e7f702cf06dccaf136bf86e11609c42250cfc70c717d8f1fb99cafcc869507c4",
  "after": "bca14fcfd82fa63c653c8a99d1b4b643966654d1bab68b80d60e83e21e866a87"
 },
 "stock-ui.js": {
  "status": "M",
  "before": "631668052f67ac7448feddee92c40d5fa785fc26b2c5b08a4ee74ea2b8df0a81",
  "after": "8b117af253b65815766012e707b84ba142c90fe5cc5adadf129dbe4e1ea2bfa3"
 },
 "sw.js": {
  "status": "M",
  "before": "4c651e61240607c2451efb5343883efcaa6bf0aa2487c507cc8ebca10ebef365",
  "after": "ecdf3992ed352deb1fc975641a8ed7805b27b216cb36c10ee1527ec33eb6cc97"
 },
 "tests/capacity-overview.test.js": {
  "status": "M",
  "before": "e45fccfd8cf9873cd02afc5f035afe91b46c28c23bf2b4286ee17f54afc5f5c1",
  "after": "a213aaf73de9ccfc6ca5069b4bf583182b76f98da092dc4aa59d0e51323f4b8f"
 },
 "tests/capacity.test.js": {
  "status": "M",
  "before": "a4fff37f6f47a7e3988cee7d44cf9a287be87b4c290d33179557c9a83ab94334",
  "after": "7dc277b31870d75d2ef92750ced1c9eaf17775f9997904ad39eb614801fd3caf"
 },
 "data/storage-patterns.json": {
  "status": "A",
  "before": null,
  "after": "214492cf572e65a20dc1156786178374cecc1e4945ab7c0b3e2d26e49cd9707c"
 },
 "tests/measured-patterns.test.js": {
  "status": "A",
  "before": null,
  "after": "ec13738b2efde6cd3b71298b46b009f078d60e4553e2603d40b28396ad1926d8"
 }
};
function capacityMeasuredOnly(rows,read){
 const paths=Object.keys(capacityMeasuredFiles);
 if(rows.length!==paths.length+capacityPolicyFiles.length||!capacityPolicyFiles.every(path=>rows.some(r=>r.path===path&&r.status==='M')))return false;
 for(const [path,pin] of Object.entries(capacityMeasuredFiles)){
  if(!rows.some(r=>r.path===path&&r.status===pin.status))return false;
  if(pin.before&&digest(read('base',path))!==pin.before)return false;
  if(digest(read('head',path))!==pin.after)return false;
 }
 return true;
}

// Future data-only changes still run every stock, schema and rules test. The
// entire before/after table must pass the same parser used in the capacity UI.
// No other file or permission change is covered here.
function measuredTableOnly(rows,read){
 if(rows.length!==1||rows[0].status!=="M"||rows[0].path!=="data/storage-patterns.json")return false;
 try{
  for(const side of ["base","head"]){
   const body=read(side,"data/storage-patterns.json");
   if(body.length>100000)return false;
   parseMeasuredPatterns(JSON.parse(body));
  }
  return true;
 }catch{return false}
}

export function needsCatalogCheck(rows,read){
 if(!rows.length)return true;
 if(localNameSearchOnly(rows,read)||localPickingFeedbackOnly(rows,read)||capacityReleaseOnly(rows,read)||capacityExpansionOnly(rows,read)||capacityRefreshOnly(rows,read)||capacityMeasuredOnly(rows,read)||measuredTableOnly(rows,read))return false;
 const policyOnly=rows.every(({path})=>policy.has(path));
 return rows.some(({status,path})=>{
  if(!['A','M'].includes(status))return true; // deletions, symlinks, renames etc. fail closed
  if(policyOnly)return false;
  if(appearance.has(path)||cameraTests.has(path))return false;
  if(!mixed.has(path)||status!=='M')return true;
  const a=catalogSurface(path,read('base',path)),b=catalogSurface(path,read('head',path));
  return a===null||b===null||a!==b;
 });
}

function git(args){
 return execFileSync('git',args,{encoding:'utf8',maxBuffer:8*1024*1024});
}
export function classify(base,head){
 for(const sha of [base,head])if(!/^[a-f0-9]{40}$/.test(sha||''))throw Error('A trusted pair of commit SHAs is required');
 git(['merge-base','--is-ancestor',base,head]);
 const parts=git(['diff','--name-status','--no-renames','-z',base,head,'--']).split('\0');
 if(parts.pop()!==''||parts.length%2)throw Error('Unexpected diff format');
 const rows=[];for(let i=0;i<parts.length;i+=2)rows.push({status:parts[i],path:parts[i+1]});
 return needsCatalogCheck(rows,(side,path)=>git(['show',(side==='base'?base:head)+':'+path]));
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{console.log(classify(process.argv[2],process.argv[3])?'true':'false')}
 catch(e){console.error('Unable to establish a UI-only diff; catalog guard remains required.');console.log('true')}
}

import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';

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

export function needsCatalogCheck(rows,read){
 if(!rows.length)return true;
 if(localNameSearchOnly(rows,read)||localPickingFeedbackOnly(rows,read))return false;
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

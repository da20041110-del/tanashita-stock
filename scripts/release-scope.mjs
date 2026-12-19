import {execFileSync} from 'node:child_process';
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

export function needsCatalogCheck(rows,read){
 if(!rows.length)return true;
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

"""Offline Chromium regression. Set PICKING_BASE_UI to measure the old UI."""
import os
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
POS = '9000000000001'
NAME = '検証用商品'
SDK = """
export const collection=(_, ...parts)=>parts.join('/'), doc=collection;
export const query=path=>path, where=()=>{}, limit=where, orderBy=where;
export const serverTimestamp=()=>({seconds:1});
const listeners=new Set(), read=()=>JSON.parse(localStorage.fixture);
const snapshot=(path,data)=>({id:path.split('/').pop(),exists:()=>!!data,data:()=>data});
function emit(){for(const fn of listeners)fn()}
addEventListener('storage',emit);
export function onSnapshot(path,options,callback){
 const send=()=>{
  const data=read(), prefix=path+'/';
  const docs=Object.entries(data).filter(([key])=>key.startsWith(prefix)&&!key.slice(prefix.length).includes('/'))
   .map(([key,row])=>snapshot(key,row));
  callback({...snapshot(path,data[path]),metadata:{fromCache:false},docs,size:docs.length});
 };
 listeners.add(send);send();return ()=>listeners.delete(send);
}
export async function runTransaction(db,fn){
 window.attempts++;
 if(window.writeGate)await window.writeGate;
 await new Promise(resolve=>setTimeout(resolve,window.delay));
 if(window.rejectWrite)throw Error('模擬保存失敗');
 const data=read();
 const result=await fn({get:path=>snapshot(path,data[path]),set:(path,row)=>data[path]=row,
  update:(path,patch)=>Object.assign(data[path],patch)});
 localStorage.fixture=JSON.stringify(data);window.ack=performance.now();
 if(window.late)setTimeout(emit,250);else emit();
 return result;
}
"""
BOOT = """
import {installPickingUi} from './picking-ui.js';
import {installStockUi} from './stock-ui.js';
window.attempts=0;window.delay=0;
localStorage.fixture??=JSON.stringify({
 'pickingMemos/old':{title:'既存メモ',createdBy:'担当',archived:false,rev:0},
 'stock/9000000000001_01':{name:'検証用商品',pos:'9000000000001',shelfNo:'01',quantity:10}
});
installPickingUi({}).signIn();installStockUi({}).signIn();
sessionStorage.tanashitaOperator='検証担当';
document.getElementById('loginScreen').hidden=true;
window.stockCatalogLookup=pos=>pos==='9000000000001'?'検証用商品':null;
window.showOperatorGate();
"""

def serve(route):
    url = urlparse(route.request.url)
    name = url.path.lstrip('/') or 'index.html'
    if url.netloc == 'www.gstatic.com' and name.endswith('/firebase-firestore.js'):
        return route.fulfill(body=SDK, content_type='text/javascript',
                             headers={'Access-Control-Allow-Origin': '*'})
    if url.netloc != 'localhost':
        return route.abort()
    if name == 'auth.js':
        return route.fulfill(body=BOOT, content_type='text/javascript')
    if name == 'picking-ui.js' and os.getenv('PICKING_BASE_UI'):
        return route.fulfill(path=os.environ['PICKING_BASE_UI'])
    if name in ('index.html','styles.css','app.js','picking-ui.js','picking-core.js',
                'stock-ui.js','stock-service.js','stock-core.js'):
        return route.fulfill(path=ROOT / name)
    if name.endswith('.json'):
        return route.fulfill(json={})
    return route.fulfill(body='', content_type='text/javascript')

def open_memo(page, new=False):
    page.goto('http://localhost/')
    page.locator('[data-screen="picking"]').click()
    if new:
        page.locator('#pickNewTitle').fill('新メモ')
        page.locator('#pickNew').click()
    else:
        page.locator('#pickSaved button').first.click()
    expect(page.locator('#pickMemoHeading')).to_have_text('新メモ' if new else '既存メモ')

def picking(context, delay, new, failure):
    page=context.new_page()
    open_memo(page,new)
    page.locator('#pickQuery').fill(NAME)
    expect(page.locator('#pickQtyDialog')).to_be_visible()
    page.evaluate("""([delay,fail])=>{
      window.delay=delay;window.rejectWrite=fail;window.late=delay>2000;window.attempts=0;
      const form=document.querySelector('#pickAddForm');
      form.addEventListener('submit',()=>{
       window.started=performance.now();
       queueMicrotask(()=>form.dispatchEvent(new Event("submit",{bubbles:true,cancelable:true})));
       function frame(){
        const row=document.querySelector('#pickItems [data-pos]');
        if(row&&!document.querySelector('#pickQtyDialog').open){window.visibleAt=performance.now();return}
        requestAnimationFrame(frame);
       }
       requestAnimationFrame(frame);
      },{once:true,capture:true});
    }""",[delay,failure])
    page.locator('#pickAddSubmit').click()
    if delay>2000 and not os.getenv('PICKING_BASE_UI'):
        pending=page.locator('#pickItems [data-pos]')
        expect(pending).to_contain_text('保存中')
        expect(pending).to_be_in_viewport()
        assert page.evaluate('window.pickingBusy')
    if failure:
        expect(page.locator('#pickAddMessage')).to_have_text('模擬保存失敗')
        expect(page.locator('#pickItems [data-pos]')).to_have_count(0)
        assert page.evaluate('window.attempts')==1
        page.evaluate('window.rejectWrite=false')
        page.locator('#pickAddSubmit').click()
    page.wait_for_function('window.visibleAt && window.ack >= window.started')
    visible,ack=page.evaluate('[visibleAt-started,ack-started]')
    if not os.getenv('PICKING_BASE_UI') and not failure:
        assert visible<2000
        if delay>2000: assert visible<ack
    expect(page.locator('#pickAddFeedback')).to_contain_text('追加しました')
    assert page.evaluate('window.attempts')==(2 if failure else 1)
    peer=context.new_page()
    peer.goto('http://localhost/')
    peer.locator('[data-screen="picking"]').click()
    peer.locator('#pickSaved button').filter(has_text='新メモ' if new else '既存メモ').click()
    for tab in (page,peer):
        expect(tab.locator('#pickItems [data-pos]')).to_have_count(1)
        expect(tab.locator('#pickItems')).to_contain_text(NAME)
    page.reload()
    page.locator('[data-screen="picking"]').click()
    page.locator('#pickSaved button').filter(has_text='新メモ' if new else '既存メモ').click()
    expect(page.locator('#pickItems [data-pos]')).to_have_count(1)
    print(f'memo new={new} failure={failure} delay={delay} visible={visible:.0f} ack={ack:.0f} ms',flush=True)
    context.close()

def live_shared_memo(context):
    first, peer = context.new_page(), context.new_page()
    for page in (first, peer):
        open_memo(page)
    first.locator('#pickQuery').fill(NAME)
    expect(first.locator('#pickQtyDialog')).to_be_visible()
    first.locator('[data-pick-digit="3"]').click()
    first.evaluate('window.delay=1500;window.rejectWrite=true')
    first.locator('#pickAddSubmit').click()
    expect(first.locator('#pickItems [data-pos]')).to_contain_text('保存中', timeout=1000)
    assert peer.locator('#pickItems [data-pos]').count() == 0
    expect(first.locator('#pickAddMessage')).to_have_text('模擬保存失敗')
    expect(first.locator('#pickAddQty')).to_have_value('3')
    assert first.locator('#pickItems [data-pos]').count() == 0
    assert peer.locator('#pickItems [data-pos]').count() == 0
    first.evaluate('window.delay=1500;window.rejectWrite=false;window.late=true')
    first.locator('#pickAddSubmit').click()
    expect(first.locator('#pickItems [data-pos]')).to_contain_text('保存中', timeout=1000)
    assert peer.locator('#pickItems [data-pos]').count() == 0
    for page in (first, peer):
        expect(page.locator('#pickItems [data-pos]')).to_have_count(1)
        expect(page.locator('#pickItems [data-pos]')).to_contain_text('必要 3個')
        expect(page.locator('#pickItems [data-pos]')).not_to_contain_text('保存中')
    print('live peers: pending only on sender, rejection retained input, one confirmed row each',flush=True)
    context.close()

def competing_add(context):
    first, second=context.new_page(),context.new_page()
    for page in (first,second):
        open_memo(page)
        page.locator('#pickQuery').fill(NAME)
        expect(page.locator('#pickQtyDialog')).to_be_visible()
    first.evaluate('()=>{window.writeGate=new Promise(resolve=>{window.releaseWrite=resolve})}')
    first.locator('#pickAddSubmit').click()
    second.locator('[data-pick-digit="2"]').click()
    second.locator('#pickAddSubmit').click()
    expect(second.locator('#pickAddFeedback')).to_contain_text('追加しました')
    first.evaluate('window.releaseWrite()')
    expect(first.locator('#pickAddMessage')).to_contain_text('登録済み')
    first.locator('#pickAddCancel').click()
    for page in (first,second):
        expect(page.locator('#pickItems [data-pos]')).to_have_count(1)
        expect(page.locator('#pickItems')).to_contain_text('必要 2個')
    context.close()

def movements(context):
    page=context.new_page()
    page.on('dialog',lambda dialog:dialog.accept())
    for mode in ('in','out'):
        page.goto('http://localhost/?mode='+mode+'&shelf=01')
        for delay in (70,3300):
            page.locator('#entryPos').fill(POS)
            page.locator('[name="qty"]').fill('1')
            page.evaluate("""delay=>{
              window.delay=delay;
              document.querySelector('#entryForm').addEventListener('submit',()=>{
                window.started=performance.now();requestAnimationFrame(()=>{
                  if(!document.querySelector('#pendingStockPanel').hidden &&
                    document.querySelector('#pendingStockInfo').textContent.includes('検証用商品'))
                    window.panelAt=performance.now();
                });
              },{once:true,capture:true});
            }""",delay)
            page.evaluate('window.panelAt=0')
            page.locator('#entryForm [type="submit"]').click()
            expect(page.locator('#entryMessage')).to_contain_text('登録しました')
            assert page.evaluate('panelAt>=started && panelAt<ack')
            assert page.locator('#entryShelf').input_value()=='01'
            assert page.locator('#entryForm').get_attribute('data-mode')==mode
            print(mode,delay,page.evaluate('[Math.round(panelAt-started),Math.round(ack-started)]'),flush=True)
    data=page.evaluate('JSON.parse(localStorage.fixture)')
    assert len([k for k in data if k.startswith('movements/')])==4
    assert data['stock/'+POS+'_01']['quantity']==10
    page.evaluate('window.rejectWrite=true;window.delay=20')
    page.locator('#entryPos').fill(POS)
    page.locator('[name="qty"]').fill('1')
    page.locator('#entryForm [type="submit"]').click()
    expect(page.locator('#pendingStockStatus')).to_contain_text('再送信')
    op=page.evaluate("JSON.parse(localStorage.getItem('tanashita-stock-pending-v1')).operationId")
    page.evaluate('window.rejectWrite=false')
    page.locator('#retryStockButton').click()
    expect(page.locator('#pendingStockPanel')).to_be_hidden()
    assert page.evaluate('op=>JSON.parse(localStorage.fixture)["movements/"+op].afterQuantity',op)==9
    page.locator('#entryBackButton').click()
    page.locator('[data-screen="history"]').click()
    expect(page.locator('#movementHistory .stock-row')).to_have_count(5)
    context.close()

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
    def context():
        ctx=browser.new_context(viewport={'width':375,'height':812},service_workers='block')
        ctx.route('**/*',serve)
        return ctx
    if not os.getenv('PICKING_FOCUSED'):
        picking(context(),70,True,False)
        picking(context(),3300,False,False)
    if not os.getenv('PICKING_BASE_UI') and not os.getenv('PICKING_FOCUSED'):
        picking(context(),250,False,True)
        live_shared_memo(context())
        competing_add(context())
        movements(context())
    if os.getenv('PICKING_FOCUSED'):
        competing_add(context())
        movements(context())
    browser.close()

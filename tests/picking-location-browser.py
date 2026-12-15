"""Run with Python Playwright and Chromium. All requests are fulfilled locally."""
from os import environ
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
MOCK = """
const listeners = new Set();
const read = () => JSON.parse(localStorage.memos || '{}');
export const collection = (_, ...parts) => parts.join('/');
export const doc = collection, query = path => path, limit = () => {}, where = limit;
export const serverTimestamp = () => ({seconds: 1});
export function onSnapshot(path, options, callback) {
  const notify = () => {
    const memos = read(), id = path.split('/')[1];
    const docs = path === 'pickingMemos'
      ? Object.entries(memos).map(([id, value]) => ({id, data: () => value})) : [];
    callback({metadata: {fromCache: false}, docs, size: docs.length,
      exists: () => !!memos[id], data: () => memos[id]});
  };
  listeners.add(notify); notify();
  return () => listeners.delete(notify);
}
addEventListener('storage', () => listeners.forEach(fn => fn()));
export async function runTransaction(db, fn) {
  const memos = read();
  await fn({set: (path, value) => memos[path.split('/')[1]] = value});
  localStorage.memos = JSON.stringify(memos);
  listeners.forEach(notify => notify());
}
"""
BOOT = """
import {installPickingUi} from './picking-ui.js';
installPickingUi({}).signIn();
sessionStorage.setItem('tanashitaOperator','テスト');
document.getElementById("loginScreen").hidden = true;
window.showOperatorGate();
"""

def serve(route):
    url = urlparse(route.request.url)
    name = url.path.lstrip('/') or 'index.html'
    if url.netloc == 'www.gstatic.com' and name.endswith('firebase-firestore.js'):
        return route.fulfill(body=MOCK, content_type='text/javascript',
                             headers={'Access-Control-Allow-Origin': '*'})
    if url.netloc != 'localhost':
        return route.abort()
    if name == 'auth.js':
        return route.fulfill(body=BOOT, content_type='text/javascript')
    if name in ('index.html', 'styles.css', 'app.js', 'picking-ui.js', 'picking-core.js'):
        return route.fulfill(path=ROOT / name)
    if name.endswith('.json'):
        return route.fulfill(json=[])
    return route.fulfill(body='', content_type='text/javascript')

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=environ.get("CHROMIUM_PATH"))
    context = browser.new_context(viewport={'width': 375, 'height': 812}, service_workers='block')
    context.route('**/*', serve)
    a, b = context.new_page(), context.new_page()
    for page in (a, b):
        page.goto('http://localhost/')
        page.locator('[data-screen="picking"]').click()
    title, field = a.locator('#pickNewTitle'), a.locator('#pickNewLocation')
    expect(field).to_have_attribute('placeholder', '売場NOor大体の場所を入力')
    value = '売場<札>&「東」 ' * 40
    for label, place in [('場所あり', value.strip()), ('空欄', ''), ('空白のみ', '   ')]:
        title.fill(label)
        title.press('Enter')
        expect(field).to_be_focused()
        expect(field).to_have_value('')
        field.fill(place)
        a.locator('#pickNew').click()
        expect(a.locator('#pickMemoHeading')).to_have_text(label)
        saved = a.evaluate('Object.values(JSON.parse(localStorage.memos))').pop()
        if place.strip():
            assert saved['pickingLocation'] == place
        else:
            assert 'pickingLocation' not in saved
        entry = b.locator('#pickSaved button').filter(has_text=label)
        if place.strip():
            assert place in entry.text_content()
        entry.click()
        for page in (a, b):
            detail = page.locator('#pickMemoLocation')
            if place.strip():
                assert detail.text_content() == '品出し場所：' + place
                assert detail.locator('*').count() == 0
            else:
                expect(detail).to_be_hidden()
            page.locator('#pickBackList').click()
    browser.close()
print('PASS: mobile input order, placeholder, shared list, reopen, text and missing field')

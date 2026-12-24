import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { serveStatic } from './static.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lampa-'));
fs.writeFileSync(path.join(dir, 'index.html'), '<p>lampa');
fs.mkdirSync(path.join(dir, 'css'));
fs.writeFileSync(path.join(os.tmpdir(), 'secret.txt'), 'no');

const res = () => ({ head: null, writeHead(code, h) { this.head = { code, ...h }; }, end() {}, on() { return this; }, once() { return this; }, emit() {}, write() { return true; } });
const ask = (p, method = 'HEAD') => { const r = res(); return serveStatic({ method }, r, p, dir) ? r.head : null; };

assert.equal(ask('/').code, 200);
assert.equal(ask('/index.html')['Content-Type'], 'text/html; charset=utf-8');
assert.equal(ask('/missing.js'), null);
assert.equal(ask('/css'), null);
assert.equal(ask('/../secret.txt'), null);
assert.equal(ask('/%2e%2e/secret.txt'), null);
assert.equal(ask('/%E0%A4%A'), null);
assert.equal(ask('/index.html', 'POST'), null);
assert.equal(serveStatic({ method: 'GET' }, res(), '/', ''), false);
// MSX's start file: the start object and its page in one, Lampa at the address the TV asked by; a host that is not one is refused
fs.mkdirSync(path.join(dir, 'msx'));
fs.writeFileSync(path.join(dir, 'msx', 'start.json'), '{"parameter":"content:{PREFIX}{domain}/msx/start.json","action":"link:{PREFIX}{domain}"}');
{
  let body = '';
  const r = { ...res(), end(b) { body = b || ''; } };
  assert.ok(serveStatic({ method: 'GET', headers: { host: '192.168.1.50:8790' } }, r, '/msx/start.json', dir));
  const j = JSON.parse(body);
  assert.equal(j.parameter, 'content:http://192.168.1.50:8790/msx/start.json');
  assert.equal(j.action, '[settings:validate_links:0|link:http://192.168.1.50:8790/?msx=1]');
  assert.equal(j.items[0].action, 'link:http://192.168.1.50:8790/?msx=1');
  assert.equal(serveStatic({ method: 'GET', headers: { host: 'evil"},"x":"' } }, res(), '/msx/start.json', dir), false);
}
// a client that leaves mid-file closes the file (pipe left the handle open)
{
  const { Writable } = await import('node:stream');
  fs.writeFileSync(path.join(dir, 'big.bin'), Buffer.alloc(8e6));
  const orig = fs.createReadStream; let opened;
  fs.createReadStream = (...a) => (opened = orig(...a));
  const r = new Writable({ highWaterMark: 16384, write() {} }); r.writeHead = () => {}; r.on('error', () => {});
  assert.ok(serveStatic({ method: 'GET', headers: {} }, r, '/big.bin', dir));
  await new Promise((k) => setTimeout(k, 50));
  r.destroy();
  for (let i = 0; i < 600 && !opened.destroyed; i++) await new Promise((k) => setTimeout(k, 50));
  fs.createReadStream = orig;
  assert.equal(opened.destroyed, true);
}
// TORBOX_KEY goes ahead of defaults.js, and defaults.js stores it as the TorBox plugin does, never over a key the user typed
{
  fs.copyFileSync(new URL('./lampa-defaults.js', import.meta.url), path.join(dir, 'defaults.js'));
  // with a key the page is the answer's body; without one the file is streamed as is, so the file is the page
  const get = (headers = {}) => { let body = ''; const r = { ...res(), end(b) { body = b || ''; } }; serveStatic({ method: 'GET', headers }, r, '/defaults.js', dir); return body || fs.readFileSync(path.join(dir, 'defaults.js'), 'utf8'); };
  assert.ok(!get().includes('LX_TORBOX_KEY ='), 'no key, no line');
  process.env.TORBOX_KEY = ' tb-key-1 ';
  assert.ok(get().includes('tb-key-1'), 'the home network gets the key');
  assert.ok(!get({ 'cf-connecting-ip': '203.0.113.7', 'x-forwarded-proto': 'http' }).includes('tb-key-1'), 'the tunnel does not, over http either');
  assert.ok(!get({ 'x-forwarded-proto': 'https' }).includes('tb-key-1'), 'nor any https proxy');
  const page = (store) => {
    const ls = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
    const win = {};
    new Function('window', 'localStorage', 'location', 'navigator', 'sessionStorage', 'history', 'btoa', 'matchMedia', get())(
      win, ls, { origin: 'http://192.168.1.50:8790', search: '', href: '' }, { maxTouchPoints: 0 }, ls, {}, btoa, null);
    return store;
  };
  const b64 = (t) => Buffer.from(t).toString('base64');
  assert.equal(page({}).torbox_api_key_b64, b64('tb-key-1'), 'an empty device gets the server key, trimmed');
  assert.equal(page({ torbox_api_key_b64: b64('mine') }).torbox_api_key_b64, b64('mine'), 'a typed key stays');
  process.env.TORBOX_KEY = 'tb-key-2';
  assert.equal(page({ torbox_api_key_b64: b64('tb-key-1'), lx_torbox_server: b64('tb-key-1') }).torbox_api_key_b64, b64('tb-key-2'), 'a new server key replaces the one it gave');
  process.env.TORBOX_KEY = 'кл\u2028юч';
  const odd = page({});
  assert.equal(odd.torbox_api_key_b64, undefined, 'a key that is not letters, digits and dashes is not served');
  assert.equal(odd.player_hls_method, 'hlsjs', 'and the other defaults still run');
  delete process.env.TORBOX_KEY;
  assert.equal(page({ torbox_api_key_b64: b64('tb-key-2'), lx_torbox_server: b64('tb-key-2') }).torbox_api_key_b64, undefined, 'taken off the server, the key it gave goes');
  assert.equal(page({ torbox_api_key_b64: b64('mine'), lx_torbox_server: b64('tb-key-2') }).torbox_api_key_b64, b64('mine'), 'a typed key stays then too');
}
console.log('static OK');

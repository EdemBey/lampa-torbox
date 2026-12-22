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
console.log('static OK');

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { handlePlugins } from './plugins.mjs';

const END = 'window.lx_ultra_done = true;\n}\n';

test('the site\'s plugins are served, the own copy when there are none, the last good ones when it fails', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 1e12 });
  process.env.LAMPA_DIR = '/lampa';
  let asks = 0, sent, answer = async () => { throw new Error('blocked'); };
  const get = (u, o) => { asks++; sent = o.headers; return answer(); };
  const site = (text, status = 200) => async () => ({ status, text: async () => text, headers: new Headers({ etag: '"1"' }) });
  const ask = async (path = '/ultra.js', method = 'GET') => {
    let got;
    const took = await handlePlugins({ method }, { writeHead() {}, end(b) { got = String(b); } }, new URL('http://x' + path), get, 50);
    return took && got;
  };
  const later = () => t.mock.timers.tick(11 * 60 * 1000);

  assert.equal(await ask(), false, 'blocked: the own copy');
  assert.equal(await ask(), false);
  assert.equal(asks, 1, 'not asked again at once');
  later(); answer = site('<html>a provider\'s page</html>');
  assert.equal(await ask(), false, 'not our file');
  let come;
  later(); answer = () => new Promise((ok) => { come = ok; });
  assert.equal(await ask(), false, 'slow: the page is not kept waiting');
  come(await site('A;' + END)());
  await new Promise(setImmediate);
  assert.equal(await ask(), 'A;' + END, 'and it is there for the next one');
  later(); answer = site('', 304);
  assert.equal(await ask(), 'A;' + END);
  assert.equal(sent['If-None-Match'], '"1"');
  later(); answer = site('B;' + END);
  assert.equal(await ask(), 'B;' + END);
  later(); answer = site('B;', 200);
  assert.equal(await ask(), 'B;' + END, 'cut short: the last whole one');
  assert.equal(await ask('/app.min.js'), false);
  process.env.LAMPA_PLUGINS = 'own';
  assert.equal(await ask(), false);
  delete process.env.LAMPA_PLUGINS;
  delete process.env.LAMPA_DIR;
  assert.equal(await ask(), false, 'no Lampa here');
});

test('the bundle ends as the server expects', () => {
  assert.ok(fs.readFileSync(new URL('../tools/build-ultra.mjs', import.meta.url), 'utf8').includes("'\\nwindow.lx_ultra_done = true;\\n}\\n')"));
});

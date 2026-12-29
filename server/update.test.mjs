import test from 'node:test';
import assert from 'node:assert/strict';
import { handleUpdate, newer, versionOf, VERSION } from './update.mjs';

test('the version is read from where the page leads', () => {
  assert.equal(versionOf('https://github.com/EdemBey/lampa-torbox/releases/tag/v1.10.2'), '1.10.2');
  for (const x of ['https://github.com/EdemBey/lampa-torbox/releases', 'https://github.com/x/y/releases/tag/windows', null]) assert.equal(versionOf(x), '');
  assert.match(VERSION, /^\d+\.\d+\.\d+$/);
});

test('versions are compared as numbers', () => {
  assert.ok(newer('1.10.0', '1.9.9') && newer('2.0.0', '1.9.9') && newer('1.3.1', '1.3.0'));
  assert.ok(!newer('1.3.0', '1.3.0') && !newer('1.2.9', '1.3.0'));
});

test('/update names a newer version, asks GitHub once an hour, and tells a guest nothing', async () => {
  let asks = 0;
  const get = async () => { asks++; return { headers: new Headers({ location: 'https://github.com/EdemBey/lampa-torbox/releases/tag/v99.0.0' }) }; };
  const ask = async (headers = {}, path = '/update') => {
    let body;
    const took = await handleUpdate({ headers }, { writeHead() {}, end(b) { body = JSON.parse(b); } }, new URL('http://x' + path), get);
    return took && body;
  };
  assert.deepEqual(await ask(), { version: VERSION, latest: '99.0.0', url: 'https://github.com/EdemBey/lampa-torbox/releases/latest' });
  assert.equal((await ask({ 'cf-connecting-ip': '1.2.3.4' })).latest, '');
  assert.equal(await ask({}, '/updates'), false);
  assert.equal(asks, 1);
});

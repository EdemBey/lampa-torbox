// kinoboxKeys: what kinobox's players answer leaves in the empty Alloha token and Turbo domain/id fields.
import assert from 'node:assert/strict';
import fs from 'node:fs';
const src = fs.readFileSync(new URL('../plugin/online_mod.js', import.meta.url), 'utf8');
const body = src.slice(src.indexOf('// @module kinobox-keys'), src.indexOf('// @end kinobox-keys'));
const { kinoboxKeys } = new Function(body + '\nreturn { kinoboxKeys };')();
const json = { data: [
  { type: 'Alloha', iframeUrl: 'https://alloha.example/?kp=1&token=0a1b2c' },
  { type: 'Turbo', iframeUrl: 'https://abc.obrut.show/embed/XyZ1/content/1gDO' }
] };
assert.deepEqual(kinoboxKeys(json, {}), { token: '0a1b2c', domain: 'abc.obrut.show', id: 'XyZ1' });
assert.deepEqual(kinoboxKeys(json, { token: 'mine', domain: 'd', id: 'i' }), {}); // the user's own fields stay
assert.deepEqual(kinoboxKeys({ data: [{ type: 'Collaps', iframeUrl: 'https://x/?token=ff' }] }, {}), {}); // only Alloha's token
assert.deepEqual(kinoboxKeys(null, {}), {});
console.log('kinobox-keys OK');

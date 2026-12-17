// yummyani.js wrapFull: a yani answer that comes after the 3 s timer builds the page again with it.
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const src = readFileSync(fileURLToPath(new URL('../plugin/yummyani.js', import.meta.url)), 'utf8');
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); assert(i !== -1 && j > i, a); return src.slice(i, j); };
const code = cut('  var ready = {};', '  function tr(') + cut('  function row(', '  function addOrderButton');

const timers = [];
let replaced = 0;
let answer;
const params = { component: 'full', method: 'tv' };
const Lampa = {
  Api: { sources: { tmdb: { full: (p, ok) => ok({ movie: { id: 5, name: 'x' } }) } } },
  Activity: { active: () => params, replace: () => replaced++ },
  Player: { opened: () => false }
};
const res = { order: [{}], ai: [{}], users: [], urls: ['u'], show: [], shikimori: [] };
const yaniData = (m, key, url, done) => { answer = done; };
const tr = (k) => k;
new Function('Lampa', 'yaniData', 'tr', 'setTimeout', code + 'wrapFull("tmdb");')(Lampa, yaniData, tr, (f) => timers.push(f));

let built;
Lampa.Api.sources.tmdb.full(params, (d) => { built = d; });
timers[0](); // the 3 s timer
assert.ok(!built.yani_order && !built.recomend);
answer(res); // yani answers late
assert.strictEqual(replaced, 1);
Lampa.Api.sources.tmdb.full(params, (d) => { built = d; }); // the rebuilt page
assert.deepStrictEqual(built.yani_order, res.order);
assert.strictEqual(built.recomend.title, 'yani_recs_ai');
assert.strictEqual(replaced, 1);
console.log('ok');

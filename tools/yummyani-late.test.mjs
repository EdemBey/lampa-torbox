// yummyani.js wrapFull / addLate: a yani answer that comes after the 3 s timer goes into the live page.
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const src = readFileSync(fileURLToPath(new URL('../plugin/yummyani.js', import.meta.url)), 'utf8');
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); assert(i !== -1 && j > i, a); return src.slice(i, j); };
const code = cut('  var lastFull', '  function tr(') + cut('  function row(', '  // A yani answer after the page');

const timers = [];
let answer;
const params = { component: 'full', method: 'tv' };
const Lampa = {
  Api: { sources: { tmdb: { full: (p, ok) => ok({ movie: { id: 5, name: 'x' } }) } } },
  Activity: { active: () => params }
};
const res = { order: [{}], ai: [{}], users: [], urls: ['u'], show: [], shikimori: [] };
const yaniData = (m, key, url, done) => { answer = done; };
const tr = (k) => k;
const lates = [];
const run = new Function('Lampa', 'yaniData', 'tr', 'setTimeout', 'addLate', code + 'wrapFull("tmdb"); return { page: (e) => { lastFull = e; } };');
const { page } = run(Lampa, yaniData, tr, (f) => timers.push(f), (...a) => lates.push(a));

let built;
Lampa.Api.sources.tmdb.full(params, (d) => { built = d; });
timers[0](); // the 3 s timer
assert.ok(!built.yani_order && !built.recomend);
page({ data: built });
answer(res); // yani answers late
assert.strictEqual(lates.length, 1);
assert.strictEqual(lates[0][0].data, built);
assert.strictEqual(lates[0][2], res);
assert.strictEqual(lates[0][3], 'tv5');

// Another page opened meanwhile: nothing is put into it.
page({ data: {} });
answer(res);
assert.strictEqual(lates.length, 1);

// In time: the old path, no late call.
Lampa.Api.sources.tmdb.full(params, (d) => { built = d; });
answer(res);
assert.deepStrictEqual(built.yani_order, res.order);
assert.strictEqual(built.recomend.title, 'yani_recs_ai');
assert.strictEqual(lates.length, 1);
console.log('ok');

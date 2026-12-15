// yummyani.js sameShow/around against LampaX YaniOrderTest.testSameShow (b73c3ce).
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const src = readFileSync(fileURLToPath(new URL('../plugin/yummyani.js', import.meta.url)), 'utf8');
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); assert(i !== -1 && j > i, a); return src.slice(i, j); };
const code = cut('  function keyOf(card) {', '  // Drops a card when');
const { sameShow, around } = new Function(code + 'return { sameShow, around };')();

const s1 = { id: 10, yani_url: 's1', tmdb: { method: 'tv', id: 46260 } };
const s2 = { id: 16, yani_url: 's2', tmdb: { method: 'tv', id: 46260 } }; // a season YummyAnime names apart
const film = { id: 15, yani_url: 'f', tmdb: { method: 'movie', id: 9 } }; // a film of its own on TMDB
const order = [s1, film, s2];
assert.deepStrictEqual(sameShow(order, 'tv46260'), ['s1', 's2']);
assert.deepStrictEqual(around(sameShow(order, 'tv46260'), 's2'), ['s1', 's2']);
assert.deepStrictEqual(around(sameShow(order, 'tv46260'), 'f'), ['f']); // a film stands alone
assert.deepStrictEqual(sameShow(order, 'movie9'), ['f']); // on the film's page only the film itself

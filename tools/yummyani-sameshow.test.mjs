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

// ovaList / shortTitle against LampaX YaniOrderTest (ovas, shortTitle): the OVA entry of the season list
const ovaCode = cut('  // LampaX YaniOrder.ovas', '  // Tells where such an entry');
const { ovaList, shortTitle } = new Function(code + ovaCode + 'return { ovaList, shortTitle };')();
const mk = (url, type, tmdb, title) => ({ yani_url: url, yani_type: type, yani_kind: type.toUpperCase(), yani_year: 2012, tmdb, title: title || url });
const ovaOrder = [
  mk('s1', 'tv', { method: 'tv', id: 46260 }),
  mk('ova', 'ova', 0, 'Mushoku Tensei: Eris'),          // no TMDB card: inside the show
  mk('special', 'special', { method: 'tv', id: 46260 }), // TMDB keeps it in the show
  mk('movie', 'movie', 0),                                // a film is left out
  mk('other-ova', 'ova', { method: 'tv', id: 1 }),         // another show's OVA is left out
  mk('s2', 'tv', { method: 'tv', id: 46260 })             // a season is left out
];
assert.deepStrictEqual(ovaList(ovaOrder, 'tv46260', 'Mushoku Tensei').map((o) => o.url + ':' + o.title), ['ova:Eris', 'special:special']);
assert.strictEqual(shortTitle('Mushoku Tensei', 'Mushoku Tensei'), 'Mushoku Tensei'); // nothing remains: kept
assert.strictEqual(shortTitle('Mushoku Tenseix', 'Mushoku Tensei'), 'Mushoku Tenseix'); // not a word boundary

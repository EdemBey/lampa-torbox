// yummyani.js «Порядок просмотра»: consecutive TV seasons merge into «Сезон N» / «Сезоны A–B» (LampaX YaniOrder.viewOrder, seasonOf)
import assert from 'node:assert';
import { read, slice } from './_slice.mjs';

const src = read('yummyani.js');
const keyOf = 'function keyOf(card) { return card.tmdb ? card.tmdb.method + card.tmdb.id : card.kp ? "kp" + card.kp : "y" + card.id; }';
const insideShow = 'function insideShow(card, pageKey) { return !!(card.tmdb && card.tmdb.method === "tv" && card.yani_type !== "tv" && card.yani_type !== "movie" && (card.tmdb.loose || pageKey === undefined || keyOf(card) === pageKey)); }';
const shortTitle = 'function shortTitle(t) { return t; }';
const { orderItems } = new Function('T', keyOf + insideShow + shortTitle + slice(src, 'order-merge') + 'return { orderItems };')((s) => s);

const tmdb = { method: 'tv', id: 1 };
let n = 0;
const mk = (title, type, year, extra) => Object.assign({ id: ++n, title, yani_type: type, yani_kind: type === 'tv' ? 'Сериал' : 'Спешл', yani_year: year, vote_average: 0, tmdb }, extra);
// Mushoku Tensei: two cours of season 1, specials, then 2 + 2 part 2 + 3 (the owner's show)
const order = [
  mk('Реинкарнация', 'tv', 2021, { vote_average: 8.6 }),
  mk('Реинкарнация | Часть 2', 'tv', 2021),
  mk('Эрис', 'special', 2022, { tmdb: 0, yani_rel: 'дополнение' }),
  mk('Реинкарнация 2', 'tv', 2023),
  mk('Реинкарнация 2 | Часть 2', 'tv', 2024),
  mk('Реинкарнация 3', 'tv', 2026, { vote_average: 8.4 })
];
const rows = orderItems(order, order[3].id, 'tv1', 'Реинкарнация', [1, 2, 3]);
assert.deepStrictEqual(rows.map((r) => r.title), ['1. Сезон 1', '2. Эрис', '3. Сезоны 2–3']);
assert.deepStrictEqual(rows.map((r) => r.season), [1, 0, 2]);
assert.deepStrictEqual(rows.map((r) => r.selected), [false, false, true]); // the page's own part lights its block
assert.strictEqual(rows[0].subtitle, 'Сериал, 2021 · ★ 8.6');
assert.strictEqual(rows[2].subtitle, 'Сериал, 2023–2026 · ★ 8.4'); // years as a range, the first score found
assert(rows[1].subtitle.includes('дополнение'));

// no seasons known: one row per entry, as before
assert.strictEqual(orderItems(order, 0, 'tv1', 'X', []).length, 6);
// an explicit «Season N» wins; a season TMDB lacks goes to the last one it has
const ex = [mk('Show Season 5', 'tv', 2020)];
assert.strictEqual(orderItems(ex, 0, 'tv1', 'Show', [1, 2])[0].season, 2);
// a TV part of another show is not merged in
const other = [mk('A', 'tv', 2020), mk('B', 'tv', 2021, { tmdb: { method: 'tv', id: 9 } })];
assert.deepStrictEqual(orderItems(other, 0, 'tv1', 'A', [1]).map((r) => r.season), [1, 0]);
console.log('yummyani-order ok');

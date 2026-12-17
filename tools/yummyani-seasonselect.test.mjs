// yummyani.js, the episodes screen as LampaX Episodes.java: season select (seasons then «OVA»), the OVA season, Left/Right, the «00» row.
import assert from 'node:assert';
import { read, slice } from './_slice.mjs';

const { seasonSelectItems, ovaSeason, seasonNeighbour, zeroEpisode } = new Function(
  slice(read('yummyani.js'), 'ova-select') + 'return { seasonSelectItems, ovaSeason, seasonNeighbour, zeroEpisode };')();

const lampa = [3, 2, 1].map((n) => ({ title: 'Сезон ' + n, season: n, selected: n === 3 }));
const out = seasonSelectItems(lampa, [{}, {}], 3);
assert.deepStrictEqual(out.map((i) => i.title), ['Сезон 1', 'Сезон 2', 'Сезон 3', 'OVA']);
assert.strictEqual(out[3].subtitle, '2');
assert(out[3].ova && out[2].selected && !out[3].selected);
assert(seasonSelectItems(lampa, [{}], 'ova')[3].selected);
assert.strictEqual(seasonSelectItems(lampa, [], 3), null); // no OVA: Lampa's own list
assert.strictEqual(seasonSelectItems([{ title: 'x' }], [{}], 3), null); // not a season select

// the OVA season: header name, a numbered row each, Enter opens the OVA even after Lampa writes its own params
const opened = [];
const s = ovaSeason([{ title: 'Eris', kind: 'Спешл', year: 2022, url: 'a', img: 'i' }, { title: 'Fitz', url: 'b' }], (o) => opened.push(o.url));
assert.strictEqual(s.name, 'OVA');
assert.deepStrictEqual(s.episodes.map((e) => e.episode_number), [1, 2]);
assert.strictEqual(s.episodes[0].name, 'Eris · Спешл 2022');
assert.strictEqual(s.episodes[1].name, 'Fitz');
assert.strictEqual(s.episodes[0].img, 'i');
s.episodes[1].params = { createInstance: 1, module: 2, onEnter: () => opened.push('lampa') };
assert.strictEqual(s.episodes[1].params.createInstance, 1);
s.episodes[1].params.onEnter();
assert.deepStrictEqual(opened, ['b']);

// Left/Right: seasons from the first, OVA after the last, nothing past either end
assert.strictEqual(seasonNeighbour(3, 1, 3, true), 'ova');
assert.strictEqual(seasonNeighbour('ova', -1, 3, true), 3);
assert.strictEqual(seasonNeighbour(3, 1, 3, false), null);
assert.strictEqual(seasonNeighbour(1, -1, 3, true), null);
assert.strictEqual(seasonNeighbour('ova', 1, 3, true), null);
assert.strictEqual(seasonNeighbour(2, 1, 3, true), 3);

assert.strictEqual(zeroEpisode(2, { original_name: 'X' }).episode_number, 0);
console.log('ok');

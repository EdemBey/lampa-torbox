// yummyani.js seasonSelectItems: the episodes screen's season select, seasons from the first then «OVA» (LampaX Episodes.seasonsSheet).
import assert from 'node:assert';
import { read, slice } from './_slice.mjs';

const { seasonSelectItems } = new Function(slice(read('yummyani.js'), 'ova-select') + 'return { seasonSelectItems };')();
const lampa = [3, 2, 1].map((n) => ({ title: 'Сезон ' + n, season: n, selected: n === 3 }));
const out = seasonSelectItems(lampa, [{}, {}]);
assert.deepStrictEqual(out.map((i) => i.title), ['Сезон 1', 'Сезон 2', 'Сезон 3', 'OVA']);
assert.strictEqual(out[3].subtitle, '2');
assert(out[3].ova && out[2].selected);
assert.strictEqual(seasonSelectItems(lampa, []), null); // no OVA: Lampa's own list
assert.strictEqual(seasonSelectItems([{ title: 'x' }], [{}]), null); // not a season select
console.log('ok');

// buttons_fix.js card rows (FilmPage.java:536-552, 283): Recommendations drop seen titles; Similar drops the card and Recommendations' titles
import assert from 'node:assert';
import { read, slice } from './_slice.mjs';

const { filterRows, noEpisodes } = new Function(slice(read('buttons_fix.js'), 'card-rows') + 'return { filterRows, noEpisodes };')();
const res = (...ids) => ({ results: ids.map((id) => ({ id })) });
const data = { movie: { id: 1 }, recomend: res(2, 3, 4), simular: res(1, 3, 5, 6) };
filterRows(data, (c) => c.id === 3);
assert.deepStrictEqual(data.recomend.results.map((c) => c.id), [2, 4]); // 3 was seen
// Similar is checked against what Recommendations showed before the seen ones went (native: f.similar()), and drops the card itself
assert.deepStrictEqual(data.simular.results.map((c) => c.id), [5, 6]);
filterRows({ movie: { id: 1 } }, () => false); // no rows: nothing happens
filterRows(null, () => false);

assert.strictEqual(noEpisodes({ name: 'X', seasons: [] }, () => 0), true);
assert.strictEqual(noEpisodes({ name: 'X' }, () => 2), false);
assert.strictEqual(noEpisodes({ title: 'Film' }, () => 0), false); // a film is not a series
console.log('card-rows ok');

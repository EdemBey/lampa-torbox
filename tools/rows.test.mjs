import assert from 'node:assert';
import { read, slice } from './_slice.mjs';

const m = new Function(slice(read('rows.js'), 'rows-core') + '; return { screenOf, named, ordered, arrange, groupOf, edited, settled };')();
const line = (row_name) => Object.assign(() => {}, { row_name });
const names = (calls) => calls.map((c) => c.row_name || '-');

assert.deepStrictEqual([m.screenOf('main', {}), m.screenOf('category', { url: 'tv' }), m.screenOf('category', { url: 'tv', genres: 'x', lx_shows: true }),
  m.screenOf('category', { url: 'movie', genres: 16, lx_cartoons: true }), m.screenOf('category', { url: 'movie', genres: 28 }), m.screenOf('bookmarks', {})], ['main', 'tv', 'shows', 'cartoons', '', '']);

// Lampa puts «Christmas» second: the country's popular titles must not stand under it
const at = (p, n) => m.named(p, n).map((x) => x && x[0]);
assert.deepStrictEqual(at({ url: 'tv', source: 'tmdb' }, 7), [null, 'christmas', 'popular', 'last_year', 'rewatch', 'rated', 'this_week']);
assert.deepStrictEqual(at({ url: 'movie', source: 'tmdb', genres: 16 }, 7).pop(), null);
assert.deepStrictEqual(at({ url: 'anime', source: 'cub' }, 11), ['now', 'top', 'ongoing', 'popular', 'new', null, null, null, 'last_year', 'rewatch', 'rated']);
assert.strictEqual(at({ url: 'movie', source: 'cub' }, 12)[1], 'christmas');
assert.deepStrictEqual(at({ url: 'tv', source: 'tmdb' }, 9), [], 'another Lampa: nothing is named by guess');

// «Продолжить просмотр» first until the user moves it; unnamed rows stay where they are
let calls = [line(), line('recent'), line('continue_watch'), line('christmas'), line('popular')];
m.arrange(calls, {});
assert.deepStrictEqual(names(calls), ['-', 'continue_watch', 'recent', 'christmas', 'popular']);
m.arrange(calls, { order: ['popular', 'christmas', 'recent', 'continue_watch'], hidden: ['christmas'] });
assert.deepStrictEqual(names(calls), ['-', 'popular', 'recent', 'continue_watch']);
// a row that came later stands after its neighbour; one that is not there now keeps its place for the next time
assert.deepStrictEqual(m.ordered(['a', 'new', 'b'], ['b', 'a', 'gone']), ['b', 'a', 'new']);
assert.deepStrictEqual(m.edited({ order: ['b', 'gone', 'a'], hidden: ['gone', 'a'] }, ['a', 'b'], ['b']), { order: ['a', 'b', 'gone'], hidden: ['b', 'gone'] });

// Home's Russian rows: new ones are hidden, or on for those who had them; what the user decided stays
const lampa = ['now', 'tmdb_trend_week', 'top'];
let set = m.settled(undefined, [...lampa, 'rus_a'], ['rus_a', 'rus_b'], false);
assert.deepStrictEqual(set, { order: ['continue_watch', 'now', 'tmdb_trend_week', 'top', 'rus_a', 'rus_b'], hidden: ['rus_a', 'rus_b'] });
assert.deepStrictEqual(m.settled({ ...set, hidden: ['rus_b'] }, lampa, ['rus_a', 'rus_b'], false).hidden, ['rus_b']);
assert.deepStrictEqual(m.settled({ order: ['top', 'continue_watch', 'now'], hidden: ['now'] }, lampa, ['rus_a'], true), { order: ['top', 'continue_watch', 'now', 'rus_a'], hidden: ['now'] });
// before Lampa's own rows are known: they are put in when they are
set = m.settled(undefined, [], ['rus_a'], false);
assert.deepStrictEqual(m.settled(set, lampa, ['rus_a'], false), { order: ['continue_watch', ...lampa, 'rus_a'], hidden: ['rus_a'] });
set = m.settled(m.settled(undefined, [], ['rus_a'], true), lampa, ['rus_a'], true);
assert.deepStrictEqual(set, { order: ['continue_watch', 'now', 'tmdb_trend_week', 'rus_a', 'top'], hidden: [] }, 'on: where they were');
assert.deepStrictEqual(m.settled(set, lampa, ['rus_a'], true), set);

calls = [line('popular')];
assert.strictEqual(m.groupOf(calls), '~genres');
calls[0].part_taken = true;
assert.strictEqual(m.groupOf(calls), '~topics');

console.log('rows ok');

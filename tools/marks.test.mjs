import assert from 'node:assert';
import { read, slice } from './_slice.mjs';

// marks.js: this device's marks over CUB's
const m = new Function(slice(read('marks.js'), 'marks-core') + '; return { keyOf, toggled, over, listed, once, tidy };')();
const MARKS = ['look', 'viewed', 'scheduled', 'continued', 'thrown'];
const show = { id: 1, original_name: 'Show' }, film = { id: 1, title: 'Film' };
assert.deepStrictEqual([m.keyOf(show), m.keyOf(film)], ['tv_1', 'movie_1'], 'the same id, two titles');
let kept = m.toggled({}, show, 'viewed', {});
kept = m.toggled(kept, film, 'thrown', {});
assert.deepStrictEqual([kept.tv_1[0], kept.movie_1[0]], ['viewed', 'thrown']);
const status = { any: true, book: true, viewed: false, thrown: true };
assert.deepStrictEqual(m.over(status, 'viewed', MARKS), { any: true, book: true, viewed: true, thrown: false, look: false, scheduled: false, continued: false });
assert.strictEqual(m.over({ any: true, thrown: true }, '', MARKS).any, false, "CUB's taken off here");
assert.strictEqual(m.toggled(kept, show, 'viewed', { viewed: true }).tv_1[0], '');
const cub = [{ id: 1, original_name: 'Show' }, { id: 2, original_name: 'Other' }];
assert.deepStrictEqual(m.listed(kept, 'viewed', cub).map((c) => c.id), [1, 2]);
assert.deepStrictEqual(m.listed(kept, 'look', cub).map((c) => c.id), [2], 'marked otherwise here');

// a title once: CUB had «Game of Thrones» three times in the history
const got = { id: 1399, original_name: 'Game of Thrones', source: 'tmdb' };
assert.deepStrictEqual(m.once([got, show, { ...got, source: 'cub' }, film, { ...got, source: undefined }, { ...show, source: 'yani' }]), [got, show, film, { ...show, source: 'yani' }]);
const fav = { card: [got, { ...got }, show], history: [1399, '1399', 1, 1399], viewed: [] };
m.tidy(fav);
assert.deepStrictEqual(fav, { card: [got, show], history: [1399, 1], viewed: [] });
// the plugin itself over CUB's bookmarks
const Lampa = {
  Favorite: { full: () => fav, check: () => ({}), toggle() {} }, Listener: { follow() {} }, Select: {},
  Account: { Permit: { sync: true, profile: { id: 1 } }, hasPremium: () => true, Bookmarks: { get: () => [got, { ...got }, { ...got }] } },
};
new Function('window', 'Lampa', read('marks.js'))({ Lampa }, Lampa);
assert.deepStrictEqual(Lampa.Account.Bookmarks.get({ type: 'history' }), [got]);

// gdrive.js carries them
const core = new Function(slice(read('gdrive.js'), 'gdrive-core') + '\nreturn core;')();
const file = { points: {}, runs: [], history: [[9, [3, 'tv', 'Three', '', '', 0, '']]], marks: { tv_3: 'thrown', tv_4: 'viewed' } };
const own = { tv_1: ['viewed', show], tv_2: ['look', null] };
const all = { ...own, tv_77: ['viewed', { id: 77, name: 'Yani', source: 'yani' }] };
let out = core.marksOut(all);
assert.deepStrictEqual(out, { tv_1: 'viewed' }, "Lampa's other marks and another source's ids are not the file's");
let merged = core.merge({}, { marks: out }, file, {}, {}, 'x'); // the first time: no base
assert.deepStrictEqual(merged.marks, { tv_1: 'viewed', tv_3: 'thrown', tv_4: 'viewed' });
let taken = core.marksIn(merged, all, all);
assert.deepStrictEqual(Object.keys(taken).sort(), ['tv_1', 'tv_2', 'tv_3', 'tv_4', 'tv_77']);
assert.strictEqual(taken.tv_3[1].name, 'Three');
assert.deepStrictEqual(core.marksOut(taken), merged.marks, 'nothing new to send');
// taken off here, and on another device
const off = { ...taken, tv_3: ['', null] };
merged = core.merge(merged, { marks: core.marksOut(off) }, { ...merged, marks: { tv_3: 'thrown', tv_1: 'viewed' } }, {}, {}, 'x');
assert.deepStrictEqual(merged.marks, { tv_1: 'viewed' });
taken = core.marksIn(merged, off, off);
assert.deepStrictEqual(Object.keys(taken).sort(), ['tv_1', 'tv_2', 'tv_3', 'tv_77'], "'' stays: it covers CUB's own");
// changed while Drive answered
assert.strictEqual(core.marksIn(merged, { ...off, tv_1: ['thrown', show] }, off).tv_1[0], 'thrown');
// back after a time without them: what was sent already is the file's to say (it was taken off there), what is new here goes
const since = core.marksSince({ tv_1: ['viewed', show], tv_9: ['thrown', null] }, { tv_1: 'viewed' });
assert.deepStrictEqual(since, { tv_9: ['thrown', null] });
assert.deepStrictEqual(core.merge({}, { marks: core.marksOut(since) }, { marks: { tv_5: 'viewed' } }, {}, {}, 'x').marks, { tv_9: 'thrown', tv_5: 'viewed' });
// that round trip loses nothing: the cards of the ones sent, Lampa's other marks, one taken off meanwhile
const mine = { tv_1: ['viewed', show], tv_2: ['look', null], tv_3: ['', null] }, sent = { tv_1: 'viewed', tv_2: 'look', tv_3: 'thrown' };
const back = core.merge(core.marksGone(mine, sent), { marks: core.marksOut(core.marksSince(mine, sent)) }, { marks: { tv_1: 'viewed', tv_3: 'thrown', tv_5: 'viewed' } }, {}, {}, 'x');
assert.deepStrictEqual(back.marks, { tv_1: 'viewed', tv_5: 'viewed' });
assert.deepStrictEqual(core.marksIn(back, mine, mine), { tv_1: ['viewed', show], tv_2: ['look', null], tv_3: ['', null], tv_5: ['viewed', null] });
assert.deepStrictEqual(core.marksIn({ marks: {} }, mine, mine), { tv_2: ['look', null], tv_3: ['', null] }, 'taken off on another device meanwhile');

console.log('marks ok');

import assert from 'node:assert';
import { read, slice } from './_slice.mjs';

const m = new Function(slice(read('news.js'), 'news-core') + '; return { epochDay, isoOf, isNews, furthest, played, inVoice, fresh, gridDays, coming, trim };')();
const today = m.epochDay('2024-10-04'); // a Friday

// news: aired in the past two weeks and past the furthest watched
const air = ['2024-10-10', 2, 2, '2024-10-01', 2, 1];
assert(m.isNews(air, [1, 2], today));
assert(!m.isNews(air, [2, 1], today), 'watched');
assert(!m.isNews(['', 0, 0, '2024-09-01', 2, 1], [1, 2], today), 'too long ago');
assert(!m.isNews(['', 0, 0, '2024-10-09', 2, 1], [1, 2], today), 'not out yet');
assert(!m.isNews(['', 0, 0, '', 0, 0], [0, 0], today), 'no date');

// furthest: only 90 % and a season number count; played: anything
const viewed = { 1: { card: 'tv_1', season: 1, episode: 2, percent: 95 }, 2: { card: 'tv_1', season: 1, episode: 5, percent: 40 }, 3: { card: 'tv_2', season: 3, episode: 1, percent: 99 } };
assert.deepStrictEqual(m.furthest(viewed, 'tv_1'), [1, 2]);
assert(m.played(viewed, 'tv_1') && !m.played(viewed, 'tv_9'));

// voice
assert(m.inVoice(['LostFilm', 'HDrezka Studio'], 'LostFilm'));
assert(!m.inVoice(['HDrezka Studio'], 'LostFilm') && !m.inVoice([], ''));
assert(m.inVoice(['One', 'One'], '') && !m.inVoice(['One', 'Two'], ''));
assert.deepStrictEqual(m.fresh(air, null, [1, 2], today), [2, 1]);
assert.strictEqual(m.fresh(air, [2, 1, 5, 'LostFilm'], [1, 2], today), null, 'found: not asked again');

// the grid: whole weeks from the month's first to four weeks ahead (ScheduleRowsTest)
const g = m.gridDays(m.epochDay('2026-12-09'));
assert.strictEqual(m.isoOf(g[0]), '2026-11-30');
assert.strictEqual(m.isoOf(g[g.length - 1]), '2027-01-10');
assert.strictEqual(g.length, 42);
assert.strictEqual(m.isoOf(m.gridDays(m.epochDay('2026-06-01'))[0]), '2026-06-01');

// the month's calendar (LocalMineTest)
const eps = [['2024-09-26', 1, 3], ['2024-10-03', 2, 1], ['2024-10-10', 2, 2], ['2024-11-20', 2, 3], ['', 2, 4]];
let c = m.coming([{ id: 1, air: ['2024-10-10', 2, 2, '2024-10-03', 2, 1], eps }], today);
assert.strictEqual(c.length, 2);
assert.deepStrictEqual(c.map((x) => x.state), ['aired', 'airs']);
c = m.coming([{ id: 1, air, eps: null }], today); // season unknown: the next one only
assert.deepStrictEqual(c.map((x) => [x.date, x.state]), [['2024-10-10', 'airs']]);
c = m.coming([{ id: 1, air, eps: [['2024-10-01', 2, 1], ['2024-10-10', 2, 2]], voiced: [2, 1, 1, 'LostFilm'] }], today);
assert.deepStrictEqual(c.map((x) => x.state), ['out', 'airs']);

// trim keeps the newest 100
const big = {};
for (let i = 0; i < 105; i++) big[i] = i;
assert.strictEqual(Object.keys(m.trim(big)).length, 100);
assert(big[104] === 104 && big[0] === undefined);
console.log('news ok');

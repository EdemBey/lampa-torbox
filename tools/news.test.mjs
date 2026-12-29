import assert from 'node:assert';
import { read, slice } from './_slice.mjs';

const m = new Function(slice(read('news.js'), 'news-core') + '; return { epochDay, isoOf, isNews, furthest, played, inVoice, fresh, gridDays, coming, trim, past, reach, verdict, inTurn, numberedOn };')();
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
// a season Lampa cuts: the bell's number is Lampa's, the calendar's TMDB's, of the same episode
c = m.coming([{ id: 1, air: ['', 0, 0, '2024-10-03', 2, 6], eps: [['2024-10-03', 1, 30]], voiced: [2, 6, 5, ''] }], today);
assert.strictEqual(c[0].state, 'out');
c = m.coming([{ id: 1, air, eps: null }], today); // season unknown: the next one only
assert.deepStrictEqual(c.map((x) => [x.date, x.state]), [['2024-10-10', 'airs']]);
c = m.coming([{ id: 1, air, eps: [['2024-10-01', 2, 1], ['2024-10-10', 2, 2]], voiced: [2, 1, 1, 'LostFilm'] }], today);
assert.deepStrictEqual(c.map((x) => x.state), ['out', 'airs']);

// trim keeps the newest 100
const big = {};
for (let i = 0; i < 105; i++) big[i] = i;
assert.strictEqual(Object.keys(m.trim(big)).length, 100);
assert(big[104] === 104 && big[0] === undefined);
// «Просмотрено» (LocalMineTest.testLastEpisodeWatchedMarksTheSeries): only the last episode out puts it or takes it off
const out = ['2024-10-08', 2, 3, '2024-10-01', 2, 2];
assert.strictEqual(m.verdict({ '2_1': true }, out), null);
assert.strictEqual(m.verdict({ '1_9': true, '2_1': true, '2_2': true }, out), true);
assert.strictEqual(m.verdict({ '2_2': false }, out), false);
assert.strictEqual(m.verdict({ '2_1': false }, out), null);
assert.strictEqual(m.verdict({ '3_1': true }, out), null, "Lampa's own cut of a long season");
assert.strictEqual(m.verdict({ '1_1': true }, ['', 0, 0, '', 0, 0]), null, 'no dates');
// what the mark covers counts as watched: no news of it, only of a later episode
const start = [5, [1399, 'tv'], 2, 2];
assert.deepStrictEqual(m.reach([1, 1], start), [2, 2]);
assert.deepStrictEqual(m.reach([2, 3], start), [2, 3]);
assert.deepStrictEqual(m.reach([1, 1], undefined), [1, 1]);
assert(!m.isNews(['', 0, 0, '2024-10-01', 2, 2], m.reach([1, 1], start), today) && m.isNews(['', 0, 0, '2024-10-03', 2, 3], m.reach([1, 1], start), today));
// testViewedSeriesAreAskedInTurn: a date ahead or none asked yet each day, the ended ones in turn
{
  const dates = { 4: ['2024-10-08', 1, 3, '2024-10-01', 1, 2] }, asked = new Set();
  for (const id of [1, 2, 3, 5, 6, 7]) dates[id] = ['', 0, 0, '2020-01-01', 1, 8];
  for (let d = 0; d < 3; d++) {
    const day = m.inTurn([1, 2, 3, 4, 5, 6, 7], dates, 3, today + d);
    assert(day.length === 3 && day[0] === 4, day);
    day.forEach((id) => asked.add(id));
  }
  assert.strictEqual(asked.size, 7);
  assert.deepStrictEqual(m.inTurn([8, 1], dates, 9, today), [8, 1]);
}

// One Piece: TMDB numbers on through the seasons, LampaX's points in Drive's file count each from 1 (LocalMineTest.testSeriesNumberedOnThroughItsSeasons)
{
  const seasons = (...n) => n.map((episode_count, i) => ({ season_number: i, episode_count })); // the specials first
  const tv = (s, e, ...n) => ({ last_episode_to_air: { season_number: s, episode_number: e }, seasons: seasons(...n) });
  assert.strictEqual(m.numberedOn(tv(3, 10, 7, 5, 3, 3)), 8);
  assert.strictEqual(m.numberedOn(tv(3, 2, 7, 5, 3, 3)), 0, 'counted from 1');
  assert.strictEqual(m.numberedOn(tv(1, 30, 7, 30)), 0);
  assert.strictEqual(m.numberedOn({}), 0);
  const on = ['', 0, 0, '2024-10-01', 3, 10, 8], w = (episode) => m.furthest({ 1: { card: 'tv_1', season: 3, episode, percent: 100 }, 2: { card: 'tv_1', season: 2, episode: 7, percent: 100 } }, 'tv_1', on);
  assert.deepStrictEqual([w(2), w(10)], [[3, 10], [3, 10]]);
  assert(!m.isNews(on, w(2), today) && m.isNews(on, w(1), today));
  assert.strictEqual(m.verdict({ '3_2': true }, on), true);
  assert.strictEqual(m.verdict({ '3_1': true }, on), null);
}

console.log('news ok');

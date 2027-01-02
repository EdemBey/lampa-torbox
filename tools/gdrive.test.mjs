import assert from 'node:assert';
import { read, slice } from './_slice.mjs';

const core = new Function(slice(read('gdrive.js'), 'gdrive-core') + '\nreturn core;')();

const card = (id, type) => [id, type, 'T' + id, '', '', 0, ''];
const store = (points, history, marks) => ({ points, history, book: [], marks });

// LampaX's DriveRowsTest, case for case: a change on one side wins; on both, the newer one (a point's time, a
// title's day; a mark: this device's); a removal is a change too, so what one device took out does not come back.
{
  const base = store({ a: [10, 100, 10, 1000, 'tv_1', 1, 1], b: [5, 100, 5, 1000, 'tv_1', 1, 2] },
    [[1000, card(1, 'tv')], [900, card(2, 'movie')]], { movie_2: 'viewed' });
  const local = store({ a: [50, 100, 50, 3000, 'tv_1', 1, 1], b: [5, 100, 5, 1000, 'tv_1', 1, 2] },
    [[1000, card(1, 'tv')]], { movie_2: 'viewed' });
  const remote = store({ a: [30, 100, 30, 2000, 'tv_1', 1, 1], c: [7, 100, 7, 2500, 'tv_3', 1, 1] },
    [[2500, card(3, 'tv')], [1000, card(1, 'tv')], [900, card(2, 'movie')]], { movie_2: 'viewed', tv_3: 'thrown' });
  const got = core.merge(base, local, JSON.stringify(remote));
  assert.strictEqual(got.points.a[0], 50);
  assert('b' in got.points); // missing there: a point is never taken for removed
  assert.strictEqual(got.points.c[0], 7);
  assert.deepStrictEqual(got.history.map((e) => e[1][0]), [3, 1]);
  assert.deepStrictEqual(got.marks, { movie_2: 'viewed', tv_3: 'thrown' });

  const first = core.merge('', local, remote);
  assert.strictEqual(Object.keys(first.points).length, 3);
  assert.strictEqual(first.points.a[0], 50);
  assert.strictEqual(first.history.length, 3);
  assert.strictEqual(core.merge('', local, '').points.a[0], 50);
  assert.strictEqual(core.merge('', local, '<html>').history.length, 1);
  const both = core.merge('', { like: [[5, card(7, 'tv')]], wath: [[6, card(8, 'movie')]] }, { like: [[9, card(9, 'tv')]] });
  assert(both.like.length === 2 && both.wath.length === 1 && both.book.length === 0);
}

// The Drive file missing, empty or broken (HTML error page, truncated JSON): the old base must not take local
// entries for removed
{
  const base = store({ a: [10, 100, 10, 1000, 'tv_1', 1, 1] }, [[1000, card(1, 'tv')]], { movie_2: 'viewed' });
  base.last = { movie_2: [1, 2, 'online:Kodik', -1, 'AniLibria', 1000] };
  const local = JSON.parse(JSON.stringify(base));
  for (const remote of ['', '<html>', '{"trunc']) {
    const got = core.merge(base, local, remote);
    assert.strictEqual(got.points.a[0], 10);
    assert.strictEqual(got.history.length, 1);
    assert.deepStrictEqual(got.marks, { movie_2: 'viewed' });
    assert.deepStrictEqual(got.last, base.last);
  }
}

// LampaX's last choices pass through untouched by a browser and merge by their time (index 5)
{
  const k = [0, 0, 'online:Kodik', -1, 'AniLibria', 1000], t = [1, 3, 'online:Alloha', -1, 'HDrezka', 2000];
  const newer = [1, 4, 'online:Kodik', -1, 'AniLibria', 3000];
  const got = core.merge('', { last: { movie_1: k, tv_2: t } }, { last: { tv_2: newer } });
  assert.deepStrictEqual(got.last, { tv_2: newer, movie_1: k });
}

// Lampa's storage to the file and back
{
  const movie = { id: 603, title: 'Матрица', original_title: 'The Matrix', release_date: '1999-03-30', poster_path: '/m.jpg', backdrop_path: '/b.jpg', vote_average: 8.2 };
  const show = { id: 1399, name: 'Игра престолов', original_name: 'Game of Thrones', first_air_date: '2011-04-17', poster_path: '/g.jpg', vote_average: 8.4 };
  const yani = { id: 77, name: 'Аниме', original_name: 'Anime', source: 'yani' };
  const fav = { card: [movie, show, yani], history: [1399, 77, 603], book: [603], like: [], wath: [], look: [1399], viewed: [603], scheduled: [], continued: [], thrown: [] };
  const viewed = {
    111: { time: 600.4, duration: 3000, percent: 20, updated: 5000, card: 'tv_1399', season: 1, episode: 2 },
    222: { time: 10, duration: 100, percent: 10, updated: 0 },
    'x': { time: 1 },
    333: 45 // Lampa's oldest kind: a bare percent
  };
  const local = core.fromLampa(viewed, fav, {}, [], 10000);
  assert.deepStrictEqual(local.points['111'], [600, 3000, 20, 5000, 'tv_1399', 1, 2]);
  assert.deepStrictEqual(local.points['222'], [10, 100, 10, 0, '', 0, 0]);
  assert.deepStrictEqual(Object.keys(local.points).sort(), ['111', '222']);
  // newest first, YummyAnime's title left out (not TMDB's), times kept in the list's order
  assert.deepStrictEqual(local.history.map((e) => e[1].slice(0, 2)), [[1399, 'tv'], [603, 'movie']]);
  assert(local.history[0][0] > local.history[1][0]);
  assert.deepStrictEqual(local.history[1][1], [603, 'movie', 'Матрица', '1999', '/m.jpg', 82, '/b.jpg']);
  assert.deepStrictEqual(local.marks, { movie_603: 'viewed' }); // look is Lampa's own

  // Unchanged since the last sync: the same times, so nothing looks changed
  const merged = core.merge({}, local, '');
  const again = core.fromLampa(viewed, fav, merged, [], 99999);
  assert.strictEqual(core.canon(core.merge(merged, again, merged)), core.canon(merged));
  // Moved up (watched again): stamped newer than the rest
  const up = Object.assign({}, fav, { history: [603, 1399, 77] });
  const moved = core.fromLampa(viewed, up, merged, [], 20000);
  assert.deepStrictEqual(moved.history.map((e) => e[1][0]), [603, 1399]);
  assert(moved.history[0][0] > moved.history[1][0]);

  // A point that lost its card in Lampa keeps the one the file had
  const bare = core.fromLampa({ 111: { time: 600, duration: 3000, percent: 20, updated: 5000 } }, null, merged, [], 1);
  assert.deepStrictEqual(bare.points['111'], [600, 3000, 20, 5000, 'tv_1399', 1, 2]);
  // CUB keeps the bookmarks: the file's stay as they were
  assert.deepStrictEqual(bare.history, merged.history);
  assert.deepStrictEqual(bare.marks, merged.marks);

  // Back into Lampa: another device's title, point and mark arrive; one it took out leaves; YummyAnime's stays
  const file = JSON.parse(JSON.stringify(merged));
  file.history = [[30000, [1, 'tv', 'Новый', '2024', '/n.jpg', 70, '']], file.history[0]]; // 603 taken out there
  file.points['444'] = [5, 50, 10, 25000, 'tv_1', 1, 1];
  file.points['111'] = [900, 3000, 30, 26000, 'tv_1399', 1, 2];
  file.marks = { tv_1: 'thrown', movie_999: 'scheduled' }; // 603 unmarked there; 999: no card known here
  const lv = JSON.parse(JSON.stringify(viewed));
  lv['111'].updated = 27000; // played on here while Drive answered: kept for the next sync
  const lf = JSON.parse(JSON.stringify(fav));
  const got = core.toLampa(file, lv, lf);
  assert(got.changed.viewed && got.changed.fav);
  assert.strictEqual(lv['111'].time, 600.4);
  assert.deepStrictEqual(lv['444'], { time: 5, duration: 50, percent: 10, profile: 0, updated: 25000, card: 'tv_1', season: 1, episode: 1 });
  assert.deepStrictEqual(lf.history, [1, 1399, 77]);
  assert.deepStrictEqual(lf.viewed, []);
  assert.deepStrictEqual(lf.thrown, [1]);
  assert.deepStrictEqual(lf.look, [1399]);
  assert.deepStrictEqual(got.hidden, ['movie_999']);
  const added = lf.card.find((c) => c.id === 1);
  assert.deepStrictEqual(core.array(added), [1, 'tv', 'Новый', '2024', '/n.jpg', 70, '']);
  assert(lf.card.find((c) => c.id === 603)); // still in Bookmarks
  // The hidden mark goes back up as the file had it, not as removed
  const next = core.fromLampa(lv, lf, file, got.hidden, 40000);
  assert.strictEqual(next.marks.movie_999, 'scheduled');
  assert.strictEqual(core.merge(file, next, file).marks.movie_999, 'scheduled');
  // Applying the same file twice changes nothing
  assert.deepStrictEqual(core.toLampa(file, lv, lf).changed, { viewed: false, fav: false });
}

// «viewed» (LampaX LocalMine.viewed, testViewedPointThroughDrive): where a series' «Просмотрено» starts goes with the mark
{
  const got = { id: 1399, name: 'Игра престолов', original_name: 'Game of Thrones', first_air_date: '2011-04-17', poster_path: '', vote_average: 0 };
  const fav = (viewed, cards) => ({ card: cards, history: [], book: [], like: [], wath: [], look: [], viewed, scheduled: [], continued: [], thrown: [] });
  const start = [5000, core.array(got), 2, 2];
  const tv = { points: {}, runs: [], runsAt: 0, seen: {}, history: [], book: [], like: [], wath: [], marks: { tv_1399: 'viewed' }, viewed: [start], last: {}, later: { a: 1 } };

  // a browser that never had it takes the mark, the start and the card the file has for it; and gives the file back whole
  const here = fav([], []);
  let local = core.fromLampa({}, here, {}, [], 9000, '');
  let merged = core.merge({}, local, JSON.stringify(tv));
  assert.strictEqual(core.canon(merged), core.canon(tv));
  assert.deepStrictEqual(core.toLampa(merged, {}, here).hidden, []);
  assert.deepStrictEqual(here.viewed, [1399]);
  let starts = core.startsOf(merged, '', here);
  assert.deepStrictEqual(starts, [start]);
  // nothing changed since: nothing to write
  assert.strictEqual(core.canon(core.merge(merged, core.fromLampa({}, here, merged, [], 9999, starts), merged)), core.canon(merged));
  // the base of a version that did not know the field: the file's is not taken for removed
  const old = Object.assign({}, merged); delete old.viewed;
  assert.deepStrictEqual(core.merge(old, core.fromLampa({}, here, old, [], 9999, ''), tv).viewed, [start]);
  // CUB keeps the bookmarks: the file's stay
  assert.deepStrictEqual(core.merge(merged, core.fromLampa({}, null, merged, [], 9999, starts), tv).viewed, [start]);

  // the newer start wins, whichever side has it
  const later = [7000, core.array(got), 3, 1];
  local = core.fromLampa({}, here, merged, [], 9999, [later]);
  assert.deepStrictEqual(core.merge(merged, local, tv).viewed, [later]);
  assert.deepStrictEqual(core.merge(merged, core.fromLampa({}, here, merged, [], 9999, starts), Object.assign({}, tv, { viewed: [later] })).viewed, [later]);

  // unmarked here: the start goes with the mark, from the file too
  local = core.fromLampa({}, fav([], [got]), merged, [], 9999, starts);
  assert.deepStrictEqual([local.viewed, core.merge(merged, local, tv).viewed, core.merge(merged, local, tv).marks], [[], [], {}]);
  // unmarked there
  assert.deepStrictEqual(core.startsOf({ marks: {}, viewed: [] }, starts, here), []);
  // marked on the TV before its card was known (no name): kept in the file, not shown as a film
  {
    const bare = Object.assign({}, tv, { viewed: [[5000, [1399, 'tv', '', '', '', 0, ''], 2, 2]] }), lf = fav([], []);
    const t = core.toLampa(bare, {}, lf), back = core.fromLampa({}, lf, bare, t.hidden, 9999, core.startsOf(bare, '', lf));
    assert.deepStrictEqual([lf.card, t.hidden, back.marks, back.viewed], [[], ['tv_1399'], bare.marks, bare.viewed]);
  }
  // a film of this device with the series' id stays: Lampa keeps one card an id
  {
    const film = { id: 1399, title: 'Фильм', original_title: 'Film', release_date: '2000-01-01', poster_path: '', vote_average: 0 };
    const lf = Object.assign(fav([], [film]), { history: [1399] }), first = core.fromLampa({}, lf, {}, [], 9000, '');
    const both = core.merge({}, first, tv), hidden = core.toLampa(both, {}, lf).hidden;
    const next = core.fromLampa({}, lf, both, hidden, 9999, core.startsOf(both, '', lf));
    assert.deepStrictEqual([next.history.map((e) => e[1][1]), next.marks, next.viewed], [['movie'], tv.marks, [start]]);
  }
  // with CUB on this device's start never gets into the file: an older one there does not replace it
  assert.deepStrictEqual(core.startsOf(tv, [later], null), [later]);
  // written by a version without them: this device's stay
  assert.deepStrictEqual(core.startsOf({ marks: { tv_1399: 'viewed' } }, starts, here), [start]);
}

// Past the limit the ticks made by hand go before where something was left (LocalMine.prune, DriveRows.map)
{
  const points = { 1: [600, 3000, 20, 5, 'movie_1', 0, 0] };
  for (let i = 0; i < core.POINTS_MAX; i++) points[1000 + i] = [0, 0, 100, 9000, 'tv_1', 1, i + 1];
  const got = core.merge('', { points }, '').points;
  assert.strictEqual(Object.keys(got).length, core.POINTS_MAX);
  assert.deepStrictEqual(got['1'], points['1']);
}

// Marks by hand as runs, LampaX's MarkRunsTest case for case
{
  const NOW = 1800000000000, titles = { tv_37854: ['One Piece'] };
  const mark = (points, s, from, to, t, percent = 100) => { for (let e = from; e <= to; e++) points[core.hashOf('One Piece', s, e)] = [0, 0, percent, t, 'tv_37854', s, e]; return points; };
  assert.strictEqual(core.hashOf('Foo', 1, 5), '46902274'); // LampaX's TimelineTest: Lampa's own keys
  assert.strictEqual(core.hashOf('Foo', 11, 5), '1996049771');
  const points = mark(mark({}, 1, 1, 61, NOW), 23, 1, 9, NOW);
  const runs = [['tv_37854', 'One Piece', [[1, 1, 61, NOW, 100], [23, 1, 9, NOW, 100]]]];
  const base = core.merge('', { points }, '', titles);
  assert.deepStrictEqual([base.runs, base.points], [runs, {}]);
  assert.deepStrictEqual(core.merge('', { points }, '').runs, [], 'the title is not known: points, as before');
  assert.deepStrictEqual(core.pointsOf(base, {}), points);
  // stamped by Lampa in the episodes' order within a minute: one run
  const lampa = {};
  for (let e = 1; e <= 25; e++) Object.assign(lampa, mark({}, 23, e, e, NOW + 23000 + e));
  assert.deepStrictEqual(core.merge('', { points: lampa }, '', titles).runs[0][2], [[23, 1, 25, NOW + 23001, 100, 1]]);

  // one taken back here, the next ones marked on the TV
  const here = mark(mark({ ...points }, 1, 5, 5, NOW + 1, 0), 1, 5, 5, NOW + 1, 0);
  const file = core.merge(base, { points: mark({ ...points }, 23, 10, 12, NOW + 2) }, base);
  const all = core.merge(base, { points: here }, JSON.stringify(file)), got = core.pointsOf(all, {});
  assert.deepStrictEqual(all.runs[0][2], [[1, 1, 4, NOW, 100], [1, 5, 5, NOW + 1, 0], [1, 6, 61, NOW, 100], [23, 1, 9, NOW, 100], [23, 10, 12, NOW + 2, 100]]);
  assert.strictEqual(Object.keys(got).length, 73);
  assert.strictEqual(core.canon(core.merge(all, { points: got }, all)), core.canon({ ...all }), 'nothing to write again');
  // into Lampa's storage and back
  const view = {};
  assert(core.toLampa(all, view, null).changed.viewed);
  assert.deepStrictEqual(view[core.hashOf('One Piece', 23, 12)], { time: 0, duration: 0, percent: 100, profile: 0, updated: NOW + 2, card: 'tv_37854', season: 23, episode: 12 });
  assert.strictEqual(core.canon(core.merge(all, core.fromLampa(view, null, all, [], NOW), all)), core.canon(all));
  assert(!core.toLampa(all, view, null).changed.viewed);
  // a version without them wrote the file: they stay
  const old = JSON.parse(JSON.stringify(all));
  delete old.runs;
  old.points['42'] = [600, 3000, 20, 7, 'movie_1', 0, 0];
  assert.strictEqual(Object.keys(core.pointsOf(core.merge(all, { points: got }, old), {})).length, 74);
  // that file taken by a device that never saw episode 12: this one, seeing the runs were put back, still has it
  const wiped = JSON.parse(JSON.stringify(base));
  delete wiped.runs;
  const again = core.merge(base, { points }, wiped);
  assert.strictEqual(core.canon(core.pointsOf(core.merge(all, { points: got }, again), {})), core.canon(got));
  // beside the limit of points, and a broken file fills no memory
  const many = { 1: [600, 3000, 20, 5, 'movie_1', 0, 0] };
  for (let s = 1; s <= 6; s++) mark(many, s, 1, 1500, NOW + s);
  const kept = core.pointsOf(core.merge('', { points: many }, '', titles), {});
  assert.strictEqual(Object.keys(kept).length, core.HAND_MAX + 1);
  // a series of 10000 episodes: its first ones don't fit, and another series keeps its last watched
  const long = mark({}, 23, 1, 9, NOW - 9);
  for (let e = 1; e <= 10000; e++) long[core.hashOf('Long', 1, e)] = [0, 0, 100, NOW, 'tv_5', 1, e];
  const fit = core.pointsOf(core.merge('', { points: long }, '', { ...titles, tv_5: ['Long'] }), {});
  assert.strictEqual(Object.keys(fit).length, core.HAND_MAX);
  assert(fit[core.hashOf('Long', 1, 10000)] && !fit[core.hashOf('Long', 1, 4001)] && fit[core.hashOf('Long', 1, 4002)]);
  assert(fit[core.hashOf('One Piece', 23, 9)] && !fit[core.hashOf('One Piece', 23, 8)]);
  assert(kept['1'] && kept[core.hashOf('One Piece', 6, 1500)] && !kept[core.hashOf('One Piece', 1, 1)]);
  assert.strictEqual(Object.keys(core.pointsOf({ runs: [['tv_1', 'X', [[1, 1, 2e9, 5, 100], [0, 1, 3, 5, 100], 'bad']], 7, ['movie_1', 'Y', [[1, 1, 1, 1, 100]]]] }, {})).length, core.HAND_MAX);
  assert.deepStrictEqual(core.titlesOf({ card: [{ id: 1, original_name: 'A' }, { id: 2, original_title: 'B' }] }, { tv_3: 'C' }), { tv_3: ['C'], tv_1: ['A'] });
}

// Two devices writing at once (LampaX's DriveRowsTest.testTwoWritingAtOnceLoseNothing)
{
  const film = [5, card(1, 'movie')], other = [6, card(2, 'movie')], old = [1, card(3, 'movie')];
  const at = (base, safe, history, remote, device) => core.merge(base, { history }, remote, {}, safe, device);
  const titles = (file) => file.history.map((e) => e[1][0]).sort();
  const was = at({}, {}, [old], '', 'a');
  assert.deepStrictEqual(at({}, {}, [old], was, 'b'), was);
  const byA = at(was, {}, [film], was, 'a'), byB = at(was, {}, [other, old], was, 'b');
  const again = at(byA, was, [film], byB, 'a');
  assert.deepStrictEqual(titles(again), [1, 2]);
  assert.deepStrictEqual(titles(at(byB, was, [other, old], again, 'b')), [1, 2]);
  assert.strictEqual(core.canon(at(again, byB, again.history, again, 'a')), core.canon(again));
  // the file deleted and made again by another device: what that one took out doesn't come back
  const whole = at({}, {}, [film, other], '', 'a');
  assert.deepStrictEqual(titles(at(whole, {}, [film, other], at(whole, {}, [film], '', 'a'), 'b')), [1]);
  const more = at(byA, was, [film, old], byA, 'a');
  assert.strictEqual(at(more, byA, [film, old], byB, 'a').history.length, 3);
}

// Nobody takes a point out (LampaX's DriveRowsTest.testAPointIsNeverTakenForRemoved): one missing on a side was lost there. Lampa's
// «Очистить кэш» drops its whole timeline: read as removed, every point went from the file and from the TV
{
  const a = [10, 100, 10, 1000, 'tv_1', 1, 1], b = [5, 100, 5, 1000, 'tv_1', 1, 2], base = { points: { a, b } };
  assert.strictEqual(Object.keys(core.merge(base, core.fromLampa({}, null, base, [], 5000), base).points).length, 2); // the timeline cleared
  assert.strictEqual(Object.keys(core.merge(base, base, { points: { a } }).points).length, 2); // cut from the file
  assert.strictEqual(Object.keys(core.merge(base, {}, {}).points).length, 2); // gone from both: the last sync's
  // a change still goes through, whatever the clocks say: the side that changed it since the last sync
  assert.deepStrictEqual(core.merge(base, base, { points: { a: [0, 100, 0, 900, 'tv_1', 1, 1], b } }).points.a, [0, 100, 0, 900, 'tv_1', 1, 1]);
  // the timeline cleared, and the file written over meanwhile by one that knows nothing of this device's last write: the last sync's copy
  // is no base for that file, but its points are this device's still. This device's count said the file had them, and the TV gave them up
  const over = core.merge({ points: { a, b }, seen: { x: 2 } }, {}, { points: { a: [1, 100, 1, 500, 'tv_1', 1, 1] }, seen: { y: 1 } }, {}, {}, 'x');
  assert.deepStrictEqual(over.points, { a, b });
}

// A mark keeps no time (LampaX's DriveRowsTest.testAFirstSyncTakesTheFilesMark): on a first sync the file's stays, later the one made here
{
  const here = { marks: { tv_1: 'viewed', tv_2: 'thrown' } }, there = { marks: { tv_1: 'thrown', tv_3: 'scheduled' } };
  assert.deepStrictEqual(core.merge({}, here, there).marks, { tv_1: 'thrown', tv_2: 'thrown', tv_3: 'scheduled' });
  assert.deepStrictEqual(core.merge({ marks: { tv_1: 'scheduled' } }, here, there).marks, { tv_1: 'viewed', tv_2: 'thrown', tv_3: 'scheduled' });
  // written over by a file that knows nothing of this device's last one: both sides whole, and the mark made here stays
  assert.strictEqual(core.merge({ marks: { tv_1: 'scheduled' }, seen: { a: 2 } }, here, Object.assign({ seen: { b: 1 } }, there), {}, {}, 'a').marks.tv_1, 'viewed');
  // A device that starts anew (another profile, signed in again) counts on from what the file says of it, and a file written over
  // meanwhile says an older count. Counted on from there, two of its writes had one number, and a file made by a device that had seen
  // the first passed for one that holds the second: what this device had added since read as taken out of the file
  {
    const T = 1.8e12, title = [T, [1, 'movie', 'F1', '', '', 0, '']];
    const start = { history: [], seen: { ph: 9, tv: 5 } }; // ph's last write before it started anew was its 10th
    const one = core.merge({}, { history: [title] }, start, {}, {}, 'ph', T);
    const two = core.merge(one, Object.assign({}, one, { book: [title] }), one, {}, start, 'ph', T + 1000);
    const theirs = { history: [], seen: { ph: 10, tv: 6 } }; // tv had seen that 10th, and wrote over ph's new ones with what it had
    assert.deepStrictEqual(core.merge(two, two, theirs, {}, one, 'ph', T + 2000).history, [title]);
    assert.deepStrictEqual([one.seen.ph, two.seen.ph], [T, T + 1000]);
    // one clock behind its own count still counts on
    assert.strictEqual(core.merge(two, Object.assign({}, two, { book: [] }), two, {}, one, 'ph', T - 5).seen.ph, T + 1001);
  }
}

console.log('gdrive: ok');

// A first sync stamps nothing as played now: what the TV played today stays in the file, at its time, in front of this device's old history
{
  const NOW = 1.8e12, DAY = 864e5, film = (id) => ({ id, title: 'F' + id, original_title: 'F' + id, source: 'tmdb' });
  const tv = { points: {}, runs: [], history: [], book: [], like: [], wath: [], marks: {}, viewed: [] };
  for (let i = 0; i < 60; i++) tv.history.push([NOW - 3600e3 - i * DAY, core.array(film(1000 + i))]);
  const ids = [7, 1059, 8]; // F7 was played here ten days ago, 1059 is the TV's oldest, the rest have no time
  for (let i = 0; i < 90; i++) ids.push(2000 + i);
  const fav = { card: ids.map(film), history: ids, book: [2001], like: [], wath: [] };
  const viewed = { [core.hashOf('F7', '', '')]: { time: 9, duration: 90, percent: 10, updated: NOW - 10 * DAY } };
  const sync = (base, file, f) => core.merge(base, core.fromLampa(viewed, f, base, [], NOW, '', JSON.stringify(file)), JSON.stringify(file), {}, {}, 'ph');
  const got = sync({}, tv, fav), at = (id) => (got.history.find((e) => e[1][0] === id) || [])[0];
  assert.strictEqual(got.history.length, 100);
  for (const e of tv.history) assert.strictEqual(at(e[1][0]), e[0]); // all sixty, at their own times
  assert.strictEqual(at(7), NOW - 10 * DAY);
  assert(at(8) < at(1059) && at(2000) < at(8));
  assert(got.book[0][0] <= NOW - 30 * DAY);
  // and one opened after that is new
  const next = sync(got, got, { ...fav, history: [5].concat(got.history.map((e) => e[1][0])), card: [film(5)].concat(got.history.map((e) => film(e[1][0])), film(2001)) });
  assert.strictEqual(next.history[0][1][0], 5);
  assert(next.history[0][0] >= NOW - 1000);
  // the first device of all: no file yet
  assert(core.fromLampa({}, fav, {}, [], NOW, '', '').history.every((e) => e[0] < NOW - 29 * DAY));
  console.log('gdrive first sync: ok');
}

// Lampa's lists keep no times, and a time is never made up later than the title came
{
  const NOW = 1.8e12, DAY = 864e5, film = (id) => ({ id, title: 'F' + id, original_title: 'F' + id, source: 'tmdb' });
  const empty = () => ({ points: {}, runs: [], history: [], book: [], like: [], wath: [], marks: {}, viewed: [] });
  const fav = (history, more) => Object.assign({ card: history.map(film), history, book: [], like: [], wath: [] }, more);
  const sync = (base, file, f, viewed, hidden, now, next) => core.merge(base, core.fromLampa(viewed || {}, f, base, hidden || [], now || NOW, '', JSON.stringify(file), next), JSON.stringify(file), {}, {}, 'ph');
  const time = (file, id) => (file.history.find((e) => e[1][0] === id) || [])[0];

  // a first sync: the TV's hundred, one a day; this device's newest title is one the TV played yesterday, its other 99 have no time.
  // Put beside that one they all read as watched yesterday and pushed 98 of the TV's out
  const tv = empty();
  for (let i = 0; i < 100; i++) tv.history.push([NOW - DAY - i * DAY, core.array(film(1000 + i))]);
  const mine = [1000];
  for (let i = 0; i < 99; i++) mine.push(2000 + i);
  const first = sync({}, tv, fav(mine));
  assert.deepStrictEqual(first.history.map((e) => e[1][0]), tv.history.map((e) => e[1][0]));
  // ... and with room in the file they come in under every dated one, in their order
  const few = empty();
  few.history = tv.history.slice(0, 10);
  const roomy = sync({}, few, fav(mine));
  assert.strictEqual(roomy.history.length, 100);
  assert.deepStrictEqual(roomy.history.slice(0, 10), few.history);
  assert.deepStrictEqual(roomy.history.slice(10, 13).map((e) => e[1][0]), [2000, 2001, 2002]);
  assert(roomy.history[10][0] < NOW - 30 * DAY);
  // what nothing dates is dated no later than it can have been watched: at the start of the year it came out, in the list's order; one
  // not out yet, or a bookmark (it may be older than its film): at the start of time
  const of = (id, date) => Object.assign(film(id), { release_date: date });
  const born = core.fromLampa({}, { card: [of(1, '2019-05-01'), of(2, '2019-07-01'), of(3, '2031-01-01'), of(4, '')], history: [1, 2, 3, 4], book: [1], like: [], wath: [] }, {}, [], NOW, '', '');
  assert.deepStrictEqual(born.history.map((e) => e[0]), [Date.UTC(2019, 0, 1) + 4, Date.UTC(2019, 0, 1) + 3, 2, 1]);
  assert.strictEqual(born.book[0][0], 1);
  // what this device did play has its own time, wherever it stands in the list
  const played = { [core.hashOf('F2050', '', '')]: { time: 9, duration: 90, percent: 10, updated: NOW - 3 * DAY } };
  const dated = sync({}, tv, fav(mine), played);
  assert.strictEqual(time(dated, 2050), NOW - 3 * DAY);
  assert.strictEqual(dated.history.filter((e) => e[1][0] >= 2000).length, 1);

  // later syncs. Nothing changed: nothing to write
  const base = sync({}, few, fav(mine));
  const lampa = () => fav(base.history.map((e) => e[1][0]));
  assert.strictEqual(core.canon(sync(base, base, lampa())), core.canon(base));
  // a title this device cannot date at the end of the list (another plugin put it there): the rest keep their times. They were all
  // stamped from now
  const odd = lampa();
  odd.history.push(7);
  odd.card.push(film(7));
  const kept = sync(base, base, odd);
  assert.deepStrictEqual(kept.history.slice(0, 99), base.history.slice(0, 99));
  assert(time(kept, 7) === undefined || time(kept, 7) < NOW - 30 * DAY);
  // played while offline, synced days later: when it was played, not now; one opened before it with nothing to say when: before it
  const late = lampa();
  late.history.unshift(8, 6);
  late.card.push(film(8), film(6));
  const f8 = { [core.hashOf('F8', '', '')]: { time: 9, duration: 90, percent: 10, updated: NOW + DAY } };
  const offline = sync(base, base, late, f8, [], NOW + 3 * DAY);
  assert.strictEqual(time(offline, 8), NOW + DAY);
  assert.strictEqual(time(offline, 6), NOW + DAY - 1);
  assert.deepStrictEqual(offline.history.slice(2), base.history.slice(0, 98));
  // one played again where it stands (nothing moved it up): its time is that play's, and the ones above it keep theirs
  const again = sync(offline, offline, fav(offline.history.map((e) => e[1][0])), Object.assign({ [core.hashOf('F1001', '', '')]: { time: 9, duration: 90, percent: 10, updated: NOW + 4 * DAY } }, f8), [], NOW + 5 * DAY);
  assert.strictEqual(time(again, 1001), NOW + 4 * DAY);
  assert.deepStrictEqual(again.history.slice(1), offline.history.filter((e) => e[1][0] !== 1001));
  // ... also when that play is later than the plays of the ones above it (its point came from another device with a sync cut short):
  // they were played when they were, not now
  const low = sync(base, base, late, Object.assign({ [core.hashOf('F1005', '', '')]: { time: 9, duration: 90, percent: 10, updated: NOW + 2 * DAY } }, f8), [], NOW + 3 * DAY);
  assert.strictEqual(time(low, 8), NOW + DAY);
  assert.strictEqual(time(low, 1005), NOW + 2 * DAY);
  // episodes marked by hand are not a play
  const hand = sync(offline, offline, fav(offline.history.map((e) => e[1][0])), Object.assign({ [core.hashOf('F1002', '', '')]: { time: 0, duration: 0, percent: 100, updated: NOW + 4 * DAY } }, f8), [], NOW + 5 * DAY);
  assert.deepStrictEqual(hand.history, offline.history);
  // opened again with nothing to say when: from now, above the rest, as before
  const up = lampa();
  up.history.unshift(up.history.splice(40, 1)[0]);
  const moved = sync(base, base, up, {}, [], NOW + DAY);
  assert.strictEqual(moved.history[0][1][0], up.history[0]);
  assert.strictEqual(moved.history[0][0], NOW + DAY);
  assert.deepStrictEqual(moved.history.slice(1), base.history.filter((e) => e[1][0] !== up.history[0]));
  // one opened with nothing to say when, and then a title of the last sync played above it: it came since that sync and before that
  // play. Dated at the start of its year, the history's limit took it out at once
  const under = lampa();
  under.history.splice(1, 0, 5);
  under.card.push(film(5));
  const above = sync(base, base, under, { [core.hashOf('F1000', '', '')]: { time: 9, duration: 90, percent: 10, updated: NOW + DAY } }, [], NOW + 3 * DAY);
  assert.strictEqual(time(above, 1000), NOW + DAY);
  assert.strictEqual(time(above, 5), NOW + DAY - 1);
  // ... or that title was only opened again (nothing says so): the new one stands under it, and the rest keep their times
  const beside = sync(base, base, under, {}, [], NOW + 3 * DAY);
  assert.strictEqual(time(beside, 5), base.history[0][0] - 1);
  assert.deepStrictEqual(beside.history.filter((e) => e[1][0] !== 5), base.history.slice(0, 99));
  // a sync cut short (the app closed) after Lampa's lists took the file's and before that was noted: the other devices' titles are in
  // the list and not in the last sync's copy. They are the file's, not opened here now
  const theirs = JSON.parse(JSON.stringify(base));
  theirs.history = [[NOW + 2 * DAY, core.array(film(11))], [NOW + DAY, core.array(film(12))]].concat(base.history.slice(0, 98));
  const cut = sync(base, theirs, fav(theirs.history.map((e) => e[1][0])), {}, [], NOW + 3 * DAY);
  assert.deepStrictEqual(cut.history, theirs.history);
  // ... and the file written over since by a device that had not seen them: what that sync was taking in (kept until it is noted)
  // still says when they came. Nothing said it, and they were opened here now
  assert.deepStrictEqual(sync(base, base, fav(theirs.history.map((e) => e[1][0])), {}, [], NOW + 3 * DAY, theirs).history.slice(0, 2), theirs.history.slice(0, 2));
  // a point that sync took in is another device's play, not one made here: the title opened again here since is opened now
  const tvs = JSON.parse(JSON.stringify(base)), h1001 = core.hashOf('F1001', '', '');
  tvs.points[h1001] = [9, 90, 10, NOW + DAY, 'movie_1001', 0, 0];
  const reopened = lampa();
  reopened.history.unshift(reopened.history.splice(1, 1)[0]);
  const taken = { [h1001]: { time: 9, duration: 90, percent: 10, updated: NOW + DAY } };
  assert.strictEqual(time(sync(base, tvs, reopened, taken, [], NOW + 2 * DAY, tvs), 1001), NOW + 2 * DAY);
  // ... while one played here since keeps its play's time
  taken[h1001].updated = NOW + DAY + 5;
  assert.strictEqual(time(sync(base, tvs, reopened, taken, [], NOW + 2 * DAY, tvs), 1001), NOW + DAY + 5);
  // the same times twice (CUB's bookmarks added together): both stand where they were
  const twins = empty();
  twins.history = [[NOW - DAY, core.array(film(1))], [NOW - DAY, core.array(film(2))], [NOW - 2 * DAY, core.array(film(3))]];
  assert.deepStrictEqual(sync(twins, twins, fav([1, 2, 3]), {}, [], NOW + DAY).history, twins.history);
  console.log('gdrive times: ok');
}

// A film and a series of one id: Lampa keeps one card an id and shows one of them. The other one stays in the file (it read as removed
// here and left the TV's history too), and nothing is stamped anew
{
  const NOW = 1.8e12, DAY = 864e5;
  const film = [NOW - DAY, [1399, 'movie', 'Film', '2000', '', 0, '']], show = [NOW - 2 * DAY, [1399, 'tv', 'Show', '2011', '', 0, '']], one = [NOW - 3 * DAY, [5, 'movie', 'Five', '', '', 0, '']];
  const file = { points: {}, runs: [], history: [film, show, one], book: [show], like: [], wath: [], marks: {}, viewed: [] };
  const fav = {};
  file.marks = { movie_1399: 'viewed' };
  const got = core.toLampa(file, {}, fav);
  assert.deepStrictEqual(fav.history, [1399, 5]);
  assert.strictEqual(fav.card.filter((c) => c.id === 1399)[0].original_name, 'Show'); // the one read last
  assert.deepStrictEqual(got.hidden.sort(), ['history:movie_1399', 'movie_1399']);
  assert.deepStrictEqual(fav.viewed, []); // the film's mark is not the series'
  const next = core.merge(file, core.fromLampa({}, fav, file, got.hidden, NOW, '', JSON.stringify(file)), JSON.stringify(file), {}, {}, 'ph');
  for (const kind of ['history', 'book', 'marks']) assert.deepStrictEqual(next[kind], file[kind]);
  assert.deepStrictEqual(core.toLampa(next, {}, fav).changed, { viewed: false, fav: false });
}

// Titles of other sources (YummyAnime) are not in the file. They stay where they stood in Lampa's list: put after the file's, Lampa's own
// limit of 100 took them out first, whenever they were watched
{
  const tm = (id) => ({ id, title: 'F' + id, original_title: 'F' + id }), yani = (id) => ({ id, name: 'A' + id, original_name: 'A' + id, source: 'yani' });
  const fav = { card: [yani(901), tm(1), tm(2), yani(902), tm(3), yani(903)], history: [901, 1, 2, 902, 3, 903], book: [], like: [], wath: [] };
  const file = { points: {}, history: [[50, core.array(tm(9))], [40, core.array(tm(1))], [20, core.array(tm(3))]], book: [], like: [], wath: [], marks: {} };
  core.toLampa(file, {}, fav); // 9 played on the TV, 2 taken out there
  assert.deepStrictEqual(fav.history, [9, 901, 1, 902, 3, 903]);
  // the titles around one all gone from the file: after the last one before it that stays; alone, first
  const left = { card: [tm(1), yani(904), tm(2)], history: [1, 904, 2], book: [], like: [], wath: [] }, alone = { card: [yani(905)], history: [905], book: [], like: [], wath: [] };
  core.toLampa({ points: {}, history: [[50, core.array(tm(9))], [40, core.array(tm(1))]], book: [], like: [], wath: [], marks: {} }, {}, left);
  assert.deepStrictEqual(left.history, [9, 1, 904]);
  core.toLampa(file, {}, alone);
  assert.deepStrictEqual(alone.history, [905, 9, 1, 3]);
  console.log('gdrive lists: ok');
}

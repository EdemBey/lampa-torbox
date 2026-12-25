import assert from 'node:assert';
import { read, slice } from './_slice.mjs';

const src = read('torbox-lampa-plugin.js');
const mod = (name, ret) => new Function(slice(src, name) + '\nreturn ' + ret + ';')();

// Audio languages -> DDD's audio_lang (Sources.audio): Russian first, then Ukrainian; none: ''
const audioLangParam = mod('audiolang', 'audioLangParam');
assert.strictEqual(audioLangParam([]), '');
assert.strictEqual(audioLangParam(['UK', 'RU']), 'ru,uk');
assert.strictEqual(audioLangParam(['EN']), '');
assert.strictEqual(audioLangParam(['en', 'ua']), 'uk');

// Stored filters over the defaults
const mergeFilters = mod('mergefilters', 'mergeFilters');
const def = { quality: 'all', tracker: 'all', lang: 'all' };
assert.deepStrictEqual(mergeFilters(def, '{"quality":"FHD"}'), { quality: 'FHD', tracker: 'all', lang: 'all' });
assert.deepStrictEqual(mergeFilters(def, '{"quality":3,"x":"y"}'), def);
assert.throws(() => mergeFilters(def, 'nope'));
assert.throws(() => mergeFilters(def, '[]'));

// File rules
const P = mod('packfiles', 'PackFiles');
const f = (id, name, size, short_name = '') => ({ id, name, size, short_name });
const film = [f(0, 'M/extra.mkv', 1), f(1, 'M/sample.mkv', 9e9), f(2, 'M/a.mkv', 5e9), f(3, 'M/b.mkv', 8e9)];
assert.strictEqual(P.film(film, null, '').id, 3, 'the biggest video, never a sample');
assert.strictEqual(P.film(film, 2, '').id, 2, "Torrentio's index when a video");
assert.strictEqual(P.film(film, 0, '').id, 0, 'the index file, though not the biggest');
assert.strictEqual(P.film(film, 99, '').id, 3);
assert.strictEqual(P.film(film, 3, 'a.mkv').id, 2, 'the exact name wins');
assert.strictEqual(P.film([f(7, 'D/x/long.mkv', 1, 'short.mkv'), f(8, 'D/o.mkv', 9)], null, 'short.mkv').id, 7, 'short_name');
const pack = [f(1, 'S01E02.mkv', 2), f(2, 'S01E01.mkv', 1), f(3, 'S01E01.1080p.mkv', 5), f(4, 'extras/making of.mkv', 1)];
assert.strictEqual(P.episode(pack, 1, 2, '').id, 1);
assert.strictEqual(P.episode(pack, 1, 9, ''), null, 'a pack without the episode: none, never the first file');
assert.strictEqual(P.episode(pack, 1, 9, 'MAKING OF.mkv').id, 4, "Torrentio's file name");
assert.strictEqual(P.episode([f(1, 'whatever.mkv', 1)], 2, 5, '').id, 1, 'a single video plays');
assert.deepStrictEqual(P.playlist(pack, pack[0]).map((e) => [e.season, e.episode, e.file.id]), [[1, 1, 3], [1, 2, 1]], 'episodes only, the bigger of two, in order');
assert.deepStrictEqual(P.playlist(pack, pack[3]), [], 'a current file with no episode: none');
assert.strictEqual(P.heading('Foundation', 3, 5), 'Foundation · S3 E5');
assert.strictEqual(P.heading('Dune', 0, 0), 'Dune');

// Parser rows by season and name
const run = new Function(slice(src, 'parserrows') + '\nreturn { parserWords, parserRowOfThis };')();
const row = (Title, info) => ({ Title, info });
assert.strictEqual(run.parserWords("Amélie & Co's  Show!"), 'amelie and cos show');
assert(run.parserRowOfThis(row('New Girl S02', { seasons: [2] }), ['New Girl'], 2));
assert(!run.parserRowOfThis(row('New Girl S03', { seasons: [3] }), ['New Girl'], 2), 'another season');
assert(run.parserRowOfThis(row('x', { seasons: [] }), [], 2), 'no seasons said: kept');
assert(!run.parserRowOfThis(row('Новенькая 2019', {}), ['New Girl', 'Новая девчонка'], 0), 'another name');
assert(run.parserRowOfThis(row('Какая-то раздача', { originalname: 'New.Girl' }), ['new girl'], 0), 'the original name counts');
assert(run.parserRowOfThis(row('anything', {}), [], 0), 'no names: every row');

// Comet/Torrentio rows: the real tracker, non-video filename dropped
const R = mod('comet', 'StreamsRows');
assert.strictEqual(R.trackerOf('Name\n👤 12 💾 4.5 GB ⚙️ ThePirateBay\n🇬🇧'), 'ThePirateBay');
assert.strictEqual(R.trackerOf('Name\n👤 12 💾 4.5 GB'), '');
assert.strictEqual(R.tagText({ name: 'Torrentio\n4k' }, 'T', 'f.mkv'), 'Torrentio\n4k T f.mkv');
const [c] = R.cometStreams([{ name: 'c', description: '📄 Rel\n💾 1.0 GB 🔎 X', behaviorHints: { filename: 'Rel.Title.1080p' } }]);
assert.strictEqual(c.behaviorHints.filename, undefined);
const [d] = R.cometStreams([{ name: 'c', description: '📄 Rel\n💾 1.0 GB 🔎 X', behaviorHints: { filename: 'Rel.mkv' } }]);
assert.strictEqual(d.behaviorHints.filename, 'Rel.mkv');

// Pack file picker, as TorBoxRows.matchEpisode: the most specific pattern across all files; "Season 2" is not episode 2;
// "02.mkv" is episode 2, "020" and "02.5" are not
const idOf = (names, s, e) => {
  const r = P.episode(names.map((n, i) => f(i + 1, n, 1)), s, e, '');
  return r && r.id;
};
const anime = ['[G] Show Season 2 - 01.mkv', '[G] Show Season 2 - 02.mkv', '[G] Show Season 2 - 03.mkv'];
assert.strictEqual(idOf(anime, 2, 2), 2, 'the 2 of Season 2 is not the episode');
assert.strictEqual(idOf(anime, 2, 1), 1);
assert.strictEqual(idOf(['Show - 01.mkv', 'Show - 02.mkv'], 1, 2), 2, 'a number before the extension');
assert.strictEqual(idOf(['Show - 020.mkv', 'Show - 02.5.mkv', 'Show - 02.mkv'], 1, 2), 3, 'not 020, not 02.5');
assert.strictEqual(idOf(['Show - 02 - extra.mkv', 'Show.S01E02.mkv'], 1, 2), 2, 'SxxEyy beats a bare number');
assert.strictEqual(idOf(['[Grp] Show - 02 [1080p].mkv', 'Extras/NCOP 02.mkv'], 1, 2), 1, 'the episode, not the opening');
assert.strictEqual(idOf(['[E] Slime 2nd Season - 01 [1080p].mkv', '[E] Slime 2nd Season - 02 [1080p].mkv'], 2, 2), 2, 'the episode after a season word and a dash');
assert.strictEqual(idOf(['[G] Show - 01v2.mkv', '[G] Show - 02v2.mkv'], 1, 2), 2, 'a v2 re-release');
// the file's own folder names its season: another season's 02 is not this one's (TorBoxRows.folderSeason)
const seasons = ['Show/Season 1/02.mkv', 'Show/Season 2/02.mkv'];
assert.strictEqual(idOf(seasons, 2, 2), 2, "Season 2's folder");
assert.strictEqual(idOf(seasons, 1, 2), 1);
assert.strictEqual(idOf(seasons, 3, 2), null, 'no folder of season 3');
assert.strictEqual(idOf(['Show/S01/02.mkv', 'Show/2 сезон/02.mkv'], 2, 2), 2);
assert.strictEqual(idOf(['Show.S01-S03/02.mkv'], 2, 2), 1, 'a folder of several seasons names none');
assert.strictEqual(idOf(['Show.S01-04/Show.S03E04.mkv', 'Show.S01-04/Show.S03E05.mkv'], 3, 5), 2, 'one root folder filters nothing');
assert.strictEqual(idOf(['Show S2/Show S2 - 01.mkv', 'Show S2/Show S2 - 02.mkv'], 1, 2), 2, 'a sequel the card numbers as season 1');

// Functions of the plugin's search, run on their own with stubs
const fn = (name) => {
  const m = new RegExp('^( *)(?:async )?function ' + name + '\\(', 'm').exec(src);
  assert(m, name);
  const end = src.indexOf('\n' + m[1] + '}\n', m.index);
  return src.slice(m.index, end + m[1].length + 2);
};
const noMap = new Map();
const kitsuStub = { path: new Function(slice(src, 'kitsu') + '\nreturn Kitsu;')().path };
const paths = new Function('kitsuOf', 'malOf', 'Kitsu', fn('torrentioPaths') + '\nreturn torrentioPaths;')(async () => 0, () => '', kitsuStub);
const series = { imdb_id: 'tt1', first_air_date: '2020' };
assert.deepStrictEqual(await paths({ ...series, season_number: 2, episode_number: 0 }), ['series/tt1:2:0'], 'a special is asked as episode 0');
assert.deepStrictEqual(await paths({ ...series, season_number: 2, episode_number: 5 }), ['series/tt1:2:5']);
assert.deepStrictEqual(await paths({ ...series, season_number: 2 }), ['series/tt1:2:1'], 'no episode: 1');
assert.deepStrictEqual(await paths(series), ['series/tt1:1:1']);
assert.strictEqual(kitsuStub.path(7, true, 0), 'series/kitsu:7:0');
assert.strictEqual(kitsuStub.path(7, true, null), 'series/kitsu:7:1');

// Torrentio's kept list: only a typed search reads it, only a Torrentio that answered writes it
const search = (tio) => {
  let calls = 0;
  const run = new Function(
    'searchTorrentio', 'searchComet', 'searchParsers', 'Store', 'Picks', 'kpOf', 'Lampa', 'LOG', 'StreamsRows', 'translate',
    fn('searchPublicTrackers') + '\nreturn searchPublicTrackers;'
  )(
    async () => { calls++; return tio(); },
    async () => new Map(),
    async () => ({ entriesByHash: new Map([['p', { _origin: 'parser' }]]), diagnostics: [] }),
    { get: () => 'off' }, {}, () => '', { Noty: { show() {} } }, () => {},
    { merge: (a) => a, dedupe: (m) => m }, (k) => k
  );
  return { run, calls: () => calls };
};
const ok = () => new Map([['t', { _origin: 'torrentio' }]]);
{
  const kept = {};
  const s = search(() => { throw new Error('timeout'); });
  await s.run({}, null, { kept }).catch(() => {});
  assert.strictEqual(kept.tio, undefined, 'a failed Torrentio is not kept');
  const ctl = new AbortController();
  ctl.abort();
  await search(ok).run({}, ctl.signal, { kept }).catch(() => {});
  assert.strictEqual(kept.tio, undefined, 'an aborted search keeps nothing');
}
{
  const kept = {};
  const s = search(ok);
  await s.run({}, null, { kept });
  assert(kept.tio instanceof Map && kept.tio.size === 1, 'an answer is kept');
  await s.run({}, null, { kept });
  assert.strictEqual(s.calls(), 2, 'a search without typed text asks Torrentio again, Refresh too');
  const r = await s.run({}, null, { kept, asked: 'other text' });
  assert.strictEqual(s.calls(), 2, 'a typed search reuses the kept list');
  assert(r.entriesByHash.has('t'));
}

// a release that says it has no such episode is not listed
for (const t of ['Тяжёлый люкс (1 сезон) [+6 серия] [Оригинал] [1080p]', 'Люкс / 1 сезон / Серии: 1-6 из 8', 'Люкс (1-6 из 8) WEBRip', 'Luxury.S01E01-06.1080p', 'Luxury.S01E05.1080p', 'Luxury S01E01 - E06'])
  assert(P.lacksEpisode(t, 7), t);
for (const t of ['Тяжелый люкс 1 сезон (1-7 из 8) (2026) WEBRip', 'Luxury.S01.1080p', 'Luxury S01E07 1080p', 'Luxury.S01E01-E08', 'Люкс 1-3 из 3 сезонов', 'Luxury 2026 1-2160p', 'Аниме [13-24 из 24]',
  'S01E01-S02E06', 'S01E06.E07', 'S01E06+E07', 'S01E06+07', 'S01E06 & 07', 'S01E07 - 3 Days Later', 'S01E07 - 5.1', 'Сезоны: 1-3 из 5', 'Seasons 1-3 of 5',
  'DVD 1-4 из 4', 'Disc 1-3 of 3', 'Все серии 1-3 сезон', '8 серий + 2 серии бонус', 'все серии + 1 серия спешл', 'S01E08 [1-8 из 10]'])
  assert(!P.lacksEpisode(t, 7), t);

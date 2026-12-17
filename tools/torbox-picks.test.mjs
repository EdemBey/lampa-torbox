import assert from 'node:assert';
import { read, slice } from './_slice.mjs';

const src = read('torbox-lampa-plugin.js');
const { Picks, ReleaseRun } = new Function(slice(src, 'picks') + slice(src, 'release') + '\nreturn { Picks, ReleaseRun };')();
const NextAired = new Function(slice(src, 'nextaired') + '\nreturn NextAired;')();

// ▶ Play: the biggest cached release in the wanted languages, never a disc (LampaX Sources.best)
const row = (o) => ({ cached: true, size: 1e9, raw_title: 'Dune.2021.1080p', filename: '', audio_langs: ['RU'], ...o });
const items = [
  row({ size: 80e9, raw_title: 'Dune 2021 Blu-ray Disc BDMV' }),
  row({ size: 60e9, cached: false }),
  row({ size: 30e9, audio_langs: ['EN'] }),
  row({ size: 20e9, raw_title: 'Dune REMUX', audio_langs: ['RU', 'EN'] }),
  row({ size: 10e9 }),
  row({ size: 20e9, raw_title: 'Dune second of equal size' }),
];
assert.strictEqual(Picks.best(items, ['RU']).raw_title, 'Dune REMUX', 'biggest cached, no disc, no uncached, the first of equals');
assert.strictEqual(Picks.best(items, ['EN']).size, 30e9);
assert.strictEqual(Picks.best(items, []).size, 30e9, 'no language wanted: any');
assert.strictEqual(Picks.best(items, ['ru']).size, 20e9, 'codes in any case');
assert.strictEqual(Picks.best(items, ['DE']), null, 'nothing in the language');
assert.strictEqual(Picks.best([], []), null);
// a guessed language (soft): tagged match, then untagged, then any; never nothing while something is cached
const plain = [row({ size: 5e9, audio_langs: [], raw_title: 'Movie.2160p.WEB-DL.DDP5.1-FLUX' }), row({ size: 9e9, audio_langs: ['RU'] })];
assert.strictEqual(Picks.best(plain, ['EN'], 0, true).size, 5e9, 'untagged beats a tagged other language');
assert.strictEqual(Picks.best(plain, ['RU'], 0, true).size, 9e9, 'tagged match first');
assert.strictEqual(Picks.best([plain[1]], ['EN'], 0, true).size, 9e9, 'then any');
assert.strictEqual(Picks.best(plain, ['EN']), null, 'a set list stays strict');
assert.strictEqual(Picks.best(items, ['RU'], 40e9).size, 20e9, 'under the ceiling when there is something under it');
assert.strictEqual(Picks.best([row({ size: 80e9 })], ['RU'], 40e9).size, 80e9, 'the ceiling gives way when nothing is under it');
assert.deepStrictEqual([Picks.defaultLangs('ru'), Picks.defaultLangs('uk'), Picks.defaultLangs('en'), Picks.defaultLangs('')], [['RU'], ['UK', 'RU'], ['EN'], ['EN']]);
assert(Picks.isDisc('Movie Complete UHD Blu-ray', 70e9, ''));
assert(!Picks.isDisc('Movie Complete UHD Blu-ray', 70e9, 'movie.mkv'), 'a video file name is no disc');
assert(Picks.isDisc('Movie 2160p Blu-ray HEVC', 40e9, '') && !Picks.isDisc('Movie 2160p Blu-ray HEVC REMUX', 40e9, ''));

// the Search sheet's rows (ParserQueryTest)
const q = (...a) => Picks.offered(...a).map((o) => o.query);
assert.deepStrictEqual(q('tt15239678', 4540126, 'Дюна: Часть вторая', 'Dune: Part Two', '2024'), ['tt15239678', 'kp4540126', 'Дюна: Часть вторая 2024', 'Dune: Part Two 2024']);
assert.deepStrictEqual(q('', 0, 'Одесса', '', '2026'), ['Одесса 2026']);
assert.deepStrictEqual(q('kitsu:1:1', 0, 'OVA', '', ''), ['OVA'], "an OVA's Kitsu id is no IMDb id");
assert.deepStrictEqual(q('', 0, 'Dune', 'dune', '2021'), ['Dune 2021']);
assert.deepStrictEqual(q(null, 0, null, null, null), []);
assert.deepStrictEqual(Picks.autoOrder('tt1', 4540126, Picks.cis(['RU'], 'ru')), ['kp', 'imdb', 'names']);
assert.deepStrictEqual(Picks.autoOrder('tt1', 301, Picks.cis(['US'], 'en')), ['imdb', 'names']);
assert.deepStrictEqual(Picks.autoOrder('tt1', 0, true), ['imdb', 'names']);
assert.deepStrictEqual(Picks.autoOrder('', 5, true), ['kp', 'names']);
assert(Picks.cis([], 'uk') && !Picks.cis([], 'en') && !Picks.cis(null, null));
assert(!Picks.cis(['US', 'FR'], 'ru'), 'countries win over the language');
assert(Picks.cis(['US', 'kz'], 'en'));

// a release's other episodes (TorBoxRowsTest.testSameRelease / testNextOfRelease / testSideEnds / testCachedRun)
const e9 = '[Cytox] The Apothecary Diaries S03E09 1080p CR WEBRip Dual-Audio DDP 2.0 x265 | Kusuriya no Hitorigoto 3rd Season';
assert.strictEqual(ReleaseRun.of(e9), ReleaseRun.of(e9.replace('S03E09', 'S03E10')));
assert.notStrictEqual(ReleaseRun.of(e9), ReleaseRun.of(e9.replace('S03E09', 'S04E10')), 'another season');
assert.notStrictEqual(ReleaseRun.of(e9), ReleaseRun.of(e9.replace('Cytox', 'AnoZu')), 'another group');
assert.notStrictEqual(ReleaseRun.of(e9), ReleaseRun.of(e9.replace('x265', 'H.264')), 'another encode');
assert.strictEqual(ReleaseRun.of('Show S01 1080p'), '', 'no episode named: nothing to follow');
assert.strictEqual(
  ReleaseRun.of('The.Apothecary.Diaries.S03E09.Problems.Accumulate.1080p.CR.WEB-DL.JPN.AAC2.0.H.264.MSubs-ToonsHub'),
  ReleaseRun.of('The.Apothecary.Diaries.S03E10.A.New.Name.1080p.CR.WEB-DL.JPN.AAC2.0.H.264.MSubs-ToonsHub'),
  "an episode's own title between the number and the resolution is not the release"
);
assert.strictEqual(ReleaseRun.of(e9 + '\n👤 12 💾 1.2 GB ⚙️ NyaaSi'), ReleaseRun.of(e9.replace('S03E09', 'S03E10') + '\n👤 3 💾 1.4 GB ⚙️ nekoBT'), "Torrentio's stats line is no part of the name");
const t = '[Cytox] The Apothecary Diaries S03E09 1080p x265';
const rows = [
  { InfoHash: 'b', Title: '[AnoZu] The Apothecary Diaries S03E10 1080p x265', Seeders: 900 },
  { InfoHash: 'a', Title: '[Cytox] The Apothecary Diaries S03E10 1080p x265', Seeders: 300 },
  { InfoHash: '3', Title: '[Cytox] The Apothecary Diaries S03E10 1080p x265', Seeders: 999 },
];
assert.strictEqual(ReleaseRun.same(rows, t).InfoHash, '3', 'same release, the most seeded, on any tracker');
assert.strictEqual(ReleaseRun.same(rows.slice(0, 1), t), null);
assert.strictEqual(ReleaseRun.same(rows, 'Show S01 1080p'), null);

const k = (n) => ({ episode: n, hash: String(n).repeat(40).slice(0, 40) });
const A = 'a'.repeat(40);
// E5 chosen: before it E4, E3 have the release, E2 has not; after it E6 has, E7 is its own torrent again
const at = async (n) => (n === 2 || n === 8 ? null : n === 7 ? { episode: 7, hash: A.toUpperCase() } : k(n));
assert.deepStrictEqual((await ReleaseRun.side(ReleaseRun.before(5), at, A)).map((x) => x.episode), [4, 3]);
assert.deepStrictEqual((await ReleaseRun.side(ReleaseRun.after(5, 9), at, A)).map((x) => x.episode), [6], 'the chosen hash ends a side');
assert.deepStrictEqual(ReleaseRun.after(9, 9), []);
assert.deepStrictEqual(ReleaseRun.before(1), []);
assert.deepStrictEqual(ReleaseRun.before(4), [3, 2, 1]);
const next = (e) => (e < 9 ? { season: 3, episode: e + 1 } : { season: 4, episode: 1 });
assert.strictEqual(ReleaseRun.lastAired(3, 4, next), 9);
assert.strictEqual(ReleaseRun.lastAired(3, 9, next), 9, "the season's end, not the next season's");
assert.strictEqual(ReleaseRun.lastAired(3, 9, () => null), 9);
// with the card's own seasons: aired to S1E6 of 10
assert.strictEqual(ReleaseRun.lastAired(1, 2, (e) => NextAired.after([{ season: 1, episodes: 10 }], { season_number: 1, episode_number: 6 }, 1, e)), 6);
const side = [k(4), k(3), k(2)];
assert.deepStrictEqual(ReleaseRun.cachedRun(side, new Set([k(4).hash, k(2).hash])).map((x) => x.episode), [4], 'E3 uncached ends it before E2');
assert.deepStrictEqual(ReleaseRun.cachedRun(side, null), [], 'TorBox did not say: no list');

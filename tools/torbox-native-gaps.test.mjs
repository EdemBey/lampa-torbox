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

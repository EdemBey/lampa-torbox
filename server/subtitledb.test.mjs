import assert from 'node:assert/strict';
import { subtitleDbTarget, normalizeSubtitleDb, handleSubtitleDb, subtitleDbResult, pickTitle } from './subtitledb.mjs';

const tv = subtitleDbTarget({ tmdb_id: '1396', type: 'tv', season_number: '2', episode_number: '3', languages: 'ru,en', limit: '20' });
assert.equal(tv.toString(), 'https://api.thesubtitledb.org/v1/by-tmdb/tv/1396/season/2/episode/3?lang=ru%2Cen&limit=20&client=lampax%2F0.3');
const movie = subtitleDbTarget({ tmdb_id: '603', type: 'movie', languages: 'en' });
assert.equal(movie.toString(), 'https://api.thesubtitledb.org/v1/by-tmdb/movie/603?lang=en&client=lampax%2F0.3');
assert.equal(subtitleDbTarget({ title: 'The Matrix' }), null);
assert.equal(subtitleDbTarget({ tmdb_id: 1396, imdb_id: 'tt0903747', season_number: 2, episode_number: 3 }).pathname, '/v1/by-tmdb/tv/1396/season/2/episode/3');
assert.equal(subtitleDbTarget({ imdb_id: 'tt0903747', season_number: 2, episode_number: 3 }), null);
const bundle = {
  title: { subtitle_languages: { zh: 12, zt: 6, pb: 53, pt: 48, ja: 4 } },
  subtitles: { total: 33, items: [{ id: 1, language: 'zt' }] },
};
assert.deepEqual(subtitleDbResult(bundle, {}).languages, { 'zh-cn': 12, 'zh-tw': 6, 'pt-br': 53, 'pt-pt': 48, ja: 4 });
const episode = subtitleDbResult(bundle, { season_number: 2, episode_number: 3 });
assert.deepEqual(episode.languages, {});
assert.equal(episode.total, 33);
assert.equal(episode.items[0].language, 'zh-tw');

const rows = normalizeSubtitleDb({ subtitles: { items: [
  { id: 10, language: 'ru', format: 'srt', release_name: 'Release', hearing_impaired: false, download_url: 'https://api.thesubtitledb.org/get/10' },
  { id: 11, language: 'en', format: 'ass', release_name: 'English', cues: 3 },
  { id: 12, language: 'ru', format: 'sub', release_name: 'MicroDVD' },
] } });
assert.equal(rows.length, 2);
assert.equal(rows[0].fileId, 10);
assert.equal(rows[1].via, 'subtitledb');
assert.equal(rows[1].format, 'ass');

let status = 0;
const res = { writeHead(code) { status = code; }, end() {} };
assert.equal(await handleSubtitleDb({ method: 'GET' }, res, new URL('http://x/subtitles/status')), true);
assert.equal(status, 200);
const metas = [{ imdb_id: 'tt1', name: 'The Matrix Reloaded', releaseInfo: '2003' }, { imdb_id: 'tt2', name: 'The Matrix', releaseInfo: '1999' }];
assert.equal(pickTitle(metas, 'the matrix', '1999').imdb_id, 'tt2');
assert.equal(pickTitle(metas, 'Матрица', '2003').imdb_id, 'tt1');
assert.equal(pickTitle(metas, 'Волк', '1999'), null);
assert.equal(pickTitle(metas, 'The Matrix', '').imdb_id, 'tt2');
assert.equal(pickTitle(metas, 'Matrix', ''), null);
assert.equal(pickTitle(metas, 'The Matrix', '1950'), null);
// a typed, unfinished name takes the first of the list
assert.equal(pickTitle(metas, 'matri', '', '1').imdb_id, 'tt1');
assert.equal(pickTitle(metas, 'matri', '1950', '1'), null);
console.log('subtitledb: ok');

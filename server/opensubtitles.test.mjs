import assert from 'node:assert/strict';
import { subtitlesTarget, normalizeSubtitleResults, safeDownloadUrl, toWebVtt, handleOpenSubtitles } from './opensubtitles.mjs';

const q = subtitlesTarget('?languages=en,ru&imdb_id=tt1234567&season_number=2&episode_number=3&limit=10&evil=x');
assert.equal(q.toString(), 'https://api.opensubtitles.com/api/v1/subtitles?languages=en%2Cru&imdb_id=1234567&season_number=2&episode_number=3&limit=10');
assert.equal(subtitlesTarget('?foo=bar'), null);
assert.equal(subtitlesTarget('?imdb_id=bad'), null);

const raw = {
  data: [
    { attributes: { language: 'en', release: 'English Release', download_count: 4, files: [{ file_id: 41, file_name: 'en.srt' }] } },
    { attributes: { language: 'ru', release: 'Full RU', download_count: 2, files: [{ file_id: 42, file_name: 'ru.srt' }] } },
    { attributes: { language: 'ru', release: 'Forced RU', foreign_parts_only: true, download_count: 1, files: [{ file_id: 43, file_name: 'forced.srt' }] } },
    { attributes: { language: 'ru', release: 'No file' } },
  ],
};
const normalized = normalizeSubtitleResults(raw, { languages: 'ru,en', limit: 6 });
assert.deepEqual(normalized.map((x) => x.fileId), [43, 42, 41]);
assert.equal(normalized[0].forced, true);
assert.equal(normalized[0].language, 'ru');
assert.equal(normalized[2].label, 'English Release');

assert.equal(safeDownloadUrl('https://dl.opensubtitles.com/file/abc').hostname, 'dl.opensubtitles.com');
assert.equal(safeDownloadUrl('http://dl.opensubtitles.com/file/abc'), null);
assert.equal(safeDownloadUrl('https://evil.example/file'), null);

const vtt = toWebVtt('1\r\n00:00:01,200 --> 00:00:03,400\r\nHello\r\nworld\r\n\r\n2\r\n00:00:04,000 --> 00:00:05,000\r\nBye');
assert.match(vtt, /^WEBVTT\n\n00:00:01\.200 --> 00:00:03\.400\nHello\nworld\n\n00:00:04\.000 --> 00:00:05\.000\nBye/);
assert.match(toWebVtt('WEBVTT\n\n00:00:01,000 --> 00:00:02,000\nHi'), /00:00:01\.000 --> 00:00:02\.000/);

const ass = String.raw`Dialogue: 0,0:00:02.00,0:00:03.40,Default,,0,0,0,,New York\NNext\hstop`;
assert.match(toWebVtt(ass), /New York\nNext stop/);

const old = process.env.OPENSUBTITLES_API_KEY;
delete process.env.OPENSUBTITLES_API_KEY;
let status = 0;
const res = { writeHead(code) { status = code; }, end() {} };
assert.equal(await handleOpenSubtitles({ method: 'GET' }, res, new URL('http://x/opensubtitles/status')), true);
assert.equal(status, 200);
assert.equal(await handleOpenSubtitles({ method: 'GET' }, res, new URL('http://x/opensubtitles/search?query=test')), true);
assert.equal(status, 503);
// through the tunnel the owner's key is not used
process.env.OPENSUBTITLES_API_KEY = 'k';
for (const headers of [{ 'cf-connecting-ip': '1.2.3.4' }, { 'x-forwarded-proto': 'https' }]) {
  await handleOpenSubtitles({ method: 'GET', headers }, res, new URL('http://x/opensubtitles/download.vtt?file_id=1'));
  assert.equal(status, 503);
}
let answer;
const status2 = (headers) => handleOpenSubtitles({ method: 'GET', headers }, { writeHead() {}, end(b) { answer = JSON.parse(b); } }, new URL('http://x/opensubtitles/status'));
await status2({ 'cf-connecting-ip': '1.2.3.4' });
assert.equal(answer.enabled, false);
await status2({});
assert.equal(answer.enabled, true);
if (old === undefined) delete process.env.OPENSUBTITLES_API_KEY; else process.env.OPENSUBTITLES_API_KEY = old;
console.log('opensubtitles: ok');

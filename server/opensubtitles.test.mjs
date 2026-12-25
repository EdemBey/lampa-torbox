import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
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
// a title alone: a special is looked for inside its show, and rows that do not name what was asked are dropped
const realFetch = globalThis.fetch;
const asked = [];
const release = (id, name) => ({ attributes: { language: 'en', release: name, files: [{ file_id: id }] } });
globalThis.fetch = async (input) => {
  const u = new URL(input);
  asked.push(u);
  if (u.hostname === 'v3-cinemeta.strem.io') return new Response(JSON.stringify({ metas: [{ imdb_id: 'tt13293588', name: 'Mushoku Tensei: Jobless Reincarnation' }] }));
  const data = u.searchParams.get('parent_imdb_id')
    ? [release(1, 'Mushoku Tensei S01E24 - Eris the Goblin Slayer'), release(2, 'Mushoku Tensei Isekai Ittara Honki Dasu - 01')]
    : [release(3, 'This Is Spinal Tap'), release(4, 'Alien.Romulus.2024'), release(5, 'Toy Story 1995'), release(6, 'Toy Story 3'), release(7, 'Ocean\'s Eleven')];
  return new Response(JSON.stringify({ data }));
};
const find = async (query) => {
  await handleOpenSubtitles({ method: 'GET', headers: {} }, { writeHead() {}, end(b) { answer = JSON.parse(b); } }, new URL('http://x/opensubtitles/search?languages=en&query=' + encodeURIComponent(query)));
  return answer.items.map((x) => x.fileId);
};
assert.deepEqual(await find('Mushoku Tensei: Isekai Ittara Honki Dasu - Eris no Goblin Toubatsu'), [1]);
assert.equal(asked.at(-1).searchParams.get('parent_imdb_id'), '13293588');
assert.deepEqual(await find('Alien: Romulus'), [4]);
assert.deepEqual(await find('Volk'), []);
assert.deepEqual(await find('Toy Story 3'), [6]);
assert.deepEqual(await find('Oceans Eleven'), [7]);
// a film with a colon is found by its title and never looked for inside a show
asked.length = 0;
assert.deepEqual(await find('Alien: Romulus'), [4]);
assert.equal(asked.length, 1);
globalThis.fetch = realFetch;
// a key typed in Lampa: checked, kept on the server, taken from the home network only
const dir = mkdtempSync(path.join(tmpdir(), 'os-'));
process.env.ALLOHA_STATE = path.join(dir, 'alloha_token');
globalThis.fetch = async (input, o) => new Response('{}', { status: o.headers['Api-Key'].startsWith('good') ? 200 : 403 });
const post = async (key, headers = { host: 'x' }, ip = '::ffff:192.168.1.7') => {
  let code;
  const req = Object.assign(Readable.from([Buffer.from(JSON.stringify({ key }))]), { method: 'POST', headers, socket: { remoteAddress: ip } });
  await handleOpenSubtitles(req, { writeHead(c) { code = c; }, end() {} }, new URL('http://x/opensubtitles/key'));
  return code;
};
assert.equal(await post('good0123456789abcdef'), 200);
assert.equal(readFileSync(path.join(dir, 'opensubtitles_key'), 'utf8'), 'good0123456789abcdef');
assert.equal(await post('wrong0123456789abcdef'), 400);
assert.equal(await post('good\r\nX-Injected: 1'), 400);
assert.equal(await post('good0123456789abcdef', { host: 'x', origin: 'http://evil.example' }), 403);
assert.equal(await post('good0123456789abcdef', { host: 'x', 'cf-connecting-ip': '1.2.3.4' }), 403);
assert.equal(await post('good0123456789abcdef', { host: 'x' }, '8.8.8.8'), 403);
assert.equal(await post('good0123456789abcdef', { host: 'evil.example:8790', origin: 'http://evil.example:8790' }), 403);
assert.equal(await post('good0123456789abcdef', { host: '192.168.1.50:8790', origin: 'http://192.168.1.50:8790' }), 200);
assert.equal(readFileSync(path.join(dir, 'opensubtitles_key'), 'utf8'), 'good0123456789abcdef');
assert.equal(await post(''), 200);
assert.equal(existsSync(path.join(dir, 'opensubtitles_key')), false);
rmSync(dir, { recursive: true });
delete process.env.ALLOHA_STATE;
globalThis.fetch = realFetch;
if (old === undefined) delete process.env.OPENSUBTITLES_API_KEY; else process.env.OPENSUBTITLES_API_KEY = old;
console.log('opensubtitles: ok');

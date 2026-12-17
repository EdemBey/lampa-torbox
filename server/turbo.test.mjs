import assert from 'node:assert';
import { Readable } from 'node:stream';
import { decodePlaylist, browserCookie, isCdnHost, masterPlaylist, dddVoiceovers, cdnProxyUrl, proxyPlaylist, handleTurbo } from './turbo.mjs';

// Build a PlayerJS-style blob: junk prefix + base64 JSON with "//" + btoa("c/c/c") markers spliced in.
const cfg = { lang: 'en', file: [{ title: 'Season 1', folder: [{ title: 'Episode 1', folder: [{ title: '(RU) DUB', file: '[720p]https://cdn-x.obrut.show/stream/a,[Auto]https://cdn-x.obrut.show/stream/b' }] }] }] };
const b64 = Buffer.from(JSON.stringify(cfg)).toString('base64');
const marks = ['t', 'b', 'r'].map((c) => '//' + Buffer.from(c + '/' + c + '/' + c).toString('base64'));
const spliced = b64.slice(0, 20) + marks[0] + b64.slice(20, 50) + marks[1] + b64.slice(50, 90) + marks[2] + b64.slice(90);
const html = `<script>new Player("H2wqmz4r3rISXWjHIMxh9cH89lMKhZJJBemTlYNNruYYezRhPCl3UceA9oDXGZAjxfZXFJKd5${spliced}");</script>`;

assert.deepEqual(decodePlaylist(html), cfg);
assert.equal(decodePlaylist('<html>verify</html>'), null);
console.log('turbo decode OK');

// browserCookie
const c1 = browserCookie('__Host-x=1; Path=/; Secure; SameSite=Lax; Domain=.obrut.show', false);
assert.ok(/(^|;)\s*Secure\b/i.test(c1), 'keeps Secure');
assert.ok(/SameSite=Lax/i.test(c1), 'keeps SameSite=Lax');
assert.ok(!/Domain=/i.test(c1), 'no Domain');
const c2 = browserCookie('a=1; Path=/; SameSite=Lax', true);
assert.ok(/SameSite=None/i.test(c2), 'SameSite=None');
assert.ok(/(^|;)\s*Secure\b/i.test(c2), 'Secure');
assert.ok(!/Lax/i.test(c2), 'not Lax');
console.log('turbo browserCookie OK');

// CDN host check for the redirect hop
assert.ok(isCdnHost('lucky.z.superdupercdn.com') && !isCdnHost('superdupercdn.com.evil.com'));
console.log('turbo isCdnHost OK');

// masterPlaylist
const B = 'https://lucky.z.superdupercdn.com/tvseries/abc/sig:2026/';
const master = masterPlaylist({ base: B, tracks: [{ n: 1, name: 'TVShows' }, { n: 3, name: 'Original "x"' }], def: 3, qualities: [720, 1080], audioQ: 240 });
assert.equal(master, [
  '#EXTM3U',
  '#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="aud",NAME="TVShows",DEFAULT=NO,AUTOSELECT=YES,URI="' + B + '240.mp4:hls:manifest-v1-a1.m3u8"',
  '#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="aud",NAME="Original  x",DEFAULT=YES,AUTOSELECT=YES,URI="' + B + '240.mp4:hls:manifest-v1-a3.m3u8"',
  '#EXT-X-STREAM-INF:BANDWIDTH=2892000,RESOLUTION=1280x720,AUDIO="aud"',
  B + '720.mp4:hls:manifest-v1.m3u8',
  '#EXT-X-STREAM-INF:BANDWIDTH=5592000,RESOLUTION=1920x1080,AUDIO="aud"',
  B + '1080.mp4:hls:manifest-v1.m3u8',
].join('\n') + '\n');
assert.equal(masterPlaylist({ base: B, tracks: [{ n: 1, name: 'TVShows' }, { n: 3, name: 'Original "x"' }], def: 3, qualities: [720, 999, 1080], audioQ: 240 }), master, 'unknown quality skipped');
console.log('turbo master OK');

// dddVoiceovers
const V = [
  { title: 'Voice A', file: '[480p]https://cdn-x.obrut.show/stream/a1,[1080p]https://cdn-x.obrut.show/stream/a2,[Auto]https://cdn-x.obrut.show/stream/a3' },
  { title: 'Voice B', file: '[1080p]https://cdn-x.obrut.show/stream/b2,[720p]https://cdn-x.obrut.show/stream/b1,[Auto]https://cdn-x.obrut.show/stream/b3' },
];
const BASE = 'https://helper.example';
const TAIL = '&e=' + encodeURIComponent('https://obrut.show/embed/x') + '&s=0&ep=3';
const U = 'https://cdn-x.obrut.show/stream/b1';
const dv = dddVoiceovers({ voices: V, u: U, base: BASE, tail: TAIL }).voiceovers;
assert.equal(dv.length, 2);
assert.equal(dv[0].selected, false);
assert.equal(dv[1].selected, true);
assert.equal(dv[1].url, BASE + '/turbo/stream.m3u8?u=' + encodeURIComponent('https://cdn-x.obrut.show/stream/b3') + TAIL);
assert.deepEqual(dv[1].qualities.map((q) => q.name), ['1080p', '720p']);
assert.equal(dv[1].qualities[1].url, BASE + '/turbo/stream.m3u8?u=' + encodeURIComponent(U) + TAIL);
assert.ok(dv.every((v) => v.url.endsWith(TAIL) && v.qualities.every((q) => q.url.endsWith(TAIL))));
const dvNone = dddVoiceovers({ voices: V, u: 'https://nope', base: BASE, tail: TAIL }).voiceovers;
assert.deepEqual(dvNone.map((v) => v.selected), [true, false]);
// Two voices of one name (Goliath S3 "TVShows") stay two, the later one numbered.
const dvSame = dddVoiceovers({ voices: [{ title: 'TVShows', file: '[720p]https://cdn-x.obrut.show/en' }, { title: 'TVShows', file: '[720p]https://cdn-x.obrut.show/ru' }], u: 'https://cdn-x.obrut.show/ru', base: BASE, tail: TAIL }).voiceovers;
assert.deepEqual(dvSame.map((v) => [v.id, v.selected]), [['TVShows', false], ['TVShows 2', true]]);
console.log('turbo voiceovers OK');

// cdnProxyUrl
const PL = 'https://lucky.z.superdupercdn.com/t/h/s:1/hls-v1-a3.m3u8';
const PB = 'https://helper.example';
assert.equal(cdnProxyUrl('https://lucky.z.superdupercdn.com/t/h/s:1/hls-v1-a3.m3u8?x=1', PB), PB + '/turbo/cdn/lucky.z.superdupercdn.com/t/h/s:1/hls-v1-a3.m3u8?x=1');
console.log('turbo cdnProxyUrl OK');

// proxyPlaylist
const PP_IN = '#EXTM3U\n#EXT-X-MAP:URI="init.mp4"\n#EXTINF:4,\n./seg1.ts\nhttps://other.example/x.m3u8\nhttps://lucky.z.superdupercdn.com/t/h/s:1/seg2.ts\n';
const PP_OUT = '#EXTM3U\n#EXT-X-MAP:URI="' + PB + '/turbo/cdn/lucky.z.superdupercdn.com/t/h/s:1/init.mp4"\n#EXTINF:4,\n' + PB + '/turbo/cdn/lucky.z.superdupercdn.com/t/h/s:1/seg1.ts\nhttps://other.example/x.m3u8\n' + PB + '/turbo/cdn/lucky.z.superdupercdn.com/t/h/s:1/seg2.ts\n';
assert.equal(proxyPlaylist(PP_IN, PL, PB), PP_OUT);
console.log('turbo proxyPlaylist OK');

// proxyPlaylist with a colon path + query
const PP2_IN = '1080.mp4:hls:manifest-v1-a3.m3u8?t=1\n';
const PP2_OUT = PB + '/turbo/cdn/lucky.z.superdupercdn.com/t/h/s:1/1080.mp4:hls:manifest-v1-a3.m3u8?t=1\n';
assert.equal(proxyPlaylist(PP2_IN, PL, PB), PP2_OUT);
console.log('turbo proxyPlaylist colon OK');

// handleTurbo signature helpers
function fakeRes() {
  const r = { statusCode: null, headers: null, body: '', headersSent: false, writableEnded: false };
  r.writeHead = (status, headers) => { r.statusCode = status; r.headers = headers || {}; r.headersSent = true; };
  r.end = (body = '') => { r.body += body == null ? '' : String(body); r.writableEnded = true; };
  r.destroy = () => {};
  return r;
}

// /turbo/master.m3u8 accepts the proxy form and rewrites every link through it
const masterUrl = new URL('http://h/turbo/master.m3u8');
masterUrl.searchParams.set('base', 'http://h/turbo/cdn/lucky.z.superdupercdn.com/t/h/s:1/');
masterUrl.searchParams.set('a', '1:x');
const mres = fakeRes();
assert.equal(await handleTurbo({ headers: {} }, mres, masterUrl, 'http://h'), true);
assert.equal(mres.statusCode, 200);
for (const line of String(mres.body).split('\n')) {
  const mm = line.match(/URI="([^"]*)"/);
  if (mm) assert.ok(mm[1].startsWith('http://h/turbo/cdn/lucky.z.superdupercdn.com/t/h/s:1/'), mm[1]);
  const t = line.trim();
  if (t && !t.startsWith('#')) assert.ok(t.startsWith('http://h/turbo/cdn/lucky.z.superdupercdn.com/t/h/s:1/'), t);
}
console.log('turbo handleTurbo master OK');

for (const badBase of ['http://h/turbo/cdn/evil.com/', 'http://other/turbo/cdn/lucky.z.superdupercdn.com/x/']) {
  const u = new URL('http://h/turbo/master.m3u8');
  u.searchParams.set('base', badBase);
  u.searchParams.set('a', '1:x');
  const r = fakeRes();
  assert.equal(await handleTurbo({ headers: {} }, r, u, 'http://h'), true);
  assert.equal(r.statusCode, 400, badBase);
}
console.log('turbo handleTurbo master bad base OK');

// /turbo/cdn/<host> rejects a non-CDN host without calling fetch
let fetchCalled = false;
const originalFetch = globalThis.fetch;
globalThis.fetch = async () => { fetchCalled = true; throw new Error('should not be called'); };
try {
  const u = new URL('http://h/turbo/cdn/evil.com/x');
  const r = fakeRes();
  assert.equal(await handleTurbo({ headers: {} }, r, u, 'http://h'), true);
  assert.equal(r.statusCode, 400);
  assert.equal(fetchCalled, false);
  console.log('turbo handleTurbo cdn bad host OK');
} finally {
  globalThis.fetch = originalFetch;
}

// The owner's own obrut link (TURBO_DOMAIN, TURBO_ID), as LampaX's TurboRows.ownEmbed
import { ownEmbed } from './turbo.mjs';
assert.equal(ownEmbed('abc.obrut.show', 'x1', 'kp=123'), 'https://abc.obrut.show/embed/x1/kinopoisk/123');
assert.equal(ownEmbed('https://abc.obrut.show/', 'x1', 'imdb=tt0816692'), 'https://abc.obrut.show/embed/x1/imdb/tt0816692');
assert.equal(ownEmbed('abc', 'x1', 'kp=1'), 'https://abc.obrut.show/embed/x1/kinopoisk/1');
assert.equal(ownEmbed('evil.com', 'x1', 'kp=1'), '');
assert.equal(ownEmbed('abc.obrut.show', '', 'kp=1'), '');
assert.equal(ownEmbed('abc.obrut.show', 'x/../y', 'kp=1'), '');
assert.equal(ownEmbed('', 'x1', 'kp=1'), '');
assert.equal(ownEmbed('abc.obrut.show', 'x1', 'imdb=nope'), '');
console.log('turbo ownEmbed OK');

// an own link to a title obrut does not have answers 404: nothing found, not the human check
globalThis.fetch = async () => new Response('Not Found', { status: 404 });
try {
  const u = new URL('http://h/turbo/playlist');
  u.searchParams.set('url', 'https://abc.obrut.show/embed/x1/kinopoisk/734884');
  const r = fakeRes();
  assert.equal(await handleTurbo({ headers: {} }, r, u, 'http://h'), true);
  assert.deepEqual(JSON.parse(r.body), { file: [] });
  console.log('turbo playlist 404 OK');
} finally {
  globalThis.fetch = originalFetch;
}

// the checkbox page answers 404 once the check passed for a title obrut does not have: approved, the window closes
globalThis.fetch = async () => new Response('Not Found', { status: 404 });
try {
  const v = new URL('http://h/turbo/verify');
  v.searchParams.set('url', 'https://abc.obrut.show/embed/x1/kinopoisk/734884');
  await handleTurbo({ headers: {} }, fakeRes(), v, 'http://h');
  const r = fakeRes();
  // the checkbox posts back to the page; obrut answers that POST with 404 (seen 2026-12-17)
  const post = Object.assign(Readable.from([Buffer.from('a=1')]), { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' } });
  assert.equal(await handleTurbo(post, r, new URL('http://h/embed/x1/kinopoisk/734884'), 'http://h'), true);
  assert.equal(r.statusCode, 200);
  const st = fakeRes();
  await handleTurbo({ headers: {} }, st, new URL('http://h/turbo/status'), 'http://h');
  assert.deepEqual(JSON.parse(st.body), { approved: true });
  console.log('turbo embed 404 after the check OK');
} finally {
  globalThis.fetch = originalFetch;
}

// Approval kept across restarts: state file round trip, corrupt and missing files, expiry, other clients' agents, other origins' cookies.
import { mkdtempSync, writeFileSync, readFileSync, existsSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseSetCookie, useStateFile } from './turbo.mjs';
const dir = mkdtempSync(join(tmpdir(), 'turbo-'));
const file = join(dir, 'sub', 'turbo.json');
const E = 'https://abc.obrut.show/embed/x1/kinopoisk/1';
const get = async (path, headers = {}, method = 'GET', body) => {
  const r = fakeRes();
  const req = body ? Object.assign(Readable.from([Buffer.from(body)]), { method, headers }) : { method, headers };
  await handleTurbo(req, r, new URL('http://h' + path), 'http://h');
  return r;
};
const status = async () => JSON.parse((await get('/turbo/status')).body).approved;
const player = () => new Response(html, { status: 200, headers: [['set-cookie', 'wd_approval=ok; Max-Age=3600; Path=/'], ['set-cookie', 'wd_x=1; Path=/']] });

// Set-Cookie parsing: Max-Age beats Expires, a past date deletes
const NOW = Date.UTC(2026, 0, 1);
assert.equal(parseSetCookie('a=b; Max-Age=60; Expires=Wed, 01 Jan 2020 00:00:00 GMT', NOW).exp, NOW + 60000);
assert.equal(parseSetCookie('a=b; Expires=Wed, 01 Jan 2020 00:00:00 GMT', NOW).gone, true);
assert.equal(parseSetCookie('a=b; Path=/', NOW).exp, 0);
assert.equal(parseSetCookie('a=b; Max-Age=0', NOW).gone, true);

// missing and corrupt files are tolerated (the state stays as it was: reset it by an empty one first)
writeFileSync(join(dir, 'empty.json'), '{"cookies":{}}');
useStateFile(join(dir, 'empty.json'));
useStateFile(join(dir, 'none.json'));
writeFileSync(join(dir, 'bad.json'), '{not json');
useStateFile(join(dir, 'bad.json'));
writeFileSync(join(dir, 'bad.json'), '{"cookies":5}');
useStateFile(join(dir, 'bad.json'));
assert.equal(await status(), false);
useStateFile(file);

let seenUa, seenCookie, seenStatus = 200;
globalThis.fetch = async (u, o) => { seenUa = o.headers['User-Agent']; seenCookie = o.headers.Cookie; return seenStatus === 200 ? player() : new Response('x', { status: seenStatus }); };
try {
  // the check passes in a browser (own UA, a foreign cookie of this machine next to obrut's)
  const v = new URL('http://h/turbo/verify'); v.searchParams.set('url', E);
  await handleTurbo({ headers: {} }, fakeRes(), v, 'http://h');
  const r = await get('/embed/x1/kinopoisk/1', { 'user-agent': 'PhoneUA', cookie: 'wd_x=1; wd_approval=ok; lampa_session=SECRET' });
  assert.equal(r.statusCode, 200);
  const saved = JSON.parse(readFileSync(file, 'utf8'));
  assert.equal(saved.ua, 'PhoneUA');
  assert.equal(saved.approved, true);
  assert.ok(saved.cookies.wd_approval[1] > Date.now() + 3000 * 1000, 'expiry kept');
  assert.ok(!('lampa_session' in saved.cookies), 'foreign cookie not stored');
  assert.equal(statSync(file).mode & 0o777, 0o600);
  assert.ok(!existsSync(file + '.tmp'));
  // a stray POST (no check open: the one above passed) storing a cookie of its own is refused even when obrut answers 404
  seenStatus = 404;
  await get('/embed/junk/kinopoisk/9', { 'user-agent': 'EvilUA', cookie: 'wd_approval=forged' }, 'POST');
  seenStatus = 200;
  assert.equal(JSON.parse(readFileSync(file, 'utf8')).ua, 'PhoneUA', 'a stray 404 POST pins nothing');
  assert.equal(JSON.parse(readFileSync(file, 'utf8')).cookies.wd_approval[0], 'ok', 'a stray 404 POST stores nothing');
  // another client's page request does not replace the pinned agent
  await get('/include/x.js', { 'user-agent': 'TvUA' });
  assert.equal(JSON.parse(readFileSync(file, 'utf8')).ua, 'PhoneUA');

  // a "restart": the state is read back, and the playlist goes with the passing browser's agent and cookies
  useStateFile('');
  useStateFile(file);
  assert.equal(await status(), true);
  const pl = new URL('http://h/turbo/playlist'); pl.searchParams.set('url', E);
  const pr = fakeRes();
  await handleTurbo({ headers: {} }, pr, pl, 'http://h');
  assert.equal(seenUa, 'PhoneUA');
  assert.ok(/wd_approval=ok/.test(seenCookie) && !/lampa_session/.test(seenCookie));
  assert.ok(JSON.parse(pr.body).file, 'playlist after the restart');

  // obrut busy (503) or rate limiting (429): an error, the approval stays
  for (seenStatus of [503, 429]) {
    const er = fakeRes();
    await handleTurbo({ headers: {} }, er, pl, 'http://h');
    assert.equal(er.statusCode, 502);
    assert.equal(await status(), true);
  }
  // a second window opened on /turbo/verify after the pass does not wipe it
  await handleTurbo({ headers: {} }, fakeRes(), v, 'http://h');
  assert.equal(await status(), true);
  // obrut asks for the check (403): verify, and the dropped approval is saved as dropped
  seenStatus = 403;
  const vr = fakeRes();
  await handleTurbo({ headers: {} }, vr, pl, 'http://h');
  assert.equal(JSON.parse(vr.body).verify, true);
  assert.ok(!('wd_approval' in JSON.parse(readFileSync(file, 'utf8')).cookies));
  assert.equal(await status(), false);

  // an approval cookie past its Max-Age: not approved, and not sent
  const old = JSON.parse(readFileSync(file, 'utf8'));
  old.approved = true; old.cookies.wd_approval = ['ok', Date.now() - 1000];
  writeFileSync(file, JSON.stringify(old));
  useStateFile(file);
  assert.equal(await status(), false);
  seenStatus = 200;
  await handleTurbo({ headers: {} }, fakeRes(), pl, 'http://h');
  assert.ok(!/wd_approval=ok/.test(seenCookie));
  console.log('turbo approval persistence OK');
} finally {
  globalThis.fetch = originalFetch;
  useStateFile('');
}

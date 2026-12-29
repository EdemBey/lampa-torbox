// The server against a stand-in Alloha (page, socket and CDN): what the TV app's Alloha learned on 2026-12-27 and 28.
import test, { after, mock } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import net from 'node:net';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Place } from './alloha-sign.mjs';

const listen = (s) => new Promise((ok) => s.listen(0, '127.0.0.1', () => ok(s.address().port)));

// The CDN serves the voice and quality its newest socket was opened for, by the edge hash that socket got, as Alloha's does.
const cdn = { sid: 0, sockets: 0, open: null, blocked: null, reports: [], refuse: false };
const VOICES = { ru: '1', en: '2' };
function answer({ method, url, headers }) {
  const u = new URL(url);
  if (u.hostname === 'p.stravers.live') {
    if (u.pathname === '/sarn') return [200, {}, '{"nonce":"n","uap":"u","challenge":"c"}'];
    if (u.pathname === '/vorf') return [200, {}, '{"token":"g"}'];
    if (u.pathname === '/events') return [200, {}, '{}'];
    if (method === 'POST') { // /bnsi: a new session
      if (cdn.refuse) return [404, {}, '{}'];
      const sid = 'k' + ++cdn.sid;
      return [200, {}, JSON.stringify({ pnr: `ws://127.0.0.1:${alloha.address().port}/`, pnk: sid,
        hlsSource: Object.entries(VOICES).map(([label, audioId], i) => ({ label, audioId, default: !i,
          quality: Object.fromEntries(['720', '1080'].map((q) => [q, `https://cdn.test/${sid}/${label}/${q}/master.m3u8`])) })) })];
    }
    return [200, {}, '<meta name="viewporti" content="abc"> fileList = JSON.parse(\'{"type":"serial","active":{"id":5}}\');'];
  }
  const [, sid, voice, q, file] = u.pathname.split('/');
  if (sid === cdn.blocked) return [403, { 'x-vd': 'session_blocked' }, ''];
  const o = cdn.open;
  if (!o || headers['accepts-controls'] !== o.edge || sid !== o.sid || VOICES[voice] !== o.track || q !== o.q) return [403, { 'x-vd': 'stream_token_invalid' }, ''];
  if (file === 'master.m3u8') return [200, {}, '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1\nindex.m3u8'];
  if (file === 'index.m3u8') return [200, { 'content-type': 'application/vnd.apple.mpegurl' }, '#EXTM3U\n' + [...Array(50).keys()].map((n) => `#EXTINF:4.0,\nseg-${n}.m4s\n`).join('')];
  return [200, { 'content-type': 'video/mp4' }, `${voice}-${q}-${file}`];
}
const alloha = http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => { body += c; }).on('end', () => res.end(JSON.stringify(answer(JSON.parse(body)))));
});
alloha.on('upgrade', (req, sock) => {
  const sid = new URL(req.url, 'http://x').searchParams.get('sid');
  sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: '
    + crypto.createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64') + '\r\n\r\n');
  sock.on('error', () => {});
  sock.on('data', (d) => { // one short masked text frame a report
    while (d.length > 6 && (d[0] & 15) === 1) {
      const long = (d[1] & 127) === 126, len = long ? d.readUInt16BE(2) : d[1] & 127, at = long ? 4 : 2;
      const m = JSON.parse(Buffer.from(d.subarray(at + 4, at + 4 + len).map((b, i) => b ^ d[at + (i & 3)])).toString());
      d = d.subarray(at + 4 + len);
      cdn.reports.push(m);
      if (m.type !== 'playback_start') continue;
      cdn.open = { sid, track: m.track_id, q: m.resolution, edge: 'e' + ++cdn.sockets };
      const out = Buffer.from(JSON.stringify({ type: 'config_update', edge_hash: cdn.open.edge }));
      sock.write(Buffer.concat([Buffer.from([0x81, out.length]), out]));
    }
  });
});
await listen(alloha);

const dir = mkdtempSync(join(tmpdir(), 'alloha-session-'));
writeFileSync(join(dir, 'curl'), `#!/usr/bin/env node
if (process.env.CURL_IMPERSONATE) process.exit(27); // as the real one with a path there
const a = process.argv.slice(2), headers = {};
a.forEach((x, i) => { if (a[i - 1] === '-H') { const j = x.indexOf(':'); headers[x.slice(0, j).toLowerCase()] = x.slice(j + 1).trim(); } });
fetch('http://127.0.0.1:${alloha.address().port}/', { method: 'POST', body: JSON.stringify({ method: a[a.indexOf('-X') + 1], url: a[a.length - 1], headers }) })
  .then((r) => r.json()).then(([s, h, b]) => process.stdout.write('HTTP/1.1 ' + s + ' X\\r\\n' + Object.entries(h).map(([k, v]) => k + ': ' + v + '\\r\\n').join('') + '\\r\\n' + b));
`, { mode: 0o755 });
const free = net.createServer();
const port = await listen(free);
await new Promise((ok) => free.close(ok));
Object.assign(process.env, { CURL_IMPERSONATE: join(dir, 'curl'), PORT: String(port), ALLOHA_STATE: '', TORRSERVER: '', LAMPA_DIR: '' });
mock.timers.enable({ apis: ['Date'], now: Date.now() });
process.argv[1] = new URL('./alloha.mjs', import.meta.url).pathname; // it listens only when run itself
await import('./alloha.mjs');
await new Promise((ok) => setTimeout(ok, 100));
after(() => setTimeout(() => process.exit(), 50)); // the server and its housekeeping timer would keep the test alive

const later = (ms) => mock.timers.setTime(Date.now() + ms);
let episode = 0;
const opened = () => { const src = `https://p.stravers.live/?token_movie=m${++episode}&token=t`; return (voice, q = '1080') => list(src + '&audio=' + voice, q); };
async function list(src, q) {
  const r = await fetch(`http://127.0.0.1:${port}/play.m3u8?q=${q}&url=${encodeURIComponent(src)}`);
  const text = await r.text();
  assert.equal(r.status, 200, text);
  const segments = text.split('\n').filter((l) => l.startsWith('http'));
  return async (n, range) => {
    const s = await fetch(segments[n], range ? { headers: { Range: range } } : {});
    return s.status === 200 ? s.text() : s.status;
  };
}

test('the place is the viewer\'s alone', () => {
  const p = new Place(), all = (...n) => n.map((x) => p.served(x));
  assert.deepEqual(all(190, 272, 25, 191, 191, 211, 4, 192), [true, false, false, true, false, false, false, true]);
  assert.deepEqual(all(20, 300, 21, 22), [false, false, true, true], 'a seek: one alone is not one yet');
});

test('a voice picked in the player: the session goes over to the one that plays', async () => {
  const voice = opened();
  const ru = await voice('ru');
  assert.equal(await ru(0), 'ru-1080-seg-0.m4s');
  const en = await voice('en'); // asked beside it, last: the session is its
  const got = await Promise.all([1, 2, 3, 4].map((n) => ru(n)));
  assert.deepEqual(got, [1, 2, 3, 4].map((n) => `ru-1080-seg-${n}.m4s`));
  assert.equal(cdn.open.track, VOICES.ru);
  assert.equal(await en(5), 'en-1080-seg-5.m4s', 'and back');
  const low = await voice('en', '720');
  assert.equal(await en(6), 'en-1080-seg-6.m4s', 'the same for a quality');
  assert.equal(await low(7), 'en-720-seg-7.m4s');
});

test('a picture for seeking of the voice just left takes no session from the video', async () => {
  const voice = opened();
  const ru = await voice('ru'), en = await voice('en'), sockets = cdn.sockets;
  assert.equal(await ru(9, 'bytes=0-999'), 403);
  assert.equal(await en(1, 'bytes=0-'), 'en-1080-seg-1.m4s');
  assert.equal(cdn.sockets, sockets);
});

test('a blocked episode with no new session to be had waits for one, and goes on from its place', async () => {
  const ru = await opened()('ru');
  for (const n of [10, 11, 12]) await ru(n);
  cdn.blocked = cdn.open.sid;
  cdn.refuse = true;
  assert.equal(await ru(13), 502);
  cdn.refuse = false;
  const waiting = [ru(13), ru(14)];
  await new Promise((ok) => setTimeout(ok, 700));
  assert.equal(await Promise.race([waiting[0], 'waits']), 'waits');
  const sid = cdn.sid;
  later(61_000);
  assert.deepEqual(await Promise.all(waiting), ['ru-1080-seg-13.m4s', 'ru-1080-seg-14.m4s']);
  assert.equal(cdn.sid, sid + 1, 'one new session for both');
  assert.equal(cdn.reports.filter((r) => r.type === 'playback_start').pop().current_time, 48, 'the 12th segment');
});

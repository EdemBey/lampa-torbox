// A source with 15 audio tracks and 10 subtitles, as the owner's film: requests that arrive together must not thrash the job.
import assert from 'node:assert';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

if (spawnSync('ffmpeg', ['-version']).status !== 0 || spawnSync('ffprobe', ['-version']).status !== 0) { console.log('smart-many skipped: no ffmpeg'); process.exit(0); }
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'many-'));
process.env.SMART_DIR = path.join(dir, 'work');
process.env.SMART_TEST_HOSTS = 'link.test,cdn.test';
const { handleSmart, jobs, killAll, startJob } = await import('./smart.mjs');

const srt = path.join(dir, 's.srt');
fs.writeFileSync(srt, '1\n00:00:02,000 --> 00:00:05,000\nHello\n\n2\n00:00:30,000 --> 00:00:33,000\nLater\n');
const file = path.join(dir, 'f.mkv');
const args = ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=640x360:r=25:d=60', '-f', 'lavfi', '-i', 'sine=d=60', '-i', srt, '-map', '0:v'];
for (let i = 0; i < 15; i++) args.push('-map', '1:a', `-metadata:s:a:${i}`, `language=${i ? 'eng' : 'rus'}`, `-metadata:s:a:${i}`, `title=Voice ${i}`);
for (let i = 0; i < 10; i++) args.push('-map', '2:s');
args.push('-c:v', 'libx264', '-preset', 'ultrafast', '-force_key_frames', 'expr:gte(t,n_forced*2)', '-c:a', 'ac3', '-b:a', '64k', '-c:s', 'srt', '-y', file);
assert.equal(spawnSync('ffmpeg', args).status, 0);
const buf = fs.readFileSync(file);

// https://cdn.test/f.mkv is this file, with ranges; https://link.test/x redirects to it
const real = globalThis.fetch;
let cdnHits = 0;
let slow = 0; // ms each CDN read waits: a torrent that gives its data slowly
globalThis.fetch = async (u, o) => {
  u = String(u);
  if (slow && u.startsWith('https://cdn.test/')) await new Promise((r) => setTimeout(r, slow));
  if (u.startsWith('https://link.test/')) return new Response(null, { status: 302, headers: { Location: 'https://cdn.test/f.mkv' } });
  if (!u.startsWith('https://cdn.test/')) return real(u, o);
  cdnHits++;
  const m = /bytes=(\d+)-(\d*)/.exec(o?.headers?.Range || '');
  const a = m ? +m[1] : 0; const b = m && m[2] ? +m[2] : buf.length - 1;
  return new Response(buf.subarray(a, b + 1), { status: m ? 206 : 200, headers: { 'Content-Length': String(b - a + 1), 'Content-Range': `bytes ${a}-${b}/${buf.length}`, 'Content-Type': 'video/x-matroska' } });
};
const server = http.createServer((req, res) => { if (!handleSmart(req, res, new URL(req.url, 'http://x'), undefined)) { res.writeHead(404); res.end(); } });
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const B = 'http://127.0.0.1:' + server.address().port;
process.env.SMART_SELF = B;

const { token } = await (await real(B + '/smart/source', { method: 'POST', body: JSON.stringify({ url: 'https://link.test/x' }) })).json();
const P = `${B}/smart/${token}/0`;
const Q = 'mkv=1&sid=many&maxh=1080';
const info = await (await real(`${P}/info.json?${Q}`)).json();
assert.equal(info.mode, 'copy'); assert.equal(info.audio.length, 15);
const master = await (await real(`${P}/master.m3u8?${Q}`)).text();
assert.equal(master.match(/TYPE=AUDIO/g).length, 15);
assert.equal(master.match(/TYPE=SUBTITLES/g).length, 10);
const hitsAfterProbe = cdnHits;

// a player that resumes at 36 s asks for the init, the video at 36 s, and the audio and subtitles of other positions, all at once
const get = (f) => real(`${P}/${f}?${Q}`).then(async (r) => [r.status, (await r.arrayBuffer()).byteLength]);
const t0 = Date.now();
const out = await Promise.all([
  get('vinit.mp4'), get('v6.m4s'), get('a0_init.mp4'), get('a0_6.m4s'), get('a0_0.m4s'), get('a0_1.m4s'),
  get('s0_0.vtt'), get('s1_6.vtt'), get('s0_6.vtt'),
]);
const names = ['vinit', 'v6', 'a0init', 'a0_6', 'a0_0', 'a0_1', 's0_0', 's1_6', 's0_6'];
const status = Object.fromEntries(out.map((o, i) => [names[i], o[0]]));
assert.equal(status.vinit, 200); assert.equal(status.v6, 200); assert.equal(status.a0init, 200); assert.equal(status.a0_6, 200);
assert.equal(status.s0_6, 200); assert.equal(status.s1_6, 200); assert.equal(status.s0_0, 200);
assert.equal(status.a0_0, 404, 'audio of a position the job left behind is not made');
const [job] = [...jobs.values()];
assert.ok(job.nStarts <= 2, 'one start for the video seek and at most one for the subtitle tracks, got ' + job.nStarts);
assert.ok(job.start === 6, 'the job stays where the video is, started at ' + job.start);
assert.ok(job.want.audio.size === 1 && job.want.subs.size === 2, 'only the asked tracks are made');
console.log('first answers after', Date.now() - t0, 'ms, starts', job.nStarts, 'cdn reads after probe', cdnHits - hitsAfterProbe);

// one audio switch is one more start; a second one asked for at the same moment as a seek-free sub is batched
const s2 = job.nStarts;
const sw = await Promise.all([get('a5_init.mp4'), get('a5_7.m4s'), get('v7.m4s')]);
assert.deepEqual(sw.map((x) => x[0]), [200, 200, 200]);
assert.equal(job.nStarts, s2 + 1);

// a real seek moves the job
assert.equal((await get('v3.m4s'))[0], 200);
assert.equal(job.start, 3);

// the redirect was resolved once per source: the link host is not asked again after the first answer
let linkAsks = 0;
const f2 = globalThis.fetch;
globalThis.fetch = async (u, o) => { if (String(u).startsWith('https://link.test/')) linkAsks++; return f2(u, o); };
for (const f of ['v8.m4s', 'v1.m4s', 'v9.m4s']) await get(f);
assert.equal(linkAsks, 0, 'later restarts read the cached CDN URL');

// a seek back where hls.js asks for the audio before the video: the audio waits for the video to move the job (an
// instant 404 there was fatal in the browser, 2026-12-17)
{
  const pa = get('a0_2.m4s');
  await new Promise((r) => setTimeout(r, 300));
  const [a, v] = await Promise.all([pa, get('v2.m4s')]);
  assert.deepEqual([a[0], v[0]], [200, 200], 'seek back, audio first');
  assert.equal(job.start, 2);
}

// a resume on a slow source: the video far ahead waits longer than the audio's patience, and the audio of the position
// the player left (asked before the seek) must not take the job back there (2.085 s / 107.858 s loop, 2026-12-21)
{
  job.restarts = []; // the steps above used the restarts of this 30 s
  slow = 12000;
  startJob(job, 2); // nothing made yet: a fast machine had the whole file ready here, and then no video request waits
  const pv = get('v9.m4s');
  await new Promise((r) => setTimeout(r, 1500));
  const pa = get('a0_1.m4s');
  const a = await pa;
  assert.equal(a[0], 404, 'the stale audio gives up');
  assert.equal(job.start, 9, 'the job stays at the video, started at ' + job.start);
  slow = 0;
  assert.equal((await pv)[0], 200);
}

killAll(); server.close(); fs.rmSync(dir, { recursive: true, force: true });
console.log('smart-many OK');
process.exit(0);

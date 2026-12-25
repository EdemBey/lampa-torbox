import assert from 'node:assert';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { queryOf, parsePath, decide, capsFrom, mediaPlaylist, masterPlaylist, durations, fixedStarts, ffmpegArgs, copyArgs, codecString, parseCues, allowedUrl, registerSource, fetchSource, findEncoder, sourceState, jobs, mkvIndex, NoIndex, bounds, cut, gpuInfo, handleSmart, getJob, startJob, killAll, segment, subSegment } from './smart.mjs';
import { Readable } from 'node:stream';

const H = 'a'.repeat(40);
// waits for what must happen, up to 30 s: a fixed pause was too short on a busy CI machine
const until = async (ok) => { for (let i = 0; i < 600 && !ok(); i++) await new Promise((r) => setTimeout(r, 50)); };
const P = (f) => parsePath(`/smart/${H}/2/${f}`);
assert.deepEqual(P('master.m3u8'), { hash: H, index: 2, kind: 'master.m3u8', track: 0, seg: 0, ext: '', file: 'master.m3u8' });
assert.equal(P('a1_17.ts').kind, 'aseg');
assert.equal(P('a1_17.m4s').seg, 17);
assert.equal(P('a1_17.m4s').track, 1);
assert.equal(P('v5.m4s').seg, 5);
assert.equal(P('v5.ts').ext, 'ts');
assert.equal(P('vinit.mp4').kind, 'init');
assert.equal(P('a3_init.mp4').track, 3);
assert.equal(P('s3.m3u8').kind, 'smedia');
assert.equal(P('s3_9.vtt').kind, 'sseg');
assert.equal(P('s3_9.vtt').seg, 9);
for (const bad of [`/smart/${'g'.repeat(40)}/2/master.m3u8`, `/smart/${H}/x/master.m3u8`, `/smart/${H}/2/../../etc/passwd`, `/smart/${H}/2/v5.ts/x`, `/smart/${H}/2/evil.sh`, `/smart/${H.slice(1)}/2/v1.ts`, `/smart/${H}/-1/v1.ts`, `/smart/${H}/2/sub3.vtt`, `/smart/${H}/2/v5.mp4`])
  assert.equal(parsePath(bad), null, bad);

const caps = (s = '') => capsFrom(new URLSearchParams(s));
assert.equal(caps('sid=abc123').sid, 'abc123');
assert.equal(caps('sid=../x').sid, 'x');
assert.equal(caps('maxh=720').maxh, 720);
assert.equal(caps('maxh=999').maxh, 1080);
assert.equal(caps('gpu=1').gpu, true);
assert.equal(caps('adelay=500').adelay, 500);
assert.equal(caps('adelay=-250').adelay, -250);
assert.equal(caps('adelay=99999').adelay, 10000);
assert.equal(caps('adelay=x').adelay, 0);
assert.equal(caps('adelay=-20000').adelay, -10000);

const file = (v, audio, fmt = 'mov,mp4,m4a,3gp,3g2,mj2', extra = [], bits = '8') => ({
  format: { format_name: fmt, duration: '100' },
  streams: [{ codec_type: 'video', codec_name: v, bits_per_raw_sample: bits, pix_fmt: bits === '8' ? 'yuv420p' : 'yuv420p10le', height: 2160, width: 3840 },
    ...audio.map((c, i) => ({ codec_type: 'audio', codec_name: c, tags: { language: i ? 'eng' : 'rus' }, disposition: { default: i ? 0 : 1 } })), ...extra],
});
const sub = (codec, lang) => ({ codec_type: 'subtitle', codec_name: codec, tags: { language: lang } });

const mk0 = (v, audio) => file(v, audio, 'matroska,webm');
// direct only for one audio track and no text subs
assert.equal(decide(file('h264', ['aac']), caps()).direct, true);
assert.equal(decide(file('h264', ['aac', 'aac']), caps()).direct, false);
assert.equal(decide(file('h264', ['aac'], undefined, [sub('subrip', 'eng')]), caps()).direct, false);
assert.equal(decide(file('h264', ['aac'], undefined, [sub('hdmv_pgs_subtitle', 'eng')]), caps()).direct, true);
assert.equal(decide(file('h264', ['ac3']), caps()).direct, false);
assert.equal(decide(file('h264', ['ac3']), caps('ac3=1')).direct, true);
assert.equal(decide(file('h264', ['eac3']), caps('ac3=1')).direct, false);
assert.equal(decide(file('hevc', ['aac']), caps()).direct, false);
assert.equal(decide(file('hevc', ['aac']), caps('hevc=1')).direct, true);
assert.equal(decide(file('hevc', ['aac'], undefined, [], '10'), caps('hevc=1')).direct, false);
assert.equal(decide(file('hevc', ['aac'], undefined, [], '10'), caps('hevc=1&hevc10=1')).direct, true);
assert.equal(decide(file('h264', ['aac'], undefined, [], '10'), caps()).direct, false);
assert.equal(decide(file('h264', ['aac'], undefined, [], '10'), caps('hi10=1')).direct, true);
assert.equal(decide(file('av1', ['aac']), caps('hevc=1')).direct, false);
assert.equal(decide(file('av1', ['aac'], undefined, [], '10'), caps('av1=1')).direct, false);
assert.equal(decide(file('h264', ['aac'], 'matroska,webm'), caps()).direct, false);
assert.equal(decide(file('h264', ['aac'], 'matroska,webm'), caps('mkv=1')).direct, true);
assert.equal(decide(file('h264', ['aac'], 'avi'), caps('mkv=1')).direct, false);
assert.equal(decide(file('h264', ['aac']), caps('force=1')).direct, false);
assert.equal(decide(file('h264', ['aac']), caps('adelay=500')).direct, false);
assert.equal(decide(file('h264', ['aac']), caps('adelay=0')).direct, true);
assert.equal(decide(mk0('h264', ['aac']), caps('adelay=500'), null, true).video, 'copy');

// the profile counts as much as the pixel format; 4:2:2 and 4:4:4 are never direct
{
  const v = (codec, profile, pix) => ({ format: { format_name: 'mov,mp4', duration: '10' }, streams: [{ codec_type: 'video', codec_name: codec, profile, pix_fmt: pix, height: 1080 }, { codec_type: 'audio', codec_name: 'aac' }] });
  assert.equal(decide(v('hevc', 'Main 10'), caps('hevc=1')).direct, false);
  assert.equal(decide(v('hevc', 'Main 10'), caps('hevc=1&hevc10=1')).direct, true);
  assert.equal(decide(v('hevc', 'Main'), caps('hevc=1')).direct, true);
  assert.equal(decide(v('h264', 'High 10'), caps()).direct, false);
  assert.equal(decide(v('h264', 'High 4:2:2'), caps('hi10=1')).direct, false);
  assert.equal(decide(v('h264', 'High', 'yuv444p'), caps('hi10=1')).direct, false);
  assert.equal(decide(v('h264', 'High', 'yuv420p'), caps()).direct, true);
}
// copy: the client decodes the video and the file has an index; otherwise x264, or VAAPI when the client asked and the server has it
const mk = (v, audio, extra, bits) => file(v, audio, 'matroska,webm', extra, bits);
let d = decide(mk('hevc', ['dts', 'ac3']), caps('hevc=1'), null, true);
assert.equal(d.copy, true); assert.equal(d.video, 'copy'); assert.equal(d.direct, false);
assert.equal(d.vcodec, 'hvc1.1.6.L120.B0');
assert.equal(decide(mk('hevc', ['dts']), caps('hevc=1'), null, false).video, 'x264');
assert.equal(decide(mk('hevc', ['dts']), caps(), null, true).video, 'x264');
assert.equal(decide(mk('vp8', ['dts']), caps(), null, true).video, 'x264');
assert.equal(decide(mk('vp9', ['dts']), caps(), null, true).video, 'copy');
assert.equal(decide(mk('hevc', ['dts'], [], '10'), caps('hevc=1'), null, true).video, 'x264');
assert.equal(decide(mk('hevc', ['dts'], [], '10'), caps('hevc=1&hevc10=1'), null, true).video, 'copy');
assert.equal(decide(mk('h264', ['dts', 'aac']), caps('force=1'), null, true).video, 'x264');
d = decide(mk('hevc', ['dts']), caps('maxh=720'), { decoders: ['hevc'] }, true);
assert.equal(d.video, 'gpu'); assert.equal(d.hwdec, true); assert.equal(d.height, 720);
assert.equal(decide(mk('av1', ['dts']), caps(), { decoders: ['hevc'] }, true).hwdec, false);
assert.equal(decide(mk('hevc', ['dts']), caps('maxh=2160'), null, false).height, 2160);
assert.equal(decide(mk('hevc', ['dts']), caps(), null, false).height, 1080);
d = decide(mk('hevc', ['dts', 'ac3'], [sub('hdmv_pgs_subtitle', 'eng'), sub('subrip', 'rus')]), caps(), null, false);
assert.deepEqual(d.subs, [{ k: 1, label: 'rus', lang: 'rus' }]);
assert.equal(d.audio.length, 2); assert.equal(d.audio[0].def, true);

assert.equal(codecString({ codec_name: 'h264', profile: 'High', level: 41 }), 'avc1.640029');
assert.equal(codecString({ codec_name: 'hevc', profile: 'Main 10', level: 153, bits_per_raw_sample: '10' }), 'hvc1.2.4.L153.B0');
assert.equal(codecString({ codec_name: 'av1', level: 8, bits_per_raw_sample: '10' }), 'av01.0.08M.10');

// playlists
const dur = durations(fixedStarts(13), 13);
assert.deepEqual(fixedStarts(13), [0, 6, 12]);
assert.deepEqual(dur, [6, 6, 1]);
assert.match(mediaPlaylist(dur, (i) => `v${i}.ts`), /#EXT-X-VERSION:3\n#EXT-X-TARGETDURATION:6[\s\S]*#EXTINF:6.000,\nv0.ts\n#EXTINF:6.000,\nv1.ts\n#EXTINF:1.000,\nv2.ts\n#EXT-X-ENDLIST/);
const fm = mediaPlaylist([5.5, 7], (i) => `v${i}.m4s`, 'vinit.mp4');
assert.match(fm, /#EXT-X-VERSION:7[\s\S]*TARGETDURATION:7[\s\S]*#EXT-X-MAP:URI="vinit.mp4"/);
d = decide(mk('hevc', ['dts', 'ac3'], [sub('subrip', 'rus')]), caps('hevc=1'), null, true);
const m = masterPlaylist({ ...d, bitrate: 8e6 }, 'sid=q');
assert.match(m, /TYPE=AUDIO,GROUP-ID="a",NAME="rus",LANGUAGE="rus",DEFAULT=YES,AUTOSELECT=YES,URI="a0.m3u8\?sid=q"/);
assert.match(m, /TYPE=SUBTITLES,GROUP-ID="s",NAME="rus",LANGUAGE="rus",DEFAULT=NO,AUTOSELECT=NO,URI="s0.m3u8\?sid=q"/);
assert.match(m, /BANDWIDTH=8000000,CODECS="hvc1.1.6.L120.B0,mp4a.40.2",RESOLUTION=3840x2160,AUDIO="a",SUBTITLES="s"\nv.m3u8\?sid=q/);

// ffmpeg arguments
d = decide(mk('hevc', ['dts', 'ac3'], [sub('subrip', 'rus')]), caps(), null, false);
let a = ffmpegArgs({ src: 'http://t/x', dir: '/tmp/smart/j', seg: 3, d, hw: null });
assert.equal(a[a.indexOf('-ss') + 1], '18');
assert.equal(a.filter((x) => x === '-start_number').length, 3);
assert.ok(a.includes('libx264') && !a.includes('h264_vaapi'));
assert.ok(a.includes('scale=-2:min(1080\\,ih),format=yuv420p'));
assert.equal(a.filter((x) => x === 'aac').length, 2);
assert.ok(a.includes('pipe:3') && a.includes('webvtt'));
assert.ok(a.every((x) => typeof x === 'string'));
const g = decide(mk('hevc', ['dts']), caps('gpu=1&maxh=720'), { decoders: ['hevc'] }, false);
a = ffmpegArgs({ src: 'http://s', dir: '/d', seg: 0, d: g, hw: 'h264_vaapi' });
assert.ok(a.includes('h264_vaapi') && !a.includes('libx264'));
assert.ok(a.includes('scale_vaapi=w=-2:h=min(720\\,ih):format=nv12'));
assert.equal(a[a.indexOf('-hwaccel') + 1], 'vaapi');
assert.ok(!a.includes('-ss'));
a = ffmpegArgs({ src: 'http://s', dir: '/d', seg: 0, d: decide(mk('av1', ['dts']), caps('gpu=1'), { decoders: ['hevc'] }, false), hw: 'h264_vaapi' });
assert.ok(a.includes('h264_vaapi') && !a.includes('-hwaccel') && a.some((x) => /hwupload/.test(x)), 'no hardware decoder: software decode, hardware encode');
// a Windows card: software decode, frames in nv12 to its encoder, key frames as IDR; no VAAPI device
for (const [enc, idr] of [['h264_nvenc', '-forced-idr'], ['h264_qsv', '-forced_idr'], ['h264_amf', '-forced_idr']]) {
  a = ffmpegArgs({ src: 'http://s', dir: '/d', seg: 0, d: decide(mk('hevc', ['dts']), caps('gpu=1&maxh=720'), { enc, decoders: [] }, false), hw: enc });
  assert.equal(a[a.indexOf('-c:v') + 1], enc);
  assert.equal(a[a.indexOf('-vf') + 1], 'scale=-2:min(720\\,ih),format=nv12');
  assert.equal(a[a.indexOf(idr) + 1], '1');
  assert.equal(a[a.indexOf('-level') + 1], enc === 'h264_qsv' ? '40' : '4.0');
  assert.ok(!a.includes('libx264') && !a.includes('-hwaccel') && !a.includes('-vaapi_device') && a.includes('-force_key_frames'), enc);
}
// a Mac: decoded by VideoToolbox too, one key frame a segment
a = ffmpegArgs({ src: 'http://s', dir: '/d', seg: 0, d: decide(mk('hevc', ['dts']), caps('gpu=1'), { enc: 'h264_videotoolbox', decoders: [] }, false), hw: 'h264_videotoolbox' });
assert.ok(a[a.indexOf('-hwaccel') + 1] === 'videotoolbox' && a.indexOf('-hwaccel') < a.indexOf('-i') && a[a.indexOf('-g') + 1] === '600' && a.includes('-force_key_frames'));
// a card the client did not ask for, or a copy job, leaves the card alone
assert.ok(ffmpegArgs({ src: 'http://s', dir: '/d', seg: 0, d: decide(mk('hevc', ['dts']), caps(), null, false), hw: 'h264_nvenc' }).includes('libx264'));
a = copyArgs(decide(mk('hevc', ['dts', 'ac3'], [sub('subrip', 'rus')]), caps('hevc=1'), null, true));
assert.ok(a.includes('copy') && a.includes('hvc1') && a.includes('pipe:3') && a.includes('pipe:4') && a.includes('pipe:5') && a.includes('pipe:6'));
assert.ok(!copyArgs({ codec: 'h264', audio: [], subs: [] }).includes('hvc1'));
// the audio output carries the delay, the video one does not
{
  const off = (args) => args.map((x, i) => (x === '-output_ts_offset' ? args[i + 1] : null)).filter((x) => x !== null);
  const dd = decide(mk('hevc', ['dts', 'ac3']), caps('hevc=1&adelay=500'), null, true);
  assert.deepEqual(off(copyArgs(dd)), ['1', '1.5', '1.5']);
  assert.deepEqual(off(copyArgs({ ...dd, adelay: -250 })), ['1', '0.75', '0.75']);
  assert.deepEqual(off(copyArgs({ ...dd, adelay: 0 })), ['1', '1', '1']);
  const x = ffmpegArgs({ src: 'http://s', dir: '/d', seg: 2, d: decide(mk('hevc', ['dts']), caps('adelay=500'), null, false), hw: null });
  assert.deepEqual(off(x), ['12', '12.5']);
}
assert.match(queryOf(caps('adelay=500&sid=a')), /maxh=1080&adelay=500&sid=a$/);
assert.ok(!/adelay/.test(queryOf(caps('sid=a'))));

assert.deepEqual(parseCues('\n\n00:00:01.500 --> 00:00:03.000\nHi\n\n00:01:00.000 --> 01:00:00.250 line:1\nBye\n').map((c) => [c.a, c.b]), [[1.5, 3], [60, 3600.25]]);

// /smart/caps without a GPU reports none
{
  let out = '';
  const res = { writeHead() {}, end(b) { out = b; } };
  assert.equal(handleSmart({ method: 'GET' }, res, new URL('http://x/smart/caps'), 'http://t'), true);
  await until(() => out);
  assert.match(JSON.parse(out).gpu, process.platform === 'win32' ? /^(none|nvenc|qsv|amf)$/ : fs.existsSync('/dev/dri/renderD128') ? /^vaapi$/ : /^(none|videotoolbox)$/);
}

// real Matroska through the index and the cutter (needs ffmpeg on the machine)
if (spawnSync('ffmpeg', ['-version']).status === 0) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'smart-'));
  const f = path.join(dir, 't.mkv');
  const mkv = spawnSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc=s=320x240:r=25:d=40', '-f', 'lavfi', '-i', 'sine=d=40', '-c:v', 'libx264', '-force_key_frames', 'expr:gte(t,n_forced*2)', '-c:a', 'aac', '-y', f]);
  assert.equal(mkv.status, 0, String(mkv.stderr));
  const fd = fs.openSync(f, 'r');
  const read = async (start, len) => { const b = Buffer.alloc(len); return b.subarray(0, fs.readSync(fd, b, 0, len, start)); };
  const idx = await mkvIndex(read);
  assert.equal(idx.keys.length, 20);
  assert.ok(Math.abs(idx.duration - 40) < 0.2);
  const keys = bounds(idx.keys, 6);
  assert.deepEqual(keys.map((k) => Math.round(k.t)), [0, 6, 12, 18, 24, 30, 36]);
  const starts = keys.map((k) => k.t);
  const from = 3;
  const out = path.join(dir, 'out'); fs.mkdirSync(out);
  const proc = spawn('ffmpeg', copyArgs({ codec: 'h264', audio: [{ k: 0 }], subs: [] }), { stdio: ['pipe', 'ignore', 'ignore', 'pipe', 'pipe'] });
  proc.stdin.on('error', () => {});
  proc.stdin.write(idx.header);
  fs.createReadStream(f, { start: keys[from].at }).pipe(proc.stdin);
  const opts = { dir: out, starts, from };
  await Promise.all([cut(proc.stdio[3], { ...opts, prefix: 'v', timescale: 90000 }), cut(proc.stdio[4], { ...opts, prefix: 'a0_', timescale: 48000, tol: 0.11 })]);
  await until(() => !fs.readdirSync(out).some((n) => n.endsWith('.tmp'))); // renamed when the file has closed
  const names = fs.readdirSync(out).sort();
  assert.deepEqual(names.filter((n) => n.startsWith('v')), ['v3.m4s', 'v4.m4s', 'v5.m4s', 'v6.m4s', 'vinit.mp4']);
  assert.ok(names.includes('a0_3.m4s') && names.includes('a0_init.mp4') && !names.includes('a0_2.m4s'));
  const joined = path.join(dir, 'j.mp4');
  fs.writeFileSync(joined, Buffer.concat(['vinit.mp4', 'v3.m4s', 'v4.m4s'].map((n) => fs.readFileSync(path.join(out, n)))));
  const pr = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=start_time,duration', '-of', 'csv=p=0', joined]).stdout.toString().trim().split(',');
  assert.ok(Math.abs(pr[0] - (6 * 3 + 1)) < 0.5, pr.join()); // 18 s of the source + the 1 s timestamp offset
  fs.rmSync(dir, { recursive: true, force: true });
}
// 8: a box of size 0 or 1 must not loop forever
await assert.rejects(cut(Readable.from([Buffer.from([0, 0, 0, 0, 0x66, 0x72, 0x65, 0x65, 0, 0, 0, 0])]), { dir: os.tmpdir(), prefix: 'x', timescale: 90000, starts: [0] }), /box size/);
await assert.rejects(cut(Readable.from([Buffer.from([0, 0, 0, 1, 0x6d, 0x64, 0x61, 0x74, 0, 0, 0, 0, 0, 0, 0, 20])]), { dir: os.tmpdir(), prefix: 'x', timescale: 90000, starts: [0] }), /box size/);

// 1 and 2: the job cuts on the playlist's grid, and a failed job starts again (fails are bounded by the caller)
{
  const fk = [0, 7, 13, 19.5, 26].map((t, i) => ({ t, at: i * 1000 }));
  const keys = bounds(fk, 6);
  assert.deepEqual(keys.map((k) => k.t), [0, 7, 13, 19.5, 26]);
  const dc = decide(file('hevc', ['aac', 'aac'], 'matroska,webm'), caps('hevc=1&sid=gj'), null, true);
  assert.equal(dc.copy, true);
  const job = getJob('http://127.0.0.1:9', H, 1, dc, caps('hevc=1&sid=gj'), 0, false, { keys: fk, header: Buffer.alloc(0), duration: 30 }, keys, keys.map((k) => k.t));
  assert.deepEqual(job.keys.map((k) => k.t), [0, 7, 13, 19.5, 26], 'job grid = playlist grid');
  assert.deepEqual(job.starts, [0, 7, 13, 19.5, 26]);
  await until(() => job.failed);
  assert.equal(job.failed, true);
  assert.ok(job.fails >= 1);
  startJob(job, 2);
  assert.equal(job.failed, false, 'a restart clears the failure');
  assert.equal(job.start, 2);
  killAll();
}
// 3 and 5: an element header that claims too much is a definitive no-index; a failing read is not
{
  const f = path.join(os.tmpdir(), 'smart-cap.mkv');
  spawnSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc=s=64x64:r=10:d=3', '-c:v', 'libx264', '-y', f]);
  const fd2 = fs.openSync(f, 'r');
  const plain = async (start, len) => { const b = Buffer.alloc(len); return b.subarray(0, fs.readSync(fd2, b, 0, len, start)); };
  const lie = (size) => async (start, len) => { const b = await plain(start, len); if (len === 16 && b.readUInt32BE(0) === 0x1c53bb6b) Buffer.from(size).copy(b, 4); return b; };
  await assert.rejects(mkvIndex(lie([0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff])), NoIndex);
  await assert.rejects(mkvIndex(lie([0x01, 0x00, 0x00, 0x00, 0x10, 0x00, 0x00, 0x00])), NoIndex);
  await assert.rejects(mkvIndex(async () => { throw new Error('timeout'); }), (e) => !(e instanceof NoIndex));
  await assert.rejects(mkvIndex(async (s, l) => Buffer.from('not matroska'.padEnd(l))), NoIndex);
  fs.closeSync(fd2); fs.rmSync(f, { force: true });
}
// URL sources: TorBox CDN hosts only
{
  const ok = (u, env) => !!allowedUrl(u, env);
  assert.equal(ok('https://nexus-318.ceur.tb-cdn.st/dld/abc?token=1'), true);
  assert.equal(ok('https://api.torbox.app/v1/api/torrents/requestdl?token=x'), true);
  assert.equal(ok('http://nexus-318.ceur.tb-cdn.st/x'), false, 'https only');
  assert.equal(ok('https://nexus-318.ceur.tb-cdn.st:8443/x'), false, 'no port');
  assert.equal(ok('https://nexus-318.ceur.tb-cdn.st:8443/x', 'nexus-318.ceur.tb-cdn.st'), false, 'a listed host does not allow a port');
  assert.equal(ok('https://localhost:8443/x', 'localhost:8443'), true);
  assert.equal(ok('https://localhost:9/x', 'localhost:8443'), false);
  assert.equal(ok('https://tb-cdn.st.evil.com/x'), false);
  assert.equal(ok('https://evil-tb-cdn.st/x'), false);
  assert.equal(ok('https://user:pw@nexus-1.ceur.tb-cdn.st/x'), false);
  assert.equal(ok('https://127.0.0.1/x'), false);
  assert.equal(ok('https://[::1]/x'), false);
  assert.equal(ok('https://169.254.169.254/x'), false);
  assert.equal(ok('https://localhost/x'), false);
  assert.equal(ok('file:///etc/passwd'), false);
  assert.equal(ok('https://test.example/x'), false);
  assert.equal(ok('https://test.example/x', 'a.example, test.example'), true);
  assert.equal(ok('https://127.0.0.1/x', '127.0.0.1'), false, 'a test host is never an IP');
  const t1 = registerSource('https://nexus-318.ceur.tb-cdn.st/dld/abc?token=1');
  assert.match(t1, /^[0-9a-f]{40}$/);
  assert.equal(registerSource('https://nexus-318.ceur.tb-cdn.st/dld/abc?token=1'), t1);
  assert.throws(() => registerSource('https://evil.example/x'), /not allowed/);
}
// a source that answers 429 or 403: one resolve of the redirect chain, a backoff, and no second ask
{
  process.env.SMART_TEST_HOSTS = 'link.test,cdn.test';
  const real = globalThis.fetch;
  const calls = [];
  let mode = 'ok';
  globalThis.fetch = async (u, o) => {
    if (!/^https:\/\/(link|cdn)\.test\//.test(String(u))) return real(u, o);
    calls.push(String(u));
    if (u.startsWith('https://link.test/')) return new Response(null, { status: 302, headers: { Location: 'https://cdn.test/f.mkv' } });
    if (mode === '429') return new Response('slow down', { status: 429, headers: { 'Retry-After': '7' } });
    if (mode === '403') return new Response('no', { status: 403 });
    return new Response('x', { status: 206 });
  };
  const srcObj = { url: 'https://link.test/a', final: '', finalAt: 0, resolvedAt: 0, backoffUntil: 0, dead: 0 };
  assert.equal((await fetchSource(srcObj, {})).status, 206);
  assert.equal(srcObj.final, 'https://cdn.test/f.mkv');
  const n1 = calls.length;
  await fetchSource(srcObj, {}); await fetchSource(srcObj, {});
  assert.equal(calls.length - n1, 2, 'the final URL is asked directly, the link is not resolved again');
  assert.ok(calls.slice(n1).every((c) => c.startsWith('https://cdn.test/')));
  mode = '429';
  assert.equal((await fetchSource(srcObj, {})).status, 429);
  const st = sourceState(srcObj);
  assert.equal(st.status, 429); assert.equal(st.retryAfter > 0 && st.retryAfter <= 7, true);
  const n2 = calls.length;
  await assert.rejects(fetchSource(srcObj, {}), (e) => e.status === 429);
  assert.equal(calls.length, n2, 'no request while it is backed off');
  srcObj.backoffUntil = 0; mode = '403'; calls.length = 0;
  await assert.rejects(fetchSource(srcObj, {}), (e) => e.status === 410);
  assert.deepEqual(calls.map((c) => c.split('/')[2]), ['cdn.test', 'link.test', 'cdn.test'], 'a dead CDN URL is resolved once more, then the link is dead');
  assert.equal(sourceState(srcObj).status, 410);
  globalThis.fetch = real;
}
// the encoder: VAAPI first when its device is there, NVENC when that fails or there is none, else the CPU; on Windows NVENC, Quick Sync, AMF,
// each accepted only when its 13 s clip comes out in 6 s segments
{
  // works: encoders that encode; bad: encoders that encode but cut at 10 s; the fake ffmpeg writes the playlist the way ffmpeg's hls muxer would
  const pick = async (vaapi, win, works, bad = []) => {
    const asked = [];
    const enc = await findEncoder(vaapi, async (a) => {
      const e = a[a.indexOf('-c:v') + 1]; asked.push(e);
      if (!works.includes(e)) return false;
      if (a.includes('-f') && a[a.indexOf('-f') + 1] === 'lavfi' && a.includes('hls')) {
        assert.ok(!a.includes('-reconnect') && a.includes('-hls_time'));
        fs.writeFileSync(a[a.length - 1], (bad.includes(e) ? [10, 3] : [6, 6, 1]).map((x) => `#EXTINF:${x}.000000,\nv0.ts\n`).join(''));
      }
      return true;
    }, win);
    return [enc, asked.join()];
  };
  assert.deepEqual(await pick(true, false, ['h264_vaapi', 'h264_nvenc']), ['h264_vaapi', 'h264_vaapi']);
  assert.deepEqual(await pick(true, false, ['h264_nvenc']), ['h264_nvenc', 'h264_vaapi,h264_nvenc']);
  assert.deepEqual(await pick(false, false, ['h264_nvenc']), ['h264_nvenc', 'h264_nvenc']);
  assert.deepEqual(await pick(true, false, ['h264_qsv', 'h264_amf']), [null, 'h264_vaapi,h264_nvenc,h264_videotoolbox'], 'Quick Sync and AMF are for Windows only');
  assert.deepEqual(await pick(false, true, ['h264_nvenc', 'h264_qsv', 'h264_amf']), ['h264_nvenc', 'h264_nvenc']);
  assert.deepEqual(await pick(false, true, ['h264_qsv', 'h264_amf']), ['h264_qsv', 'h264_nvenc,h264_qsv']);
  assert.deepEqual(await pick(false, true, ['h264_amf']), ['h264_amf', 'h264_nvenc,h264_qsv,h264_amf']);
  assert.deepEqual(await pick(false, true, ['h264_nvenc', 'h264_qsv', 'h264_amf'], ['h264_nvenc', 'h264_qsv']), ['h264_amf', 'h264_nvenc,h264_qsv,h264_amf'], 'a card that ignores the key frames is passed over');
  assert.deepEqual(await pick(false, true, [], []), [null, 'h264_nvenc,h264_qsv,h264_amf,h264_videotoolbox']);
  assert.deepEqual(await pick(false, true, ['h264_amf'], ['h264_amf']), [null, 'h264_nvenc,h264_qsv,h264_amf,h264_videotoolbox']);
}
await gpuInfo();
console.log('smart OK');

// Torrentio's TorBox resolve link is allowed (it only redirects to the CDN); its other paths are not
{
  const { allowedUrl: au } = await import('./smart.mjs');
  assert.ok(au('https://torrentio.strem.fun/resolve/torbox/KEY/abc/null/0/file.mkv', ''));
  assert.equal(au('https://torrentio.strem.fun/videos/downloading_v2.mp4', ''), null);
  assert.equal(au('http://torrentio.strem.fun/resolve/torbox/KEY/x', ''), null);
  console.log('smart torrentio OK');
}

// error answers: the source's status and Retry-After reach the client (sendErr was once called but never defined)
{
  const { sendErr: se } = await import('./smart.mjs');
  const r = { headersSent: false, code: 0, h: null, body: '', writeHead(c, h) { this.code = c; this.h = h; this.headersSent = true; }, end(b) { this.body += b || ''; } };
  se(r, Object.assign(new Error('source answered 429'), { status: 429, retryAfter: 30 }));
  assert.equal(r.code, 429);
  assert.equal(r.h['Retry-After'], '30');
  const r2 = { headersSent: false, writeHead(c) { this.code = c; this.headersSent = true; }, end() {} };
  se(r2, new Error('boom'));
  assert.equal(r2.code, 502);
  console.log('smart sendErr OK');
}

// findings of the HLS robustness review: segment files, x264 subtitles after a seek, the mode a playlist promises, job eviction
{
  const { Writable } = await import('node:stream');
  const http = await import('node:http');
  const wr = (hwm = 16384) => { const r = new Writable({ highWaterMark: hwm, write() {} }); r.writeHead = (c) => { r.code = c; }; r.on('error', () => {}); return r; }; // a client that never reads
  const tick = (ms) => new Promise((r) => setTimeout(r, ms));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'smart-rb-'));
  const origRS = fs.createReadStream;
  const opened = [];
  fs.createReadStream = (...a) => { const s = origRS(...a); opened.push(s); return s; };
  const jobStub = { key: 'k', dir, cur: 0, failed: false, fails: 0, hit: 0, vPending: 0, d: { copy: false }, starts: [0] };
  fs.writeFileSync(path.join(dir, 'v0.ts'), Buffer.alloc(8e6));
  // a client that leaves mid-segment closes the file (pipe left it open)
  let res = wr();
  await segment(res, jobStub, 'v0.ts', 0, 'v');
  res.destroy(); await until(() => opened.at(-1).destroyed);
  assert.equal(opened.at(-1).destroyed, true, 'the segment file is closed when the client is gone');
  // a segment swept between the exists check and the open: the read error ends the request, not the process
  fs.createReadStream = () => { const s = origRS(path.join(dir, 'gone.ts')); opened.push(s); return s; };
  res = wr();
  await segment(res, jobStub, 'v0.ts', 0, 'v');
  await until(() => res.destroyed);
  assert.equal(res.destroyed, true);
  fs.createReadStream = origRS;

  // one mkv with a text subtitle (cues at 18.5 s and 30.5 s), served the way TorrServer does: ranges, /ffp
  const f = path.join(dir, 't.mkv');
  fs.writeFileSync(path.join(dir, 't.srt'), '1\n00:00:18,500 --> 00:00:20,500\nCUE-A\n\n2\n00:00:30,500 --> 00:00:32,000\nCUE-B\n');
  const mk1 = spawnSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc=s=320x240:r=25:d=40', '-f', 'lavfi', '-i', 'sine=d=40', '-i', path.join(dir, 't.srt'), '-map', '0', '-map', '1', '-map', '2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'ultrafast', '-force_key_frames', 'expr:gte(t,n_forced*2)', '-c:a', 'aac', '-c:s', 'srt', '-y', f]);
  assert.equal(mk1.status, 0, String(mk1.stderr));
  const pr = JSON.parse(spawnSync('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_streams', '-show_format', f]).stdout.toString());
  const body = fs.readFileSync(f);
  let rangeOk = true;
  const srv = http.createServer((q, s) => {
    if (q.url.startsWith('/ffp/')) { s.writeHead(200); return s.end(JSON.stringify(pr)); }
    const m = /bytes=(\d+)-(\d*)/.exec(q.headers.range || '');
    if (m && !rangeOk) { s.writeHead(500); return s.end(); } // the index read fails
    if (!m) { s.writeHead(200, { 'Content-Length': body.length, 'Accept-Ranges': 'bytes' }); return s.end(body); }
    const a = +m[1]; const b = m[2] ? Math.min(+m[2], body.length - 1) : body.length - 1;
    s.writeHead(206, { 'Content-Range': `bytes ${a}-${b}/${body.length}`, 'Content-Length': b - a + 1, 'Accept-Ranges': 'bytes' }); s.end(body.subarray(a, b + 1));
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  const ask = (hash, file, q) => new Promise((ok) => { const r = wr(1 << 30); r.write = () => true; r.end = (b) => ok({ code: r.code, body: String(b || '') }); handleSmart({ method: 'GET' }, r, new URL(`http://x/smart/${hash}/1/${file}?${q}`), base); });

  // x264 job started at segment 3: its cues carry absolute times, so the segment's .vtt has them (it came back empty after every seek)
  {
    const c = caps('force=1&sid=vtt');
    const d = decide(pr, c, null, false);
    assert.ok(!d.copy && d.subs.length === 1);
    const job = getJob(base, 'c'.repeat(40), 1, d, c, 3, false, null, null, fixedStarts(d.duration));
    const fake = { code: 0, body: '', writeHead(c2) { this.code = c2; }, end(b) { this.body = b; } };
    for (let i = 0; i < 10 && !fake.body.includes('CUE-A'); i++) await subSegment(fake, job, d.subs[0].k, 3, d);
    assert.equal(fake.code, 200);
    assert.ok(fake.body.includes('CUE-A') && !fake.body.includes('CUE-B'), fake.body);
    killAll();
  }
  // the index read fails while the playlist is built: its URLs say x264 and keep saying it when the index reads fine later
  {
    const h = 'd'.repeat(40);
    rangeOk = false;
    const pl = await ask(h, 'v.m3u8', 'sid=flip');
    assert.match(pl.body, /v0\.ts\?.*force=1/, pl.body);
    rangeOk = true;
    const ctl = await ask('e'.repeat(40), 'v.m3u8', 'sid=flip');
    assert.equal(ctl.body.includes('v0.m4s'), true, 'with a readable index the same file is copy (so a flip was possible)');
    const sg = await ask(h, 'v0.ts', 'sid=flip&force=1&maxh=1080');
    assert.equal(sg.code, 200, sg.body);
    killAll();
  }
  // MAX_X264 = 2 and three viewers: the third waits (503) while the others are in use, and an evicted job's late request does not restart it
  {
    const go = (n) => { const c = caps('force=1&sid=ev' + n); const d = decide(pr, c, null, false); return getJob('http://127.0.0.1:9', 'f'.repeat(40), 1, d, c, 0, false, null, null, fixedStarts(d.duration)); };
    const j1 = go(1); go(2);
    assert.equal(go(3), null, 'busy jobs are not evicted');
    j1.hit -= 20000;
    const j3 = go(3);
    assert.ok(j3 && jobs.get(j3.key) === j3 && !jobs.has(j1.key));
    const late = { code: 0, writeHead(c) { this.code = c; }, end() {} };
    await Promise.race([segment(late, j1, 'v3.ts', 3, 'v'), tick(3000)]);
    assert.equal(late.code, 503);
    assert.ok(!j1.proc && !jobs.has(j1.key), 'the evicted job was not started again outside jobs');
    killAll();
  }
  srv.close();
  fs.rmSync(dir, { recursive: true, force: true });
  console.log('smart robustness OK');
}

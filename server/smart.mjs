// /smart/<hash>/<index>/…: a torrent file a browser can't play as HLS made by ffmpeg, Jellyfin style.
// Video is copied (fMP4) when the client decodes it, else H.264-encoded; audio goes to AAC, text subtitles to WebVTT.
// Files come from TorrServer (TORRSERVER) over its internal address, not through the public /ts proxy.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dns from 'node:dns/promises';
import { Readable, pipeline } from 'node:stream';

const SEG = 6; // seconds; fixed grid for x264, the minimum distance between keyframe starts for copy
const MAX_X264 = 2;
const MAX_COPY = 8;
const MAX_FAILS = 3; // restarts of a job that failed without producing anything
const IDLE_MS = 60000;
const EVICT_IDLE_MS = 15000; // a job used within this long is not evicted for a new one
const AHEAD = 10; // x264: segments ffmpeg may run ahead of the player before it is paused
const AHEAD_BYTES = 400e6; // per job at most; the tmpfs holds 2g for every job together, so with many jobs the share is smaller
const BUDGET = 1.6e9; // of which half is for what jobs keep behind the player
const MAX_GOP = 30; // a longer gap between keyframes makes copy segments too long: x264 then
const TS_OFF = 1; // seconds added to copy timestamps so the first DTS (pts minus the B-frame delay) is never negative
const TS_X264 = 1.4; // what ffmpeg's mpegts muxer adds on its own (measured)
const ROOT = process.env.SMART_DIR || '/tmp/smart';
const VAAPI_DEV = '/dev/dri/renderD128';

const AUDIO_OK = new Set(['aac', 'mp3', 'opus', 'vorbis', 'flac']);
const TEXT_SUBS = new Set(['subrip', 'srt', 'ass', 'ssa', 'webvtt', 'mov_text', 'text']);
const FLAGS = ['hevc', 'hevc10', 'av1', 'av110', 'hi10', 'ac3', 'eac3', 'mkv', 'force', 'gpu'];
const HEIGHTS = [480, 720, 1080, 1440, 2160];

// Only what the file name pattern allows ever reaches a path or a process argument.
export function parsePath(pathname) {
  const m = /^\/smart\/([0-9a-f]{40})\/(\d{1,5})\/([A-Za-z0-9_.]+)$/.exec(pathname);
  if (!m) return null;
  const [, hash, index, file] = m;
  let kind;
  let a;
  let ext = '';
  if (file === 'master.m3u8' || file === 'v.m3u8' || file === 'info.json') kind = file;
  else if ((a = /^a(\d{1,2})\.m3u8$/.exec(file))) kind = 'amedia';
  else if ((a = /^s(\d{1,2})\.m3u8$/.exec(file))) kind = 'smedia';
  else if ((a = /^v(\d{1,6})\.(ts|m4s)$/.exec(file))) { kind = 'vseg'; ext = a[2]; }
  else if ((a = /^a(\d{1,2})_(\d{1,6})\.(ts|m4s)$/.exec(file))) { kind = 'aseg'; ext = a[3]; }
  else if ((a = /^s(\d{1,2})_(\d{1,6})\.vtt$/.exec(file))) kind = 'sseg';
  else if (file === 'vinit.mp4') kind = 'init';
  else if ((a = /^a(\d{1,2})_init\.mp4$/.exec(file))) kind = 'init';
  else return null;
  const seg = kind === 'aseg' || kind === 'sseg' ? +a[2] : kind === 'vseg' ? +a[1] : 0;
  return { hash, index: +index, kind, track: a && kind !== 'vseg' ? +a[1] : 0, seg, ext, file };
}

export function capsFrom(q) {
  const caps = { sid: /^[A-Za-z0-9]{1,24}$/.test(q.get('sid') || '') ? q.get('sid') : 'x' };
  for (const k of FLAGS) caps[k] = q.get(k) === '1';
  caps.maxh = HEIGHTS.includes(+q.get('maxh')) ? +q.get('maxh') : 1080;
  const ad = /^-?\d{1,5}$/.test(q.get('adelay') || '') ? +q.get('adelay') : 0;
  caps.adelay = Math.max(-10000, Math.min(10000, ad));
  return caps;
}
export const queryOf = (caps) => FLAGS.filter((k) => caps[k]).map((k) => k + '=1').concat('maxh=' + caps.maxh, ...(caps.adelay ? ['adelay=' + caps.adelay] : []), 'sid=' + caps.sid).join('&');

// ---- Matroska index: keyframe times and cluster offsets from the Cues (what Jellyfin's MatroskaKeyframeExtractor reads), a few small range reads
const ID = { EBML: 0x1a45dfa3, Segment: 0x18538067, SeekHead: 0x114d9b74, SeekID: 0x53ab, SeekPosition: 0x53ac, Info: 0x1549a966, Scale: 0x2ad7b1, Duration: 0x4489,
  Tracks: 0x1654ae6b, TrackEntry: 0xae, TrackNumber: 0xd7, TrackType: 0x83, Cues: 0x1c53bb6b, CuePoint: 0xbb, CueTime: 0xb3, CueTrackPositions: 0xb7, CueTrack: 0xf7, CueClusterPosition: 0xf1 };
const lead = (x) => Math.clz32(x) - 24 + 1; // length of an EBML id/size from its first byte
const uint = (b, p, n) => { let v = 0; for (let i = 0; i < n; i++) v = v * 256 + b[p + i]; return v; };
// one element header at p: { id, size (-1 = unknown), body, end }
function el(b, p) {
  const il = lead(b[p]); const id = uint(b, p, il);
  const sl = lead(b[p + il]); let size = b[p + il] & (0xff >> sl); // the length marker bit is not part of the value
  for (let i = 1; i < sl; i++) size = size * 256 + b[p + il + i];
  const unknown = size === 2 ** (7 * sl) - 1;
  return { id, size: unknown ? -1 : size, body: p + il + sl, end: unknown ? Infinity : p + il + sl + size };
}
const kids = (b, from, to) => { const out = []; for (let p = from; p + 2 <= Math.min(to, b.length);) { const e = el(b, p); out.push(e); p = e.end; } return out; };

const MAX_ELEMENT = 32e6; // Info, Tracks and Cues are small; a bigger one is not read into memory
// the file will never have an index (as opposed to a read that failed and may work next time)
export class NoIndex extends Error {}
// read(start, len) -> Buffer. Rejects with NoIndex when the file is not Matroska or has no usable Cues; a failing read passes through.
export async function mkvIndex(read) {
  const rd = async (...a) => { try { return await read(...a); } catch (e) { throw Object.assign(e, { transient: true }); } };
  try { return await parseIndex(rd); } catch (e) { throw e.transient ? e : new NoIndex(e.message); }
}
async function parseIndex(read) {
  const head = await read(0, 65536);
  const ebml = el(head, 0); if (ebml.id !== ID.EBML) throw new Error('not matroska');
  const seg = el(head, ebml.end); if (seg.id !== ID.Segment) throw new Error('no segment');
  const pos = {};
  for (const e of kids(head, seg.body, head.length)) if (e.id === ID.SeekHead && e.end <= head.length)
    for (const s of kids(head, e.body, e.end)) { const k = kids(head, s.body, s.end); const id = k.find((x) => x.id === ID.SeekID); const at = k.find((x) => x.id === ID.SeekPosition); if (id && at) pos[uint(head, id.body, id.size)] ??= seg.body + uint(head, at.body, at.size); }
  if (!pos[ID.Cues] || !pos[ID.Info] || !pos[ID.Tracks]) throw new Error('no SeekHead entry for Cues/Info/Tracks');
  const whole = async (at) => { const h = el(await read(at, 16), 0); if (h.size < 0 || h.end > MAX_ELEMENT) throw new Error('element size'); return read(at, h.end); };
  const [info, tracks, cues] = await Promise.all([whole(pos[ID.Info]), whole(pos[ID.Tracks]), whole(pos[ID.Cues])]);
  let scale = 1e6; let duration = 0;
  for (const e of kids(info, el(info, 0).body, info.length)) { if (e.id === ID.Scale) scale = uint(info, e.body, e.size); if (e.id === ID.Duration) duration = e.size === 4 ? info.readFloatBE(e.body) : info.readDoubleBE(e.body); }
  let vtrack = 0;
  for (const t of kids(tracks, el(tracks, 0).body, tracks.length)) if (t.id === ID.TrackEntry && !vtrack) { const k = kids(tracks, t.body, t.end); const ty = k.find((x) => x.id === ID.TrackType); const n = k.find((x) => x.id === ID.TrackNumber); if (ty && n && uint(tracks, ty.body, ty.size) === 1) vtrack = uint(tracks, n.body, n.size); }
  const keys = [];
  for (const c of kids(cues, el(cues, 0).body, cues.length)) if (c.id === ID.CuePoint) {
    let t = 0; let at = -1;
    for (const k of kids(cues, c.body, c.end)) { if (k.id === ID.CueTime) t = uint(cues, k.body, k.size); if (k.id === ID.CueTrackPositions) { const q = kids(cues, k.body, k.end); const tr = q.find((x) => x.id === ID.CueTrack); const cp = q.find((x) => x.id === ID.CueClusterPosition); if (tr && cp && uint(cues, tr.body, tr.size) === vtrack && at < 0) at = seg.body + uint(cues, cp.body, cp.size); } }
    if (at >= 0) keys.push({ t: t * scale / 1e9, at });
  }
  if (!keys.length) throw new Error('no cues for the video track');
  // stdin header for ffmpeg: EBML header + Segment of unknown size + Info + Tracks; clusters follow from any cue offset
  const header = Buffer.concat([head.subarray(0, ebml.end), Buffer.from([0x18, 0x53, 0x80, 0x67, 0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff]), info, tracks]);
  return { keys, header, duration: duration * scale / 1e9 };
}

// Segment starts: a keyframe at least `min` seconds after the previous start, so a cut there is always possible.
export function bounds(keys, min = SEG) {
  const out = [];
  for (const k of keys) if (!out.length || k.t >= out[out.length - 1].t + min) out.push(k);
  return out;
}
export const fixedStarts = (duration) => Array.from({ length: Math.max(1, Math.ceil(duration / SEG)) }, (_, i) => i * SEG);
export const durations = (starts, duration) => starts.map((s, i) => Math.max(0.001, (i + 1 < starts.length ? starts[i + 1] : duration) - s));

// ---- decisions and playlists

const h264Profiles = { 'constrained baseline': '4200', baseline: '4200', main: '4D00', extended: '5800', high: '6400', 'high 10': '6E00', 'high 4:2:2': '7A00', 'high 4:4:4 predictive': 'F400' };
// RFC 6381 string of the source video, for the master playlist
export function codecString(v) {
  const bits = bitDepth(v);
  const level = parseInt(v.level, 10) || 0;
  if (v.codec_name === 'h264') return 'avc1.' + (h264Profiles[String(v.profile || '').toLowerCase()] || '6400') + (level > 0 ? level.toString(16).toUpperCase().padStart(2, '0') : '28');
  if (v.codec_name === 'hevc') return `hvc1.${/main 10/i.test(v.profile || '') || bits > 8 ? '2.4' : '1.6'}.L${level > 0 ? level : 120}.B0`;
  if (v.codec_name === 'av1') return `av01.0.${String(level > 0 && level < 24 ? level : 8).padStart(2, '0')}M.${String(bits).padStart(2, '0')}`;
  if (v.codec_name === 'vp9') return `vp09.00.10.${String(bits).padStart(2, '0')}`;
  return 'avc1.640028';
}
const hOut = (v, caps) => Math.min(v.height || caps.maxh, caps.maxh); // the picture is never scaled up
// the deepest of what the stream, its pixel format and its profile ("Main 10", "High 10", "High 4:2:2") say
const bitDepth = (v) => Math.max(parseInt(v?.bits_per_raw_sample, 10) || 8, /10|12/.test(v?.pix_fmt || '') || /(^|\s)(10|12)(\s|$)|4:2:2|4:4:4/.test(v?.profile || '') ? 10 : 8);
const chroma420 = (v) => !/4(22|44)/.test(v?.pix_fmt || '') && !/4:2:2|4:4:4/.test(v?.profile || ''); // browsers decode 4:2:0 only

// Pure: what to do with a probed file for a client with these capabilities. gpu: null, or the server's card ({enc, decoders}) when the client asked for it.
// copyOk: the file is Matroska with usable Cues.
export function decide(probe, caps, gpu = null, copyOk = false) {
  const streams = probe?.streams || [];
  const v = streams.find((s) => s.codec_type === 'video' && !s.disposition?.attached_pic);
  const audio = streams.filter((s) => s.codec_type === 'audio');
  const fmt = String(probe?.format?.format_name || '');
  const bits = bitDepth(v);
  const vDec = !!v && chroma420(v) && (v.codec_name === 'h264' ? bits <= 8 || caps.hi10 : v.codec_name === 'hevc' ? (bits <= 8 ? caps.hevc : caps.hevc10)
    : v.codec_name === 'av1' ? (bits <= 8 ? caps.av1 : caps.av110) : v.codec_name === 'vp8' || v.codec_name === 'vp9');
  const aOk = (s) => AUDIO_OK.has(s.codec_name) || (s.codec_name === 'ac3' && caps.ac3) || (s.codec_name === 'eac3' && caps.eac3);
  // ffprobe says "matroska,webm" for both, so webm needs the mkv flag too
  const cOk = /mp4/.test(fmt) || (/matroska|webm/.test(fmt) && caps.mkv);
  const subs = streams.filter((s) => s.codec_type === 'subtitle').map((s, k) => ({ k, s })).filter(({ s }) => TEXT_SUBS.has(s.codec_name))
    .map(({ k, s }) => ({ k, label: s.tags?.title || s.tags?.language || 'Sub ' + (k + 1), lang: s.tags?.language && s.tags.language !== 'und' ? s.tags.language : '' }));
  const duration = parseFloat(probe?.format?.duration) || parseFloat(v?.duration) || 0;
  // several audio tracks or text subs need HLS: a direct file gives the player no way to switch them
  // a shifted audio needs HLS, so never direct
  const direct = !caps.force && !caps.adelay && vDec && cOk && audio.length <= 1 && audio.every(aOk) && !subs.length;
  // VP8 is not allowed in MP4, so it can be played directly (WebM) but not copied into HLS
  const copy = !direct && !caps.force && vDec && copyOk && v.codec_name !== 'vp8';
  return {
    direct, copy, subs, duration, adelay: caps.adelay,
    video: !v ? null : copy ? 'copy' : gpu ? 'gpu' : 'x264',
    // hardware decode where the card has it; 10 bit only for HEVC (Main10), the others are tested at 8 bit
    hwdec: !!v && !!gpu?.decoders?.includes(v.codec_name) && (bits <= 8 || (v.codec_name === 'hevc' && bits <= 10)),
    codec: v?.codec_name,
    vcodec: v ? (copy ? codecString(v) : 'avc1.6400' + (hOut(v, caps) > 1080 ? '33' : '28')) : '',
    width: v?.width || 0,
    height: v ? (copy ? v.height || 0 : hOut(v, caps)) : 0,
    bitrate: parseInt(probe?.format?.bit_rate, 10) || 0,
    audio: audio.map((s, k) => ({ k, name: s.tags?.title || (s.tags?.language !== 'und' && s.tags?.language) || 'Track ' + (k + 1), lang: s.tags?.language && s.tags.language !== 'und' ? s.tags.language : '', def: !!s.disposition?.default })),
  };
}

export function mediaPlaylist(durs, name, init) {
  let out = `#EXTM3U\n#EXT-X-VERSION:${init ? 7 : 3}\n#EXT-X-TARGETDURATION:${Math.ceil(Math.max(...durs))}\n#EXT-X-MEDIA-SEQUENCE:0\n#EXT-X-PLAYLIST-TYPE:VOD\n`;
  if (init) out += `#EXT-X-INDEPENDENT-SEGMENTS\n#EXT-X-MAP:URI="${init}"\n`;
  durs.forEach((x, i) => { out += `#EXTINF:${x.toFixed(3)},\n${name(i)}\n`; });
  return out + '#EXT-X-ENDLIST\n';
}

const clean = (s) => String(s).replace(/["\r\n]/g, ' ');
export function masterPlaylist(d, query) {
  const q = query ? '?' + query : '';
  let out = '#EXTM3U\n#EXT-X-VERSION:7\n';
  d.audio.forEach((a, i) => {
    const def = i === Math.max(0, d.audio.findIndex((x) => x.def));
    out += `#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="a",NAME="${clean(a.name)}"${a.lang ? `,LANGUAGE="${a.lang.replace(/[^A-Za-z-]/g, '')}"` : ''},DEFAULT=${def ? 'YES' : 'NO'},AUTOSELECT=YES,URI="a${i}.m3u8${q}"\n`;
  });
  d.subs.forEach((s) => { out += `#EXT-X-MEDIA:TYPE=SUBTITLES,GROUP-ID="s",NAME="${clean(s.label)}"${s.lang ? `,LANGUAGE="${s.lang.replace(/[^A-Za-z-]/g, '')}"` : ''},DEFAULT=NO,AUTOSELECT=NO,URI="s${s.k}.m3u8${q}"\n`; });
  const bw = Math.max(1e6, Math.round((d.copy && d.bitrate ? d.bitrate : 6e6)));
  return out + `#EXT-X-STREAM-INF:BANDWIDTH=${bw},CODECS="${d.vcodec}${d.audio.length ? ',mp4a.40.2' : ''}"${d.copy && d.width ? `,RESOLUTION=${d.width}x${d.height}` : ''}${d.audio.length ? ',AUDIO="a"' : ''}${d.subs.length ? ',SUBTITLES="s"' : ''}\nv.m3u8${q}\n`;
}

// The encoders fed from system memory (no hardware decode), in the order tried: NVIDIA on Windows and Linux; Intel (Quick Sync) and AMD (AMF)
// on Windows only, Linux has VAAPI for them. Forced key frames as IDR, so every HLS segment starts clean. Measured: a GTX 1070 (13x at 1080p)
// and a Radeon iGPU (12x). AMF needs ffmpeg 8 for -forced_idr (7.1 cut every 10 s), and -g over a segment's frames at 60 fps.
// shortcut: Quick Sync is from ffmpeg's docs, no Intel card to test; the startup probe (clipOk) passes over a card that does not cut on the grid.
const SYS_ENC = {
  h264_nvenc: ['-preset', 'p4', '-rc', 'vbr', '-cq', '23', '-b:v', '0', '-forced-idr', '1', '-profile:v', 'high'],
  h264_qsv: ['-preset', 'medium', '-global_quality', '23', '-forced_idr', '1', '-g', '600', '-profile:v', 'high'],
  h264_amf: ['-quality', 'speed', '-rc', 'cqp', '-qp_i', '27', '-qp_p', '29', '-forced_idr', '1', '-g', '600', '-profile:v', 'high'],
  // a Mac: -g over a segment's frames, or ffmpeg's default of 12 adds key frames; -q:v needs Apple silicon, so an Intel Mac fails the probe and stays on the CPU
  h264_videotoolbox: ['-q:v', '65', '-g', '600', '-profile:v', 'high'],
};
const WIN_ONLY = new Set(['h264_qsv', 'h264_amf']);

// Pure: ffmpeg arguments for the x264/GPU job: the video and every audio track from segment `seg` on, subtitle cues on pipes 3..
// hw: the server's hardware encoder (gpuInfo().enc), or null
export function ffmpegArgs({ src, dir, seg, d, hw: enc }) {
  const t = seg * SEG;
  const hw = !!enc && d.video === 'gpu' ? enc : null;
  const vaapi = hw === 'h264_vaapi';
  const a = ['-hide_banner', '-nostdin', '-loglevel', 'error', '-nostats', '-progress', 'pipe:1'];
  if (vaapi) a.push(...(d.hwdec ? ['-hwaccel', 'vaapi', '-hwaccel_output_format', 'vaapi', '-hwaccel_device', VAAPI_DEV] : []), '-vaapi_device', VAAPI_DEV);
  if (hw === 'h264_videotoolbox') a.push('-hwaccel', 'videotoolbox'); // ffmpeg decodes on the CPU itself what the Mac cannot
  if (/^https?:/.test(src)) a.push('-reconnect', '1', '-reconnect_streamed', '1', '-reconnect_delay_max', '5');
  else a.push('-f', 'lavfi'); // the startup probe's synthetic clip
  if (t) a.push('-ss', String(t));
  a.push('-i', src);
  const hls = (prefix, shift = 0) => ['-output_ts_offset', String(t + shift / 1000), '-f', 'hls', '-hls_time', String(SEG), '-hls_list_size', '0', '-hls_segment_type', 'mpegts', '-start_number', String(seg), '-hls_flags', 'temp_file', '-hls_segment_filename', path.join(dir, prefix + '%d.ts'), path.join(dir, prefix + '.ffm3u8')];
  if (d.video) {
    const scale = `min(${d.height}\\,ih)`;
    a.push('-map', '0:v:0', '-an', '-sn', '-force_key_frames', `expr:gte(t,n_forced*${SEG})`);
    if (vaapi) a.push('-vf', d.hwdec ? `scale_vaapi=w=-2:h=${scale}:format=nv12` : `scale=-2:${scale},format=nv12,hwupload`, '-c:v', 'h264_vaapi', '-qp', '22');
    else if (hw) a.push('-vf', `scale=-2:${scale},format=nv12`, '-c:v', hw, ...SYS_ENC[hw], '-level', hw === 'h264_qsv' ? (d.height > 1080 ? '51' : '40') : d.height > 1080 ? '5.1' : '4.0'); // the level the playlist's CODECS names; qsv hands the number to the driver as it is
    else a.push('-vf', `scale=-2:${scale},format=yuv420p`, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-profile:v', 'high', '-level', d.height > 1080 ? '5.1' : '4.0');
    a.push(...hls('v'));
  }
  d.audio.forEach((x) => a.push('-map', `0:a:${x.k}`, '-vn', '-sn', '-c:a', 'aac', '-b:a', '160k', '-ac', '2', '-af', 'aresample=async=1:first_pts=0', ...hls(`a${x.k}_`, d.adelay || 0)));
  d.subs.forEach((s, i) => a.push('-map', `0:s:${s.k}`, '-c:s', 'webvtt', '-flush_packets', '1', '-output_ts_offset', String(t), '-f', 'webvtt', `pipe:${3 + i}`)); // -ss resets the cues to 0; subSegment compares absolute times
  return a;
}

// Pure: ffmpeg arguments for the copy job. Matroska comes on stdin; the video goes to pipe:3, audio i to pipe:4+i, subtitles after that.
export function copyArgs(d) {
  const mux = (shift = 0) => ['-avoid_negative_ts', 'disabled', '-output_ts_offset', String(TS_OFF + shift / 1000), '-use_editlist', '0', '-f', 'mp4', '-movflags', '+frag_keyframe+empty_moov+default_base_moof+frag_discont'];
  const a = ['-hide_banner', '-nostdin', '-loglevel', 'error', '-nostats', '-progress', 'pipe:1', '-copyts', '-f', 'matroska', '-i', 'pipe:0',
    '-map', '0:v:0', '-c:v', 'copy', ...(d.codec === 'hevc' ? ['-tag:v', 'hvc1'] : []), '-video_track_timescale', '90000', ...mux(), 'pipe:3'];
  d.audio.forEach((x, i) => a.push('-map', `0:a:${x.k}`, '-c:a', 'aac', '-b:a', '160k', '-ac', '2', '-ar', '48000', ...mux(d.adelay || 0), '-frag_duration', '200000', `pipe:${4 + i}`));
  d.subs.forEach((s, i) => a.push('-map', `0:s:${s.k}`, '-c:s', 'webvtt', '-flush_packets', '1', '-f', 'webvtt', `pipe:${4 + d.audio.length + i}`));
  return a;
}

// Splits a fragmented MP4 stream (ftyp moov (moof mdat)*) into <prefix>init.mp4 and <prefix><n>.m4s by each fragment's tfdt.
// `tag` keeps the temp names of a restarted job apart from the old job's late writes.
export async function cut(stream, { dir, prefix, timescale, starts, from = 0, tol = 0.02, alive = () => true, onSeg, tag = '', shift = 0 }) {
  let buf = Buffer.alloc(0); const init = []; let cur = -1; let out = null; let pass = 0; let skip = false;
  const close = () => {
    if (!out) return;
    const n = cur; const f = path.join(dir, `${prefix}${n}.m4s`);
    out.on('close', () => { if (!alive()) return; try { fs.renameSync(f + tag + '.tmp', f); } catch { return; } onSeg?.(n); });
    out.end(); out = null;
  };
  for await (const chunk of stream) {
    buf = buf.length ? Buffer.concat([buf, chunk]) : chunk;
    for (;;) {
      if (pass) { const n = Math.min(pass, buf.length); if (!n) break; if (!skip) out.write(buf.subarray(0, n)); buf = buf.subarray(n); pass -= n; continue; } // the rest of an mdat goes straight to the file
      if (buf.length < 8) break;
      const size = buf.readUInt32BE(0); const type = buf.toString('latin1', 4, 8);
      if (size < 8) throw new Error('unsupported box size ' + size); // 0 (to the end) and 1 (64-bit size) are not written by ffmpeg here
      if (type === 'mdat') { if (!skip) out.write(buf.subarray(0, 8)); buf = buf.subarray(8); pass = size - 8; continue; }
      if (buf.length < size) break;
      const box = buf.subarray(0, size); buf = buf.subarray(size);
      if (type === 'ftyp' || type === 'moov') {
        init.push(box);
        if (type === 'moov' && alive()) { const f = path.join(dir, prefix + 'init.mp4'); try { fs.writeFileSync(f + tag + '.tmp', Buffer.concat(init)); fs.renameSync(f + tag + '.tmp', f); } catch { /* the job was restarted */ } }
        continue;
      }
      if (type !== 'moof') continue;
      const i = box.indexOf('tfdt', 8, 'latin1'); // moof > traf > tfdt: version(1) flags(3) baseMediaDecodeTime(4|8)
      let t = box[i + 4] ? Number(box.readBigUInt64BE(i + 8)) : box.readUInt32BE(i + 8);
      // + the first sample's composition offset (trun), so t is the PTS of the fragment's first frame: for video, the keyframe the Cues list
      const r = box.indexOf('trun', 8, 'latin1'); const fl = box.readUInt32BE(r + 4) & 0xffffff;
      if (fl & 0x800) t += box.readInt32BE(r + 12 + (fl & 1 ? 4 : 0) + (fl & 4 ? 4 : 0) + (fl & 0x100 ? 4 : 0) + (fl & 0x200 ? 4 : 0) + (fl & 0x400 ? 4 : 0));
      t = t / timescale - TS_OFF - shift;
      if (!(t < 1e7)) { skip = true; continue; } // a negative time written as unsigned: audio shifted before the start of the file
      // a cluster can begin before the wanted keyframe (mkvmerge keeps several keyframes in one cluster): what lies before the job's first segment is dropped
      skip = t < starts[from] - tol; if (skip) continue;
      let n = Math.max(cur, from); while (n + 1 < starts.length && starts[n + 1] <= t + tol) n++;
      if (n !== cur) { close(); cur = n; out = fs.createWriteStream(path.join(dir, `${prefix}${n}.m4s${tag}.tmp`)); out.on('error', () => {}); }
      out.write(box);
    }
  }
  close();
}

// WebVTT text from ffmpeg: one cue per flushed write, a blank line before each.
export function parseCues(text) {
  const out = [];
  for (const blk of text.split(/\n\n/)) {
    const m = /(?:(\d+):)?(\d\d):(\d\d)\.(\d{3}) --> (?:(\d+):)?(\d\d):(\d\d)\.(\d{3})/.exec(blk);
    if (m) out.push({ a: (m[1] || 0) * 3600 + m[2] * 60 + +m[3] + m[4] / 1000, b: (m[5] || 0) * 3600 + m[6] * 60 + +m[7] + m[8] / 1000, blk: blk.slice(blk.indexOf(m[0])) });
  }
  return out;
}

// ---- jobs

const num = (f) => +(/(\d+)\.(?:ts|m4s)$/.exec(f)?.[1] ?? -1);
const tsBase = (base) => base.replace(/\/+$/, '');
const exists = (p) => fs.promises.stat(p).then((s) => s.isFile() ? s : null, () => null);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// The card as found at startup: VAAPI (Linux, /dev/dri) by a 1-frame encode test, then a tiny clip per codec through the
// hardware decoder; else (Windows, or a container given an NVIDIA card) NVENC, on Windows also Quick Sync and AMF (no hardware decode).
let gpuP;
// Windows: 13 s of tiny frames through a job's own arguments; true when the segments come out on the grid.
async function clipOk(enc, test) {
  let dir;
  try {
    fs.mkdirSync(ROOT, { recursive: true });
    dir = fs.mkdtempSync(path.join(ROOT, 'probe-'));
    if (!await test(ffmpegArgs({ src: 'testsrc2=s=256x256:r=24:d=13', dir, seg: 0, d: { video: 'gpu', height: 256, audio: [], subs: [] }, hw: enc }))) return false;
    const lens = [...fs.readFileSync(path.join(dir, 'v.ffm3u8'), 'utf8').matchAll(/#EXTINF:([\d.]+)/g)].map((m) => +m[1]);
    return lens.length === 3 && Math.abs(lens[0] - SEG) < 0.1 && Math.abs(lens[1] - SEG) < 0.1;
  } catch { return false; } finally {
    try { if (dir) fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); } catch { /* still held by an antivirus: LampaServer.exe empties it at start */ }
  }
}
// The encoder that works, or null; test(ffmpeg args) → true when ffmpeg ended well.
export async function findEncoder(vaapi, test, win = process.platform === 'win32') {
  const frame = ['-f', 'lavfi', '-i', 'color=black:s=256x256:d=0.2', '-vf'];
  if (vaapi && await test(['-vaapi_device', VAAPI_DEV, ...frame, 'format=nv12,hwupload', '-frames:v', '1', '-c:v', 'h264_vaapi', '-f', 'null', '-'])) return 'h264_vaapi';
  for (const enc of Object.keys(SYS_ENC)) if (win ? await clipOk(enc, test) : !WIN_ONLY.has(enc) && await test([...frame, 'format=nv12', '-frames:v', '1', '-c:v', enc, ...SYS_ENC[enc], '-f', 'null', '-'])) return enc;
  return null;
}
export function gpuInfo() {
  gpuP ??= (async () => {
    const run = (args, input) => new Promise((ok) => {
      const p = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', ...args], { stdio: ['ignore', 'ignore', 'ignore'], timeout: 30000 }); // AMF can hang on settings a card dislikes
      p.on('error', () => ok(false));
      p.on('exit', (c) => ok(c === 0));
    });
    const enc = await findEncoder(process.platform !== 'win32' && fs.existsSync(VAAPI_DEV), run);
    if (enc !== 'h264_vaapi') return { enc, decoders: [] };
    const decoders = [];
    fs.mkdirSync(ROOT, { recursive: true });
    for (const [codec, soft] of [['h264', 'libx264'], ['hevc', 'libx265'], ['vp9', 'libvpx-vp9'], ['av1', 'libsvtav1']]) {
      const f = path.join(ROOT, 'probe-' + codec + '.mkv');
      if (await run(['-f', 'lavfi', '-i', 'testsrc=s=256x256:d=0.3', '-pix_fmt', 'yuv420p', '-c:v', soft, f]) && await run(['-hwaccel', 'vaapi', '-hwaccel_output_format', 'vaapi', '-hwaccel_device', VAAPI_DEV, '-i', f, '-f', 'null', '-'])) decoders.push(codec);
      fs.rmSync(f, { force: true });
    }
    return { enc, decoders };
  })().then((r) => { console.log('smart: encoder', r.enc ? `${r.enc}${r.enc === 'h264_vaapi' ? ` (${VAAPI_DEV})` : ''}, hardware decode ${r.decoders.join(',') || '-'}` : 'libx264 (cpu), no usable GPU'); return r; });
  return gpuP;
}

const cache = (map, key, make) => {
  if (!map.has(key)) {
    const p = make();
    map.set(key, p);
    p.catch(() => map.delete(key));
    if (map.size > 200) map.delete(map.keys().next().value);
  }
  return map.get(key);
};
// The static ffmpeg's resolver crashes on a hostname (static glibc), so a job's source URL carries the address.
async function ffBase(base) {
  const u = new URL(base);
  if (/^[\d.]+$|^\[/.test(u.hostname)) return tsBase(base);
  return `${u.protocol}//${(await dns.lookup(u.hostname, { family: 4 })).address}:${u.port || 80}`;
}
// ---- URL sources: a TorBox CDN link instead of a torrent file. ffmpeg and ffprobe read it through /smart/raw/<token> on loopback,
// where node does the TLS, the DNS and the host check on every hop (the static ffmpeg can do none of these safely).
const SOURCE_TTL = 6 * 3600e3;
const sources = new Map(); // token -> { url, exp, okAt }
const SELF = () => process.env.SMART_SELF || `http://127.0.0.1:${process.env.PORT || 8790}`;
class SourceError extends Error { constructor(msg, status, retryAfter) { super(msg); this.status = status; this.retryAfter = retryAfter; } }

// The URL as a URL when it may be fetched on a client's word: https, a TorBox CDN host (or a test host), no IP, no port, no credentials.
export function allowedUrl(s, env = process.env.SMART_TEST_HOSTS) {
  let u;
  try { u = new URL(String(s)); } catch { return null; }
  const h = u.hostname.toLowerCase();
  if (u.protocol !== 'https:' || u.username || u.password || /^[\d.]+$/.test(h) || h.includes(':')) return null;
  const extra = String(env || '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
  // a port only for a test host listed with it ("localhost:8443"); the real hosts have none
  if (u.port) return extra.includes(u.host.toLowerCase()) ? u : null;
  // Torrentio's TorBox resolve link (a film's direct_url) only redirects to the CDN; every hop is checked again
  const torrentio = h === 'torrentio.strem.fun' && u.pathname.startsWith('/resolve/torbox/');
  return /^([a-z0-9-]+\.)+tb-cdn\.st$/.test(h) || h === 'api.torbox.app' || torrentio || extra.includes(h) ? u : null;
}
export function registerSource(s) {
  const u = allowedUrl(s);
  // the host only (no path: it carries the link's token), so a new CDN domain shows up in the log
  if (!u) { let h = '?'; try { const x = new URL(String(s)); h = x.protocol + '//' + x.host; } catch {} throw new SourceError('host not allowed: ' + h, 400); }
  const token = createHash('sha256').update(u.href).digest('hex').slice(0, 40);
  for (const [k, v] of sources) if (v.exp < Date.now()) sources.delete(k);
  if (sources.size >= 200) sources.delete(sources.keys().next().value);
  sources.set(token, { url: u.href, exp: Date.now() + SOURCE_TTL, okAt: 0, final: '', finalAt: 0, resolvedAt: 0, backoffUntil: 0, dead: 0 });
  return token;
}
// What the source's last answers say: null while it is usable.
export function sourceState(src) {
  if (src.dead) return new SourceError('the link has expired or is gone (' + src.dead + '), request it again', 410);
  const left = Math.ceil((src.backoffUntil - Date.now()) / 1000);
  return left > 0 ? new SourceError('TorBox is rate limiting this link (429), try again in ' + left + ' s', 429, left) : null;
}
// From `url` on, redirects followed by hand (at most 3) with the host checked on each hop: { r, url } of the first answer that is not a redirect.
async function follow(url, headers, signal) {
  for (let hop = 0; hop <= 3; hop++) {
    if (!allowedUrl(url)) {
      const x = new URL(url);
      // Torrentio answers with a clip instead of the file (downloading_v2, failed_rar_v3, failed_download_v2…): its name is the reason
      if (x.hostname === 'torrentio.strem.fun' && x.pathname.startsWith('/videos/')) throw new SourceError('torrentio: ' + x.pathname.slice(8).replace(/\.mp4$/, ''), 409);
      // host and first path segment only: the rest can carry a key
      throw new SourceError('redirect to a host that is not allowed: ' + x.protocol + '//' + x.host + '/' + x.pathname.split('/')[1], 502);
    }
    const r = await fetch(url, { headers, redirect: 'manual', signal });
    const loc = r.status >= 300 && r.status < 400 && r.headers.get('location');
    if (!loc) return { r, url };
    r.body?.cancel();
    url = new URL(loc, url).href;
  }
  throw new SourceError('too many redirects', 502);
}
const FINAL_TTL = 3 * 3600e3;
// One request to the source. The redirect chain (Torrentio's resolve link, TorBox's requestdl) is walked once and the final CDN URL kept,
// so ffprobe, ffmpeg and every restart read it directly; a 429 backs the source off, a 401/403/404/410 is re-resolved once and then final.
export async function fetchSource(src, headers, signal) {
  const st = sourceState(src);
  if (st) throw st;
  for (let attempt = 0; attempt < 2; attempt++) {
    const fresh = !src.final || Date.now() - src.finalAt > FINAL_TTL;
    if (fresh) src.resolvedAt = Date.now();
    const { r, url } = await follow(fresh ? src.url : src.final, headers, signal);
    if (r.status === 429) {
      src.backoffUntil = Date.now() + Math.min(60, Math.max(5, parseInt(r.headers.get('retry-after'), 10) || 10)) * 1000;
      return r;
    }
    if ([401, 403, 404, 410].includes(r.status)) {
      r.body?.cancel();
      // a kept CDN URL may have died while the link behind it is fine: ask the link again, once
      if (!fresh) { src.final = ''; continue; }
      src.dead = r.status;
      throw sourceState(src);
    }
    if (r.status < 400 && fresh) { src.final = url; src.finalAt = Date.now(); }
    return r;
  }
  throw new SourceError('source did not answer', 502);
}
// TorBox links expire after a few hours: say so instead of failing somewhere inside ffmpeg
async function checkSource(src) {
  const st = sourceState(src);
  if (st) throw st;
  if (Date.now() - src.okAt < 300000) return;
  const r = await fetchSource(src, { Range: 'bytes=0-0' }, AbortSignal.timeout(20000));
  r.body?.cancel();
  if (r.status === 429) throw sourceState(src);
  if (r.status !== 200 && r.status !== 206) throw new SourceError('source answered ' + r.status, 502);
  src.okAt = Date.now();
}
function handleRaw(req, res, token) {
  const src = sources.get(token);
  const ip = req.socket?.remoteAddress || '';
  if (!src || !/^(127\.|::1$|::ffff:127\.)/.test(ip)) { send(res, 404, 'text/plain', 'not found'); return; }
  const abort = new AbortController();
  res.on('close', () => abort.abort());
  fetchSource(src, req.headers.range ? { Range: req.headers.range } : {}, abort.signal).then((r) => {
    const h = {};
    for (const k of ['content-type', 'content-length', 'content-range', 'accept-ranges']) if (r.headers.get(k)) h[k] = r.headers.get(k);
    res.writeHead(r.status, h);
    if (!r.body) return res.end();
    Readable.fromWeb(r.body).on('error', () => res.destroy()).pipe(res);
  }).catch((e) => { if (!res.headersSent) sendErr(res, e); else res.destroy(); });
}
function ffprobeUrl(url) {
  return new Promise((ok, no) => {
    const p = spawn('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_streams', '-show_format', '-show_chapters', url], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = ''; let err = '';
    const t = setTimeout(() => p.kill('SIGKILL'), 60000);
    p.stdout.on('data', (b) => { out += b; });
    p.stderr.on('data', (b) => { err = (err + b).slice(-300); });
    p.on('error', (e) => { clearTimeout(t); no(e); });
    p.on('exit', (c) => { clearTimeout(t); try { c === 0 ? ok(JSON.parse(out)) : no(new Error('ffprobe: ' + (err.trim().split('\n').pop() || c))); } catch (e) { no(e); } });
  });
}

const srcUrl = (base, hash, index) => (sources.has(hash) ? `${SELF()}/smart/raw/${hash}` : `${tsBase(base)}/stream/video?link=${hash}&index=${index}&play`);

const probes = new Map(); // "hash/index" -> promise of the TorrServer ffprobe JSON
const probe = (base, hash, index) => cache(probes, hash + '/' + index, async () => {
  if (sources.has(hash)) return ffprobeUrl(srcUrl(base, hash, index));
  // TorrServer's first ffprobe on a torrent often fails while it still looks for peers
  for (let i = 0; ; i++) {
    const j = await fetch(`${tsBase(base)}/ffp/${hash}/${index}`, { signal: AbortSignal.timeout(60000) }).then((r) => r.json());
    if (j.streams) return j;
    if (i >= 3) throw new Error(j.error || 'no streams');
    await sleep(2000);
  }
});

const indexes = new Map(); // "hash/index" -> promise of mkvIndex, or null when the file has none
const getIndex = (base, hash, index) => cache(indexes, hash + '/' + index, () => mkvIndex(async (start, len) => {
  const r = await fetch(srcUrl(base, hash, index), { headers: { Range: `bytes=${start}-${start + len - 1}` }, signal: AbortSignal.timeout(30000) });
  if (r.status !== 206) { r.body?.cancel(); throw new Error('range read ' + r.status); }
  return Buffer.from(await r.arrayBuffer());
}).catch((e) => { if (e instanceof NoIndex) { console.log('smart: no mkv index,', e.message); return null; } throw e; }));
// a failed read (TorrServer still looking for peers) is not cached: this request falls back to x264, the next one tries again
const indexOf = (base, hash, index) => getIndex(base, hash, index).catch((e) => { console.log('smart: mkv index read failed,', e.message); return undefined; });

export const jobs = new Map();
let tick = 0; // orders job starts and track additions, which can share a millisecond
function stopJob(job, why) {
  clearTimeout(job.addTimer); job.addTimer = null;
  if (job.proc) { job.proc.removeAllListeners('exit'); job.proc.kill('SIGKILL'); job.proc = null; }
  if (job.src) { job.src.destroy(); job.src = null; }
  if (why) console.log('smart: stop', job.key, why, 'speed', job.speed || '-');
}
function dropJob(job, why) {
  stopJob(job, why);
  jobs.delete(job.key);
  fs.rm(job.dir, { recursive: true, force: true }, () => {});
}
export function killAll() { for (const j of [...jobs.values()]) dropJob(j, 'shutdown'); }

export function startJob(job, seg) {
  stopJob(job);
  // retries: on Windows the killed ffmpeg may still hold its files for a moment
  fs.rmSync(job.dir, { recursive: true, force: true, maxRetries: 5 });
  fs.mkdirSync(job.dir, { recursive: true });
  job.failed = false;
  job.start = seg; job.cur = seg; job.done = false; job.paused = false; job.feed = null; job.top = seg - 1; job.cues = {}; job.nStarts++; job.lastStart = ++tick;
  const gen = ++job.gen;
  const copy = job.d.copy;
  // only the audio and subtitle tracks a player asked for are made (15 AAC encodes and 10 WebVTT streams for nobody would slow every start)
  const d = { ...job.d, audio: job.d.audio.filter((a) => job.want.audio.has(a.k)), subs: job.d.subs.filter((x) => job.want.subs.has(x.k)) };
  const nSub = d.subs.length;
  const subFd = (i) => (copy ? 4 + d.audio.length : 3) + i;
  const proc = spawn('ffmpeg', copy ? copyArgs(d) : ffmpegArgs({ src: srcUrl(job.base, job.hash, job.index), dir: job.dir, seg, d, hw: job.hw }),
    { stdio: ['pipe', 'pipe', 'pipe', ...Array(copy ? 1 + d.audio.length + nSub : nSub).fill('pipe')] });
  job.proc = proc;
  console.log('smart: start', job.key, 'from', job.starts[seg] + 's', job.d.video || 'audio', 'audio', d.audio.length + '/' + job.d.audio.length, 'subs', nSub + '/' + job.d.subs.length);
  const alive = () => job.gen === gen;
  proc.stdin.on('error', () => {});
  proc.stdout.on('data', (b) => { const m = /speed=\s*([\d.]+)x/g; let x, last; while ((x = m.exec(String(b)))) last = x[1]; if (last) job.speed = last + 'x'; });
  let err = '';
  proc.stderr.on('data', (b) => { err = (err + b).slice(-400); });
  proc.on('error', (e) => { console.error('smart: ffmpeg', e.message); job.failed = true; job.fails++; job.proc = null; });
  proc.on('exit', (code) => {
    if (!alive()) return;
    job.proc = null;
    if (code === 0) { job.done = true; return; }
    console.error('smart: ffmpeg exit', code, err.trim().split('\n').pop());
    if (job.source && sourceState(job.source)) { job.failed = true; job.fails = 0; return; } // the source said no: segment() relays that, and asks again only once the source is usable
    // a hardware path that dies before its first segment is not used again
    if (job.hw && !copy && job.top < seg) { job.hw = null; job.d = { ...job.d, video: job.d.video && 'x264' }; startJob(job, seg); } else { job.failed = true; job.fails++; }
  });
  d.subs.forEach((x, i) => {
    let text = '';
    const pipe = proc.stdio[subFd(i)];
    job.cues[x.k] = [];
    pipe.on('error', () => {});
    pipe.on('data', (b) => { text += b; if (!text.endsWith('\n') || !alive()) return; job.cues[x.k].push(...parseCues(text)); text = ''; });
  });
  if (!copy) return;
  const abort = new AbortController();
  job.src = { destroy: () => abort.abort() };
  fetch(srcUrl(job.base, job.hash, job.index), { headers: { Range: `bytes=${job.keys[seg].at}-` }, signal: abort.signal }).then((r) => {
    if (!alive()) return;
    // an error page piped into ffmpeg only ends in "End of file": the status is what matters (the source's state is already noted)
    if (r.status !== 206 && r.status !== 200) { r.body?.cancel(); console.error('smart: source answered', r.status); job.failed = true; job.fails++; proc.kill('SIGKILL'); return; }
    proc.stdin.write(job.idx.header);
    // pipe() never ends stdin on a source error: ffmpeg would wait for input forever
    job.feed = Readable.fromWeb(r.body).on('error', () => { if (alive()) proc.kill('SIGKILL'); });
    job.feed.pipe(proc.stdin);
  }).catch(() => { if (alive()) { job.failed = true; job.fails++; } });
  const cutter = (stream, prefix, timescale, tol, shift = 0) => cut(stream, { dir: job.dir, prefix, timescale, starts: job.starts, from: seg, tol, alive, tag: '.' + gen, shift, onSeg: prefix === 'v' ? (k) => { job.top = Math.max(job.top, k); } : undefined }).catch((e) => console.error('smart: cut', e.message));
  cutter(proc.stdio[3], 'v', 90000, 0.02);
  d.audio.forEach((a, i) => { proc.stdio[4 + i].on('error', () => {}); cutter(proc.stdio[4 + i], `a${a.k}_`, 48000, 0.11, (job.d.adelay || 0) / 1000); });
}

const jobKey = (hash, index, d, caps) => `${hash}/${index}/${d.video}-${caps.maxh}-${caps.adelay}/${caps.sid}`;
// keys: the playlist's own segment starts (copy), so the job cuts exactly where the playlist says
export function getJob(base, hash, index, d, caps, seg, hw, idx, keys, starts) {
  const key = jobKey(hash, index, d, caps);
  let job = jobs.get(key);
  if (!job) {
    const mine = [...jobs.values()].filter((j) => j.d.copy === d.copy).sort((a, b) => a.hit - b.hit);
    while (mine.length >= (d.copy ? MAX_COPY : MAX_X264)) { if (Date.now() - mine[0].hit < EVICT_IDLE_MS) return null; dropJob(mine.shift(), 'evicted'); } // all busy: the new viewer waits, jobs do not evict each other in a loop
    const dflt = Math.max(0, d.audio.findIndex((a) => a.def));
    job = { key, base, hash, index, dir: path.join(ROOT, key.replace(/\//g, '-')), d, hw, idx, starts, keys, gen: 0, fails: 0, nStarts: 0, restarts: [], want: { audio: new Set(d.audio.length ? [dflt] : []), subs: new Set() }, source: sources.get(hash), hit: Date.now(), speed: '' };
    jobs.set(key, job);
    startJob(job, seg);
  }
  return job;
}

const MAX_RESTARTS = 8; // per 30 s: a player that seeks that often is not seeking, it is thrashing
function canRestart(job) {
  const now = Date.now();
  job.restarts = job.restarts.filter((t) => now - t < 30000);
  if (job.restarts.length >= MAX_RESTARTS) return false;
  job.restarts.push(now);
  return true;
}
// a track the job does not make yet: add it and start again where the player is
function addTrack(job, kind, k) {
  if (job.want[kind].has(k)) return true;
  if (!canRestart(job)) return false;
  job.want[kind].add(k);
  job.addedAt = ++tick;
  // one start for the tracks asked for together (a voice and its subtitles), and none if a seek has started the job again meanwhile
  if (!job.addTimer) job.addTimer = setTimeout(() => {
    job.addTimer = null;
    if (jobs.get(job.key) === job && job.lastStart < job.addedAt) startJob(job, Math.min(job.cur, job.starts.length - 1));
  }, 150);
  return true;
}
const tooMany = () => new SourceError('too many restarts, the player is seeking too fast', 429, 10);

function sweep() {
  for (const job of jobs.values()) {
    if (Date.now() - job.hit > IDLE_MS) { dropJob(job, 'idle'); continue; }
    let files = [];
    try { files = fs.readdirSync(job.dir); } catch { continue; }
    job.top = Math.max(job.start - 1, ...files.filter((f) => /^v\d+\.(ts|m4s)$/.test(f)).map(num));
    if (job.top >= job.start) job.fails = 0; // it made something since the last start
    let aheadBytes = 0;
    for (const f of files) {
      const n = num(f);
      if (n < 0) continue;
      // already played segments go, the tmpfs is small
      if (n < job.cur - 6) fs.rm(path.join(job.dir, f), () => {});
      else if (n > job.cur) { try { aheadBytes += fs.statSync(path.join(job.dir, f)).size; } catch { /* just renamed */ } }
    }
    if (!job.proc) continue;
    const ahead = (!job.d.copy && job.top > job.cur + AHEAD) || aheadBytes > Math.min(AHEAD_BYTES, BUDGET / 2 / jobs.size);
    // Windows has no SIGSTOP (kill() throws): a copy job is held at its input, which node feeds.
    // shortcut: an x264 job there runs ahead at encode speed into SMART_DIR (LampaServer.exe empties it at start); suspend it if disks fill
    if (process.platform === 'win32') {
      if (job.feed && ahead !== job.paused) { if (ahead) job.feed.unpipe(job.proc.stdin); else job.feed.pipe(job.proc.stdin); job.paused = ahead; }
      continue;
    }
    if (ahead && !job.paused) { job.proc.kill('SIGSTOP'); job.paused = true; }
    else if (!ahead && job.paused) { job.proc.kill('SIGCONT'); job.paused = false; }
  }
}
let timer;
function arm() {
  if (timer) return;
  timer = setInterval(sweep, 1000);
  timer.unref();
}
// ffmpeg children must not outlive node, which is PID 1 or a child of the entrypoint's exec
const bye = () => { killAll(); process.exit(0); };
process.once('SIGTERM', bye);
process.once('SIGINT', bye);
process.once('SIGHUP', bye); // Windows: the console window was closed

const TYPES = { ts: 'video/mp2t', m4s: 'video/mp4', mp4: 'video/mp4' };
// role: 'v' video segment, 'a' audio segment, 'vinit' / 'ainit' init files. Only a video segment may move the job (a seek); audio waits for what the job makes.
export async function segment(res, job, file, n, role, track = 0) {
  if (role !== 'v') return segmentOf(res, job, file, n, role, track);
  // a video request still waiting counts as the player being there: on a slow source it may wait longer than the
  // audio's patience, and audio of the position before a seek then took the job back to it (a seek-back loop, 2026-12-21)
  job.vPending = (job.vPending || 0) + 1;
  try { return await segmentOf(res, job, file, n, role, track); } finally { job.vPending--; }
}

async function segmentOf(res, job, file, n, role, track) {
  // a job that keeps failing is left to the idle sweep: the player's retries do not keep it alive
  const touch = () => { if (!(job.failed && job.fails > MAX_FAILS)) job.hit = Date.now(); };
  touch();
  const video = role === 'v';
  const isInit = role.endsWith('init');
  const t0 = Date.now();
  let ref = job.cur; // where the player was before this request: segments far behind it have been swept
  if (video) { job.cur = n; job.vAt = t0; }
  if ((role === 'a' || role === 'ainit') && !addTrack(job, 'audio', track)) return sendErr(res, tooMany());
  const p = path.join(job.dir, file);
  // up to 90 s (the tunnel ends a request at 100 s): a slow torrent makes a segment slowly, and hls.js does not retry a 404
  for (let i = 0; i < 450; i++) {
    const st = await exists(p);
    if (st) { res.writeHead(200, { 'Content-Type': TYPES[file.split('.').pop()], 'Content-Length': st.size, 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' }); pipeline(fs.createReadStream(p), res, () => {}); return; } // pipeline: a segment swept before it opens is no uncaught ENOENT, and a client that left closes the file
    if (res.destroyed) return; // the player gave up on this request: do not restart ffmpeg for it
    const se = job.source && sourceState(job.source); // the source's own refusal goes to the player as it is
    if (se) return sendErr(res, se);
    if (job.failed && (job.fails > MAX_FAILS || !video)) break;
    // a finished job with a track restart still queued (addTrack's 150 ms batch) is about to run again: wait for it
    if (job.done && !job.proc && !job.addTimer && (isInit || n >= job.starts.length)) break;
    // audio behind the job: after a seek back hls.js may ask for it before the video request that moves the job, so it
    // waits for that (an instant 404 here was fatal for hls.js). Video asked for elsewhere meanwhile: a stale request, 404
    // after ~3 s. No video asked for at all for ~8 s: the audio moves the job itself.
    const audioBehind = role === 'a' && n < job.start;
    const videoLately = (job.vAt || 0) >= t0 - 1000 || job.vPending > 0;
    if (audioBehind && i >= 15 && videoLately && Math.abs(job.cur - n) > 3) break;
    // before the job's start, swept, far past what it will reach soon, or failed (a few tries): encode from there instead
    const lost = (video && (job.failed || n < job.start || n > job.top + 4 || n < ref - 6 || (!job.proc && !job.done))) || (audioBehind && i >= 40 && !videoLately);
    if (lost) { if (jobs.get(job.key) !== job) return send(res, 503, 'text/plain', 'job evicted'); if (!canRestart(job)) return sendErr(res, tooMany()); startJob(job, n); ref = n; } // an evicted job restarted here would live outside jobs, never swept
    touch();
    await sleep(200);
  }
  send(res, 404, 'text/plain', 'segment not available');
}

// Cues of one subtitle segment, once the video of that segment has been cut (the packets lie next to their time in the file).
// Never moves the job: a position it has left behind gets no cues, and a track nobody asked for yet is added.
export async function subSegment(res, job, track, n, d) {
  job.hit = Date.now();
  if (!addTrack(job, 'subs', track)) return sendErr(res, tooMany());
  for (let i = 0; i < 100 && !job.failed && !res.destroyed && n > job.top && n >= job.start; i++) { job.hit = Date.now(); await sleep(100); }
  if (res.destroyed) return;
  const from = job.starts[n]; const to = n + 1 < job.starts.length ? job.starts[n + 1] : d.duration;
  const map = job.d.copy ? TS_OFF : TS_X264;
  send(res, 200, 'text/vtt', `WEBVTT\nX-TIMESTAMP-MAP=MPEGTS:${Math.round(map * 90000)},LOCAL:00:00:00.000\n\n` + (job.cues[track] || []).filter((c) => c.a < to && c.b > from).map((c) => c.blk).join('\n\n') + '\n');
}

// A source or job error to the client: its own status (502 when it has none) and Retry-After when the source asked to wait.
export function sendErr(res, e) {
  const extra = e && e.retryAfter ? { 'Retry-After': String(e.retryAfter) } : {};
  send(res, (e && e.status) || 502, 'text/plain', String((e && e.message) || 'error'), extra);
}
function send(res, code, type, body, extra = {}) {
  res.writeHead(code, { 'Content-Type': type + (type.startsWith('text') || type.includes('json') ? '; charset=utf-8' : ''), 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*', ...extra });
  res.end(body);
}

export function handleSmart(req, res, url, base = process.env.TORRSERVER) {
  if (!url.pathname.startsWith('/smart/')) return false;
  const fail = (e) => { console.error('smart', url.pathname.slice(0, 12), e.message); if (!res.headersSent) sendErr(res, e); else res.destroy(); };
  if (url.pathname === '/smart/caps' && req.method === 'GET') {
    gpuInfo().then((g) => send(res, 200, 'application/json', JSON.stringify({ gpu: g.enc ? g.enc.replace('h264_', '') : 'none', encoders: g.enc ? ['libx264', g.enc] : ['libx264'], decoders: g.decoders }))).catch((e) => { console.error('smart caps', e.message); if (!res.headersSent) send(res, 200, 'application/json', JSON.stringify({ gpu: 'none', encoders: ['libx264'], decoders: [] })); });
    return true;
  }
  let m;
  if ((m = /^\/smart\/raw\/([0-9a-f]{40})$/.exec(url.pathname)) && req.method === 'GET') { handleRaw(req, res, m[1]); return true; }
  // a TorBox link registered for /smart/<token>/0/…; the token is a hash of the link, so the same link gets the same token
  if (url.pathname === '/smart/source' && req.method === 'POST') {
    let body = '';
    req.on('data', (b) => { body += b; if (body.length > 4096) req.destroy(); });
    req.on('end', () => { try { send(res, 200, 'application/json', JSON.stringify({ token: registerSource(JSON.parse(body).url) })); } catch (e) { fail(e.status ? e : new SourceError('bad request', 400)); } });
    return true;
  }
  // the same by GET, for places that only have a URL to give (a playlist item): registers and moves on to the token's master
  if (url.pathname === '/smart/u/master.m3u8' && req.method === 'GET') {
    try {
      const token = registerSource(url.searchParams.get('url'));
      const q = new URLSearchParams(url.searchParams); q.delete('url');
      send(res, 302, 'text/plain', '', { Location: `/smart/${token}/0/master.m3u8?${q}` });
    } catch (e) { fail(e.status ? e : new SourceError('bad request', 400)); }
    return true;
  }
  const r = req.method === 'GET' ? parsePath(url.pathname) : null;
  if (!r) { send(res, 404, 'text/plain', 'not found'); return true; }
  if (!base && !sources.has(r.hash)) { send(res, 503, 'text/plain', 'no TorrServer and no such source'); return true; }
  run(res, url, base, r).catch(fail);
  return true;
}

async function run(res, url, base, r) {
  arm();
  const caps = capsFrom(url.searchParams);
  const src = sources.get(r.hash);
  if (src) { await checkSource(src); src.exp = Date.now() + SOURCE_TTL; }
  const [pr, hw] = await Promise.all([probe(base, r.hash, r.index), caps.gpu ? gpuInfo() : null]);
  // the card is used only when the client asked for it and the server really has one
  const gpu = caps.gpu && hw.enc ? hw : null;
  const isMkv = /matroska|webm/.test(pr.format?.format_name || '');
  const idx = isMkv && !caps.force ? await indexOf(base, r.hash, r.index) : null;
  // the index's own bound check: copy segments must not get too long, the playlist is built from them
  const min = (parseInt(pr.format?.bit_rate, 10) || 0) > 40e6 ? 2 : SEG;
  const keys = idx && bounds(idx.keys, min);
  const gopOk = !!keys && durations(keys.map((k) => k.t), parseFloat(pr.format?.duration) || idx.duration).every((x) => x <= MAX_GOP);
  const d = decide(pr, caps, gpu, gopOk);
  const query = queryOf(caps) + (idx === undefined ? '&force=1' : ''); // the index read failed: the playlist is x264, and its URLs keep it so even when the index reads later
  const direct = src ? src.url : `/ts/stream/video?link=${r.hash}&index=${r.index}&play`; // a source's own link: the player gets the original
  const starts = d.copy ? keys.map((k) => k.t) : fixedStarts(d.duration);
  const durs = durations(starts, d.duration);
  const ext = d.copy ? 'm4s' : 'ts';
  const init = (name) => (d.copy ? name + '?' + query : '');
  switch (r.kind) {
    case 'info.json':
      return send(res, 200, 'application/json', JSON.stringify({ direct: d.direct, url: d.direct ? direct : `/smart/${r.hash}/${r.index}/master.m3u8?${query}`, mode: d.direct ? 'direct' : d.copy ? 'copy' : 'x264', duration: d.duration, audio: d.audio.map((a) => a.name) }));
    case 'master.m3u8':
      if (d.direct) return send(res, 302, 'text/plain', '', { Location: direct });
      if (!d.video || !d.duration) return send(res, 422, 'text/plain', 'no video or duration');
      return send(res, 200, 'application/vnd.apple.mpegurl', masterPlaylist(d, query));
    case 'v.m3u8':
      return send(res, 200, 'application/vnd.apple.mpegurl', mediaPlaylist(durs, (i) => `v${i}.${ext}?${query}`, init('vinit.mp4')));
    case 'amedia':
      if (r.track >= d.audio.length) return send(res, 404, 'text/plain', 'no such track');
      return send(res, 200, 'application/vnd.apple.mpegurl', mediaPlaylist(durs, (i) => `a${r.track}_${i}.${ext}?${query}`, init(`a${r.track}_init.mp4`)));
    case 'smedia':
      if (!d.subs.some((s) => s.k === r.track)) return send(res, 404, 'text/plain', 'no such subtitle');
      return send(res, 200, 'application/vnd.apple.mpegurl', mediaPlaylist(durs, (i) => `s${r.track}_${i}.vtt?${query}`));
    default: {
      if (d.direct || !d.video || r.seg >= starts.length) return send(res, 404, 'text/plain', 'no such segment');
      if (r.kind === 'aseg' && r.track >= d.audio.length) return send(res, 404, 'text/plain', 'no such track');
      if (r.kind === 'sseg' && !d.subs.some((s) => s.k === r.track)) return send(res, 404, 'text/plain', 'no such subtitle');
      if (r.kind === 'init' && (!d.copy || (r.file !== 'vinit.mp4' && r.track >= d.audio.length))) return send(res, 404, 'text/plain', 'no such file');
      if ((r.kind === 'vseg' || r.kind === 'aseg') && r.ext !== ext) return send(res, 404, 'text/plain', 'wrong segment type');
      const key = jobKey(r.hash, r.index, d, caps);
      // only a video segment starts a job (at its position); the others wait a little for one, so a resume at 129 s is not started from 0
      const role = r.kind === 'vseg' ? 'v' : r.kind === 'aseg' ? 'a' : r.kind === 'init' ? (r.file === 'vinit.mp4' ? 'vinit' : 'ainit') : 's';
      for (let i = 0; i < 40 && role !== 'v' && !jobs.has(key) && !res.destroyed; i++) await sleep(100);
      if (res.destroyed) return;
      const job = getJob(src ? base : await ffBase(base), r.hash, r.index, d, caps, role === 'v' ? r.seg : 0, gpu ? gpu.enc : null, idx, keys, starts);
      if (!job) return send(res, 503, 'text/plain', 'too many streams', { 'Retry-After': '10' });
      if (role === 's') return subSegment(res, job, r.track, r.seg, d);
      return segment(res, job, r.file, r.seg, role, r.track);
    }
  }
}

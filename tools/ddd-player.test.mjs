import assert from 'node:assert';
import { read, slice } from './_slice.mjs';

const L = new Function(slice(read('ddd_player.js'), 'ddd-logic') + '\nreturn DddLogic;')();

// seek step: a press is the setting; a hold is duration/1600 (250..10000 ms) times 1,2,4,8,16, 500..60000
assert.strictEqual(L.seekStep(7200000, 0, 5000), 5000);
assert.strictEqual(L.seekStep(7200000, 1, 5000), 4500);
assert.strictEqual(L.seekStep(7200000, 5, 5000), 9000);
assert.strictEqual(L.seekStep(7200000, 15, 5000), 18000);
assert.strictEqual(L.seekStep(7200000, 30, 5000), 36000);
assert.strictEqual(L.seekStep(7200000, 50, 5000), 60000);
assert.strictEqual(L.seekStep(60000, 1, 5000), 500);
assert.strictEqual(L.seekStep(1e9, 1, 5000), 10000);

// AniSkip: only results recorded on a video of this length; types mapped; no length, no match
const ani = { results: [
  { interval: { startTime: 3.2, endTime: 93.2 }, skipType: 'op', episodeLength: 1559.9 },
  { interval: { startTime: 1417, endTime: 1507 }, skipType: 'mixed-ed', episodeLength: 1510 },
  { interval: { startTime: 10, endTime: 20 }, skipType: 'recap', episodeLength: 1560.5 },
  { interval: { startTime: 5, endTime: 5 }, skipType: 'op', episodeLength: 1560 }
] };
assert.deepStrictEqual(L.parseAniSkip(ani, 1560), [
  { type: 'recap', start: 10, end: 20 }, { type: 'op', start: 3.2, end: 93.2 }
].sort((a, b) => a.start - b.start));
assert.deepStrictEqual(L.parseAniSkip(ani, 1510).map((s) => s.type), ['ed']);
assert.deepStrictEqual(L.parseAniSkip(ani, 0), []);

// merge: a type comes from the first answer that has it
const a = [{ type: 'op', start: 5, end: 95 }];
const b = [{ type: 'op', start: 6, end: 96 }, { type: 'ed', start: 1400, end: 1500 }];
assert.deepStrictEqual(L.mergeByType([a, b]), [{ type: 'op', start: 5, end: 95 }, { type: 'ed', start: 1400, end: 1500 }]);
assert.deepStrictEqual(L.combine(a, [{ type: 'op', start: 8, end: 60 }, { type: 'ed', start: 1400, end: 1500 }]), [a[0], { type: 'ed', start: 1400, end: 1500 }]);
assert.deepStrictEqual(L.combine([], b), b);

// series: stubs and credits from 0 dropped, null end = to the end, one-object form (IntroDB)
const ser = L.parseSeries({ intro: [{ start_ms: 30000, end_ms: 90000 }], recap: [{ start_ms: 0, end_ms: 0 }], credits: [{ start_ms: 2800000, end_ms: null }, { start_ms: 0, end_ms: 100000 }] }, 2900);
assert.deepStrictEqual(ser, [{ type: 'op', start: 30, end: 90 }, { type: 'ed', start: 2800, end: 2900 }]);
assert.deepStrictEqual(L.parseSeries({ outro: { start_ms: 3431000, end_ms: 3500000 } }, 3600), [{ type: 'ed', start: 3431, end: 3500 }]);
// an intro or recap without an end is a placeholder, not "to the end": it would skip the whole episode
assert.deepStrictEqual(L.parseSeries({ intro: [{ start_ms: 30000, end_ms: null }], recap: { start_ms: 0, end_ms: null } }, 2900), []);

// inline: Lampa {start,end} and balancers {startTime,endTime}; junk dropped
assert.deepStrictEqual(L.parseInline([{ type: 'op', startTime: 1, endTime: 2 }, { type: 'skip', start: 1, end: 2 }, { type: 'ed', start: 5, end: 4 }, null]), [{ type: 'op', start: 1, end: 2 }]);

// button, auto-skip, target, CH+/CH-
const list = [{ type: 'op', start: 10, end: 100 }, { type: 'ed', start: 1400, end: 1500 }];
assert.strictEqual(L.active(list, 50), list[0]);
assert.strictEqual(L.active(list, 99.5), null);
assert.strictEqual(L.buttonSegment(list, 50, 0), list[0]);
assert.strictEqual(L.buttonSegment(list, 50, 30), null);
assert.strictEqual(L.buttonSegment(list, 20, 30), list[0]);
assert.strictEqual(L.autoSkip(list, 11, [], { op: 2 }), null);
assert.strictEqual(L.autoSkip(list, 12.5, [], { op: 2 }), list[0]);
assert.strictEqual(L.autoSkip(list, 12.5, [list[0]], { op: 0 }), null);
assert.strictEqual(L.autoSkip(list, 50, [], { ed: 0, op: null }), null);
assert.strictEqual(L.skipTarget(1500, 1503), 1503);
assert.strictEqual(L.skipTarget(100, 1503), 100);
assert.strictEqual(L.neighbor(list, 0, 1), list[0]);
assert.strictEqual(L.neighbor(list, 50, 1), list[1]);
assert.strictEqual(L.neighbor(list, 1500, 1), null);
assert.strictEqual(L.neighbor(list, 50, -1), list[0]);
assert.strictEqual(L.neighbor(list, 11, -1), null);

// picture: 16:9 video in a 16:9 window stays; 2.39 forced narrows the height; crop covers; fill stretches; scale scales
const near = (x, y) => assert(Math.abs(x - y) < 1e-6, x + ' vs ' + y);
let p = L.picture(1920, 1080, 1920, 1080, 0, 'fit', 100);
near(p.sx, 1); near(p.sy, 1);
p = L.picture(1920, 1080, 1920, 1080, 2.39, 'fit', 100);
near(p.sx, 1); near(p.sy, (1920 / 2.39) / 1080);
p = L.picture(1920, 1080, 1920, 1080, 4 / 3, 'fit', 100);
near(p.sx, (1080 * 4 / 3) / 1920); near(p.sy, 1);
p = L.picture(1920, 1080, 1920, 800, 0, 'zoom', 100);
near(p.sx, 1080 / 800); near(p.sy, 1080 / 800);
p = L.picture(1920, 1080, 1280, 1080, 0, 'fill', 100);
near(p.sx, 1920 / 1280); near(p.sy, 1);
p = L.picture(1920, 1080, 1920, 1080, 0, 'scale', 120);
near(p.sx, 1.2);
assert.strictEqual(L.picture(1920, 1080, 0, 0, 0, 'fit', 100), null);
assert.strictEqual(L.aspectRatio('16:9'), 16 / 9);
assert.strictEqual(L.aspectRatio('1.85'), 1.85);
assert.strictEqual(L.aspectRatio('auto'), 0);

// speed and subtitle delay
assert.strictEqual(L.speed('1.27'), 1.25);
assert.strictEqual(L.speed('9'), 4);
assert.strictEqual(L.speed('0'), 0.25);
assert.deepStrictEqual(L.subDelay(1350), { ms: 1350, sec: 1, rem: 350 });
assert.deepStrictEqual(L.subDelay(-350), { ms: -350, sec: -1, rem: 650 });
assert.deepStrictEqual(L.subDelay(1337), { ms: 1350, sec: 1, rem: 350 });

// tracks
const tracks = [{ language: 'ru', name: 'Дубляж', extra: { channels: 6, fourCC: 'ac-3' } }, { language: 'en', label: 'Original' }, { language: 'ru', name: 'Закадр' }];
assert.strictEqual(L.trackLabel(tracks[0], 0), 'Дубляж [AC-3 5.1] (ru)');
assert.strictEqual(L.trackLabel({ language: 'ja' }, 3), 'ja (ja)');
assert.strictEqual(L.trackLabel({}, 1), 'Track 2 (und)');
assert.strictEqual(L.pickTrack(tracks, L.trackSig(tracks[2])), 2);
assert.strictEqual(L.pickTrack([tracks[1]], 'en|something else'), 0);
assert.strictEqual(L.pickTrack(tracks, 'ru|nothing'), -1);

// TorrServer
const info = L.streamInfo('http://h:8790/ts/stream/bbb.mp4?link=abcdef&index=2&play');
assert.deepStrictEqual(info, { hash: 'abcdef', index: 2, base: 'http://h:8790/ts' });
assert.strictEqual(L.streamInfo('http://h/video.mp4'), null);
const st = L.torrentStat({ download_speed: 2097152, active_peers: 3, total_peers: 510, connected_seeders: 2, bytes_read: 1000, file_stats: [{ id: 2, length: 4000 }] }, 2);
assert.deepStrictEqual(st, { speed: 2097152, active: 3, peers: 510, seeders: 2, percent: 25 });
assert.strictEqual(L.formatSpeed(2097152), '2.0 MB/s');
assert.strictEqual(L.formatSpeed(23817), '23 KB/s');
assert.strictEqual(L.bufferPercent(30, 120), 25);
// tracks without a language only match each other (97b949c)
const subs = [{ language: 'ru', label: 'Full' }, { language: 'und', label: 'Forced' }, { label: 'Signs' }];
assert.strictEqual(L.pickTrack(subs, L.trackSig({ language: 'ext', label: 'Other' })), -1);
assert.strictEqual(L.pickTrack([subs[0], subs[2]], L.trackSig({ language: 'und', label: 'Other' })), 1);
assert.strictEqual(L.trackSig({ language: 'und', label: 'X' }), L.trackSig({ label: 'x' }));

// chapters: ffprobe parse, names -> segments, chapter list with segments, prev/next
const ch = L.parseChapters({ chapters: [
  { start_time: '90.5', tags: { title: 'Episode' } }, { start_time: '0.000000', tags: { title: 'Opening 1' } },
  { start_time: '1400', tags: { title: 'Ending' } }, { start_time: '1490', tags: { title: 'Intro to Math' } }, { start_time: 'x' }
] });
assert.deepStrictEqual(ch.map((c) => c.start), [0, 90.5, 1400, 1490]);
assert.deepStrictEqual(L.fromChapters(ch, 1500), [{ type: 'op', start: 0, end: 90.5 }, { type: 'ed', start: 1400, end: 1490 }]);
assert.deepStrictEqual(L.fromChapters([{ start: 0, title: 'Preview' }], 0), []);
assert.deepStrictEqual(L.fromChapters([{ start: 100, title: 'Preview' }], 120), [{ type: 'preview', start: 100, end: 120 }]);
const titles = { op: 'Opening', ed: 'Ending', recap: 'Recap', preview: 'Preview', episode: 'Episode' };
assert.deepStrictEqual(L.mergeChapters([], [{ type: 'op', start: 10, end: 100 }, { type: 'ed', start: 1400, end: 1500 }], 1500, titles),
  [{ start: 0, title: 'Episode' }, { start: 10, title: 'Opening' }, { start: 100, title: 'Episode' }, { start: 1400, title: 'Ending' }]);
assert.deepStrictEqual(L.mergeChapters(ch, [], 1500, titles), ch);
assert.strictEqual(L.nextChapter(ch, 0), 90.5);
assert.strictEqual(L.nextChapter(ch, 1490), null);
assert.strictEqual(L.prevChapter(ch, 1000), 90.5);
assert.strictEqual(L.prevChapter(ch, 92), 0);
assert.strictEqual(L.prevChapter(ch, 100), 90.5);
assert.strictEqual(L.prevChapter(ch, 0), null);
assert.strictEqual(L.nextChapter([], 301, 1000), 600);
assert.strictEqual(L.nextChapter([], 950, 1000), 1000);
assert.strictEqual(L.prevChapter([], 650), 300);
assert.strictEqual(L.prevChapter([], 100), 0);

// torrent preload (28be54d): fast link needs no wait; slow one needs the deficit plus 10 s of video
assert.strictEqual(L.preloadBytes(1e9, 1000000, 1e9, 2e6, 1), 0);
const need = L.preloadBytes(1e9, 1000000, 1e9, 5e5, 1);
assert.strictEqual(need, Math.floor(1e9 * (1 - 4e5 / 1e6) + 1e6 * 10));
assert.strictEqual(L.preloadBytes(1e6, 1000000, 100, 0, 1), 100);
assert.strictEqual(L.preloadBytes(0, 1000, 1000, 1, 1), 0);
assert.strictEqual(L.waitSeconds(1000, 300), 4);
assert.strictEqual(L.waitSeconds(0, 300), 0);
assert.strictEqual(L.waitSeconds(10, 0), 0);
assert.strictEqual(L.byteAt(50, 100, 1000), 500);
assert.strictEqual(L.byteAt(0, 100, 1000), 0);

// delay control (DelayLogic)
assert.strictEqual(L.delayStep(0, 1), 50);
assert.strictEqual(L.delayStep(-50, -1), -100);
assert.strictEqual(L.delayHold(0), 50);
assert.strictEqual(L.delayHold(2), 100);
assert.strictEqual(L.delayHold(100), 1000);
assert.strictEqual(L.parseDelay(' +1500 '), 1500);
assert.strictEqual(L.parseDelay('\u2212250'), -250);
assert.strictEqual(L.parseDelay('1.5'), null);
assert.strictEqual(L.delayProgress(0), 200);
assert.strictEqual(L.delayProgress(-10000), 0);
assert.strictEqual(L.delayProgress(99999), 400);
const u = { ms: 'ms', s: 's', min: 'min', h: 'h' };
assert.strictEqual(L.delayFormat(0, u), '0 ms');
assert.strictEqual(L.delayFormat(150, u), '+150 ms');
assert.strictEqual(L.delayFormat(12350, u), '+12.35 s');
assert.strictEqual(L.delayFormat(125500, u), '+2 min 05.50 s');
assert.strictEqual(L.delayFormat(-3725500, u), '\u22121 h 02 min 05.50 s');

// subtitle files
const srt = '1\r\n00:00:01,000 --> 00:00:02,500\r\n<i>Hello</i>\r\nworld\r\n\r\n2\r\n00:01:00,000 --> 00:01:01,000\r\nLater\r\n';
const cues = L.parseCues(srt);
assert.deepStrictEqual(cues, [{ s: 1, e: 2.5, text: 'Hello\nworld' }, { s: 60, e: 61, text: 'Later' }]);
assert.deepStrictEqual(L.cuesAt(cues, 2), ['Hello\nworld']);
assert.deepStrictEqual(L.cuesAt(cues, 3), []);
assert.deepStrictEqual(L.parseCues('WEBVTT\n\n00:01.000 --> 00:02.000\nShort form'), [{ s: 1, e: 2, text: 'Short form' }]);
assert.deepStrictEqual(L.parseCues('Dialogue: 0,0:00:03.50,0:00:05.00,Default,,0,0,0,,{\\an8}Top\\Nline'), [{ s: 3.5, e: 5, text: 'Top\nline' }]);

// an ending that reaches the end of the episode seeks exactly to the duration (59e92e4)
assert.strictEqual(L.skipTarget(1499, 1500), 1500);
assert.strictEqual(L.skipTarget(1496, 1500), 1500);
assert.strictEqual(L.skipTarget(1400, 1500), 1400);
// CH+ does not repeat the chapter it is on (tolerance as the segment keys)
assert.strictEqual(L.nextChapter(ch, 90.2), 1400, 'skips a start within 0.5 s');
// sub-second delay: redraws of the same text queue nothing, so the text shows once, `rem` after it first appeared
let ds = L.delayState('A');
assert.strictEqual(L.delayFeed(ds, 'B', 1000, 500), 'A');
for (let t = 1250; t < 1500; t += 250) assert.strictEqual(L.delayFeed(ds, 'B', t, 500), 'A', 'a redraw at ' + t);
assert.strictEqual(L.delayNext(ds, 1250), 250);
assert.strictEqual(L.delayFeed(ds, 'B', 1500, 500), 'B');
assert.strictEqual(L.delayNext(ds, 1500), -1);
// a text that ends is delayed too, and two quick texts keep their order
ds = L.delayState('');
L.delayFeed(ds, 'X', 0, 900);
L.delayFeed(ds, '', 400, 900);
assert.strictEqual(L.delayDue(ds, 899), '');
assert.strictEqual(L.delayDue(ds, 900), 'X');
assert.strictEqual(L.delayDue(ds, 1300), '');
// no remainder: straight through
ds = L.delayState('A');
assert.strictEqual(L.delayFeed(ds, 'B', 5, 0), 'B');
// audio delay urls
const sm = 'http://h/smart/' + 'a'.repeat(40) + '/2/master.m3u8';
assert.strictEqual(L.isSmart(sm + '?hevc=1'), true);
assert.strictEqual(L.isSmart('http://h/ts/stream/x.mkv?link=' + 'a'.repeat(40) + '&index=2'), false);
assert.strictEqual(L.smartUrl(sm + '?hevc=1&sid=x', 250), sm + '?hevc=1&sid=x&adelay=250');
assert.strictEqual(L.smartUrl(sm + '?hevc=1&adelay=250&sid=x', -100), sm + '?hevc=1&sid=x&adelay=-100');
assert.strictEqual(L.smartUrl(sm + '?adelay=250', 0), sm);
assert.strictEqual(L.smartFromDirect('http://h', { hash: 'abc', index: 2 }, 300, 'hevc=1&maxh=1080&sid=s'), 'http://h/smart/abc/2/master.m3u8?hevc=1&maxh=1080&sid=s&adelay=300');
assert.strictEqual(L.smartFromDirect('http://h', { hash: 'abc', index: 2 }, 0, 'maxh=1080'), 'http://h/smart/abc/2/master.m3u8?maxh=1080');
// the delay bar by mouse: edges, middle, the 50 ms grid
assert.equal(L.delayFromFraction(0), -10000);
assert.equal(L.delayFromFraction(1), 10000);
assert.equal(L.delayFromFraction(0.5), 0);
assert.equal(L.delayFromFraction(0.5076), 150);
assert.equal(L.delayFromFraction(-3), -10000);
console.log('ddd-player: ok');

// a smart stream of a TorrServer file: its torrent for the OSD stats
const si = L.smartInfo('http://h:8790/smart/' + 'a'.repeat(40) + '/3/master.m3u8?h264=1&maxh=1080');
assert.deepStrictEqual(si, { hash: 'a'.repeat(40), index: 3, base: 'http://h:8790/ts' });
assert.strictEqual(L.smartInfo('http://h/smart/u/master.m3u8?x=1'), null);
console.log('smartInfo OK');

// Lampa's own segments: ads stay ads, «intro and other» is the opening in the first half, the ending in the second
assert.deepStrictEqual(L.fromLampa({ ad: [{ start: 300, end: 330 }], skip: [{ start: 0, end: 90 }, { start: 1350, end: 1440 }], duration_ms: 1440000 }, 1440),
  [{ type: 'op', start: 0, end: 90 }, { type: 'ad', start: 300, end: 330 }, { type: 'ed', start: 1350, end: 1440 }]);
assert.deepStrictEqual(L.fromLampa(null, 100), []);
assert.deepStrictEqual(L.fromLampa({ skip: [{ start: 50, end: 40 }] }, 100), []); // a broken one is dropped
console.log('fromLampa OK');

// Lampa's adjust: a list made for a 1440 s video on a 1500 s one (Lampa's mapSegment rules, values worked by hand)
{
  const segs = { duration_ms: 1440000, ad: [{ start: 600, end: 630 }], skip: [{ start: 0, end: 10 }, { start: 90, end: 180 }, { start: 1350, end: 1440 }] };
  assert.deepStrictEqual(L.fromLampa(segs, 1500), [
    { type: 'op', start: 0, end: 10 }, // a logo in the first 30 s stays
    { type: 'op', start: 140, end: 230 }, // the opening moves by part of the difference (credits longer than it)
    { type: 'ad', start: 650, end: 680 },
    { type: 'ed', start: 1392, end: 1500 } // the ending is tied to the file's end
  ]);
  // shorter than the reference, or within 2 s of it: as they are
  assert.deepStrictEqual(L.fromLampa(segs, 1400).map((s) => [s.start, s.end]), [[0, 10], [90, 180], [600, 630], [1350, 1440]]);
  assert.deepStrictEqual(L.fromLampa(segs, 1441).map((s) => [s.start, s.end]), [[0, 10], [90, 180], [600, 630], [1350, 1440]]);
  // no reference length: as they are
  assert.deepStrictEqual(L.fromLampa({ skip: [{ start: 90, end: 180 }] }, 1500), [{ type: 'op', start: 90, end: 180 }]);
}
console.log('lampaAdjust OK');

// timeupdate handler in the player: resume point vs an ad at 0, and auto-skip into the next episode
function dddPlayer(opts) {
  const state = { asked: [], setEnd: 0, next: 0, to: [] };
  const video = { duration: opts.duration, currentTime: opts.currentTime, paused: true, readyState: 4, videoWidth: 1920, videoHeight: 1080, style: { setProperty: function () {} } };
  const store = Object.assign({ ddd_auto_ad: '0' }, opts.store || {});
  const jq = function () {
    const e = {
      length: 0,
      find: function () { return jq(); },
      on: function () { return e; },
      data: function () { return e; },
      css: function () { return e; },
      text: function () { return e; },
      html: function () { return e; },
      append: function () { return e; },
      prepend: function () { return e; },
      remove: function () { return e; },
      show: function () { return e; },
      hide: function () { return e; },
      empty: function () { return e; },
      detach: function () { return e; },
      parent: function () { return jq(); },
      not: function () { return e; },
      is: function () { return false; },
      hasClass: function () { return false; },
      toggleClass: function () { return e; }
    };
    return e;
  };
  const listener = function () {
    const map = {};
    return { map: map, follow: function (name, fn) { map[name] = fn; return this; } };
  };
  const Lampa = {
    Lang: { add: function () {}, translate: function (k) { return k; } },
    Storage: { get: function (name, def) { return Object.prototype.hasOwnProperty.call(store, name) ? store[name] : def; }, set: function () {} },
    SettingsApi: { addComponent: function () {}, addParam: function () {} },
    Player: { listener: listener(), render: function () { return jq(); } },
    PlayerVideo: {
      listener: listener(),
      render: function () { return jq(); },
      video: function () { return video; },
      to: function (t) { state.to.push(t); video.currentTime = t; }
    },
    PlayerPlaylist: {
      canNext: function () { return !!opts.canNext; },
      next: function () { state.next++; }
    },
    Timeline: { setEnd: function () { state.setEnd++; } },
    Reguest: function () {
      this.timeout = function () {};
      this.silent = function (url, ok) { state.asked.push(url); ok(opts.answers[url]); };
    }
  };
  const styles = {};
  const document = {
    getElementById: function (id) { return styles[id] || null; },
    createElement: function () { return {}; },
    head: { appendChild: function (el) { if (el.id) styles[el.id] = el; } }
  };
  const window = { appready: true, Lampa: Lampa, innerWidth: 1920, innerHeight: 1080, addEventListener: function () {} };
  const noop = function () { return 0; };
  new Function('window', 'document', 'Lampa', '$', 'setInterval', 'clearInterval', read('ddd_player.js'))(window, document, Lampa, jq, noop, noop);
  return {
    state: state,
    video: video,
    emit: function (name, data) { assert.ok(Lampa.Player.listener.map[name], name); Lampa.Player.listener.map[name](data); },
    emitVideo: function (name, data) { assert.ok(Lampa.PlayerVideo.listener.map[name], name); Lampa.PlayerVideo.listener.map[name](data); },
    emitTime: function (data) { this.emitVideo('timeupdate', data); }
  };
}
{
  // saved position 10:00 inside the first timeupdate's stale e.current = 0 must not skip the ad at 0..20
  const p = dddPlayer({ duration: 1200, currentTime: 600 });
  p.emit('start', { url: 'u', anime_segments: [{ type: 'ad', startTime: 0, endTime: 20 }] });
  p.emitVideo('loadeddata');
  p.emitTime({ current: 0, duration: 1200 });
  assert.deepStrictEqual(p.state.to, []);
  assert.strictEqual(p.video.currentTime, 600);
}
{
  // auto-skip of end credits moves to the next episode: the old position must not set the new one as watched
  const p = dddPlayer({ duration: 1200, currentTime: 1160, canNext: true, store: { ddd_auto_ed: '0' } });
  p.emit('start', { url: 'u', anime_segments: [{ type: 'ed', startTime: 1100, endTime: 1200 }] });
  p.emitVideo('loadeddata');
  p.emitTime({ current: 1160, duration: 1200 });
  assert.strictEqual(p.state.next, 1);
  assert.strictEqual(p.state.setEnd, 1);
}
{
  // urls in order: Alloha's own ending stays, TheIntroDB only adds the opening; its switch leaves Alloha's marks alone
  const own = 'http://h/skips?url=x', db = 'https://api.theintrodb.org/v4/media?tmdb_id=1';
  const answers = {
    [own]: { credits: [{ start_ms: 1100000, end_ms: 1190000 }] },
    [db]: { intro: [{ start_ms: 10000, end_ms: 70000 }], credits: [{ start_ms: 900000, end_ms: 1000000 }] }
  };
  const play = function (at, store) {
    const p = dddPlayer({ duration: 1200, currentTime: at, answers: answers, store: Object.assign({ ddd_auto_op: '0', ddd_auto_ed: '0' }, store) });
    p.emit('start', { url: 'u', anime_segments: { url: [own, db] } });
    p.emitVideo('loadeddata');
    p.emitTime({ current: at, duration: 1200 });
    return p.state;
  };
  assert.deepStrictEqual(play(20).asked, [own, db]);
  assert.strictEqual(play(20).to.length, 1);
  assert.strictEqual(play(910).to.length, 0);
  assert.strictEqual(play(1110).to.length, 1);
  assert.deepStrictEqual(play(20, { ddd_introdb: false }).asked, [own]);
  assert.strictEqual(play(1110, { ddd_introdb: false }).to.length, 1);
}
console.log('onTime OK');

(function () {
  'use strict';

  if (window.ddd_player_ready) return;
  window.ddd_player_ready = true;

  // Lampa's HlsStream/DashStream.setupAudioTracks defines a non-configurable 'enabled' on each audio track every time the
  // video loads; a second load with the same tracks (an HLS stream with several voices) then throws "Cannot redefine
  // property: enabled" and the player dies. Only that one property, only when Lampa leaves configurable unset.
  (function () {
    var define = Object.defineProperty;
    Object.defineProperty = function (o, p, d) {
      if (p === 'enabled' && d && d.set && d.configurable === undefined && o && typeof o === 'object' && 'id' in o) {
        d = { set: d.set, get: d.get, enumerable: d.enumerable, configurable: true };
      }
      return define.call(Object, o, p, d);
    };
  })();

  // Pure logic of DDD's player (SeekStepLogic, SkipSegmentsLogic, PlayerEnums, TrackLogic), in seconds unless named ms.
  // @module ddd-logic
  var DddLogic = (function () {
    var L = {};
    // ad: Lampa's own «Рекламные вставки» (data.segments.ad), taken over by DDD (fromLampa)
    var types = ['op', 'ed', 'recap', 'preview', 'ad'];
    L.types = types;

    function clamp(v, lo, hi) {
      return Math.max(lo, Math.min(hi, v));
    }

    // Press: the chosen step; hold: duration/1600 clamped, growing with the repeat count
    L.seekStep = function (durationMs, holdRepeat, pressMs) {
      if (!holdRepeat) return pressMs;
      var base = clamp(Math.floor(Math.floor(durationMs / 200) / 8), 250, 10000);
      var mult = holdRepeat < 5 ? 1 : holdRepeat < 15 ? 2 : holdRepeat < 30 ? 4 : holdRepeat < 50 ? 8 : 16;
      return clamp(base * mult, 500, 60000);
    };

    var typeMap = { op: 'op', 'mixed-op': 'op', ed: 'ed', 'mixed-ed': 'ed', recap: 'recap', preview: 'preview', ad: 'ad' };

    function seg(rawType, start, end) {
      var type = typeMap[String(rawType || '').trim().toLowerCase()];
      start = parseFloat(start);
      end = parseFloat(end);
      if (!type || isNaN(start) || isNaN(end) || end <= start || start < 0) return null;
      return { type: type, start: start, end: end };
    }

    function byStart(a, b) {
      return a.start - b.start;
    }

    // ---- Lampa's own segments (Lampa's player Segments: set, adjust, mapSegment, pruneSkipDuplicates), the same rules ----
    // A list made for a video of ref seconds (duration_ms) is moved onto this one: a shorter video keeps it as is (cut at
    // the start), the first 30 s (a logo) stay, the ending is tied to the file's end, the rest moves by the difference
    function lampaHead(skip) {
      var head = null;
      skip.forEach(function (s) { if (!head || (s.start || 0) < (head.start || 0)) head = s; });
      return head;
    }
    function lampaIntro(skip, ref) {
      var head = null, limit = ref > 0 ? ref * 0.45 : Infinity;
      skip.forEach(function (s) {
        var st = s.start || 0;
        if (st < 30 || st > limit) return;
        if (!head || st > (head.start || 0)) head = s;
      });
      return head || lampaHead(skip);
    }
    function lampaTail(skip, ref) {
      var tail = null, limit = ref > 0 ? ref * 0.55 : Infinity;
      skip.forEach(function (s) {
        var st = s.start || 0;
        if (st < 30 || (ref > 0 && st < limit)) return;
        if (!tail || (s.end || 0) > (tail.end || 0)) tail = s;
      });
      return tail;
    }
    function lampaMap(s, duration, ref, isTail, creditRef, tailStart) {
      var start = s.start || 0, end = s.end || 0;
      if (!ref || Math.abs(duration - ref) <= 2) return { start: start, end: end };
      var slack = duration - ref;
      if (slack < 0) return { start: start, end: end };
      if (isTail) {
        var ms = duration - Math.max(1, end - start);
        if (creditRef > 0 && slack < creditRef) ms -= Math.floor(slack * 0.3);
        return { start: Math.max(0, Math.min(duration - 1, ms)), end: duration };
      }
      if (start < 30) return { start: start, end: end };
      var width = end - start || 1, base = duration - (ref - start), c;
      if (slack <= 20 && tailStart > start) {
        var mapped = Math.max(base, start + Math.floor(start / 45) + (slack <= 10 ? Math.floor(slack * 2) : Math.floor(slack * 0.75)));
        c = { start: mapped, end: mapped + width };
      } else {
        c = { start: base, end: duration - (ref - end) };
        if (creditRef > 0 && slack < creditRef) {
          var anchor = start + Math.floor(slack * 0.84);
          var softened = start + Math.floor(start / 45) + Math.floor(slack * 0.52);
          c.start = base > anchor ? anchor : base + Math.floor(slack * 0.2);
          if (slack >= 100 && softened > start && softened < c.start) c.start = softened;
          c.end = c.start + width;
        }
      }
      c.start = Math.max(0, Math.min(duration, c.start));
      c.end = Math.max(c.start + 1, Math.min(duration, c.end));
      return c;
    }
    function lampaKeepEarly(s, list) {
      var st = s.start || 0, en = s.end || 0;
      if (st >= 30) return true;
      for (var i = 0; i < list.length; i++) {
        var os = list[i].start || 0;
        if (os < 30) continue;
        if ((en > os && st < (list[i].end || 0)) || en > os + 15) return false;
      }
      return true;
    }
    function lampaKeep(s, list, anchor, ref) {
      if (!lampaKeepEarly(s, list)) return false;
      return (s.end || 0) >= ref - 60 || (s.start || 0) >= anchor - 1 || (s.end || 0) <= anchor + 15;
    }
    // data.segments ({ad, skip, duration_ms} or a bare duration_ms) on a video of duration s, as Lampa's adjust leaves them
    L.lampaAdjust = function (obj, duration) {
      var ref = 0, origin = { ad: [], skip: [] };
      var ms = function (v) { v = parseFloat(v); return isNaN(v) || v <= 0 ? 0 : v / 1000; };
      if (typeof obj === 'number' || (typeof obj === 'string' && obj && !isNaN(parseFloat(obj)))) ref = ms(obj);
      else if (obj && typeof obj === 'object') {
        Object.keys(obj).forEach(function (k) {
          if (k === 'duration_ms') ref = ms(obj[k]);
          else if (Array.isArray(obj[k])) origin[k] = obj[k].map(function (x) { return { start: parseFloat(x && x.start), end: parseFloat(x && x.end) }; });
        });
      }
      if (!(duration > 0) || !ref) return origin;
      var tail = lampaTail(origin.skip, ref);
      var creditRef = tail ? Math.max(0, (tail.end || 0) - (tail.start || 0)) : 0;
      var tailStart = tail ? tail.start || 0 : 0;
      var tailAtRef = tail && Math.abs((tail.end || 0) - ref) <= 15 && (tail.start || 0) >= ref - Math.max(creditRef, 60) - 15;
      var out = {};
      Object.keys(origin).forEach(function (k) {
        out[k] = origin[k].map(function (x) { return lampaMap(x, duration, ref, tailAtRef && x === tail, creditRef, tailStart); });
      });
      var intro = out.skip && out.skip.length ? lampaIntro(out.skip, ref) : null;
      if (intro) {
        var anchor = intro.start || 0;
        out.skip = out.skip.filter(function (x) { return lampaKeep(x, out.skip, anchor, ref); });
      }
      return out;
    };

    // Lampa's own segments as DDD's: ad stays ad; skip («intro and other») is the opening in the first half of the video,
    // the ending in the second
    L.fromLampa = function (obj, duration) {
      var adj = L.lampaAdjust(obj, duration), out = [];
      (adj.ad || []).forEach(function (o) {
        var s = seg('ad', o.start, o.end);
        if (s) out.push(s);
      });
      (adj.skip || []).forEach(function (o) {
        var s = seg(duration > 0 && (o.start + o.end) / 2 > duration / 2 ? 'ed' : 'op', o.start, o.end);
        if (s) out.push(s);
      });
      return out.sort(byStart);
    };

    // [{type,startTime,endTime}] (YummyAnime, Kodik) or [{type,start,end}] (Lampa)
    L.parseInline = function (arr) {
      var out = [];
      (Array.isArray(arr) ? arr : []).forEach(function (o) {
        if (!o) return;
        var s = seg(o.type, o.startTime != null ? o.startTime : o.start, o.endTime != null ? o.endTime : o.end);
        if (s) out.push(s);
      });
      return out.sort(byStart);
    };

    // AniSkip results recorded on a video of this length (±1.5 s); without a length there is nothing to match
    L.parseAniSkip = function (json, duration) {
      var out = [];
      if (!(duration > 0)) return out;
      ((json && json.results) || []).forEach(function (r) {
        if (!r || !r.interval || !(Math.abs((r.episodeLength || 0) - duration) <= 1.5)) return;
        var s = seg(r.skipType, r.interval.startTime, r.interval.endTime);
        if (s) out.push(s);
      });
      return out.sort(byStart);
    };

    // TheIntroDB v4: intro/recap/credits in ms; null end = to the end (credits only, as online_mod), stubs under 5 s and credits from 0 dropped
    L.parseSeries = function (json, duration) {
      var out = [];
      [['intro', 'op'], ['recap', 'recap'], ['credits', 'ed'], ['outro', 'ed']].forEach(function (k) {
        var v = json && json[k[0]];
        (Array.isArray(v) ? v : v ? [v] : []).forEach(function (o) {
          if (!o) return;
          var start = (o.start_ms || 0) / 1000;
          if (o.end_ms == null && k[1] !== 'ed') return;
          var end = o.end_ms == null ? duration : o.end_ms / 1000;
          if (!(end > 0) || end - start < 5 || (k[1] === 'ed' && start === 0)) return;
          out.push({ type: k[1], start: start, end: end });
        });
      });
      return out.sort(byStart);
    };

    // Each type from the first answer that has it: neighbouring episodes only fill the types the episode lacks
    L.mergeByType = function (lists) {
      var acc = [];
      lists.forEach(function (next) {
        (next || []).forEach(function (s) {
          if (!acc.some(function (a) { return a.type === s.type; })) acc.push(s);
        });
      });
      return acc.sort(byStart);
    };

    // Downloaded segments join the inline ones unless they overlap one by more than 5 s or sit inside it
    L.combine = function (inline, downloaded) {
      if (!inline.length || !downloaded.length) return inline.length ? inline : downloaded;
      var extra = downloaded.filter(function (d) {
        return !inline.some(function (i) {
          return Math.min(i.end, d.end) - Math.max(i.start, d.start) > 5 || (d.start >= i.start && d.end <= i.end);
        });
      });
      return inline.concat(extra).sort(byStart);
    };

    // The segment holding the position; the last second is not worth a button
    L.active = function (list, pos) {
      for (var i = 0; i < list.length; i++) if (pos >= list[i].start && pos < list[i].end - 1) return list[i];
      return null;
    };

    // buttonSec 0: the whole segment, else that many seconds from its start
    L.buttonSegment = function (list, pos, buttonSec) {
      var s = L.active(list, pos);
      return s && (!(buttonSec > 0) || pos < s.start + buttonSec) ? s : null;
    };

    // delays: {type: seconds or null (off)}; skipped: segments already jumped over
    L.autoSkip = function (list, pos, skipped, delays) {
      var s = L.active(list, pos);
      if (!s || skipped.indexOf(s) >= 0) return null;
      var d = delays[s.type];
      return d == null || pos < s.start + d ? null : s;
    };

    // An end near the video's end means its very end (a seek into the last seconds hangs HLS in DDD)
    L.skipTarget = function (end, duration) {
      return duration > 0 && end >= duration - 5 ? duration : end;
    };

    // CH+ / CH-: the next segment start, or the start of the current/previous one (3 s grace)
    L.neighbor = function (list, pos, dir) {
      var i;
      if (dir > 0) {
        for (i = 0; i < list.length; i++) if (list[i].start > pos + 0.5) return list[i];
        return null;
      }
      for (i = list.length - 1; i >= 0; i--) if (list[i].start < pos - 3) return list[i];
      return null;
    };

    // CSS scale of the <video> (laid out to fit the window, object-fit: contain) for a forced aspect and zoom mode
    L.picture = function (W, H, vw, vh, aspect, zoom, pct) {
      if (!(W > 0 && H > 0 && vw > 0 && vh > 0)) return null;
      var a0 = vw / vh;
      var A = aspect > 0 ? aspect : a0;
      var dw = W / H > a0 ? H * a0 : W;
      var dh = W / H > a0 ? H : W / a0;
      var tw = W / H > A ? H * A : W;
      var th = W / H > A ? H : W / A;
      var sx = tw / dw;
      var sy = th / dh;
      if (zoom === 'zoom') {
        var k = Math.max(W / tw, H / th);
        sx *= k;
        sy *= k;
      } else if (zoom === 'fill') {
        sx = W / dw;
        sy = H / dh;
      } else if (zoom === 'scale') {
        var p = clamp(parseFloat(pct) || 100, 50, 300) / 100;
        sx *= p;
        sy *= p;
      }
      return { sx: sx, sy: sy };
    };

    // '16:9' / '1.85' / 'auto' -> ratio or 0
    L.aspectRatio = function (v) {
      var m = /^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/.exec(String(v));
      if (m) return parseFloat(m[1]) / parseFloat(m[2]);
      var n = parseFloat(v);
      return n > 0 ? n : 0;
    };

    // 0.25..4.00, step 0.05
    L.speed = function (v) {
      v = parseFloat(v);
      if (isNaN(v)) return 1;
      return clamp(Math.round(v / 0.05) * 0.05, 0.25, 4);
    };

    // Subtitle delay in ms (50 ms steps): whole seconds go to Lampa's own shift, the rest delays the cue on screen
    L.subDelay = function (ms) {
      ms = Math.round((parseFloat(ms) || 0) / 50) * 50;
      var sec = Math.floor(ms / 1000);
      return { ms: ms, sec: sec, rem: ms - sec * 1000 };
    };


    // und/ext/none count as no language: such tracks only match each other (DDD 97b949c)
    function lang(t) {
      var l = String((t && (t.language || t.lang)) || '').toLowerCase();
      return l === 'und' || l === 'ext' || l === 'none' || l === 'zxx' ? '' : l;
    }

    L.trackSig = function (t) {
      var name = String((t && (t.label || t.name)) || '').trim().toLowerCase();
      return lang(t) + '|' + name;
    };

    // «Title [tech] (lang)» as DDD builds it; tech from Lampa's extra (fourCC, channels) when it has them
    L.trackLabel = function (t, index) {
      var lang = (t && (t.language || t.lang)) || 'und';
      var title = String((t && (t.label || t.name)) || '').trim();
      var x = (t && t.extra) || {};
      var tech = [];
      if (x.fourCC) tech.push(String(x.fourCC).toUpperCase());
      var ch = parseInt(x.channels, 10);
      if (ch > 0) tech.push(ch === 6 ? '5.1' : ch === 8 ? '7.1' : ch === 2 ? '2.0' : ch === 1 ? '1.0' : ch + 'ch');
      if (!title) title = lang !== 'und' && lang !== 'ext' ? lang : 'Track ' + (index + 1);
      return title + (tech.length ? ' [' + tech.join(' ') + ']' : '') + ' (' + lang + ')';
    };

    // The remembered track in a new list: the same signature, else the same language when it is the only one
    L.pickTrack = function (tracks, sig) {
      var i;
      for (i = 0; i < tracks.length; i++) if (L.trackSig(tracks[i]) === sig) return i;
      var want = String(sig).split('|')[0];
      var same = [];
      tracks.forEach(function (t, n) {
        if (lang(t) === want) same.push(n);
      });
      return same.length === 1 ? same[0] : -1;
    };

    // TorrServer stream url (…/stream/name?link=<hash>&index=N&play) -> {hash, index, base}
    L.streamInfo = function (url) {
      url = String(url || '');
      var at = url.indexOf('/stream/');
      var h = /[?&]link=([^&#]+)/.exec(url);
      if (at < 0 || !h) return null;
      var idx = /[?&]index=(\d+)/.exec(url);
      return { hash: decodeURIComponent(h[1]), index: idx ? parseInt(idx[1], 10) : 0, base: url.slice(0, at) };
    };

    // The page's smart stream of a TorrServer file (/smart/<hash>/<index>/master.m3u8): the torrent behind it, for its stats
    L.smartInfo = function (url) {
      var m = /^(.*)\/smart\/([0-9a-f]{40})\/(\d+)\/master\.m3u8(\?|$)/.exec(String(url || ''));
      return m ? { hash: m[2], index: parseInt(m[3], 10), base: m[1] + '/ts' } : null;
    };

    // TorrServer "get" answer -> speed (B/s), peers, % of the file (read bytes over the file's length)
    L.torrentStat = function (json, index) {
      if (!json || typeof json !== 'object') return null;
      var file = null;
      (json.file_stats || []).forEach(function (f) {
        if (f && f.id === index) file = f;
      });
      var total = (file && file.length) || json.torrent_size || 0;
      var done = json.loaded_size || json.bytes_read || 0;
      return {
        speed: json.download_speed || 0,
        active: json.active_peers || 0,
        peers: json.total_peers || 0,
        seeders: json.connected_seeders || 0,
        percent: total > 0 ? clamp(Math.round(done / total * 100), 0, 100) : 0
      };
    };

    L.formatSpeed = function (bps) {
      return bps >= 1048576 ? (bps / 1048576).toFixed(1) + ' MB/s' : Math.round(bps / 1024) + ' KB/s';
    };

    // Buffered end over duration, in percent
    L.bufferPercent = function (end, duration) {
      return duration > 0 ? clamp(Math.round(end / duration * 100), 0, 100) : 0;
    };

    // ---- chapters (ChapterLogic, SkipSegmentsLogic.fromChapters/mergeChapters) ----

    // ffprobe's chapters -> [{start, title}] in seconds
    L.parseChapters = function (json) {
      var out = [];
      ((json && json.chapters) || []).forEach(function (c) {
        var start = parseFloat(c && c.start_time);
        if (isNaN(start) || start < 0) return;
        out.push({ start: start, title: String((c.tags && (c.tags.title || c.tags.TITLE)) || '') });
      });
      return out.sort(byStart);
    };

    // The whole chapter name (plus a number) decides, so «Intro to X» is not an opening
    var chapterTypes = [
      ['op', /^(op|opening|intro|opening credits|опенинг|заставка)\s*\d*$/],
      ['ed', /^(ed|ending|outro|credits|end credits|ending credits|эндинг|титры)\s*\d*$/],
      ['recap', /^(recap|previously|пересказ|ранее)$/],
      ['preview', /^(preview|next episode|next episode preview|превью|анонс)$/]
    ];

    // A chapter lasts to the next one, the last to the end of the video
    L.fromChapters = function (chapters, duration) {
      var out = [];
      chapters.forEach(function (ch, i) {
        var title = String(ch.title || '').trim().toLowerCase();
        var type = null;
        chapterTypes.forEach(function (k) {
          if (!type && k[1].test(title)) type = k[0];
        });
        var end = i + 1 < chapters.length ? chapters[i + 1].start : duration;
        if (type && end > ch.start) out.push({ type: type, start: ch.start, end: end });
      });
      return out;
    };

    // File chapters plus segments as chapters: a name at the segment's start, «episode» at its end
    L.mergeChapters = function (container, segments, duration, titles) {
      if (!segments.length) return container;
      var out = container.slice();
      var near = function (s) {
        return out.some(function (c) { return Math.abs(c.start - s) < 1.5; });
      };
      segments.forEach(function (s) {
        if (!near(s.start)) out.push({ start: s.start, title: titles[s.type] || titles.op });
      });
      segments.forEach(function (s) {
        if (duration > 0 && s.end >= duration - 1) return;
        if (!near(s.end)) out.push({ start: s.end, title: titles.episode });
      });
      if (!container.length && !near(0)) out.push({ start: 0, title: titles.episode });
      return out.sort(byStart);
    };

    var CHUNK = 300;

    // CH+: the next chapter start; without chapters the next 5-minute block
    L.nextChapter = function (chapters, pos, duration) {
      if (!chapters.length) {
        var n = (Math.floor(pos / CHUNK) + 1) * CHUNK;
        return duration > 0 ? Math.min(n, duration) : n;
      }
      for (var i = 0; i < chapters.length; i++) if (chapters[i].start > pos + 0.5) return chapters[i].start;
      return null;
    };

    // CH-: restarts the chapter, within 3 s of its start goes to the one before
    L.prevChapter = function (chapters, pos) {
      if (!chapters.length) return Math.max(0, (Math.floor(pos / CHUNK) - 1) * CHUNK);
      var cur = -1;
      chapters.forEach(function (c, i) {
        if (c.start < pos) cur = i;
      });
      if (cur < 0) return null;
      return chapters[cur > 0 && pos - chapters[cur].start < 3 ? cur - 1 : cur].start;
    };

    // ---- torrent preload wait (TorrentLogic.preloadBytes/waitSeconds/byteAt) ----

    // Bytes to have before the start so the download does not fall behind to the end of the file; 0: no wait needed
    L.preloadBytes = function (fileSize, durationMs, remaining, speed, rate) {
      if (!(fileSize > 0 && durationMs > 0 && remaining > 0)) return 0;
      var bitrate = fileSize * 1000 / durationMs * Math.max(rate || 1, 0.1);
      var sp = speed * 0.8;
      if (sp >= bitrate) return 0;
      return Math.min(remaining, Math.floor(remaining * (1 - sp / bitrate) + bitrate * 10));
    };

    L.waitSeconds = function (missing, speed) {
      return missing <= 0 || speed <= 0 ? 0 : Math.ceil(missing / speed);
    };

    L.byteAt = function (pos, duration, size) {
      return duration > 0 && pos > 0 && size > 0 ? Math.min(size - 1, Math.floor(size * pos / duration)) : 0;
    };

    // ---- delay control (DelayLogic) ----

    L.delayStep = function (ms, dir) {
      return ms + dir * 50;
    };

    // Held at the edge: 50 ms per tick, up to 1 s after ~2 s
    L.delayHold = function (tick) {
      return 50 * Math.min(1 + Math.floor(tick / 2), 20);
    };

    L.parseDelay = function (text) {
      var m = /^[+\-]?\d+$/.exec(String(text).trim().replace('−', '-'));
      return m ? parseInt(m[0].replace(/^\+/, ''), 10) : null;
    };

    // The slider always spans -10..+10 s, 0 in the middle: 0..400
    // a click or drag on the bar: 0..1 of its width → −10…+10 s on the 50 ms grid
    L.delayFromFraction = function (f) {
      return Math.round((clamp(f, 0, 1) * 20000 - 10000) / 50) * 50;
    };

    L.delayProgress = function (ms) {
      return Math.round((clamp(ms, -10000, 10000) + 10000) / 50);
    };

    // "0 ms", "+150 ms", "+12.35 s", "+2 min 05.50 s", "-1 h 02 min 05.50 s"; u: {ms, s, min, h}
    L.delayFormat = function (ms, u) {
      var sign = ms > 0 ? '+' : ms < 0 ? '−' : '';
      var abs = Math.abs(ms);
      if (abs < 1000) return sign + abs + ' ' + u.ms;
      var cs = Math.floor((abs + 5) / 10);
      var sec = ((cs % 6000) / 100).toFixed(2);
      if (sec.length < 5) sec = '0' + sec;
      var totalMin = Math.floor(cs / 6000);
      if (!totalMin) return sign + (cs / 100).toFixed(2) + ' ' + u.s;
      if (totalMin < 60) return sign + totalMin + ' ' + u.min + ' ' + sec + ' ' + u.s;
      var mm = totalMin % 60;
      return sign + Math.floor(totalMin / 60) + ' ' + u.h + ' ' + (mm < 10 ? '0' : '') + mm + ' ' + u.min + ' ' + sec + ' ' + u.s;
    };

    // ---- sub-second subtitle delay: Lampa rewrites its text every timeupdate, so a text is queued once, when it first appears ----

    L.delayState = function (shown) {
      return { src: shown, shown: shown, queue: [] };
    };

    // What Lampa's line holds now; the same text again (a redraw) queues nothing
    L.delayFeed = function (st, src, now, rem) {
      if (src !== st.src) {
        st.src = src;
        if (rem > 0) st.queue.push({ text: src, due: now + rem });
        else {
          st.queue = [];
          st.shown = src;
        }
      }
      return L.delayDue(st, now);
    };

    // The text that is due at `now`
    L.delayDue = function (st, now) {
      while (st.queue.length && st.queue[0].due <= now) st.shown = st.queue.shift().text;
      return st.shown;
    };

    // ms until the next queued text is due; -1: nothing queued
    L.delayNext = function (st, now) {
      return st.queue.length ? Math.max(0, st.queue[0].due - now) : -1;
    };

    // ---- audio delay through the server's smart stream (/smart/<hash>/<index>/master.m3u8?...&adelay=<ms>) ----

    L.isSmart = function (url) {
      return /\/smart\/[0-9a-f]{40}\/\d+\/master\.m3u8(\?|$)/.test(String(url || ''));
    };

    // The smart url with its adelay replaced (0 drops it)
    L.smartUrl = function (url, ms) {
      var at = String(url).indexOf('?');
      var base = at < 0 ? url : url.slice(0, at);
      var q = (at < 0 ? '' : url.slice(at + 1)).split('&').filter(function (x) { return x && !/^adelay=/.test(x); });
      if (ms) q.push('adelay=' + ms);
      return base + (q.length ? '?' + q.join('&') : '');
    };

    // A direct TorrServer stream as a smart one: caps is the query of what this browser can play
    L.smartFromDirect = function (origin, info, ms, caps) {
      return origin + '/smart/' + info.hash + '/' + info.index + '/master.m3u8?' + caps + (ms ? '&adelay=' + ms : '');
    };

    // ---- subtitle files (SRT, VTT, ASS) for the second subtitle line ----

    function clock(v) {
      var m = /^(?:(\d+):)?(\d{1,2}):(\d{2})(?:[.,](\d{1,3}))?$/.exec(v.trim());
      if (!m) return NaN;
      return (+m[1] || 0) * 3600 + (+m[2]) * 60 + (+m[3]) + (m[4] ? parseFloat('0.' + m[4]) : 0);
    }

    function plain(text) {
      return text.replace(/\{[^}]*\}/g, '').replace(/\\N/g, '\n').replace(/<[^>]+>/g, '').trim();
    }

    L.parseCues = function (text) {
      var out = [];
      text = String(text || '').replace(/\r\n?/g, '\n');
      if (/^Dialogue:/m.test(text)) {
        text.split('\n').forEach(function (line) {
          var m = /^Dialogue:\s*(?:[^,]*,){1}([^,]*),([^,]*),(?:[^,]*,){6}(.*)$/.exec(line);
          if (m) out.push({ s: clock(m[1]), e: clock(m[2]), text: plain(m[3]) });
        });
      } else {
        text.split(/\n{2,}/).forEach(function (block) {
          var lines = block.split('\n');
          for (var i = 0; i < lines.length; i++) {
            var m = /^\s*([\d:.,]+)\s*-->\s*([\d:.,]+)/.exec(lines[i]);
            if (m) {
              out.push({ s: clock(m[1]), e: clock(m[2]), text: plain(lines.slice(i + 1).join('\n')) });
              break;
            }
          }
        });
      }
      return out.filter(function (c) { return c.text && c.e > c.s; });
    };

    L.cuesAt = function (cues, t) {
      var out = [];
      cues.forEach(function (c) {
        if (t >= c.s && t < c.e) out.push(c.text);
      });
      return out;
    };

    return L;
  })();
  // @end ddd-logic

  var work = null; // the playing item (Player 'start' data)
  var segs = [];
  var skipped = [];
  var token = 0;
  var layer = null;
  var skipBtn = null;
  var seekBox = null;
  var osd = null;
  var timers = {};
  var seekPending = null;
  var swallowEnter = false;
  var hold = { key: 0, time: 0, count: 0 };
  var watchedDone = false;
  var trackBase = '';
  var trackSel = -1;
  var trackList = [];
  var aniCache = {};
  var chapters = []; // from TorrServer's ffprobe: [{start, title}]
  var extSegs = []; // segments from the balancers, AniSkip, TheIntroDB
  var lampaSegs = null; // Lampa's own data.segments of the playing item ({ad, skip}), taken in onCreate
  var strip = null;
  var sub2 = null;
  var subList = [];
  var webSubs = []; // webOS: the subtitles inside the file, a list of its own with no 'subs' event
  var subSel = null;
  var extras = []; // second, third… subtitle lines shown with the main one
  var lastJson = null; // the last TorrServer answer for the playing stream
  var waitSec = 0; // torrent preload wait (0: none)
  var pre = { done: true, holding: false, since: 0 };
  var delayDlg = null;

  function guard(fn) {
    return function () {
      try {
        return fn.apply(this, arguments);
      } catch (e) {
        return undefined;
      }
    };
  }

  function store(name, def) {
    return Lampa.Storage.get(name, def);
  }

  function flag(name, def) {
    var v = store(name, def);
    return v === true || v === 'true';
  }

  function num(name, def) {
    var v = parseFloat(store(name, def));
    return isNaN(v) ? def : v;
  }

  function video() {
    return Lampa.PlayerVideo && Lampa.PlayerVideo.video ? Lampa.PlayerVideo.video() : null;
  }

  function ctrl() {
    return Lampa.Controller && Lampa.Controller.enabled ? Lampa.Controller.enabled().name : '';
  }

  function iptv() {
    return Boolean(Lampa.PlayerIPTV && Lampa.PlayerIPTV.playning && Lampa.PlayerIPTV.playning());
  }

  function timeText(s) {
    s = Math.max(0, Math.round(s));
    var h = Math.floor(s / 3600);
    var m = Math.floor(s % 3600 / 60);
    var r = s % 60;
    return (h ? h + ':' + (m < 10 ? '0' : '') : '') + m + ':' + (r < 10 ? '0' : '') + r;
  }

  // ---- text ----

  var STR = {
    ddd_title: ['Плеер DDD', 'DDD player', 'Плеєр DDD', 'Плэер DDD'],
    ddd_sec_keys: ['Пульт и перемотка', 'Remote and seeking', 'Пульт і перемотування', 'Пульт і перамотка'],
    ddd_keys: ['Кнопки как в DDD', 'DDD-style keys', 'Кнопки як у DDD', 'Кнопкі як у DDD'],
    ddd_keys_d: ['Влево/вправо перематывают без панели, OK, вверх, CH+/CH-, «Следующая/Предыдущая»', 'Left/right seek without the panel, OK, up, CH+/CH-, next/previous', 'Вліво/вправо перемотують без панелі, OK, вгору, CH+/CH-, «Наступна/Попередня»', 'Улева/управа перамотваюць без панэлі, OK, уверх, CH+/CH-, «Наступная/Папярэдняя»'],
    ddd_seek_step: ['Шаг перемотки, с', 'Seek step, s', 'Крок перемотування, с', 'Крок перамоткі, с'],
    ddd_ok_action: ['OK при скрытой панели', 'OK with the panel hidden', 'OK, коли панель прихована', 'OK, калі панэль схаваная'],
    ddd_ok_both: ['Пауза и панель', 'Pause and controls', 'Пауза і панель', 'Паўза і панэль'],
    ddd_ok_pause: ['Только пауза', 'Pause only', 'Лише пауза', 'Толькі паўза'],
    ddd_ok_panel: ['Только панель', 'Controls only', 'Лише панель', 'Толькі панэль'],
    ddd_sec_skip: ['Пропуск опенинга, эндинга, пересказа', 'Skipping openings, endings, recaps', 'Пропуск опенінгу, ендінгу, переказу', 'Пропуск опенінга, эндынга, пераказу'],
    ddd_skip: ['Кнопка пропуска', 'Skip button', 'Кнопка пропуску', 'Кнопка пропуску'],
    ddd_skip_d: ['Сегменты от Lampa, балансеров, AniSkip и TheIntroDB; OK пропускает, пока кнопка видна', 'Segments from Lampa, balancers, AniSkip and TheIntroDB; OK skips while the button shows', 'Сегменти від Lampa, балансерів, AniSkip і TheIntroDB; OK пропускає, поки кнопку видно', 'Сегменты ад Lampa, балансераў, AniSkip і TheIntroDB; OK прапускае, пакуль кнопка бачная'],
    ddd_skip_btn: ['Кнопка видна, с', 'Button shown for, s', 'Кнопку видно, с', 'Кнопка бачная, с'],
    ddd_skip_all: ['Весь сегмент', 'Whole segment', 'Увесь сегмент', 'Увесь сегмент'],
    ddd_marks: ['Метки на полосе перемотки', 'Marks on the seek bar', 'Мітки на смузі перемотування', 'Меткі на паласе перамоткі'],
    ddd_aniskip: ['AniSkip (аниме)', 'AniSkip (anime)', 'AniSkip (аніме)', 'AniSkip (анімэ)'],
    ddd_introdb: ['TheIntroDB (сериалы)', 'TheIntroDB (series)', 'TheIntroDB (серіали)', 'TheIntroDB (серыялы)'],
    ddd_auto_op: ['Автопропуск опенинга', 'Auto-skip opening', 'Автопропуск опенінгу', 'Аўтапропуск опенінга'],
    ddd_auto_ed: ['Автопропуск эндинга', 'Auto-skip ending', 'Автопропуск ендінгу', 'Аўтапропуск эндынга'],
    ddd_auto_recap: ['Автопропуск пересказа', 'Auto-skip recap', 'Автопропуск переказу', 'Аўтапропуск пераказу'],
    ddd_auto_preview: ['Автопропуск превью', 'Auto-skip preview', 'Автопропуск прев’ю', 'Аўтапропуск прэв’ю'],
    ddd_off: ['Выкл', 'Off', 'Вимк', 'Выкл'],
    ddd_now: ['Сразу', 'At once', 'Одразу', 'Адразу'],
    ddd_sec_audio: ['Звук и просмотр', 'Audio and watching', 'Звук і перегляд', 'Гук і прагляд'],
    ddd_audio_mem: ['Запоминать озвучку и субтитры', 'Remember the voice and subtitles', 'Запам’ятовувати озвучку й субтитри', 'Запамінаць агучку і субтытры'],
    ddd_mem_playlist: ['В плейлисте', 'In the playlist', 'У плейлисті', 'У плэйлісце'],
    ddd_mem_title: ['Для тайтла', 'Per title', 'Для тайтлу', 'Для тайтла'],
    ddd_watched: ['Серия просмотрена с 96%', 'Episode watched from 96%', 'Серію переглянуто з 96%', 'Серыя прагледжана з 96%'],
    ddd_sec_sub: ['Субтитры', 'Subtitles', 'Субтитри', 'Субтытры'],
    ddd_sub_style: ['Свой стиль субтитров', 'Own subtitle style', 'Свій стиль субтитрів', 'Свой стыль субтытраў'],
    ddd_sub_size: ['Размер, %', 'Size, %', 'Розмір, %', 'Памер, %'],
    ddd_sub_color: ['Цвет текста', 'Text colour', 'Колір тексту', 'Колер тэксту'],
    ddd_sub_bg: ['Подложка', 'Background', 'Підкладка', 'Падкладка'],
    ddd_sub_edge: ['Контур', 'Edge', 'Контур', 'Контур'],
    ddd_sub_bottom: ['Отступ снизу, %', 'Bottom offset, %', 'Відступ знизу, %', 'Водступ знізу, %'],
    ddd_sub_delay: ['Задержка, мс (шаг 50)', 'Delay, ms (step 50)', 'Затримка, мс (крок 50)', 'Затрымка, мс (крок 50)'],
    ddd_sub_delay_d: ['Целые секунды сдвигают реплики, доли секунды задерживают показ', 'Whole seconds shift the cues, the rest delays their appearance', 'Цілі секунди зсувають репліки, частки секунди затримують показ', 'Цэлыя секунды зрушваюць рэплікі, долі секунды затрымліваюць паказ'],
    ddd_white: ['Белый', 'White', 'Білий', 'Белы'],
    ddd_yellow: ['Жёлтый', 'Yellow', 'Жовтий', 'Жоўты'],
    ddd_green: ['Зелёный', 'Green', 'Зелений', 'Зялёны'],
    ddd_cyan: ['Голубой', 'Cyan', 'Блакитний', 'Блакітны'],
    ddd_none: ['Нет', 'None', 'Немає', 'Няма'],
    ddd_black: ['Чёрная', 'Black', 'Чорна', 'Чорная'],
    ddd_dim: ['Полупрозрачная', 'Translucent', 'Напівпрозора', 'Паўпразрыстая'],
    ddd_outline: ['Обводка', 'Outline', 'Обведення', 'Абводка'],
    ddd_shadow: ['Тень', 'Shadow', 'Тінь', 'Цень'],
    ddd_sec_pic: ['Картинка и скорость', 'Picture and speed', 'Зображення і швидкість', 'Выява і хуткасць'],
    ddd_aspect: ['Соотношение сторон', 'Aspect ratio', 'Співвідношення сторін', 'Суадносіны бакоў'],
    ddd_auto: ['Авто', 'Auto', 'Авто', 'Аўта'],
    ddd_zoom: ['Масштаб', 'Zoom', 'Масштаб', 'Маштаб'],
    ddd_zoom_fit: ['Вписать', 'Fit', 'Вписати', 'Упісаць'],
    ddd_zoom_zoom: ['Обрезать', 'Crop', 'Обрізати', 'Абрэзаць'],
    ddd_zoom_fill: ['Растянуть', 'Stretch', 'Розтягнути', 'Расцягнуць'],
    ddd_zoom_scale: ['Свой, %', 'Custom, %', 'Свій, %', 'Свой, %'],
    ddd_scale: ['Свой масштаб, %', 'Custom scale, %', 'Свій масштаб, %', 'Свой маштаб, %'],
    ddd_speed: ['Скорость', 'Speed', 'Швидкість', 'Хуткасць'],
    ddd_default: ['Как в Lampa', 'Lampa default', 'Як у Lampa', 'Як у Lampa'],
    ddd_sec_osd: ['Экран', 'On-screen display', 'Екран', 'Экран'],
    ddd_osd_clock: ['Часы, прозрачность', 'Clock, opacity', 'Годинник, прозорість', 'Гадзіннік, празрыстасць'],
    ddd_osd_buffer: ['Заполнение буфера', 'Buffer fill', 'Заповнення буфера', 'Запаўненне буфера'],
    ddd_osd_torrent: ['Статистика торрента (TorrServer)', 'Torrent stats (TorrServer)', 'Статистика торента (TorrServer)', 'Статыстыка торэнта (TorrServer)'],
    ddd_skip_op: ['Пропустить заставку', 'Skip opening', 'Пропустити заставку', 'Прапусціць застаўку'],
    ddd_skip_ed: ['Пропустить титры', 'Skip ending', 'Пропустити титри', 'Прапусціць тытры'],
    ddd_skip_recap: ['Пропустить пересказ', 'Skip recap', 'Пропустити переказ', 'Прапусціць пераказ'],
    ddd_skip_preview: ['Пропустить превью', 'Skip preview', 'Пропустити прев’ю', 'Прапусціць прэв’ю'],
    ddd_ch_op: ['Опенинг', 'Opening', 'Опенінг', 'Опенінг'],
    ddd_ch_ed: ['Эндинг', 'Ending', 'Ендінг', 'Эндынг'],
    ddd_ch_recap: ['Пересказ', 'Recap', 'Переказ', 'Пераказ'],
    ddd_ch_preview: ['Превью', 'Preview', 'Прев’ю', 'Прэв’ю'],
    ddd_ch_episode: ['Эпизод', 'Episode', 'Епізод', 'Эпізод'],
    ddd_chapters: ['Главы из TorrServer (ffprobe)', 'Chapters from TorrServer (ffprobe)', 'Розділи з TorrServer (ffprobe)', 'Раздзелы з TorrServer (ffprobe)'],
    ddd_chapters_d: ['Метки глав на полосе, пропуск по названиям глав, CH+/CH- по главам', 'Chapter ticks, skipping by chapter names, CH+/CH- by chapter', 'Мітки розділів на смузі, пропуск за назвами розділів, CH+/CH- по розділах', 'Меткі раздзелаў на паласе, пропуск па назвах раздзелаў, CH+/CH- па раздзелах'],
    ddd_torrent_wait: ['Ждать предзагрузку торрента', 'Wait for the torrent preload', 'Чекати на передзавантаження торента', 'Чакаць перадзагрузку торэнта'],
    ddd_torrent_wait_d: ['Видео ждёт запас, пока скорость ниже битрейта; OK начинает сразу', 'The video waits for a head start while the speed is below the bitrate; OK starts at once', 'Відео чекає на запас, поки швидкість нижча за бітрейт; OK починає одразу', 'Відэа чакае запас, пакуль хуткасць ніжэйшая за бітрэйт; OK пачынае адразу'],
    ddd_wait: ['До плавного старта: ~', 'Until smooth playback: ~', 'До плавного старту: ~', 'Да плаўнага старту: ~'],
    ddd_wait_ok: ['OK: начать сразу', 'OK: start now', 'OK: почати одразу', 'OK: пачаць адразу'],
    ddd_min: ['мин', 'min', 'хв', 'хв'],
    ddd_find_subs: ['Найти субтитры', 'Find subtitles', 'Знайти субтитри', 'Знайсці субтытры'],
    ddd_delay_btn: ['Задержка субтитров', 'Subtitle delay', 'Затримка субтитрів', 'Затрымка субтытраў'],
    ddd_audio_delay: ['Задержка звука', 'Audio delay', 'Затримка звуку', 'Затрымка гуку'],
    ddd_audio_delay_na: ['Недоступно для этого источника', 'Not available for this source', 'Недоступно для цього джерела', 'Недаступна для гэтай крыніцы'],
    ddd_delay_hint: ['Влево/вправо или колесо: шаг 50 мс, у края быстрее; мышью — по полосе; OK или клик по числу: ввести мс; Назад, ✕ или клик мимо: закрыть', 'Left/right or wheel: 50 ms step, faster past the edge; mouse: on the bar; OK or click the number: type ms; Back, ✕ or click outside: close', 'Вліво/вправо або коліщатко: крок 50 мс, біля краю швидше; мишею — по смузі; OK або клік на число: ввести мс; Назад, ✕ або клік повз: закрити', 'Улева/управа або колца: крок 50 мс, каля краю хутчэй; мышшу — па паласе; OK або клік па ліку: увесці мс; Назад, ✕ або клік міма: закрыць'],
    ddd_delay_input: ['Задержка, мс', 'Delay, ms', 'Затримка, мс', 'Затрымка, мс'],
    ddd_ms: ['мс', 'ms', 'мс', 'мс'],
    ddd_s: ['с', 's', 'с', 'с'],
    ddd_h: ['ч', 'h', 'год', 'г'],
    ddd_peers: ['пиры', 'peers', 'піри', 'піры'],
    lx_m_voice: ['Озвучка', 'Voice', 'Озвучка', 'Агучка'],
    lx_m_quality: ['Качество', 'Quality', 'Якість', 'Якасць'],
    lx_m_smart: ['Перекодирование', 'Transcoding', 'Перекодування', 'Перакадаванне'],
    lx_m_smart_mode: ['Режим', 'Mode', 'Режим', 'Рэжым'],
    lx_m_smart_maxh: ['Предел качества при перекодировании', 'Transcoding quality limit', 'Межа якості під час перекодування', 'Мяжа якасці пры перакадаванні'],
    lx_smart_auto: ['Авто: только если нужно', 'Auto: only when needed', 'Авто: лише за потреби', 'Аўта: толькі калі трэба'],
    lx_smart_force: ['Всегда перекодировать', 'Always transcode', 'Завжди перекодувати', 'Заўсёды перакадоўваць'],
    lx_smart_direct: ['Без перекодирования', 'Never transcode', 'Без перекодування', 'Без перакадавання'],
    lx_m_torrent: ['Торрент', 'Torrent', 'Торент', 'Торэнт'],
    lx_m_torrent_none: ['Статистики пока нет', 'No stats yet', 'Статистики поки немає', 'Статыстыкі пакуль няма'],
    lx_m_segments: ['Сегменты', 'Segments', 'Сегменти', 'Сегменты'],
    lx_m_segments_d: ['Опенинги, титры, реклама: автопропуск и цвета', 'Openings, endings, ads: auto-skip and colours', 'Опенінги, титри, реклама: автопропуск і кольори', 'Опенінгі, тытры, рэклама: аўтапропуск і колеры'],
    lx_color: ['Цвет', 'Colour', 'Колір', 'Колер'],
    ddd_color_op: ['Цвет: опенинг', 'Colour: opening', 'Колір: опенінг', 'Колер: опенінг'],
    ddd_color_ed: ['Цвет: эндинг', 'Colour: ending', 'Колір: ендінг', 'Колер: эндынг'],
    ddd_color_recap: ['Цвет: пересказ', 'Colour: recap', 'Колір: переказ', 'Колер: пераказ'],
    ddd_color_preview: ['Цвет: превью', 'Colour: preview', 'Колір: прев’ю', 'Колер: прэв’ю'],
    ddd_color_ad: ['Цвет: реклама', 'Colour: ads', 'Колір: реклама', 'Колер: рэклама'],
    ddd_auto_ad: ['Автопропуск рекламы', 'Auto-skip ads', 'Автопропуск реклами', 'Аўтапропуск рэкламы'],
    ddd_skip_ad: ['Пропустить рекламу', 'Skip the ad', 'Пропустити рекламу', 'Прапусціць рэкламу'],
    ddd_ch_ad: ['Реклама', 'Ad', 'Реклама', 'Рэклама'],
    lx_red: ['Красный', 'Red', 'Червоний', 'Чырвоны'],
    lx_blue: ['Синий', 'Blue', 'Синій', 'Сіні'],
    lx_purple: ['Фиолетовый', 'Purple', 'Фіолетовий', 'Фіялетавы'],
    lx_on: ['Вкл', 'On', 'Увімк', 'Укл'],
    lx_off: ['Выкл', 'Off', 'Вимк', 'Выкл'],
    ddd_buffer: ['буфер', 'buffer', 'буфер', 'буфер']
  };

  function t(key) {
    return Lampa.Lang.translate(key);
  }

  function addLang() {
    var out = {};
    Object.keys(STR).forEach(function (k) {
      out[k] = { ru: STR[k][0], en: STR[k][1], uk: STR[k][2], be: STR[k][3] };
    });
    Lampa.Lang.add(out);
  }

  // ---- skipping ----

  function fetchJson(url, call) {
    if (url in aniCache) return call(aniCache[url]);
    var net = new Lampa.Reguest();
    net.timeout(6000);
    net.silent(url, function (json) {
      aniCache[url] = json || null;
      call(aniCache[url]);
    }, function () {
      aniCache[url] = null;
      call(null);
    });
  }

  // Episode number and MAL id of an anime item: online_mod's anime_skip first, else the card's Shikimori id
  function animeOf(item) {
    var a = item && item.anime_skip;
    if (a && a.mal && a.episode) return { mal: a.mal, episode: a.episode };
    var card = Lampa.Activity && Lampa.Activity.active ? (Lampa.Activity.active() || {}).movie : null;
    var mal = card && ((card.yani_shikimori && card.yani_shikimori[0]) || card.mal);
    var ep = item && (item.episode || item.e);
    return mal && ep ? { mal: mal, episode: ep } : null;
  }

  function aniUrls(mal, ep) {
    var urls = [];
    ep = +ep;
    [ep, ep - 1, ep + 1].forEach(function (e) {
      if (e > 0) urls.push('https://api.aniskip.com/v2/skip-times/' + mal + '/' + e + '?types[]=op&types[]=ed&types[]=mixed-op&types[]=mixed-ed&types[]=recap&episodeLength=0');
    });
    return urls;
  }

  function resolveSegments(item, duration, call) {
    var inline = [];
    var src = item.anime_segments;
    if (src) inline = DddLogic.combine(inline, DddLogic.parseInline(Array.isArray(src) ? src : src.segments));
    var aniskip = flag('ddd_aniskip', true) ? (src && src.aniskip) || [] : [];
    if (!aniskip.length && !src && flag('ddd_aniskip', true)) {
      var a = animeOf(item);
      if (a) aniskip = aniUrls(a.mal, a.episode);
    }
    var series = src && !Array.isArray(src) ? src.url : '';
    series = (Array.isArray(series) ? series : series ? [series] : []).filter(function (u) {
      return !/introdb\.app/.test(u) && (flag('ddd_introdb', true) || !/^https?:\/\/[^\/]*theintrodb\.org/.test(u));
    });
    var answers = [];
    var marks = []; // of the urls in order, up to the first with an opening: a later one only adds what is missing
    var left = aniskip.length + (series.length ? 1 : 0);
    var done = function () {
      var lists = answers.slice(0, aniskip.length).map(function (j) {
        return DddLogic.parseAniSkip(j, duration);
      });
      var list = DddLogic.combine(inline, DddLogic.mergeByType(lists));
      call(DddLogic.combine(list, marks));
    };
    if (!left) return done();
    aniskip.forEach(function (url, i) {
      fetchJson(url, function (json) {
        answers[i] = json;
        if (--left === 0) done();
      });
    });
    var ask = function (i) {
      fetchJson(series[i], function (json) {
        var got = DddLogic.parseSeries(json, duration);
        var opening = got.some(function (s) { return s.type === 'op'; });
        marks = marks.concat(got.filter(function (s) {
          return !marks.some(function (m) { return m.type === s.type; });
        }));
        if (!opening && i + 1 < series.length) return ask(i + 1);
        if (--left === 0) done();
      });
    };
    if (series.length) ask(0);
  }

  function ticksOf(dur) {
    return chapters.filter(function (c) { return c.start > 0 && c.start < dur; });
  }

  function drawMarks() {
    var line = Lampa.Player.render().find('.player-panel__timeline-segments');
    var v = video();
    var dur = v && v.duration;
    line.find('.ddd-mark,.ddd-tick').remove();
    if (!dur) return;
    if (flag('ddd_marks', true)) segs.forEach(function (s) {
      var a = Math.max(0, Math.min(dur, s.start));
      var b = Math.max(a, Math.min(dur, s.end));
      line.append($('<div class="player-panel__timeline-segment ddd-mark"></div>').css({
        left: a / dur * 100 + '%',
        width: (b - a) / dur * 100 + '%',
        background: segColor(s.type),
        opacity: 0.75
      }));
    });
    ticksOf(dur).forEach(function (c) {
      line.append($('<div class="player-panel__timeline-segment ddd-tick"></div>').css({ left: c.start / dur * 100 + '%' }));
    });
  }

  // Chapter names beat the other sources where they overlap, as inline segments do in DDD (aac1b1b)
  function rebuildSegs() {
    var v = video();
    var dur = (v && v.duration) || 0;
    var done = skipped.map(function (s) { return s.type + ':' + s.start; });
    var list = flag('ddd_skip', true) ? DddLogic.combine(DddLogic.fromChapters(chapters, dur), extSegs) : [];
    segs = list;
    skipped = list.filter(function (s) { return done.indexOf(s.type + ':' + s.start) >= 0; });
    drawMarks();
  }

  function loadSegments() {
    var item = work;
    var v = video();
    if (!item || !v || !(v.duration > 0)) return;
    var mine = ++token;
    if (!flag('ddd_skip', true)) return rebuildSegs();
    var fromLampa = DddLogic.fromLampa(lampaSegs, v.duration);
    resolveSegments(item, v.duration, function (list) {
      if (mine !== token) return;
      extSegs = DddLogic.combine(list, fromLampa);
      rebuildSegs();
    });
  }

  // File chapters and the bitrate from TorrServer's ffprobe: GET {ts}/ffp/<hash>/<index>
  function loadChapters(info) {
    if (!info || !flag('ddd_chapters', true)) return;
    var mine = work;
    var xhr = new XMLHttpRequest();
    xhr.timeout = 15000;
    xhr.onload = guard(function () {
      if (mine !== work || xhr.status !== 200) return;
      chapters = DddLogic.parseChapters(JSON.parse(xhr.responseText));
      if (chapters.length) rebuildSegs();
    });
    try {
      xhr.open('GET', tsBase(info) + '/ffp/' + info.hash + '/' + info.index);
      tsAuth(xhr);
      xhr.send();
    } catch (e) {}
  }

  function chapterList() {
    var v = video();
    var titles = {};
    ['op', 'ed', 'recap', 'preview', 'ad', 'episode'].forEach(function (k) { titles[k] = t('ddd_ch_' + k); });
    return DddLogic.mergeChapters(chapters, segs, (v && v.duration) || 0, titles);
  }

  function doSkip(s) {
    var v = video();
    if (!v || !s) return false;
    skipped.push(s);
    skipBtn.hide();
    var target = DddLogic.skipTarget(s.end, v.duration);
    if (target >= v.duration && Lampa.PlayerPlaylist && Lampa.PlayerPlaylist.canNext && Lampa.PlayerPlaylist.canNext()) {
      if (Lampa.Timeline && Lampa.Timeline.setEnd) Lampa.Timeline.setEnd();
      Lampa.PlayerPlaylist.next();
    }
    else Lampa.PlayerVideo.to(target);
    return true;
  }

  function currentButtonSegment() {
    var v = video();
    if (!v || !segs.length) return null;
    var s = DddLogic.buttonSegment(segs, v.currentTime, num('ddd_skip_btn', 0));
    return s && skipped.indexOf(s) < 0 ? s : null;
  }

  var onTime = guard(function (e) {
    var v = video();
    var pos = v && typeof v.currentTime === 'number' ? v.currentTime : e && e.current;
    var dur = e && e.duration;
    if (!(dur > 0)) return;
    // Lampa clears the bar when it redraws its own marks
    var line = Lampa.Player.render().find('.player-panel__timeline-segments');
    if (line.find('.ddd-mark,.ddd-tick').length !== (flag('ddd_marks', true) ? segs.length : 0) + ticksOf(dur).length) drawMarks();
    if (segs.length && flag('ddd_skip', true)) {
      var s = currentButtonSegment();
      if (s) {
        skipBtn.text(t('ddd_skip_' + s.type)).data('seg', s).show();
        if (!skipBtn.parent().length) layer.append(skipBtn);
      } else skipBtn.hide();
      var delays = {};
      DddLogic.types.forEach(function (ty) {
        var v = store('ddd_auto_' + ty, AUTO_DEF[ty] || 'off');
        delays[ty] = v === 'off' ? null : parseFloat(v) || 0;
      });
      var auto = DddLogic.autoSkip(segs, pos, skipped, delays);
      if (auto) return doSkip(auto);
    }
    // 96% counts as watched; Timeline.setEnd writes 100% for the item's timeline handler
    if (!watchedDone && flag('ddd_watched', true) && pos / dur >= 0.96 && Lampa.Timeline && Lampa.Timeline.setEnd) {
      watchedDone = true;
      Lampa.Timeline.setEnd();
    }
    trackWatch();
    subWatch();
    renderExtras(pos);
    if (pre.holding && video() && !video().paused) {
      // the user started it themselves: no more holding
      pre.holding = false;
      pre.done = true;
      waitSec = 0;
    }
  });

  // ---- keys ----

  function showSeek(text) {
    seekBox.text(text).show();
    clearTimeout(timers.seekHide);
    timers.seekHide = setTimeout(function () {
      seekBox.hide();
      strip.hide();
    }, 1200);
  }

  // The seek strip while the panel is hidden: position, opening/ending bands and chapter ticks (9663e81)
  function showStrip(target, dur) {
    if (!strip || !(dur > 0)) return;
    var bar = strip.find('.ddd-strip__bar').empty();
    var pct = function (x) { return Math.max(0, Math.min(100, x / dur * 100)) + '%'; };
    segs.forEach(function (s) {
      bar.append($('<i class="ddd-strip__band"></i>').css({ left: pct(s.start), width: (Math.min(dur, s.end) - Math.min(dur, s.start)) / dur * 100 + '%', background: segColor(s.type) }));
    });
    ticksOf(dur).forEach(function (c) {
      bar.append($('<i class="ddd-strip__tick"></i>').css({ left: pct(c.start) }));
    });
    strip.find('.ddd-strip__fill').css({ width: pct(target) });
    strip.find('.ddd-strip__a').text(timeText(target));
    strip.find('.ddd-strip__b').text(timeText(dur));
    strip.show();
  }

  function seekKey(e, dir) {
    var v = video();
    if (!v || !(v.duration > 0) || !isFinite(v.duration)) return false;
    var now = Date.now();
    var isHold = e.repeat || (hold.key === e.keyCode && now - hold.time <= 160);
    hold = { key: e.keyCode, time: now, count: isHold ? hold.count + 1 : 0 };
    var step = DddLogic.seekStep(v.duration * 1000, hold.count, num('ddd_seek_step', 5) * 1000) / 1000;
    var from = seekPending !== null ? seekPending : v.currentTime;
    seekPending = Math.max(0, Math.min(v.duration, from + dir * step));
    var delta = seekPending - v.currentTime;
    showStrip(seekPending, v.duration);
    showSeek((delta >= 0 ? '+' : '-') + timeText(Math.abs(delta)) + '   ' + timeText(seekPending) + ' / ' + timeText(v.duration));
    clearTimeout(timers.seek);
    timers.seek = setTimeout(guard(function () {
      var target = seekPending;
      seekPending = null;
      if (target !== null && video()) video().currentTime = target;
    }), isHold ? 700 : 500);
    return true;
  }

  function okKey(e) {
    swallowEnter = true;
    if (e.repeat) return true;
    var v = video();
    if (!pre.done && waitSec > 0) {
      releasePreload();
      return true;
    }
    var s = currentButtonSegment();
    if (s && v && !v.paused && doSkip(s)) return true;
    var mode = store('ddd_ok_action', 'both');
    if (mode !== 'panel') Lampa.PlayerVideo.playpause();
    if (mode !== 'pause') Lampa.PlayerPanel.toggle();
    return true;
  }

  function upKey() {
    var info = Lampa.PlayerInfo && Lampa.PlayerInfo.render ? Lampa.PlayerInfo.render() : null;
    if (!info || !info.length) return false;
    // the second press opens the panel, as DDD opens its menu
    if (info.hasClass('info--visible')) {
      Lampa.PlayerPanel.toggle();
      return true;
    }
    // Lampa hides the info with the panel (visibility), so the class lets it through for a moment
    Lampa.Player.render().addClass('ddd-info');
    Lampa.PlayerInfo.toggle(true);
    clearTimeout(timers.info);
    timers.info = setTimeout(guard(function () {
      Lampa.Player.render().removeClass('ddd-info');
      if (!Lampa.PlayerPanel.visibleStatus()) Lampa.PlayerInfo.toggle(false);
    }), 4000);
    return true;
  }

  // CH+/CH-: file chapters and segments as chapters; without chapters 5-minute blocks, as DDD
  function chapterKey(dir) {
    var v = video();
    if (!v || !(v.duration > 0)) return false;
    var list = chapterList();
    var to = dir > 0 ? DddLogic.nextChapter(list, v.currentTime, v.duration) : DddLogic.prevChapter(list, v.currentTime);
    if (to === null || to === undefined) return false;
    var at = to;
    var c = list.filter(function (x) { return x.start === at; })[0];
    v.currentTime = to;
    showStrip(to, v.duration);
    showSeek((c && c.title ? c.title + '  ' : '') + timeText(to) + ' / ' + timeText(v.duration));
    return true;
  }

  function mediaKey(dir) {
    var pl = Lampa.PlayerPlaylist;
    if (!pl) return false;
    if (dir > 0 && pl.canNext && !pl.canNext()) return false;
    if (dir > 0) pl.next();
    else if (pl.prev) pl.prev();
    return true;
  }

  var onKeyDown = guard(function (e) {
    if (!work || !flag('ddd_keys', true) || e.ctrlKey || e.altKey || e.metaKey) return;
    var name = ctrl();
    var k = e.keyCode;
    var hit = false;
    if (name === 'player' && !iptv()) {
      if (k === 37 || k === 39) hit = seekKey(e, k === 39 ? 1 : -1);
      else if (k === 13 || k === 23) hit = okKey(e);
      else if (k === 38) hit = upKey();
    }
    if (!hit && (name === 'player' || name === 'player_panel') && !iptv() && !e.repeat) {
      if (k === 33 || k === 427) hit = chapterKey(1);
      else if (k === 34 || k === 428) hit = chapterKey(-1);
      else if (k === 176 || k === 10233 || e.key === 'MediaTrackNext') hit = mediaKey(1);
      else if (k === 177 || k === 10232 || e.key === 'MediaTrackPrevious') hit = mediaKey(-1);
    }
    if (hit) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  });

  // Lampa acts on Enter at keyup, so the one we used must not reach it
  var onKeyUp = guard(function (e) {
    if (swallowEnter && (e.keyCode === 13 || e.keyCode === 23)) {
      swallowEnter = false;
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  });

  // ---- audio track memory ----

  function memKey(item) {
    var card = Lampa.Activity && Lampa.Activity.active ? (Lampa.Activity.active() || {}).movie : null;
    return String((card && (card.id || card.title || card.name)) || ((item || work) && (item || work).title) || '');
  }

  var memory = {}; // playlist mode: lives until the player closes

  // kind: 'audio' | 'sub'. The pick made in this playlist wins over the one saved for the title
  function saveTrack(kind, sig) {
    var mode = store('ddd_audio_mem', 'playlist');
    if (mode === 'off' || !memKey()) return;
    memory[kind + memKey()] = sig;
    if (mode === 'title') Lampa.Storage.set('ddd_' + kind + '_' + memKey(), sig);
  }

  // sessionOnly: just this playlist's own pick
  function loadTrack(kind, sessionOnly) {
    var mode = store('ddd_audio_mem', 'playlist');
    if (mode === 'off' || !memKey()) return '';
    if (sessionOnly) return memory[kind + memKey()] || '';
    return memory[kind + memKey()] || (mode === 'title' ? Lampa.Storage.get('ddd_' + kind + '_' + memKey(), '') : '') || '';
  }

  function selectedIndex(list) {
    for (var i = 0; i < list.length; i++) if (list[i].selected === true) return i;
    return -1;
  }

  // The user's pick in the voice menu sets `selected`; a change we did not make is remembered
  function trackWatch() {
    if (!trackList.length) return;
    var i = selectedIndex(trackList);
    if (i >= 0 && i !== trackSel) {
      trackSel = i;
      saveTrack('audio', DddLogic.trackSig(trackList[i]));
    }
  }

  var onTracks = guard(function (e) {
    var list = e && e.tracks;
    if (!list || !list.length) return;
    trackList = list;
    // DDD-style names, unless the balancer already named the tracks
    var hint0 = work && work.ddd_audio;
    // names from the app for tracks without one of their own (X-DDD-Audio names)
    if (hint0 && Array.isArray(hint0.names)) list.forEach(function (tr, i) {
      if (hint0.names[i] && !tr.label && !tr.name) tr.name = hint0.names[i];
    });
    // this playlist's pick > the app's start track (X-DDD-Audio pick) > the one saved for the title
    var sig = loadTrack('audio', true);
    var at = sig ? DddLogic.pickTrack(list, sig) : -1;
    var hint = work && work.ddd_audio;
    if (!sig && hint && typeof hint.pick === 'number' && list[hint.pick]) at = hint.pick;
    else if (!sig) {
      sig = loadTrack('audio');
      at = sig ? DddLogic.pickTrack(list, sig) : -1;
    }
    if (at >= 0 && at !== selectedIndex(list)) {
      list.forEach(function (tr) {
        tr.selected = false;
      });
      list[at].enabled = true;
      list[at].selected = true;
    }
    trackSel = selectedIndex(list);
    audioMenu(list);
  });

  // ---- delay items inside Lampa's own subtitle and voice menus ----

  function normalName(n) {
    return String(n).replace(/^[0-9]+(\.)?([\t ]+)?/, '').replace(/\s#[0-9]+/, '');
  }

  // Lampa numbers the menu lines by position and takes names from the item's translate; our first item shifts that, so the title is set again
  function trackTitle(el, i) {
    var tr = work && work.translate && work.translate.tracks;
    if (!Array.isArray(tr) || !tr[i]) return (i + 1) + ' / ' + DddLogic.trackLabel(el, i);
    var from = tr[i];
    var name = [i + 1, normalName(from.language || from.name || '?')];
    if (from.label) name.push(normalName(from.label));
    if (from.extra && from.extra.channels) name.push(from.extra.channels + ' Ch');
    if (from.extra && from.extra.fourCC) name.push(from.extra.fourCC);
    return name.join(' / ');
  }

  // 'smart': the stream is the server's smart one; 'direct': a TorrServer stream of the page's own helper; null: nothing to do
  function audioDelayKind() {
    var url = work && work.url;
    if (!url || work.voiceovers) return null;
    if (DddLogic.isSmart(url)) return 'smart';
    var info = DddLogic.streamInfo(url);
    return info && helperBase() && tsBase(info).indexOf(helperBase()) === 0 ? 'direct' : null;
  }

  function audioDelayMs(item) {
    return parseInt(Lampa.Storage.get('ddd_audio_delay_' + memKey(item), '0'), 10) || 0;
  }

  // What this browser can play, as the torbox plugin's TorrServer.play sends it to /smart
  function smartCaps() {
    var can = function (t2) {
      try {
        return window.MediaSource ? MediaSource.isTypeSupported(t2) : false;
      } catch (e) {
        return false;
      }
    };
    var caps = {
      hevc: can('video/mp4; codecs="hvc1.1.6.L93.B0"'),
      hevc10: can('video/mp4; codecs="hvc1.2.4.L153.B0"'),
      av1: can('video/mp4; codecs="av01.0.05M.08"'),
      av110: can('video/mp4; codecs="av01.0.05M.10"'),
      hi10: can('video/mp4; codecs="avc1.6E0033"'),
      ac3: can('audio/mp4; codecs="ac-3"'),
      eac3: can('audio/mp4; codecs="ec-3"'),
      mkv: !!document.createElement('video').canPlayType('video/x-matroska'),
      gpu: flag('torbox_smart_gpu', false),
      force: store('lx_smart_mode', 'auto') === 'force'
    };
    return Object.keys(caps).filter(function (k) { return caps[k]; }).map(function (k) { return k + '=1'; }).join('&')
      + '&maxh=' + (parseInt(store('torbox_smart_maxh', '1080'), 10) || 1080) + '&sid=' + Math.random().toString(36).slice(2, 10);
  }

  var seekAfter = null;

  // Reload the source through the smart stream with the new audio delay, at the same position, the way Lampa switches quality
  function applyAudioDelay(ms) {
    var kind = audioDelayKind();
    var v = video();
    if (!kind || !v) return false;
    var url = kind === 'smart' ? DddLogic.smartUrl(work.url, ms) : ms ? DddLogic.smartFromDirect(helperBase(), DddLogic.streamInfo(work.url), ms, smartCaps()) : '';
    if (!url) return false;
    seekAfter = v.currentTime;
    Lampa.PlayerPanel.listener.send('quality', { name: 'adelay', url: url });
    return true;
  }

  // ---- the player's «Settings» menu: a LampaX part after Lampa's own items (Lampa builds it in one function, no hook) ----

  // DDD's band colours (SkipSegmentsLogic.BAND_COLORS) and each type's default (defaultColorIndex)
  var SEG_COLORS = ['#ffc400', '#ffffff', '#e53935', '#43a047', '#1e88e5', '#8e24aa']; // not COLORS: the subtitle colours below are
  var COLOR_DEF = { op: '0', ed: '2', recap: '4', preview: '5', ad: '3' };
  // auto-skip off by default (DDD), but ads at once, as Lampa skipped them («Рекламные вставки: автопропуск»)
  var AUTO_DEF = { ad: '0' };
  function segColor(type) {
    return SEG_COLORS[parseInt(store('ddd_color_' + type, COLOR_DEF[type] || '0'), 10)] || SEG_COLORS[0];
  }

  function reopenSettings() {
    setTimeout(function () { $('.player-panel__settings').trigger('hover:enter'); }, 50);
  }

  // a list of choices for one setting; a pick and Back return to the menu it was opened from (parent), not the top one
  function choose(title, name, def, values, after, parent) {
    var cur = String(store(name, def));
    var up = function () { setTimeout(parent || reopenSettings, 50); };
    Lampa.Select.show({
      title: title,
      items: values.map(function (v) { return { title: v[1], value: v[0], selected: v[0] === cur }; }),
      onSelect: function (a) {
        Lampa.Storage.set(name, a.value);
        if (after) after(a.value);
        up();
      },
      onBack: up
    });
  }

  function subMenuOf(title, items) {
    Lampa.Select.show({ title: title, items: items, onBack: reopenSettings });
  }

  // The playing TorrServer file again at the same position, as the transcoding mode now says (as applyAudioDelay switches)
  function reloadSmart() {
    var v = video();
    var info = work && (DddLogic.smartInfo(work.url) || DddLogic.streamInfo(work.url));
    if (!v || !info) return;
    var direct = store('lx_smart_mode', 'auto') === 'direct';
    var url = direct ? tsBase(info) + '/stream/video?link=' + info.hash + '&index=' + info.index + '&play'
      : DddLogic.smartFromDirect(helperBase(), info, audioDelayMs(), smartCaps());
    seekAfter = v.currentTime;
    Lampa.PlayerPanel.listener.send('quality', { name: 'lx', url: url });
  }

  function smartMenu() {
    subMenuOf(t('lx_m_smart'), [
      { title: t('lx_m_smart_mode'), subtitle: t('lx_smart_' + store('lx_smart_mode', 'auto')), onSelect: function () {
        choose(t('lx_m_smart_mode'), 'lx_smart_mode', 'auto', [['auto', t('lx_smart_auto')], ['force', t('lx_smart_force')], ['direct', t('lx_smart_direct')]], reloadSmart, smartMenu);
      } },
      { title: t('lx_m_smart_maxh'), subtitle: store('torbox_smart_maxh', '1080') + 'p', onSelect: function () {
        choose(t('lx_m_smart_maxh'), 'torbox_smart_maxh', '1080', [['2160', '2160p'], ['1440', '1440p'], ['1080', '1080p'], ['720', '720p'], ['480', '480p']], function () {
          if (store('lx_smart_mode', 'auto') !== 'direct') reloadSmart();
        }, smartMenu);
      } }
    ]);
  }

  function torrentMenu() {
    var yes = function (name, def) { return flag(name, def) ? t('lx_on') : t('lx_off'); };
    var toggle = function (name, def) { return function () { Lampa.Storage.set(name, !flag(name, def)); setTimeout(torrentMenu, 50); }; };
    subMenuOf(t('lx_m_torrent'), [
      { title: tsText || t('lx_m_torrent_none'), noenter: true, ghost: !tsText },
      { title: t('ddd_osd_torrent'), subtitle: yes('ddd_osd_torrent', true), onSelect: toggle('ddd_osd_torrent', true) },
      { title: t('ddd_torrent_wait'), subtitle: yes('ddd_torrent_wait', true), onSelect: toggle('ddd_torrent_wait', true) }
    ]);
  }

  function segmentsMenu() {
    var delays = [['off', t('ddd_off')], ['0', t('ddd_now')]].concat([1, 2, 3, 5, 10].map(function (n) { return [String(n), n + ' ' + t('ddd_s')]; }));
    var colors = [t('ddd_yellow'), t('ddd_white'), t('lx_red'), t('ddd_green'), t('lx_blue'), t('lx_purple')].map(function (c, i) { return [String(i), c]; });
    var items = [{ title: t('ddd_marks'), subtitle: flag('ddd_marks', true) ? t('lx_on') : t('lx_off'), onSelect: function () {
      Lampa.Storage.set('ddd_marks', !flag('ddd_marks', true));
      drawMarks();
      setTimeout(segmentsMenu, 50);
    } }];
    DddLogic.types.forEach(function (ty) {
      var d = String(store('ddd_auto_' + ty, AUTO_DEF[ty] || 'off')); // Lampa may hand a stored '0' back as 0
      items.push({ title: t('ddd_auto_' + ty), subtitle: d === 'off' ? t('ddd_off') : d === '0' ? t('ddd_now') : d + ' ' + t('ddd_s'), onSelect: function () {
        choose(t('ddd_auto_' + ty), 'ddd_auto_' + ty, AUTO_DEF[ty] || 'off', delays, null, segmentsMenu);
      } });
      items.push({ title: t('lx_color') + ': ' + t('ddd_ch_' + ty), subtitle: colors[parseInt(store('ddd_color_' + ty, COLOR_DEF[ty]), 10)][1], onSelect: function () {
        choose(t('lx_color') + ': ' + t('ddd_ch_' + ty), 'ddd_color_' + ty, COLOR_DEF[ty], colors, drawMarks, segmentsMenu);
      } });
    });
    subMenuOf(t('lx_m_segments'), items);
  }

  function extendSettings(params) {
    var tracks = $('.player-panel__tracks'), quality = $('.player-panel__quality');
    var info = work && (DddLogic.smartInfo(work.url) || DddLogic.streamInfo(work.url));
    var add = [{ title: 'LampaX', separator: true }];
    if (tracks.length && !tracks.hasClass('hide')) add.push({ title: t('lx_m_voice'), onSelect: function () { tracks.trigger('hover:enter'); } });
    if (quality.length && !quality.hasClass('hide')) add.push({ title: t('lx_m_quality'), subtitle: quality.text().trim(), onSelect: function () { quality.trigger('hover:enter'); } });
    if (audioDelayKind()) add.push({ title: t('ddd_audio_delay'), subtitle: DddLogic.delayFormat(audioDelayMs(), delayUnits()), onSelect: function () { openDelay('audio'); } });
    if (info) {
      add.push({ title: t('lx_m_smart'), subtitle: t('lx_smart_' + store('lx_smart_mode', 'auto')), onSelect: smartMenu });
      add.push({ title: t('lx_m_torrent'), subtitle: tsText, onSelect: torrentMenu });
    }
    add.push({ title: t('lx_m_segments'), subtitle: t('lx_m_segments_d'), onSelect: segmentsMenu });
    // Lampa's own «Сегменты» (ads / intro and other) is this one now: DDD takes its segments (onCreate)
    params.items = params.items.filter(function (it) { return it.method !== 'segments'; }).concat(add);
  }

  function hookSettings() {
    if (!Lampa.Select || Lampa.Select.lxHooked) return;
    var show = Lampa.Select.show;
    Lampa.Select.lxHooked = true;
    Lampa.Select.show = function (params) {
      try {
        if (params && params.items && Lampa.Player.opened() && params.title === Lampa.Lang.translate('title_settings')) extendSettings(params);
      } catch (e) {}
      return show.apply(this, arguments);
    };
  }

  // The first item of the voice menu: the delay, or why there is none
  function audioMenu(list) {
    if (!Lampa.PlayerPanel.setTracks || (work && work.voiceovers)) return;
    var kind = audioDelayKind();
    var item = { ddd: true, index: -1, ghost: !kind, noenter: !kind, onSelect: function () { openDelay('audio'); } };
    Object.defineProperty(item, 'title', { enumerable: true, get: function () { return t('ddd_audio_delay') + ': ' + DddLogic.delayFormat(audioDelayMs(), delayUnits()); }, set: function () {} });
    if (!kind) item.subtitle = t('ddd_audio_delay_na');
    list.forEach(function (tr, i) {
      tr.onDraw = function (node) {
        node.find('.selectbox-item__title').text(trackTitle(tr, i));
      };
    });
    // a copy: the list itself belongs to the player (hls.js keeps its own array)
    Lampa.PlayerPanel.setTracks([item].concat(list));
  }

  // ---- subtitle choice memory and several subtitles at once ----

  function selectedSub(list) {
    for (var i = 0; i < list.length; i++) if (list[i].selected === true) return list[i];
    return null;
  }

  function subSig(el) {
    return !el || el.index === -1 ? 'off' : DddLogic.trackSig(el);
  }

  // The same steps as Lampa's subtitle menu takes
  function selectSub(el) {
    subList.forEach(function (x) {
      x.mode = 'disabled';
      x.selected = false;
    });
    el.mode = el.index === -1 ? 'disabled' : 'showing';
    el.selected = true;
    extras = [];
    Lampa.PlayerPanel.listener.send('subsview', { status: el.index !== -1 });
  }

  var onSubs = guard(function (e) {
    var list = e && e.subs;
    if (!list || !list.length) return;
    subList = list;
    extras = [];
    list.forEach(function (el) {
      if (el.dddSubDraw) return;
      var draw = el.onDraw;
      el.onDraw = function (node, track) {
        subDraw(node, track);
        if (draw) draw(node, track);
      };
      el.dddSubDraw = true;
    });
    subMenu(list);
    var sig = loadTrack('sub');
    if (sig === 'off') {
      if (selectedSub(list)) selectSub({ index: -1 });
    } else if (sig) {
      var at = DddLogic.pickTrack(list.filter(function (x) { return x.index !== -1; }), sig);
      var pool = list.filter(function (x) { return x.index !== -1; });
      if (at >= 0 && pool[at] !== selectedSub(list)) selectSub(pool[at]);
    }
    subSel = selectedSub(list);
  });

  // The subtitle menu gets the search (opensubtitles.js), the delay and «Disabled» on top; a video with no subtitles has the
  // search alone. The list of the player stays as it is
  function subMenu(list) {
    if (!Lampa.PlayerPanel.setSubs) return;
    var delay = { ddd: true, index: -1, onSelect: function () { openDelay('sub'); } };
    Object.defineProperty(delay, 'title', { enumerable: true, get: function () { return t('ddd_delay_btn') + ': ' + DddLogic.delayFormat(DddLogic.subDelay(num('ddd_sub_delay', 0)).ms, delayUnits()); }, set: function () {} });
    var off = { ddd: true, index: -1, title: Lampa.Lang.translate('player_disabled'), onDraw: function (node) {
      node.toggleClass('selected', !selectedSub(subList));
    } };
    var find = window.OpenSubtitles && OpenSubtitles.enabled() && !iptv() && !/youtube\.com|youtu\.be/.test(work && work.url) ? [{ ddd: true, index: -1, title: t('ddd_find_subs'), onSelect: OpenSubtitles.find }] : [];
    // LG's own rows start with their «Disabled»: the only one that turns the embedded subtitles off
    if (webSubs.length) return Lampa.PlayerPanel.setSubs(webSubs.concat(find, list.length ? [delay] : [], list));
    Lampa.PlayerPanel.setSubs(list.length ? find.concat([delay, off], list) : find);
  }

  // A subtitle choice we did not make: remembered for the next episode
  function subWatch() {
    if (!subList.length) return;
    var cur = selectedSub(subList);
    if (cur !== subSel) {
      subSel = cur;
      saveTrack('sub', subSig(cur));
    }
  }

  // Long press on a line of the subtitle menu adds or drops a second line (227253b)
  function subDraw(item, el) {
    // Lampa counted the items above in the numbering
    var n = subList.indexOf(el) + 1;
    item.find('.selectbox-item__title').text(function (i, tx) { return tx.replace(/^\d+/, n); });
    if (extras.some(function (x) { return x.sub === el; })) item.addClass('picked');
    item.on('hover:long', guard(function () {
      var main = selectedSub(subList);
      if (el.index === -1 || el === main) return;
      if (!main || main.index === -1) return selectSub(el);
      var at = -1;
      extras.forEach(function (x, i) {
        if (x.sub === el) at = i;
      });
      if (at >= 0) {
        extras.splice(at, 1);
        item.removeClass('picked');
      } else {
        var x = { sub: el, cues: null };
        extras.push(x);
        item.addClass('picked');
        if (typeof el.addCue === 'function') el.mode = 'hidden';
        else if (el.url) {
          var xhr = new XMLHttpRequest();
          var fail = guard(function () {
            var at2 = extras.indexOf(x);
            if (at2 >= 0) extras.splice(at2, 1);
            item.removeClass('picked');
            renderExtras();
          });
          xhr.onload = guard(function () {
            if (xhr.status === 200) x.cues = DddLogic.parseCues(xhr.responseText);
            else fail();
          });
          xhr.onerror = xhr.ontimeout = fail;
          xhr.timeout = 10000;
          xhr.open('GET', el.url);
          xhr.send();
        }
      }
      renderExtras();
    }));
  }

  // Active cues of the extra tracks, in our own line above the main one
  function renderExtras(pos) {
    var v = video();
    if (!sub2) return;
    if (!extras.length || !v) {
      sub2.empty().hide();
      return;
    }
    var at = (pos != null ? pos : v.currentTime) - DddLogic.subDelay(num('ddd_sub_delay', 0)).ms / 1000;
    var lines = [];
    extras.forEach(function (x) {
      if (x.cues) lines = lines.concat(DddLogic.cuesAt(x.cues, at));
      else if (x.sub.activeCues) {
        for (var i = 0; i < x.sub.activeCues.length; i++) lines.push(String(x.sub.activeCues[i].text || '').replace(/<[^>]+>/g, ''));
      }
    });
    var host = Lampa.PlayerVideo.render().find('.player-video__subtitles');
    if (!sub2.parent().is(host)) host.prepend(sub2);
    sub2.text(lines.join('\n')).css('display', lines.length ? 'table' : 'none');
  }

  // ---- subtitles ----

  var STYLE_ID = 'ddd-player-style';
  var COLORS = { white: '#ffffff', yellow: '#ffeb3b', green: '#76ff03', cyan: '#18ffff' };

  function applyStyle() {
    var css = '.ddd-layer{position:absolute;left:0;top:0;right:0;bottom:0;pointer-events:none;z-index:60}'
      + '.ddd-skip{position:absolute;right:3em;bottom:9em;padding:.6em 1.2em;border-radius:.3em;background:rgba(0,0,0,.75);color:#fff;font-size:1.3em;pointer-events:auto;display:none}'
      + '.player--panel-visible .ddd-skip{bottom:13em}'
      + '.ddd-seek{position:absolute;left:50%;bottom:20%;transform:translateX(-50%);padding:.5em 1em;border-radius:.4em;background:rgba(0,0,0,.7);color:#fff;font-size:1.6em;display:none;white-space:nowrap}'
      + '.ddd-strip{position:absolute;left:4%;right:4%;bottom:6%;height:.4em;display:none;color:#fff;font-size:1.2em}'
      + '.ddd-strip__bar{position:absolute;left:0;right:0;top:0;bottom:0;background:rgba(255,255,255,.3);border-radius:.2em}'
      + '.ddd-strip__fill{position:absolute;left:0;top:0;bottom:0;background:#fff;border-radius:.2em}'
      + '.ddd-strip__band{position:absolute;top:0;bottom:0;opacity:.85}'
      + '.ddd-strip__tick{position:absolute;top:-.25em;bottom:-.25em;width:2px;margin-left:-1px;background:#fff}'
      + '.ddd-strip__a,.ddd-strip__b{position:absolute;top:-1.6em;text-shadow:0 0 .3em #000}.ddd-strip__a{left:0}.ddd-strip__b{right:0}'
      + '.ddd-tick{width:2px !important;margin-left:-1px;background:#fff;opacity:.9;border-radius:0 !important}'
      + '.ddd-sub2{display:none;white-space:pre-line;margin:0 auto .15em}'
      + '.ddd-delay{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:300;width:30em;max-width:90vw;padding:1.2em 1.5em;border-radius:.6em;background:rgba(0,0,0,.88);color:#fff;text-align:center}'
      + '.ddd-delay-shade{position:fixed;left:0;top:0;right:0;bottom:0;z-index:299}'
      + '.ddd-delay__close{position:absolute;right:.6em;top:.4em;font-size:1.3em;padding:.2em .4em;cursor:pointer;opacity:.7}'
      + '.ddd-delay__close:hover{opacity:1}'
      + '.ddd-delay__value{font-size:2.2em;margin:.4em 0;cursor:pointer}'
      + '.ddd-delay__bar{position:relative;height:.5em;border-radius:.25em;background:rgba(255,255,255,.3);cursor:pointer;touch-action:none}'
      + '.ddd-delay__bar:after{content:"";position:absolute;left:0;right:0;top:-.8em;bottom:-.8em}'
      + '.ddd-delay__bar:before{content:"";position:absolute;left:50%;top:-.3em;bottom:-.3em;width:2px;background:#fff}'
      + '.ddd-delay__bar i{position:absolute;top:-.35em;width:1em;height:1.2em;margin-left:-.5em;border-radius:.3em;background:#fff}'
      + '.ddd-delay__scale{display:flex;justify-content:space-between;margin-top:.5em;opacity:.7}'
      + '.ddd-delay__hint{margin-top:1em;font-size:.9em;opacity:.7}'
      + '.ddd-osd{position:absolute;right:1.5em;top:6.5em;color:#fff;text-align:right;font-size:1.1em;text-shadow:0 0 .3em #000;line-height:1.5}'
      + '.ddd-osd>div{background:rgba(0,0,0,.5);padding:.1em .5em;border-radius:.3em;margin:.15em 0 0 auto;width:max-content}'
      + '.player.ddd-info .player-info{visibility:visible !important}'
      + '.ddd-pic{transform:scale(var(--ddd-sx,1),var(--ddd-sy,1)) !important}';
    // online_mod's own skip button and marks give way to ours
    if (flag('ddd_skip', true)) css += '.online-mod-skip,.online-mod-skip-mark{display:none !important}';
    if (flag('ddd_sub_style', false)) {
      var color = COLORS[store('ddd_sub_color', 'white')] || '#fff';
      var bg = store('ddd_sub_bg', 'dim');
      var edge = store('ddd_sub_edge', 'outline');
      css += '.player-video__subtitles{bottom:' + num('ddd_sub_bottom', 8) + 'vh !important;margin-bottom:0 !important;color:' + color + ' !important}'
        + '.player-video__subtitles-text{font-size:' + num('ddd_sub_size', 100) + '% !important;color:' + color + ' !important;background:'
        + (bg === 'black' ? '#000' : bg === 'dim' ? 'rgba(0,0,0,.55)' : 'transparent') + ' !important;text-shadow:'
        + (edge === 'outline' ? '0 2px 1px #000,0 -2px 1px #000,-2px 1px 0 #000,2px 0 1px #000' : edge === 'shadow' ? '2px 2px 3px #000' : 'none') + ' !important}';
    }
    var el = document.getElementById(STYLE_ID);
    if (!el) {
      el = document.createElement('style');
      el.id = STYLE_ID;
      document.head.appendChild(el);
    }
    el.textContent = css;
  }

  var subObs = null;
  var subHold = false;

  // The sub-second part of the delay: each text of Lampa's line (and its end) shows `rem` ms late.
  // The text and the display state travel together, as Lampa hides an empty line through display.
  function watchSubs() {
    if (subObs || !window.MutationObserver) return;
    var host = Lampa.PlayerVideo.render().find('.player-video__subtitles-text').not('.ddd-sub2')[0];
    if (!host) return;
    var key = function () { return host.style.display + '\u0000' + host.innerHTML; };
    var st = DddLogic.delayState(key());
    var write = function (k) {
      if (key() === k) return;
      var at = k.indexOf('\u0000');
      subHold = true;
      host.style.display = k.slice(0, at);
      host.innerHTML = k.slice(at + 1);
      subHold = false;
      // the observer reports asynchronously: our own write must not come back as Lampa's
      if (subObs) subObs.takeRecords();
    };
    var tick = function () {
      write(DddLogic.delayDue(st, Date.now()));
      var next = DddLogic.delayNext(st, Date.now());
      clearTimeout(timers.sub);
      if (next >= 0) timers.sub = setTimeout(guard(tick), next);
    };
    subObs = new MutationObserver(guard(function () {
      if (subHold) return;
      write(DddLogic.delayFeed(st, key(), Date.now(), DddLogic.subDelay(num('ddd_sub_delay', 0)).rem));
      var next = DddLogic.delayNext(st, Date.now());
      clearTimeout(timers.sub);
      if (next >= 0) timers.sub = setTimeout(guard(tick), next);
    }));
    subObs.observe(host, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['style'] });
  }

  // ---- subtitle delay control (0aef82c): -10..+10 s, 0 in the middle, no limit past the edge ----

  // Whole seconds go to Lampa's own shift (it takes seconds), the rest is the cue delay in watchSubs
  function applyDelay() {
    Lampa.Storage.set('player_subs_shift_time', String(DddLogic.subDelay(num('ddd_sub_delay', 0)).sec));
  }

  function delayUnits() {
    return { ms: t('ddd_ms'), s: t('ddd_s'), min: t('ddd_min'), h: t('ddd_h') };
  }

  // kind: 'sub' (applied live) or 'audio' (the source is reloaded once, when the control closes)
  function openDelay(kind) {
    var back = ctrl();
    var audio = kind === 'audio';
    var ms = audio ? audioDelayMs() : DddLogic.subDelay(num('ddd_sub_delay', 0)).ms;
    var start = ms;
    var last = 0;
    var tick = 0;
    delayDlg = $('<div class="ddd-delay"><div class="ddd-delay__close">\u2715</div><div class="ddd-delay__title"></div><div class="ddd-delay__value"></div>'
      + '<div class="ddd-delay__bar"><i></i></div><div class="ddd-delay__scale"><span>\u221210 ' + t('ddd_s') + '</span><span>0</span><span>+10 ' + t('ddd_s') + '</span></div>'
      + '<div class="ddd-delay__hint"></div></div>');
    delayDlg.find('.ddd-delay__title').text(t(audio ? 'ddd_audio_delay' : 'ddd_delay_btn'));
    delayDlg.find('.ddd-delay__hint').text(t('ddd_delay_hint'));
    var shade = $('<div class="ddd-delay-shade"></div>');
    $('body').append(shade, delayDlg);
    var draw = function () {
      delayDlg.find('.ddd-delay__value').text(DddLogic.delayFormat(ms, delayUnits()));
      delayDlg.find('i').css('left', DddLogic.delayProgress(ms) / 4 + '%');
    };
    var set = function (v) {
      ms = v;
      if (!audio) {
        Lampa.Storage.set('ddd_sub_delay', String(ms));
        applyDelay();
      }
      draw();
    };
    var close = function () {
      if (!delayDlg) return;
      $(document).off('.ddddelay');
      shade.remove();
      delayDlg.remove();
      delayDlg = null;
      Lampa.Controller.toggle(back);
      if (audio && ms !== start) {
        Lampa.Storage.set('ddd_audio_delay_' + memKey(), String(ms));
        if (applyAudioDelay(ms)) return;
      }
      // the menu it came from opens again, with the new value in its first line
      $(audio ? '.player-panel__tracks' : '.player-panel__subs').trigger('hover:enter');
    };
    var step = function (dir) {
      var now = Date.now();
      tick = now - last < 300 ? tick + 1 : 0;
      last = now;
      // past the edge a hold accelerates; inside it every press is one step
      var edge = Math.abs(ms) >= 10000 && (ms > 0) === (dir > 0);
      set(edge ? ms + dir * DddLogic.delayHold(tick) : DddLogic.delayStep(ms, dir));
    };
    var bar = delayDlg.find('.ddd-delay__bar');
    var fromX = function (e) {
      var o = e.originalEvent || e;
      var x = o.touches && o.touches.length ? o.touches[0].clientX : o.clientX;
      var r = bar[0].getBoundingClientRect();
      set(DddLogic.delayFromFraction((x - r.left) / r.width));
    };
    var dragging = false;
    bar.on('mousedown touchstart', function (e) {
      dragging = true;
      fromX(e);
      e.preventDefault();
    });
    $(document).on('mousemove.ddddelay touchmove.ddddelay', function (e) { if (dragging) fromX(e); })
      .on('mouseup.ddddelay touchend.ddddelay', function () { dragging = false; });
    delayDlg.on('wheel', function (e) {
      var o = e.originalEvent || e;
      step(o.deltaY > 0 || o.deltaX > 0 ? 1 : -1);
      e.preventDefault();
    });
    delayDlg.find('.ddd-delay__close').on('click', close);
    shade.on('click', close);
    var typeIn = function () {
      Lampa.Input.edit({ title: t('ddd_delay_input'), value: String(ms), free: true, nosave: true }, function (v) {
        var n = DddLogic.parseDelay(v);
        if (n !== null) set(n);
        Lampa.Controller.toggle('ddd_delay');
      });
    };
    delayDlg.find('.ddd-delay__value').on('click', typeIn);
    Lampa.Controller.add('ddd_delay', {
      toggle: function () {
        Lampa.Controller.clear();
      },
      left: function () { step(-1); },
      right: function () { step(1); },
      up: function () {},
      down: function () {},
      enter: typeIn,
      back: close
    });
    draw();
    Lampa.Controller.toggle('ddd_delay');
  }

  // ---- picture and speed ----

  var applyPicture = guard(function () {
    var v = video();
    if (!v) return;
    var aspect = DddLogic.aspectRatio(store('ddd_aspect', 'auto'));
    var zoom = store('ddd_zoom', 'fit');
    var p = DddLogic.picture(window.innerWidth, window.innerHeight, v.videoWidth, v.videoHeight, aspect, zoom, store('ddd_scale', 100));
    var plain = !p || (!aspect && zoom === 'fit') || (Math.abs(p.sx - 1) < 0.001 && Math.abs(p.sy - 1) < 0.001);
    $(v).toggleClass('ddd-pic', !plain);
    if (!plain) {
      v.style.setProperty('--ddd-sx', p.sx.toFixed(4));
      v.style.setProperty('--ddd-sy', p.sy.toFixed(4));
    }
  });

  var speedDone = false;
  var applySpeed = guard(function () {
    if (speedDone) return;
    speedDone = true;
    var s = store('ddd_speed', 'default');
    if (s !== 'default' && Lampa.PlayerVideo.speed) Lampa.PlayerVideo.speed(DddLogic.speed(s));
  });

  // ---- OSD ----

  var tsBusy = false;
  var tsText = '';

  function renderOsd() {
    var v = video();
    var lines = [];
    var clock = store('ddd_osd_clock', 'off');
    if (clock !== 'off') {
      var d = new Date();
      lines.push('<div style="opacity:' + (parseFloat(clock) / 100) + '">' + (d.getHours() < 10 ? '0' : '') + d.getHours() + ':' + (d.getMinutes() < 10 ? '0' : '') + d.getMinutes() + '</div>');
    }
    if (flag('ddd_osd_buffer', false) && v && v.duration > 0 && v.buffered && v.buffered.length) {
      lines.push('<div>' + t('ddd_buffer') + ' ' + DddLogic.bufferPercent(v.buffered.end(v.buffered.length - 1), v.duration) + '%</div>');
    }
    if (waitSec > 0) {
      lines.push('<div>' + t('ddd_wait') + (waitSec < 60 ? waitSec + ' ' + t('ddd_s') : Math.ceil(waitSec / 60) + ' ' + t('ddd_min')) + '<br>' + t('ddd_wait_ok') + '</div>');
    }
    // as DDD: the torrent line only with the controls up or while the video waits for data, not over the picture all the time
    var waiting = v && v.readyState < 3;
    if (tsText && flag('ddd_osd_torrent', true) && (waiting || $('.player-panel').hasClass('panel--visible'))) lines.push('<div>' + tsText + '</div>');
    osd.html(lines.join(''));
  }

  // The LampaX helper (/ts, /smart): Settings → Alloha's server address, the page's own in the Docker image; a TV app's
  // page is file://, so its origin never is the helper
  function helperBase() {
    var s = String(store('online_mod_alloha_server', '') || '').trim().replace(/\/+$/, '');
    return s && !/^https?:\/\//i.test(s) ? 'http://' + s : s;
  }

  // Lampa's TorrServer login, sent as Lampa sends it (a TorrServer with a password answers 401 without it)
  function tsAuth(xhr) {
    if (!flag('torrserver_auth', false)) return;
    xhr.setRequestHeader('Authorization', 'Basic ' + btoa(unescape(encodeURIComponent(store('torrserver_login', '') + ':' + Lampa.Storage.value('torrserver_password', '')))));
  }

  function tsBase(info) {
    var two = store('torrserver_use_link', 'one') === 'two';
    var u = String(store(two ? 'torrserver_url_two' : 'torrserver_url', '') || store(two ? 'torrserver_url' : 'torrserver_url_two', '') || '').replace(/\/+$/, '');
    if (!u) return info.base;
    return /^https?:\/\//i.test(u) ? u : 'http://' + u;
  }

  // The head start before a TorrServer stream plays smoothly: the video is held (never over a pause of the user's) until
  // the preload is in, with the wait on screen; OK or play starts it at once (28be54d)
  function preloadTick(info) {
    var v = video();
    if (pre.done || !v) return;
    // a hold never outlives its deadline, nor stats that do not come
    if (pre.holding && (Date.now() - pre.since > 180000 || (!lastJson && Date.now() - pre.since > 8000))) return releasePreload();
    if (!lastJson || !(v.duration > 0)) return;
    var file = null;
    (lastJson.file_stats || []).forEach(function (f) {
      if (f && f.id === info.index) file = f;
    });
    var size = (file && file.length) || lastJson.torrent_size || 0;
    var speed = lastJson.download_speed || 0;
    if (!(size > 0)) return;
    var bps = size / v.duration;
    var ahead = v.buffered && v.buffered.length ? Math.max(0, v.buffered.end(v.buffered.length - 1) - v.currentTime) : 0;
    var ready = Math.max(lastJson.preloaded_bytes || 0, ahead * bps);
    var remaining = size - DddLogic.byteAt(v.currentTime, v.duration, size);
    var rate = v.playbackRate || 1;
    var target = DddLogic.preloadBytes(size, v.duration * 1000, remaining, speed, rate);
    var need = speed > 0 ? target : Math.min(remaining, 10 * bps * rate);
    if (ready >= need || (pre.holding && Date.now() - pre.since > 180000)) return releasePreload();
    if (!pre.holding && v.readyState >= 3 && !v.paused) {
      v.pause();
      pre.holding = true;
      pre.since = Date.now();
    }
    waitSec = DddLogic.waitSeconds(need - ready, speed);
  }

  function releasePreload() {
    var v = video();
    var was = pre.holding;
    pre.done = true;
    pre.holding = false;
    waitSec = 0;
    if (was && v && v.paused) v.play();
    renderOsd();
  }

  var pollTorrent = guard(function () {
    var info = work && (DddLogic.streamInfo(work.url) || DddLogic.smartInfo(work.url));
    if (!info || tsBusy || !(flag('ddd_osd_torrent', true) || !pre.done)) return;
    tsBusy = true;
    var mine = token;
    var xhr = new XMLHttpRequest();
    xhr.open('POST', tsBase(info) + '/torrents');
    xhr.setRequestHeader('Content-Type', 'application/json');
    tsAuth(xhr);
    xhr.timeout = 4000;
    var finish = function (ok) {
      tsBusy = false;
      if (mine !== token || !work) return;
      var st = null;
      lastJson = null;
      try {
        lastJson = ok ? JSON.parse(xhr.responseText) : null;
        st = DddLogic.torrentStat(lastJson, info.index);
      } catch (e) {}
      preloadTick(info);
      tsText = st ? '↓ ' + DddLogic.formatSpeed(st.speed) + ' · ' + t('ddd_peers') + ' ' + st.active + '/' + st.peers + ' · ' + st.percent + '%' : '';
    };
    xhr.onload = function () { finish(xhr.status === 200); };
    xhr.onerror = xhr.ontimeout = function () { finish(false); };
    try {
      xhr.send(JSON.stringify({ action: 'get', hash: info.hash }));
    } catch (e) {
      finish(false);
    }
  });

  // ---- player lifecycle ----

  function ensureLayer() {
    var root = Lampa.Player.render();
    if (!layer) {
      layer = $('<div class="ddd-layer"></div>');
      skipBtn = $('<div class="ddd-skip"></div>').on('click', function () {
        doSkip(skipBtn.data('seg'));
      });
      seekBox = $('<div class="ddd-seek"></div>');
      osd = $('<div class="ddd-osd"></div>');
      strip = $('<div class="ddd-strip"><div class="ddd-strip__bar"></div><div class="ddd-strip__fill"></div><span class="ddd-strip__a"></span><span class="ddd-strip__b"></span></div>');
      sub2 = $('<span class="player-video__subtitles-text ddd-sub2"></span>');
      layer.append(skipBtn, seekBox, strip, osd);
    }
    if (!layer.parent().length) root.append(layer);
  }

  var onStart = guard(function (data) {
    work = data;
    token++;
    segs = [];
    skipped = [];
    watchedDone = false;
    speedDone = false;
    tsBusy = false;
    trackList = [];
    trackSel = -1;
    tsText = '';
    seekPending = null;
    chapters = [];
    extSegs = [];
    lastJson = null;
    waitSec = 0;
    subList = [];
    webSubs = [];
    subSel = null;
    extras = [];
    var info = DddLogic.streamInfo(data && data.url);
    pre = { done: !info || !flag('ddd_torrent_wait', true), holding: false, since: 0 };
    ensureLayer();
    applyStyle();
    if (DddLogic.subDelay(num('ddd_sub_delay', 0)).ms) applyDelay();
    loadChapters(info);
    clearInterval(timers.osd);
    clearInterval(timers.ts);
    timers.osd = setInterval(guard(renderOsd), 1000);
    timers.ts = setInterval(pollTorrent, 2000);
    pollTorrent();
    renderOsd();
    subMenu([]);
  });

  // A new episode from a smart playlist keeps the title's audio delay
  var onCreate = guard(function (e) {
    var data = e && e.data;
    // Lampa's own segments go to DDD, the one system that draws and skips them; Lampa reads data.segments on 'start',
    // after this, so taking them off here leaves its own skipping with nothing
    lampaSegs = data && data.segments && typeof data.segments === 'object' && flag('ddd_skip', true) ? data.segments : null;
    if (lampaSegs) delete data.segments;
    if (!data || !DddLogic.isSmart(data.url)) return;
    var ms = audioDelayMs(data);
    if (ms || /adelay=/.test(data.url)) data.url = DddLogic.smartUrl(data.url, ms);
  });

  var onLoaded = guard(function () {
    if (seekAfter !== null && video()) {
      video().currentTime = seekAfter;
      seekAfter = null;
    }
    loadSegments();
    applyPicture();
    applySpeed();
    watchSubs();
  });

  var onDestroy = guard(function () {
    work = null;
    token++;
    segs = [];
    skipped = [];
    trackList = [];
    seekPending = null;
    chapters = [];
    extSegs = [];
    extras = [];
    subList = [];
    lastJson = null;
    waitSec = 0;
    pre = { done: true, holding: false, since: 0 };
    if (delayDlg) delayDlg.remove();
    delayDlg = null;
    if (strip) strip.hide();
    if (sub2) sub2.empty().hide().detach();
    clearInterval(timers.osd);
    clearInterval(timers.ts);
    clearTimeout(timers.seek);
    clearTimeout(timers.seekHide);
    clearTimeout(timers.info);
    clearTimeout(timers.sub);
    if (subObs) subObs.disconnect();
    subObs = null;
    if (layer) layer.detach();
    if (skipBtn) skipBtn.hide();
    if (seekBox) seekBox.hide();
    if (osd) osd.empty();
  });

  var onClose = guard(function () {
    memory = {};
  });

  function sel(values) {
    var o = {};
    values.forEach(function (v) {
      o[v[0]] = v[1];
    });
    return o;
  }

  function range(from, to, step, fmt) {
    var out = [];
    for (var v = from; v <= to + 1e-9; v += step) out.push([String(fmt(v)), fmt(v) + '']);
    return out;
  }

  function addSettings() {
    var A = Lampa.SettingsApi;
    A.addComponent({
      component: 'ddd_player',
      name: t('ddd_title'),
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10 9.5v5l4-2.5z"/></svg>'
    });
    var apply = function () {
      applyStyle();
      applyPicture();
      applySpeed();
      drawMarks();
    };
    function title(name) {
      A.addParam({ component: 'ddd_player', param: { name: 'ddd_t_' + name, type: 'title' }, field: { name: t(name) } });
    }
    function trig(name, def, descr) {
      A.addParam({ component: 'ddd_player', param: { name: name, type: 'trigger', default: def }, field: { name: t(name), description: descr ? t(descr) : undefined }, onChange: apply });
    }
    function pick(name, def, values, descr) {
      A.addParam({ component: 'ddd_player', param: { name: name, type: 'select', values: sel(values), default: def }, field: { name: t(name), description: descr ? t(descr) : undefined }, onChange: apply });
    }
    var off = [['off', t('ddd_off')]];
    var autoDelays = off.concat([['0', t('ddd_now')]], [1, 2, 3, 5, 10].map(function (n) {
      return [String(n), n + ' s'];
    }));

    title('ddd_sec_keys');
    trig('ddd_keys', true, 'ddd_keys_d');
    pick('ddd_seek_step', '5', [['0.5', '0.5']].concat(range(1, 60, 1, function (v) { return v; })));
    pick('ddd_ok_action', 'both', [['both', t('ddd_ok_both')], ['pause', t('ddd_ok_pause')], ['panel', t('ddd_ok_panel')]]);

    title('ddd_sec_skip');
    trig('ddd_skip', true, 'ddd_skip_d');
    pick('ddd_skip_btn', '0', [['0', t('ddd_skip_all')]].concat(range(1, 30, 1, function (v) { return v; })));
    trig('ddd_marks', true);
    trig('ddd_aniskip', true);
    trig('ddd_introdb', true);
    DddLogic.types.forEach(function (ty) {
      pick('ddd_auto_' + ty, AUTO_DEF[ty] || 'off', autoDelays);
    });
    var colorNames = [t('ddd_yellow'), t('ddd_white'), t('lx_red'), t('ddd_green'), t('lx_blue'), t('lx_purple')];
    DddLogic.types.forEach(function (ty) {
      pick('ddd_color_' + ty, COLOR_DEF[ty], colorNames.map(function (c, i) { return [String(i), c]; }));
    });

    title('ddd_sec_audio');
    pick('ddd_audio_mem', 'playlist', off.concat([['playlist', t('ddd_mem_playlist')], ['title', t('ddd_mem_title')]]));
    trig('ddd_watched', true);

    title('ddd_sec_sub');
    trig('ddd_sub_style', false);
    pick('ddd_sub_size', '100', range(50, 250, 10, function (v) { return v; }));
    pick('ddd_sub_color', 'white', [['white', t('ddd_white')], ['yellow', t('ddd_yellow')], ['green', t('ddd_green')], ['cyan', t('ddd_cyan')]]);
    pick('ddd_sub_bg', 'dim', [['none', t('ddd_none')], ['dim', t('ddd_dim')], ['black', t('ddd_black')]]);
    pick('ddd_sub_edge', 'outline', [['none', t('ddd_none')], ['outline', t('ddd_outline')], ['shadow', t('ddd_shadow')]]);
    pick('ddd_sub_bottom', '8', range(0, 30, 1, function (v) { return v; }));
    A.addParam({
      component: 'ddd_player',
      param: { name: 'ddd_sub_delay', type: 'input', values: '', default: '0', placeholder: '0' },
      field: { name: t('ddd_sub_delay'), description: t('ddd_sub_delay_d') }
    });

    title('ddd_sec_pic');
    pick('ddd_aspect', 'auto', [['auto', t('ddd_auto')], ['4:3', '4:3'], ['16:9', '16:9'], ['1.85', '1.85:1'], ['2.35', '2.35:1'], ['2.39', '2.39:1']]);
    pick('ddd_zoom', 'fit', [['fit', t('ddd_zoom_fit')], ['zoom', t('ddd_zoom_zoom')], ['fill', t('ddd_zoom_fill')], ['scale', t('ddd_zoom_scale')]]);
    pick('ddd_scale', '100', range(50, 200, 5, function (v) { return v; }));
    pick('ddd_speed', 'default', [['default', t('ddd_default')]].concat(range(0.25, 4, 0.05, function (v) { return Math.round(v * 100) / 100; })));

    title('ddd_sec_osd');
    pick('ddd_osd_clock', 'off', off.concat([['40', '40%'], ['70', '70%'], ['100', '100%']]));
    trig('ddd_osd_buffer', false);
    trig('ddd_osd_torrent', true);
    trig('ddd_torrent_wait', true, 'ddd_torrent_wait_d');
    trig('ddd_chapters', true, 'ddd_chapters_d');
  }

  function start() {
    if (!window.Lampa || !Lampa.Player || !Lampa.PlayerVideo || !Lampa.SettingsApi) return;
    addLang();
    addSettings();
    applyStyle();
    hookSettings();
    Lampa.Player.listener.follow('create', onCreate);
    Lampa.Player.listener.follow('start', onStart);
    Lampa.Player.listener.follow('destroy', onDestroy);
    Lampa.Player.listener.follow('close', onClose);
    Lampa.PlayerVideo.listener.follow('loadeddata', onLoaded);
    Lampa.PlayerVideo.listener.follow('canplay', applySpeed);
    Lampa.PlayerVideo.listener.follow('timeupdate', onTime);
    Lampa.PlayerVideo.listener.follow('tracks', onTracks);
    Lampa.PlayerVideo.listener.follow('subs', onSubs);
    Lampa.PlayerVideo.listener.follow('webos_subs', guard(function (e) {
      webSubs = e.subs || [];
      setTimeout(guard(function () { if (work) subMenu(subList); }), 0); // Lampa sets its own menu right after this event
    }));
    // Lampa's menu turns every track off when a main one is picked: our extra lines go with them
    if (Lampa.PlayerPanel && Lampa.PlayerPanel.listener) Lampa.PlayerPanel.listener.follow('subsview', guard(function () {
      if (webSubs.length && selectedSub(subList)) webSubs[0].mode = 'showing'; // an added track: the embedded one goes off
      extras = [];
      renderExtras();
    }));
    if (Lampa.PlayerPanel && Lampa.PlayerPanel.listener) Lampa.PlayerPanel.listener.follow('visible', guard(renderOsd));
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
    window.addEventListener('resize', applyPicture);
  }

  if (window.appready) guard(start)();
  else Lampa.Listener.follow('app', function (e) {
    if (e.type === 'ready') guard(start)();
  });
})();

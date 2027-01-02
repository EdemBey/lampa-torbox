// Watch sync through the user's own Google Drive: the same lampax.json LampaX (the TV app) keeps, so a browser, the
// Lampa app and LampaX share resume points, history, bookmarks and marks. Google's sign-in for TVs (a code entered on
// a phone, scope drive.file) straight from the page: Google's OAuth answers any origin (CORS). The client is LampaX's
// own ("TVs and Limited Input devices"): drive.file shows an app only its own files, so another client would see
// another lampax.json. Google does not hold an installed app's secret secret; it is here by the owner's call (2026-12-15:
// no worker, sign-in in a browser too).
// Drive itself is called straight with the user's token. Synced at a start, a little after a play or a bookmark
// changes, and by the settings' button.
(function () {
  'use strict';

  // The Russian text -> [English, Ukrainian, Belarusian]; any other interface language reads English
  var SAY = {
    'Этот браузер не умеет fetch: синхронизация недоступна': ['This browser has no fetch: sync is not available', 'Цей браузер не вміє fetch: синхронізація недоступна', 'Гэты браўзер не ўмее fetch: сінхранізацыя недаступная'],
    'На телефоне откройте': ['On your phone, open', 'На телефоні відкрийте', 'На тэлефоне адкрыйце'],
    'и введите код': ['and enter the code', 'і введіть код', 'і ўвядзіце код'],
    'Код действует {n} мин.': ['The code works for {n} min.', 'Код діє {n} хв.', 'Код дзейнічае {n} хв.'],
    'Открыть страницу входа': ['Open the sign-in page', 'Відкрити сторінку входу', 'Адкрыць старонку ўваходу'],
    'Код скопирован': ['Code copied', 'Код скопійовано', 'Код скапіраваны'],
    'Код истёк, попробуйте ещё раз': ['The code expired, try again', 'Термін дії коду минув, спробуйте ще раз', 'Тэрмін дзеяння кода скончыўся, паспрабуйце яшчэ раз'],
    'Google Drive подключён, синхронизирую…': ['Google Drive connected, syncing…', 'Google Drive підключено, синхронізую…', 'Google Drive падключаны, сінхранізую…'],
    'Синхронизирую…': ['Syncing…', 'Синхронізую…', 'Сінхранізую…'],
    'Синхронизировано': ['Synced', 'Синхронізовано', 'Сінхранізавана'],
    'Не удалось синхронизировать': ['Could not sync', 'Не вдалося синхронізувати', 'Не ўдалося сінхранізаваць'],
    'Доступ не разрешён': ['Access was not allowed', 'Доступ не дозволено', 'Доступ не дазволены'],
    'Google не ответил, попробуйте позже': ['Google did not answer, try later', 'Google не відповів, спробуйте пізніше', 'Google не адказаў, паспрабуйце пазней'],
    'Google Drive отключён': ['Google Drive disconnected', 'Google Drive відключено', 'Google Drive адключаны'],
    'Последняя синхронизация: ': ['Last sync: ', 'Остання синхронізація: ', 'Апошняя сінхранізацыя: '],
    'Ещё не синхронизировано': ['Not synced yet', 'Ще не синхронізовано', 'Яшчэ не сінхранізавана'],
    'Войти': ['Sign in', 'Увійти', 'Увайсці'],
    'Войти в Google Drive': ['Sign in to Google Drive', 'Увійти в Google Drive', 'Увайсці ў Google Drive'],
    'Выйти из Google Drive': ['Sign out of Google Drive', 'Вийти з Google Drive', 'Выйсці з Google Drive'],
    'Синхронизация с LampaX через lampax.json': ['Sync with LampaX through lampax.json', 'Синхронізація з LampaX через lampax.json', 'Сінхранізацыя з LampaX праз lampax.json'],
    'Google Drive: синхронизировать': ['Google Drive: sync', 'Google Drive: синхронізувати', 'Google Drive: сінхранізаваць'],
    'Синхронизация просмотров с LampaX и другими устройствами через файл lampax.json в вашем Google Drive': ['Watch history synced with LampaX and other devices through the lampax.json file in your Google Drive', 'Синхронізація переглядів з LampaX та іншими пристроями через файл lampax.json у вашому Google Drive', 'Сінхранізацыя праглядаў з LampaX і іншымі прыладамі праз файл lampax.json у вашым Google Drive'],
    'Синхронизировать сейчас': ['Sync now', 'Синхронізувати зараз', 'Сінхранізаваць зараз'],
    'Сначала войдите в Google Drive': ['Sign in to Google Drive first', 'Спочатку увійдіть у Google Drive', 'Спачатку ўвайдзіце ў Google Drive']
  };
  function T(ru) {
    var lang = Lampa.Storage.get('language', 'ru'), said = SAY[ru];
    return lang === 'ru' || !said ? ru : said[lang === 'uk' ? 1 : lang === 'be' ? 2 : 0];
  }

  if (window.gdrive_sync_plugin) return;
  window.gdrive_sync_plugin = true;

  var CLIENT_ID = '1033360139050-ildhn8founkrod2al5ikfbedeujm5202.apps.googleusercontent.com';
  var CLIENT_SECRET = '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';
  var OAUTH = 'https://oauth2.googleapis.com';
  var SCOPE = 'https://www.googleapis.com/auth/drive.file';
  var FILES = 'https://www.googleapis.com/drive/v3/files';
  var UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
  var FILE = 'lampax.json';

  // @module gdrive-core
  // The pure half (tools/gdrive.test.mjs): DriveRows.merge of LampaX ported as is, and Lampa's storage
  // (file_view, favorite) to the file's shape and back. The file: {points: {hash: [time, duration, percent,
  // updated, card, season, episode]}, history|book|like|wath: [[t, [id, type, name, year, poster, score,
  // backdrop]], ...] newest first, marks: {"tv_1": "viewed"|"scheduled"|"thrown"}, viewed: [[t, card, season, episode],
  // ...] where a series' «Просмотрено» starts: the last episode out then (news.js keeps it here as lx_viewed),
  // last: {...} (LampaX's alone), runs: [["tv_37854", "One Piece", [[season, first, last, updated, percent[, step]], ...]], ...], runsAt}: the
  // episodes marked by hand (nothing played, 100 %, or 0 for a mark taken back), a point each in Lampa's storage.
  var core = (function () {
    var POINTS_MAX = 2000, HISTORY_MAX = 100, BOOK_MAX = 500, MARKS_MAX = 1000;
    var KINDS = ['book', 'like', 'wath'];
    var MARKS = ['viewed', 'scheduled', 'thrown'];
    var LAMPA_MARKS = ['look', 'viewed', 'scheduled', 'continued', 'thrown']; // Lampa keeps one of them a title
    var HASH = /^\d{1,10}$/, CARD = /^(movie|tv)_\d+$/;

    function object(o) {
      if (typeof o === 'string') {
        try { o = o.trim().charAt(0) === '{' ? JSON.parse(o) : {}; } catch (e) { o = {}; }
      }
      return o && typeof o === 'object' && !Array.isArray(o) ? o : {};
    }

    // ---- the runs (LampaX's MarkRuns) ----

    var HAND_MAX = 6000; // with POINTS_MAX below the 10000 points Lampa keeps: what it dropped would read as taken off

    function hashOf(title, season, episode) { // Lampa's key of an episode: Lampa.Utils.hash
      var s = season + (season > 10 ? ':' : '') + episode + title, h = 0;
      for (var i = 0; i < s.length; i++) h = (h << 5) - h + s.charCodeAt(i) | 0;
      return String(Math.abs(h));
    }

    function titled(titles, card, title) {
      var of = titles[card] = titles[card] || [];
      if (title && of.indexOf(title) < 0) of.push(title);
    }

    // The file's points, the runs' too, a point an episode; titles gets the original titles found
    function pointsOf(o, titles) {
      var out = keyed(o, 'points'), left = HAND_MAX;
      (Array.isArray(o.runs) ? o.runs : []).forEach(function (of) {
        if (!Array.isArray(of) || !Array.isArray(of[2]) || !/^tv_\d+$/.test(of[0]) || !of[1] || typeof of[1] !== 'string') return;
        titled(titles, of[0], of[1]);
        of[2].forEach(function (r) {
          if (!Array.isArray(r) || !(r[0] > 0) || !(r[1] > 0)) return;
          for (var e = r[1]; e <= r[2] && left > 0; e++, left--) {
            var h = hashOf(of[1], r[0], e), t = r[3] + (r[5] || 0) * (e - r[1]);
            if (!Array.isArray(out[h]) || at(out[h], 3) < t) out[h] = [0, 0, r[4], t, of[0], r[0], e];
          }
        });
      });
      return out;
    }

    // The title a point's key is made of, among those known for its card; undefined: not marked by hand, or none known
    function titleOf(h, p, titles) {
      if (!Array.isArray(p) || p[0] !== 0 || p[1] !== 0 || p[2] !== 0 && p[2] !== 100 || !(p[5] > 0) || !(p[6] > 0)) return undefined;
      return (titles[p[4]] || []).filter(function (t) { return hashOf(t, p[5], p[6]) === h; })[0];
    }

    // Past HAND_MAX in runs or POINTS_MAX beside them: the marks by hand go first, then the oldest. A series' last episode watched stays
    // whatever its age: where to go on from
    function cut(all, titles) {
      var keys = Object.keys(all), out = {};
      if (keys.length <= POINTS_MAX) return all;
      [true, false].forEach(function (run) {
        var of = keys.filter(function (h) { return (titleOf(h, all[h], titles) !== undefined) === run; }), last = {};
        of.forEach(function (h) {
          var p = all[h], l = last[p[4]];
          if (p[5] > 0 && p[2] >= 90 && (!l || p[5] > l[0] || p[5] === l[0] && p[6] > l[1])) last[p[4]] = [p[5], p[6]];
        });
        var isLast = function (p) { var l = last[p[4]]; return l && p[2] >= 90 && p[5] === l[0] && p[6] === l[1] ? 1 : 0; };
        of.sort(function (x, y) {
          var a = all[x], b = all[y];
          return isLast(b) - isLast(a) || byHand(a) - byHand(b) || at(b, 3) - at(a, 3) || at(b, 5) - at(a, 5) || at(b, 6) - at(a, 6) || (x < y ? 1 : -1); // the same ones on every device
        }).slice(0, run ? HAND_MAX : POINTS_MAX).forEach(function (h) { out[h] = all[h]; });
      });
      return out;
    }

    // out.points and out.runs (there also when empty: a file without it was written by a version that knows none)
    function pack(out, all, titles) {
      var hand = {};
      out.points = {};
      Object.keys(all).forEach(function (h) {
        var p = all[h], t = titleOf(h, p, titles);
        if (t === undefined) { out.points[h] = p; return; }
        var seasons = (hand[p[4]] = hand[p[4]] || {})[t] = hand[p[4]][t] || {};
        (seasons[p[5]] = seasons[p[5]] || []).push([p[6], p[6], p[3], p[2]]);
      });
      out.runs = [];
      Object.keys(hand).sort().forEach(function (card) {
        Object.keys(hand[card]).sort().forEach(function (t) {
          var runs = [];
          Object.keys(hand[card][t]).forEach(function (s) {
            joined(hand[card][t][s].sort(function (a, b) { return a[0] - b[0]; })).forEach(function (r) { runs.push([Number(s)].concat(r)); });
          });
          out.runs.push([card, t, runs]);
        });
      });
    }

    // Episodes in a row of one time, or each a millisecond after the one before (step 1: Lampa stamps its marks so). No time is
    // changed: a later play or a mark taken back elsewhere must stay the newer one.
    function joined(episodes) {
      var runs = [];
      episodes.forEach(function (p) {
        var l = runs[runs.length - 1], step = !l ? -1 : l[0] === l[1] ? p[2] - l[2] : l[4] || 0;
        if (l && p[0] === l[1] + 1 && p[3] === l[3] && (step === 0 || step === 1) && p[2] === l[2] + step * (p[0] - l[0])) {
          l[1] = p[0];
          if (step) l[4] = step;
        } else runs.push(p);
      });
      return runs;
    }

    function same(a, b) {
      return a === undefined ? b === undefined : b !== undefined && JSON.stringify(a) === JSON.stringify(b);
    }

    function at(v, time) {
      return Array.isArray(v) ? Number(v[time]) || 0 : 0;
    }

    function keyed(o, name) { // points, marks, last: key -> value
      var m = object(o[name]), out = {};
      for (var k in m) if (m[k] !== null && m[k] !== undefined) out[k] = m[k];
      return out;
    }

    function entries(o, name) { // a bookmark list by its title's key, the first of a key
      var a = Array.isArray(o[name]) ? o[name] : [], out = {};
      for (var i = 0; i < a.length; i++) {
        var card = Array.isArray(a[i]) && Array.isArray(a[i][1]) ? a[i][1] : null;
        if (card) {
          var k = card[1] + '_' + card[0];
          if (!(k in out)) out[k] = a[i];
        }
      }
      return out;
    }

    // time: where an entry keeps its time, -1 none (this side's wins), -2 none on a first sync (the file's wins).
    // kept: one missing on a side is as it was at the last sync, not removed
    function three(base, local, remote, time, kept) {
      var keys = {}, out = {}, k;
      for (k in base) keys[k] = 1;
      for (k in local) keys[k] = 1;
      for (k in remote) keys[k] = 1;
      for (k in keys) {
        var b = base[k], l = local[k], r = remote[k], got;
        if (kept && l === undefined) l = b;
        if (kept && r === undefined) r = b;
        var lc = !same(l, b), rc = !same(r, b);
        if (!lc) got = r;
        else if (!rc) got = l;
        else if (l === undefined || r === undefined) got = l === undefined ? r : l; // removed on one side, changed on the other: kept
        else got = time === -2 ? r : time < 0 || at(l, time) >= at(r, time) ? l : r;
        if (got !== undefined) out[k] = got;
      }
      return out;
    }

    // A point nothing was played for, marked by hand
    function byHand(v) {
      return Array.isArray(v) && Number(v[1]) === 0 && Number(v[2]) === 100 ? 1 : 0;
    }

    // Of one time by their keys: the same ones in the same order on every device (LampaX's DriveRows.newest), which each putting them
    // its own way wrote the file anew at every sync
    function newest(all, time, max) {
      return Object.keys(all).sort(function (x, y) { return at(all[y], time) - at(all[x], time) || (x < y ? -1 : x > y ? 1 : 0); }).slice(0, max);
    }

    function map(all, max, time) {
      var out = {};
      newest(all, time, max).forEach(function (k) { out[k] = all[k]; });
      return out;
    }

    function list(all, max) {
      return newest(all, 0, max).map(function (k) { return all[k]; });
    }

    // The file as a valid object, or null when missing, empty or broken
    function fileObject(remote) {
      if (typeof remote === 'string') {
        try { remote = JSON.parse(remote); } catch (e) { return null; }
      }
      return remote && typeof remote === 'object' && !Array.isArray(remote) ? remote : null;
    }

    // base: the file as merged at the last sync ({} never), local: this device now, remote: the file now
    // titles: {"tv_37854": ["One Piece"]}, the original titles this device knows.
    // Drive has no lock on a file: of two devices writing at once the last one's file stays. «seen» counts each device's writes
    // ({device: how many}); a file made without seeing what base holds is not merged against base (what it lacks would read as removed) but
    // against safe, the file as read before this device's last write, or else as a first sync.
    // A point is never taken for removed (the owner's ask, 2027-01-02: the sync must never lose what was watched): nobody takes one out (a
    // mark taken back is a point at 0), so one missing on a side was lost there, by a store emptied (Lampa's «Очистить кэш» drops the
    // whole timeline) or a file cut by another device. On a first sync (no base: not one written over, which has its own marks since)
    // a mark of both is the file's: this device's is as likely the old one.
    function merge(base, local, remote, titles, safe, device, now) {
      var r = fileObject(remote), b = object(r ? base : {}), l = object(local), out = {}, seen = keyed(object(base), 'seen'); // a file made anew counts on
      r = object(r);
      var first = !Object.keys(b).length, theirSeen = keyed(r, 'seen');
      for (var d in theirSeen) seen[d] = Math.max(Number(seen[d]) || 0, Number(theirSeen[d]) || 0);
      if (r.seen && !knows(r, b)) { // one without was written by a version that doesn't count: base, as ever
        b = object(safe);
        if (!knows(r, b)) b = {};
      }
      titles = titles || {};
      var was = pointsOf(b, titles), theirs = pointsOf(r, titles), mine = pointsOf(l, titles), own = pointsOf(object(base), titles);
      // What this device had at its last sync and has no more it lost, also when that sync is no base for this file (written over): its
      // count goes into the file all the same, telling the others the file holds what it wrote
      for (var p in own) if (!(p in mine)) mine[p] = own[p];
      // A version that knows no runs writes the file without them: what it lacks is not taken off there. runsAt says when they were
      // put back: another time than this device's last sync, and some may be only here still, or here newer
      out.runsAt = r.runs ? Number(r.runsAt) || 0 : Math.max(Date.now(), (Number(b.runsAt) || 0) + 1);
      if (!r.runs || out.runsAt !== (Number(b.runsAt) || 0)) {
        var kept = pointsOf({ runs: b.runs }, titles);
        for (var h in kept) if (!(h in theirs) || at(theirs[h], 3) < at(kept[h], 3)) theirs[h] = kept[h];
      }
      pack(out, cut(three(was, mine, theirs, 3, true), titles), titles);
      out.history = list(three(entries(b, 'history'), entries(l, 'history'), entries(r, 'history'), 0), HISTORY_MAX);
      KINDS.forEach(function (kind) {
        out[kind] = list(three(entries(b, kind), entries(l, kind), entries(r, kind), 0), BOOK_MAX);
      });
      out.marks = three(keyed(b, 'marks'), keyed(l, 'marks'), keyed(r, 'marks'), first ? -2 : -1);
      out.viewed = list(three(entries(b, 'viewed'), entries(l, 'viewed'), entries(r, 'viewed'), 0), MARKS_MAX);
      out.last = map(three(keyed(b, 'last'), keyed(l, 'last'), keyed(r, 'last'), 5), Infinity, 5);
      out.seen = seen;
      for (var k in r) if (!(k in out)) out[k] = r[k]; // a newer LampaX's field: written back as it was
      // To be written. The count is the write's time (now), when that is more: a device that starts anew (another profile, signed in
      // again) counts on from what the file says of it, and a file written over meanwhile says an older count. Two of its writes had
      // one number then, and a file made by a device that had seen the first passed for one that holds the second: what this device
      // had added since read as taken out
      if (canon(out) !== canon(r)) seen[device] = Math.max((seen[device] || 0) + 1, Number(now) || 0);
      return out;
    }

    // Whether the file was made with all that x holds
    function knows(file, x) {
      var f = keyed(file, 'seen'), s = keyed(x, 'seen');
      return Object.keys(s).every(function (d) { return (Number(f[d]) || 0) >= Number(s[d]); });
    }

    // Equal as data, whatever order the keys came in (LampaX's org.json keeps no order)
    function canon(v) {
      if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
      if (v && typeof v === 'object') {
        return '{' + Object.keys(v).sort().map(function (k) { return JSON.stringify(k) + ':' + canon(v[k]); }).join(',') + '}';
      }
      return JSON.stringify(v);
    }

    // ---- Lampa's storage ----

    function typeOf(card) {
      return card.original_name ? 'tv' : 'movie'; // as Lampa's Timeline.link tells them
    }

    // A TMDB title only: the file's titles are TMDB's (LampaX's cards)
    function tmdb(card) {
      return !!card && /^\d+$/.test(String(card.id)) && (!card.source || card.source === 'tmdb' || card.source === 'cub');
    }

    function array(card) {
      var name = card.name || card.title || card.original_name || card.original_title || '';
      var date = String(card.release_date || card.first_air_date || '');
      return [Number(card.id), typeOf(card), name, date.slice(0, 4), card.poster_path || '', Math.round((Number(card.vote_average) || 0) * 10), card.backdrop_path || ''];
    }

    // A LampaX card as Lampa's: enough for a poster in a list; opening it asks TMDB for the rest
    function lampaCard(a) {
      var tv = a[1] === 'tv', c = { id: Number(a[0]), source: 'tmdb', poster_path: a[4] || '', backdrop_path: a[6] || '', vote_average: (Number(a[5]) || 0) / 10 };
      if (tv) { c.name = c.original_name = a[2]; c.first_air_date = a[3] || ''; }
      else { c.title = c.original_title = a[2]; c.release_date = a[3] || ''; }
      return c;
    }

    function cardsById(fav) {
      var out = {};
      (fav.card || []).forEach(function (c) { if (c && c.id !== undefined) out[c.id] = c; });
      return out;
    }

    // Lampa keeps no time a bookmark; its lists are newest first (a play puts its title first). The times of keys, a list: the last sync's
    // (known) for a title standing where that sync left it, or its play's (seen: a point newer here than the last sync's, the
    // history's alone), if later. Any other one is dated by what says when it came: its play, or the file's time for it (theirs: one
    // the last sync had not, or had older. It is another device's, here since a sync cut short before it was noted, or opened here as
    // well), which says nothing of the ones under it. A point here may be another device's too (taken in by a sync that was not
    // noted), so one title's play never says that another was opened again. What nothing dates and stands above all the last sync
    // left, or was not in that sync at all, came or was opened again since: from now, and under every one above it (one opened
    // and then an older title played over it came before that play).
    // One that nothing dates on a first sync (fresh false) is dated where it cannot be later than it was watched: the start of the
    // year it came out (born; the history's alone, a bookmark may be older than its film), else the start of time, in the list's
    // order. Stamped from now, put beside a dated neighbour or «a month ago», a whole old list read as watched lately and pushed
    // what the other devices played out of the file's HISTORY_MAX (the owner's history, 2027-01-02).
    function times(keys, known, seen, theirs, born, fresh, now) {
      var out = [], stands = [], order = -Infinity, top = keys.length, i, b, s, f;
      for (i = keys.length - 1; i >= 0; i--) {
        b = known[keys[i]];
        if (b !== undefined && b >= order) { stands[i] = true; top = i; order = b; }
      }
      for (i = 0; i < keys.length; i++) {
        b = known[keys[i]];
        s = seen[keys[i]];
        f = theirs[keys[i]];
        if (stands[i]) out[i] = s > b ? s : b;
        else if (f !== undefined && !(s > f)) { out[i] = f; continue; }
        else if (s !== undefined && !(s <= b)) out[i] = s;
        else out[i] = fresh && (i < top || b === undefined) ? now : b !== undefined ? b : (born[keys[i]] || 0) + keys.length - i;
        now = Math.min(now, out[i]) - 1; // one under it came before it
      }
      return out;
    }

    // When each title was last played, of the points given: {"tv_1": ms}. A point with no length was marked by hand, not played; a film's
    // may have no card: Lampa's key of it is its original title's
    function playedAt(points, cards) {
      var out = {}, films = {};
      for (var id in cards) if (tmdb(cards[id]) && typeOf(cards[id]) === 'movie') films[hashOf(cards[id].original_title || cards[id].title || '', '', '')] = 'movie_' + id;
      for (var h in points) {
        var k = points[h][4] || films[h];
        if (k && points[h][1] > 0) out[k] = Math.max(out[k] || 0, at(points[h], 3));
      }
      return out;
    }

    // This device's side of the merge. viewed: Lampa's file_view, fav: its favorite (null: CUB keeps them, so
    // the file's are left as they were), hidden: marks the last sync could not show (no card), kept as the file had
    // them so they are not taken for removed, and «history:tv_1»: a title of a list that Lampa could not show (toLampa); starts: lx_viewed,
    // the file's «viewed» on this device; remote: the file now.
    function fromLampa(viewed, fav, base, hidden, now, starts, remote, next) {
      var b = object(base), bp = pointsOf(b, {}), out = { points: {} }, h;
      for (h in viewed) {
        var v = viewed[h];
        if (!HASH.test(h) || !v || typeof v !== 'object') continue;
        var card = CARD.test(v.card) ? v.card : '', s = card ? parseInt(v.season, 10) || 0 : 0, e = s > 0 ? parseInt(v.episode, 10) || 0 : 0;
        if (!card && Array.isArray(bp[h]) && bp[h][4]) { card = bp[h][4]; s = bp[h][5]; e = bp[h][6]; } // what it came with stays
        out.points[h] = [Math.round(Number(v.time) || 0), Math.round(Number(v.duration) || 0), Math.round(Number(v.percent) || 0), Number(v.updated) || 0, card, s, e];
      }
      out.last = keyed(b, 'last'); // LampaX's own: never changed here
      if (!fav) {
        ['history'].concat(KINDS).forEach(function (kind) { out[kind] = Array.isArray(b[kind]) ? b[kind] : []; });
        out.marks = keyed(b, 'marks');
        out.viewed = Array.isArray(b.viewed) ? b.viewed : [];
        return out;
      }
      // next: the file as a sync merged it that was not noted (cut short, or Lampa's lists changed meanwhile). Its points may be in
      // Lampa's timeline already and its titles in the lists: they are not plays made or titles opened here since
      var cards = cardsById(fav), since = {}, file = object(remote), n = object(next), np = pointsOf(n, {});
      for (h in out.points) if (out.points[h][3] > at(bp[h], 3) && out.points[h][3] > at(np[h], 3)) since[h] = out.points[h]; // played here since the last sync: a first one, ever
      var played = playedAt(since, cards);
      ['history'].concat(KINDS).forEach(function (kind) {
        var be = entries(b, kind), known = {}, seen = {}, theirs = {}, born = {}, keys = [], arrays = [], k;
        for (k in be) known[k] = at(be[k], 0);
        [entries(file, kind), entries(n, kind)].forEach(function (their) {
          for (k in their) if (!(at(their[k], 0) <= known[k]) && !(at(their[k], 0) <= theirs[k])) theirs[k] = at(their[k], 0);
        });
        (fav[kind] || []).forEach(function (id) {
          var c = cards[id];
          if (!tmdb(c)) return;
          var a = array(c), key = a[1] + '_' + a[0], year = a[3] ? Date.UTC(a[3], 0, 1) : 0;
          if (keys.indexOf(key) >= 0) return;
          keys.push(key);
          arrays.push(a);
          if (kind !== 'history') return;
          if (played[key]) seen[key] = played[key];
          if (year > 0 && year < now) born[key] = year;
        });
        var t = times(keys, known, seen, theirs, born, Array.isArray(b[kind]), now);
        out[kind] = arrays.map(function (a, i) { return [t[i], a]; });
        (hidden || []).forEach(function (h) { // not shown here, so not removed here: as the file had it
          var x = h.slice(kind.length + 1);
          if (h.indexOf(kind + ':') === 0 && be[x] && keys.indexOf(x) < 0) out[kind].push(be[x]);
        });
      });
      out.marks = {};
      MARKS.forEach(function (m) {
        (fav[m] || []).forEach(function (id) {
          if (tmdb(cards[id])) out.marks[typeOf(cards[id]) + '_' + id] = m;
        });
      });
      var bm = keyed(b, 'marks');
      (hidden || []).forEach(function (k) { if (bm[k] !== undefined && out.marks[k] === undefined) out.marks[k] = bm[k]; });
      out.viewed = marked(starts, out.marks);
      return out;
    }

    // marks.js's marks of someone synced with CUB without Premium (lx_marks: {"tv_1": [mark, card]}) as the file's
    function marksOut(own) {
      var out = {};
      for (var k in own) if (filed(own[k])) out[k] = own[k][0];
      return out;
    }
    function filed(m) { // the others («Смотрю», another source's title, '') are this device's alone
      return MARKS.indexOf(m[0]) >= 0 && (!m[1] || tmdb(m[1]));
    }
    // Signed in again, another profile, Premium over: the file went on without these. Only what was marked since they were last sent
    // (sent: {"tv_1": mark}) is news, the rest is the file's to say
    function marksSince(own, sent) {
      var out = {};
      for (var k in own) if (!filed(own[k]) || sent[k] !== own[k][0]) out[k] = own[k];
      return out;
    }
    // ... with the ones taken off since as the base, so that they go from the file too
    function marksGone(own, sent) {
      var out = {};
      for (var k in own) if (own[k][0] === '' && MARKS.indexOf(sent[k]) >= 0) out[k] = sent[k];
      return { marks: out };
    }
    // ... and back: own as it is now, was as it went into the merge; one changed meanwhile stays, for the next sync
    function marksIn(merged, own, was) {
      var marks = keyed(merged, 'marks'), out = {}, cards = {}, k;
      ['history'].concat(KINDS, ['viewed']).forEach(function (kind) {
        var e = entries(merged, kind);
        for (var x in e) if (!cards[x] && e[x][1][2]) cards[x] = lampaCard(e[x][1]);
      });
      for (k in own) {
        var kept = !was[k] || was[k][0] !== own[k][0];
        if (kept || marks[k] === own[k][0] || !marks[k] && !filed(own[k])) out[k] = own[k];
      }
      for (k in marks) if (!out[k] && !(was[k] && !own[k])) out[k] = [marks[k], own[k] && own[k][1] || cards[k] || null];
      return out;
    }

    // The starting points whose series still has the mark
    function marked(starts, marks) {
      var e = entries({ v: starts }, 'v');
      return Object.keys(e).filter(function (k) { return marks[k] === 'viewed'; }).map(function (k) { return e[k]; });
    }

    // lx_viewed after a sync: the file's; one the file doesn't have (written by a version without them) stays this device's
    function startsOf(merged, starts, fav) {
      var all = entries({ v: fav ? marked(starts, keyed(merged, 'marks')) : starts }, 'v'), got = entries(merged, 'viewed');
      for (var k in got) if (!all[k] || at(got[k], 0) >= at(all[k], 0)) all[k] = got[k]; // with CUB on this device's never gets into the file
      return list(all, MARKS_MAX);
    }

    // The merged file into Lampa's storage: the points that differ, and (fav not null) the four lists and the marks
    // made the file's for every TMDB title; titles of other sources stay. Returns what changed and the marks that
    // could not be shown (no card known for them).
    function toLampa(merged, viewed, fav) {
      var changed = { viewed: false, fav: false }, hidden = [];
      var mp = pointsOf(merged, {});
      for (var h in mp) {
        var p = mp[h], v = viewed[h];
        if (!Array.isArray(p) || v && typeof v === 'object' && (v.updated || 0) > p[3]) continue; // played on meanwhile: the next sync's
        var road = { time: p[0], duration: p[1], percent: p[2], profile: v && v.profile || 0, updated: p[3] };
        if (p[4]) { road.card = p[4]; if (p[5] > 0) { road.season = p[5]; road.episode = p[6]; } }
        if (v && typeof v === 'object' && v.time === road.time && v.duration === road.duration && v.percent === road.percent
          && (v.updated || 0) === road.updated && (v.card || '') === (road.card || '')) continue;
        viewed[h] = road;
        changed.viewed = true;
      }
      if (!fav) return { changed: changed, hidden: Object.keys(keyed(merged, 'marks')) };
      var before = JSON.stringify(fav);
      ['card', 'history'].concat(KINDS, LAMPA_MARKS).forEach(function (k) { if (!Array.isArray(fav[k])) fav[k] = []; });
      var cards = cardsById(fav), known = {};
      function cardOf(a) {
        var c = cards[a[0]];
        if (!c || typeOf(c) !== a[1]) { c = lampaCard(a); cards[c.id] = c; }
        known[a[1] + '_' + a[0]] = c;
        return c;
      }
      ['history'].concat(KINDS).forEach(function (kind) { (merged[kind] || []).forEach(function (e) { cardOf(e[1]); }); });
      ['history'].concat(KINDS).forEach(function (kind) {
        var ids = [], old = fav[kind] || [];
        (merged[kind] || []).forEach(function (e) {
          // a film and a series of one id: Lampa keeps one card an id and shows the one it has. The other is told to fromLampa (hidden): taken
          // for removed here, it left the file and the TV's list
          if (typeOf(cards[e[1][0]]) === e[1][1]) ids.push(cards[e[1][0]].id);
          else hidden.push(kind + ':' + e[1][1] + '_' + e[1][0]);
        });
        // titles of other sources (YummyAnime…) are not in the file: each stays before the title that followed it, or after the one
        // before it, or first when neither is left. Put after the file's, Lampa's own limit of 100 took them out first, whenever they
        // were watched
        old.forEach(function (id, i) {
          if (tmdb(cards[id]) || ids.indexOf(id) >= 0) return;
          for (var to = -1, j = i + 1; j < old.length && to < 0; j++) to = ids.indexOf(old[j]);
          for (j = i - 1; j >= 0 && to < 0; j--) to = ids.indexOf(old[j]) + 1 || -1;
          ids.splice(Math.max(to, 0), 0, id);
        });
        fav[kind] = ids;
      });
      var marks = keyed(merged, 'marks');
      marked(merged.viewed, marks).forEach(function (e) { if (e[1][2] && !cards[e[1][0]]) cardOf(e[1]); }); // a series marked on another device, in no list; with no name yet, or with a film's id, it waits (hidden)
      for (var id in cards) if (tmdb(cards[id])) known[typeOf(cards[id]) + '_' + id] = known[typeOf(cards[id]) + '_' + id] || cards[id];
      MARKS.forEach(function (m) { // a TMDB title's mark is the file's
        fav[m] = fav[m].filter(function (x) { return !tmdb(cards[x]) || marks[typeOf(cards[x]) + '_' + x] === m; });
      });
      for (var k in marks) {
        var c = known[k], m = marks[k];
        if (!c || cards[c.id] !== c || MARKS.indexOf(m) < 0) { hidden.push(k); continue; } // no card, or a film's mark and Lampa shows the series of that id
        LAMPA_MARKS.forEach(function (n) { if (n !== m) fav[n] = fav[n].filter(function (x) { return x != c.id; }); });
        if (fav[m].indexOf(c.id) < 0) fav[m].unshift(c.id);
      }
      // a card stays while a list holds it, as Lampa's remove() keeps them
      var used = {};
      ['history'].concat(KINDS, LAMPA_MARKS).forEach(function (k) { fav[k].forEach(function (x) { used[x] = 1; }); });
      fav.card = Object.keys(cards).map(function (x) { return cards[x]; }).filter(function (c) { return used[c.id]; });
      changed.fav = JSON.stringify(fav) !== before;
      return { changed: changed, hidden: hidden };
    }

    // The original titles of the series in Lampa's lists, and of the ones marked here (episodes.js: lx_titles)
    function titlesOf(fav, marked) {
      var out = {};
      for (var k in marked) titled(out, k, String(marked[k]));
      ((fav && fav.card) || []).forEach(function (c) { if (tmdb(c) && c.original_name) titled(out, 'tv_' + c.id, c.original_name); });
      return out;
    }

    return { marksSince: marksSince, marksGone: marksGone, marked: marked, marksOut: marksOut, marksIn: marksIn, titlesOf: titlesOf, hashOf: hashOf, pointsOf: pointsOf, HAND_MAX: HAND_MAX, merge: merge, canon: canon, fromLampa: fromLampa, toLampa: toLampa, startsOf: startsOf, array: array, lampaCard: lampaCard, POINTS_MAX: POINTS_MAX };
  })();
  // @end gdrive-core

  // ---- the sign-in and Drive ----

  function store(name, value) {
    if (value === undefined) return Lampa.Storage.get(name, '');
    Lampa.Storage.set(name, value);
  }

  function auth() {
    var a = store('gdrive_auth');
    return a && a.access_token ? a : null;
  }

  // Google's OAuth: a form POST (no preflight); the same four calls LampaX's Drive makes
  var FORMS = {
    '/code': function () { return { url: '/device/code', form: { client_id: CLIENT_ID, scope: SCOPE } }; },
    '/token': function (b) { return { url: '/token', form: { client_id: CLIENT_ID, client_secret: CLIENT_SECRET, device_code: b.device_code, grant_type: 'urn:ietf:params:oauth:grant-type:device_code' } }; },
    '/refresh': function (b) { return { url: '/token', form: { client_id: CLIENT_ID, client_secret: CLIENT_SECRET, refresh_token: b.refresh_token, grant_type: 'refresh_token' } }; },
    '/revoke': function (b) { return { url: '/revoke', form: { token: b.token } }; }
  };

  function post(path, body) {
    var c = FORMS[path](body || {});
    var form = Object.keys(c.form).map(function (k) { return k + '=' + encodeURIComponent(c.form[k]); }).join('&');
    return fetch(OAUTH + c.url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: form })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { status: r.status, json: j }; }); });
  }

  var renewing = null;

  // The token lasts an hour: a 401 renews it once (one renewal for calls that meet it together); a refresh token
  // Google no longer takes signs out.
  function renew(stale) {
    if (renewing) return renewing;
    var now = auth();
    if (!now) return Promise.resolve(null);
    if (now.access_token !== stale.access_token) return Promise.resolve(now);
    if (!now.refresh_token) return Promise.resolve(null);
    renewing = post('/refresh', { refresh_token: now.refresh_token }).then(function (a) {
      renewing = null;
      if (a.status === 200 && a.json.access_token) {
        var got = { access_token: a.json.access_token, refresh_token: a.json.refresh_token || now.refresh_token };
        store('gdrive_auth', got);
        return got;
      }
      if (a.status === 400 || a.status === 401) signedOut();
      return null;
    }, function (e) { renewing = null; throw e; });
    return renewing;
  }

  function drive(url, options) {
    var a = auth();
    if (!a) return Promise.reject(new Error('signed out'));
    function once(token) {
      var o = Object.assign({}, options || {});
      o.headers = Object.assign({ Authorization: 'Bearer ' + token.access_token }, o.headers || {});
      return fetch(url, o);
    }
    return once(a).then(function (r) {
      if (r.status !== 401) return r;
      return renew(a).then(function (b) { return b ? once(b) : r; });
    });
  }

  function signedOut() {
    store('gdrive_auth', {});
    store('gdrive_file', '');
    store('gdrive_base', '');
    store('gdrive_safe', '');
    store('gdrive_next', '');
    store('gdrive_hidden', []);
  }

  function findFile() {
    var q = encodeURIComponent("name='" + FILE + "' and trashed=false");
    return drive(FILES + '?orderBy=modifiedTime%20desc&fields=' + encodeURIComponent('files(id)') + '&q=' + q).then(function (r) {
      if (!r.ok) throw new Error('Drive list: HTTP ' + r.status);
      return r.json();
    }).then(function (j) { return j.files && j.files[0] ? j.files[0].id : ''; });
  }

  function readFile(id) {
    if (!id) return Promise.resolve({ id: '', text: '' });
    return drive(FILES + '/' + id + '?alt=media').then(function (r) {
      if (r.status === 404) return { id: '', text: '' }; // deleted in Drive: made again
      if (!r.ok) throw new Error('Drive read: HTTP ' + r.status);
      return r.text().then(function (t) { return { id: id, text: t }; });
    });
  }

  function writeFile(id, json) {
    if (id) {
      return drive(UPLOAD + '/' + id + '?uploadType=media', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: json })
        .then(function (r) { if (!r.ok) throw new Error('Drive write: HTTP ' + r.status); return id; });
    }
    var boundary = 'lampax' + Date.now();
    var body = '--' + boundary + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + JSON.stringify({ name: FILE }) + '\r\n--' + boundary
      + '\r\nContent-Type: application/json\r\n\r\n' + json + '\r\n--' + boundary + '--\r\n';
    return drive(UPLOAD + '?uploadType=multipart&fields=id', { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + boundary }, body: body })
      .then(function (r) {
        if (!r.ok) throw new Error('Drive create: HTTP ' + r.status);
        return r.json();
      }).then(function (j) { return j.id; });
  }

  // ---- the sync ----

  function cubKeepsBookmarks() {
    try { return !!(Lampa.Account && Lampa.Account.Permit && Lampa.Account.Permit.sync); } catch (e) { return false; }
  }

  var running = false, again = false, waiting = null;

  // One at a time: two at once would merge with the same base and write over each other; one asked meanwhile runs after.
  function sync(done) {
    if (!auth() || typeof fetch !== 'function') return done && done(false);
    if (running) {
      again = true;
      if (done) waiting = done;
      return;
    }
    running = true;
    again = false;
    var file;
    var known = store('gdrive_file');
    // Looked for by its name at every sync, the newest one: two devices that signed in at once, or met the file deleted, each made one,
    // kept its id and never met again. The id kept is for a list that does not show the file yet
    findFile().then(function (id) { return readFile(id || known); }).then(function (f) {
      file = f;
      var base = store('gdrive_base') || {};
      var fav = cubKeepsBookmarks() ? null : Lampa.Storage.get('favorite', '{}');
      // CUB turned on or off, or its profile changed: this device's lists are others now, and against the old base what
      // they lack would read as removed
      var mine = !fav && window.lx_marks ? window.lx_marks() : null, own = mine && mine.kept;
      var side = Lampa.Timeline.filename() + (fav ? '' : own ? ' cub own' : ' cub'), was = store('gdrive_side');
      var safe = store('gdrive_safe') || {}, next = store('gdrive_next') || {};
      if (own && was !== side) {
        base = safe = next = {};
        if (f.text) {
          var before = store('gdrive_' + mine.name) || {};
          base = core.marksGone(own, before);
          own = core.marksSince(own, before);
        }
      } else if (was && was !== side) base = safe = next = {};
      var device = store('gdrive_device');
      if (!device) store('gdrive_device', device = Math.random().toString(16).slice(2, 12));
      var snapshot = JSON.stringify(fav);
      var local = core.fromLampa(Lampa.Storage.get(Lampa.Timeline.filename(), {}), fav, base, store('gdrive_hidden') || [], Date.now(), store('lx_viewed'), f.text, next);
      if (own) {
        local.marks = core.marksOut(own);
        local.viewed = core.marked(core.startsOf({ viewed: base.viewed }, store('lx_viewed'), null), local.marks);
      }
      var merged = core.merge(base, local, f.text, core.titlesOf(Lampa.Storage.get('favorite', '{}'), Lampa.Storage.get('lx_titles', '{}')), safe, device, Date.now());
      var remote = f.text ? (function () { try { return JSON.parse(f.text); } catch (e) { return null; } })() : null;
      var same = remote && core.canon(merged) === core.canon(remote);
      // kept until this sync is noted: cut short before that, the next one knows by it what this one sent and took in, and dates none
      // of it from now
      store('gdrive_next', merged);
      var write = same ? Promise.resolve(f.id) : writeFile(f.id, JSON.stringify(merged));
      return write.then(function (id) {
        store('gdrive_file', id);
        if (!same) store('gdrive_safe', remote || {});
        // read again: the user may have played or bookmarked while Drive answered
        var viewed = Lampa.Storage.get(Lampa.Timeline.filename(), {});
        var now = fav && Lampa.Storage.get('favorite', '{}');
        var still = !fav || JSON.stringify(now) === snapshot;
        // bookmarks changed meanwhile: merged once more right after, against the old base, for the file's lists are not taken in here
        if (!still) again = true;
        var got = core.toLampa(merged, viewed, still ? now : null);
        if (still) store('gdrive_hidden', got.hidden);
        var starts = core.startsOf(merged, store('lx_viewed'), still ? now : null);
        if (core.canon(starts) !== core.canon(store('lx_viewed'))) store('lx_viewed', starts);
        if (own) {
          var ownNow = Lampa.Storage.get(mine.name, '{}') || {}, taken = core.marksIn(merged, ownNow, mine.kept), sent = {};
          for (var k in own) sent[k] = own[k][0];
          for (k in merged.marks) sent[k] = merged.marks[k];
          store('gdrive_' + mine.name, sent);
          if (core.canon(taken) !== core.canon(ownNow)) {
            Lampa.Storage.set(mine.name, taken);
            Lampa.Listener.send('state:changed', { target: 'favorite', reason: 'read' });
          }
        }
        if (got.changed.viewed) {
          Lampa.Storage.set(Lampa.Timeline.filename(), viewed);
          if (Lampa.Timeline.read) Lampa.Timeline.read();
        }
        if (got.changed.fav) {
          Lampa.Storage.set('favorite', now);
          if (Lampa.Favorite.read) Lampa.Favorite.read();
        }
        // after Lampa's own storage (LampaX's Drive.sync): with a base that knows more than this device keeps, what it lacks would read
        // as removed here and be taken off everywhere
        if (still) {
          store('gdrive_base', merged);
          store('gdrive_side', side);
          store('gdrive_next', '');
        }
      });
    }).then(function () {
      store('gdrive_synced', Date.now());
      finish(true);
    }, function (e) {
      console.log('GDrive', 'sync', e && e.message || e);
      finish(false);
    });

    function finish(ok) {
      running = false;
      if (done) done(ok);
      var w = waiting;
      waiting = null;
      if (again) sync(w);
    }
  }

  var soon = null;

  // A play or a bookmark changed: synced once they stop changing (a play reports its point every few seconds)
  function later() {
    clearTimeout(soon);
    soon = setTimeout(function () { sync(); }, 15000);
  }

  // ---- the settings ----

  function signIn() {
    if (typeof fetch !== 'function') return Lampa.Noty.show(T('Этот браузер не умеет fetch: синхронизация недоступна'));
    var closed = false;
    post('/code').then(function (a) {
      if (a.status !== 200 || !a.json.user_code) throw new Error('code: HTTP ' + a.status);
      var c = a.json, site = String(c.verification_url || 'https://www.google.com/device').replace(/^https?:\/\//, '');
      var html = $('<div class="about"><div style="font-size:1.2em;line-height:1.6">' + T('На телефоне откройте') + ' <b>' + site
        + '</b><br>' + T('и введите код') + '<div style="font-size:2.2em;font-weight:700;letter-spacing:.1em;margin:.5em 0">' + c.user_code
        + '</div>' + T('Код действует {n} мин.').replace('{n}', Math.round((c.expires_in || 1800) / 60)) + '</div></div>');
      // one tap on a phone: Google's page takes the code from ?user_code= (measured: google.com/device redirects with it kept)
      var link = String(c.verification_url || 'https://www.google.com/device') + '?user_code=' + encodeURIComponent(c.user_code);
      var open = $('<div class="simple-button selector" style="margin-top:1em;display:inline-block;padding:.9em 1.4em">' + T('Открыть страницу входа') + '</div>');
      // one tap comes as both click and Lampa's hover:enter: the first one acts
      open.on('hover:enter click', function () {
        if (open.data('fired')) return;
        open.data('fired', true);
        setTimeout(function () { open.data('fired', false); }, 600);
        try { Lampa.Utils.copyTextToClipboard(c.user_code, function () { Lampa.Noty.show(T('Код скопирован')); }, function () {}); } catch (e) {} // if the page ignores the link's code
        if (window.AndroidJS && AndroidJS.openBrowser) AndroidJS.openBrowser(link); else window.open(link, '_blank');
      });
      html.append(open);
      // the same link as a QR for a phone's camera (LampaX DriveSignIn's qr, 656604a); Lampa's own generator, white for a camera
      try {
        var qr = $('<div style="width:11em;height:11em;margin:1em auto 0;padding:.5em;background:#fff;border-radius:.5em;box-sizing:content-box"></div>');
        html.append(qr);
        Lampa.Utils.qrcode(link, qr, function () { qr.remove(); });
      } catch (e) {}
      Lampa.Modal.open({
        title: 'Google Drive',
        html: html,
        size: 'medium',
        onBack: function () {
          closed = true;
          Lampa.Modal.close();
          Lampa.Controller.toggle('settings_component');
        }
      });
      var interval = Math.max(1, c.interval || 5) * 1000, until = Date.now() + (c.expires_in || 1800) * 1000;
      (function poll() {
        if (closed) return;
        if (Date.now() > until) return fail(T('Код истёк, попробуйте ещё раз'));
        setTimeout(function () {
          if (closed) return;
          post('/token', { device_code: c.device_code }).then(function (t) {
            if (t.status === 200 && t.json.access_token) {
              signedOut(); // a new account starts from nothing: the last one's file is not this one's
              store('gdrive_auth', { access_token: t.json.access_token, refresh_token: t.json.refresh_token || '' });
              closed = true;
              Lampa.Modal.close();
              Lampa.Controller.toggle('settings_component');
              Lampa.Noty.show(T('Google Drive подключён, синхронизирую…'));
              sync(function (ok) { Lampa.Noty.show(ok ? T('Синхронизировано') : T('Не удалось синхронизировать')); });
              return;
            }
            var error = t.json.error;
            if (error === 'slow_down') interval += 5000;
            else if (error === 'expired_token') return fail(T('Код истёк, попробуйте ещё раз'));
            else if (error === 'access_denied') return fail(T('Доступ не разрешён'));
            poll();
          }, poll);
        }, interval);
      })();

      function fail(text) {
        closed = true;
        Lampa.Modal.close();
        Lampa.Controller.toggle('settings_component');
        Lampa.Noty.show(text);
      }
    }).catch(function (e) {
      console.log('GDrive', 'sign-in', e && e.message || e);
      Lampa.Noty.show(T('Google не ответил, попробуйте позже'));
    });
  }

  function signOut() {
    var a = auth();
    signedOut();
    if (a) post('/revoke', { token: a.refresh_token || a.access_token }).catch(function () {});
    Lampa.Noty.show(T('Google Drive отключён'));
  }

  function synced() {
    var t = store('gdrive_synced');
    return t ? T('Последняя синхронизация: ') + new Date(t).toLocaleString() : T('Ещё не синхронизировано');
  }

  // ---- the head's profile icon: Google Drive there too (the owner's ask, 2026-12-15) ----
  // Lampa's icon opens CUB's sign-in (not signed in) or the CUB profiles list. Our rows are added after Lampa drew its own,
  // nothing of Lampa's replaced: the list gets Google Drive items, the sign-in window a Google Drive button under it.
  function driveItems() {
    if (!auth()) return [{ title: T('Войти в Google Drive'), subtitle: T('Синхронизация с LampaX через lampax.json'), gdrive: 'in' }];
    return [
      { title: T('Google Drive: синхронизировать'), subtitle: synced(), gdrive: 'now' },
      { title: T('Выйти из Google Drive'), gdrive: 'out' }
    ];
  }
  function driveDo(what) {
    if (what === 'in') signIn();
    else if (what === 'out') signOut();
    else if (what === 'now') {
      Lampa.Noty.show(T('Синхронизирую…'));
      sync(function (ok) { Lampa.Noty.show(ok ? T('Синхронизировано') : T('Не удалось синхронизировать')); });
    }
  }
  function profileHook() {
    var profiles = Lampa.Lang.translate('account_profiles');
    var show = Lampa.Select.show;
    Lampa.Select.show = function (params) {
      if (params && params.title === profiles && Array.isArray(params.items)) {
        var pick = params.onSelect;
        params.items = params.items.concat([{ title: 'Google Drive', separator: true }], driveItems());
        params.onSelect = function (a) {
          if (a && a.gdrive) {
            Lampa.Controller.toggle('head');
            return driveDo(a.gdrive);
          }
          if (pick) return pick.apply(this, arguments);
        };
      }
      return show.apply(this, arguments);
    };
  }

  function addSettings() {
    // LampaX keeps Google Drive under Settings → Account, next to the CUB account: here under Lampa's Synchronization
    Lampa.SettingsApi.addParam({ component: 'account', param: { name: 'gdrive_title', type: 'title' }, field: { name: 'Google Drive' } });
    Lampa.SettingsApi.addParam({
      component: 'account',
      param: { name: 'gdrive_account', type: 'button' },
      field: { name: T('Войти'), description: T('Синхронизация просмотров с LampaX и другими устройствами через файл lampax.json в вашем Google Drive') },
      onRender: function (item) {
        item.find('.settings-param__name').text(auth() ? T('Выйти из Google Drive') : T('Войти в Google Drive'));
      },
      onChange: function () {
        if (auth()) signOut();
        else signIn();
      }
    });
    Lampa.SettingsApi.addParam({
      component: 'account',
      param: { name: 'gdrive_now', type: 'button' },
      field: { name: T('Синхронизировать сейчас'), description: synced() },
      onRender: function (item) {
        item.find('.settings-param__descr').text(auth() ? synced() : T('Сначала войдите в Google Drive'));
      },
      onChange: function () {
        if (!auth()) return Lampa.Noty.show(T('Сначала войдите в Google Drive'));
        Lampa.Noty.show(T('Синхронизирую…'));
        sync(function (ok) { Lampa.Noty.show(ok ? T('Синхронизировано') : T('Не удалось синхронизировать')); });
      }
    });
  }

  function start() {
    addSettings();
    profileHook();
    Lampa.Listener.follow('state:changed', function (e) {
      // 'read' is our own taking in of the file: only the user's changes ask for a sync
      if (e.reason === 'update' && (e.target === 'timeline' || e.target === 'favorite')) later();
    });
    setTimeout(function () { sync(); }, 3000);
    // LampaX c9bbbcb: also when the player comes back (Lampa's own player, or the app shown again after an external one)
    // and when Home is shown again: what the other devices played meanwhile. At most once a minute; sync() runs one at a
    // time and runs a request made meanwhile once after
    var lastAuto = 0;
    var again = function () {
      if (!auth() || Date.now() - lastAuto < 60000) return;
      lastAuto = Date.now();
      sync();
    };
    try { Lampa.Player.listener.follow('destroy', again); } catch (e) {}
    document.addEventListener('visibilitychange', function () { if (!document.hidden) again(); });
    Lampa.Listener.follow('activity', function (e) {
      if (e.type === 'start' && e.component === 'main' && e.object && e.object.activity) again();
    });
  }

  if (window.appready) start();
  else {
    Lampa.Listener.follow('app', function (e) {
      if (e.type === 'ready') start();
    });
  }
})();

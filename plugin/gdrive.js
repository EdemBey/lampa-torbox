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
  // last: {...} (LampaX's alone)}.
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

    // time: where an entry keeps its time, -1 none (this side's wins)
    function three(base, local, remote, time) {
      var keys = {}, out = {}, k;
      for (k in base) keys[k] = 1;
      for (k in local) keys[k] = 1;
      for (k in remote) keys[k] = 1;
      for (k in keys) {
        var b = base[k], l = local[k], r = remote[k], got;
        var lc = !same(l, b), rc = !same(r, b);
        if (!lc) got = r;
        else if (!rc) got = l;
        else if (l === undefined || r === undefined) got = l === undefined ? r : l; // removed on one side, changed on the other: kept
        else got = time < 0 || at(l, time) >= at(r, time) ? l : r;
        if (got !== undefined) out[k] = got;
      }
      return out;
    }

    // A point nothing was played for, marked by hand: past the limit it goes before where a film was left (LocalMine.prune)
    function byHand(v, time) {
      return time === 3 && Array.isArray(v) && Number(v[1]) === 0 && Number(v[2]) === 100 ? 1 : 0;
    }

    function newest(all, time, max) {
      return Object.keys(all).sort(function (x, y) { return byHand(all[x], time) - byHand(all[y], time) || at(all[y], time) - at(all[x], time); }).slice(0, max);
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
    function merge(base, local, remote) {
      var r = fileObject(remote), b = object(r ? base : {}), l = object(local), out = {};
      r = object(r);
      out.points = map(three(keyed(b, 'points'), keyed(l, 'points'), keyed(r, 'points'), 3), POINTS_MAX, 3);
      out.history = list(three(entries(b, 'history'), entries(l, 'history'), entries(r, 'history'), 0), HISTORY_MAX);
      KINDS.forEach(function (kind) {
        out[kind] = list(three(entries(b, kind), entries(l, kind), entries(r, kind), 0), BOOK_MAX);
      });
      out.marks = three(keyed(b, 'marks'), keyed(l, 'marks'), keyed(r, 'marks'), -1);
      out.viewed = list(three(entries(b, 'viewed'), entries(l, 'viewed'), entries(r, 'viewed'), 0), MARKS_MAX);
      out.last = map(three(keyed(b, 'last'), keyed(l, 'last'), keyed(r, 'last'), 5), Infinity, 5);
      for (var k in r) if (!(k in out)) out[k] = r[k]; // a newer LampaX's field: written back as it was
      return out;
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

    // Lampa keeps no time a bookmark; its lists are newest first. A title where it was since the last sync keeps
    // its time from then; one added or moved up is stamped from now, so the order stays the list's.
    function stamp(keys, baseT, now) {
      var out = [], prev = -Infinity;
      for (var i = keys.length - 1; i >= 0; i--) {
        var b = baseT[keys[i]], t = b !== undefined && b > prev ? b : Math.max(prev + 1, now - i);
        out[i] = t;
        prev = t;
      }
      return out;
    }

    // This device's side of the merge. viewed: Lampa's file_view, fav: its favorite (null: CUB keeps them, so
    // the file's are left as they were), hidden: marks the last sync could not show (no card), kept as the file had
    // them so they are not taken for removed; starts: lx_viewed, the file's «viewed» on this device.
    function fromLampa(viewed, fav, base, hidden, now, starts) {
      var b = object(base), bp = keyed(b, 'points'), out = { points: {} }, h;
      var pts = {};
      for (h in viewed) {
        var v = viewed[h];
        if (!HASH.test(h) || !v || typeof v !== 'object') continue;
        var card = CARD.test(v.card) ? v.card : '', s = card ? parseInt(v.season, 10) || 0 : 0, e = s > 0 ? parseInt(v.episode, 10) || 0 : 0;
        if (!card && Array.isArray(bp[h]) && bp[h][4]) { card = bp[h][4]; s = bp[h][5]; e = bp[h][6]; } // what it came with stays
        pts[h] = [Math.round(Number(v.time) || 0), Math.round(Number(v.duration) || 0), Math.round(Number(v.percent) || 0), Number(v.updated) || 0, card, s, e];
      }
      out.points = map(pts, POINTS_MAX, 3);
      out.last = keyed(b, 'last'); // LampaX's own: never changed here
      if (!fav) {
        ['history'].concat(KINDS).forEach(function (kind) { out[kind] = Array.isArray(b[kind]) ? b[kind] : []; });
        out.marks = keyed(b, 'marks');
        out.viewed = Array.isArray(b.viewed) ? b.viewed : [];
        return out;
      }
      var cards = cardsById(fav);
      ['history'].concat(KINDS).forEach(function (kind) {
        var baseT = {}, be = entries(b, kind), keys = [], arrays = [];
        for (var k in be) baseT[k] = at(be[k], 0);
        (fav[kind] || []).forEach(function (id) {
          var c = cards[id];
          if (!tmdb(c)) return;
          var a = array(c), key = a[1] + '_' + a[0];
          if (keys.indexOf(key) >= 0) return;
          keys.push(key);
          arrays.push(a);
        });
        var t = stamp(keys, baseT, now);
        out[kind] = arrays.map(function (a, i) { return [t[i], a]; });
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
      var mp = keyed(merged, 'points');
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
      ['history'].concat(KINDS).forEach(function (kind) {
        var ids = (merged[kind] || []).map(function (e) { return cardOf(e[1]).id; });
        // titles of other sources (YummyAnime…) are not in the file: they stay, after the file's
        (fav[kind] || []).forEach(function (id) { if (!tmdb(cards[id]) && ids.indexOf(id) < 0) ids.push(id); });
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
        if (!c || MARKS.indexOf(m) < 0) { hidden.push(k); continue; }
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

    return { merge: merge, canon: canon, fromLampa: fromLampa, toLampa: toLampa, startsOf: startsOf, array: array, lampaCard: lampaCard, POINTS_MAX: POINTS_MAX };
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
    (known ? Promise.resolve(known) : findFile()).then(readFile).then(function (f) {
      file = f;
      var base = store('gdrive_base') || {};
      var fav = cubKeepsBookmarks() ? null : Lampa.Storage.get('favorite', '{}');
      // CUB turned on or off, or its profile changed: this device's lists are others now, and against the old base what
      // they lack would read as removed
      var side = Lampa.Timeline.filename() + (fav ? '' : ' cub'), was = store('gdrive_side');
      if (was && was !== side) base = {};
      var snapshot = JSON.stringify(fav);
      var local = core.fromLampa(Lampa.Storage.get(Lampa.Timeline.filename(), {}), fav, base, store('gdrive_hidden') || [], Date.now(), store('lx_viewed'));
      var merged = core.merge(base, local, f.text);
      var remote = f.text ? (function () { try { return JSON.parse(f.text); } catch (e) { return null; } })() : null;
      var write = remote && core.canon(merged) === core.canon(remote) ? Promise.resolve(f.id) : writeFile(f.id, JSON.stringify(merged));
      return write.then(function (id) {
        store('gdrive_file', id);
        // read again: the user may have played or bookmarked while Drive answered
        var viewed = Lampa.Storage.get(Lampa.Timeline.filename(), {});
        var now = fav && Lampa.Storage.get('favorite', '{}');
        var still = !fav || JSON.stringify(now) === snapshot;
        // bookmarks changed meanwhile: merged once more right after, against the old base, for the file's lists are not taken in here
        if (!still) again = true;
        else {
          store('gdrive_base', merged);
          store('gdrive_side', side);
        }
        var got = core.toLampa(merged, viewed, still ? now : null);
        if (still) store('gdrive_hidden', got.hidden);
        var starts = core.startsOf(merged, store('lx_viewed'), still ? now : null);
        if (core.canon(starts) !== core.canon(store('lx_viewed'))) store('lx_viewed', starts);
        if (got.changed.viewed) {
          Lampa.Storage.set(Lampa.Timeline.filename(), viewed);
          if (Lampa.Timeline.read) Lampa.Timeline.read();
        }
        if (got.changed.fav) {
          Lampa.Storage.set('favorite', now);
          if (Lampa.Favorite.read) Lampa.Favorite.read();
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

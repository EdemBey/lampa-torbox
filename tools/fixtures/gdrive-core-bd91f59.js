// plugin/gdrive.js's core as it was on 2027-01-02 (bd91f59, with LampaX 2.2.4 in the field): the old devices of tools/gdrive-sim.test.mjs.
// Frozen: never edited, it is what those devices run.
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

    // A point nothing was played for, marked by hand
    function byHand(v) {
      return Array.isArray(v) && Number(v[1]) === 0 && Number(v[2]) === 100 ? 1 : 0;
    }

    function newest(all, time, max) {
      return Object.keys(all).sort(function (x, y) { return at(all[y], time) - at(all[x], time); }).slice(0, max);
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
    function merge(base, local, remote, titles, safe, device) {
      var r = fileObject(remote), b = object(r ? base : {}), l = object(local), out = {}, seen = keyed(object(base), 'seen'); // a file made anew counts on
      r = object(r);
      var theirSeen = keyed(r, 'seen');
      for (var d in theirSeen) seen[d] = Math.max(Number(seen[d]) || 0, Number(theirSeen[d]) || 0);
      if (r.seen && !knows(r, b)) { // one without was written by a version that doesn't count: base, as ever
        b = object(safe);
        if (!knows(r, b)) b = {};
      }
      titles = titles || {};
      var was = pointsOf(b, titles), theirs = pointsOf(r, titles);
      // A version that knows no runs writes the file without them: what it lacks is not taken off there. runsAt says when they were
      // put back: another time than this device's last sync, and some may be only here still, or here newer
      out.runsAt = r.runs ? Number(r.runsAt) || 0 : Math.max(Date.now(), (Number(b.runsAt) || 0) + 1);
      if (!r.runs || out.runsAt !== (Number(b.runsAt) || 0)) {
        var kept = pointsOf({ runs: b.runs }, titles);
        for (var h in kept) if (!(h in theirs) || at(theirs[h], 3) < at(kept[h], 3)) theirs[h] = kept[h];
      }
      pack(out, cut(three(was, pointsOf(l, titles), theirs, 3), titles), titles);
      out.history = list(three(entries(b, 'history'), entries(l, 'history'), entries(r, 'history'), 0), HISTORY_MAX);
      KINDS.forEach(function (kind) {
        out[kind] = list(three(entries(b, kind), entries(l, kind), entries(r, kind), 0), BOOK_MAX);
      });
      out.marks = three(keyed(b, 'marks'), keyed(l, 'marks'), keyed(r, 'marks'), -1);
      out.viewed = list(three(entries(b, 'viewed'), entries(l, 'viewed'), entries(r, 'viewed'), 0), MARKS_MAX);
      out.last = map(three(keyed(b, 'last'), keyed(l, 'last'), keyed(r, 'last'), 5), Infinity, 5);
      out.seen = seen;
      for (var k in r) if (!(k in out)) out[k] = r[k]; // a newer LampaX's field: written back as it was
      if (canon(out) !== canon(r)) seen[device] = (seen[device] || 0) + 1; // to be written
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

    // A first sync: when these titles came is not known. Stamped from now, they would all read as newer than what the other devices played
    // today and push it out of the file's HISTORY_MAX. known: the file's times and the points'; one without stands right after the title
    // before it in the list, the first ones right before the next known; with none known, past the file's oldest and a month back.
    function aged(keys, known, theirs, now) {
      var next = keys.filter(function (k) { return known[k]; })[0], t = known[next] + keys.indexOf(next) + 1;
      if (!next) t = Object.keys(theirs).reduce(function (min, k) { return Math.min(min, at(theirs[k], 0)); }, now - 30 * 864e5);
      return keys.map(function (k) { return t = known[k] || t - 1; });
    }

    // When each title was last played: {"tv_1": ms}; a film's point may have no card: Lampa's key of it is its original title's
    function playedAt(points, cards) {
      var out = {}, films = {};
      for (var id in cards) if (tmdb(cards[id]) && typeOf(cards[id]) === 'movie') films[hashOf(cards[id].original_title || cards[id].title || '', '', '')] = 'movie_' + id;
      for (var h in points) {
        var k = points[h][4] || films[h];
        if (k) out[k] = Math.max(out[k] || 0, at(points[h], 3));
      }
      return out;
    }

    // This device's side of the merge. viewed: Lampa's file_view, fav: its favorite (null: CUB keeps them, so
    // the file's are left as they were), hidden: marks the last sync could not show (no card), kept as the file had
    // them so they are not taken for removed; starts: lx_viewed, the file's «viewed» on this device; remote: the file now.
    function fromLampa(viewed, fav, base, hidden, now, starts, remote) {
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
      var cards = cardsById(fav), played = playedAt(out.points, cards);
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
        var t;
        if (Array.isArray(b[kind])) t = stamp(keys, baseT, now);
        else {
          var theirs = entries(object(remote), kind), known = {};
          keys.forEach(function (k) { known[k] = Math.max(at(theirs[k], 0), kind === 'history' && played[k] || 0); });
          t = aged(keys, known, theirs, now);
        }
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

    // The original titles of the series in Lampa's lists, and of the ones marked here (episodes.js: lx_titles)
    function titlesOf(fav, marked) {
      var out = {};
      for (var k in marked) titled(out, k, String(marked[k]));
      ((fav && fav.card) || []).forEach(function (c) { if (tmdb(c) && c.original_name) titled(out, 'tv_' + c.id, c.original_name); });
      return out;
    }

    return { marksSince: marksSince, marksGone: marksGone, marked: marked, marksOut: marksOut, marksIn: marksIn, titlesOf: titlesOf, hashOf: hashOf, pointsOf: pointsOf, HAND_MAX: HAND_MAX, merge: merge, canon: canon, fromLampa: fromLampa, toLampa: toLampa, startsOf: startsOf, array: array, lampaCard: lampaCard, POINTS_MAX: POINTS_MAX };
  })();

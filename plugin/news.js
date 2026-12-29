// «Новая серия» and «Вышла в вашей озвучке» in Lampa's own bell, and «Расписание» as a month's calendar, as LampaX
// (ebcb3bd: LocalMine.airing, Schedule, ScheduleRows): the air dates of the series you watch come from TMDB once a
// day when Lampa is open (the browser has no background service), kept in Lampa.Storage; the bell takes a notice per
// episode (Lampa.Notice, once: its id says which); the calendar replaces Lampa's bookmark-based timetable screen.
// «Просмотрено» on a series (LampaX's LocalMine: viewed, finished, behind) means all that was out was watched: it comes by
// itself with the last episode out and goes when that one is unwatched; the series leaves «Продолжить просмотр», stays in
// «Расписание» and is back in the row and the bell when a later episode is out. Where it starts is in lx_viewed.
(function () {
  'use strict';

  // The Russian text -> [English, Ukrainian, Belarusian]; any other interface language reads English
  var SAY = {
    'Вышла в вашей озвучке': ['Out in your voice', 'Вийшла у вашій озвучці', 'Выйшла ў вашай агучцы'],
    'Новая серия': ['New episode', 'Нова серія', 'Новая серыя'],
    'Ничего нового по сериалам, которые вы смотрите, в ближайшие четыре недели.': ['Nothing new for the series you watch in the next four weeks.', 'Нічого нового за серіалами, які ви дивитеся, у найближчі чотири тижні.', 'Нічога новага па серыялах, якія вы глядзіце, у бліжэйшыя чатыры тыдні.']
  };
  function T(ru) {
    var lang = Lampa.Storage.get('language', 'ru'), said = SAY[ru];
    return lang === 'ru' || !said ? ru : said[lang === 'uk' ? 1 : lang === 'be' ? 2 : 0];
  }

  if (window.lx_news_plugin) return;
  window.lx_news_plugin = true;

  // @module news-core
  // The pure half (tools/news.test.mjs). Dates are "YYYY-MM-DD"; a day is a number of days since 1970-01-01 (UTC).
  var DAY = 86400000, DATE = /^\d{4}-\d{2}-\d{2}$/;
  var SHOWS_MAX = 100;

  function epochDay(s) {
    if (!DATE.test(String(s))) return null;
    return Math.floor(Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / DAY);
  }
  function isoOf(day) {
    return new Date(day * DAY).toISOString().slice(0, 10);
  }
  function monthStart(day) {
    return epochDay(isoOf(day).slice(0, 8) + '01');
  }
  function weekday(day) { // 0 = Monday
    return (new Date(day * DAY).getUTCDay() + 6) % 7;
  }

  function past(ep, w) { // [season, episode] after w
    return ep[0] > w[0] || ep[0] === w[0] && ep[1] > w[1];
  }

  // The last aired episode is news: aired in the past two weeks and past the furthest one watched.
  // a = [nextDate, nextS, nextE, lastDate, lastS, lastE, numberedOn], w = [season, episode]
  function isNews(a, w, today) {
    var d = a && epochDay(a[3]);
    if (d === null || d === undefined) return false;
    if (!past([a[4], a[5]], w)) return false;
    return d <= today && d >= today - 14;
  }

  // TMDB numbers some series on through their seasons (One Piece S23 = 1156..1180), LampaX counts each season from 1: how far on
  // the last episode's season starts (1155), 0 for any other series (LocalMine.Show.own). j: TMDB's tv/{id}
  function numberedOn(j) {
    var l = j.last_episode_to_air, before = 0, own = 0;
    if (!l) return 0;
    (j.seasons || []).forEach(function (s) {
      if (s.season_number > 0 && s.season_number < l.season_number) before += s.episode_count || 0;
      if (s.season_number === l.season_number) own = s.episode_count || 0;
    });
    return own && before >= own && l.episode_number > before ? before : 0;
  }
  function byTmdb(season, episode, air) { // LampaX's number of the last season's episode as TMDB has it
    return air && air[6] && season === air[4] && episode <= air[6] ? episode + air[6] : episode;
  }

  // The furthest episode watched through (90 %) of a card key ("tv_1399") in Lampa's file_view
  function furthest(viewed, key, air) {
    var s = 0, e = 0, h;
    for (h in viewed) {
      var v = viewed[h];
      if (!v || v.card !== key || !(v.season > 0) || !(v.percent >= 90)) continue;
      var ep = [+v.season, byTmdb(+v.season, +v.episode, air)];
      if (past(ep, [s, e])) {
        s = ep[0];
        e = ep[1];
      }
    }
    return [s, e];
  }
  // The furthest watched, what a «Просмотрено» mark covers too (start: its entry in lx_viewed, [time, card, season, episode])
  function reach(w, start) {
    return start && past([start[2], start[3]], w) ? [start[2], start[3]] : w;
  }

  // What a series' episodes watched (true) or unwatched (false) just now, {"2_5": true}, do to its mark: true puts it, false
  // takes it off, null nothing: only the last one out counts. A season after its season is Lampa's own cut of a long one, not TMDB's
  function verdict(eps, air) {
    var at = Object.keys(eps).filter(function (k) {
      var ep = k.split('_').map(Number);
      return air[4] > 0 && ep[0] === air[4] && byTmdb(ep[0], ep[1], air) >= air[5];
    });
    return at.length ? at.some(function (k) { return eps[k]; }) : null;
  }

  // The marked series whose dates are asked today, at most max: the ones with a date ahead (or none asked yet), then the
  // ended ones in turn, day by day (LocalMine.series). ids: the newest mark first
  function inTurn(ids, air, max, today) {
    var ended = ids.filter(function (id) { return air[id] && !air[id][0]; });
    var out = ids.filter(function (id) { return ended.indexOf(id) < 0; }).slice(0, max);
    var left = Math.min(max - out.length, ended.length);
    for (var i = 0; i < left; i++) out.push(ended[(today * left + i) % ended.length]);
    return out;
  }

  function played(viewed, key) { // anything of the card was played
    for (var h in viewed) if (viewed[h] && viewed[h].card === key) return true;
    return false;
  }

  // Your voice among a source's voices for an episode (WhereScreen.mine's rule: the kept voice, or the only one
  // there is when none was kept)
  function inVoice(voices, kept) {
    var list = voices || [];
    if (kept) return list.indexOf(kept) >= 0;
    var seen = {}, n = 0;
    list.forEach(function (v) { if (!seen[v]) { seen[v] = 1; n++; } });
    return n === 1;
  }

  // The new episode of a series ([season, episode]) while it is not yet found in your voice: the one to ask the
  // source about; null: none, or found. voiced = [season, episode, time, voice]
  function fresh(air, voiced, w, today) {
    if (!isNews(air, w, today)) return null;
    return voiced && voiced[0] === air[4] && voiced[1] === air[5] ? null : [air[4], air[5]];
  }

  // Whole weeks, Monday first: from the week of this month's first day to the week four weeks ahead of today
  function gridDays(today) {
    var from = monthStart(today);
    from -= weekday(from);
    var to = today + 28;
    to += 6 - weekday(to);
    var out = [];
    for (var d = from; d <= to; d++) out.push(d);
    return out;
  }

  // The calendar's entries: a watched series' episodes from this month's first day to four weeks ahead ("aired",
  // "airs", "out" in your voice; only the next one when its season's dates are not known). items: [{id, air, eps,
  // voiced}]. Sorted by day.
  function coming(items, today) {
    var from = monthStart(today), out = [];
    items.forEach(function (it) {
      var a = it.air;
      if (!a) return;
      var season = it.eps && it.eps.length ? it.eps : [[a[0], a[1], a[2]]];
      season.forEach(function (p) {
        var d = epochDay(p[0]);
        if (d === null || d < from || d > today + 28) return;
        // the last one out may have Lampa's own number (airFor), its season's list has TMDB's
        var v = it.voiced, mine = v && (v[0] === p[1] && v[1] === p[2] || p[0] === a[3] && v[0] === a[4] && v[1] === a[5]);
        out.push({ date: p[0], day: d, id: it.id, season: p[1], episode: p[2], state: mine ? 'out' : d < today ? 'aired' : 'airs' });
      });
    });
    out.sort(function (x, y) { return x.day - y.day; });
    return out;
  }

  // At most max keys of a map stay (a series' id is a number: the lowest ids go first, whenever they came)
  function trim(map, max) {
    var keys = Object.keys(map);
    while (keys.length > (max || SHOWS_MAX)) delete map[keys.shift()];
    return map;
  }
  // @end news-core

  // ---- Lampa side ----

  var STORE = 'lx_news_state';
  var PROBES = (window.lx_news_probes = window.lx_news_probes || {}); // balancer name -> function (card, season, episode, done(voices|null))

  function state() {
    var s = Lampa.Storage.get(STORE, '{}');
    if (typeof s === 'string') { try { s = JSON.parse(s); } catch (e) { s = {}; } }
    if (!s || typeof s !== 'object') s = {};
    s.air = s.air || {};
    s.eps = s.eps || {};
    s.voiced = s.voiced || {};
    return s;
  }
  function save(s) {
    trim(s.air, 1100); trim(s.voiced); // the dates of every marked series (setStart) and the history's; eps: run()'s
    Lampa.Storage.set(STORE, s);
  }
  function todayStr() {
    var d = new Date();
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }

  // a series opened on its page has title and original_title too: Lampa puts them there
  function isSeries(c) {
    if (!c || !c.id) return false;
    if (c.source && c.source !== 'tmdb' && c.source !== 'cub') return false;
    return !!(c.name || c.original_name || c.number_of_seasons || c.first_air_date);
  }
  function list(type) {
    try { return Lampa.Favorite.get({ type: type }) || []; } catch (e) { return []; }
  }

  // ---- «Просмотрено» on a series ----

  var STARTS = 'lx_viewed'; // [[time, card, season, episode], ...] as lampax.json has them (gdrive.js): never changed in place
  function starts() {
    var a = Lampa.Storage.get(STARTS, '[]');
    return Array.isArray(a) ? a : [];
  }
  function startOf(id) {
    return starts().filter(function (e) { return e && e[1] && e[1][0] == id; })[0];
  }
  function setStart(card, air, time) { // air null: taken off
    var all = starts().filter(function (e) { return e && e[1] && e[1][0] != card.id; });
    if (air) all.unshift([time, [Number(card.id), 'tv', card.name || card.original_name || '', String(card.first_air_date || '').slice(0, 4),
      card.poster_path || '', Math.round((Number(card.vote_average) || 0) * 10), card.backdrop_path || ''], air[4], air[5]]);
    Lampa.Storage.set(STARTS, all.slice(0, 1000));
  }

  // A series' dates now; TMDB not answering: the ones it had
  function airNow(id, done) {
    var kept = function () {
      var air = state().air[id];
      if (air) done(air, null);
    };
    tmdb('tv/' + id, function (j) {
      airFor(j || {}, function (air) {
        if (!air) return kept();
        var st = state();
        st.air[id] = air;
        save(st);
        done(air, j);
      });
    }, kept);
  }

  // Marked or taken off by hand (LocalMine.list)
  function onMark(e) {
    if (e.type !== 'viewed' || !e.card) return;
    if (e.method === 'remove') return startOf(e.card.id) && setStart(e.card, null);
    var s = startOf(e.card.id);
    if (!isSeries(e.card) || s && s[0] > Date.now() - 10000) return; // finished() has just put it
    airNow(e.card.id, function (air) {
      if ((Lampa.Favorite.check(e.card) || {}).viewed) setStart(e.card, air, Date.now());
    });
  }

  // Lampa locks its marks («Смотрю», «Просмотрено», «Запланировано»…) without CUB Premium. Without CUB's sync they are this device's own
  // lists, and LampaX has them for everyone: there the lock goes from its card menu and «Избранное». Synced, CUB keeps them by its rules.
  function unlock() {
    if (!Lampa.Select.listener || !Lampa.Account.Permit) return; // an older Lampa
    var F = Lampa.Favorite, check = F.check, last = null;
    F.check = function (card) { last = card; return check.apply(this, arguments); };
    Lampa.Select.listener.follow('preshow', function (e) {
      var locked = (e.active.items || []).filter(function (a) { return a.collect && a.noenter && /^(look|viewed|scheduled|continued|thrown)$/.test(a.where || a.type); });
      if (!locked.length || Lampa.Account.Permit.sync || Lampa.Account.hasPremium()) return;
      var status = last ? check.call(F, last) : {}, draw = e.active.onDraw; // the menu was built for the card asked about last
      locked.forEach(function (a) {
        a.noenter = a.ghost = false;
        a.picked = !!status[a.where || a.type];
        delete a.onDraw; // the lock
      });
      if (draw) e.active.onDraw = function (item, a) { if (locked.indexOf(a) < 0) draw.apply(this, arguments); };
    });
  }

  // An episode watched through or taken back: many come at once when a season is marked, so a series is judged once after them
  var judged = {};
  function onEpisode(road) {
    var m = /^tv_(\d+)$/.exec(road && road.card || ''), s = m && +road.season, e = m && +road.episode;
    if (!m || !(s > 0)) return;
    var on = road.percent >= 90;
    // an old record come from CUB or Trakt is no watching: a mark taken off since would come back
    if (Date.now() - road.updated > 120000) return;
    // a player that has just started says 0 too: only a mark taken off by hand counts
    if (!on && (road.percent || road.time || Lampa.Player.opened())) return;
    var j = judged[m[1]] = judged[m[1]] || { eps: {} };
    j.eps[s + '_' + e] = on;
    clearTimeout(j.timer);
    j.timer = setTimeout(function () {
      delete judged[m[1]];
      finished(m[1], j.eps);
    }, 1000);
  }
  function finished(id, eps) {
    var card = null;
    ['viewed', 'history', 'look', 'book', 'like', 'wath'].forEach(function (type) {
      card = card || list(type).filter(function (c) { return c.id == id && isSeries(c); })[0];
    });
    var had = card && Lampa.Favorite.check(card).viewed && startOf(id), last = Object.keys(eps);
    // told already (a player goes on saying 91 %, 92 %…)
    if (had && last.every(function (k) { return eps[k] && !past(k.split('_').map(Number), [had[2], had[3]]); })) return;
    airNow(id, function (air, j) {
      var on = verdict(eps, air), c = card || j && Object.assign({}, j, { source: 'tmdb' });
      if (on === null || !c) return;
      var mark = Lampa.Favorite.check(c) || {};
      if (mark.thrown) return; // «Брошено» stays as it is
      if (on) setStart(c, air, Date.now());
      // Lampa keeps a mark by the id alone: a film's with the same id is not this series' to take off
      if (on ? !mark.viewed : list('viewed').some(function (x) { return x.id == id && isSeries(x); })) Lampa.Favorite.toggle('viewed', c);
    });
  }

  // The marked series with an episode out past what was watched, the last to come out first
  function back() {
    var air = state().air, viewed = Lampa.Storage.get(Lampa.Timeline.filename(), '{}') || {};
    return list('viewed').filter(function (c) {
      var a = isSeries(c) && air[c.id], s = a && startOf(c.id);
      return s && past([a[4], a[5]], [s[2], s[3]]) && past([a[4], a[5]], furthest(viewed, 'tv_' + c.id, a));
    }).sort(function (x, y) { return air[x.id][3] < air[y.id][3] ? 1 : -1; });
  }

  // Lampa builds «Продолжить просмотр» from the history without the marked titles: while it does, the ones that are back are
  // not marked and stand first in the history
  function withBack(run) {
    var cards = back();
    if (!cards.length) return run();
    var ids = cards.map(function (c) { return c.id; });
    var rest = function (id) { return ids.indexOf(id) < 0; };
    var account = Lampa.Account, box, keep;
    if (account && account.Permit && account.Permit.sync) { // CUB keeps the lists
      box = account.Bookmarks;
      keep = { get: box.get };
      box.get = function (p) {
        var got = keep.get.apply(this, arguments);
        if (!p || p.type !== 'viewed' && p.type !== 'history') return got;
        got = got.filter(function (c) { return rest(c.id); });
        return p.type === 'history' ? cards.concat(got) : got;
      };
    } else {
      box = Lampa.Favorite.full(); // Lampa's own lists, not a copy
      keep = { history: box.history, viewed: box.viewed };
      box.history = ids.concat(box.history.filter(rest));
      box.viewed = box.viewed.filter(rest);
    }
    try { return run(); } finally { for (var k in keep) box[k] = keep[k]; }
  }

  // The history's series something was played of, not marked Not interested or Scheduled; then the ones marked Watched
  function series(max) {
    var viewed = Lampa.Storage.get(Lampa.Timeline.filename(), '{}') || {};
    var cards = [], seen = {};
    ['history', 'look', 'wath', 'book'].forEach(function (type) { cards = cards.concat(list(type)); }); // what Lampa's own schedule covered too: the bookmarks and «Смотрю»
    var all = {};
    list('viewed').forEach(function (c) { if (isSeries(c)) all[c.id] = c; });
    var ids = list('viewed').map(function (c) { return c && c.id; }).filter(function (id) { return all[id]; });
    return cards.filter(function (c) {
      if (!isSeries(c) || seen[c.id]) return false;
      var mark = Lampa.Favorite.check(c) || {};
      if (mark.viewed || mark.thrown || mark.scheduled) return false;
      seen[c.id] = 1;
      return true;
    }).map(function (c, i) { return { card: c, viewed: viewed, played: played(viewed, 'tv_' + c.id), i: i }; })
      .sort(function (a, b) { return (!!b.played - !!a.played) || a.i - b.i; }) // what was played first: opened-only cards don't push it past the cap
      .slice(0, max)
      .concat(inTurn(ids, state().air, max, epochDay(todayStr())).map(function (id) { return { card: all[id], viewed: viewed, played: true, all: true }; }));
  }

  function tmdb(path, ok, fail) {
    var lang = Lampa.Storage.get('tmdb_lang', Lampa.Storage.get('language', 'ru'));
    new Lampa.Reguest().silent(Lampa.TMDB.api(path + '?api_key=' + Lampa.TMDB.key() + '&language=' + lang), ok, fail);
  }
  // Lampa cuts a long single season of TMDB's into its own by the air dates, and what was watched is kept by those: the last
  // episode's number there (LampaX's Workerless.split; the last part keeps the overflow)
  function airFor(j, done) { // null: not known now
    var air = airOf(j), U = Lampa.Utils;
    if (air[4] !== 1 || !U.countSeasons || !U.splitEpisodesIntoSeasons || U.countSeasons(j) !== 1) return done(air);
    Lampa.Api.seasons({ id: j.id, source: 'tmdb' }, [1], function (v) {
      var s = v && v[1], parts;
      if (!s) return done(null); // no answer: uncut numbers would pass for the last ones out
      parts = U.splitEpisodesIntoSeasons(s.episodes_original || s.episodes || []);
      while (parts[air[4] + 1] && air[5] > parts[air[4]].length) air[5] -= parts[air[4]++].length;
      done(air);
    });
  }
  function airOf(j) {
    var n = j.next_episode_to_air, l = j.last_episode_to_air;
    return [n ? n.air_date || '' : '', n ? n.season_number || 0 : 0, n ? n.episode_number || 0 : 0,
      l ? l.air_date || '' : '', l ? l.season_number || 0 : 0, l ? l.episode_number || 0 : 0, numberedOn(j)];
  }

  function notify(card, s, e, kind, voice, time) {
    if (!Lampa.Notice || !Lampa.Notice.pushNotice) return;
    Lampa.Notice.pushNotice('lampa', {
      id: 'lx_' + kind + '_' + card.id + '_' + s + '_' + e,
      from: 'lampax',
      time: time,
      title: (card.name || card.original_name) + ' · S' + s + ' E' + e,
      text: kind === 'voice' ? T('Вышла в вашей озвучке') + (voice ? ' · ' + voice : '') : T('Новая серия'),
      // a series always: Lampa opens a notice's card as a film unless the card carries its seasons, and a bookmarked or
      // history card doesn't (a series' id then opened an unrelated film)
      method: 'tv',
      card: card
    });
  }

  // The device's own check of the source last played (online_mod_resume: {b: source, v: voice}): a source with a
  // probe tells the voices of the episode. No probe registered for a source: nothing to ask.
  function inYourVoice(card, ep, done) {
    var all = Lampa.Storage.get('online_mod_resume', '{}') || {};
    var rec = all[card.id] || all[card.id + ''];
    var probe = rec && PROBES[rec.b];
    if (!probe) return done(null);
    try {
      probe(card, ep[0], ep[1], function (voices) { done(voices ? { voice: rec.v || '', ok: inVoice(voices, rec.v || '') } : null); });
    } catch (e) { done(null); }
  }

  var running = false;
  function run(force, finished) {
    var st = state(), today = todayStr();
    if (running || !force && st.day === today) return finished && finished();
    running = true;
    var asked = series(30), now = epochDay(today);
    (function next(i) {
      if (i >= asked.length) {
        for (var k in st.eps) if (!asked.some(function (x) { return x.card.id == k; })) delete st.eps[k];
        st.day = today;
        save(st);
        running = false;
        return finished && finished();
      }
      var card = asked[i].card, id = card.id;
      tmdb('tv/' + id, function (j) { airFor(j || {}, function (air) {
        if (!air) return next(i + 1);
        st.air[id] = air;
        if (asked[i].all && !startOf(id)) setStart(card, air, 0); // an older mark, or CUB's: it starts here (LocalMine.caughtUp)
        var season = air[0] ? air[1] : (j && j.last_episode_to_air || {}).season_number; // TMDB's own
        var step = function () {
          var w = reach(furthest(asked[i].viewed, 'tv_' + id, air), startOf(id));
          var ep = asked[i].played ? fresh(air, st.voiced[id], w, now) : null; // a bookmark nothing of was played: no news
          var raised = function () {
            if (asked[i].played && isNews(air, w, now) && !(st.voiced[id] && st.voiced[id][0] === air[4] && st.voiced[id][1] === air[5])) notify(card, air[4], air[5], 'new', '', Date.now());
            save(st);
            next(i + 1);
          };
          if (!ep) return raised();
          inYourVoice(card, ep, function (r) {
            if (r && r.ok) {
              st.voiced[id] = [ep[0], ep[1], Date.now(), r.voice];
              notify(card, ep[0], ep[1], 'voice', r.voice, Date.now());
            }
            raised();
          });
        };
        if (!season) return step();
        tmdb('tv/' + id + '/season/' + season, function (sj) {
          st.eps[id] = ((sj && sj.episodes) || []).map(function (e) { return [e.air_date || '', season, e.episode_number]; });
          step();
        }, step);
      }); }, function () { next(i + 1); }); // the dates it had stay
    })(0);
  }

  // ---- «Расписание»: the month's calendar ----

  function Calendar() {
    var scroll = new Lampa.Scroll({ mask: false, over: true, step: 250 });
    var box = $('<div class="lxs"></div>');
    var last = null, self = this;

    function render() {
      box.empty();
      var today = epochDay(todayStr()), st = state();
      var cards = {};
      series(30).forEach(function (x) { cards[x.card.id] = x.card; });
      var items = Object.keys(cards).map(function (id) { return { id: id, air: st.air[id], eps: st.eps[id], voiced: st.voiced[id] }; });
      var entries = coming(items, today), byDay = {};
      entries.forEach(function (x) { (byDay[x.day] = byDay[x.day] || []).push(x); });
      if (!entries.length) {
        box.append('<div class="lxs__empty">' + T('Ничего нового по сериалам, которые вы смотрите, в ближайшие четыре недели.') + '</div>');
        return;
      }
      var locale = Lampa.Storage.get('language', 'ru');
      var names = $('<div class="lxs__names"></div>');
      for (var w = 0; w < 7; w++) names.append($('<div></div>').text(new Date(Date.UTC(2024, 0, 1 + w)).toLocaleDateString(locale, { weekday: 'short', timeZone: 'UTC' })));
      box.append(names);
      var grid = $('<div class="lxs__grid"></div>');
      gridDays(today).forEach(function (d, i) {
        var here = byDay[d] || [], cell = $('<div class="lxs__cell"></div>');
        var first = i === 0 || isoOf(d).slice(8) === '01';
        cell.append($('<div class="lxs__day"></div>').text(first ? new Date(d * DAY).toLocaleDateString(locale, { day: 'numeric', month: 'short', timeZone: 'UTC' }) : +isoOf(d).slice(8)));
        if (d < today) cell.addClass('lxs__cell--past');
        if (d === today) cell.addClass('lxs__cell--today');
        if (here.length) {
          var posters = $('<div class="lxs__posters"></div>');
          here.slice(0, 3).forEach(function (x, j) {
            if (j === 2 && here.length > 3) return posters.append($('<div class="lxs__more"></div>').text('+' + (here.length - j)));
            var c = cards[x.id], p = $('<div class="lxs__poster"></div>');
            if (c && c.poster_path) p.css('background-image', 'url("' + Lampa.TMDB.image('t/p/w154' + c.poster_path) + '")');
            if (x.state === 'aired') p.addClass('lxs__poster--aired');
            posters.append(p);
          });
          cell.append(posters);
          if (here.length === 1) cell.append($('<div class="lxs__ep' + (here[0].state === 'out' ? ' lxs__ep--out' : '') + '"></div>').text('S' + here[0].season + ' E' + here[0].episode));
          cell.addClass('selector');
          cell.on('hover:focus', function () { last = cell[0]; scroll.update(cell, true); })
            .on('hover:enter', function () { open(here, cards, d, self); });
        }
        grid.append(cell);
      });
      box.append(grid);
    }
    function openCard(c) {
      Lampa.Activity.push({ url: '', component: 'full', id: c.id, method: 'tv', card: c, source: c.source || 'tmdb' });
    }
    function open(here, cards, d, comp) {
      // Schedule.java:119-129: OK on a day always opens the day sheet, even with one episode
      Lampa.Select.show({
        title: new Date(d * DAY).toLocaleDateString(Lampa.Storage.get('language', 'ru'), { day: 'numeric', month: 'long', timeZone: 'UTC' }),
        items: here.filter(function (x) { return cards[x.id]; }).map(function (x) {
          return { title: cards[x.id].name || cards[x.id].original_name, subtitle: 'S' + x.season + ' E' + x.episode, card: cards[x.id] };
        }),
        onSelect: function (it) { openCard(it.card); },
        onBack: function () { comp.start(); }
      });
    }

    this.create = function () {
      this.activity.loader(true);
      scroll.minus();
      scroll.append(box);
      render();
      this.activity.loader(false);
      run(false, function () { // a first start, or a day on: the dates come, the grid is drawn again
        if (self.activity && box.closest('body').length) { render(); }
      });
      return this.render();
    };
    this.start = function () {
      Lampa.Controller.add('content', {
        toggle: function () {
          Lampa.Controller.collectionSet(scroll.render());
          Lampa.Controller.collectionFocus(last || box.find('.lxs__cell--today.selector')[0] || box.find('.selector').filter(function () { return !$(this).hasClass('lxs__cell--past'); })[0] || box.find('.lxs__cell--past.selector').last()[0] || false, // Schedule.java:110-116: today or the next day with episodes, else the last one past
           scroll.render());
        },
        left: function () { if (Navigator.canmove('left')) Navigator.move('left'); else Lampa.Controller.toggle('menu'); },
        right: function () { Navigator.move('right'); },
        up: function () { if (Navigator.canmove('up')) Navigator.move('up'); else Lampa.Controller.toggle('head'); },
        down: function () { if (Navigator.canmove('down')) Navigator.move('down'); },
        back: function () { Lampa.Activity.backward(); }
      });
      Lampa.Controller.toggle('content');
    };
    this.pause = function () {};
    this.stop = function () {};
    this.render = function () { return scroll.render(); };
    this.destroy = function () { scroll.destroy(); box.remove(); };
  }

  var CSS = [
    '.lxs{padding:2.5em 1.5em 3em}',
    '.lxs__names,.lxs__grid{display:grid;grid-template-columns:repeat(7,1fr);gap:.4em}',
    '.lxs__names div{padding:.4em .6em;opacity:.6;text-transform:capitalize}',
    '.lxs__cell{min-height:9em;padding:.4em .5em;border-radius:.6em;background:rgba(255,255,255,.05);box-sizing:border-box}',
    '.lxs__cell--past .lxs__day{opacity:.5}',
    '.lxs__cell--today{background:rgba(255,255,255,.16)}',
    '.lxs__cell.focus{box-shadow:0 0 0 .2em #fff}',
    '.lxs__posters{display:flex;gap:.25em;margin-top:.3em}',
    '.lxs__poster,.lxs__more{width:2.6em;height:3.9em;border-radius:.3em;background:rgba(255,255,255,.1) center/cover no-repeat;flex:none}',
    '.lxs__more{display:flex;align-items:center;justify-content:center;font-size:.9em}',
    '.lxs__poster--aired{opacity:.45}',
    '.lxs__ep{margin-top:.3em;font-size:.85em;opacity:.8}',
    '.lxs__ep--out{color:#4cd98f;opacity:1}',
    '.lxs__empty{padding:2em 0;opacity:.7;font-size:1.2em}',
    'body.true--mobile .lxs{padding:.5em .3em 8em}',
    'body.true--mobile .lxs__cell{min-height:6em;padding:.25em}',
    'body.true--mobile .lxs__poster,body.true--mobile .lxs__more{width:1.6em;height:2.4em}'
  ].join('');

  function start() {
    // A series' card opened as a film (method movie with a card that is a series: no title, a name or first air date) —
    // notices already in the bell were kept without method 'tv' and opened an unrelated film of the same id
    if (Lampa.Activity && Lampa.Activity.push && !Lampa.Activity.lx_tv_fix) {
      Lampa.Activity.lx_tv_fix = true;
      var push = Lampa.Activity.push;
      Lampa.Activity.push = function (o) {
        try {
          var c = o && o.card;
          if (o && o.component === 'full' && o.method === 'movie' && c && !c.title && !c.original_title && (c.name || c.original_name || c.first_air_date)) o.method = 'tv';
        } catch (e) {}
        return push.apply(this, arguments);
      };
    }
    $('head').append('<style>' + CSS + '</style>');
    unlock();
    Lampa.Listener.follow('state:changed', function (e) {
      if (e.reason !== 'update') return;
      if (e.target === 'favorite') onMark(e);
      if (e.target === 'timeline') onEpisode(e.data && e.data.road);
    });
    if (Lampa.ContentRows && Lampa.ContentRows.call) [[Lampa.ContentRows, 'call'], [Lampa.Favorite, 'continues']].forEach(function (x) {
      var own = x[0][x[1]];
      x[0][x[1]] = function () {
        var self = this, args = arguments;
        return withBack(function () { return own.apply(self, args); });
      };
    });
    Lampa.Component.add('timetable', Calendar); // the menu's «Расписание» opens it
    setTimeout(function () { run(false); }, 5000); // once a day, at a start
    document.addEventListener('visibilitychange', function () { if (!document.hidden) run(false); });
  }
  window.lx_news = { run: run, back: back };

  if (window.appready) start();
  else {
    Lampa.Listener.follow('app', function (e) {
      if (e.type === 'ready') start();
    });
  }
})();

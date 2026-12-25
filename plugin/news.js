// «Новая серия» and «Вышла в вашей озвучке» in Lampa's own bell, and «Расписание» as a month's calendar, as LampaX
// (ebcb3bd: LocalMine.airing, Schedule, ScheduleRows): the air dates of the series you watch come from TMDB once a
// day when Lampa is open (the browser has no background service), kept in Lampa.Storage; the bell takes a notice per
// episode (Lampa.Notice, once: its id says which); the calendar replaces Lampa's bookmark-based timetable screen.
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

  // The last aired episode is news: aired in the past two weeks and past the furthest one watched.
  // a = [nextDate, nextS, nextE, lastDate, lastS, lastE], w = [season, episode]
  function isNews(a, w, today) {
    var d = a && epochDay(a[3]);
    if (d === null || d === undefined) return false;
    if (!(a[4] > w[0] || a[4] === w[0] && a[5] > w[1])) return false;
    return d <= today && d >= today - 14;
  }

  // The furthest episode watched through (90 %) of a card key ("tv_1399") in Lampa's file_view
  function furthest(viewed, key) {
    var s = 0, e = 0, h;
    for (h in viewed) {
      var v = viewed[h];
      if (v && v.card === key && v.season > 0 && v.percent >= 90 && (v.season > s || v.season === s && v.episode > e)) {
        s = +v.season;
        e = +v.episode;
      }
    }
    return [s, e];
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
        var mine = it.voiced && it.voiced[0] === p[1] && it.voiced[1] === p[2];
        out.push({ date: p[0], day: d, id: it.id, season: p[1], episode: p[2], state: mine ? 'out' : d < today ? 'aired' : 'airs' });
      });
    });
    out.sort(function (x, y) { return x.day - y.day; });
    return out;
  }

  // Keep the newest SHOWS_MAX keys of a map (insertion order: oldest first)
  function trim(map) {
    var keys = Object.keys(map);
    while (keys.length > SHOWS_MAX) delete map[keys.shift()];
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
    trim(s.air); trim(s.eps); trim(s.voiced);
    Lampa.Storage.set(STORE, s);
  }
  function todayStr() {
    var d = new Date();
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }

  // The history's series something was played of, not marked Watched, Not interested or Scheduled
  function series(max) {
    var viewed = Lampa.Storage.get(Lampa.Timeline.filename(), '{}') || {};
    var cards = [], seen = {};
    ['history', 'look', 'wath', 'book'].forEach(function (type) { // what Lampa's own schedule covered too: the bookmarks and «Смотрю»
      try { cards = cards.concat(Lampa.Favorite.get({ type: type }) || []); } catch (e) {}
    });
    return cards.filter(function (c) {
      if (!c || !c.id || seen[c.id]) return false;
      var tv = c.name || c.original_name || c.number_of_seasons || c.first_air_date;
      if (!tv || c.title || c.original_title) return false;
      if (c.source && c.source !== 'tmdb' && c.source !== 'cub') return false;
      var mark = Lampa.Favorite.check(c) || {};
      if (mark.viewed || mark.thrown || mark.scheduled) return false;
      seen[c.id] = 1;
      return true;
    }).map(function (c, i) { return { card: c, viewed: viewed, played: played(viewed, 'tv_' + c.id), i: i }; })
      .sort(function (a, b) { return (!!b.played - !!a.played) || a.i - b.i; }) // what was played first: opened-only cards don't push it past the cap
      .slice(0, max);
  }

  function tmdb(path, ok, fail) {
    var lang = Lampa.Storage.get('tmdb_lang', Lampa.Storage.get('language', 'ru'));
    new Lampa.Reguest().silent(Lampa.TMDB.api(path + '?api_key=' + Lampa.TMDB.key() + '&language=' + lang), ok, fail);
  }
  function airOf(j) {
    var n = j.next_episode_to_air, l = j.last_episode_to_air;
    return [n ? n.air_date || '' : '', n ? n.season_number || 0 : 0, n ? n.episode_number || 0 : 0,
      l ? l.air_date || '' : '', l ? l.season_number || 0 : 0, l ? l.episode_number || 0 : 0];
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
    var list = series(30), now = epochDay(today);
    (function next(i) {
      if (i >= list.length) {
        st.day = today;
        save(st);
        running = false;
        return finished && finished();
      }
      var card = list[i].card, id = card.id;
      tmdb('tv/' + id, function (j) {
        var air = airOf(j || {});
        st.air[id] = air;
        var season = air[0] ? air[1] : air[4];
        var step = function () {
          var w = furthest(list[i].viewed, 'tv_' + id);
          var ep = list[i].played ? fresh(air, st.voiced[id], w, now) : null; // a bookmark nothing of was played: no news
          var raised = function () {
            if (list[i].played && isNews(air, w, now) && !(st.voiced[id] && st.voiced[id][0] === air[4] && st.voiced[id][1] === air[5])) notify(card, air[4], air[5], 'new', '', Date.now());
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
      }, function () { next(i + 1); }); // the dates it had stay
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
    Lampa.Component.add('timetable', Calendar); // the menu's «Расписание» opens it
    setTimeout(function () { run(false); }, 5000); // once a day, at a start
    document.addEventListener('visibilitychange', function () { if (!document.hidden) run(false); });
  }
  window.lx_news = { run: run };

  if (window.appready) start();
  else {
    Lampa.Listener.follow('app', function (e) {
      if (e.type === 'ready') start();
    });
  }
})();

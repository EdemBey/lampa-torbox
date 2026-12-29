// A long press on an episode (the film page's row and «Сезоны»): watched or not, by hand, this one or all the ones before it,
// the earlier seasons' too, no specials (LampaX's Episodes and Timeline.before, 2026-12-29). Lampa's own menu (OK) stays; it
// takes a begun episode for a watched one and marks one at a time.
(function () {
  'use strict';

  // The Russian text -> [English, Ukrainian, Belarusian]; any other interface language reads English
  var SAY = {
    'Отметить прошлые как просмотренные': ['Mark previous as watched', 'Позначити попередні як переглянуті', 'Пазначыць папярэднія як прагледжаныя'],
    'Отметить прошлые как непросмотренные': ['Mark previous as unwatched', 'Позначити попередні як непереглянуті', 'Пазначыць папярэднія як непрагледжаныя']
  };
  function T(ru) {
    var lang = Lampa.Storage.get('language', 'ru'), said = SAY[ru];
    return lang === 'ru' || !said ? ru : said[lang === 'uk' ? 1 : lang === 'be' ? 2 : 0];
  }

  if (window.lx_episodes_plugin) return;
  window.lx_episodes_plugin = true;

  // @module episodes-core
  // The episodes before this one, [season, episode], by the numbers Lampa's timeline has. counts: {season: how many};
  // first: the number the season starts with. TMDB numbers some shows on through the seasons (One Piece S23 = 1156..1180)
  function before(counts, season, episode, first) {
    var out = [], sum = 0, s, e;
    for (s = 1; s < season; s++) sum += counts[s] || 0;
    var on = first > 1 && (first > (counts[season] || Infinity) || first === sum + 1), start = on ? first - sum : 1;
    for (s = 1; s < season; s++) {
      for (e = 0; e < (counts[s] || 0); e++) if (start + e > 0) out.push([s, start + e]);
      if (on) start += counts[s] || 0;
    }
    for (e = on ? first : 1; e < episode; e++) out.push([season, e]);
    return out;
  }
  // @end episodes-core

  function mark(views, on) {
    // a few at a time: each one is written and drawn by Lampa, a long show has a thousand
    (function next(i) {
      views.slice(i, i + 5).forEach(function (v) {
        v.percent = on ? 100 : 0;
        v.time = 0;
        if (on) v.duration = 0; // as LampaX marks by hand: nothing was played
        Lampa.Timeline.update(v);
      });
      if (i + 5 < views.length) setTimeout(function () { next(i + 5); }, 0);
    })(0);
  }

  // Lampa cuts a long single season of TMDB's into its own by the air dates: online_mod knows the cut
  function countsOf(card) {
    var watch = window.online_mod_watch, out = {};
    if (watch && watch.counts) return watch.counts(card);
    (card.seasons || []).forEach(function (s) { if (s.season_number > 0) out[s.season_number] = s.episode_count; });
    return out;
  }

  function hold(data) {
    var card = data.card, season = data.season_number, where = Lampa.Controller.enabled().name;
    if (!card || !card.original_name || !(season > 0) || !data.episode_number) return;
    Lampa.Api.seasons(card, [season], function (v) {
      if (Lampa.Controller.enabled().name !== where) return; // gone meanwhile
      var numbers = (v && v[season] && v[season].episodes || []).map(function (e) { return e.episode_number; });
      menu(card, data, before(countsOf(card), season, data.episode_number, numbers.length ? Math.min.apply(null, numbers) : 1));
    });
  }

  function menu(card, data, earlier) {
    var view = function (ep) { return Lampa.Timeline.watchedEpisode(card, ep[0], ep[1], true); };
    var one = [view([data.season_number, data.episode_number])], past = earlier.map(view);
    var unseen = function (v) { return !(v.percent >= 90); };
    var begun = function (v) { return v.percent > 0; };
    var enabled = Lampa.Controller.enabled().name;
    var items = [];
    var add = function (title, views, on) { if (views.length) items.push({ title: title, views: views, on: on }); };
    add(Lampa.Lang.translate('episode_mark_watched'), one.filter(unseen), true);
    add(Lampa.Lang.translate('episode_mark_unwatched'), one.filter(begun), false);
    add(T('Отметить прошлые как просмотренные'), past.filter(unseen), true);
    add(T('Отметить прошлые как непросмотренные'), past.filter(begun), false);
    Lampa.Select.show({
      title: Lampa.Lang.translate('torrent_serial_season') + ' ' + data.season_number + ' · ' + Lampa.Lang.translate('torrent_serial_episode') + ' ' + data.episode_number,
      items: items,
      onSelect: function (a) {
        Lampa.Controller.toggle(enabled);
        // what these episodes' keys are made of: gdrive.js keeps them as runs by it
        if (!card.source || card.source === 'tmdb' || card.source === 'cub') Lampa.Storage.set('lx_titles', Object.assign({}, Lampa.Storage.get('lx_titles', '{}'), title(card)));
        mark(a.views, a.on);
        if (a.on) Lampa.Favorite.add('history', card, 100); // as when played: «Продолжить просмотр» is made of the history (LampaX's FilmPage.markWatched)
      },
      onBack: function () { Lampa.Controller.toggle(enabled); }
    });
  }

  function title(card) {
    var out = {};
    out['tv_' + card.id] = card.original_name;
    return out;
  }

  function start() {
    var part = Lampa.Maker && Lampa.Maker.map && Lampa.Maker.map('Episode').Mark; // an episode that can be marked
    if (!part) return;
    var create = part.onCreate;
    part.onCreate = function () {
      var self = this;
      create.apply(this, arguments);
      this.html.on('hover:long', function () { hold(self.data); });
    };
  }

  if (window.appready) start();
  else {
    Lampa.Listener.follow('app', function (e) {
      if (e.type === 'ready') start();
    });
  }
})();

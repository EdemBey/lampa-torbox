// TV shows apart from series, as LampaX does (43fa16d, the owner's call 2026-12-14): talk shows, reality and news (TMDB's
// TV genres 10767, 10764, 10763) get their own menu item «Шоу» and leave «Сериалы»; and Settings → Interface → «Не
// показывать аниме и мультфильмы в Фильмах и Сериалах» drops TMDB's Animation (16) there. Lampa builds those rows itself
// (sources.tmdb.category): every TMDB request goes through Lampa.TMDB.api, so the request is changed there, only for
// the Movies, Series or Shows category.
// shortcut: a Movies/Series row's «Ещё» (category_full) lists it unchanged, as LampaX's More does; a CUB source is not changed.
(function () {
  'use strict';

  if (window.lx_shows_plugin) return;
  window.lx_shows_plugin = true;

  // @module shows-core
  var SHOWS = '10763%7C10764%7C10767'; // News | Reality | Talk ("|" is "any of" to discover)
  var PLAIN = 'lx_no_animation';

  // The request for a category screen: what LampaX's Categories.rows asks. kind: 'shows', 'tv', 'movie' (anything else: no
  // change); plain: Settings' «Не показывать аниме и мультфильмы…». u: Lampa's path and query before TMDB.api.
  function rewrite(u, kind, plain) {
    var q = u.indexOf('?'), path = q < 0 ? u : u.slice(0, q), query = q < 0 ? '' : u.slice(q + 1);
    // Lampa prefixes a genre category's trending row with discover/ (url$4): discover's spelling of it
    var m = path.match(/^(?:discover\/)?trending\/(movie|tv)\/(?:day|week)$/);
    if (m && (kind === 'shows' || kind === 'tv' || kind === 'movie')) {
      path = 'discover/' + m[1];
      query = 'sort_by=popularity.desc' + (query ? '&' + query : '');
    }
    var tv = path === 'discover/tv', movie = path === 'discover/movie';
    if (!tv && !movie) return u;
    var params = query ? query.split('&') : [];
    var withG = '';
    params.forEach(function (p) {
      if (p.indexOf('with_genres=') === 0) withG = p.slice(12);
    });
    var without = [];
    if (kind === 'tv' && tv) without.push(SHOWS);
    if (plain && (kind === 'tv' && tv || kind === 'movie' && movie)) without.push('16');
    if (kind === 'shows' && tv && !withG) params.push('with_genres=' + SHOWS);
    if (without.length) {
      params = params.filter(function (p) { return p.indexOf('without_genres=') !== 0; });
      params.push('without_genres=' + without.join('%7C'));
    }
    return path + (params.length ? '?' + params.join('&') : '');
  }

  // The screen shown: Lampa's Movies / Series category (no genre), or ours
  function kindOf(act) {
    if (!act || act.source && act.source !== 'tmdb') return '';
    // a Shows row's «Ещё»: Lampa asks discover/trending/tv/week there, which TMDB answers with nothing
    if (act.component === 'category_full' && act.genres === SHOWS) return 'shows';
    if (act.component !== 'category') return '';
    if (act.lx_shows) return 'shows';
    if (act.genres || act.keywords) return '';
    return act.url === 'tv' ? 'tv' : act.url === 'movie' ? 'movie' : '';
  }
  // @end shows-core

  // on by default on a phone (the owner's call, 2026-12-15), off elsewhere as in LampaX
  function phone() {
    return document.body.classList.contains('true--mobile');
  }

  function start() {
    // The screen asking: 'init' comes before a category asks its first rows (Activity.active() is still the last screen
    // then), 'start' when Back shows one again
    var screen = null;
    Lampa.Listener.follow('activity', function (e) {
      if (e.type === 'init' || e.type === 'start') screen = e.object;
    });
    var api = Lampa.TMDB.api;
    Lampa.TMDB.api = function (u) {
      try {
        var kind = kindOf(screen || Lampa.Activity.active());
        if (kind && typeof u === 'string') u = rewrite(u, kind, Lampa.Storage.get(PLAIN, phone()) === true || Lampa.Storage.get(PLAIN, phone()) === 'true');
      } catch (e) {}
      return api.apply(this, [u].concat([].slice.call(arguments, 1)));
    };

    var ru = Lampa.Storage.get('language', 'ru') === 'ru';
    var title = ru ? 'Шоу' : 'TV shows';
    var button = Lampa.Menu.addButton(
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 3l4 4 4-4"/><circle cx="12" cy="13.5" r="2.5"/></svg>',
      title,
      function () {
        // genres: Lampa adds them to every row and builds no genre rows of its own (Animation, Comedy… are not shows)
        Lampa.Router.call('category', { url: 'tv', title: title + ' - TMDB', source: 'tmdb', genres: SHOWS, lx_shows: true });
      }
    ).attr('data-action', 'lx_shows');
    // Lampa keeps the menu's order (menu_sort, saved with every item it finds): once, «Шоу» goes after «Сериалы» there and
    // on screen; after that the order is the user's (Edit)
    var place = function () {
      if (Lampa.Storage.get('lx_shows_placed', false)) return;
      var series = $('.menu__item[data-action="tv"]');
      if (!series.length) return;
      button.insertAfter(series);
      var sorted = Lampa.Storage.get('menu_sort', '[]');
      if (Array.isArray(sorted) && sorted.length) {
        var name = series.find('.menu__text').text();
        sorted = sorted.filter(function (n) { return n !== title; });
        var at = sorted.indexOf(name);
        sorted.splice(at < 0 ? sorted.length : at + 1, 0, title);
        Lampa.Storage.set('menu_sort', sorted);
      }
      Lampa.Storage.set('lx_shows_placed', true);
    };
    place();
    setTimeout(place, 1500);

    Lampa.SettingsApi.addParam({
      component: 'interface',
      param: { name: PLAIN, type: 'trigger', default: phone() },
      field: {
        name: ru ? 'Не показывать аниме и мультфильмы в Фильмах и Сериалах' : 'Hide anime and cartoons in Movies and Series',
        description: ru ? 'Кнопка «Ещё» в рядах показывает всё' : 'A row\'s More still lists everything'
      }
    });
  }

  if (window.appready) start();
  else {
    Lampa.Listener.follow('app', function (e) {
      if (e.type === 'ready') start();
    });
  }
})();

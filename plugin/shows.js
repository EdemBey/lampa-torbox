// TV shows apart from series, as LampaX does (43fa16d, the owner's call 2026-12-14): talk shows, reality and news (TMDB's
// TV genres 10767, 10764, 10763) get their own menu item «Шоу» and leave «Сериалы»; and Settings → Interface → «Не
// показывать аниме и мультфильмы в Фильмах и Сериалах» drops TMDB's Animation (16) there. Lampa builds those rows itself
// (sources.tmdb.category): every TMDB request goes through Lampa.TMDB.api, so the request is changed there, only for
// the Movies, Series or Shows category. Home has two rows of them: «Популярные сериалы» (no shows, no animation) and
// «Популярные шоу» (the owner's ask, 2026-12-29).
// shortcut: a Movies/Series row's «Ещё» (category_full) lists it unchanged, as LampaX's More does; a CUB source's rows lose
// their drawn cards on the page (its requests don't go through TMDB.api), so a row may hold fewer cards.
(function () {
  'use strict';

  // The Russian text -> [English, Ukrainian, Belarusian]; any other interface language reads English
  var SAY = {
    'Мультсериалы: популярное': ['Animated series: popular', 'Мультсеріали: популярне', 'Мультсерыялы: папулярнае'],
    'Мультсериалы: новое': ['Animated series: new', 'Мультсеріали: нове', 'Мультсерыялы: новае'],
    'Мультсериалы: высокий рейтинг': ['Animated series: top rated', 'Мультсеріали: високий рейтинг', 'Мультсерыялы: высокі рэйтынг'],
    'Популярные шоу': ['Popular TV shows', 'Популярні шоу', 'Папулярныя шоу'],
    'Шоу': ['TV shows', 'Шоу', 'Шоу'],
    'Не показывать аниме и мультфильмы в Фильмах и Сериалах': ['Hide anime and cartoons in Movies and Series', 'Не показувати аніме та мультфільми у Фільмах і Серіалах', 'Не паказваць анімэ і мультфільмы ў Фільмах і Серыялах'],
    'Кнопка «Ещё» в рядах показывает всё': ['A row\'s More still lists everything', 'Кнопка «Ще» в рядах показує все', 'Кнопка «Яшчэ» ў радах паказвае ўсё']
  };
  function T(ru) {
    var lang = Lampa.Storage.get('language', 'ru'), said = SAY[ru];
    return lang === 'ru' || !said ? ru : said[lang === 'uk' ? 1 : lang === 'be' ? 2 : 0];
  }

  if (window.lx_shows_plugin) return;
  window.lx_shows_plugin = true;

  // @module shows-core
  var SHOWS = '10763%7C10764%7C10767'; // News | Reality | Talk ("|" is "any of" to discover)
  var PLAIN = 'lx_no_animation';
  var ANIME_KW = '210024'; // TMDB's keyword «anime»: Cartoons leave it out (the owner's call, 2026-12-18)
  var LISTS = ['category_full', 'recomend']; // screens a Movies/Series row opens («Ещё», «Рекомендуем посмотреть»)

  // The request for a category screen: what LampaX's Categories.rows asks. kind: 'shows', 'tv', 'movie' (anything else: no
  // change); plain: Settings' «Не показывать аниме и мультфильмы…». u: Lampa's path and query before TMDB.api.
  function rewrite(u, kind, plain) {
    var q = u.indexOf('?'), path = q < 0 ? u : u.slice(0, q), query = q < 0 ? '' : u.slice(q + 1);
    // Lampa prefixes a genre category's trending row with discover/ (url$4): discover's spelling of it
    var m = path.match(/^(?:discover\/)?trending\/(movie|tv)\/(?:day|week)$/);
    if (m && (kind === 'shows' || kind === 'tv' || kind === 'movie' || kind === 'cartoons')) {
      path = 'discover/' + m[1];
      query = 'sort_by=popularity.desc' + (query ? '&' + query : '');
    }
    if (kind === 'home' && path === 'trending/tv/week') { // «Популярные сериалы»: cartoons, anime and shows have places of their own
      path = 'discover/tv';
      query = 'sort_by=popularity.desc&without_genres=16%7C' + SHOWS + (query ? '&' + query : '');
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
    if (kind === 'cartoons') {
      if (!withG) params.push('with_genres=16');
      params = params.filter(function (p) { return p.indexOf('without_keywords=') !== 0; });
      params.push('without_keywords=' + ANIME_KW);
    }
    if (without.length) {
      params = params.filter(function (p) { return p.indexOf('without_genres=') !== 0; });
      params.push('without_genres=' + without.join('%7C'));
    }
    return path + (params.length ? '?' + params.join('&') : '');
  }

  // The screen shown: Lampa's Movies / Series category (no genre), or ours
  function kindOf(act) {
    // CUB's Movies/Series too (Lampa's default source): its rows aren't asked through TMDB.api, so only their drawn cards go
    if (!act || act.source && act.source !== 'tmdb' && act.source !== 'cub') return '';
    if (act.lx_kind) return act.lx_kind; // a list opened from Movies or Series («Ещё», recommendations)
    // a Shows row's «Ещё»: Lampa asks discover/trending/tv/week there, which TMDB answers with nothing
    if (act.component === 'category_full' && act.genres === SHOWS) return 'shows';
    if (act.component === 'main') return act.source === 'cub' ? '' : 'home'; // CUB's Home has other rows
    if (act.component !== 'category') return '';
    if (act.lx_shows) return 'shows';
    if (act.lx_cartoons) return 'cartoons';
    if (act.genres || act.keywords) return '';
    return act.url === 'tv' ? 'tv' : act.url === 'movie' ? 'movie' : '';
  }
  // A card drawn (TMDB's Animation, 16; anime is animation too), as LampaX's Categories.noAnimation: by the card's genres,
  // or its show's for an episode card (CUB's «Ближайшие выходы эпизодов»)
  function drawn(d) {
    if (!d) return false;
    var g = [].concat(d.genre_ids || [], (d.genres || []).map(function (x) { return x && x.id; }));
    if (g.some(function (id) { return +id === 16; })) return true;
    return d !== d.card && d !== d.show && (drawn(d.card) || drawn(d.show));
  }
  // @end shows-core

  // on by default everywhere, as in LampaX (the owner's call, 2026-12-16; a phone since 12-15)
  function plainOn() {
    var v = Lampa.Storage.get(PLAIN, true);
    return v === true || v === 'true';
  }

  function start() {
    // The screen asking: 'init' comes before a category asks its first rows (Activity.active() is still the last screen
    // then), 'start' when Back shows one again
    var screen = null;
    Lampa.Listener.follow('activity', function (e) {
      // a list opened from Movies or Series is filtered as they are
      if (e.type === 'init' && e.object && LISTS.indexOf(e.object.component) >= 0 && !e.object.lx_kind) {
        var from = kindOf(screen || Lampa.Activity.active());
        if (from === 'tv' || from === 'movie' || from === 'cartoons' || from === 'home') e.object.lx_kind = from;
      }
      if (e.type === 'init' || e.type === 'start') screen = e.object;
      try { if (e.type === 'start') watch(e.object); } catch (err) {}
    });
    // Rows TMDB.api does not ask (CUB's recommendations, episode releases, «Продолжить просмотр») lose their drawn cards on
    // a Movies or Series screen too, once Lampa has built them (the owner's call: continue too)
    // «Продолжить просмотр» keeps no genres on its cards: TMDB is asked once per title (kept in lx_genres)
    var known = Lampa.Storage.get('lx_genres', '{}') || {};
    var drop = function (items, item) {
      var at = items.indexOf(item);
      if (at < 0) return;
      var el = item.render && item.render(true);
      if (el) $(el).remove();
      items.splice(at, 1);
    };
    // anime: the Anime section keeps drawn cards only, Movies/Series drop them
    var ask = function (items, item, d, anime) {
      d = d || item.data;
      var type = d.name || d.original_name || d.first_air_date ? 'tv' : 'movie', key = type + d.id;
      // anime 'cartoon': drawn and not Japanese (the language kept as a string in the same list)
      var judge = function () {
        var drawnHere = known[key].indexOf(16) >= 0;
        if (anime === 'cartoon') { if (!drawnHere || known[key].indexOf('ja') >= 0) drop(items, item); }
        else if (drawnHere !== !!anime) drop(items, item);
      };
      if (known[key] && (anime !== 'cartoon' || known[key].indexOf('L') >= 0)) return judge();
      new Lampa.Reguest().silent(Lampa.TMDB.api(type + '/' + d.id + '?api_key=' + Lampa.TMDB.key()), function (j) {
        known[key] = ((j && j.genres) || []).map(function (g) { return g.id; });
        if (j && j.original_language) known[key].push(j.original_language);
        known[key].push('L'); // the language was asked (kept through Storage, unlike a property)
        Lampa.Storage.set('lx_genres', known);
        judge();
      }, function () {});
    };
    // Every card a filtered screen shows (rows, «Ещё» grids, recommendations…): Lampa keeps its data on the element
    // (card_data); drawn ones go, ones without genres are asked once
    var card = function (el) {
      var d = el.card_data;
      if (!d || el.lx_seen) return;
      el.lx_seen = true;
      var gone = function () { $(el).remove(); };
      if (drawn(d)) return gone();
      if (d.genre_ids || d.genres || !d.id || d.source && d.source !== 'tmdb' && d.source !== 'cub') return;
      var type = d.name || d.original_name ? 'tv' : 'movie', key = type + d.id;
      if (known[key]) return known[key].indexOf(16) >= 0 && gone();
      new Lampa.Reguest().silent(Lampa.TMDB.api(type + '/' + d.id + '?api_key=' + Lampa.TMDB.key()), function (j) {
        known[key] = ((j && j.genres) || []).map(function (g) { return g.id; });
        Lampa.Storage.set('lx_genres', known);
        if (known[key].indexOf(16) >= 0) gone();
      }, function () {});
    };
    var watch = function (act) {
      var kind = kindOf(act);
      if ((kind !== 'tv' && kind !== 'movie') || !plainOn() || !act.activity || !act.activity.render) return;
      var root = $(act.activity.render())[0];
      if (!root || root.lx_plain) return;
      root.lx_plain = true;
      var all = function () { try { Array.prototype.forEach.call(root.querySelectorAll('.card'), card); } catch (err) {} };
      all();
      // until the screen goes (the observer goes with its element)
      new MutationObserver(all).observe(root, { childList: true, subtree: true });
    };
    Lampa.Listener.follow('line', function (e) {
      if (e.type !== 'create' && e.type !== 'append' || !Array.isArray(e.items)) return;
      try {
        var act = screen || Lampa.Activity.active();
        // the Anime section: rows shared by every section (episode releases of the followed series, «Продолжить») keep
        // its drawn titles only
        var anime = !!act && act.component === 'category' && act.url === 'anime' && !act.genres;
        var kind = kindOf(act);
        if (kind === 'cartoons') {
          var shared = e.data && e.data.title === Lampa.Lang.translate('title_continue');
          e.items.slice().forEach(function (item) {
            var c = item && item.data, t = c && (c.card || c.show || c);
            if (!t) return;
            // anime the keyword filter missed: Japanese animation
            if (t.original_language === 'ja') return drop(e.items, item);
            // the rows every section shares (episode releases, «Продолжить»): cartoons only
            if (!(shared || c.card || c.show || c.episode_number)) return;
            if (t.genre_ids || t.genres) { if (!drawn(t)) drop(e.items, item); }
            else if (t.id && (!t.source || t.source === 'tmdb' || t.source === 'cub')) ask(e.items, item, t, 'cartoon');
          });
          return;
        }
        if (!anime && ((kind !== 'tv' && kind !== 'movie') || !plainOn())) return;
        if (!anime && e.data && Array.isArray(e.data.results)) e.data.results = e.data.results.filter(function (d) { return !drawn(d); });
        e.items.slice().forEach(function (item) {
          var d = item && item.data;
          if (!d) return;
          // an episode card (Недавние/Ближайшие выходы эпизодов) is asked by its show
          var t = d.card || d.show || d;
          var known16 = drawn(d), hasGenres = !!(t.genre_ids || t.genres);
          // CUB's own anime rows are anime already: only the shared rows (an episode card, «Продолжить») are judged
          if (anime && !(d.card || d.show || d.episode_number || e.data && e.data.title === Lampa.Lang.translate('title_continue'))) return;
          if (anime) {
            if (hasGenres && !known16) drop(e.items, item);
            else if (!hasGenres && !known16 && t.id && (!t.source || t.source === 'tmdb' || t.source === 'cub')) ask(e.items, item, t, true);
          } else if (known16) drop(e.items, item);
          else if (!hasGenres && t.id && (!t.source || t.source === 'tmdb' || t.source === 'cub')) ask(e.items, item, t);
        });
      } catch (err) {}
    });

    // «Ещё» of «Рекомендуем посмотреть» (component recomend) pages Lampa.Recomends' own list: the same list without drawn cards
    if (Lampa.Recomends && Lampa.Recomends.page && Lampa.Recomends.get) {
      var page = Lampa.Recomends.page;
      Lampa.Recomends.page = function (object, call, empty) {
        try {
          if (plainOn() && object && (object.media === 'tv' || object.media === 'movie')) {
            var all = (Lampa.Recomends.get(object.media) || []).filter(function (d) { return !drawn(d); });
            var n = object.page || 1, result = all.slice((n - 1) * 20, n * 20);
            if (!result.length) return empty({ status: 404 });
            return call({ results: result, title: Lampa.Lang.translate('title_recomend_watch'), total_pages: Math.ceil(all.length / 20), page: n });
          }
        } catch (e) {}
        return page.apply(this, arguments);
      };
    }

    // Section pages (Movies, Series, Cartoons, Anime): ordinary posters, not CUB's wide cards («В топе», «В высоком качестве»),
    // as LampaX's Categories; Lampa's extra rows («Недавние выходы эпизодов», «Продолжить») stay (the owner's call, 2026-12-18)
    if (Lampa.ContentRows && Lampa.ContentRows.call && !Lampa.ContentRows.lx_sections) {
      Lampa.ContentRows.lx_sections = true;
      var rowsCall = Lampa.ContentRows.call;
      Lampa.ContentRows.call = function (screen, params, calls) {
        // Lampa adds no extra rows to a page with genres (ContentRows.call stops on them): Cartoons asks them without
        var cartoonPage = screen === 'category' && params && params.lx_cartoons;
        var r;
        if (cartoonPage) {
          var plainParams = {};
          for (var pk in params) if (pk !== 'genres') plainParams[pk] = params[pk];
          r = rowsCall.call(this, screen, plainParams, calls);
        } else r = rowsCall.apply(this, arguments);
        if (screen !== 'category' || !params || ['movie', 'tv', 'anime', 'multmovie', 'multtv'].indexOf(params.url) < 0 || !Array.isArray(calls)) return r;
        // Cartoons: animated series too (the owner's call, 2026-12-18; LampaX's Cartoons are films only), anime left out
        if (params.lx_cartoons) {
          var lang = Lampa.Storage.get('tmdb_lang', Lampa.Storage.get('language', 'ru'));
          var year = new Date().getFullYear();
          [
            [T('Мультсериалы: популярное'), 'sort_by=popularity.desc'],
            [T('Мультсериалы: новое'), 'sort_by=popularity.desc&first_air_date.gte=' + (year - 1) + '-01-01'],
            [T('Мультсериалы: высокий рейтинг'), 'sort_by=vote_average.desc&vote_count.gte=300']
          ].forEach(function (row, i) {
            var line = function (call) {
              new Lampa.Reguest().silent(Lampa.TMDB.api('discover/tv?' + row[1] + '&with_genres=16&without_keywords=' + ANIME_KW +
                '&without_original_language=ja&api_key=' + Lampa.TMDB.key() + '&language=' + lang), function (json) {
                json = json || {};
                json.title = row[0];
                json.source = 'tmdb'; // as Lampa's own rows have it: «Ещё» asks by these
                json.url = 'discover/tv?' + row[1] + '&with_genres=16';
                json.results = (json.results || []).filter(function (d) { return d.original_language !== 'ja'; });
                call(json);
              }, function () { call(); });
            };
            line.row_name = 'lx_animated_' + i;
            line.row_title = row[0];
            calls.splice(Math.min(calls.length, 1 + i * 2), 0, line);
          });
        }
        calls.forEach(function (fn, i) {
          if (typeof fn !== 'function') return;
          calls[i] = function (call) {
            var rest = Array.prototype.slice.call(arguments, 1);
            return fn.apply(this, [function (json) {
              if (json && Array.isArray(json.results)) {
                json.results.forEach(function (c) { if (c && c.params && c.params.style && c.params.style.name === 'wide') delete c.params.style; });
                if (json.params && json.params.items && json.params.items.view === 3) delete json.params.items.view;
              }
              return call.apply(this, arguments);
            }].concat(rest));
          };
          calls[i].row_name = fn.row_name; // rows.js orders them by these
          calls[i].row_title = fn.row_title;
        });
        return r;
      };
    }

    Lampa.Lang.add({ title_popular_tv: { en: 'Popular series' } }); // Lampa's English says «Popular TV shows», as our row below
    // Home: «Популярные шоу» under «Популярные сериалы»; a row of Lampa's own list, so its settings hide and move it
    if (Lampa.ContentRows && Lampa.ContentRows.add && Lampa.Maker) {
      var main = [];
      var homeCall = Lampa.ContentRows.call;
      Lampa.ContentRows.call = function (screen, params, calls) {
        if (screen === 'main' && Array.isArray(calls)) main = calls;
        return homeCall.apply(this, arguments);
      };
      var popular = {
        name: 'lx_popular_shows',
        title: T('Популярные шоу'),
        screen: ['main'],
        call: function (params) {
          if (kindOf({ component: 'main', source: params.source }) !== 'home') return;
          return function (call) {
            Lampa.Api.sources.tmdb.get('discover/tv?sort_by=popularity.desc&with_genres=' + SHOWS, params, function (json) {
              json.title = T('Популярные шоу');
              json.icon_svg = Lampa.Template.string('icon_fire');
              json.icon_bgcolor = '#fff';
              json.icon_color = '#fd4518';
              json.params = { module: Lampa.Maker.module('Line').toggle(Lampa.Maker.module('Line').MASK.base, 'Icon') };
              call(json);
            }, call, { life: 60 * 24 * 3 });
          };
        }
      };
      // where it goes is asked while Lampa puts the rows in
      Object.defineProperty(popular, 'index', {
        get: function () {
          for (var i = 0; i < main.length; i++) if (main[i] && main[i].row_name === 'tmdb_popular_tv') return i + 1;
          return 7;
        }
      });
      Lampa.ContentRows.add(popular);
    }

    // the menu's «Мультфильмы» (category movie, genres 16): TMDB's section, as LampaX's Categories.cartoons, with series
    if (Lampa.Router && Lampa.Router.call && !Lampa.Router.lx_cartoons) {
      Lampa.Router.lx_cartoons = true;
      var route = Lampa.Router.call;
      Lampa.Router.call = function (name, params) {
        if (name === 'category' && params && params.url === 'movie' && +params.genres === 16 && !params.lx_cartoons) {
          var p = {};
          for (var k in params) p[k] = params[k];
          p.source = 'tmdb';
          p.lx_cartoons = true;
          p.title = Lampa.Lang.translate('menu_multmovie');
          return route.call(this, name, p);
        }
        return route.apply(this, arguments);
      };
    }

    var api = Lampa.TMDB.api;
    Lampa.TMDB.api = function (u) {
      try {
        var kind = kindOf(screen || Lampa.Activity.active());
        if (kind && typeof u === 'string') u = rewrite(u, kind, plainOn());
      } catch (e) {}
      return api.apply(this, [u].concat([].slice.call(arguments, 1)));
    };

    var title = T('Шоу');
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
      param: { name: PLAIN, type: 'trigger', default: true },
      field: {
        name: T('Не показывать аниме и мультфильмы в Фильмах и Сериалах'),
        description: T('Кнопка «Ещё» в рядах показывает всё')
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

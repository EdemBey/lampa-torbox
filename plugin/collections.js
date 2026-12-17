// «Подборки»: CUB's collections, as LampaX's MenuScreens.collections has them and Lampa's own CUB main page shows them
// (one row per collection, its «Ещё» the whole collection through Lampa's CUB source). Lampa's TMDB main page has none,
// and the web app's menu no longer has the item (only its menu_collections string is left).
(function () {
  'use strict';

  if (window.lx_collections_plugin) return;
  window.lx_collections_plugin = true;

  var SOURCE = 'lx_collections';

  function domain() {
    return (Lampa.Manifest && Lampa.Manifest.cub_domain) || 'cub.red';
  }
  // the list is CUB's API; a collection's films and series are on its TMDB mirror (Lampa's cub source asks the same)
  function api(path) {
    return Lampa.Utils.protocol() + domain() + '/api/' + path;
  }
  function items(id) {
    return Lampa.Utils.protocol() + 'tmdb.' + domain() + '/collections/' + id;
  }

  // Settings → Interface → «Подборки»: CUB's are Russian, Trakt's (the owner's EdemBey/lampax-collections, rebuilt daily
  // from Trakt's popular lists) English; Auto by the interface language, as LampaX's MenuLists.trakt
  var TRAKT = 'https://edembey.github.io/lampax-collections/';
  function useTrakt() {
    var chosen = Lampa.Storage.get('lx_collections_source', 'auto');
    return chosen === 'trakt' || chosen !== 'cub' && !Lampa.Lang.selected(['ru', 'uk', 'be']);
  }
  // a Trakt list page's films and series ("movie/278") as TMDB cards, each asked on its own (rows load side by side)
  function tmdbCards(paths, done) {
    var out = new Array(paths.length), left = paths.length;
    if (!left) return done([]);
    var lang = Lampa.Storage.get('tmdb_lang', Lampa.Storage.get('language', 'ru'));
    paths.forEach(function (path, i) {
      new Lampa.Reguest().silent(Lampa.TMDB.api(path + '?api_key=' + Lampa.TMDB.key() + '&language=' + lang), function (j) {
        if (j && j.id) {
          j.source = 'tmdb';
          out[i] = j;
        }
        if (--left === 0) done(out.filter(Boolean));
      }, function () {
        if (--left === 0) done(out.filter(Boolean));
      });
    });
  }
  function traktPage(id, page, done) {
    new Lampa.Reguest().silent(TRAKT + 'list/' + id + '/' + page + '.json', function (j) {
      tmdbCards(((j && j.items) || []).filter(function (p) { return /^(movie|tv)\/\d+$/.test(p); }), function (cards) {
        done({ results: cards, page: page, total_pages: (j && j.total_pages) || 1 });
      });
    }, function () {
      done({ results: [], page: page, total_pages: page });
    });
  }

  // a Trakt collection's «Ещё»: Lampa's category_full asks the source's list()
  function list(params, oncomplete, onerror) {
    var m = String(params.url || '').match(/^trakt\/(\d+)$/);
    if (!m) return onerror && onerror();
    traktPage(m[1], params.page || 1, function (json) {
      json.results.length || (params.page || 1) > 1 ? oncomplete(json) : onerror && onerror();
    });
  }

  // Lampa's main screen asks this (Api.main): rows loaded a few at a time (Api.partNext), as CUB's main does
  function main(params, oncomplete, onerror) {
    var net = new Lampa.Reguest();
    var parts = [];
    var ready = false, waiting = null;
    var load = function (ok, err) {
      if (!ready) return (waiting = [ok, err]);
      Lampa.Api.partNext(parts, 6, ok, err);
    };
    var trakt = useTrakt();
    net.silent(trakt ? TRAKT + 'collections/1.json' : api('collections/list?category=new&page=1'), function (data) {
      ((data && data.results) || []).forEach(function (c) {
        if (!c || !c.id || !c.title) return;
        if (trakt) return parts.push(function (call) {
          traktPage(c.id, 1, function (json) {
            json.title = String(c.title).trim();
            json.url = 'trakt/' + c.id; // «Ещё»: this source's list()
            json.source = SOURCE;
            call(json);
          });
        });
        parts.push(function (call) {
          // a request of its own: rows load side by side, and one Reguest runs one request at a time
          new Lampa.Reguest().silent(items(c.id), function (json) {
            json = json || {};
            json.title = Lampa.Utils.capitalizeFirstLetter(String(c.title).trim());
            json.url = 'collections/' + c.id; // the row's «Ещё»: the whole collection, by Lampa's CUB source
            json.source = 'cub';
            (json.results || []).forEach(function (r) {
              if (r && !r.source) r.source = 'tmdb'; // CUB's items are TMDB's: their pages open as any card's
            });
            call(json);
          }, function () {
            call({ results: [] });
          });
        });
      });
      ready = true;
      if (!parts.length) return onerror && onerror();
      load(oncomplete, onerror);
      if (waiting) load(waiting[0], waiting[1]);
    }, function () {
      if (onerror) onerror();
    });
    return load;
  }

  function ru0() {
    return Lampa.Lang.selected(['ru', 'uk', 'be']);
  }

  function start() {
    Lampa.Api.sources[SOURCE] = { main: main, list: list };
    Lampa.SettingsApi.addParam({
      component: 'interface',
      param: { name: 'lx_collections_source', type: 'select', values: { auto: ru0() ? 'Авто (по языку)' : 'Auto (by language)', cub: ru0() ? 'CUB (русские)' : 'CUB (Russian)', trakt: ru0() ? 'Trakt (английские)' : 'Trakt (English)' }, default: 'auto' },
      field: { name: ru0() ? 'Подборки' : 'Collections', description: ru0() ? 'Откуда брать подборки в меню «Подборки»' : 'Where the Collections menu takes its lists from' }
    });
    var ru = Lampa.Lang.selected(['ru', 'uk', 'be']);
    var title = ru ? 'Подборки' : 'Collections';
    var button = Lampa.Menu.addButton(
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M6 4h12"/><path d="M8 1.5h8"/></svg>',
      title,
      function () {
        Lampa.Activity.push({ url: '', title: title, component: 'main', source: SOURCE, page: 1 });
      }
    ).attr('data-action', 'lx_collections');
    // once: after «Релизы» (Lampa keeps the order by title in menu_sort; the user's Edit wins afterwards)
    var place = function () {
      if (Lampa.Storage.get('lx_collections_placed', false)) return;
      var after = $('.menu__item[data-action="relise"]');
      if (!after.length) return;
      button.insertAfter(after);
      var sorted = Lampa.Storage.get('menu_sort', '[]');
      if (Array.isArray(sorted) && sorted.length) {
        var name = after.find('.menu__text').text().trim();
        sorted = sorted.filter(function (n) { return n !== title; });
        var at = sorted.indexOf(name);
        sorted.splice(at < 0 ? sorted.length : at + 1, 0, title);
        Lampa.Storage.set('menu_sort', sorted);
      }
      Lampa.Storage.set('lx_collections_placed', true);
    };
    place();
    setTimeout(place, 4000);
  }

  if (window.appready) start();
  else {
    Lampa.Listener.follow('app', function (e) {
      if (e.type === 'ready') start();
    });
  }
})();

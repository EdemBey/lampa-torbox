// «Подборки»: CUB's collections (or Trakt's), as LampaX's MenuScreens.collections has them: a tile per collection, its
// films and series in Lampa's category_full (CUB's by Lampa's own CUB source, Trakt's by this one's list()). Lampa's TMDB main page has none,
// and the web app's menu no longer has the item (only its menu_collections string is left).
(function () {
  'use strict';

  // The Russian text -> [English, Ukrainian, Belarusian]; any other interface language reads English
  var SAY = {
    'Авто (по языку)': ['Auto (by language)', 'Авто (за мовою)', 'Аўта (па мове)'],
    'CUB (русские)': ['CUB (Russian)', 'CUB (російські)', 'CUB (рускія)'],
    'Trakt (английские)': ['Trakt (English)', 'Trakt (англійські)', 'Trakt (англійскія)'],
    'Подборки': ['Collections', 'Добірки', 'Падборкі'],
    'Откуда брать подборки в меню «Подборки»': ['Where the Collections menu takes its lists from', 'Звідки брати добірки в меню «Добірки»', 'Адкуль браць падборкі ў меню «Падборкі»']
  };
  function T(ru) {
    var lang = Lampa.Storage.get('language', 'ru'), said = SAY[ru];
    return lang === 'ru' || !said ? ru : said[lang === 'uk' ? 1 : lang === 'be' ? 2 : 0];
  }

  if (window.lx_collections_plugin) return;
  window.lx_collections_plugin = true;

  var SOURCE = 'lx_collections';

  function domain() {
    return (Lampa.Manifest && Lampa.Manifest.cub_domain) || 'cub.red';
  }
  // CUB's API (the collections' list; a collection's films and series come by Lampa's own CUB source)
  function api(path) {
    return Lampa.Utils.protocol() + domain() + '/api/' + path;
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

  // One page of the collections themselves: [{id, title, pic, url, source}] — a tile per collection, as LampaX's
  // MenuScreens.collections; CUB's list says no page count (its end is an empty page), Trakt's files end the same way
  function listPage(page, done) {
    var trakt = useTrakt();
    new Lampa.Reguest().silent(trakt ? TRAKT + 'collections/' + page + '.json' : api('collections/list?category=new&page=' + page), function (data) {
      done(((data && data.results) || []).filter(function (c) { return c && c.id && c.title; }).map(function (c) {
        var b = String(c.backdrop_path || '');
        return {
          id: c.id,
          title: Lampa.Utils.capitalizeFirstLetter(String(c.title).trim()),
          pic: !b ? '' : /^https?:/.test(b) ? b : Lampa.TMDB.image('t/p/w500' + b),
          url: trakt ? 'trakt/' + c.id : 'collections/' + c.id, // the whole collection: this source's list(), or Lampa's CUB source
          source: trakt ? SOURCE : 'cub'
        };
      }));
    }, function () {
      done(null);
    });
  }

  // The «Подборки» screen: the collections as tiles (picture and title), more as the list nears its end; a tile opens its
  // collection in Lampa's own category_full
  function Tiles(object) {
    var scroll = new Lampa.Scroll({ mask: false, over: true, step: 250 }) // no mask: it dimmed the first row;
    var grid = $('<div class="lxc-grid"></div>');
    var page = 0, busy = false, done = false, last = null;
    var self = this;
    var tile = function (c) {
      var el = $('<div class="lxc-tile selector"><div class="lxc-tile__pic"></div><div class="lxc-tile__title"></div></div>');
      el.find('.lxc-tile__title').text(c.title);
      if (c.pic) el.find('.lxc-tile__pic').css('background-image', 'url("' + c.pic.replace(/"/g, '%22') + '")');
      el.on('hover:focus', function () {
        last = el[0];
        scroll.update(el, true);
        if (grid.children().index(el) >= grid.children().length - 6) more();
      }).on('hover:enter', function () {
        Lampa.Activity.push({ url: c.url, title: c.title, component: 'category_full', source: c.source, page: 1 });
      });
      return el;
    };
    var more = function () {
      if (busy || done) return;
      busy = true;
      listPage(page + 1, function (got) {
        busy = false;
        if (got === null && page === 0) return self.activity.loader(false), self.empty();
        if (!got || !got.length) return (done = true), self.activity.loader(false);
        page++;
        got.forEach(function (c) { grid.append(tile(c)); });
        self.activity.loader(false);
        self.activity.toggle();
      });
    };
    this.create = function () {
      this.activity.loader(true);
      scroll.minus(); // Lampa's Layer gives it the screen's height (layer--wheight): it scrolls, and its end can be met
      scroll.append(grid);
      // Lampa's Scroll calls onEnd again on every update once near the end, before the new page has made it longer:
      // the next page only when the list was actually scrolled since the last one came
      var seen = -1;
      scroll.onEnd = function () {
        // how far it is scrolled: a touch screen scrolls the box natively, a TV moves the body by transform
        var root = scroll.render()[0];
        var content = root.querySelector('.scroll__content') || root;
        var body = root.querySelector('.scroll__body');
        var m = body && /matrix.*,\s*(-?[\d.]+)\)$/.exec(getComputedStyle(body).transform || '');
        var y = Math.round(root.scrollTop + (content === root ? 0 : content.scrollTop) - (m ? +m[1] : 0));
        if (y === seen) return;
        seen = y;
        more();
      };
      more();
      return this.render();
    };
    this.empty = function () {
      var e = new Lampa.Empty();
      scroll.clear();
      scroll.append(e.render());
    };
    this.start = function () {
      Lampa.Controller.add('content', {
        toggle: function () {
          Lampa.Controller.collectionSet(scroll.render());
          Lampa.Controller.collectionFocus(last || false, scroll.render());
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
    this.destroy = function () { scroll.destroy(); grid.remove(); };
  }

  var CSS = [
    '.lxc-grid{display:flex;flex-wrap:wrap;padding:1.5em 1em 3em}',
    '.lxc-tile{width:calc(25% - 1.2em);margin:0 1.2em 1.6em 0;border-radius:1em}',
    '.lxc-tile__pic{width:100%;padding-top:56.25%;border-radius:1em;background:rgba(255,255,255,.08) center/cover no-repeat}',
    '.lxc-tile__title{margin-top:.6em;font-size:1.2em;line-height:1.3;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden;word-break:break-word}',
    '.lxc-tile.focus .lxc-tile__pic{box-shadow:0 0 0 .25em #fff}',
    // a phone: two a row upright, four sideways
    'body.true--mobile .lxc-tile{width:calc(50% - .8em);margin:0 .8em 1.2em 0}',
    // the last row clear of the phone's bottom bar
    'body.true--mobile .lxc-grid{padding-bottom:9em}',
    'body.true--mobile.orientation--landscape .lxc-tile{width:calc(25% - .8em)}'
  ].join('');

  function start() {
    Lampa.Api.sources[SOURCE] = { list: list }; // a Trakt collection's «Ещё»
    Lampa.Component.add(SOURCE, Tiles);
    $('head').append('<style>' + CSS + '</style>');
    Lampa.SettingsApi.addParam({
      component: 'interface',
      param: { name: 'lx_collections_source', type: 'select', values: { auto: T('Авто (по языку)'), cub: T('CUB (русские)'), trakt: T('Trakt (английские)') }, default: 'auto' },
      field: { name: T('Подборки'), description: T('Откуда брать подборки в меню «Подборки»') }
    });
    var title = T('Подборки');
    var button = Lampa.Menu.addButton(
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M6 4h12"/><path d="M8 1.5h8"/></svg>',
      title,
      function () {
        Lampa.Activity.push({ url: '', title: title, component: SOURCE, page: 1 });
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

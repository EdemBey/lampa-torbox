// Genres on the search screen before anything is typed, after the last searches, as LampaX's (Search.GENRES): OK on a
// genre opens its page, the genre's rows of films (a genre only series have, its series). Lampa already keeps the
// last searches (search_history); the genres follow them in the same row, so the remote and the touch reach them as the keys.
(function () {
  'use strict';

  // The Russian text -> [English, Ukrainian, Belarusian]; any other interface language reads English
  var SAY = {
    'Жанры': ['Genres', 'Жанри', 'Жанры']
  };
  function T(ru) {
    var lang = Lampa.Storage.get('language', 'ru'), said = SAY[ru];
    return lang === 'ru' || !said ? ru : said[lang === 'uk' ? 1 : lang === 'be' ? 2 : 0];
  }

  if (window.lx_search_genres_plugin) return;
  window.lx_search_genres_plugin = true;

  // @module search-genres-core
  // LampaX's Search.GENRES: [Lampa's name key, English, TMDB movie genre, TMDB series genre]; -1: that kind has none
  var GENRES = [
    ['filter_genre_ac', 'Action', 28, 10759], ['filter_genre_ad', 'Adventure', 12, 10759], ['filter_genre_mv', 'Animation', 16, 16],
    ['filter_genre_cm', 'Comedy', 35, 35], ['filter_genre_cr', 'Crime', 80, 80], ['filter_genre_dc', 'Documentary', 99, 99],
    ['filter_genre_dr', 'Drama', 18, 18], ['filter_genre_fm', 'Family', 10751, 10751], ['filter_genre_fe', 'Fantasy', 14, 10765],
    ['menu_history', 'History', 36, -1], ['filter_genre_ho', 'Horror', 27, -1], ['account_profile_child', 'Kids', -1, 10762],
    ['filter_genre_mu', 'Music', 10402, -1], ['filter_genre_de', 'Mystery', 9648, 9648], ['title_meta_romance', 'Romance', 10749, -1],
    ['filter_genre_fa', 'Science fiction', 878, 10765], ['filter_genre_tr', 'Thriller', 53, -1], ['filter_genre_mi', 'War', 10752, 10768],
    ['filter_genre_ve', 'Western', 37, 37]
  ];
  // where a genre opens: films when it has them, else series
  function target(g) {
    return g[2] >= 0 ? { url: 'movie', id: g[2] } : { url: 'tv', id: g[3] };
  }
  // @end search-genres-core

  function name(g) {
    var t = Lampa.Lang.translate(g[0]);
    return !t || t === g[0] ? g[1] : t;
  }

  function open(g) {
    var to = target(g);
    try { Lampa.Search.close(); } catch (e) {}
    Lampa.Router.call('category', { url: to.url, title: name(g) + ' - TMDB', source: 'tmdb', genres: to.id });
  }

  // after the last searches in their row; Lampa's own scroll gives the row its focus and sideways movement
  function build() {
    var body = $('.search .search__history .scroll__body').first();
    if (!body.length || body.find('.lx-genre').length) return;
    body.append($('<div class="lx-genres-title"></div>').text(T('Жанры')));
    GENRES.forEach(function (g) {
      var key = $('<div class="search-history-key selector lx-genre"><div><span></span></div></div>');
      key.find('span').text(name(g));
      key.on('hover:enter click', function () {
        if (key.data('fired')) return;
        key.data('fired', true);
        setTimeout(function () { key.data('fired', false); }, 600); // one tap comes as both click and hover:enter
        open(g);
      });
      // what Lampa's own keys do on focus: the row follows it (its Scroll is not ours to call, the row is moved the same way)
      key.on('hover:focus', function () {
        var box = body.parent(), view = box.parent().width(), x = parseFloat((/translate3d\((-?[\d.]+)/.exec(body[0].style.transform || '') || [])[1]) || 0, l = key[0].offsetLeft, r = l + key.outerWidth(true);
        if (r + x > view) x = view - r - 20;
        if (l + x < 0) x = -l;
        body.css('transform', 'translate3d(' + x + 'px,0,0)');
      });
      body.append(key);
    });
  }

  function start() {
    $('head').append('<style>.lx-genres-title{display:flex;align-items:center;flex-shrink:0;padding:0 1.2em 0 2em;opacity:.55;white-space:nowrap}.lx-genre:before{display:none}</style>'); // no clock: a genre is not a past search
    Lampa.Search.listener.follow('open', function () { setTimeout(build, 0); });
  }

  if (window.appready) start();
  else {
    Lampa.Listener.follow('app', function (e) {
      if (e.type === 'ready') start();
    });
  }
})();

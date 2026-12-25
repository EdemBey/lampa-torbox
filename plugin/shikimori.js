// Shikimori score for anime: a badge on posters and a block in the movie card.
// Setting "Рейтинг аниме" (own settings section): Shikimori instead of TMDB on anime, TMDB only, or both.
(function () {
  'use strict';

  // The Russian text -> [English, Ukrainian, Belarusian]; any other interface language reads English
  var SAY = {
    'Шикимори': ['Shikimori', 'Шікіморі', 'Шыкіморы'],
    'Только Шикимори на аниме': ['Only Shikimori on anime', 'Лише Шікіморі на аніме', 'Толькі Шыкіморы на анімэ'],
    'Только TMDB': ['Only TMDB', 'Лише TMDB', 'Толькі TMDB'],
    'Показывать оба': ['Show both', 'Показувати обидва', 'Паказваць абодва'],
    'Рейтинг аниме': ['Anime rating', 'Рейтинг аніме', 'Рэйтынг анімэ'],
    'Какую оценку показывать на постерах и в карточке аниме': ['Which score to show on posters and on an anime page', 'Яку оцінку показувати на постерах і в картці аніме', 'Якую ацэнку паказваць на постарах і ў картцы анімэ']
  };
  function T(ru) {
    var lang = Lampa.Storage.get('language', 'ru'), said = SAY[ru];
    return lang === 'ru' || !said ? ru : said[lang === 'uk' ? 1 : lang === 'be' ? 2 : 0];
  }

  if (window.shikimori_rating_plugin) return;
  window.shikimori_rating_plugin = true;

  var API = 'https://shikimori.io/api/animes';
  var TTL = 7 * 24 * 3600 * 1000;
  var GAP = 700; // Shikimori allows 90 requests a minute
  var network = new Lampa.Reguest();
  var queue = [];
  var busy = false;
  var waiting = {};

  // Shikimori.flag/isAnime (:22-35): Japanese animation = original_language ja and genre 16; null = the card does not say.
  function isAnime(d) {
    if (!d || d.yani_random) return false;
    var ids = d.genre_ids || (d.genres || []).map(function (g) { return g.id; });
    if (!(d.genre_ids || d.genres) || !d.original_language) return null;
    return d.original_language === 'ja' && ids.indexOf(16) !== -1;
  }

  // ExtraScores.want (:397-438): a card of unknown anime-ness costs one TMDB details read (yani cards: their TMDB match).
  var kinds = {};
  var info = new Lampa.Reguest();
  function withAnime(d, cb) {
    var f = isAnime(d);
    if (f !== null) return cb(f);
    var t = d.source === 'yani' ? d.tmdb : !d.source || d.source === 'tmdb' || d.source === 'cub' ? { id: d.id, method: d.name ? 'tv' : 'movie' } : null;
    if (!t || !t.id) return cb(false);
    var k = t.method + t.id;
    if (k in kinds) return cb(kinds[k]);
    info.silent(Lampa.TMDB.api(t.method + '/' + t.id + '?language=en&api_key=' + Lampa.TMDB.key()), function (r) {
      cb(kinds[k] = isAnime(r) === true);
    }, function () {
      cb(false);
    });
  }

  function next() {
    if (busy || !queue.length) return;
    busy = true;
    queue.shift()(function () {
      setTimeout(function () {
        busy = false;
        next();
      }, GAP);
    });
  }

  function request(url, cb, urgent) {
    queue[urgent ? 'unshift' : 'push'](function (done) {
      network.timeout(15000);
      network.silent(url, function (json) {
        done();
        cb(json);
      }, function () {
        done();
        cb(null);
      });
    });
    next();
  }

  // YummyAnime catalog cards carry the MAL id in `mal`; Shikimori ids equal MAL ids.
  function sidOf(d) {
    return d.yani_shikimori && d.yani_shikimori[0] || d.mal;
  }

  // KpRatings.normalize: lower case, ё = е, the dash kinds one, punctuation to a space
  function norm(t) {
    return String(t || '').toLowerCase().replace(/[\-\u2010-\u2015\u2E3A\u2E3B\uFE58\uFE63\uFF0D]+/g, '-').replace(/ё/g, 'е')
      .replace(/[\s\u00a0.,:;’'`!?]+/g, ' ').trim();
  }

  // done(score, ok): ok=false means a network error, so the miss is not cached.
  function lookup(d, done, urgent) {
    var sid = sidOf(d);
    if (sid) {
      return request(API + '/' + sid, function (a) {
        done(a ? parseFloat(a.score) || 0 : 0, !!a);
      }, urgent);
    }
    var year = parseInt((d.release_date || d.first_air_date || '').slice(0, 4)) || 0;
    var names = [d.original_title || d.original_name, d.title || d.name].filter(function (n, i, all) {
      return n && all.indexOf(n) === i;
    });
    (function tryName(i) {
      if (i >= names.length) return done(0, true);
      request(API + '?limit=10&kind=' + (d.name ? '!movie' : 'movie') + '&search=' + encodeURIComponent(names[i]), function (list) {
        if (!list) return done(0, false);
        // Shikimori.pick (:51-73): the name (or Russian name) holds the searched one or is held by it, and the year is within one
        var w = norm(names[i]);
        var alike = function (h) {
          h = norm(h);
          return !!h && !!w && (h.indexOf(w) >= 0 || w.indexOf(h) >= 0);
        };
        var hit = list.filter(function (a) {
          var y = parseInt((a.aired_on || '').slice(0, 4)) || 0;
          return (alike(a.name) || alike(a.russian)) && (!year || !y || Math.abs(y - year) <= 1);
        })[0];
        if (hit) done(parseFloat(hit.score) || 0, true);
        else tryName(i + 1);
      }, urgent);
    })(0);
  }

  function get(d, cb, urgent) {
    var key = (d.source || 'tmdb') + '_' + (d.name ? 'tv' : 'movie') + '_' + d.id;
    var sid = sidOf(d);
    var wkey = key + (sid ? '_id' : ''); // an id lookup must not join a queued name search
    var hit = Lampa.Storage.cache('shikimori_rating', 1000, {})[key];
    // A score found by name search must not shadow the exact Shikimori id once it is known.
    if (hit && Date.now() - hit.t < TTL && (hit.id || !sid)) return cb(hit.s);
    if (waiting[wkey]) return waiting[wkey].push(cb);
    waiting[wkey] = [cb];
    lookup(d, function (score, ok) {
      if (ok) {
        var cache = Lampa.Storage.cache('shikimori_rating', 1000, {});
        cache[key] = { s: score, t: Date.now(), id: sid ? 1 : 0 };
        Lampa.Storage.set('shikimori_rating', cache);
      }
      var cbs = waiting[wkey];
      delete waiting[wkey];
      cbs.forEach(function (f) { f(score); });
    }, urgent);
  }

  // UI

  // 'shiki': Shikimori replaces TMDB on anime; 'tmdb': no Shikimori at all; 'both': side by side.
  function mode() {
    return Lampa.Storage.field('shikimori_mode') || 'shiki';
  }

  function addSetting() {
    Lampa.SettingsApi.addComponent({
      component: 'shikimori',
      name: T('Шикимори'),
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="5"/><path d="M8 15c1 1.5 2.5 2 4 2s3-.8 3-2.3S13.5 12.6 12 12s-3-1-3-2.5S10.5 7 12 7s2.6.5 3.4 1.6"/></svg>'
    });
    Lampa.SettingsApi.addParam({
      component: 'shikimori',
      param: {
        name: 'shikimori_mode',
        type: 'select',
        values: {
          shiki: T('Только Шикимори на аниме'),
          tmdb: T('Только TMDB'),
          both: T('Показывать оба')
        },
        'default': 'shiki'
      },
      field: {
        name: T('Рейтинг аниме'),
        description: T('Какую оценку показывать на постерах и в карточке аниме')
      }
    });
  }

  if (window.appready) addSetting();
  else {
    Lampa.Listener.follow('app', function (e) {
      if (e.type === 'ready') addSetting();
    });
  }

  $('head').append('<style>' +
    '.card--shiki .card__vote{display:none!important}' +
    '.card__shiki{position:absolute;right:.4em;bottom:.4em;display:flex;align-items:center;padding:.25em .5em;border-radius:.7em;background:rgba(0,0,0,.7);color:#fff;font-size:1.1em;font-weight:600;line-height:1}' +
    '.card--shiki-both .card__shiki{right:auto;left:.4em}' +
    '.card__shiki span{margin-right:.3em;padding:.1em .2em;border:.12em solid currentColor;border-radius:.3em;font-size:.6em}' +
    '</style>');

  // Lampa fires a non-bubbling 'visible' on each .card it shows; capture catches it at the document.
  document.addEventListener('visible', function (e) {
    var card = e.target;
    if (!card || !card.classList || !card.classList.contains('card')) return;
    if (mode() === 'tmdb' || !card.card_data || card.querySelector('.card__shiki')) return;
    withAnime(card.card_data, function (anime) {
      if (anime) get(card.card_data, show);
    });
    function show(score) {
      var view = card.querySelector('.card__view');
      if (!score || !view || card.querySelector('.card__shiki')) return;
      var badge = document.createElement('div');
      var mark = document.createElement('span');
      badge.className = 'card__shiki';
      mark.textContent = 'SH';
      badge.appendChild(mark);
      badge.appendChild(document.createTextNode(score.toFixed(1)));
      card.classList.add(mode() === 'both' ? 'card--shiki-both' : 'card--shiki');
      view.appendChild(badge);
    }
  }, true);

  Lampa.Listener.follow('full', function (e) {
    if (e.type !== 'complite' || mode() === 'tmdb' || !e.data || !e.data.movie) return;
    var render = e.object.activity.render();
    withAnime(e.data.movie, function (anime) {
      if (anime) get(e.data.movie, show, true);
    });
    function show(score) {
      if (!score || $('.rate--shiki', render).length) return;
      var el = $('<div class="full-start__rate rate--shiki"><div></div><div>SHIKI</div></div>');
      el.find('> div').eq(0).text(score.toFixed(1));
      $('.rate--kp', render).last().after(el);
      // TMDB goes only when Shikimori took its place, so a card never ends up with no score.
      if (mode() === 'shiki') $('.rate--tmdb', render).addClass('hide');
    }
  });
})();

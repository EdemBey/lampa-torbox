(function () {
  'use strict';

  // The Russian text -> [English, Ukrainian, Belarusian]; any other interface language reads English
  var SAY = {
    'Серий пока нет.': ['No episodes out yet.', 'Серій поки немає.', 'Серый пакуль няма.']
  };
  function T(ru) {
    var lang = Lampa.Storage.get('language', 'ru'), said = SAY[ru];
    return lang === 'ru' || !said ? ru : said[lang === 'uk' ? 1 : lang === 'be' ? 2 : 0];
  }

  if (window.buttons_fix_plugin_ready) return;
  window.buttons_fix_plugin_ready = true;

  // buttons stay in one row and scroll horizontally.
  $('head').append('<style>'
    + '.full-start-new__left{align-self:flex-start !important}'
    + '.full-start-new__buttons,.full-start__buttons{display:flex !important;flex-wrap:nowrap !important;overflow-x:auto !important;overflow-y:hidden !important;scrollbar-width:none !important;position:relative !important;scroll-behavior:smooth !important;padding:.6em .8em 1.2em !important;margin-top:1.2em !important;margin-bottom:-1.2em !important}'
    + '.full-start-new__buttons::-webkit-scrollbar,.full-start__buttons::-webkit-scrollbar{display:none !important}'
    + '.full-start-new__buttons>*,.full-start__buttons>*{flex-shrink:0 !important}'
    + '.full-start-new__buttons .full-start__button,.full-start__buttons .full-start__button,.full-start-new__buttons .full-start__button span,.full-start__buttons .full-start__button span{white-space:nowrap !important}'
    // online_mod's start button is the way in, as on a phone (mobile_ui.js) and in the TV app: «Смотреть онлайн» and
    // «Смотреть торрент» are reached from its «Где смотреть»
    + '.bf-has-main>.view--online_mod,.bf-has-main>.view--torbox{display:none !important}'
    + '</style>');

  // a phone with mobile_ui.js lays the buttons out itself (they wrap there)
  function phone() {
    return document.body.classList.contains('lxm');
  }

  function fixRow(row) {
    if (!row || !row.style || phone()) return;
    row.style.setProperty('display', 'flex', 'important');
    row.style.setProperty('flex-wrap', 'nowrap', 'important');
    row.style.setProperty('overflow-x', 'auto', 'important');
    row.style.setProperty('overflow-y', 'hidden', 'important');
    if (!row._fadeBound) {
      row._fadeBound = true;
      row.addEventListener('scroll', function () { updateFade(row); }, { passive: true });
    }
    updateFade(row);
  }

  // While online_mod's start button is shown (a button editor may hide it: then the other two stay): first in the row,
  // moved once as the row is built, so a button editor's own order (it reorders 400ms later) still wins
  function mainButton(row) {
    if (!row || phone()) return;
    var go = $(row).children('.view--online_mod_resume')[0];
    var on = !!go && !go.classList.contains('hide') && getComputedStyle(go).display !== 'none';
    row.classList.toggle('bf-has-main', on);
    if (on && !row._bfMain) {
      row._bfMain = true;
      if (row.firstChild !== go) row.insertBefore(go, row.firstChild);
    }
  }

  function watchRow(row) {
    if (!row || row._bfWatch) return;
    row._bfWatch = true;
    // plugins add or hide their buttons late; the row only, until the page goes
    new MutationObserver(function () { mainButton(row); }).observe(row, { childList: true, attributes: true, subtree: true, attributeFilter: ['style', 'class'] });
    mainButton(row);
  }

  function updateFade(row) {
    if (!row || phone()) return;
    var left = row.scrollLeft > 2;
    var right = row.scrollLeft + row.clientWidth < row.scrollWidth - 2;
    var mask = 'none';
    if (left && right) mask = 'linear-gradient(to right, transparent 0%, #000 8%, #000 92%, transparent 100%)';
    else if (right) mask = 'linear-gradient(to right, #000 88%, transparent 100%)';
    else if (left) mask = 'linear-gradient(to right, transparent 0%, #000 12%)';
    row.style.setProperty('-webkit-mask-image', mask, 'important');
    row.style.setProperty('mask-image', mask, 'important');
  }

  function reveal(row, el) {
    if (!row || !el) return;
    fixRow(row);
    var l = el.offsetLeft, r = l + el.offsetWidth;
    if (l - 16 < row.scrollLeft) row.scrollLeft = l - 16;
    else if (r + 16 > row.scrollLeft + row.clientWidth) row.scrollLeft = r - row.clientWidth + 16;
    // update fade after the (smooth) scroll settles
    setTimeout(function () { updateFade(row); }, 250);
    updateFade(row);
  }

  // Buttons stay in one row and scroll horizontally, so left/right walks them in order.
  function step(html, d) {
    var row = $(html).find('.full-start-new__buttons, .full-start__buttons').first();
    if (!row.length) return false;
    fixRow(row[0]);
    var all = row.find('.selector').filter(function () {
      return this.offsetParent !== null && !this.classList.contains('hide');
    });
    var i = all.index(all.filter('.focus'));
    if (i < 0 || i + d < 0 || i + d >= all.length) return false;
    Lampa.Controller.collectionFocus(all[i + d], html);
    reveal(row[0], all[i + d]);
    return true;
  }

  $(document).on('hover:focus', '.full-start-new__buttons .selector, .full-start__buttons .selector', function () {
    var row = $(this).closest('.full-start-new__buttons, .full-start__buttons')[0];
    reveal(row, this);
  });

  // Fix rows whenever a full card is built (plugins may append buttons later).
  if (window.Lampa && Lampa.Listener && Lampa.Listener.follow) {
    Lampa.Listener.follow('full', function (e) {
      if (!e || !e.body) return;
      e.body.find('.full-start-new__buttons, .full-start__buttons').each(function () {
        fixRow(this);
        updateFade(this);
        watchRow(this);
      });
    });
  }

  // @module card-rows
  // FilmPage.java:536-552: Recommendations drop what was marked «Watched it»/«Not interested» or played to 90 % (native also drops
  // CUB grades, which Lampa's page has no list of); Similar drops the card itself and what Recommendations already show.
  function filterRows(data, seen) {
    if (!data || !data.movie) return;
    var rec = data.recomend && data.recomend.results;
    var had = {};
    if (rec) {
      data.recomend.results = rec.filter(function (c) { return c.source === 'yani' || !seen(c); });
      rec.forEach(function (c) { had[c.id] = true; });
    }
    var sim = data.simular && data.simular.results;
    if (sim) data.simular.results = sim.filter(function (c) { return c.source === 'yani' || c.id !== data.movie.id && !had[c.id]; });
  }

  // FilmPage.java:283,334-338: a series with no episode out yet says so under the buttons.
  function noEpisodes(card, countSeasons) {
    return !!card && !!(card.name || card.original_name || card.number_of_seasons) && countSeasons(card) === 0;
  }
  // @end card-rows

  function seenCard(c) {
    var f = Lampa.Favorite && Lampa.Favorite.check ? Lampa.Favorite.check(c) : {};
    if (f.viewed || f.thrown) return true;
    var v = !c.name && c.original_title && Lampa.Timeline && Lampa.Timeline.view ? Lampa.Timeline.view(Lampa.Utils.hash(c.original_title)) : null;
    return !!(v && v.percent >= 90);
  }

  ['tmdb', 'cub'].forEach(function (name) {
    var src = Lampa.Api && Lampa.Api.sources && Lampa.Api.sources[name];
    if (!src || !src.full) return;
    var orig = src.full;
    src.full = function (params, oncomplete, onerror) {
      return orig.call(src, params, function (data) {
        try { filterRows(data, seenCard); } catch (x) { console.log('card rows', x && x.message); }
        oncomplete(data);
      }, onerror);
    };
  });

  Lampa.Listener.follow('full', function (e) {
    if (e.type !== 'complite' || !e.body || !e.data || e.body.find('.lx-no-episodes').length) return;
    var row = e.body.find('.full-start-new__buttons, .full-start__buttons').first();
    if (!row.length || !noEpisodes(e.data.movie, Lampa.Utils.countSeasons)) return;
    row.after($('<div class="lx-no-episodes" style="padding:.6em .8em;opacity:.7">' + T('Серий пока нет.') + '</div>'));
  });

  var add = Lampa.Controller.add;
  Lampa.Controller.add = function (name, ctrl) {
    if (name == 'full_start' && ctrl && ctrl.link && ctrl.link.html) {
      ['left', 'right'].forEach(function (dir) {
        var orig = ctrl[dir];
        ctrl[dir] = function () {
          if (!step(ctrl.link.html, dir == 'right' ? 1 : -1) && orig) return orig.apply(this, arguments);
        };
      });
    }
    return add.apply(this, arguments);
  };
})();

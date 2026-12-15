// LampaX Mobile's phone layout (the owner's mockup v4, 2026-12-15): on a phone only (Lampa's body.true--mobile: a touch
// screen that is not a TV or a desktop), never on a computer or a TV. The page title without the source, chips under it
// (Сериалы, Фильмы, Шоу, Категории ▾), each row a grid of six posters (four episodes) with «Ещё» at its end instead of a
// sideways scroll, and a bottom bar Главная / Лента / Поиск / Моё. «Категории ▾» lists every other menu item (plugins'
// too, the user's hidden ones left out) and Settings, full screen. Settings → Interface → «Мобильный интерфейс» turns it off.
(function () {
  'use strict';

  if (window.lx_mobile_ui) return;
  window.lx_mobile_ui = true;

  var KEY = 'lx_mobile_ui';
  var ON = 'lxm';

  // @module mobile-core
  // The menu items «Категории ▾» lists: all but the ones the chips and the bar already are, and the hidden ones; plugins'
  // items often have no data-action (YummyAnime, Русское): those are listed by their title
  var OWN = ['main', 'tv', 'movie', 'lx_shows', 'feed', 'search', 'favorite', 'settings', 'about', 'console', 'edit'];
  function categories(items, hidden) {
    return items.filter(function (it) {
      return it.title && OWN.indexOf(it.action || '') < 0 && hidden.indexOf(it.title) < 0 && !it.hidden;
    });
  }

  // Lampa's title is «Главная - TMDB»: the page's name alone
  function pageTitle(t) {
    var s = String(t || '');
    var i = s.lastIndexOf(' - ');
    return i > 0 ? s.slice(0, i) : s;
  }
  // @end mobile-core

  var CSS = [
    // the head: title, then the chips; the side menu's button, logo, clock and the rarer actions go
    'body.lxm .head__menu-icon,body.lxm .head__logo-icon,body.lxm .head__time,body.lxm .head__markers,body.lxm .head__backward{display:none!important}',
    'body.lxm .head__actions>.head__action{display:none!important}',
    'body.lxm .head__actions>.notice--icon,body.lxm .head__actions>.open--broadcast[style*="block"]{display:-webkit-box!important;display:-webkit-flex!important;display:flex!important}',
    'body.lxm .head{background:rgba(9,10,13,.94);-webkit-backdrop-filter:blur(1em);backdrop-filter:blur(1em)}',
    'body.lxm .head:after{display:none}',
    'body.lxm .head__title{font-size:1.9em;font-weight:800;letter-spacing:-.01em;margin-left:0}',
    'body.lxm .lxm-chips{display:-webkit-box;display:-webkit-flex;display:flex;-webkit-flex-wrap:wrap;flex-wrap:wrap;gap:.5em;padding:.2em 1.5em .9em}',
    'body.lxm .lxm-chip{min-height:2.6em;padding:0 1.1em;display:-webkit-inline-box;display:-webkit-inline-flex;display:inline-flex;-webkit-box-align:center;-webkit-align-items:center;align-items:center;border-radius:2em;font-size:1.05em;font-weight:500;color:rgba(255,255,255,.9);background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.22)}',
    // the content starts under the taller head (Lampa's own offset is the head without chips)
    'body.lxm .wrap__content{padding-top:var(--lxm-top,42px)!important}',
    'body.lxm .lxm-chip.on{background:#fff;color:#000;border-color:#fff}',
    // rows: a grid, no sideways scroll; six posters (four episodes), «Ещё» under them
    'body.lxm .items-line .scroll--horizontal{overflow:visible!important}',
    'body.lxm .items-line .scroll--horizontal .scroll__content{overflow:visible!important;-webkit-transform:none!important;transform:none!important}',
    'body.lxm .items-line .scroll--horizontal .scroll__body{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr));gap:1.2em .9em;-webkit-transform:none!important;transform:none!important;padding:0 1.5em!important;width:auto!important}',
    'body.lxm .items-line .scroll--horizontal .scroll__body>*{width:auto!important;margin:0!important;-webkit-flex:none;flex:none}',
    'body.lxm .items-line .scroll--horizontal .scroll__body>*:nth-child(n+7){display:none!important}',
    'body.lxm .items-line .scroll--horizontal .scroll__body.lxm-wide{grid-template-columns:repeat(2,minmax(0,1fr))}',
    'body.lxm .items-line .scroll--horizontal .scroll__body.lxm-wide>*:nth-child(n+5){display:none!important}',
    'body.lxm .items-line .card .card__view{width:100%!important}',
    'body.lxm .items-line .card .card__title{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:block}',
    'body.lxm .items-line .card.focus{-webkit-transform:none;transform:none}',
    'body.lxm .items-line__head .items-line__more{display:none}',
    'body.lxm .lxm-more{display:-webkit-box;display:-webkit-flex;display:flex;-webkit-box-pack:center;-webkit-justify-content:center;justify-content:center;-webkit-box-align:center;-webkit-align-items:center;align-items:center;min-height:2.9em;margin:.4em 1.5em 0;border-radius:1em;font-weight:600;font-size:1.1em;color:#fff;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.18)}',
    'body.lxm.orientation--landscape .items-line .scroll--horizontal .scroll__body{grid-template-columns:repeat(6,minmax(0,1fr))}',
    'body.lxm.orientation--landscape .items-line .scroll--horizontal .scroll__body.lxm-wide{grid-template-columns:repeat(4,minmax(0,1fr))}',
    // the bottom bar: Главная, Лента, Поиск, Моё; amber on the screen shown
    'body.lxm .navigation-bar__item[data-action="back"],body.lxm .navigation-bar__item[data-action="settings"]{display:none!important}',
    'body.lxm .navigation-bar__item.lxm-on{color:#ffb020}',
    // «Категории ▾»: full screen, big centered list, a round × at the bottom
    '.lxm-cats{position:fixed;z-index:9999;left:0;top:0;right:0;bottom:0;display:-webkit-box;display:-webkit-flex;display:flex;-webkit-box-orient:vertical;-webkit-flex-direction:column;flex-direction:column;background:rgba(8,9,12,.86);-webkit-backdrop-filter:blur(1.2em);backdrop-filter:blur(1.2em)}',
    '.lxm-cats__list{-webkit-box-flex:1;-webkit-flex:1;flex:1;overflow-y:auto;padding:4em 1em 2em;text-align:center}',
    '.lxm-cats__item{font-size:1.6em;line-height:2.3em;color:rgba(255,255,255,.72)}',
    '.lxm-cats__item:active{color:#fff;font-weight:700}',
    '.lxm-cats__close{-webkit-align-self:center;align-self:center;width:3.6em;height:3.6em;margin:1em 0 2.5em;border-radius:50%;background:#fff;color:#000;display:-webkit-box;display:-webkit-flex;display:flex;-webkit-box-align:center;-webkit-align-items:center;align-items:center;-webkit-box-pack:center;-webkit-justify-content:center;justify-content:center;font-size:1.4em}'
  ].join('\n');

  var ICON_FEED = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="6" y="3" width="13" height="18" rx="2.5"/><path d="M3 6v12"/><path d="M11 9.5v5l4-2.5z" fill="currentColor"/></svg>';
  var ICON_ME = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M6 3h12v18l-6-4-6 4z"/></svg>';

  function enabled() {
    return Lampa.Storage.get(KEY, true) !== false && document.body.classList.contains('true--mobile');
  }

  function menuItem(action) {
    return $('.menu .menu__item[data-action="' + action + '"]').first();
  }

  function go(action) {
    if (action === 'settings') return Lampa.Controller.toggle('settings');
    var item = menuItem(action);
    if (item.length) item.trigger('hover:enter');
  }

  // ---- «Категории ▾» ----
  var cats = null, opened = 0;
  function closeCats() {
    if (!cats) return;
    cats.remove();
    cats = null;
    Lampa.Controller.toggle('content');
  }
  function openCats() {
    if (cats) return;
    var hidden = Lampa.Storage.get('menu_hide', '[]');
    if (!Array.isArray(hidden)) hidden = [];
    var items = $('.menu .menu__item').map(function () {
      return { el: this, action: $(this).attr('data-action') || '', hidden: $(this).hasClass('hidden'), title: $.trim($(this).find('.menu__text').text()) };
    }).get();
    var list = categories(items, hidden);
    list.push({ action: 'settings', title: Lampa.Lang.translate('menu_settings') });
    opened = Date.now();
    cats = $('<div class="lxm-cats"><div class="lxm-cats__list"></div><div class="lxm-cats__close">✕</div></div>');
    list.forEach(function (it) {
      $('<div class="lxm-cats__item"></div>').text(it.title).on('click', function () {
        if (Date.now() - opened < 400) return; // the tap that opened the list lands on it too
        closeCats();
        if (it.el) $(it.el).trigger('hover:enter');
        else go(it.action);
      }).appendTo(cats.find('.lxm-cats__list'));
    });
    cats.find('.lxm-cats__close').on('click', function () {
      if (Date.now() - opened >= 400) closeCats();
    });
    $('body').append(cats);
    Lampa.Controller.add('lxm_cats', { toggle: function () {}, back: closeCats });
    Lampa.Controller.toggle('lxm_cats');
  }

  // ---- the head: title and chips ----
  function head() {
    var title = document.querySelector('.head__title');
    if (title && !title.lxm) {
      title.lxm = true;
      var trim = function () {
        if (!enabled()) return;
        var t = pageTitle(title.textContent);
        if (t !== title.textContent) title.textContent = t;
      };
      new MutationObserver(trim).observe(title, { childList: true, characterData: true, subtree: true });
      trim();
    }
    if (!$('.head .lxm-chips').length) {
      var chips = $('<div class="lxm-chips"></div>');
      [['tv', 'menu_tv'], ['movie', 'menu_movies'], ['lx_shows', ''], ['', '']].forEach(function (c) {
        var name = c[0] === 'lx_shows' ? $.trim(menuItem('lx_shows').find('.menu__text').text()) || 'Шоу'
          : c[0] ? Lampa.Lang.translate(c[1]) : (Lampa.Lang.selected(['ru', 'uk', 'be']) ? 'Категории ▾' : 'Categories ▾');
        $('<div class="lxm-chip"></div>').text(name).attr('data-chip', c[0] || 'cats').on('click', function () {
          if (c[0]) go(c[0]);
          else openCats();
        }).appendTo(chips);
      });
      $('.head').append(chips);
    }
  }

  // ---- the bottom bar ----
  function bar() {
    var body = $('.navigation-bar__body');
    if (!body.length || body.find('[data-action="lxm_feed"]').length) return;
    var item = function (action, icon, label) {
      return $('<div class="navigation-bar__item" data-action="' + action + '"><div class="navigation-bar__icon">' + icon
        + '</div><div class="navigation-bar__label"></div></div>').find('.navigation-bar__label').text(label).end();
    };
    var feed = item('lxm_feed', ICON_FEED, $.trim(menuItem('feed').find('.menu__text').text()) || 'Лента').on('click', function () { go('feed'); });
    var me = item('lxm_me', ICON_ME, Lampa.Lang.selected(['ru', 'uk', 'be']) ? 'Моё' : 'Mine').on('click', function () { go('favorite'); });
    feed.insertAfter(body.find('[data-action="main"]'));
    body.find('[data-action="search"]').after(me);
    if (!menuItem('feed').length) feed.remove();
  }

  // the screen shown: its chip and its tab
  function mark(object) {
    if (!object) return;
    var c = object.component, u = object.url;
    var chip = object.lx_shows ? 'lx_shows' : c === 'category' && !object.genres && (u === 'tv' || u === 'movie') ? u : '';
    $('.lxm-chip').removeClass('on').filter('[data-chip="' + chip + '"]').addClass('on');
    var tab = c === 'main' ? 'main' : c === 'feed' ? 'lxm_feed' : c === 'bookmarks' || c === 'favorite' ? 'lxm_me' : '';
    $('.navigation-bar__item').removeClass('lxm-on').filter('[data-action="' + tab + '"]').addClass('lxm-on');
  }

  // a row: «Ещё» under its grid, episodes two a line
  function row(line) {
    if (line.lxm) return;
    var body = line.querySelector('.scroll__body');
    if (!body) return;
    line.lxm = true;
    if (body.querySelector('.card-episode')) body.classList.add('lxm-wide');
    var more = line.querySelector('.items-line__head .items-line__more');
    if (more) {
      var b = $('<div class="lxm-more"></div>').text(more.textContent + ' →').on('click', function () { $(more).trigger('hover:enter'); });
      $(line).append(b);
    }
  }
  function rows() {
    if (!enabled()) return;
    var all = document.querySelectorAll('.items-line');
    for (var i = 0; i < all.length; i++) row(all[i]);
  }

  function offset() {
    var h = document.querySelector('.head');
    if (h) document.body.style.setProperty('--lxm-top', Math.ceil(h.getBoundingClientRect().height) + 'px');
  }

  function apply() {
    var on = enabled();
    document.body.classList.toggle(ON, on);
    if (!on) return;
    head();
    offset();
    bar();
    rows();
    mark(Lampa.Activity.active());
  }

  function start() {
    var style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    Lampa.Listener.follow('activity', function (e) {
      if (e.type === 'start') mark(e.object);
    });
    new MutationObserver(function () { rows(); }).observe(document.body, { childList: true, subtree: true });
    Lampa.SettingsApi.addParam({
      component: 'interface',
      param: { name: KEY, type: 'trigger', default: true },
      field: { name: 'Мобильный интерфейс', description: 'На телефоне: чипы разделов, ряды сеткой с «Ещё», нижняя панель Главная / Лента / Поиск / Моё' },
      onChange: function () { try { location.reload(); } catch (e) {} }
    });
    window.addEventListener('resize', function () { setTimeout(offset, 300); });
    apply();
    setTimeout(apply, 1500); // the bar and the head's actions come after app ready
  }

  if (window.appready) start();
  else {
    Lampa.Listener.follow('app', function (e) {
      if (e.type === 'ready') start();
    });
  }
})();

// LampaX Mobile on a phone: official Lampa's own look (the owner's call, 2026-12-15: «как официальная Лампа»), with
// a few changes on top and nothing restyled: rows of posters as a grid of six (four episodes) with Lampa's «Ещё» at
// their end instead of a sideways scroll; on a film page online_mod's «Начать просмотр/Продолжить» (it opens «Где
// смотреть», where torrents are a chip) in place of «Смотреть онлайн» and «Смотреть торрент»; in Lampa's bottom bar
// Shots, and on Android Закладки in place of Назад (the system Back is there); touch areas of at least 48px. Only on a
// phone (Lampa's body.true--mobile); Settings → Interface → «Мобильный интерфейс» turns it off.
// Compatible by rule (research 2026-12-15): CSS over Lampa's own nodes, Lampa's events (line, full, activity) instead of
// watching the page, nothing cloned, nothing moved but a row's «Ещё» (moving keeps its native listeners); a bottom bar
// another plugin rebuilt (navigation_bar.js, tricks NavyBar, IPTV mode) is left alone.
(function () {
  'use strict';

  if (window.lx_mobile_ui) return;
  window.lx_mobile_ui = true;

  var KEY = 'lx_mobile_ui';

  // @module mobile-core
  // A row is a grid only when it holds Lampa's own cards; a row another plugin draws its own way (its own tiles, wide
  // cards of bylampa interface.js or lnum) keeps the sideways scroll
  var STD = /(^|\s)(card|card-episode|card-more)(\s|$)/;
  function standard(classNames) {
    return classNames.length > 0 && classNames.every(function (c) { return STD.test(c) && !/(^|\s)card--wide(\s|$)/.test(c); });
  }
  // A bottom bar another plugin rebuilt: items of its own (navigation_bar.js copies the menu's), or hidden (tricks NavyBar)
  var CORE_BAR = ['back', 'main', 'search', 'settings', 'lxm_shots', 'lxm_book'];
  function foreignBar(actions, hidden) {
    return hidden || actions.some(function (a) { return CORE_BAR.indexOf(a) < 0; });
  }
  // @end mobile-core

  var CSS = [
    'body.lxm .items-line.lxm-grid .scroll--horizontal{overflow:visible!important}',
    'body.lxm .items-line.lxm-grid .scroll--horizontal .scroll__content{overflow:visible!important;-webkit-transform:none!important;transform:none!important}',
    'body.lxm .items-line.lxm-grid .scroll--horizontal .scroll__body{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr));gap:1.2em .8em;-webkit-transform:none!important;transform:none!important;width:auto!important}',
    'body.lxm .items-line.lxm-grid .scroll--horizontal .scroll__body>*{width:auto!important;margin:0!important}',
    'body.lxm .items-line.lxm-grid .scroll--horizontal .scroll__body>*:nth-child(n+7){display:none!important}',
    'body.lxm .items-line.lxm-grid .scroll--horizontal .scroll__body.lxm-wide{grid-template-columns:repeat(2,minmax(0,1fr))}',
    'body.lxm .items-line.lxm-grid .scroll--horizontal .scroll__body.lxm-wide>*:nth-child(n+5){display:none!important}',
    'body.lxm .items-line.lxm-grid .card .card__view{width:100%!important}',
    'body.lxm.orientation--landscape .items-line.lxm-grid .scroll--horizontal .scroll__body{grid-template-columns:repeat(6,minmax(0,1fr))}',
    'body.lxm.orientation--landscape .items-line.lxm-grid .scroll--horizontal .scroll__body.lxm-wide{grid-template-columns:repeat(4,minmax(0,1fr))}',
    // Lampa's own «Ещё» button, moved from the row's head to its end (the same element, so it looks and works as Lampa's)
    'body.lxm .items-line.lxm-grid>.items-line__more{display:block;width:-webkit-max-content;width:max-content;margin:1em auto 0}',
    // the film page: online_mod's start button is the way in; its page and TorBox's list are reached from «Где смотреть».
    // Only while that button is shown (a button editor may hide it: then the other two stay)
    'body.lxm .lxm-has-main>.view--online_mod,body.lxm .lxm-has-main>.view--torbox{display:none!important}',
    // the film page's buttons (the owner's call, 2026-12-15: icons in a scrolled row said nothing): the start button over
    // the whole width with its label, the rest wrap in rows of four, icon in a circle and Lampa's own label under it.
    // CSS only over Lampa's and the plugins' own buttons: none is moved, renamed or hidden; a button editor's order stays
    // a long press on a poster: Lampa's touch long press stops at any touchmove, and WebView starts an image's own
    // long press (drag, callout) on the <img>: the touch goes to the card instead
    'body.lxm .card img{pointer-events:none;-webkit-touch-callout:none;-webkit-user-drag:none;-webkit-user-select:none;user-select:none}',
    'body.lxm .card{-webkit-touch-callout:none;-webkit-user-select:none;user-select:none}',
    'body.lxm .full-start-new__buttons{flex-wrap:wrap!important;overflow:visible!important;-webkit-mask-image:none!important;mask-image:none!important;padding:0!important;margin:1.4em 0 0!important;row-gap:.9em;-webkit-column-gap:0!important;column-gap:0!important}',
    'body.lxm .full-start-new__buttons>.full-start__button{-webkit-box-flex:0;flex:0 0 25%!important;width:25%;min-width:0;height:auto!important;margin:0!important;padding:.2em 0!important;background:none!important;border:0!important;box-shadow:none!important;-webkit-flex-direction:column;flex-direction:column;-webkit-box-align:center;align-items:center;-webkit-box-pack:start;justify-content:flex-start;color:#fff}',
    'body.lxm .full-start-new__buttons>.full-start__button>svg{box-sizing:border-box;width:3.6em!important;height:3.6em!important;padding:1em;margin:0!important;border-radius:50%;background:rgba(255,255,255,.12);-webkit-flex-shrink:0;flex-shrink:0}',
    'body.lxm .full-start-new__buttons>.full-start__button.focus>svg{background:#fff;color:#000}',
    'body.lxm .full-start-new__buttons>.full-start__button>span{display:block!important;max-width:100%;margin:.5em 0 0!important;padding:0 .2em;box-sizing:border-box;font-size:.95em;line-height:1.2;text-align:center;opacity:.8!important;white-space:nowrap!important;overflow:hidden;text-overflow:ellipsis}',
    // Lampa's «…» and the button editor's pencil carry no label of their own
    'body.lxm .full-start-new__buttons>.button--options:after,body.lxm .full-start-new__buttons>.button--edit-order:after{display:block;margin-top:.5em;font-size:.95em;line-height:1.2;opacity:.8}',
    'body.lxm .full-start-new__buttons>.button--options:after{content:"' + (Lampa.Lang.selected(['ru', 'uk', 'be']) ? 'Ещё' : 'More') + '"}',
    'body.lxm .full-start-new__buttons>.button--edit-order:after{content:"' + (Lampa.Lang.selected(['ru', 'uk', 'be']) ? 'Кнопки' : 'Buttons') + '"}',
    // the way in: first and over the whole width, white as Lampa's focused button
    'body.lxm .full-start-new__buttons>.view--online_mod_resume,body.lxm .full-start-new__buttons>.view--online_mod{-webkit-box-ordinal-group:0;order:-1;flex:0 0 100%!important;width:100%;-webkit-flex-direction:row;flex-direction:row;-webkit-box-pack:center;justify-content:center;padding:1em!important;margin:0 0 .3em!important;border-radius:.8em;background:#fff!important;color:#000}',
    'body.lxm .full-start-new__buttons>.view--online_mod_resume>svg,body.lxm .full-start-new__buttons>.view--online_mod>svg{width:1.6em!important;height:1.6em!important;padding:0;background:none!important;color:#000}',
    'body.lxm .full-start-new__buttons>.view--online_mod_resume>span,body.lxm .full-start-new__buttons>.view--online_mod>span{margin:0 0 0 .6em!important;font-size:1.3em;font-weight:600;opacity:1!important}',
    'body.lxm.orientation--landscape .full-start-new__buttons>.full-start__button:not(.view--online_mod_resume):not(.view--online_mod){flex-basis:12.5%!important;width:12.5%}',
    // touch areas of at least 48px around Lampa's head icons and bar items, nothing drawn
    'body.lxm .head__action,body.lxm .navigation-bar__item{position:relative}',
    'body.lxm .head__action:before{content:"";position:absolute;left:50%;top:50%;width:48px;height:48px;-webkit-transform:translate(-50%,-50%);transform:translate(-50%,-50%)}',
    'body.lxm .navigation-bar__item{min-height:48px}',
    // the head repeats the bar (the owner's call, 2026-12-15): search and settings go from the head while the bar has them;
    // the account icon too (CUB and Google Drive sign-in are in Settings → Синхронизация)
    'body.lxm.lxm-bar .head__actions>.open--search,body.lxm.lxm-bar .head__actions>.open--settings,body.lxm .head__actions>.open--profile,body.lxm .head__actions>.full--screen{display:none!important}', // full screen: a phone app is full screen already
    // Android has its own Back: the bar's Назад gives its place to Закладки (only once that tab is in)
    'body.lxm.lxm-book .navigation-bar__item[data-action="back"]{display:none!important}'
  ].join('\n');

  var ICON_SHOTS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="6" y="3" width="13" height="18" rx="2.5"/><path d="M3 6v12"/><path d="M11 9.5v5l4-2.5z" fill="currentColor"/></svg>';

  function enabled() {
    return Lampa.Storage.get(KEY, true) !== false && document.body.classList.contains('true--mobile');
  }

  function ru() {
    return Lampa.Lang.selected(['ru', 'uk', 'be']);
  }

  // Lampa binds hover:enter with addEventListener too: jQuery's trigger() reaches only jQuery's own handlers, a native
  // event reaches both
  function fire(el) {
    if (el) el.dispatchEvent(new CustomEvent('hover:enter'));
  }

  // a menu item by its title: plugins' items (Shots) have no data-action
  function menuByTitle(title) {
    return $('.menu .menu__item').filter(function () { return $.trim($(this).find('.menu__text').text()) === title; }).first();
  }

  // ---- rows: a grid with «Ещё» at the end ----
  function row(line) {
    if (!line) return;
    var body = line.querySelector('.scroll__body');
    if (!line.lxm) {
      if (!body || !body.children.length) return; // looked at once its first items are there
      line.lxm = true;
      if (!standard(Array.prototype.map.call(body.children, function (c) { return c.className; }))) return;
      line.classList.add('lxm-grid');
      if (body.querySelector('.card-episode')) body.classList.add('lxm-wide');
    }
    if (!line.classList.contains('lxm-grid')) return;
    var more = line.querySelector('.items-line__head .items-line__more'); // Lampa adds it when the row shows: each time
    if (more) line.appendChild(more);
  }
  function lineOf(e) {
    var el = e.body && (e.body.jquery ? e.body[0] : e.body);
    if (!el && e.scroll && e.scroll.render) el = $(e.scroll.render())[0];
    return el && el.closest ? el.closest('.items-line') : null;
  }
  function rows() {
    var all = document.querySelectorAll('.items-line');
    for (var i = 0; i < all.length; i++) row(all[i]);
  }

  // ---- the film page: online_mod's start button in place of «Смотреть онлайн» / «Смотреть торрент» ----
  // its own label stays («Начать просмотр/Продолжить»): «Смотреть» is Lampa's own play button
  function shown(el) {
    return !!el && el.isConnected && getComputedStyle(el).display !== 'none' && getComputedStyle(el).visibility !== 'hidden'; // not opacity: Lampa fades its buttons in from 0
  }
  function film(root) {
    $(root || document).find('.full-start-new__buttons, .full-start__buttons').each(function () {
      var rowEl = this;
      if (rowEl.lxm) return;
      rowEl.lxm = true;
      var sync = function () {
        rowEl.classList.toggle('lxm-has-main', shown($(rowEl).children('.view--online_mod_resume')[0]));
      };
      // the row only (plugins add or hide their buttons late), until the page goes
      new MutationObserver(sync).observe(rowEl, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class'] });
      sync();
      setTimeout(sync, 600); // a button editor reorders 400ms after the page is built
    });
  }

  // ---- the film page's «Ещё»: what a poster's long press offers (bookmarks and CUB statuses), as LampaX's ⋯ does ----
  // Lampa's own items and toggles (Favorite.toggle), as its «Избранное» button builds them; Lampa hands us the list
  // (Listener 'full', type 'options') before it shows it
  function marks(options, card) {
    var status = Lampa.Favorite.check(card);
    var toggle = function (a) { Lampa.Favorite.toggle(a.type, card); };
    var items = ['book', 'like', 'wath', 'history'].map(function (type) {
      return { title: Lampa.Lang.translate('title_' + type), type: type, checkbox: true, checked: !!status[type], onCheck: toggle };
    });
    if (window.lampa_settings && window.lampa_settings.account_use) {
      var premium = Lampa.Account.hasPremium();
      items.push({ title: Lampa.Lang.translate('settings_cub_status'), separator: true });
      ['look', 'viewed', 'scheduled', 'continued', 'thrown'].forEach(function (m) {
        items.push({
          title: Lampa.Lang.translate('title_' + m), type: m, picked: !!status[m], ghost: !premium,
          // without CUB Premium Lampa offers it, as on its own menu
          onSelect: premium ? function (a) { toggle(a); Lampa.Controller.toggle('content'); } : function () { Lampa.Account.showCubPremium(); }
        });
      });
    }
    if (options.length) items.push({ title: Lampa.Lang.translate('more'), separator: true });
    Array.prototype.unshift.apply(options, items);
  }

  // ---- Lampa's bottom bar: Shots after Главная; on Android Закладки in place of Назад ----
  var ICON_BOOK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M6 3h12v18l-6-4-6 4z"/></svg>';
  function tab(action, icon, label, onTap) {
    return $('<div class="navigation-bar__item" data-action="' + action + '"><div class="navigation-bar__icon">' + icon
      + '</div><div class="navigation-bar__label"></div></div>').find('.navigation-bar__label').text(label).end().on('click', onTap);
  }
  function bar() {
    var body = $('.navigation-bar__body');
    if (!body.length || body.find('[data-action="lxm_shots"]').length) return;
    var actions = body.find('.navigation-bar__item').map(function () { return $(this).attr('data-action') || ''; }).get();
    var hidden = !$('.navigation-bar').is(':visible');
    if (foreignBar(actions, hidden) || (window.lampa_settings && window.lampa_settings.iptv)) return; // not ours to change
    // The Shots item asks «Смотреть ленту» or tags; the tab goes straight to the feed (Netflix's Clips)
    var shots = tab('lxm_shots', ICON_SHOTS, 'Shots', function () {
      var it = $('.menu .menu__item[data-action="shots"]').first();
      if (!it.length) it = menuByTitle('Shots'); // Shots adds its item by Menu.addButton, without data-action
      if (!it.length) return Lampa.Noty.show(ru() ? 'Shots недоступны' : 'Shots unavailable');
      fire(it[0]);
      var tries = 0;
      var pick = setInterval(function () {
        var feed = $('.selectbox-item').filter(function () { return /ленту|feed/i.test($(this).text()); }).first();
        if (feed.length || ++tries > 20) {
          clearInterval(pick);
          if (feed.length) fire(feed[0]);
        }
      }, 100);
    });
    var main = body.find('[data-action="main"]');
    if (main.length) shots.insertAfter(main);
    else body.append(shots);
    // Lampa's own bar, with its search and settings: the head need not repeat them
    if (body.find('[data-action="search"]').length && body.find('[data-action="settings"]').length) document.body.classList.add('lxm-bar');
    if (document.body.classList.contains('platform--android')) {
      var book = tab('lxm_book', ICON_BOOK, Lampa.Lang.translate('menu_bookmark'), function () {
        fire($('.menu .menu__item[data-action="favorite"]')[0]);
      });
      var search = body.find('[data-action="search"]');
      if (search.length) book.insertAfter(search);
      else body.append(book);
      document.body.classList.add('lxm-book');
    }
  }

  function apply() {
    var on = enabled();
    document.body.classList.toggle('lxm', on);
    if (!on) return;
    bar();
    rows();
    film();
  }

  function start() {
    var style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    // Lampa's own events, no observer on the page: a row as it is built and shown, a film page when it is complete
    Lampa.Listener.follow('line', function (e) {
      if (document.body.classList.contains('lxm') && (e.type === 'create' || e.type === 'append' || e.type === 'visible')) row(lineOf(e));
    });
    Lampa.Listener.follow('full', function (e) {
      if (e.type === 'complite' && document.body.classList.contains('lxm')) film(e.object && e.object.activity && e.object.activity.render());
      if (e.type === 'options' && document.body.classList.contains('lxm') && e.link && e.link.card && Array.isArray(e.options)) marks(e.options, e.link.card);
    });
    Lampa.Listener.follow('activity', function (e) {
      if (e.type === 'start' && document.body.classList.contains('lxm')) {
        bar(); // the bar is built after the first screen starts
        rows();
      }
    });
    Lampa.SettingsApi.addParam({
      component: 'interface',
      param: { name: KEY, type: 'trigger', default: true },
      field: { name: 'Мобильный интерфейс', description: 'На телефоне: ряды сеткой с «Ещё», «Начать просмотр» вместо «Смотреть онлайн/торрент», Shots и Закладки в нижней панели, без повторов в шапке' },
      onChange: function () { try { location.reload(); } catch (e) {} }
    });
    apply();
  }

  if (window.appready) start();
  else {
    Lampa.Listener.follow('app', function (e) {
      if (e.type === 'ready') start();
    });
  }
})();

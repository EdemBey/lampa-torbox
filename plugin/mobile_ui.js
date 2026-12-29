// LampaX Mobile on a phone: official Lampa's own look (the owner's call, 2026-12-15: «как официальная Лампа»), with
// a few changes on top and nothing restyled: rows of posters as a grid of six (four episodes) with Lampa's «Ещё» at
// their end instead of a sideways scroll; on a film page online_mod's «Начать просмотр/Продолжить» (it opens «Где
// смотреть», where torrents are a chip) in place of «Смотреть онлайн» and «Смотреть торрент»; in Lampa's bottom bar
// Shots, and on Android История in place of Назад (the system Back is there): what was watched by day, as LampaX's
// History, with Lampa's bookmark lists one tap away; touch areas of at least 48px. Only on a phone (Lampa's
// body.true--mobile); Settings → Interface → «Мобильный интерфейс» turns it off. История по дням is on every screen
// (a TV and a PC too): Settings → Interface → «История по дням».
// Compatible by rule (research 2026-12-15): CSS over Lampa's own nodes, Lampa's events (line, full, activity) instead of
// watching the page, nothing cloned, nothing moved but a row's «Ещё» (moving keeps its native listeners); a bottom bar
// another plugin rebuilt (navigation_bar.js, tricks NavyBar, IPTV mode) is left alone.
(function () {
  'use strict';

  // The Russian text -> [English, Ukrainian, Belarusian]; any other interface language reads English
  var SAY = {
    'Ещё': ['More', 'Ще', 'Яшчэ'],
    'Кнопки': ['Buttons', 'Кнопки', 'Кнопкі'],
    'Ранее': ['Earlier', 'Раніше', 'Раней'],
    'Содержимое': ['Content', 'Вміст', 'Змесціва'],
    'Карточка': ['Title page', 'Картка', 'Картка'],
    'Тема оформления': ['Theme', 'Тема оформлення', 'Тэма афармлення'],
    'Фон': ['Background', 'Фон', 'Фон'],
    'Стекло': ['Glass', 'Скло', 'Шкло'],
    'Эффекты оформления': ['Theme effects', 'Ефекти оформлення', 'Эфекты афармлення'],
    'Снег и гирлянда': ['Snow and garland', 'Сніг і гірлянда', 'Снег і гірлянда'],
    'Быстродействие': ['Performance', 'Швидкодія', 'Хуткадзейнасць'],
    'Другое': ['Other', 'Інше', 'Іншае'],
    'Проверить обновление': ['Check for an update', 'Перевірити оновлення', 'Праверыць абнаўленне'],
    'Версия ': ['Version ', 'Версія ', 'Версія '],
    'История по дням': ['History by day', 'Історія за днями', 'Гісторыя па днях'],
    'Плитки постеров по дням: Сегодня, Вчера, дата; серия и сколько осталось. Выключено: список Lampa': ['Poster tiles by day: Today, Yesterday, the date; the episode and the time left. Off: Lampa\'s list', 'Плитки постерів за днями: Сьогодні, Вчора, дата; серія і скільки залишилося. Вимкнено: список Lampa', 'Пліткі постараў па днях: Сёння, Учора, дата; серыя і колькі засталося. Выключана: спіс Lampa'],
    'Короткие видео CUB: пункт меню, ряд на главной и вкладка на телефоне, при любом языке интерфейса': ['CUB short videos: the menu item, the main-screen row and the phone tab, in any interface language', 'Короткі відео CUB: пункт меню, ряд на головній і вкладка на телефоні, за будь-якої мови інтерфейсу', 'Кароткія відэа CUB: пункт меню, рад на галоўнай і ўкладка на тэлефоне, пры любой мове інтэрфейсу'],
    'Мобильный интерфейс': ['Mobile interface', 'Мобільний інтерфейс', 'Мабільны інтэрфейс'],
    'На телефоне: ряды сеткой с «Ещё», «Начать просмотр» вместо «Смотреть онлайн/торрент», Shots и История (по дням, с закладками) в нижней панели, без повторов в шапке': ['On a phone: rows as a grid with More, Start watching in place of Watch online/torrent, Shots and History (by day, with bookmarks) in the bottom bar, no repeats in the header', 'На телефоні: ряди сіткою з «Ще», «Почати перегляд» замість «Дивитися онлайн/торент», Shots та Історія (за днями, із закладками) в нижній панелі, без повторів у шапці', 'На тэлефоне: рады сеткай з «Яшчэ», «Пачаць прагляд» замест «Глядзець анлайн/торэнт», Shots і Гісторыя (па днях, з закладкамі) у ніжняй панэлі, без паўтораў у шапцы']
  };
  function T(ru) {
    var lang = Lampa.Storage.get('language', 'ru'), said = SAY[ru];
    return lang === 'ru' || !said ? ru : said[lang === 'uk' ? 1 : lang === 'be' ? 2 : 0];
  }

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
  var CORE_BAR = ['back', 'main', 'search', 'settings', 'lxm_shots', 'lxm_history'];
  function foreignBar(actions, hidden) {
    return hidden || actions.some(function (a) { return CORE_BAR.indexOf(a) < 0; });
  }
  // History by day, newest first: each title once, on the day it was last played, with the marks of that day (as
  // LampaX's History, Cub.days). keys: the history's cards in Lampa's order, as Timeline.link names them; roads: Lampa's
  // timeline marks ({card, season, episode, percent, time, updated}); log: {key: ms} of plays we saw start (a source that
  // writes no linked mark still gets its day). A title with no date at all goes last, day 0.
  function dayOf(ms) {
    return ms ? new Date(ms).setHours(0, 0, 0, 0) : 0;
  }
  function historyDays(keys, roads, log) {
    var by = {};
    for (var hash in roads) {
      var r = roads[hash];
      if (!r || typeof r != 'object' || !r.card || !r.updated || !(r.percent || r.time)) continue;
      (by[r.card] = by[r.card] || []).push({ hash: hash, road: r });
    }
    var items = keys.map(function (key, i) {
      var marks = (by[key] || []).sort(function (a, b) { return b.road.updated - a.road.updated; });
      var t = Math.max(log[key] || 0, marks.length ? marks[0].road.updated : 0);
      return { index: i, key: key, t: t, marks: marks.filter(function (m) { return dayOf(m.road.updated) === dayOf(t); }) };
    });
    items.sort(function (a, b) { return b.t - a.t || a.index - b.index; });
    var days = [];
    items.forEach(function (it) {
      var day = dayOf(it.t);
      if (!days.length || days[days.length - 1].day !== day) days.push({ day: day, items: [] });
      days[days.length - 1].items.push(it);
    });
    return days;
  }
  // "S2 E4", "S2 E3, E4", "S2 E3–E7" for the day's marks of one season (newest first); with several seasons, the newest
  function episodesOf(marks) {
    var eps = marks.filter(function (m) { return m.road.season > 0 && m.road.episode > 0; });
    if (!eps.length) return '';
    var s = eps[0].road.season;
    var n = eps.every(function (m) { return m.road.season === s; }) ? eps.map(function (m) { return m.road.episode; }) : [eps[0].road.episode];
    n = n.filter(function (e, i) { return n.indexOf(e) === i; }).sort(function (a, b) { return a - b; });
    return 'S' + s + ' E' + (n.length > 2 ? n[0] + '–E' + n[n.length - 1] : n.join(', E'));
  }
  // @end mobile-core

  var CSS = [
    // CUB Shots' marks and frames over the player's timeline: other people's clips, not this video's progress
    '.shots-player-segments{display:none!important}',
    'body.lxm .items-line.lxm-grid .scroll--horizontal{overflow:visible!important}',
    'body.lxm .items-line.lxm-grid .scroll--horizontal .scroll__content{overflow:visible!important;-webkit-transform:none!important;transform:none!important}',
    'body.lxm .items-line.lxm-grid .scroll--horizontal .scroll__body{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr));grid-gap:1.2em .8em;-webkit-transform:none!important;transform:none!important;width:auto!important}',
    'body.lxm .items-line.lxm-grid .scroll--horizontal .scroll__body>*{width:auto!important;margin:0!important}',
    'body.lxm .items-line.lxm-grid .scroll--horizontal .scroll__body>*:nth-child(n+7){display:none!important}',
    'body.lxm .items-line.lxm-grid .scroll--horizontal .scroll__body.lxm-wide{grid-template-columns:repeat(2,minmax(0,1fr))}',
    // episode cards (Недавние/Ближайшие выходы эпизодов) are tall (a still and the show under it): one row of two on a phone,
    // the rest under «Ещё» (the owner's call, 2026-12-18)
    'body.lxm .items-line.lxm-grid .scroll--horizontal .scroll__body.lxm-wide>*:nth-child(n+3){display:none!important}',
    'body.lxm.orientation--landscape .items-line.lxm-grid .scroll--horizontal .scroll__body.lxm-wide>*:nth-child(n+3){display:block!important}',
    'body.lxm.orientation--landscape .items-line.lxm-grid .scroll--horizontal .scroll__body.lxm-wide>*:nth-child(n+5){display:none!important}',
    // История: a day shows all it has (no «Ещё» to reach the rest); under a poster what was played and how far, the
    // mark's bar (Lampa's own time-line) along the poster's foot
    'body.lxm .lxm-history .items-line.lxm-grid .scroll--horizontal .scroll__body>*:nth-child(n+7){display:block!important}',
    '.lxm-history .lxm-played{margin-top:.3em;font-size:1.1em;line-height:1.25;opacity:.6}',
    '.lxm-history .lxm-played b{font-weight:600;color:#4ade80}',
    '.lxm-history .card__view>.time-line{position:absolute;left:.5em;right:.5em;bottom:.5em;width:auto;margin:0;z-index:2}',
    '.lxm-history .lxm-empty{padding:1.5em 1.5em 0;font-size:1.3em;line-height:1.4;opacity:.6}',
    'body.lxm .items-line.lxm-grid .card .card__view{width:100%!important}',
    'body.lxm.orientation--landscape .items-line.lxm-grid .scroll--horizontal .scroll__body{grid-template-columns:repeat(6,minmax(0,1fr))}',
    'body.lxm.orientation--landscape .items-line.lxm-grid .scroll--horizontal .scroll__body.lxm-wide{grid-template-columns:repeat(4,minmax(0,1fr))}',
    // Lampa's own «Ещё» button, moved from the row's head to its end (the same element, so it looks and works as Lampa's)
    'body.lxm .items-line.lxm-grid .scroll--horizontal{padding-bottom:0!important}',
    'body.lxm .items-line.lxm-grid .scroll--horizontal .scroll__body:before,body.lxm .items-line.lxm-grid .scroll--horizontal .scroll__body:after{display:none!important}', // a pseudo-element became an empty grid row
    'body.lxm .items-line.lxm-grid>.items-line__more{display:block;box-sizing:border-box;width:80%;margin:.8em auto 0;padding:.9em 1em;border-radius:1em;text-align:center;font-size:1.1em}', // wide enough for a thumb (the owner's call, 2026-12-15)
    // the film page: online_mod's start button is the way in; its page and TorBox's list are reached from «Где смотреть».
    // Only while that button is shown (a button editor may hide it: then the other two stay)
    'body.lxm .lxm-has-main>.view--online_mod,body.lxm .lxm-has-main>.view--torbox{display:none!important}',
    // the film page's buttons (the owner's call, 2026-12-15: icons in a scrolled row said nothing): the start button over
    // the whole width with its label, the rest wrap in rows of four, icon in a circle and Lampa's own label under it.
    // CSS only over Lampa's and the plugins' own buttons: none is moved, renamed or hidden; a button editor's order stays
    // a long press on a poster: Lampa's touch long press stops at any touchmove, and WebView starts an image's own
    // long press (drag, callout) on the <img>: the touch goes to the card instead
    'body.lxm .card img,body.lxm .full-episode img,body.lxm .season-episode img{pointer-events:none;-webkit-touch-callout:none;-webkit-user-drag:none;-webkit-user-select:none;user-select:none}',
    'body.lxm .card,body.lxm .full-episode,body.lxm .season-episode{-webkit-touch-callout:none;-webkit-user-select:none;user-select:none}',
    'body.lxm .full-start-new__buttons{flex-wrap:wrap!important;overflow:visible!important;-webkit-mask-image:none!important;mask-image:none!important;padding:0!important;margin:1.4em 0 0!important;row-gap:.9em;-webkit-column-gap:0!important;column-gap:0!important}',
    'body.lxm .full-start-new__buttons>.full-start__button{-webkit-box-flex:0;flex:0 0 25%!important;width:25%;min-width:0;height:auto!important;margin:0!important;padding:.2em 0!important;background:none!important;border:0!important;box-shadow:none!important;-webkit-flex-direction:column;flex-direction:column;-webkit-box-align:center;align-items:center;-webkit-box-pack:start;justify-content:flex-start;color:#fff}',
    'body.lxm .full-start-new__buttons>.full-start__button>svg{box-sizing:border-box;width:3.6em!important;height:3.6em!important;padding:1em;margin:0!important;border-radius:50%;background:rgba(255,255,255,.12);-webkit-flex-shrink:0;flex-shrink:0}',
    'body.lxm .full-start-new__buttons>.full-start__button.focus>svg{background:#fff;color:#000}',
    'body.lxm .full-start-new__buttons>.full-start__button>span{display:block!important;max-width:100%;margin:.5em 0 0!important;padding:0 .2em;box-sizing:border-box;font-size:.95em;line-height:1.2;text-align:center;opacity:.8!important;white-space:nowrap!important;overflow:hidden;text-overflow:ellipsis}',
    // Lampa's «…» and the button editor's pencil carry no label of their own
    'body.lxm .full-start-new__buttons>.button--options:after,body.lxm .full-start-new__buttons>.button--edit-order:after{display:block;margin-top:.5em;font-size:.95em;line-height:1.2;opacity:.8}',
    'body.lxm .full-start-new__buttons>.button--options:after{content:"' + T('Ещё') + '"}',
    'body.lxm .full-start-new__buttons>.button--edit-order:after{content:"' + T('Кнопки') + '"}',
    // the way in: first and over the whole width, white as Lampa's focused button
    'body.lxm .full-start-new__buttons>.view--online_mod_resume,body.lxm .full-start-new__buttons>.view--online_mod{-webkit-box-ordinal-group:0;order:-1;flex:0 0 100%!important;width:100%;-webkit-flex-direction:row;flex-direction:row;-webkit-box-pack:center;justify-content:center;padding:1em!important;margin:0 0 .3em!important;border-radius:.8em;background:#fff!important;color:#000}',
    'body.lxm .full-start-new__buttons>.view--online_mod_resume>svg,body.lxm .full-start-new__buttons>.view--online_mod>svg{width:1.6em!important;height:1.6em!important;padding:0;background:none!important;color:#000}',
    'body.lxm .full-start-new__buttons>.view--online_mod_resume>span,body.lxm .full-start-new__buttons>.view--online_mod>span{margin:0 0 0 .6em!important;font-size:1.3em;font-weight:600;opacity:1!important}',
    'body.lxm.orientation--landscape .full-start-new__buttons>.full-start__button:not(.view--online_mod_resume):not(.view--online_mod){flex-basis:12.5%!important;width:12.5%}',
    // touch areas of at least 48px around Lampa's head icons and bar items, nothing drawn
    'body.lxm .head__action,body.lxm .navigation-bar__item{position:relative}',
    'body.lxm .head__action:before{content:"";position:absolute;left:50%;top:50%;width:48px;height:48px;-webkit-transform:translate(-50%,-50%);transform:translate(-50%,-50%)}',
    'body.lxm .navigation-bar__item{min-height:48px}',
    // «Где смотреть»'s chips (online_mod's own, 28px high): 40px, what the 6px between their rows lets them have
    'body.lxm .online-mod-variants__src,body.lxm .online-mod-variants__util{position:relative}',
    'body.lxm .online-mod-variants__src:before,body.lxm .online-mod-variants__util:before{content:"";position:absolute;left:0;right:0;top:50%;height:40px;-webkit-transform:translateY(-50%);transform:translateY(-50%)}',
    // the head repeats the bar (the owner's call, 2026-12-15): search and settings go from the head while the bar has them;
    // the account icon too (CUB and Google Drive sign-in are in Settings → Синхронизация)
    'body.lxm.lxm-bar .head__actions>.open--search,body.lxm.lxm-bar .head__actions>.open--settings,body.lxm .head__actions>.open--profile,body.lxm .head__actions>.full--screen{display:none!important}', // full screen: a phone app is full screen already
    // Android has its own Back: the bar's Назад gives its place to История (only once that tab is in)
    'body.lxm.lxm-noback .navigation-bar__item[data-action="back"]{display:none!important}',
    // Lampa parks its closed bottom sheets (settings, select) just under the screen with the glass blur still on, and the
    // blur is redone on every frame drawn; no blur until the sheet opens (animate-down: its closing slide keeps it)
    'body.lxm:not(.settings--open) .settings:not(.animate-down) .settings__content,body.lxm:not(.selectbox--open) .selectbox:not(.animate-down) .selectbox__content{-webkit-backdrop-filter:none!important;backdrop-filter:none!important}',
    // inside LampaX Mobile: Lampa's «Информация» (the web app's own version and links) is not this app's
    'body.lxm-app .menu__item[data-action="about"]{display:none!important}'
  ].join('\n');

  var ICON_SHOTS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="6" y="3" width="13" height="18" rx="2.5"/><path d="M3 6v12"/><path d="M11 9.5v5l4-2.5z" fill="currentColor"/></svg>';

  function enabled() {
    return Lampa.Storage.get(KEY, true) !== false && document.body.classList.contains('true--mobile');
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
  // no CSS grid before Chrome 57 (the WebView of Android 6 and 7): the rows stay Lampa's own, their cards lost all width here
  var GRID = !!(window.CSS && CSS.supports && CSS.supports('display', 'grid'));
  function row(line) {
    if (!line) return;
    var body = line.querySelector('.scroll__body');
    if (!line.lxm) {
      if (!body || !body.children.length) return; // looked at once its first items are there
      line.lxm = true;
      if (!GRID) return;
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
      var premium = Lampa.Account.hasPremium() || Lampa.Account.Permit && !Lampa.Account.Permit.sync; // without CUB's sync they are the device's own (news.js, unlock)
      items.push({ title: Lampa.Lang.translate('settings_cub_status'), separator: true });
      ['look', 'viewed', 'scheduled', 'continued', 'thrown'].forEach(function (m) {
        items.push({
          title: Lampa.Lang.translate('title_' + m), type: m, picked: !!status[m], ghost: !premium,
          // signed in without CUB Premium Lampa offers it, as on its own menu
          onSelect: premium ? function (a) { toggle(a); Lampa.Controller.toggle('content'); } : function () { Lampa.Account.showCubPremium(); }
        });
      });
    }
    if (options.length) items.push({ title: Lampa.Lang.translate('more'), separator: true });
    Array.prototype.unshift.apply(options, items);
  }

  // ---- История: what was watched, by day (the owner's call, 2026-12-15: as LampaX's History) ----
  // Lampa's own screen, rows and cards (Maker: Main, Line, Card, Register), so its card menu on a long press and other
  // plugins' card hooks work as anywhere; ours are the grouping, the line under a poster and the mark's bar on it.
  // The day comes from Lampa's timeline marks (updated, with the card and episode they belong to); a play that leaves
  // no such mark (a source that writes by hash only) is dated by our own log, kept from Favorite's add to history.
  var LOG = 'lx_history_log';
  function keyOf(card) {
    var l = Lampa.Timeline.link && Lampa.Timeline.link(card, 1, 1); // a series' key needs any episode
    return l ? l.card : '';
  }
  function logPlay(e) {
    if (!e || e.where !== 'history' || !e.card) return;
    var key = keyOf(e.card);
    if (!key) return;
    var log = Lampa.Storage.get(LOG, '{}') || {};
    log[key] = Date.now();
    var keys = Object.keys(log);
    if (keys.length > 300) keys.sort(function (a, b) { return log[a] - log[b]; }).slice(0, keys.length - 300).forEach(function (k) { delete log[k]; });
    Lampa.Storage.set(LOG, log);
  }
  function dayName(day) {
    if (!day) return T('Ранее');
    var today = dayOf(Date.now());
    var cap = Lampa.Utils.capitalizeFirstLetter;
    if (day >= today) return cap(Lampa.Lang.translate('watch_history_today'));
    if (dayOf(day + 36 * 3600000) >= today) return cap(Lampa.Lang.translate('watch_history_yesterday')); // 36h: a day of 23 or 25 hours
    var d = new Date(day);
    return d.toLocaleDateString(Lampa.Storage.get('language', 'ru'), d.getFullYear() === new Date().getFullYear()
      ? { day: 'numeric', month: 'long' } : { day: 'numeric', month: 'long', year: 'numeric' });
  }
  // "S2 E3, E4 · осталось 32 м.", "S5 E14 · досмотрен", "осталось 1 ч. 3 м."; nothing for a play with no mark
  function played(it) {
    var m = it.marks[0];
    if (!m) return null;
    var box = $('<div class="lxm-played"></div>');
    var eps = episodesOf(it.marks);
    var left = m.road.duration - m.road.time;
    if (eps) box.append(document.createTextNode(eps + ' · '));
    if (m.road.percent >= 90) box.append($('<b></b>').text(Lampa.Lang.translate('watch_history_done_one')));
    else if (m.road.duration && left > 0) box.append(document.createTextNode(Lampa.Lang.translate('title_left').toLowerCase() + ' ' + Lampa.Utils.secondsToTimeHuman(left)));
    else box.append(document.createTextNode(Math.round(m.road.percent) + '%'));
    return box;
  }
  function historyLines() {
    var Maker = Lampa.Maker;
    var all = Lampa.Favorite.all();
    // Lampa's bookmark lists, one tap away: the tiles its «Избранное» screen starts with; the three everyone has always
    var lists = ['book', 'like', 'wath', 'look', 'viewed', 'scheduled', 'continued', 'thrown'].filter(function (a, i) {
      return i < 3 || (all[a] || []).length;
    });
    var lines = [{
      results: lists.map(function (a) {
        return {
          title: Lampa.Lang.translate('title_' + a),
          count: (all[a] || []).length,
          params: {
            module: Maker.module('Register').only('Line', 'Callback'),
            createInstance: function (item) { return new (Maker.get('Register'))(item); },
            emit: { onEnter: function () { Lampa.Router.call('favorite', { type: a }); } }
          }
        };
      }),
      params: { module: Maker.module('Line').toggle(Maker.module('Line').MASK.base, 'More', 'Event'), items: { view: 20 } }
    }];
    var cards = (Lampa.Favorite.get({ type: 'history' }) || []).filter(function (c) { return c && c.id; });
    var roads = Lampa.Storage.get(Lampa.Timeline.filename(), '{}') || {};
    historyDays(cards.map(keyOf), roads, Lampa.Storage.get(LOG, '{}') || {}).forEach(function (day) {
      lines.push({
        title: dayName(day.day),
        results: day.items.map(function (it) {
          var card = Lampa.Arrays.clone(cards[it.index]);
          card.params = {
            emit: {
              onEnter: function () { Lampa.Router.call('full', card); },
              onFocus: function () { Lampa.Background.change(Lampa.Utils.cardImgBackground(card)); },
              onCreate: function () {
                var line = played(it);
                if (!line) return;
                var html = $(this.html);
                html.append(line);
                if (it.marks[0].road.percent < 90) html.find('.card__view').append(Lampa.Timeline.render(Lampa.Timeline.view(it.marks[0].hash)));
              }
            }
          };
          return card;
        }),
        params: { module: Maker.module('Line').toggle(Maker.module('Line').MASK.base, 'More'), items: { view: day.items.length } }
      });
    });
    return lines;
  }
  function historyScreen(object) {
    var comp = Lampa.Utils.createInstance(Lampa.Maker.get('Main'), object);
    comp.use({
      onCreate: function () {
        var lines = historyLines();
        this.build(lines);
        $(this.render()).addClass('lxm-history');
        if (lines.length < 2) $(this.render()).find('.scroll__body').first().append($('<div class="lxm-empty"></div>').text(Lampa.Lang.translate('empty_watch_history_title')));
      }
    });
    return comp;
  }
  function openHistory() {
    var to = { url: '', component: 'lxm_history', title: Lampa.Lang.translate('menu_history'), page: 1 };
    var now = Lampa.Activity.active();
    if (now && now.component === 'lxm_history') Lampa.Activity.replace(to); // a second tap: the list again, as it is now
    else Lampa.Activity.push(to);
  }

  // Lampa's «История» (menu, its own links) opens ours on any screen, a TV and a PC too, as LampaX's History does (6c420d5);
  // the setting turns it back to Lampa's list
  var DAYS = 'lx_history_days';
  function daysOn() {
    return Lampa.Storage.get(DAYS, true) !== false && !!(Lampa.Maker && Lampa.Router && Lampa.Timeline && Lampa.Timeline.filename) && !(Lampa.Account && Lampa.Account.Permit && Lampa.Account.Permit.sync); // CUB sync: its own watch_history, as Lampa and LampaX have it
  }

  // ---- Lampa's bottom bar: Shots after Главная; on Android История in place of Назад ----
  var ICON_HISTORY = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1"/><path d="M3 4v4h4"/><path d="M12 7.5V12l3 2"/></svg>';
  function tab(action, icon, label, onTap) {
    return $('<div class="navigation-bar__item" data-action="' + action + '"><div class="navigation-bar__icon">' + icon
      + '</div><div class="navigation-bar__label"></div></div>').find('.navigation-bar__label').text(label).end().on('click', onTap);
  }
  // ---- Shots: Settings → Interface «Shots» (on by default, any language) ----
  var SHOTS = 'lx_shots';
  function shotsOn() {
    return Lampa.Storage.get(SHOTS, true) !== false;
  }
  function shotsItem() {
    var it = $('.menu .menu__item[data-action="shots"]').first();
    return it.length ? it : menuByTitle('Shots'); // Shots adds its item by Menu.addButton, without data-action
  }
  // The tab is there exactly while the Shots menu item is (no dead tab when Shots didn't start or is turned off); the Shots
  // item asks «Смотреть ленту» or tags, the tab goes straight to the feed (Netflix's Clips)
  function shotsTab(body) {
    var have = body.find('[data-action="lxm_shots"]');
    var it = shotsOn() ? shotsItem() : $();
    if (!it.length) return have.remove();
    if (have.length) return;
    var shots = tab('lxm_shots', ICON_SHOTS, 'Shots', function () {
      var item = shotsItem();
      if (!item.length) return;
      fire(item[0]);
      var tries = 0;
      var pick = setInterval(function () {
        var feed = $('.selectbox-item').filter(function () { return /ленту|feed|стрічк|стужк/i.test($(this).text()); }).first();
        if (feed.length || ++tries > 20) {
          clearInterval(pick);
          if (feed.length) fire(feed[0]);
        }
      }, 100);
    });
    var main = body.find('[data-action="main"]');
    if (main.length) shots.insertAfter(main);
    else body.append(shots);
  }
  // CUB's Shots starts only in a ru/uk/be interface (its plugin checks Lang.selected): with the setting on in another
  // language it is loaded again with that check answered yes; off, its menu item and main-screen row go
  function shotsSetup() {
    if (!shotsOn()) {
      var hide = function () { shotsItem().remove(); };
      hide();
      new MutationObserver(hide).observe(document.body, { childList: true, subtree: true });
      try { if (Lampa.ContentRows && Lampa.ContentRows.remove) Lampa.ContentRows.remove('shots_main'); } catch (e) {}
      return;
    }
    if (window.plugin_shots_ready || Lampa.Lang.selected(['ru', 'uk', 'be']) || window.lampa_settings && window.lampa_settings.iptv) return;
    var domain = Lampa.Manifest && Lampa.Manifest.cub_domain || 'cub.best';
    var selected = Lampa.Lang.selected;
    Lampa.Lang.selected = function (langs) {
      return Array.isArray(langs) && langs.indexOf('ru') >= 0 && !window.plugin_shots_ready ? true : selected.apply(this, arguments);
    };
    var done = function () { Lampa.Lang.selected = selected; };
    var sc = document.createElement('script');
    sc.src = (Lampa.Utils && Lampa.Utils.protocol ? Lampa.Utils.protocol() : 'https://') + domain + '/plugin/shots';
    sc.onload = done;
    sc.onerror = done;
    setTimeout(done, 15000); // never left changed
    document.head.appendChild(sc);
  }

  function bar() {
    var body = $('.navigation-bar__body');
    if (!body.length) return;
    var actions = body.find('.navigation-bar__item').map(function () { return $(this).attr('data-action') || ''; }).get();
    var hidden = !$('.navigation-bar').is(':visible');
    var ours = body.find('[data-action^="lxm_"]');
    if (foreignBar(actions, hidden) || (window.lampa_settings && window.lampa_settings.iptv)) {
      // not ours to change, also when the other plugin came after ours went in (navigation_bar.js waits for the menu)
      ours.remove();
      document.body.classList.remove('lxm-bar', 'lxm-noback');
      return;
    }
    shotsTab(body);
    if (ours.length) return;
    if (!body[0].lxm) {
      body[0].lxm = true;
      new MutationObserver(bar).observe(body[0], { childList: true }); // the bar's own items only
    }
    // Lampa's own bar, with its search and settings: the head need not repeat them
    if (body.find('[data-action="search"]').length && body.find('[data-action="settings"]').length) document.body.classList.add('lxm-bar');
    if (document.body.classList.contains('platform--android') && Lampa.Maker && Lampa.Router && Lampa.Timeline.filename) { // История is built of Lampa 3's parts
      var history = tab('lxm_history', ICON_HISTORY, Lampa.Lang.translate('menu_history'), openHistory);
      var search = body.find('[data-action="search"]');
      if (search.length) history.insertAfter(search);
      else body.append(history);
      document.body.classList.add('lxm-noback');
    }
  }

  // A phone starts without Lampa's glass style (the owner's call, 2026-12-15: its blur redraws with snow on every frame,
  // about -39% GPU measured): once, so Settings → Interface can turn it back on
  function glassOffOnce() {
    if (Lampa.Storage.get('lxm_glass_off', false)) return;
    Lampa.Storage.set('lxm_glass_off', true);
    Lampa.Storage.set('glass_style', false);
    document.body.classList.remove('glass--style', 'glass--style-opacity--easy', 'glass--style-opacity--medium', 'glass--style-opacity--blacked');
  }

  // ---- Settings → Interface in an order that makes sense (the owner's call, 2026-12-15) ----
  // Plugins add their params where they load; on opening, the same elements are put in groups. Only order and group
  // titles change; a param this list doesn't know (another plugin's) keeps its own title, under the groups
  var IFACE = [
    ['', ['interface_size', 'light_version', 'lx_mobile_ui']],
    ['Содержимое', ['lx_history_days', 'lx_no_animation', 'lx_collections_source', 'rus_movie_view', 'rus_movie_main']],
    ['Карточка', ['card_interfice_poster', 'card_interfice_cover', 'card_interfice_reactions', 'buttons_editor_enabled']],
    ['Тема оформления', ['lampa_theme_enabled', 'lampa_theme_preset', 'lampa_theme_poster', 'lampa_theme_billboard', 'lampa_theme_ground']],
    ['Фон', ['background', 'background_type', 'black_style']],
    ['Стекло', ['glass_style', 'glass_opacity']],
    ['Эффекты оформления', ['lampa_theme_fx_shadow', 'lampa_theme_fx_blur', 'lampa_theme_fx_bg', 'lampa_theme_fx_radius', 'lampa_theme_fx_mask']],
    ['Снег и гирлянда', ['snowfx_enabled', 'snowfx_settle', 'snowfx_quality', 'garlandfx_enabled', 'garlandfx_quality']],
    ['Быстродействие', ['animation', 'advanced_animation', 'mask', 'scroll_type', 'lampa_theme_fast', 'lampa_theme_q_shadow']]
  ];
  function sortInterface(body) {
    var first = $(body).find('.settings-param[data-name]').first();
    if (!first.length) return;
    var box = first.parent();
    var kids = box.children().toArray();
    var byName = {};
    kids.forEach(function (el) { if (el.dataset && el.dataset.name) byName[el.dataset.name] = el; });
    var mine = {};
    IFACE.forEach(function (g) { g[1].forEach(function (n) { mine[n] = true; }); });
    // a title is ours to replace when the param after it is one of ours
    var rest = [], lead = [];
    $(kids).filter('.lxm-other').remove();
    kids = kids.filter(function (el) { return !$(el).hasClass('lxm-other'); });
    kids.forEach(function (el, i) {
      var name = el.dataset && el.dataset.name;
      if (name && mine[name]) return;
      if (!name && $(el).hasClass('settings-param-title')) {
        var next = kids[i + 1];
        if (next && next.dataset && mine[next.dataset.name]) return $(el).remove();
      }
      // what comes before the first of ours (the language) stays on top
      (kids.indexOf(first[0]) > i ? lead : rest).push(el);
    });
    var out = lead.slice();
    IFACE.forEach(function (g) {
      var els = g[1].map(function (n) { return byName[n]; }).filter(Boolean);
      if (!els.length) return;
      if (g[0]) out.push($('<div class="settings-param-title"><span></span></div>').find('span').text(T(g[0])).end()[0]);
      out = out.concat(els);
    });
    if (rest.length && !$(rest[0]).hasClass('settings-param-title')) out.push($('<div class="settings-param-title lxm-other"><span>' + T('Другое') + '</span></div>')[0]);
    box.append(out.concat(rest));
  }

  // ---- the menu's order, once (the owner's call, 2026-12-16): what to watch, what's new, the user's own, tools ----
  // By data-action (any language); plugins' items without one by their title. Lampa keeps the order by title in menu_sort
  // and the user's Edit wins afterwards
  var MENU = [
    'main', 'movie', 'tv', 'lx_shows', 'cartoon', 'anime', 'YummyAnime', 'lx_rus', // what to watch
    'Shots', 'feed', 'relise', 'lx_collections', 'timetable', // what's new
    'favorite', 'history', 'subscribes', 'mytorrents', // the user's own
    'catalog', 'filter', 'myperson', 'Спорт', 'achievements' // tools and the rest
  ];
  function menuOnce() {
    if (Lampa.Storage.get('lxm_menu_v1', false)) return;
    var list = $('.menu .menu__list').first();
    var items = list.children('.menu__item').toArray();
    if (items.length < 10) return; // the menu isn't built yet
    var key = function (el) { return el.dataset.action || $(el).find('.menu__text').text().trim(); };
    var rank = function (el) { var i = MENU.indexOf(key(el)); return i < 0 ? MENU.length : i; };
    var sorted = items.map(function (el, i) { return { el: el, r: rank(el), i: i }; })
      .sort(function (a, b) { return a.r - b.r || a.i - b.i; }).map(function (x) { return x.el; });
    list.append(sorted);
    Lampa.Storage.set('menu_sort', sorted.map(function (el) { return $(el).find('.menu__text').text().trim(); }));
    Lampa.Storage.set('lxm_menu_v1', true);
  }

  // ---- LampaX Mobile (its bridge): its own Settings section with the version and «Проверить обновление»; Lampa's
  // «Информация» (the web app's version and links) goes from the menu (the owner's call, 2026-12-16) ----
  function appSection() {
    if (!(window.AndroidJS && AndroidJS.checkUpdate && AndroidJS.appVersion) || window.lxm_app_section) return;
    window.lxm_app_section = true;
    var version = '';
    try { version = (AndroidJS.appVersion() + '').replace(/-\d+$/, ''); } catch (e) {} // Lampa's form: name-code
    Lampa.SettingsApi.addComponent({
      component: 'lxm_app',
      name: 'LampaX Mobile',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M11 18h2"/></svg>'
    });
    Lampa.SettingsApi.addParam({
      component: 'lxm_app',
      param: { name: 'lxm_app_update', type: 'button' },
      field: { name: T('Проверить обновление'), description: T('Версия ') + version },
      onChange: function () { AndroidJS.checkUpdate(); }
    });
    document.body.classList.add('lxm-app');
  }

  function apply() {
    var on = enabled();
    document.body.classList.toggle('lxm', on);
    if (!on) return;
    glassOffOnce();
    appSection();
    // plugins add their menu items as they load
    setTimeout(menuOnce, 3000);
    bar();
    rows();
    film();
  }

  function start() {
    var style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    // Lampa's own events, no observer on the page: a row as it is built and shown, a film page when it is complete
    if (Lampa.Settings && Lampa.Settings.listener) Lampa.Settings.listener.follow('open', function (e) {
      if (e.name !== 'interface' || !document.body.classList.contains('lxm')) return;
      var sort = function () { try { sortInterface(e.body); } catch (err) {} };
      // again after the plugins that move their own params once the page is open (rus.js)
      sort();
      setTimeout(sort, 50);
      setTimeout(sort, 400);
    });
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
    Lampa.Component.add('lxm_history', historyScreen);
    var plain = Lampa.Favorite.historyActivity, call = Lampa.Router && Lampa.Router.call;
    if (plain && call) Lampa.Favorite.historyActivity = function () {
      return daysOn() ? { url: '', component: 'lxm_history', title: Lampa.Lang.translate('menu_history'), page: 1 } : plain.apply(this, arguments);
    };
    // the menu hands that screen to Router.call('favorite', screen), which would open its own list
    if (call) Lampa.Router.call = function (name, data) {
      if (name === 'favorite' && data && data.component === 'lxm_history') return Lampa.Activity.push(data);
      return call.apply(this, arguments);
    };
    Lampa.SettingsApi.addParam({
      component: 'interface',
      param: { name: DAYS, type: 'trigger', default: true },
      field: { name: T('История по дням'), description: T('Плитки постеров по дням: Сегодня, Вчера, дата; серия и сколько осталось. Выключено: список Lampa') }
    });
    Lampa.Favorite.listener.follow('add', logPlay); // a title's first play
    Lampa.Favorite.listener.follow('added', logPlay); // and each later one
    Lampa.SettingsApi.addParam({
      component: 'interface',
      param: { name: SHOTS, type: 'trigger', default: true },
      field: { name: 'Shots', description: T('Короткие видео CUB: пункт меню, ряд на главной и вкладка на телефоне, при любом языке интерфейса') },
      onChange: function () { try { location.reload(); } catch (e) {} }
    });
    shotsSetup();
    // the Shots item comes when its plugin starts (app ready): the tab follows it
    var looks = 0, look = setInterval(function () { var b = $('.navigation-bar__body'); if (b.length) shotsTab(b); if (++looks >= 15) clearInterval(look); }, 2000);
    Lampa.SettingsApi.addParam({
      component: 'interface',
      param: { name: KEY, type: 'trigger', default: true },
      field: { name: T('Мобильный интерфейс'), description: T('На телефоне: ряды сеткой с «Ещё», «Начать просмотр» вместо «Смотреть онлайн/торрент», Shots и История (по дням, с закладками) в нижней панели, без повторов в шапке') },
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

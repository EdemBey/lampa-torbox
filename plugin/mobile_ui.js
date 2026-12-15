// LampaX Mobile's phone layout (the owner's mockup v4, 2026-12-15): on a phone only (Lampa's body.true--mobile: a touch
// screen that is not a TV or a desktop), never on a computer or a TV. The page title without the source, chips under it
// (Сериалы, Фильмы, Шоу, Категории ▾), each row a grid of six posters (four episodes) with «Ещё» at its end instead of a
// sideways scroll, and a bottom bar Главная / Shots / Поиск / Моё. «Категории ▾» is a bottom sheet of every other menu item
// (plugins' too, the user's hidden ones left out) and Settings, in groups. The title row collapses on scroll (the chips stay),
// the second-level screens (a film, an item from «Категории») have a back arrow and no chips, and a film page has one amber
// «Смотреть» button with labelled tiles under it. Settings → Interface → «Мобильный интерфейс» turns it all off.
(function () {
  'use strict';

  if (window.lx_mobile_ui) return;
  window.lx_mobile_ui = true;

  var KEY = 'lx_mobile_ui';
  var ON = 'lxm';

  // @module mobile-core
  // The menu items «Категории ▾» lists: all but the ones the chips and the bar already are, and the hidden ones; plugins'
  // items often have no data-action (YummyAnime, Русское): those are listed by their title
  var OWN = ['main', 'tv', 'movie', 'lx_shows', 'search', 'favorite', 'settings', 'about', 'console', 'edit'];
  var OWN_TITLES = ['Shots']; // the bottom bar's tab
  function categories(items, hidden) {
    return items.filter(function (it) {
      return it.title && OWN.indexOf(it.action || '') < 0 && OWN_TITLES.indexOf(it.title) < 0 && hidden.indexOf(it.title) < 0 && !it.hidden;
    });
  }
  // the sheet's groups: sections (the default), what is mine, services; empty groups left out
  var MINE_A = ['history', 'subscribes', 'timetable', 'achievements', 'bookmarks'];
  var MINE_T = /^(История|Подписки|Расписание|Достижения|Закладки|Избранное|History|Subscriptions|Timetable|Achievements|Bookmarks|Favorites?)$/i;
  var SERV_A = ['mytorrents', 'torrents', 'settings'];
  var SERV_T = /^(Торренты|Настройки|Расширения|Плагины|Torrents|Settings|Extensions|Plugins)$/i;
  function groupOf(it) {
    var a = it.action || '', t = it.title || '';
    if (SERV_A.indexOf(a) >= 0 || SERV_T.test(t)) return 'services';
    if (MINE_A.indexOf(a) >= 0 || MINE_T.test(t)) return 'mine';
    return 'sections';
  }
  function grouped(list) {
    var g = { sections: [], mine: [], services: [] };
    list.forEach(function (it) { g[groupOf(it)].push(it); });
    return ['sections', 'mine', 'services'].filter(function (k) { return g[k].length; }).map(function (k) { return { key: k, items: g[k] }; });
  }

  // Lampa's title is «Главная - TMDB»: the page's name alone
  function pageTitle(t) {
    var s = String(t || '');
    var i = s.lastIndexOf(' - ');
    return i > 0 ? s.slice(0, i) : s;
  }
  // @end mobile-core

  var CSS = [
    'body.lxm{--lxm-g:16px;--lxm-r:12px;--lxm-sk:#16181c;--lxm-sk2:#22252b;--lxm-title:52px}',
    'body.lxm .lxm-chip,body.lxm .lxm-more,body.lxm .card,body.lxm .navigation-bar__item,.lxm-sheet__it,.lxm-sheet__x{-webkit-tap-highlight-color:transparent}',
    // the head: a title row over the chips; the side menu's button, logo, clock and the rarer actions go. The title row slides away on scroll down, the chips stay
    'body.lxm .head__menu-icon,body.lxm .head__logo-icon,body.lxm .head__time,body.lxm .head__markers,body.lxm .head__backward{display:none!important}',
    'body.lxm .head__actions>.head__action{display:none!important}',
    'body.lxm .head__actions>.notice--icon,body.lxm .head__actions>.open--broadcast[style*="block"]{display:-webkit-box!important;display:-webkit-flex!important;display:flex!important;width:48px;height:48px;margin:0;-webkit-box-pack:center;-webkit-justify-content:center;justify-content:center;-webkit-box-align:center;-webkit-align-items:center;align-items:center}',
    'body.lxm .head{background:rgba(9,10,13,.94);-webkit-backdrop-filter:blur(1em);backdrop-filter:blur(1em);padding-top:env(safe-area-inset-top,0px);padding-left:env(safe-area-inset-left,0px);padding-right:env(safe-area-inset-right,0px);-webkit-transition:-webkit-transform .22s ease;transition:transform .22s ease}',
    'body.lxm .head:after{display:none}',
    'body.lxm .head__body{box-sizing:border-box;height:var(--lxm-title);min-height:var(--lxm-title);padding-top:8px}',
    'body.lxm .head__title{font-size:1.9em;font-weight:800;letter-spacing:-.01em;margin-left:0;min-width:0;max-width:calc(100% - 8em);overflow:hidden;white-space:nowrap;text-overflow:ellipsis;-webkit-transition:opacity .15s;transition:opacity .15s}',
    'body.lxm .head__actions{-webkit-transition:opacity .15s;transition:opacity .15s}',
    'body.lxm.lxm-collapsed .head{-webkit-transform:translateY(calc(-1 * var(--lxm-title) + 8px));transform:translateY(calc(-1 * var(--lxm-title) + 8px));box-shadow:0 .5em 1.2em rgba(0,0,0,.5)}',
    'body.lxm.lxm-collapsed .head__title,body.lxm.lxm-collapsed .head__actions{opacity:0}',
    // chips: a 40px pill with an invisible ring that makes the touch area 48px; the selected one white and bold (no mark, the row does not jump)
    'body.lxm .lxm-chips{display:-webkit-box;display:-webkit-flex;display:flex;-webkit-flex-wrap:wrap;flex-wrap:wrap;gap:8px;padding:.2em var(--lxm-g) .9em}',
    'body.lxm .lxm-chip{position:relative;min-height:40px;padding:0 1.1em;display:-webkit-inline-box;display:-webkit-inline-flex;display:inline-flex;-webkit-box-align:center;-webkit-align-items:center;align-items:center;border-radius:2em;font-size:1.1em;font-weight:500;color:rgba(255,255,255,.9);background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.22);-webkit-transition:background-color .12s,color .12s,-webkit-transform .12s,transform .12s;transition:background-color .12s,color .12s,-webkit-transform .12s,transform .12s}',
    'body.lxm .lxm-chip::after{content:"";position:absolute;top:-4px;bottom:-4px;left:-3px;right:-3px}',
    'body.lxm .lxm-chip.on{background:#fff;color:#000;border-color:#fff;font-weight:700}',
    'body.lxm .lxm-chip[data-chip=cats]{border-color:rgba(255,176,32,.55);color:#ffb020;background:rgba(255,176,32,.1)}',
    'body.lxm .lxm-chip[data-chip=cats].open{background:#ffb020;color:#000;border-color:#ffb020}',
    'body.lxm .lxm-chip:active{background:rgba(255,255,255,.2);-webkit-transform:scale(.96);transform:scale(.96)}',
    'body.lxm .lxm-chip.on:active{background:#e6e6e6}',
    // the content starts under the head (--lxm-top is the head's height, set by the plugin); the bottom clears the bar
    'body.lxm .wrap__content{padding-top:var(--lxm-top,42px)!important;-webkit-transition:padding-top .22s ease;transition:padding-top .22s ease}',
    'body.lxm.lxm-collapsed .wrap__content{padding-top:calc(var(--lxm-top,42px) - var(--lxm-title) + 8px)!important}',
    'body.lxm .scroll--mask>.scroll__content{padding-bottom:calc(11em + env(safe-area-inset-bottom,0px))}',
    // second-level screens (a film, an item from «Категории»): a back arrow, no chips, the head clear over the backdrop
    'body.lxm.lxm-sub .lxm-chips{display:none}',
    'body.lxm.lxm-sub .head{background:-webkit-linear-gradient(top,rgba(7,8,12,.85),rgba(7,8,12,0));background:linear-gradient(180deg,rgba(7,8,12,.85),rgba(7,8,12,0));-webkit-backdrop-filter:none;backdrop-filter:none}',
    'body.lxm.lxm-sub.lxm-collapsed .head{-webkit-transform:none;transform:none;box-shadow:none}',
    'body.lxm.lxm-sub.lxm-collapsed .head__title,body.lxm.lxm-sub.lxm-collapsed .head__actions{opacity:1}',
    'body.lxm .lxm-back{display:none;width:48px;height:48px;margin:0 0 0 -.4em;-webkit-flex:none;flex:none;-webkit-box-align:center;-webkit-align-items:center;align-items:center;-webkit-box-pack:center;-webkit-justify-content:center;justify-content:center;color:#fff}',
    'body.lxm .lxm-back svg{width:26px;height:26px;padding:7px;box-sizing:content-box;border-radius:50%;background:rgba(7,8,12,.55);border:1px solid rgba(255,255,255,.14)}',
    'body.lxm.lxm-sub .lxm-back{display:-webkit-box;display:-webkit-flex;display:flex}',
    'body.lxm.lxm-sub .head__title{margin-left:.2em}',
    // rows: a grid on one 16px edge, no sideways scroll; six posters (four episodes), «Ещё» under them
    'body.lxm .items-line .scroll--horizontal{overflow:visible!important}',
    'body.lxm .items-line .scroll--horizontal .scroll__content{overflow:visible!important;-webkit-transform:none!important;transform:none!important;padding:0 var(--lxm-g)!important}',
    'body.lxm .items-line .scroll--horizontal .scroll__body{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px 10px;-webkit-transform:none!important;transform:none!important;padding:0!important;width:auto!important}',
    'body.lxm .items-line .scroll--horizontal .scroll__body>*{width:auto!important;margin:0!important;-webkit-flex:none;flex:none}',
    'body.lxm .items-line .scroll--horizontal .scroll__body>*:nth-child(n+7){display:none!important}',
    'body.lxm .items-line .scroll--horizontal .scroll__body.lxm-wide{grid-template-columns:repeat(2,minmax(0,1fr))}',
    'body.lxm .items-line .scroll--horizontal .scroll__body.lxm-wide>*:nth-child(n+5){display:none!important}',
    'body.lxm .items-line .card .card__view{width:100%!important}',
    // a card's title: two lines with «…»; a row's title: one line
    'body.lxm .items-line .card .card__title{white-space:normal;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;line-clamp:2;overflow:hidden;text-overflow:ellipsis;line-height:1.25;text-wrap:pretty}',
    'body.lxm .items-line .card.focus{-webkit-transform:none;transform:none}',
    'body.lxm .items-line__head{padding:0 var(--lxm-g);gap:.8em;margin-bottom:1.1em}',
    'body.lxm .items-line__title{min-width:0;line-height:1.2}',
    'body.lxm .items-line__title.lxm-ttl{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    'body.lxm .items-line__head .items-line__more{display:none}',
    'body.lxm .lxm-more{display:-webkit-box;display:-webkit-flex;display:flex;-webkit-box-pack:center;-webkit-justify-content:center;justify-content:center;-webkit-box-align:center;-webkit-align-items:center;align-items:center;min-height:48px;margin:6px var(--lxm-g) 0;border-radius:var(--lxm-r);font-weight:600;font-size:1.1em;color:#fff;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.18);-webkit-transition:background .12s,-webkit-transform .12s,transform .12s;transition:background .12s,-webkit-transform .12s,transform .12s}',
    'body.lxm .lxm-more:active{background:rgba(255,255,255,.16);-webkit-transform:scale(.985);transform:scale(.985)}',
    // one radius for posters and «Ещё»; a hairline so a pale poster does not bleed into the graphite
    'body.lxm .card__view,body.lxm .card__img{border-radius:var(--lxm-r)}',
    'body.lxm .card__view{box-shadow:0 8px 18px -8px rgba(0,0,0,.7)}',
    'body.lxm .card__view::before{content:"";position:absolute;top:0;left:0;right:0;bottom:0;border-radius:var(--lxm-r);box-shadow:inset 0 0 0 1px rgba(255,255,255,.08);pointer-events:none;z-index:2}',
    // badges: the rating (bottom right) and the quality (top left) never meet; the status icons go top right
    'body.lxm .card__icons{top:.6em;left:auto;right:.6em;-webkit-box-pack:end;justify-content:flex-end}',
    'body.lxm .card__quality{top:.6em!important;bottom:auto!important;left:.6em!important;max-width:55%!important}',
    'body.lxm .card__quality div{font-size:1em!important;font-style:normal!important;font-weight:800!important;border-radius:6px!important;padding:.15em .5em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    'body.lxm .card__vote,body.lxm .card__shiki{max-width:calc(100% - 1.2em);white-space:nowrap}',
    'body.lxm .card__age{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    'body.lxm .card__age .card--season-progress::before,body.lxm .card__age .card--season-complete::before{margin-right:.3em}',
    'body.lxm .card__age .card--season-progress,body.lxm .card__age .card--season-complete{position:static!important;display:inline-block;margin-left:.45em}',
    'body.lxm .card{-webkit-transition:-webkit-transform .12s,transform .12s}',
    'body.lxm .items-line .card:active{-webkit-transform:scale(.96);transform:scale(.96)}',
    'body.lxm .items-line .card:active .card__view{box-shadow:0 3px 8px -4px rgba(0,0,0,.8)}',
    // skeletons: a poster still loading is a shimmering block, the picture fades in
    '@-webkit-keyframes lxm-sh{to{background-position:-200% 0}}',
    '@keyframes lxm-sh{to{background-position:-200% 0}}',
    'body.lxm .card__img{background-color:var(--lxm-sk);opacity:1;-webkit-transition:opacity .3s;transition:opacity .3s}',
    'body.lxm .card:not(.card--loaded) .card__img{opacity:0}',
    'body.lxm .card:not(.card--loaded) .card__view{background:-webkit-linear-gradient(100deg,var(--lxm-sk) 30%,var(--lxm-sk2) 50%,var(--lxm-sk) 70%) 0 0/200% 100%;background:linear-gradient(100deg,var(--lxm-sk) 30%,var(--lxm-sk2) 50%,var(--lxm-sk) 70%) 0 0/200% 100%;-webkit-animation:lxm-sh 1.3s linear infinite;animation:lxm-sh 1.3s linear infinite}',
    'body.lxm .card:not(.card--loaded) .card__vote,body.lxm .card:not(.card--loaded) .card__quality,body.lxm .card:not(.card--loaded) .card__icons{display:none}',
    'body.lxm .items-line .card:not(.card--loaded) .card__title,body.lxm .card:not(.card--loaded) .card__age{color:transparent;text-shadow:none;background:var(--lxm-sk);border-radius:6px;width:75%;height:1.1em}',
    'body.lxm .card:not(.card--loaded) .card__age{width:40%;margin-top:.7em}',
    'body.lxm .card__img-broken{top:0;left:0;right:0;bottom:0;padding:0 .8em;border-radius:var(--lxm-r);background:var(--lxm-sk);color:rgba(255,255,255,.5);font-size:.95em;word-break:normal;-webkit-box-pack:center;justify-content:center;text-align:center}',
    // empty and error rows: quiet, one size
    'body.lxm .empty{padding:2.5em var(--lxm-g);min-height:40vh}',
    'body.lxm .empty__img{height:9em;margin-bottom:1.6em;opacity:.7}',
    'body.lxm .empty__title{font-size:1.7em;font-weight:700}',
    'body.lxm .empty__descr{font-size:1.2em;color:rgba(255,255,255,.6);margin-top:.6em}',
    'body.lxm .items-line .empty{min-height:0;padding:1.5em var(--lxm-g)}',
    'body.lxm .items-line .empty__img{display:none}',
    // the bottom bar: a floating capsule, each item a quarter of its width and 56px high, 12px label, the screen shown amber on a plate and bold
    'body.lxm .navigation-bar{padding-left:max(1.5em,env(safe-area-inset-left,0px));padding-right:max(1.5em,env(safe-area-inset-right,0px));padding-bottom:max(2em,env(safe-area-inset-bottom,0px))}',
    'body.lxm .navigation-bar__body{border-radius:20px;border:1px solid rgba(255,255,255,.07);box-shadow:0 10px 28px rgba(0,0,0,.55)}',
    'body.lxm .navigation-bar__item[data-action="back"],body.lxm .navigation-bar__item[data-action="settings"]{display:none!important}',
    'body.lxm .navigation-bar__item{display:-webkit-box;display:-webkit-flex;display:flex;-webkit-box-orient:vertical;-webkit-flex-direction:column;flex-direction:column;-webkit-box-align:center;-webkit-align-items:center;align-items:center;-webkit-box-pack:center;-webkit-justify-content:center;justify-content:center;text-align:center;-webkit-box-flex:1;-webkit-flex:1 1 0;flex:1 1 0;min-height:56px;min-width:48px;padding:4px 0;border-radius:14px;color:rgba(255,255,255,.85);-webkit-transition:opacity .12s,background-color .12s,-webkit-transform .12s,transform .12s;transition:opacity .12s,background-color .12s,-webkit-transform .12s,transform .12s}',
    'body.lxm .navigation-bar__icon,body.lxm .navigation-bar__icon svg{width:28px;height:28px}',
    'body.lxm .navigation-bar__icon{margin-bottom:2px}',
    'body.lxm .navigation-bar__label{font-size:12px;font-weight:500}',
    'body.lxm .navigation-bar__item:active{opacity:.55;-webkit-transform:scale(.94);transform:scale(.94)}',
    'body.lxm .navigation-bar__item.lxm-on{color:#ffb020;background:rgba(255,176,32,.16)}',
    'body.lxm .navigation-bar__item.lxm-on .navigation-bar__label{font-weight:800}',
    // decorations: the garland hangs above the title and goes with it, the snow is cut off over the head and the bar
    'body.lxm #lampa-garland-canvas-root,body.lxm #lampa-garland-root{-webkit-transform:translateY(-46px);transform:translateY(-46px);-webkit-transition:opacity .2s;transition:opacity .2s}',
    'body.lxm.lxm-collapsed #lampa-garland-canvas-root,body.lxm.lxm-collapsed #lampa-garland-root,body.lxm.lxm-sub #lampa-garland-canvas-root,body.lxm.lxm-sub #lampa-garland-root{opacity:0!important}',
    'body.lxm #snowfx_fall,body.lxm #snowfx_acc{-webkit-mask-image:-webkit-linear-gradient(top,transparent var(--lxm-top,84px),#000 calc(var(--lxm-top,84px) + 30px),#000 calc(100% - 110px),transparent calc(100% - 90px));mask-image:linear-gradient(180deg,transparent var(--lxm-top,84px),#000 calc(var(--lxm-top,84px) + 30px),#000 calc(100% - 110px),transparent calc(100% - 90px))}',
    'body.lxm.lxm-sheet-on #snowfx_fall,body.lxm.lxm-sheet-on #snowfx_acc,body.lxm.lxm-sheet-on #lampa-garland-canvas-root,body.lxm.lxm-sheet-on #lampa-garland-root{opacity:0!important}',
    // landscape: one head row (title, chips) that stops before the right rail; no collapse, there is no room to win
    'body.lxm.orientation--landscape .items-line .scroll--horizontal .scroll__body{grid-template-columns:repeat(6,minmax(0,1fr))}',
    'body.lxm.orientation--landscape .items-line .scroll--horizontal .scroll__body.lxm-wide{grid-template-columns:repeat(4,minmax(0,1fr))}',
    'body.lxm.orientation--landscape .head{display:-webkit-box;display:-webkit-flex;display:flex;-webkit-box-align:center;-webkit-align-items:center;align-items:center;-webkit-flex-wrap:nowrap;flex-wrap:nowrap;right:7.1em;width:auto}',
    'body.lxm.orientation--landscape .head__body{-webkit-box-flex:0;-webkit-flex:0 0 auto;flex:0 0 auto;width:auto;height:auto;min-height:0;padding-top:0}',
    'body.lxm.orientation--landscape .head__title{max-width:14em}',
    'body.lxm.orientation--landscape .head__actions{position:absolute;right:.8em;top:50%;-webkit-transform:translateY(-50%);transform:translateY(-50%)}',
    'body.lxm.orientation--landscape .lxm-chips{-webkit-flex-wrap:nowrap;flex-wrap:nowrap;-webkit-box-flex:1;-webkit-flex:1 1 auto;flex:1 1 auto;padding:.5em 3.5em .5em 1em}',
    'body.lxm.orientation--landscape.lxm-collapsed .head{-webkit-transform:none;transform:none}',
    'body.lxm.orientation--landscape.lxm-collapsed .head__title,body.lxm.orientation--landscape.lxm-collapsed .head__actions{opacity:1}',
    'body.lxm.orientation--landscape .navigation-bar__body{padding:.8em}',
    'body.lxm.orientation--landscape .navigation-bar__item{min-height:48px;margin:1px 0}',
    'body.lxm.orientation--landscape .navigation-bar__icon,body.lxm.orientation--landscape .navigation-bar__icon svg{width:22px;height:22px;margin-bottom:0}',
    // narrow phones (360): four chips still fit one line
    '@media (max-width:370px){body.lxm .lxm-chip{padding:0 .8em;font-size:.95em}body.lxm .lxm-chips{gap:6px}}',
    // the film page: ONE amber «Смотреть» (online_mod's resume button), labelled tiles under it. The buttons are moved out of the
    // button-order plugin's row (its inline display:flex!important cannot be overridden) into our own grid; the row stays, hidden, in a wrapper
    '.lxm-hidebtns{display:none!important}',
    'body.lxm .lxm-acts{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px 6px;margin:14px 0 0;padding:0}',
    'body.lxm .lxm-acts .full-start__button{display:-webkit-box!important;display:-webkit-flex!important;display:flex!important;-webkit-box-orient:vertical;-webkit-flex-direction:column;flex-direction:column;-webkit-box-align:center;-webkit-align-items:center;align-items:center;-webkit-box-pack:center;-webkit-justify-content:center;justify-content:center;gap:4px;box-sizing:border-box;width:auto!important;height:auto!important;min-height:60px;min-width:0;margin:0!important;padding:6px 2px!important;border-radius:14px!important;border:0!important;font-size:11.5px!important;font-weight:500;line-height:1.15;text-align:center;background:rgba(255,255,255,.08)!important;color:#fff}',
    'body.lxm .lxm-acts .full-start__button:active{background:rgba(255,255,255,.18)!important;-webkit-transform:scale(.97);transform:scale(.97)}',
    'body.lxm .lxm-acts .full-start__button.hide{display:none!important}',
    'body.lxm .lxm-acts .full-start__button>svg{width:24px!important;height:24px!important;margin:0!important;-webkit-flex:none;flex:none}',
    'body.lxm .lxm-acts .full-start__button>span,body.lxm .lxm-acts .full-start__button .text-wrapper{display:block!important;opacity:1!important;margin:0!important;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    'body.lxm .lxm-acts .lxm-acts__main{grid-column:1/-1;-webkit-box-orient:horizontal!important;-webkit-flex-direction:row!important;flex-direction:row!important;gap:10px;min-height:56px!important;font-size:18px!important;font-weight:800;background:#ffb020!important;color:#241700!important;box-shadow:0 .3em 1em rgba(255,176,32,.25)}',
    'body.lxm .lxm-acts .view--online_mod_episodes{grid-column:span 2}',
    'body.lxm .lxm-acts .lxm-acts__main:active{background:#e89a10!important}',
    'body.lxm .lxm-acts .lxm-acts__main>svg{width:26px!important;height:26px!important}',
    'body.lxm .lxm-acts .lxm-acts__main svg path{fill:#241700!important}',
    'body.lxm .lxm-acts .lxm-acts__main i{display:none!important}',
    'body.lxm .lxm-acts .lxm-acts__main .online-mod-resume-label{display:block!important;font-size:inherit}',
    // film page proper: a short backdrop, one muted meta line, ratings in a row, readable description
    'body.lxm .full-start-new__left{height:22vh!important;overflow:hidden!important}',
    'body.lxm .full-start-new__left .full-start-new__poster{padding-bottom:0!important;height:100%!important}',
    'body.lxm .full-start-new__left .full-start-new__img{width:100%!important;height:100%!important;object-fit:cover;object-position:center 25%}',
    'body.lxm .full-start-new__right{display:-webkit-box!important;display:-webkit-flex!important;display:flex!important;-webkit-box-orient:vertical;-webkit-flex-direction:column;flex-direction:column;margin-top:-7vh!important;padding-top:0!important;background:-webkit-linear-gradient(top,rgba(14,15,19,0) 0,rgba(14,15,19,.82) 7vh,rgba(14,15,19,.9) 100%)!important;background:linear-gradient(rgba(14,15,19,0) 0,rgba(14,15,19,.82) 7vh,rgba(14,15,19,.9) 100%)!important}',
    'body.lxm .full-start-new__title{-webkit-box-ordinal-group:2;order:1;font-size:2.2em!important;line-height:1.12!important;-webkit-line-clamp:2!important;margin:0 0 .15em!important}',
    'body.lxm .full-start-new__head{-webkit-box-ordinal-group:3;order:2;font-size:.95em;opacity:.7;margin:0 0 .5em!important}',
    'body.lxm .full-start-new__rate-line{-webkit-box-ordinal-group:4;order:3;-webkit-flex-wrap:wrap!important;flex-wrap:wrap!important;gap:.35em .55em!important;margin:0 0 .5em!important;padding:0!important;font-size:1em!important}',
    'body.lxm .full-start-new__rate-line>*{margin:0!important}',
    'body.lxm .full-start-new__rate-line .full-start__rate{display:-webkit-box!important;display:-webkit-flex!important;display:flex!important;-webkit-flex-direction:row-reverse;flex-direction:row-reverse;-webkit-box-align:center;-webkit-align-items:center;align-items:center;gap:.3em;background:none!important;border:0!important;box-shadow:none!important;padding:0!important;font-size:1em;font-weight:700}',
    'body.lxm .full-start-new__rate-line .full-start__rate>div{margin:0!important;padding:0!important;background:none!important}',
    'body.lxm .full-start-new__rate-line .full-start__rate svg,body.lxm .full-start-new__rate-line .full-start__rate img{width:1.25em!important;height:1.25em!important}',
    'body.lxm .full-start-new__rate-line .full-start__pg,body.lxm .full-start-new__rate-line .full-start__status{font-size:.8em!important;padding:.1em .5em!important;border-radius:.4em;opacity:.85}',
    'body.lxm .full-start-new__rate-line .full-start__rate[style*="display: none"]{display:none!important}',
    'body.lxm .full-start-new__details{-webkit-box-ordinal-group:5;order:4;margin:0 0 .4em!important;min-height:0!important;font-size:1em!important;opacity:.85}',
    'body.lxm .full-start-new__details>*{margin:.15em .4em .15em 0!important}',
    'body.lxm .full-start-new__tagline{-webkit-box-ordinal-group:6;order:5;font-size:.95em!important;opacity:.6;margin:0 0 .2em!important;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}',
    'body.lxm .lxm-hidebtns,body.lxm .full-start-new__buttons{-webkit-box-ordinal-group:7;order:6}',
    'body.lxm .lxm-acts{-webkit-box-ordinal-group:7;order:6}',
    'body.lxm .full-start-new__reactions{-webkit-box-ordinal-group:10;order:9;min-height:0!important;margin:.7em 0 0!important;font-size:.8em;opacity:.55}',
    'body.lxm .full-start-new__reactions>div{padding:.2em!important}',
    'body.lxm .full-descr__text{font-size:1.08em!important;line-height:1.6!important;color:rgba(255,255,255,.88)}',
    // «Где смотреть»: a short hero, voice rows with an amber play disc, failed sources shrunk
    'body.lxm .online-mod-variants--phone .online-mod-variants__hero{padding:3.2em 1.1em .5em!important}',
    'body.lxm .online-mod-variants--phone .online-mod-variants__title{font-size:1.35em!important;margin:.1em 0 .25em!important}',
    'body.lxm .online-mod-variants--phone .online-mod-variants__series{display:none}',
    'body.lxm .online-mod-variants--phone .online-mod-variants__where{font-size:1.5em!important}',
    'body.lxm .online-mod-variants--phone .online-mod-variants__src{min-height:48px!important;padding:0 1.1em!important}',
    'body.lxm .online-mod-variants--phone .online-mod-variants__utils{margin:0 0 .5em!important}',
    'body.lxm .online-mod-variants--phone .online-mod-variants__util{min-height:48px!important;background:transparent!important;box-shadow:inset 0 0 0 1px rgba(255,255,255,.28)}',
    'body.lxm .online-mod-variants--phone .online-mod-variants__vrow{margin-bottom:.5em!important;background:rgba(255,255,255,.07)!important}',
    'body.lxm .online-mod-variants--phone .online-mod-variants__vmain{min-height:4.4em!important}',
    'body.lxm .online-mod-variants--phone .online-mod-variants__vplay{width:2.9em!important;height:2.9em!important;background:rgba(255,176,32,.2)!important;color:#ffb020}',
    'body.lxm .online-mod-variants--phone .online-mod-variants__vplay:before{left:1.1em!important;top:1em!important}',
    'body.lxm .online-mod-variants--phone .online-mod-variants__vname{font-size:1.25em!important}',
    'body.lxm .online-mod-variants--phone .online-mod-variants__vsub{font-size:.9em!important;opacity:.7!important}',
    'body.lxm .online-mod-variants--phone .online-mod-variant--error{opacity:.55;-webkit-transform:scale(.94);transform:scale(.94);-webkit-transform-origin:left center;transform-origin:left center;margin-bottom:0!important}',
    'body.lxm .online-mod-variants--phone .online-mod-variants__body{padding-bottom:7em!important}',
    // the bottom sheet («Категории ▾», the film page's «Ещё»): a scrim, three groups, two columns
    '.lxm-cats{position:fixed;z-index:9999;left:0;top:0;right:0;bottom:0;display:-webkit-box;display:-webkit-flex;display:flex;-webkit-box-orient:vertical;-webkit-flex-direction:column;flex-direction:column;-webkit-box-pack:end;-webkit-justify-content:flex-end;justify-content:flex-end;background:rgba(0,0,0,.55)}',
    '.lxm-sheet{max-height:86%;overflow-y:auto;background:#14161c;border-radius:24px 24px 0 0;border-top:1px solid rgba(255,255,255,.1);padding:0 16px calc(24px + env(safe-area-inset-bottom,0px));box-shadow:0 -12px 40px rgba(0,0,0,.6);-webkit-animation:lxmUp .22s ease-out;animation:lxmUp .22s ease-out}',
    '@-webkit-keyframes lxmUp{from{-webkit-transform:translateY(40%);opacity:.4}to{-webkit-transform:none;opacity:1}}',
    '@keyframes lxmUp{from{transform:translateY(40%);opacity:.4}to{transform:none;opacity:1}}',
    '.lxm-sheet__top{position:-webkit-sticky;position:sticky;top:0;z-index:1;background:#14161c;display:-webkit-box;display:-webkit-flex;display:flex;-webkit-box-align:center;-webkit-align-items:center;align-items:center;padding:12px 0 4px 16px;margin:0 -16px}',
    '.lxm-sheet__grab{position:absolute;left:50%;top:6px;width:36px;height:4px;margin-left:-18px;border-radius:2px;background:rgba(255,255,255,.25)}',
    '.lxm-sheet__h{-webkit-box-flex:1;-webkit-flex:1;flex:1;font-size:20px;font-weight:800;padding-top:6px}',
    '.lxm-sheet__x{width:48px;height:48px;display:-webkit-box;display:-webkit-flex;display:flex;-webkit-box-align:center;-webkit-align-items:center;align-items:center;-webkit-box-pack:center;-webkit-justify-content:center;justify-content:center;font-size:18px;color:rgba(255,255,255,.8)}',
    '.lxm-sheet__g{font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#ffb020;margin:14px 2px 6px}',
    '.lxm-sheet__grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}',
    '.lxm-sheet__it{min-height:52px;display:-webkit-box;display:-webkit-flex;display:flex;-webkit-box-align:center;-webkit-align-items:center;align-items:center;gap:12px;padding:0 14px;border-radius:14px;background:rgba(255,255,255,.07);font-size:16px;font-weight:500;color:rgba(255,255,255,.92);overflow:hidden}',
    '.lxm-sheet__it:active{background:#fff;color:#000}',
    '.lxm-sheet__it svg{width:22px;height:22px;-webkit-flex:none;flex:none;color:#ffb020}',
    '.lxm-sheet__it:active svg{color:#000}',
    '.lxm-sheet__it span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
  ].join('\n');

  var ICON_FEED = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="6" y="3" width="13" height="18" rx="2.5"/><path d="M3 6v12"/><path d="M11 9.5v5l4-2.5z" fill="currentColor"/></svg>';
  var ICON_ME = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M6 3h12v18l-6-4-6 4z"/></svg>';
  var ICON_BACK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>';
  var ICON_MORE = '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>';
  // the sheet's icons by the item's title; any other (a plugin's) gets a dot
  var STAR = 'M12 3l2.5 5.5L20 9l-4 4 1 6-5-3-5 3 1-6-4-4 5.5-.5z';
  var ICON = {
    'Мультфильмы': 'M4 7h16v11H4zM8 4l4 3 4-3', 'Аниме': STAR, 'YummyAnime': STAR,
    'Русское': 'M5 4v16M5 5h12l-2 4 2 4H5', 'Спорт': 'M12 3a9 9 0 100 18 9 9 0 000-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18', 'Shots': 'M7 3h10v18H7zM11 17h2',
    'Каталог': 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z', 'Фильтр': 'M4 6h16M7 12h10M10 18h4', 'Релизы': 'M4 8h16v11H4zM4 8l3-4h10l3 4M12 12v4', 'Персоны': 'M12 4a4 4 0 100 8 4 4 0 000-8zM4 20c1-5 15-5 16 0',
    'История': 'M12 4a8 8 0 11-8 8M4 4v5h5M12 8v4l3 2', 'Подписки': 'M6 17V11a6 6 0 1112 0v6l2 2H4zM10 21h4', 'Расписание': 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', 'Достижения': 'M8 4h8v5a4 4 0 01-8 0zM6 5H3v2a3 3 0 003 3M18 5h3v2a3 3 0 01-3 3M12 13v4M8 20h8',
    'Торренты': 'M12 4v11M7 11l5 5 5-5M5 20h14', 'Настройки': 'M12 9a3 3 0 100 6 3 3 0 000-6zM12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1',
    'Опции': 'M5 12h.01M12 12h.01M19 12h.01', 'Порядок кнопок': 'M4 6h16M4 12h16M4 18h16', 'Wiki': 'M4 5h6v14H4zM14 5h6v14h-6z'
  };
  var DOT = 'M12 7a5 5 0 100 10 5 5 0 000-10z';

  var ru = function () { return Lampa.Lang.selected(['ru', 'uk', 'be']); };

  function enabled() {
    return Lampa.Storage.get(KEY, true) !== false && document.body.classList.contains('true--mobile');
  }

  function menuItem(action) {
    return $('.menu .menu__item[data-action="' + action + '"]').first();
  }

  // Lampa binds hover:enter with addEventListener too (a row's «Ещё»): jQuery's trigger() reaches only jQuery's own
  // handlers, a native event reaches both
  function fire(el) {
    if (el) el.dispatchEvent(new CustomEvent('hover:enter'));
  }

  function go(action) {
    if (action === 'settings') return Lampa.Controller.toggle('settings');
    fire(menuItem(action)[0]);
  }

  // a menu item by its title: plugins' items (Shots) have no data-action
  function menuByTitle(title) {
    return $('.menu .menu__item').filter(function () { return $.trim($(this).find('.menu__text').text()) === title; }).first();
  }

  // ---- the bottom sheet: «Категории ▾» (groups of the menu's items) and the film page's «Ещё» ----
  var sheetEl = null, opened = 0, prevCtrl = '', sheetChip = false;
  function closeSheet() {
    if (!sheetEl) return;
    sheetEl.remove();
    sheetEl = null;
    document.body.classList.remove('lxm-sheet-on');
    if (sheetChip) $('.lxm-chip[data-chip=cats]').removeClass('open');
    Lampa.Controller.toggle(prevCtrl || 'content');
  }
  // groups: [{ name, items: [{ title, pick() }] }]
  function openSheet(title, groups, chip) {
    if (sheetEl) return;
    try { prevCtrl = Lampa.Controller.enabled().name; } catch (e) { prevCtrl = ''; }
    opened = Date.now();
    sheetChip = !!chip;
    var tap = function (fn) { return function () { if (Date.now() - opened >= 400) fn(); }; }; // the tap that opened the sheet lands on it too
    sheetEl = $('<div class="lxm-cats"><div class="lxm-sheet"><div class="lxm-sheet__top"><div class="lxm-sheet__grab"></div><div class="lxm-sheet__h"></div><div class="lxm-sheet__x">✕</div></div></div></div>');
    var sheet = sheetEl.find('.lxm-sheet');
    sheet.find('.lxm-sheet__h').text(title);
    sheet.find('.lxm-sheet__x').on('click', tap(closeSheet));
    groups.forEach(function (g) {
      if (g.name) sheet.append($('<div class="lxm-sheet__g"></div>').text(g.name));
      var grid = $('<div class="lxm-sheet__grid"></div>').appendTo(sheet);
      g.items.forEach(function (it) {
        $('<div class="lxm-sheet__it"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="' + (ICON[it.title] || DOT) + '"/></svg><span></span></div>')
          .find('span').text(it.title).end()
          .on('click', tap(function () { closeSheet(); it.pick(); })).appendTo(grid);
      });
    });
    sheetEl.on('click', function (e) { if (e.target === sheetEl[0]) tap(closeSheet)(); });
    $('body').addClass('lxm-sheet-on').append(sheetEl);
    if (chip) $('.lxm-chip[data-chip=cats]').addClass('open');
    Lampa.Controller.add('lxm_cats', { toggle: function () {}, back: closeSheet });
    Lampa.Controller.toggle('lxm_cats');
  }
  function openCats() {
    var hidden = Lampa.Storage.get('menu_hide', '[]');
    if (!Array.isArray(hidden)) hidden = [];
    var items = $('.menu .menu__item').map(function () {
      return { el: this, action: $(this).attr('data-action') || '', hidden: $(this).hasClass('hidden'), title: $.trim($(this).find('.menu__text').text()) };
    }).get();
    var list = categories(items, hidden);
    list.push({ action: 'settings', title: Lampa.Lang.translate('menu_settings') });
    var names = ru() ? { sections: 'Разделы', mine: 'Моё', services: 'Сервисы' } : { sections: 'Sections', mine: 'Mine', services: 'Services' };
    openSheet(ru() ? 'Категории' : 'Categories', grouped(list).map(function (g) {
      return { name: names[g.key], items: g.items.map(function (it) {
        return { title: it.title, pick: function () { if (it.el) fire(it.el); else go(it.action); } };
      }) };
    }), true);
  }

  // ---- the head: title, chips, back arrow; the title row collapses on scroll; second-level screens ----
  var ROOT = ['main', 'feed', 'bookmarks', 'favorite'];
  function isSub(o) {
    if (!o) return false;
    if (o.lx_shows || ROOT.indexOf(o.component) >= 0) return false;
    return !(o.component === 'category' && !o.genres && (o.url === 'tv' || o.url === 'movie'));
  }
  var lastY = 0;
  function sub(o) {
    document.body.classList.toggle('lxm-sub', isSub(o));
    document.body.classList.remove('lxm-collapsed');
    lastY = 0;
    setTimeout(offset, 60);
  }
  function collapse(e) {
    var t = e.target;
    if (!t || !t.classList || !t.classList.contains('scroll') || !t.closest || !t.closest('.activity--active')) return;
    var y = t.scrollTop, d = y - lastY, b = document.body.classList;
    lastY = y;
    if (!b.contains(ON) || b.contains('lxm-sub') || b.contains('orientation--landscape')) return;
    if (y < 60 || d < -6) b.remove('lxm-collapsed');
    else if (d > 6) b.add('lxm-collapsed');
  }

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
      $('<div class="lxm-back"></div>').html(ICON_BACK).on('click', function () { Lampa.Activity.backward(); }).insertBefore(title);
    }
    if (!$('.head .lxm-chips').length) {
      var chips = $('<div class="lxm-chips"></div>');
      [['tv', 'menu_tv'], ['movie', 'menu_movies'], ['lx_shows', ''], ['', '']].forEach(function (c) {
        var name = c[0] === 'lx_shows' ? $.trim(menuItem('lx_shows').find('.menu__text').text()) || 'Шоу'
          : c[0] ? Lampa.Lang.translate(c[1]) : (ru() ? 'Категории ▾' : 'Categories ▾');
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
    if (!body.length || body.find('[data-action="lxm_me"]').length) return;
    var item = function (action, icon, label) {
      return $('<div class="navigation-bar__item" data-action="' + action + '"><div class="navigation-bar__icon">' + icon
        + '</div><div class="navigation-bar__label"></div></div>').find('.navigation-bar__label').text(label).end();
    };
    // Shots in place of Lampa's «Лента» (the owner's call, 2026-12-15: short vertical videos, Netflix's Clips): the
    // Shots item asks «Смотреть ленту» or tags; the tab goes straight to the feed
    var shots = item('lxm_shots', ICON_FEED, 'Shots').on('click', function () {
      var it = menuByTitle('Shots'); // its plugin adds the item after the bar is built: looked up on tap
      if (!it.length) return Lampa.Noty.show('Shots недоступны');
      fire(it[0]);
      var tries = 0;
      var pick = setInterval(function () {
        var feedItem = $('.selectbox-item').filter(function () { return /ленту|feed/i.test($(this).text()); }).first();
        if (feedItem.length || ++tries > 20) {
          clearInterval(pick);
          if (feedItem.length) fire(feedItem[0]);
        }
      }, 100);
    });
    var me = item('lxm_me', ICON_ME, ru() ? 'Моё' : 'Mine').on('click', function () { go('favorite'); });
    shots.insertAfter(body.find('[data-action="main"]'));
    body.find('[data-action="search"]').after(me);
  }

  // the screen shown: its chip and its tab
  function mark(object) {
    if (!object) return;
    var c = object.component, u = object.url;
    var chip = object.lx_shows ? 'lx_shows' : c === 'category' && !object.genres && (u === 'tv' || u === 'movie') ? u : '';
    $('.lxm-chip').removeClass('on').filter('[data-chip="' + chip + '"]').addClass('on');
    var tab = c === 'main' ? 'main' : c === 'bookmarks' || c === 'favorite' ? 'lxm_me' : '';
    $('.navigation-bar__item').removeClass('lxm-on').filter('[data-action="' + tab + '"]').addClass('lxm-on');
  }

  // a row: «Ещё» under its grid, episodes two a line, a one-line title
  function row(line) {
    if (line.lxm) return;
    var body = line.querySelector('.scroll__body');
    if (!body) return;
    line.lxm = true;
    if (body.querySelector('.card-episode')) body.classList.add('lxm-wide');
    var t = line.querySelector('.items-line__title');
    if (t && !t.querySelector('.full-person')) t.classList.add('lxm-ttl'); // a person's title keeps its icon row
    var more = line.querySelector('.items-line__head .items-line__more');
    if (more) {
      var b = $('<div class="lxm-more"></div>').text(more.textContent + ' →').on('click', function () { fire(more); });
      $(line).append(b);
    }
  }
  function rows() {
    if (!enabled()) return;
    var all = document.querySelectorAll('.items-line');
    for (var i = 0; i < all.length; i++) row(all[i]);
  }

  // ---- the film page: one «Смотреть», labelled tiles, «Ещё» for the rest ----
  // The button-order plugin pins `display:flex!important` (and a nowrap scroll) inline on the buttons row and sets it again on
  // every focus, so a stylesheet cannot lay it out and a style observer would fight it. Instead the buttons we show are MOVED
  // (nodes, handlers and all) into our own grid .lxm-acts before the row, and the row itself stays, untouched, in a hidden wrapper.
  var MAIN = ['view--online_mod_resume', 'view--online_mod'];
  var TILES = ['view--online_mod_episodes', 'view--trailer', 'shots-view-button', 'button--book', 'button--reaction', 'button--subscribe'];
  var LEFT = ['view--online_mod', 'view--torbox', 'view--torrent']; // hidden on the phone: «Смотреть» opens «Где смотреть», torrents are a chip there
  var LABEL = { 'button--options': 'Опции', 'button--edit-order': 'Порядок кнопок' };
  function has(el, c) { return el.classList.contains(c); }
  function btnTitle(el) {
    for (var k in LABEL) if (has(el, k)) return LABEL[k];
    return $.trim($(el).text()) || '…';
  }
  // «Начать просмотр» is the first-time label of online_mod's button: here it is just «Смотреть»
  function mainLabel(btn) {
    var fix = function () {
      var s = btn.querySelector('.online-mod-resume-label');
      if (s && s.getAttribute('data-label') === Lampa.Lang.translate('online_mod_start')) s.setAttribute('data-label', ru() ? 'Смотреть' : 'Watch');
    };
    new MutationObserver(fix).observe(btn, { attributes: true, attributeFilter: ['data-label'], childList: true, subtree: true });
    fix();
  }
  function actsSync(box, rowEl, more) {
    var main = box.children('.lxm-acts__main')[0];
    var pick = function (cls) { return $(rowEl).children('.' + cls)[0]; };
    if (!main) {
      main = pick(MAIN[0]) || pick(MAIN[1]);
      if (main) {
        main.classList.add('lxm-acts__main');
        if (has(main, MAIN[0])) mainLabel(main);
        box.prepend(main);
      }
    } else if (has(main, MAIN[1]) && pick(MAIN[0])) { // the resume button came after the fallback
      $(main).removeClass('lxm-acts__main');
      $(rowEl).prepend(main);
      actsSync(box, rowEl, more);
      return;
    }
    TILES.forEach(function (c) {
      var el = pick(c);
      if (el) box.append(el);
    });
    var rest = $(rowEl).children('.full-start__button').filter(function () {
      return !LEFT.some(function (c) { return has(this, c); }, this) && !has(this, 'hide') && !has(this, MAIN[0]);
    });
    more.toggle(rest.length > 0).appendTo(box);
  }
  function acts() {
    if (!enabled()) return;
    $('.full-start-new__buttons, .full-start__buttons').each(function () {
      var rowEl = this;
      if (rowEl.lxm) return;
      rowEl.lxm = true;
      var box = $('<div class="lxm-acts"></div>');
      var more = $('<div class="full-start__button selector lxm-acts__more"><span></span></div>').prepend(ICON_MORE);
      more.find('span').text(ru() ? 'Ещё' : 'More');
      more.on('click', function () {
        var items = $(rowEl).children('.full-start__button').filter(function () {
          return !LEFT.some(function (c) { return has(this, c); }, this) && !has(this, 'hide') && !has(this, MAIN[0]);
        }).map(function () {
          var el = this;
          return { title: btnTitle(el), pick: function () { fire(el); } };
        }).get();
        if (items.length) openSheet(ru() ? 'Ещё' : 'More', [{ name: '', items: items }]);
      });
      $(rowEl).wrap('<div class="lxm-hidebtns"></div>').parent().before(box);
      var sync = function () { actsSync(box, rowEl, more); };
      new MutationObserver(sync).observe(rowEl, { childList: true }); // buttons plugins add theirs late; only our own moves out of the row
      sync();
    });
  }

  // one owner of --lxm-top: the head's height (the transform of the collapse is not part of it)
  function offset() {
    var h = document.querySelector('.head');
    if (h) document.body.style.setProperty('--lxm-top', Math.ceil(h.offsetHeight) + 'px');
  }

  function apply() {
    var on = enabled();
    document.body.classList.toggle(ON, on);
    if (!on) return;
    var vp = document.querySelector('meta[name="viewport"]');
    if (vp && !/viewport-fit/.test(vp.content)) vp.setAttribute('content', vp.content + ',viewport-fit=cover'); // env(safe-area-inset-*) needs it
    head();
    offset();
    bar();
    rows();
    acts();
    mark(Lampa.Activity.active());
  }

  function start() {
    var style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    Lampa.Listener.follow('activity', function (e) {
      if (e.type !== 'start') return;
      mark(e.object);
      if (enabled()) sub(e.object);
    });
    new MutationObserver(function () { rows(); acts(); }).observe(document.body, { childList: true, subtree: true });
    document.addEventListener('scroll', collapse, true);
    Lampa.SettingsApi.addParam({
      component: 'interface',
      param: { name: KEY, type: 'trigger', default: true },
      field: { name: 'Мобильный интерфейс', description: 'На телефоне: чипы разделов, ряды сеткой с «Ещё», нижняя панель Главная / Shots / Поиск / Моё' },
      onChange: function () { try { location.reload(); } catch (e) {} }
    });
    window.addEventListener('resize', function () { setTimeout(offset, 300); });
    apply();
    var h = document.querySelector('.head');
    if (h && window.ResizeObserver) new ResizeObserver(offset).observe(h); // the chips wrap, the orientation turns, the arrow replaces them
    if (enabled()) sub(Lampa.Activity.active());
    setTimeout(apply, 1500); // the bar and the head's actions come after app ready
  }

  if (window.appready) start();
  else {
    Lampa.Listener.follow('app', function (e) {
      if (e.type === 'ready') start();
    });
  }
})();

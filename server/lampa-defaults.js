// LampaX Mobile's first-start defaults (Mobile.java onPageStarted), set before Lampa starts so they apply at once.
// The Docker image puts this into Lampa's index.html; every value but the server address stays the user's choice.
(function () {
  // temporary: ?lxdebug=1 logs the page's history to the console (MSX on Android: Back left Lampa), to be removed
  if (/[?&]lxdebug=1/.test(location.search)) {
    var act = function () { return navigator.userActivation ? navigator.userActivation.hasBeenActive + '/' + navigator.userActivation.isActive : '?'; };
    ['pushState', 'replaceState', 'back', 'go'].forEach(function (m) {
      var o = history[m];
      history[m] = function () { console.log('LXH ' + m + ' ' + (arguments[2] || arguments[0] || '') + ' len=' + history.length + ' act=' + act()); return o.apply(history, arguments); };
    });
    addEventListener('popstate', function () { console.log('LXH popstate ' + location.search + ' len=' + history.length + ' act=' + act()); }, true);
  }
  var set = function (k, v) { if (!localStorage.getItem(k)) localStorage.setItem(k, v); };
  // The helper is this very server, whichever address (LAN or tunnel) the page was opened by.
  localStorage.setItem('online_mod_alloha_server', location.origin);
  // TorrServer: «Built-in TorrServer LampaX» (Settings → TorrServer, lx_ts_builtin) puts this server's /ts in Lampa's
  // second link and picks it; off, Lampa's own links (the first one is the user's, with its login) are used as typed.
  // shortcut: the second link is ours while the built-in one is on, a user's own second link is overwritten then
  var ours = function (u) { return /\/ts\/?$/.test(u || ''); };
  var one = localStorage.getItem('torrserver_url') || '';
  if (ours(one)) { one = ''; localStorage.setItem('torrserver_url', ''); } // older images kept ours in the first link
  var builtin = localStorage.getItem('lx_ts_builtin');
  if (builtin === null) localStorage.setItem('lx_ts_builtin', builtin = 'true'); // on by default; an address typed before stays in the first link
  if (builtin !== 'false') {
    localStorage.setItem('torrserver_url_two', location.origin + '/ts');
    localStorage.setItem('torrserver_use_link', 'two');
  } else if (ours(localStorage.getItem('torrserver_url_two'))) {
    localStorage.setItem('torrserver_url_two', '');
    localStorage.setItem('torrserver_use_link', 'one');
  }
  // Lampa's default hands HLS to the browser's own player, which fails on the helper's playlists; hls.js plays them.
  set('player_hls_method', 'hlsjs');
  // the film's own backdrop at 1280 px behind the billboard, as the TV app shows it; Lampa's default «simple» is a 200 px blur
  set('background_type', 'poster');
  // The external player only where there is one: Lampa opened inside an Android app.
  if (typeof AndroidJS !== 'undefined') set('player', 'android');
  // A phone turned sideways is wider than 1280 px and Lampa would take it for a TV; a TV or a PC keeps its navigation.
  // A TV's WebView (MSX on Android TV) also reports a coarse pointer but has no touch points: a phone always has some.
  // Touch set by this file on such a TV left the remote dead (no focus at all), so it is taken back there.
  var phone = navigator.maxTouchPoints > 0 && !!window.matchMedia && matchMedia('(pointer: coarse)').matches;
  console.log('lx defaults: touch points ' + navigator.maxTouchPoints + ', phone ' + phone);
  if (phone && !localStorage.getItem('navigation_type')) {
    localStorage.setItem('navigation_type', 'touch');
    localStorage.setItem('is_true_mobile', 'true');
  } else if (!phone && localStorage.getItem('navigation_type') === 'touch' && localStorage.getItem('is_true_mobile') === 'true') {
    localStorage.removeItem('navigation_type');
    localStorage.removeItem('is_true_mobile');
  }
})();

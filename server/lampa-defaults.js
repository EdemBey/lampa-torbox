// LampaX Mobile's first-start defaults (Mobile.java onPageStarted), set before Lampa starts so they apply at once.
// The Docker image puts this into Lampa's index.html; every value but the server address stays the user's choice.
(function () {
  var set = function (k, v) { if (!localStorage.getItem(k)) localStorage.setItem(k, v); };
  // The helper is this very server, whichever address (LAN or tunnel) the page was opened by.
  localStorage.setItem('online_mod_alloha_server', location.origin);
  // Torrents with no TorBox key go to this server's TorrServer (/ts); an address the user typed in stays theirs
  var ts = localStorage.getItem('torrserver_url') || '';
  if (!ts || /\/ts$/.test(ts)) localStorage.setItem('torrserver_url', location.origin + '/ts');
  // Lampa's default hands HLS to the browser's own player, which fails on the helper's playlists; hls.js plays them.
  set('player_hls_method', 'hlsjs');
  // the film's own backdrop at 1280 px behind the billboard, as the TV app shows it; Lampa's default «simple» is a 200 px blur
  set('background_type', 'poster');
  // The external player only where there is one: Lampa opened inside an Android app.
  if (typeof AndroidJS !== 'undefined') set('player', 'android');
  // A phone turned sideways is wider than 1280 px and Lampa would take it for a TV; a TV or a PC keeps its navigation.
  if (!localStorage.getItem('navigation_type') && window.matchMedia && matchMedia('(pointer: coarse)').matches) {
    localStorage.setItem('navigation_type', 'touch');
    localStorage.setItem('is_true_mobile', 'true');
  }
})();

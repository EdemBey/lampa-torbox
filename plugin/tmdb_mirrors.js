// TMDB's pictures and API from the address that works, as LampaX 2.2.4 (TmdbProxy.java): at the start TMDB itself and its mirrors are
// each asked for one real answer, the first whole one is kept until the next start, in every country; one that dies is replaced.
// Lampa alone picks by country: outside ru and by there is nothing to fall back on, and its API proxy has no spare anywhere.
// TMDB.api() and TMDB.image() answer at once, so until the race ends they give the last start's winner, else Lampa's own choice.
(function () {
  'use strict';
  if (window.lx_tmdb_mirrors_plugin) return;
  window.lx_tmdb_mirrors_plugin = true;
  var TMDB = Lampa.TMDB;
  if (!TMDB || !TMDB.api || !TMDB.image || !TMDB.key) return; // an old build: a throw here would stop every plugin after this one

  // @module tmdb-mirrors-core
  // o: known (the start of an address this may change; someone's own TMDB proxy from Settings isn't one), hosts, probe(host, done(ok)),
  // last, won(host), id(url): what counts as one address, limit, now(), later(fn, ms)
  function makeMirrors(o) {
    var host = o.hosts.indexOf(o.last) >= 0 ? o.last : '', race = null, bad = {}, ran = -Infinity;
    function run(lead) {
      if (race) return;
      ran = o.now();
      var me = race = { left: o.hosts.length }, first = lead && host;
      function lost() { if (!--me.left && race === me) race = null; }
      function ask(h) {
        if (race !== me) return;
        var told = false;
        o.probe(h, function (ok) {
          if (told) return;
          told = true;
          if (!ok || race !== me) return lost();
          race = null;
          bad = {};
          host = h;
          o.won(h);
        });
      }
      if (first) ask(first); // the last winner runs alone for 2 s: the browser's cache keeps pictures by address
      var rest = function () { o.hosts.forEach(function (h) { if (h !== first) ask(h); }); };
      if (first) o.later(rest, 2000); else rest();
    }
    return {
      run: run,
      url: function (u) { 
        if (!host || !o.known.test(u)) return u;
        return u.replace(o.known, function (all, proto) { return proto + host; }).replace(/([^:])\/{2,}/g, '$1/'); // as the TMDB Proxy's filter()
      },
      // An address that didn't load. So many different ones in 20 s and the race is run again, the one in use with no lead; once a
      // minute at most: posters TMDB has deleted look the same
      broken: function (u) {
        if (!u || !o.known.test(u) || (host && u.replace(/^https?:\/\//, '').indexOf(host) !== 0)) return;
        var t = o.now(), n = 0, k;
        bad[o.id(u)] = t;
        for (k in bad) { if (t - bad[k] >= 20000) delete bad[k]; else n++; }
        if (n >= o.limit && t - ran >= 60000) { bad = {}; run(false); }
      }
    };
  }
  // @end tmdb-mirrors-core

  var api = TMDB.api, image = TMDB.image, broken = TMDB.broken;
  var TIMEOUT = 8000;

  // Both samples are over 16 KB as sent: a provider that cuts a host off there must lose, which a ping wouldn't show
  function probeImage(host, done) {
    var img = new Image(), timer = setTimeout(function () { done(false); img.src = ''; }, TIMEOUT);
    img.onload = function () { clearTimeout(timer); done(img.naturalWidth > 1); };
    img.onerror = function () { clearTimeout(timer); done(false); };
    img.crossOrigin = 'anonymous'; // the theme draws backdrops on a canvas: a mirror without CORS is no use
    img.src = Lampa.Utils.protocol() + host + 't/p/w300/pB8BM7pdSp6B6Ih7QZ4DrQ3PmJK.jpg?lx=' + Date.now();
  }
  function probeApi(host, done) {
    var x = new XMLHttpRequest();
    x.open('GET', Lampa.Utils.protocol() + host + 'movie/550?append_to_response=credits,images&api_key=' + TMDB.key() + '&lx=' + Date.now());
    x.timeout = TIMEOUT;
    x.onload = function () { done(x.status === 200 && x.responseText.length > 20000 && x.responseText.charAt(0) === '{'); };
    x.onerror = x.ontimeout = function () { done(false); };
    x.send();
  }

  function mirrors(name, known, limit, id, hosts, probe, moved) {
    return makeMirrors({
      known: known, limit: limit, id: id, hosts: hosts, probe: probe,
      last: window.localStorage.getItem(name) || '',
      won: function (h) {
        try { window.localStorage.setItem(name, h); } catch (e) { /* full: asked again at the next start */ }
        console.log('LampaX', 'TMDB from', h);
        if (moved) moved(h);
      },
      now: Date.now, later: setTimeout.bind(window)
    });
  }

  var IMAGES = mirrors('lx_tmdb_image', /^(https?:\/\/)(image\.tmdb\.org\/|(?:[a-z]+\.)?imagetmdb\.[a-z.]+\/|lampa\.byskaz\.ru\/tmdb\/img\/)/, 5, function (u) { return u.split('?')[0]; },
    ['image.tmdb.org/', 'imagetmdb.com/', 'nl.imagetmdb.com/', 'de.imagetmdb.com/', 'pl.imagetmdb.com/'], probeImage);
  // Lampa's proxy is on each of its CUB domains (Manifest.cub_mirrors). Its spare ones at byskaz.ru are left out: they don't answer
  // (2027-01-01), and stats.js and theme.js don't know their addresses
  var API = /^(https?:\/\/)(api\.themoviedb\.org\/3\/|apitmdb\.[a-z.]+\/3\/|lampa\.byskaz\.ru\/tmdb\/api\/3\/)/;
  var APIS = mirrors('lx_tmdb_api', API, 3, function (u) { return u; },
    ['api.themoviedb.org/3/', 'apitmdb.cub.best/3/', 'apitmdb.cub.black/3/', 'apitmdb.cubnotrip.top/3/', 'apitmdb.durex.monster/3/'], probeApi, reopen);

  // The first screen was asked from an address that turned out dead: still empty 3 s after another won, it is opened again
  var given = '';
  function reopen(host) {
    if (!given || given.indexOf('//' + host) >= 0) return;
    setTimeout(function () {
      var a = window.appready && Lampa.Activity.active();
      if (a && a.component === 'main' && a.source === 'tmdb' && Lampa.Controller.enabled().name === 'content' && a.activity && !a.activity.render().find('.card').length) Lampa.Activity.replace();
    }, 3000);
  }

  TMDB.api = function (url) {
    var u = APIS.url(api(url));
    if (API.test(u)) given = u; // not someone's own proxy
    return u;
  };
  TMDB.image = function (url) { return IMAGES.url(image(url)); };
  // A card says it after an error, and after 15 s of silence
  TMDB.broken = function (url) { if (broken) broken(url); IMAGES.broken(url); };
  // No answer, or one of the mirror's or the provider's in place of TMDB's; a 404 is TMDB's own
  $(document).ajaxError(function (e, x, s, error) {
    var n = x ? x.status : 0;
    if (error !== 'abort' && (!n || n >= 500 || n === 403 || n === 429 || n === 451 || error === 'parsererror')) APIS.broken(s && s.url);
  });
  IMAGES.run(true);
  APIS.run(true);
})();

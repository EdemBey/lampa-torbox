// «Где смотреть в стране» on the film page, as LampaX's (18742c1, Workerless.where): under the details line a row
// «On Netflix · Disney+» from TMDB's watch/providers (JustWatch's data) for the country chosen in Settings → Остальное →
// «Страна». Off until a country is chosen, as in LampaX. Up to four services: subscription, free and ad tiers, in
// JustWatch's order, each service once, a plan or a resale dropped from its name.
(function () {
  'use strict';

  // The Russian text -> [English, Ukrainian, Belarusian]; any other interface language reads English
  var SAY = {
    'На': ['On', 'На', 'На'],
    'Выкл': ['Off', 'Вимк', 'Выкл'],
    'Страна': ['Country', 'Країна', 'Краіна'],
    'Страница фильма: где смотреть его в этой стране (TMDB, JustWatch)': ['A film page: where to watch it in this country (TMDB, JustWatch)', 'Сторінка фільму: де дивитися його в цій країні (TMDB, JustWatch)', 'Старонка фільма: дзе глядзець яго ў гэтай краіне (TMDB, JustWatch)']
  };
  function T(ru) {
    var lang = Lampa.Storage.get('language', 'ru'), said = SAY[ru];
    return lang === 'ru' || !said ? ru : said[lang === 'uk' ? 1 : lang === 'be' ? 2 : 0];
  }

  if (window.lx_providers_plugin) return;
  window.lx_providers_plugin = true;

  var COUNTRY = 'lx_country';
  // LampaX's Home.COUNTRIES: the countries TMDB lists providers for
  var CODES = 'AR AU AT BS BH BD BE BO BR BG CA CL CO CR HR CY CZ DK DO EC EG SV EE FI FR DE GR GP GT HN HK HU IS IN ID IE IL IT JM JP JO KE KW LV LB LT LU MY MV MT MQ MU MX MA NL NC NZ NI NG NO OM PK PA PY PE PH PL PT QA RE RO RU SA RS SG SK SI ZA KR ES LK SE CH TW TH TT TR UA AE GB US UY VE VN'.split(' ');

  // @module providers-core
  // The pure half (tools/providers.test.mjs): TMDB's watch/providers answer for a country to the row's text parts.
  // A plan, resale or ad tier appended to a service's name, as LampaX strips it ("Netflix Standard with Ads")
  var TIER = / (standard |basic )?with ads$| with showtime$| (amazon|apple tv|roku premium) channel$| essential$| kids$| free$/i;
  var NAMES = { 'Amazon Prime Video': 'Prime Video', 'Disney Plus': 'Disney+', 'Apple TV Plus': 'Apple TV', 'Paramount Plus': 'Paramount+' };
  // up to four service names in JustWatch's order (display_priority); [] when the country has none
  function services(providers, country) {
    var results = providers && providers.results, inn = results && results[country];
    if (!inn) return [];
    var all = [];
    ['flatrate', 'free', 'ads'].forEach(function (kind) {
      (inn[kind] || []).forEach(function (p) { if (p) all.push({ p: p, i: all.length }); });
    });
    all.sort(function (a, b) {
      var x = a.p.display_priority == null ? 99 : a.p.display_priority, y = b.p.display_priority == null ? 99 : b.p.display_priority;
      return x - y || a.i - b.i;
    });
    var seen = {}, out = [];
    all.forEach(function (o) {
      var base = String(o.p.provider_name || '').replace(/^\s+|\s+$/g, '').replace(TIER, '').replace(/(peacock) premium( plus)?$/i, '$1');
      var name = NAMES[base] || base, key = name.toLowerCase().replace('+', ' plus');
      if (name && !seen[key]) {
        seen[key] = true;
        out.push(name);
      }
    });
    return out.slice(0, 4);
  }
  // "On Netflix · Disney+", "" for none
  function line(providers, country, on) {
    var list = services(providers, country);
    return list.length ? on + ' ' + list.join(' · ') : '';
  }
  // @end providers-core

  function country() {
    var c = String(Lampa.Storage.get(COUNTRY, '') || '');
    return CODES.indexOf(c) >= 0 ? c : '';
  }
  function countryName(code) {
    try { return new Intl.DisplayNames([Lampa.Storage.get('language', 'ru')], { type: 'region' }).of(code) || code; } catch (e) { return code; }
  }

  var asked = {}; // media + id: the answer is the same for every country
  function providers(type, id, done) {
    var key = type + id;
    if (asked[key]) return asked[key].push(done);
    asked[key] = [done];
    new Lampa.Reguest().silent(Lampa.TMDB.api(type + '/' + id + '/watch/providers?api_key=' + Lampa.TMDB.key()), function (j) {
      var waiting = asked[key];
      asked[key] = { push: function (f) { f(j); } };
      waiting.forEach(function (f) { f(j); });
    }, function () {
      var waiting = asked[key];
      delete asked[key];
      waiting.forEach(function (f) { f(null); });
    });
  }

  function film(e) {
    var c = country(), m = e.data && e.data.movie;
    if (!c || !m || !m.id || m.source && m.source !== 'tmdb' && m.source !== 'cub') return;
    var render = $(e.object.activity.render());
    var details = render.find('.full-start-new__details, .full-start__details').first();
    if (!details.length || render.find('.lx-where').length) return;
    var type = m.name || m.first_air_date || m.number_of_seasons ? 'tv' : 'movie';
    providers(type, m.id, function (j) {
      var text = line(j, c, T('На'));
      if (!text || render.find('.lx-where').length) return;
      details.after($('<div class="lx-where"></div>').text(text));
    });
  }

  function start() {
    $('head').append('<style>.lx-where{font-size:1.1em;margin:0 0 .8em;opacity:.78;text-shadow:0 1px 4px rgba(0,0,0,.8);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}</style>');
    Lampa.Listener.follow('full', function (e) {
      if (e.type === 'complite') try { film(e); } catch (err) {}
    });
    var values = { off: T('Выкл') };
    CODES.map(function (c) { return [c, countryName(c)]; })
      .sort(function (a, b) { return a[1].localeCompare(b[1]); })
      .forEach(function (p) { values[p[0]] = p[1]; });
    Lampa.SettingsApi.addParam({
      component: 'more',
      param: { name: COUNTRY, type: 'select', default: 'off', values: values },
      field: {
        name: T('Страна'),
        description: T('Страница фильма: где смотреть его в этой стране (TMDB, JustWatch)')
      }
    });
  }

  if (window.appready) start();
  else {
    Lampa.Listener.follow('app', function (e) {
      if (e.type === 'ready') start();
    });
  }
})();

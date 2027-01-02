// Lampa's «Фильтр» as LampaX has it (MenuLists.Filter, Kinds, Popular, 2026-12-29): the type «Шоу» apart from series, anime
// is Japanese animation and not all that is Japanese, cartoons without anime; «Исключить страны»; sorting, also by what is
// popular in one country (JustWatch). Lampa's own menu with these added; the result is a source of ours for its own list screen.
// With the CUB source (Settings) the filter stays CUB's own: it has another set of rows and another server.
// And Settings → Interface → «Популярное в стране» (LampaX's CountryRows, the owner's ask, 2026-12-31): the popular rows of Home
// and of the sections by what one country watches, not the world; for Russia Kinopoisk's lists. TMDB's source only.
(function () {
  'use strict';

  // The Russian text -> [English, Ukrainian, Belarusian]; any other interface language reads English
  var SAY = {
    'Шоу': ['TV shows', 'Шоу', 'Шоу'],
    'Исключить страны': ['Excluded countries', 'Виключити країни', 'Выключыць краіны'],
    'Популярное в стране': ['Popular in a country', 'Популярне в країні', 'Папулярнае ў краіне'],
    'Популярное в стране: {country}': ['Popular in: {country}', 'Популярне в країні: {country}', 'Папулярнае ў краіне: {country}'],
    'Во всём мире': ['Worldwide', 'У всьому світі', 'Ва ўсім свеце'],
    'Главная, Фильмы, Сериалы, Шоу и Мультфильмы показывают популярное в этой стране (источник TMDB)': ['Home, Movies, Series, TV shows and Cartoons show what is popular in this country (the TMDB source)', 'Головна, Фільми, Серіали, Шоу і Мультфільми показують популярне в цій країні (джерело TMDB)', 'Галоўная, Фільмы, Серыялы, Шоу і Мультфільмы паказваюць папулярнае ў гэтай краіне (крыніца TMDB)'],
    'По рейтингу': ['Highest rated', 'За рейтингом', 'Паводле рэйтынгу'],
    'Самые новые': ['Newest', 'Найновіші', 'Самыя новыя'],
    'По числу оценок': ['Most votes', 'За кількістю оцінок', 'Паводле колькасці адзнак'],
    'JustWatch не ответил. Назад, и откройте «{section}» снова.': ['JustWatch didn\'t answer. Back, and open {section} again.', 'JustWatch не відповів. Назад, і відкрийте «{section}» знову.', 'JustWatch не адказаў. Назад, і адкрыйце «{section}» зноў.']
  };
  function T(ru) {
    var lang = Lampa.Storage.get('language', 'ru'), said = SAY[ru];
    return lang === 'ru' || !said ? ru : said[lang === 'uk' ? 1 : lang === 'be' ? 2 : 0];
  }

  if (window.lx_filter_plugin) return;
  window.lx_filter_plugin = true;

  // @module filter-core
  // The types by Lampa's own names (data.type's cat). with: the genres it is made of (any: any of them); without: the genres and
  // word: the keyword left out; lang: the language it is in, drop: the one it leaves out
  var KINDS = {
    movie: { without: [16] },
    multmovie: { with: [16], word: 210024, drop: 'ja' }, // 210024: TMDB's keyword «anime»
    tv: { tv: true, without: [16, 10763, 10764, 10767] }, // news, reality, talk
    multtv: { tv: true, with: [16], word: 210024, drop: 'ja' },
    shows: { tv: true, with: [10763, 10764, 10767], any: true },
    anime: { tv: true, with: [16], lang: 'ja' },
    films: {}, series: { tv: true, without: [10763, 10764, 10767] } // the rows' own: cartoons and anime among them
  };
  var SOFT = [155477, 190370, 239225, 10053, 325693, 445]; // softcore titles the adult flag misses (LampaX's TmdbGuard)
  var MIN_VOTES = 200; // else ten votes of 10 come first
  // every country (ISO 3166): TMDB has no «not from», an unknown parameter it passes over without a word
  var ALL = ('AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ ' +
    'CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO ' +
    'FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE ' +
    'JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO ' +
    'MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW ' +
    'PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM ' +
    'TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW').split(' ');
  // the countries to leave out: the ones films and series come from
  var MAKERS = ('US GB CA AU NZ IE FR DE IT ES PT NL BE AT CH SE NO DK FI IS PL CZ SK HU RO BG GR RS HR UA BY RU KZ GE AM LT LV ' +
    'EE TR IL IR EG SA AE IN PK CN HK TW JP KR TH VN ID PH MY SG BR MX AR CO CL ZA NG').split(' ');

  function has(list, x) { return (list || []).indexOf(x) >= 0; }

  // The genres a type can be narrowed by: not the ones it leaves out, which would find nothing
  function offers(cat, genre) {
    var k = KINDS[cat];
    return k.any ? has(k.with, genre) : !has(k.without, genre);
  }

  // f: {cat, rating: [from, to], genres: [ids], langs: [codes], years: [from, to], span: a span of years, not: [countries],
  // sort: '' | 'rating' | 'new' | 'votes' | 'in', country: whose popularity}
  function langs(f) {
    var out = [];
    (f.langs || []).concat(KINDS[f.cat].lang || []).forEach(function (l) { // one of Lampa's can be several: «no|nb|nn»
      l.split('|').forEach(function (x) { if (!has(out, x)) out.push(x); });
    });
    return out;
  }

  // Cartoons are without anime, unless Japanese is what was asked for
  function noAnime(f) {
    var k = KINDS[f.cat];
    return !!k.drop && !has(langs(f), k.drop);
  }

  // TMDB's discover for it; the key, the language and the page are Lampa's to add. today: «2026-12-29»
  function query(f, today) {
    var k = KINDS[f.cat], q = [], day = k.tv ? 'first_air_date' : 'primary_release_date', fresh = f.sort === 'new';
    if (f.rating) {
      q.push('vote_average.gte=' + f.rating[0]);
      if (f.rating[1]) q.push('vote_average.lte=' + f.rating[1]);
    }
    var end = f.years && f.span ? f.years[1] + '-12-31' : '';
    if (fresh && (!end || end > today)) end = today; // not what is only announced
    if (end) q.push(day + '.lte=' + end);
    if (f.years) q.push(f.span ? day + '.gte=' + f.years[0] + '-01-01' : (k.tv ? 'first_air_date_year=' : 'primary_release_year=') + f.years[0]);
    if (k.without) q.push('without_genres=' + k.without.join('%7C'));
    var genres = k.any ? (f.genres.length ? f.genres : k.with) : f.genres.concat((k.with || []).filter(function (g) { return !has(f.genres, g); }));
    if (genres.length) q.push('with_genres=' + genres.join(k.any ? '%7C' : ','));
    if (langs(f).length) q.push('with_original_language=' + langs(f).join('%7C'));
    if (f.not.length) q.push('with_origin_country=' + ALL.filter(function (c) { return !has(f.not, c); }).join('%7C'));
    if (f.sort === 'rating') q.push('sort_by=vote_average.desc', 'vote_count.gte=' + MIN_VOTES);
    if (fresh) q.push('sort_by=' + day + '.desc', 'vote_count.gte=1'); // one nobody voted for is mostly an empty page
    if (f.sort === 'votes') q.push('sort_by=vote_count.desc');
    q.push('include_adult=false', 'without_keywords=' + SOFT.concat(noAnime(f) ? k.word : []).join(','));
    return 'discover/' + (k.tv ? 'tv' : 'movie') + '?' + q.join('&');
  }

  // Not made in a country left out, not in part either
  function allowed(f, m) {
    return !(m.origin_country || []).some(function (c) { return has(f.not, c); });
  }

  // Whether a title is what the filter asks for, by TMDB's details of it with its keywords: where the list is not discover's
  function keeps(f, m) {
    var k = KINDS[f.cat], id = function (x) { return x.id; }, words = m.keywords || {};
    var genres = (m.genres || []).map(id), lang = m.original_language, vote = m.vote_average || 0;
    words = (words.results || words.keywords || []).map(id);
    if (m.adult || SOFT.some(function (w) { return has(words, w); })) return false;
    if (noAnime(f) && (lang === k.drop || has(words, k.word))) return false;
    if ((k.without || []).some(function (g) { return has(genres, g); })) return false;
    var want = function (g) { return has(genres, g); };
    if (k.any ? !(f.genres.length ? f.genres : k.with).some(want) : !f.genres.concat(k.with || []).every(want)) return false;
    if (langs(f).length && !has(langs(f), lang)) return false;
    if (f.rating && (vote < f.rating[0] || f.rating[1] && vote > f.rating[1])) return false;
    var year = parseInt(m.first_air_date || m.release_date, 10) || 0;
    if (f.years && (year < f.years[0] || year > f.years[1])) return false;
    return allowed(f, m);
  }

  // JustWatch (LampaX's Popular): TMDB has one popularity for the whole world, JustWatch one for each country, with TMDB's ids
  var JW = 'https://apis.justwatch.com/graphql', JW_PAGE = 20, JW_PAGES = 25; // each title is a request to TMDB: a narrow filter stops after 500
  var JW_COUNTRIES = ('AD AE AG AL AO AR AT AU AZ BA BB BE BF BG BH BM BO BR BS BY BZ CA CD CH CI CL CM CO CR CU CV CY CZ DE DK DO DZ ' +
    'EC EE EG ES FI FJ FR GB GF GH GI GQ GR GT GY HK HN HR HU ID IE IL IN IQ IS IT JM JO JP KE KR KW LB LC LI LT LU ' +
    'LV LY MA MC MD ME MG MK ML MT MU MW MX MY MZ NE NG NI NL NO NZ OM PA PE PF PG PH PK PL PS PT PY QA RO RS RU SA ' +
    'SC SE SG SI SK SM SN SV TC TD TH TN TR TT TW TZ UA UG US UY VA VE XK YE ZA ZM ZW').split(' ');
  var JW_GENRES = { 16: 'ani', 10764: 'rly' }; // the ones that mean the same there
  function jwBody(f, page, size) {
    var filter = { objectTypes: [KINDS[f.cat].tv ? 'SHOW' : 'MOVIE'] }, n = size || JW_PAGE;
    if (size) { // a row shows one page: what JustWatch can leave out itself takes no place there
      var same = function (list) { return (list || []).map(function (g) { return JW_GENRES[g]; }).filter(Boolean); };
      if (same(KINDS[f.cat].with).length) filter.genres = same(KINDS[f.cat].with);
      if (same(KINDS[f.cat].without).length) filter.excludeGenres = same(KINDS[f.cat].without);
    }
    if (f.years) filter.releaseYear = { min: f.years[0], max: f.years[1] };
    return {
      query: 'query P($c:Country!,$n:Int!,$o:Int,$f:TitleFilter){popularTitles(country:$c,first:$n,offset:$o,sortBy:POPULAR,filter:$f)' +
        '{edges{node{content(country:$c,language:"en"){externalIds{tmdbId}}}}}}',
      variables: { c: f.country, n: n, o: (page - 1) * n, f: filter }
    };
  }
  // {ids: TMDB's, in its order, last: no more pages}; null: no answer
  function jwIds(json) {
    var edges = json && json.data && json.data.popularTitles && json.data.popularTitles.edges, out = [];
    if (!Array.isArray(edges)) return null;
    edges.forEach(function (e) {
      var ids = e && e.node && e.node.content && e.node.content.externalIds, id = String(ids && ids.tmdbId);
      if (/^\d{1,9}$/.test(id) && !has(out, id)) out.push(id);
    });
    return { ids: out, last: !edges.length };
  }

  // ---- the rows by a country (LampaX's CountryRows, KpPopular) ----

  var MIRROR = { RU: 'https://edembey.github.io/kp-mirror/lists/ru.json' }; // Kinopoisk's lists as TMDB's ids, made anew each day
  var VOTES = 5, SEEN = 100;

  // The kind of titles in a row of a screen, '' where the row is not one of popularity. plain: no animation in Movies and Series
  function rowKind(act, row, plain) {
    if (act.component === 'main') return { tmdb_popular_movie: 'films', tmdb_popular_tv: 'tv', lx_popular_shows: 'shows' }[row] || '';
    if (row !== 'popular' && row !== 'this_week') return ''; // rows.js names a section's rows
    if (act.lx_shows) return row === 'popular' ? 'shows' : '';
    if (act.lx_cartoons) return 'multmovie';
    if (act.genres || act.keywords) return '';
    var kind = act.url === 'movie' ? plain ? 'movie' : 'films' : act.url === 'tv' ? plain ? 'tv' : 'series' : '';
    return kind && row === 'this_week' ? kind + '/week' : kind;
  }

  // The mirror's list for a kind; '': it has none
  function kpList(kind) {
    return { films: 'films', movie: 'films', tv: 'series', series: 'series', shows: 'shows', 'tv/week': 'weekSeries', 'series/week': 'weekSeries' }[kind] || '';
  }

  // A foreign title, neither in English nor in the interface's language, that nobody translated or fewer than seen voted for:
  // Indian films are high in the lists of every country Indians live in. spoken: the country's language
  function unknown(m, country, lang, spoken, seen) {
    var made = m.original_language;
    if (!made || made === 'en' || made === lang || made === spoken || lang === 'be' && made === 'ru') return false; // Belarusians watch Russian ones too
    if (has(m.origin_country, country)) return false;
    return (m.vote_count || 0) < seen || (m.title || m.name) === (m.original_title || m.original_name);
  }

  // A row of TMDB's own for the country: what is in its cinemas, what can be watched there. u: Lampa's path and query
  function regional(u, country) {
    if (/[?&](with_original_language|region|watch_region)=/.test(u)) return u;
    var more = /^movie\/(now_playing|popular|top_rated|upcoming)(\?|$)/.test(u) || /^discover\/.*[?&]with_release_type=/.test(u) ? 'region=' + country :
      /^discover\/(movie|tv)(\?|$)/.test(u) ? 'watch_region=' + country + '&with_watch_monetization_types=flatrate%7Cfree%7Cads%7Crent%7Cbuy' : '';
    return more ? u + (u.indexOf('?') < 0 ? '?' : '&') + more : u;
  }

  // «На этой неделе»: an episode out in the past week or in the next one
  function airs(m, now) {
    return [m.last_episode_to_air, m.next_episode_to_air].some(function (e) {
      return Math.abs(Date.parse(e && e.air_date) - now) <= 7 * 864e5;
    });
  }
  // @end filter-core

  // ---- the result: a source for Lampa's list screen (category_full) ----

  var SOURCE = 'lx_filter';

  function tmdb(url, params, life, ok, fail) {
    Lampa.Api.sources.tmdb.get(url, params, ok, fail, { life: life });
  }

  // TMDB's details of these titles, in their order; one that is gone or doesn't answer is left out. null: none came
  function details(f, ids, extra, done) {
    var got = [], left = ids.length, type = KINDS[f.cat].tv ? 'tv/' : 'movie/';
    if (!left) return done([]);
    var one = function () {
      if (--left) return;
      got = got.filter(Boolean);
      done(got.length ? got : null);
    };
    ids.forEach(function (id, i) {
      tmdb(type + id + extra, {}, 60 * 24, function (m) {
        if (m && m.id) got[i] = m;
        one();
      }, one);
    });
  }

  // JustWatch lets a page ask it only from localhost and a home network's address: inside an Android app (LampaX Mobile's page is
  // lampa.mx) the app asks, as the TV app does; opened by a domain name in a browser it is not to be had
  function justWatch(f, page, size, done) {
    var body = JSON.stringify(jwBody(f, page, size)), headers = { 'Content-Type': 'application/json' };
    if (window.AndroidJS && Lampa.Android && Lampa.Android.httpReq) {
      return Lampa.Android.httpReq({ url: JW, method: 'POST', headers: headers, post_data: body, timeout: 20000, dataType: 'json' }, {
        complite: function (json) { done(jwIds(json)); },
        error: function () { done(null); }
      });
    }
    var x = new XMLHttpRequest();
    x.open('POST', JW);
    x.timeout = 20000;
    x.setRequestHeader('Content-Type', headers['Content-Type']);
    x.onloadend = function () {
      var json = null;
      try { json = JSON.parse(x.responseText); } catch (e) {}
      done(jwIds(json));
    };
    x.send(body);
  }

  function todayStr() {
    var d = new Date();
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }

  // One page: done(titles, pages in all), null when there was no answer
  function load(f, page, done) {
    if (f.sort === 'in') return justWatch(f, page, 0, function (jw) {
      if (!jw) {
        Lampa.Noty.show(T('JustWatch не ответил. Назад, и откройте «{section}» снова.').replace('{section}', Lampa.Lang.translate('title_filter')));
        return done(null);
      }
      details(f, jw.ids, '?append_to_response=keywords', function (all) {
        done(all && all.filter(function (m) { return keeps(f, m); }), jw.last ? page : JW_PAGES);
      });
    });
    tmdb(query(f, todayStr()), { page: page }, 60 * 24, function (json) {
      var all = json.results || [], pages = Math.min(500, json.total_pages || 1);
      if (noAnime(f)) all = all.filter(function (m) { return m.original_language !== KINDS[f.cat].drop; });
      var end = function (list) { done(list && list.filter(function (m) { return allowed(f, m); }), pages); };
      // a list of films doesn't say where they are from
      if (f.not.length && !KINDS[f.cat].tv) details(f, all.map(function (m) { return m.id; }), '', end);
      else end(all);
    }, function () { done(null); });
  }

  // A page the filter emptied is passed over: with nothing on it Lampa would ask for no more
  function list(params, oncomplete, onerror) {
    load(params.lx_filter, params.page || 1, function (all, pages) {
      if (!all) return onerror();
      if (!all.length && params.page < pages) {
        params.page++;
        return list(params, oncomplete, onerror);
      }
      all.forEach(function (m) { m.source = 'tmdb'; });
      oncomplete({ results: all, page: params.page, total_pages: pages });
      setTimeout(function () { fill(params, pages); }, 1500); // Lampa takes the next page a second after the last at the soonest
    });
  }

  // Lampa asks for more when the list is scrolled to its end, and one shorter than the screen can't be: the filter thins pages out
  var FULL = 24;
  function fill(params, pages) {
    var comp = params.activity && params.activity.component;
    if (!comp || comp.destroyed || !comp.emit || !comp.items || comp.items.length >= FULL) return;
    var again = function (ms) { setTimeout(function () { fill(params, pages); }, ms); };
    if (Lampa.Activity.active() !== params) return again(3000); // a card is open over it
    if (comp.loaded && comp.loaded.length) { // a page is drawn six at a time, by the scroll
      comp.emit('scroll');
      return again(300);
    }
    if (params.page < pages) comp.emit('loadNext');
  }

  // ---- the rows of Home and the sections by a country ----

  var IN = 'lx_popular_country', ROWS = 'lx_popular';
  var LANGUAGE = /with_(original_language|networks)=/; // a row of one language or network (rus.js) keeps all its titles
  var silent = 0; // until when neither JustWatch nor the mirror is asked: one didn't answer, and every row would wait for it
  var mirror = null, mirrored = 0; // the mirror's answer, kept for an hour

  function usual() { // Russia's for those who read Russian: others took its films for a fault
    return ['ru', 'be'].indexOf(Lampa.Storage.get('language', 'ru')) >= 0 ? 'RU' : 'all';
  }
  function chosen() { // '': worldwide
    var c = Lampa.Storage.get(IN, usual());
    return has(JW_COUNTRIES, c) ? c : '';
  }
  function child() {
    var p = Lampa.Account && Lampa.Account.Permit;
    return !!(p && p.child_small);
  }
  function strange(m, c, seen) {
    var spoken = '';
    try { spoken = new Intl.Locale('und-' + c).maximize().language; } catch (e) {} // an old WebView
    return unknown(m, c, Lampa.Storage.get('tmdb_lang', Lampa.Storage.get('language', 'ru')), spoken, seen);
  }

  function kinopoisk(url, done) {
    if (mirror && Date.now() - mirrored < 36e5) return done(mirror);
    var net = new Lampa.Reguest();
    net.timeout(8000);
    net.silent(url, function (json) {
      mirror = json;
      mirrored = Date.now();
      done(json);
    }, function () { done(null); });
  }

  // One page of a kind in the country: done(titles, pages in all), null when there was no answer
  function popular(kind, c, page, done) {
    if (Date.now() < silent) return done(null);
    var none = function () { silent = Date.now() + 60000; done(null); };
    var f = { cat: kind.split('/')[0], genres: [], not: [], country: c }, week = kind !== f.cat, own = MIRROR[c];
    var give = function (ids, pages, votes, seen) {
      details(f, ids, '?append_to_response=keywords', function (all) {
        if (!all) return none();
        done(all.filter(function (m) {
          return keeps(f, m) && (m.vote_count || 0) >= votes && !strange(m, c, seen) && (own || !week || airs(m, Date.now()));
        }).map(function (m) {
          m.genre_ids = (m.genres || []).map(function (g) { return g.id; }); // as the lists have it
          m.source = 'tmdb';
          return m;
        }), pages);
      });
    };
    if (own) {
      if (!kpList(kind)) return done(null);
      return kinopoisk(own, function (json) {
        var ids = json && json[kpList(kind)];
        if (!Array.isArray(ids)) return none();
        give(ids.slice((page - 1) * 20, page * 20), Math.ceil(ids.length / 20), 0, 0);
      });
    }
    justWatch(f, page, week ? 60 : 30, function (jw) {
      if (!jw) return none();
      give(jw.ids, jw.last ? page : JW_PAGES, VOTES, SEEN);
    });
  }

  // Lampa's row with the country's titles in it: its own name, icon and look; its own titles when there was no answer
  function inCountry(row, kind, c) {
    var wrapped = function (call) {
      var own, ours, left = 2;
      var one = function () {
        if (--left) return;
        if (own && ours && ours.all.length) {
          own.results = ours.all;
          own.total_pages = ours.pages;
          own.source = ROWS; // «Ещё» goes on with the same list
          own.url = kind;
        }
        call(own);
      };
      row.call(this, function (json) { own = json; one(); });
      popular(kind, c, 1, function (all, pages) { ours = all && { all: all, pages: pages }; one(); });
    };
    wrapped.row_name = row.row_name; // the user's order of the rows goes by these
    wrapped.row_title = row.row_title;
    return wrapped;
  }

  // «Ещё»: a page the rules emptied is passed over
  function more(params, oncomplete, onerror) {
    popular(params.url, chosen(), params.page || 1, function (all, pages) {
      if (!all) return onerror();
      if (!all.length && params.page < pages) {
        params.page++;
        return more(params, oncomplete, onerror);
      }
      oncomplete({ results: all, page: params.page, total_pages: pages });
      setTimeout(function () { fill(params, pages); }, 1500);
    });
  }

  function rowsByCountry() {
    var values = { all: T('Во всём мире') };
    countries(JW_COUNTRIES).forEach(function (c) { values[c.code] = c.title; });
    Lampa.SettingsApi.addParam({
      component: 'interface',
      param: { name: IN, type: 'select', default: usual(), values: values },
      field: { name: T('Популярное в стране'), description: T('Главная, Фильмы, Сериалы, Шоу и Мультфильмы показывают популярное в этой стране (источник TMDB)') },
      onChange: function () { location.reload(); }
    });
    if (!Lampa.ContentRows || !Lampa.ContentRows.call) return;
    Lampa.Api.sources[ROWS] = { list: more };
    var own = Lampa.ContentRows.call;
    Lampa.ContentRows.call = function (screen, params, calls) {
      var c = chosen(), main = screen === 'main';
      var ours = c && params && params.source === 'tmdb' && Array.isArray(calls) && (main || screen === 'category') && !child();
      var swap = function () {
        var plain = String(Lampa.Storage.get('lx_no_animation', true)) === 'true'; // shows.js
        calls.forEach(function (row, i) {
          if (typeof row !== 'function') return;
          var kind = rowKind(main ? { component: 'main' } : params, row.row_name, plain);
          if (kind) calls[i] = inCountry(row, kind, c);
        });
      };
      if (ours && !main) swap(); // before shows.js wraps them
      var r = own.apply(this, arguments);
      if (ours && main) swap(); // by their names: «Популярные шоу» is there now
      return r;
    };
    // the screen asking: 'init' comes before its first rows are asked, 'start' when Back shows it again (as in shows.js)
    var shown = null;
    Lampa.Listener.follow('activity', function (e) { if (e.type === 'init' || e.type === 'start') shown = e.object; });
    var rowsOf = function (act) { // Home, a section, and the «Ещё» of a row of theirs (shows.js marks those)
      return !!act && act.source === 'tmdb' && (act.component === 'main' || act.component === 'category' ||
        act.component === 'category_full' && !!act.lx_kind) && !child();
    };
    var api = Lampa.TMDB.api;
    Lampa.TMDB.api = function (u) {
      var c = chosen();
      if (c && typeof u === 'string' && rowsOf(shown || Lampa.Activity.active())) u = regional(u, c);
      return api.apply(this, [u].concat([].slice.call(arguments, 1)));
    };
    // «Ещё» of those rows: without them too, as LampaX's list is one for a row and its «Ещё» (Workerless)
    var tmdbs = Lampa.Api.sources.tmdb, whole = tmdbs.list;
    tmdbs.list = function (params, oncomplete, onerror) {
      var c = chosen();
      if (!c || !rowsOf(params) || LANGUAGE.test(params.url)) return whole.apply(this, arguments);
      whole.call(this, params, function (json) {
        json.results = (json.results || []).filter(function (m) { return !strange(m, c, SEEN); });
        if (!json.results.length && params.page < json.total_pages) { // a page the rules emptied is passed over
          params.page++;
          return tmdbs.list(params, oncomplete, onerror);
        }
        oncomplete(json);
        setTimeout(function () { fill(params, json.total_pages); }, 1500);
      }, onerror);
    };
    // TMDB's own rows (genres, years, in cinemas): without the foreign titles few have seen
    Lampa.Listener.follow('line', function (e) {
      var d = e.data, c = chosen();
      if (!c || e.type !== 'create' && e.type !== 'append' || !Array.isArray(e.items) || !d || d.source !== 'tmdb' || !d.url || LANGUAGE.test(d.url)) return;
      if (!rowsOf(shown || Lampa.Activity.active())) return;
      var out = function (m) { return !!m && !!m.id && strange(m, c, SEEN); };
      if (Array.isArray(d.results)) d.results = d.results.filter(function (m) { return !out(m); });
      e.items.slice().forEach(function (item) {
        if (!item || !out(item.data)) return;
        var el = item.render && item.render(true);
        if (el) $(el).remove();
        e.items.splice(e.items.indexOf(item), 1);
      });
    });
  }

  // ---- the menu ----

  function countryName(code) {
    try { return new Intl.DisplayNames([Lampa.Storage.get('language', 'ru')], { type: 'region' }).of(code) || code; } catch (e) {}
    var key = 'country_' + code.toLowerCase(), name = Lampa.Lang.translate(key); // an old WebView: Lampa's own names
    return name === key ? code : name;
  }
  function countries(codes) {
    return codes.map(function (c) { return { title: countryName(c), code: c }; }).sort(function (a, b) { return a.title.localeCompare(b.title); });
  }

  var not, sort, country = ''; // our rows, kept while Lampa runs, as Lampa keeps its own
  function rows() {
    if (not) return;
    not = { title: T('Исключить страны'), items: countries(MAKERS) };
    not.items.forEach(function (c) { c.checkbox = true; });
    sort = {
      title: Lampa.Lang.translate('filter_sorted'),
      items: [{ title: Lampa.Lang.translate('title_popular'), sort: '', selected: true }, { title: T('Популярное в стране'), sort: 'in' },
        { title: T('По рейтингу'), sort: 'rating' }, { title: T('Самые новые'), sort: 'new' }, { title: T('По числу оценок'), sort: 'votes' }]
    };
  }
  function picked(items) { return items.filter(function (a) { return a.selected; })[0] || items[0]; }
  function checked(items) { return items.filter(function (a) { return a.checked; }); }
  function said(items) {
    return items.map(function (a) { return a.title; }).join(', ') || Lampa.Lang.translate('nochoice');
  }

  // Lampa's rows, in its order: start, type, rating, genre, language, year
  function read(own) {
    var rate = picked(own[2].items), year = picked(own[5].items), years = String(year.title).split('-').map(Number); // «2026-2021»
    return {
      cat: picked(own[1].items).cat,
      rating: rate.start ? [rate.start] : rate.voite ? rate.voite.split('-').map(Number) : null,
      genres: checked(own[3].items).map(function (g) { return g.id; }),
      langs: checked(own[4].items).map(function (l) { return l.code; }),
      years: year.any ? null : [years[years.length - 1], years[0]],
      span: years.length > 1,
      not: checked(not.items).map(function (c) { return c.code; }),
      sort: picked(sort.items).sort,
      country: country
    };
  }

  function search(own) {
    var f = read(own), now = Lampa.Activity.active();
    var to = { url: query(f, todayStr()), title: Lampa.Lang.translate('title_filter'), component: 'category_full', source: SOURCE, card_type: true, page: 1, lx_filter: f };
    Lampa.Controller.toggle('content');
    if (now && now.component === 'category_full' && now.source === SOURCE) Lampa.Activity.replace(to, true);
    else Lampa.Activity.push(to);
  }

  function extend(params, show) {
    var own = params.items, choose = params.onSelect, type = own[1];
    rows();
    if (!type.items.some(function (t) { return t.cat === 'shows'; })) type.items.splice(4, 0, { title: T('Шоу'), cat: 'shows' });
    var cat = picked(type.items).cat, genres = own[3];
    genres.items.forEach(function (g) { if (!offers(cat, g.id)) g.checked = false; });
    var offered = { title: genres.title, items: genres.items.filter(function (g) { return offers(cat, g.id); }) };
    var open = function () {
      offered.subtitle = said(checked(offered.items));
      not.subtitle = said(checked(not.items));
      var by = picked(sort.items);
      sort.subtitle = by.sort === 'in' ? T('Популярное в стране: {country}').replace('{country}', countryName(country)) : by.title;
      show(params);
    };
    var by = function (a) {
      sort.items.forEach(function (s) { s.selected = s === a; });
      open();
    };
    params.items = own.slice(0, 3).concat(offered, own.slice(4), not, sort);
    params.onSelect = function (a) {
      if (a.search) return search(own);
      if (a !== sort) return choose.apply(this, arguments); // Lampa's own list of a row, ours too
      show({
        title: sort.title, items: sort.items, onBack: open,
        onSelect: function (s) {
          if (s.sort !== 'in') return by(s);
          show({
            title: s.title,
            items: countries(JW_COUNTRIES).map(function (c) { c.selected = c.code === country; return c; }),
            onSelect: function (c) { country = c.code; by(s); },
            onBack: open
          });
        }
      });
    };
    open();
  }

  function start() {
    Lampa.Api.sources[SOURCE] = { list: list };
    rowsByCountry();
    var own = Lampa.Select.show;
    Lampa.Select.show = function (params) {
      var i = params && params.items, account = Lampa.Account;
      var ours = i && i.length === 6 && i[0].search && i[1].items && i[1].items[0].cat === 'movie' && // Lampa's filter without CUB's rows
        !(account && account.Permit && account.Permit.child_small);
      var self = this, show = function (p) { return own.call(self, p); };
      return ours ? extend(params, show) : own.apply(this, arguments);
    };
  }

  if (window.appready) start();
  else {
    Lampa.Listener.follow('app', function (e) {
      if (e.type === 'ready') start();
    });
  }
})();

(function () {
  'use strict';

  // The Russian text -> [English, Ukrainian, Belarusian]; any other interface language reads English
  var SAY = {
    'Аниме сезона': ['Anime of the season', 'Аніме сезону', 'Анімэ сезона'],
    'Онгоинги': ['Ongoing', 'Онґоінги', 'Ангаінгі'],
    'Популярное': ['Popular', 'Популярне', 'Папулярнае'],
    'Топ 100': ['Top 100', 'Топ 100', 'Топ 100'],
    'Фильмы': ['Films', 'Фільми', 'Фільмы'],
    'Случайное': ['Random', 'Випадкове', 'Выпадковае'],
    'Сезон ': ['Season ', 'Сезон ', 'Сезон '],
    'Сезоны ': ['Seasons ', 'Сезони ', 'Сезоны '],
    ' · в Lampa — внутри сериала': [' · in Lampa: inside the series', ' · у Lampa — всередині серіалу', ' · у Lampa — унутры серыяла'],
    '«{name}» — в Lampa нет отдельной карточки. Ищи в сериале: «Спецвыпуски» (сезон 0)': ['“{name}” has no page of its own in Lampa. Look in the series: Specials (season 0)', '«{name}» — у Lampa немає окремої картки. Шукай у серіалі: «Спецвипуски» (сезон 0)', '«{name}» — у Lampa няма асобнай карткі. Шукай у серыяле: «Спецвыпускі» (сезон 0)'],
    ', серия ': [', episode ', ', серія ', ', серыя '],
    '«{name}» нет в Kodik': ['“{name}” is not on Kodik', '«{name}» немає в Kodik', '«{name}» няма ў Kodik'],
    'Онлайн': ['Online', 'Онлайн', 'Анлайн'],
    'YummyAnime: не удалось получить данные': ['YummyAnime: could not get the data', 'YummyAnime: не вдалося отримати дані', 'YummyAnime: не ўдалося атрымаць даныя'],
    'Случайное аниме': ['Random anime', 'Випадкове аніме', 'Выпадковае анімэ'],
    'YummyAnime не ответил. Назад и откройте снова.': ['YummyAnime did not answer. Go back and open it again.', 'YummyAnime не відповів. Поверніться назад і відкрийте знову.', 'YummyAnime не адказаў. Вярніцеся назад і адкрыйце зноў.'],
    'YummyAnime: «{name}» не найдено в TMDB': ['YummyAnime: “{name}” was not found on TMDB', 'YummyAnime: «{name}» не знайдено в TMDB', 'YummyAnime: «{name}» не знойдзена ў TMDB'],
    'Сериал': ['Series', 'Серіал', 'Серыял'],
    'Полнометражный фильм': ['Feature film', 'Повнометражний фільм', 'Поўнаметражны фільм'],
    'Спешл': ['Special', 'Спешл', 'Спешл'],
    'Короткометражный фильм': ['Short film', 'Короткометражний фільм', 'Кароткаметражны фільм'],
    'Малометражный сериал': ['Short series', 'Малометражний серіал', 'Маламетражны серыял'],
    'Неизвестно': ['Unknown', 'Невідомо', 'Невядома'],
    'адаптация манги': ['manga adaptation', 'адаптація манґи', 'адаптацыя мангі'],
    'адаптация ранобэ': ['light novel adaptation', 'адаптація ранобе', 'адаптацыя ранобэ'],
    'адаптация игры': ['game adaptation', 'адаптація гри', 'адаптацыя гульні'],
    'продолжение': ['sequel', 'продовження', 'працяг'],
    'предыстория': ['prequel', 'передісторія', 'перадгісторыя'],
    'дополнение': ['extra', 'доповнення', 'дадатак'],
    'spinoff (ответвление сюжета)': ['spin-off', 'спін-оф', 'спін-оф'],
    'ответвление сюжета': ['spin-off', 'спін-оф', 'спін-оф'],
    'альтернативная история': ['alternative story', 'альтернативна історія', 'альтэрнатыўная гісторыя'],
    'оригинальная история': ['original story', 'оригінальна історія', 'арыгінальная гісторыя'],
    'изначальная история': ['the first story', 'початкова історія', 'першапачатковая гісторыя'],
    'компиляция сериала': ['series recap', 'компіляція серіалу', 'кампіляцыя серыяла'],
    'кроссовер': ['crossover', 'кросовер', 'красовер'],
    'перезапуск основной истории': ['reboot', 'перезапуск основної історії', 'перазапуск асноўнай гісторыі']
  };
  function T(ru) {
    var lang = Lampa.Storage.get('language', 'ru'), said = SAY[ru];
    return lang === 'ru' || !said ? ru : said[lang === 'uk' ? 1 : lang === 'be' ? 2 : 0];
  }

  if (window.yummyani_plugin_ready) return;
  window.yummyani_plugin_ready = true;

  var LIMIT = 20;
  var STORE = 'yummyani_tmdb5'; // v5: MAL id -> TMDB via arm.haglund.dev before title search
  var ICON = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><circle cx="100.3" cy="100.3" r="82.8" style="fill:#333"/><path style="fill:#F66" d="M100.3 0C44.9 0 0 44.9 0 100.4c0 31.7 14.7 59.9 37.6 78.3.5.4 1.1.9 1.6 1.3 1 .8 2 1.6 3.1 2.3q3.6 2.55 7.5 4.8c14.8 8.6 32.1 13.6 50.5 13.6 26.5 0 50.6-10.3 68.5-27.1 1.7-1.6 3.4-3.3 5-5l.6-.6c.5-.5 1-1.1 1.4-1.6 15.4-17.6 24.7-40.7 24.7-66C200.7 44.9 155.8 0 100.3 0m76.4 101.9c-.3 14.3-4.5 27.7-11.6 39-.4.7-.8 1.3-1.3 2-4.8 7.1-10.7 13.3-17.5 18.5-.5.4-1.1.8-1.6 1.2-12.1 8.7-26.9 13.9-42.9 14.2-11.3.2-22-2-31.7-6.2-.6-.3-1.2-.5-1.8-.8-7-3.3-13.5-7.5-19.1-12.7-.5-.5-1-.9-1.5-1.4-14.2-13.6-23.2-32.6-23.6-53.8-.2-10.4 1.7-20.4 5.3-29.5.4-1.1.9-2.2 1.4-3.3.4-.9.9-1.9 1.3-2.8C35 60.4 38.7 54.9 43 50c.1-.2.3-.4.5-.5.7-.8 1.4-1.5 2.1-2.3a76.23 76.23 0 0 1 53.3-23.1c1.9 0 3.9 0 5.8.1q5.85.3 11.4 1.5c18.5 3.9 34.6 14.5 45.5 29.1.6.9 1.3 1.7 1.9 2.6 4.6 6.8 8.2 14.4 10.4 22.5.3 1.3.7 2.5.9 3.8 1.1 4.9 1.7 10 1.8 15.2v3z"/><path style="fill:#F66" d="m27.6 68.4 37.3 47.4 11.4-26.3-33.9-43.1zm58.7 59h44.1l-15.1-36.8-6.6-16.1-7.2 17.1c-5.1 11.9-10.1 23.9-15.2 35.8m77.8 15.5 9.4 22.1-.6.6c-1.6 1.7-3.3 3.4-5 5l-19.4.1-3.1-7.3-1.6-3.8-4.3-10.2H77l-7.7 18.2-1.8 4.2-5.1 11.9-13.4.4q-3.9-2.25-7.5-4.8c-1.1-.7-2.1-1.5-3.1-2.3 2.8-6.4 5.6-12.9 8.4-19.3l1.5-3.6c5.5-12.8 11.1-25.5 16.6-38.3 3.8-8.8 7.6-17.5 11.4-26.3 9.2-21.1 18.3-42.2 27.5-63.3.4-1 .8-1.9 1.2-2.9l8.8 1.1 1.4 3.3 24 56.6 11.2 26.4 12.4 29.2zm15-68.8L150 111l-11-26 37-47.2z"/></svg>'; // ru.yummyani.me/favicon.svg
  var ORDER_ICON = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 5h2v2H3zm4 0h14v2H7zM3 11h2v2H3zm4 0h14v2H7zm-4 6h2v2H3zm4 0h14v2H7z"/></svg>';
  var DICE = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 300"><rect width="200" height="300" fill="#26282b"/>' +
    '<rect x="45" y="95" width="110" height="110" rx="18" fill="none" stroke="#fff" stroke-width="8"/>' +
    '<g fill="#fff"><circle cx="75" cy="125" r="10"/><circle cx="100" cy="150" r="10"/><circle cx="125" cy="175" r="10"/></g></svg>');
  var SECTIONS = [
    { title: 'Аниме сезона', feed: true },
    { title: 'Онгоинги', q: 'status=ongoing&sort=views&sort_forward=false' },
    { title: 'Популярное', q: 'sort=rating_counters&sort_forward=false' },
    { title: 'Топ 100', q: 'sort=top&sort_forward=true', max: 100 },
    { title: 'Фильмы', q: 'types=movie&sort=top&sort_forward=true' },
    { title: 'Случайное', q: 'sort=random', random: true }
  ];
  var RECS = [{ ai: true }, { ai: false }];
  // Labels as native (Lang.java) by the interface language.
  var TEXT = {
    yani_order: { ru: 'Порядок просмотра', uk: 'Порядок перегляду', be: 'Парадак прагляду', en: 'Watch order' },
    yani_order_title: { ru: 'Порядок просмотра · YummyAnime', uk: 'Порядок перегляду · YummyAnime', be: 'Парадак прагляду · YummyAnime', en: 'Watch order · YummyAnime' },
    yani_recs_ai: { ru: 'Рекомендации нейросети · YummyAnime', uk: 'Рекомендації нейромережі · YummyAnime', be: 'Рэкамендацыі нейрасеткі · YummyAnime', en: 'AI recommendations · YummyAnime' },
    yani_recs_users: { ru: 'Рекомендации зрителей · YummyAnime', uk: 'Рекомендації глядачів · YummyAnime', be: 'Рэкамендацыі гледачоў · YummyAnime', en: 'Viewer recommendations · YummyAnime' }
  };
  var lastFull = null; // the 'full' page built last: a late answer goes into it
  function tr(key) {
    return Lampa.Lang.translate(key);
  }

  var cache = {};

  // YummyAnime's data comes only from the static mirror of its API (EdemBey/yani-mirror, tools/yani-mirror.mjs there, rebuilt daily):
  // no request ever goes to api.yani.tv, old.yummyani.me or the helper. What the mirror lacks is an empty answer.
  var MIRROR = 'https://edembey.github.io/yani-mirror/'; // EdemBey/yani-mirror's Pages (its yani-data branch)
  var MIRROR_TTL = 3600000; // ms a fetched mirror file stays in memory

  // MIRROR-PURE-BEGIN (tools/yani-mirror.mjs runs this block too: the crawler and the plugin must shard alike)
  var MIRROR_SHARDS = 512;
  var MIRROR_ID_SHARDS = 1024; // recommendations and videos: by anime_id
  var MIRROR_IDX_SHARDS = 100;
  var MIRROR_LIST_CHUNK = 100; // rows in one file of a section list

  function fnv(s) {
    var h = 0x811c9dc5;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
    }
    return h;
  }

  function pad(n, w) {
    var s = String(n);
    while (s.length < w) s = '0' + s;
    return s;
  }

  // Title key for the search index: what the plugin's own `norm` keeps.
  function normTitle(t) {
    return String(t || '').toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9぀-ヿ一-鿿]+/g, '');
  }

  function hex4(s) {
    var out = '';
    for (var i = 0; i < s.length; i++) out += pad(s.charCodeAt(i).toString(16), 4);
    return out;
  }

  // 'a/017.json' holds the full records of the urls whose hash falls there: {url: record}
  function recordFile(url) {
    return 'a/' + pad(fnv(url) % MIRROR_SHARDS, 3) + '.json';
  }

  // 'r/0017.json': {anime_id: {ai: [...], users: [...], _t}}
  function recsFile(id) {
    return 'r/' + pad(id % MIRROR_ID_SHARDS, 4) + '.json';
  }

  // 'v/0017.json': {anime_id: {v: [uploads with their skip timings], _t}}
  function videosFile(id) {
    return 'v/' + pad(id % MIRROR_ID_SHARDS, 4) + '.json';
  }

  // 'i/kp/42.json': {kinopoisk id: anime_url}; kind kp, sh (Shikimori), mal, or id (anime_id)
  function indexFile(kind, id) {
    return 'i/' + kind + '/' + pad(id % MIRROR_IDX_SHARDS, 2) + '.json';
  }

  // The first three characters of a normalised title pick the search shard: [[url, year, type, title, normalised title], ...]
  function searchFile(norm) {
    return norm.length < 3 ? '' : 's/' + hex4(norm.slice(0, 3)) + '.json';
  }

  // A section list (the query without limit/offset) is cut in files of MIRROR_LIST_CHUNK rows: 'l/<query>.<n>.json', n = offset / 100.
  function listFile(query, offset) {
    return 'l/' + query.replace(/[^a-z0-9_]+/gi, '-') + '.' + Math.floor((offset || 0) / MIRROR_LIST_CHUNK) + '.json';
  }

  // Which mirror file answers a request to api.yani.tv: {file, kind, key, ...} or null (the mirror has nothing for it).
  function mirrorPlan(path) {
    var m = /^(\/[a-z]+(?:\/[^?]+)?)(?:\?(.*))?$/.exec(path);
    if (!m) return null;
    var parts = m[1].split('/').slice(1);
    var args = {};
    var rest = [];
    (m[2] ? m[2].split('&') : []).forEach(function (kv) {
      var i = kv.indexOf('=');
      var k = i < 0 ? kv : kv.slice(0, i);
      var v = i < 0 ? '' : kv.slice(i + 1);
      args[k] = v;
      if (k !== 'limit' && k !== 'offset') rest.push(kv);
    });
    var id;
    if (parts[0] === 'feed' && parts.length === 1) return { kind: 'feed', file: 'feed.json' };
    if (parts[0] === 'search' && parts.length === 1 && args.q) {
      var q = normTitle(decodeURIComponent(args.q.replace(/\+/g, ' ')));
      return q.length < 3 ? null : { kind: 'search', file: searchFile(q), key: q, limit: +args.limit || 10 };
    }
    if (parts[0] !== 'anime') return null;
    if (parts.length === 2 && args.need_videos === 'false') {
      if (/^\d+$/.test(parts[1])) return { kind: 'index', file: indexFile('id', +parts[1]), key: parts[1], one: true }; // a reload keeps only the id
      return { kind: 'record', file: recordFile(parts[1]), key: parts[1] };
    }
    if (parts.length === 3 && parts[2] === 'videos' && /^\d+$/.test(parts[1])) {
      return { kind: 'videos', file: videosFile(+parts[1]), key: parts[1] };
    }
    if (parts.length === 3 && parts[2] === 'recommendations' && /^\d+$/.test(parts[1]) && args.from_ai) {
      return { kind: 'recs', file: recsFile(+parts[1]), key: parts[1], ai: args.from_ai === 'true' };
    }
    if (parts.length !== 1) return null;
    var ids = { kp_ids: 'kp', shikimori_ids: 'sh', mal_ids: 'mal' };
    for (var name in ids) {
      if (args[name] === undefined) continue;
      if (rest.length !== 1 || !/^\d+$/.test(args[name]) || !+args[name]) return null; // an id list or a filter mix
      id = +args[name];
      return { kind: 'index', file: indexFile(ids[name], id), key: String(id) };
    }
    if (args.sort === 'random' && rest.length === 1) return { kind: 'random', file: 'random.json', limit: +args.limit || 1 };
    if (!rest.length || args.q !== undefined) return null;
    var offset = +args.offset || 0;
    return { kind: 'list', file: listFile(rest.join('&'), offset), limit: +args.limit || 20, offset: offset };
  }

  // The query of «Аниме сезона»: the season yani's own home feed shows.
  function seasonQuery(top) {
    var year = 2000 + top.year;
    return 'season=' + top.season + '&from_year=' + year + '&to_year=' + year + '&sort=views&sort_forward=false';
  }
  // MIRROR-PURE-END

  var mfiles = {}; // file -> {t, data}; data === false: the mirror has no such file
  var mpending = {};

  function mirrorFetch(file, done) {
    var e = mfiles[file];
    if (e && Date.now() - e.t < MIRROR_TTL) return done(e.data);
    if (mpending[file]) return mpending[file].push(done);
    mpending[file] = [done];
    var net = new Lampa.Reguest();
    net.timeout(8000);
    var settle = function (data) {
      var waiting = mpending[file];
      delete mpending[file];
      if (Object.keys(mfiles).length > 60) mfiles = {};
      mfiles[file] = { t: Date.now(), data: data || false };
      waiting.forEach(function (cb) { cb(data || false); });
    };
    net.silent(MIRROR + file, settle, function () { settle(false); });
  }

  function pick(list, limit) {
    var out = [];
    var pool = list.slice();
    while (out.length < limit && pool.length) out.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
    return out;
  }

  // Answers the API call from the mirror: hit(response) or miss(). A title or file the mirror lacks is a miss, never a request elsewhere.
  function mirrorGet(path, hit, miss) {
    var plan = mirrorPlan(path);
    if (!plan || !MIRROR) return miss();
    mirrorFetch(plan.file, function (data) {
      if (!data) return plan.kind === 'list' && plan.offset >= MIRROR_LIST_CHUNK ? hit([]) : miss(); // past the last file: the end of the list
      var out;
      if (plan.kind === 'record') {
        out = data[plan.key];
      } else if (plan.kind === 'recs') {
        var r = data[plan.key];
        out = r && r[plan.ai ? 'ai' : 'users'];
      } else if (plan.kind === 'videos') {
        out = data[plan.key] && data[plan.key].v;
      } else if (plan.kind === 'feed') {
        out = data.top_carousel && { top_carousel: data.top_carousel };
      } else if (plan.kind === 'random') {
        out = pick(data, plan.limit);
      } else if (plan.kind === 'list') {
        var from = plan.offset % MIRROR_LIST_CHUNK;
        out = data.slice(from, from + plan.limit);
      } else if (plan.kind === 'search') {
        out = data.filter(function (e) { return e[4].indexOf(plan.key) === 0; }).slice(0, plan.limit).map(function (e) {
          return { anime_url: e[0], year: e[1], type: { alias: e[2] }, title: e[3] };
        });
      } else if (plan.kind === 'index') {
        var url = data[plan.key];
        if (!url) return miss();
        return mirrorGet('/anime/' + url + '?need_videos=false', function (rec) { hit(plan.one ? rec : [rec]); }, miss);
      }
      out ? hit(out) : miss();
    });
  }

  function get(path, ok, err, fresh) {
    if (cache[path] && !fresh) return ok(cache[path]);
    mirrorGet(path, function (response) {
      if (Object.keys(cache).length > 100) cache = {};
      if (!fresh) cache[path] = response;
      ok(response);
    }, function () {
      if (err) err();
    });
  }

  function yearOf(s) {
    return parseInt(String(s || '').slice(0, 4), 10) || 0;
  }

  function toCard(a) {
    var poster = a.poster && (a.poster.big || a.poster.medium || a.poster.fullsize) || '';
    var rating = typeof a.rating === 'number' ? a.rating : a.rating && a.rating.average || 0;
    var titles = [a.title].concat(a.other_titles || []).filter(function (t, i, all) {
      return t && all.indexOf(t) === i;
    });
    var card = {
      id: a.anime_id,
      source: 'yani',
      yani_url: a.anime_url,
      yani_titles: titles,
      yani_type: a.type && a.type.alias,
      yani_kind: a.type && T(a.type.name),
      yani_rel: a.data && a.data.text,
      yani_year: a.year || 0,
      kp: a.remote_ids && a.remote_ids.kp_id || 0,
      mal: a.remote_ids && (a.remote_ids.myanimelist_id || a.remote_ids.shikimori_id) || 0,
      img: poster.indexOf('//') === 0 ? 'https:' + poster : poster,
      vote_average: Math.round(rating * 10) / 10
    };
    var year = a.year ? String(a.year) : '';
    // Lampa picks tv/movie by the presence of original_name.
    if (a.type && a.type.alias === 'movie') {
      card.title = a.title;
      card.original_title = titles[1] || a.title;
      card.release_date = year;
    } else {
      card.name = a.title;
      card.original_name = titles[1] || a.title;
      card.first_air_date = year;
    }
    return card;
  }

  // Yani item -> TMDB {id, method}: MAL id through arm.haglund.dev, else title search.
  // Viewing-order items carry no remote_ids, so their full record (cached by `get`) gives the MAL id.
  function findTmdb(card, done) {
    var byTitle = function () { findTmdbByTitle(card, done); };
    var withMal = function (mal) {
      if (!mal) return byTitle();
      new Lampa.Reguest().silent('https://arm.haglund.dev/api/v2/ids?source=myanimelist&id=' + mal, function (ids) {
        if (!ids || !ids.themoviedb) return byTitle();
        // arm gives no media type for the TMDB id: an OVA/film kept inside a show has a season (0).
        var method = ids.media === 'MOVIE' && ids['themoviedb-season'] == null ? 'movie' : 'tv';
        var lang = Lampa.Storage.field('tmdb_lang') || 'ru';
        new Lampa.Reguest().silent(Lampa.TMDB.api(method + '/' + ids.themoviedb + '?language=' + lang + '&api_key=' + Lampa.TMDB.key()), function (r) {
          // A guessed type can hit an unrelated title with the same id: animation only, like the title search.
          if (!r || !r.id || !(r.genres || []).some(function (g) { return g.id === 16; })) return byTitle();
          var hit = { id: r.id, method: method, poster_path: r.poster_path, backdrop_path: r.backdrop_path };
          // Season 0 = a special inside the show: same routing as a loose title match (see insideShow).
          if (ids['themoviedb-season'] === 0) hit.loose = true;
          done(hit);
        }, function () {
          done(undefined); // network error: nothing gets cached
        });
      }, byTitle);
    };
    if (card.mal || !card.yani_url) return withMal(card.mal);
    get('/anime/' + card.yani_url + '?need_videos=false', function (a) {
      withMal(a.remote_ids && (a.remote_ids.myanimelist_id || a.remote_ids.shikimori_id));
    }, byTitle);
  }

  // Title search, animation only, prefer same type and year.
  function findTmdbByTitle(card, done) {
    var tv = !!card.original_name;
    var year = yearOf(card.release_date || card.first_air_date);
    var queries = (card.yani_titles || [card.title || card.name]).slice(1).concat((card.yani_titles || [])[0] || []);
    // TMDB keeps all seasons in one show: "Фрирен 2" / "Магическая битва: Смертельная миграция" -> base title.
    if (card.yani_type === 'tv') {
      queries = queries.concat(queries.map(function (q) {
        return q.replace(/\s*(\d+|[:—–]\s.*)$/, '');
      }).filter(function (q, i) {
        return q && q !== queries[i];
      }));
    }
    var lang = Lampa.Storage.field('tmdb_lang') || 'ru';
    var loose = null;
    var fallback = null; // tv only: a same-year other-type match, used if no show turns up
    var pack = function (r, guess) {
      var p = { id: r.id, method: r.media_type, poster_path: r.poster_path, backdrop_path: r.backdrop_path };
      if (guess) p.loose = true;
      return p;
    };

    (function next(i) {
      // A year match from any title beats a same-type guess ("NARUTO" alone finds Boruto first).
      if (i >= queries.length) return done(loose || fallback);
      var url = Lampa.TMDB.api('search/multi?query=' + encodeURIComponent(queries[i]) + '&language=' + lang + '&api_key=' + Lampa.TMDB.key());
      new Lampa.Reguest().silent(url, function (json) {
        var list = (json && json.results || []).filter(function (r) {
          return (r.media_type === 'tv' || r.media_type === 'movie') && (r.genre_ids || []).indexOf(16) >= 0;
        });
        var same = function (r) { return (r.media_type === 'tv') === tv; };
        var sameYear = function (r) { return yearOf(r.first_air_date || r.release_date) === year; };
        // A later TV season shares no year with its show (TMDB dates the show by season 1),
        // so a same-year movie (a recap film) must not win over the show itself.
        var hit = list.filter(function (r) { return same(r) && sameYear(r); })[0] ||
          (card.yani_type !== 'tv' && list.filter(sameYear)[0]);
        if (!fallback && list.filter(sameYear)[0]) fallback = pack(list.filter(sameYear)[0]);
        if (hit) return done(pack(hit));
        if (!loose && list.filter(same)[0]) loose = pack(list.filter(same)[0], true);
        next(i + 1);
      }, function () {
        done(undefined);
      });
    })(0);
  }

  // yani_url -> TMDB match (0 = searched, not found), kept across sessions.
  // Re-reads the store before writing: parallel enrich calls would otherwise drop each other's hits.
  function remember(entries) {
    var map = Lampa.Storage.get(STORE, '{}');
    if (Object.keys(map).length > 3000) map = {};
    for (var url in entries) map[url] = entries[url] || 0;
    Lampa.Storage.set(STORE, map);
  }

  // Gives yani cards Lampa's (TMDB) poster and backdrop; unmatched cards keep the yani poster.
  function enrich(cards, done) {
    var map = Lampa.Storage.get(STORE, '{}');
    var found = {};
    var dirty = false;
    var left = cards.length;
    if (!left) return done(cards);
    cards.forEach(function (card) {
      var apply = function (hit) {
        // 0 = searched, no TMDB card; undefined = not known yet (still loading or network error).
        if (hit !== undefined) card.tmdb = hit || 0;
        if (hit) {
          card.poster_path = hit.poster_path;
          card.backdrop_path = hit.backdrop_path;
        }
        if (--left === 0) {
          if (dirty) remember(found);
          done(cards);
        }
      };
      if (map[card.yani_url] !== undefined) return apply(map[card.yani_url]);
      findTmdb(card, function (hit) {
        if (hit !== undefined) {
          found[card.yani_url] = hit;
          dirty = true;
        }
        apply(hit);
      });
    });
  }

  // YaniScreen.drain (:229-248), Yani.card (:310-314): an anime with no TMDB title with a poster is left out of the rows.
  function shown(cards) {
    return cards.filter(function (c) { return c.yani_random || c.tmdb && c.tmdb.poster_path; });
  }

  // Seasons are separate yani pages but one Lampa (TMDB) card; KP id covers the unmatched ones.
  function keyOf(card) {
    return card.tmdb ? card.tmdb.method + card.tmdb.id : card.kp ? 'kp' + card.kp : 'y' + card.id;
  }

  // LampaX YaniOrder.sameShow (b73c3ce, the owner's call 2026-12-10): Kodik joins only the parts with this page's TMDB key
  // into one show's seasons; a part that is a film or a show of its own on TMDB stays apart.
  function sameShow(order, pageKey) {
    return order.filter(function (c) { return keyOf(c) === pageKey; }).map(function (c) { return c.yani_url; });
  }

  // LampaX YaniOrder.around: the parts Kodik may open in place of a picked one it lacks: this show's parts when the pick
  // is one of them, else the pick alone (a film or another show has no neighbour to stand in for it).
  function around(show, url) {
    return show.indexOf(url) >= 0 ? show : [url];
  }

  // Drops a card when any of its ids (TMDB, KP, yani) was already seen or belongs to this page.
  function uniq(cards, skip) {
    var seen = {};
    skip.forEach(function (k) { seen[k] = true; });
    return cards.filter(function (c) {
      var keys = [keyOf(c), 'y' + c.id];
      if (c.kp) keys.push('kp' + c.kp);
      if (keys.some(function (k) { return seen[k]; })) return false;
      keys.forEach(function (k) { seen[k] = true; });
      return true;
    });
  }

  function seasonNumbers(movie) {
    return (movie.seasons || []).map(function (x) { return x.season_number; }).filter(function (n) { return n > 0; }).sort(function (x, y) { return x - y; });
  }

  // @module order-merge
  // LampaX YaniOrder.viewOrder (YaniOrder.java:229-272): consecutive TV seasons of this show merge into «Сезон N» / «Сезоны A–B»
  // (title/range/score meta); any other part is its own row. season > 0 marks a season block (OK opens Lampa's episodes there).
  var EXPLICIT_SEASON = /(?:season\s+(\d+)|(\d+)(?:st|nd|rd|th)\s+season|(\d+)(?:-й)?\s+сезон|сезон\s+(\d+))/i;
  var SAME_SEASON_PART = /(?:\b(?:part|cour)\s*\d+|(?:^|[^a-zа-яё0-9])часть\s*\d+|\d+\s*часть)/i; // no \b on Cyrillic: JS's is ASCII only;

  function explicitSeason(c) {
    var list = [c.title || c.name, c.yani_rel];
    for (var i = 0; i < list.length; i++) {
      var m = list[i] && EXPLICIT_SEASON.exec(list[i]);
      if (m) return +(m[1] || m[2] || m[3] || m[4]);
    }
    return 0;
  }

  // YaniOrder.seasonOf (:182-196): the TMDB season of this show a tv entry belongs to, clamped to the seasons TMDB has.
  function seasonOf(order, target, seasons, pageKey) {
    var cur = 0;
    for (var i = 0; i < order.length; i++) {
      var c = order[i];
      if (c.yani_type !== 'tv') continue;
      if (c.tmdb && keyOf(c) !== pageKey) continue;
      var n = explicitSeason(c);
      if (n > 0) cur = n;
      else if (cur === 0) cur = 1;
      else if (!SAME_SEASON_PART.test(c.title || c.name || '')) cur++;
      if (c === target) break;
    }
    if (cur <= 0) cur = 1;
    if (!seasons.length) return cur;
    if (seasons.indexOf(cur) >= 0) return cur;
    return cur > seasons[seasons.length - 1] ? seasons[seasons.length - 1] : seasons[0];
  }

  function orderItems(order, currentId, pageKey, showName, seasons) {
    var tvOf = function (c) { return c.yani_type === 'tv' && (c.id === currentId || keyOf(c) === pageKey); };
    var vote = function (c) { return c.vote_average ? '★ ' + c.vote_average : ''; };
    var out = [];
    var i = 0;
    while (i < order.length) {
      var c = order[i];
      if (seasons.length && tvOf(c)) {
        var from = seasonOf(order, c, seasons, pageKey);
        var to = from;
        var sel = c.id === currentId;
        var yMin = c.yani_year;
        var yMax = yMin;
        var score = vote(c);
        var j = i + 1;
        for (; j < order.length && tvOf(order[j]); j++) {
          var next = order[j];
          var sn = seasonOf(order, next, seasons, pageKey);
          if (sn < from) from = sn;
          if (sn > to) to = sn;
          if (next.id === currentId) sel = true;
          if (next.yani_year > 0) {
            if (!yMin || next.yani_year < yMin) yMin = next.yani_year;
            if (next.yani_year > yMax) yMax = next.yani_year;
          }
          if (!score) score = vote(next);
        }
        var info = [c.yani_kind, yMin > 0 ? (yMin === yMax ? yMin : yMin + '–' + yMax) : ''].filter(Boolean).join(', ');
        if (score) info += (info ? ' · ' : '') + score;
        out.push({ title: (out.length + 1) + '. ' + (from === to ? T('Сезон ') + from : T('Сезоны ') + from + '–' + to), subtitle: info, selected: sel, card: c, season: from });
        i = j;
      } else {
        var meta = [c.yani_kind, T(c.yani_rel), c.yani_year].filter(Boolean).join(', ');
        if (c.vote_average) meta += ' · ★ ' + c.vote_average;
        if (insideShow(c, pageKey)) meta += T(' · в Lampa — внутри сериала');
        out.push({ title: (out.length + 1) + '. ' + shortTitle(c.title || c.name, showName), subtitle: meta, selected: c.id === currentId, card: c, season: 0 });
        i++;
      }
    }
    return out;
  }
  // @end order-merge

  // A special/OVA/ONA that TMDB has no card for: it matched its show (TMDB keeps it in season 0),
  // by a same-type guess or by sharing the show's year on the show's own page.
  function insideShow(card, pageKey) {
    return !!(card.tmdb && card.tmdb.method === 'tv' && card.yani_type !== 'tv' && card.yani_type !== 'movie' &&
      (card.tmdb.loose || pageKey === undefined || keyOf(card) === pageKey));
  }

  // LampaX YaniOrder.ovas (the owner's call 2026-12-06): the viewing order's parts TMDB keeps inside this show (its own tv id,
  // or no TMDB card at all), main seasons (tv) and movies left out; they are the «OVA» entry of the season list.
  function ovaList(order, pageKey, showName) {
    return order.filter(function (c) {
      return c.yani_type !== 'tv' && c.yani_type !== 'movie' && (!c.tmdb || keyOf(c) === pageKey);
    }).map(function (c) {
      return { url: c.yani_url, title: shortTitle(c.title || c.name, showName), kind: c.yani_kind || '', year: c.yani_year || 0, vote: c.vote_average || 0, rel: c.yani_rel || '', img: c.img || '' };
    });
  }

  // LampaX YaniOrder.shortTitle: the show's own title (or the part before its colon) taken off an OVA's name, if something remains.
  function shortTitle(title, showName) {
    title = String(title || '');
    var base = String(showName || '').trim();
    var colon = base.indexOf(':');
    var names = colon >= 4 ? [base, base.slice(0, colon).trim()] : [base];
    for (var i = 0; i < names.length; i++) {
      var p = names[i];
      if (p.length < 3 || title.toLowerCase().indexOf(p.toLowerCase()) !== 0) continue;
      if (p.length < title.length && /[0-9A-Za-z\u00C0-\u024F\u0400-\u04FF]/.test(title.charAt(p.length))) continue;
      var rest = title.slice(p.length).replace(/^[\s:\-\u2013\u2014\/\u00B7.,]+/, '').trim();
      if (rest.length >= 2) return rest;
    }
    return title;
  }

  // Tells where such an entry is inside the show: season 0 episode by English title, else by unique air year.
  function specialNote(card) {
    var name = card.title || card.name;
    var say = function (ep) {
      Lampa.Noty.show(T('«{name}» — в Lampa нет отдельной карточки. Ищи в сериале: «Спецвыпуски» (сезон 0)').replace('{name}', name) + (ep ? T(', серия ') + ep : ''));
    };
    get('/anime/' + card.yani_url + '?need_videos=false', lookup, function () { lookup({}); });

    function lookup(full) {
      var titles = (full.other_titles || []).concat(name).join(' | ').toLowerCase();
      var url = Lampa.TMDB.api('tv/' + card.tmdb.id + '/season/0?language=en&api_key=' + Lampa.TMDB.key());
      new Lampa.Reguest().silent(url, function (json) {
        var eps = json && json.episodes || [];
        // Short names ("OVA", "Recap") would match any title.
        var hit = eps.filter(function (e) { return e.name && e.name.length >= 8 && titles.indexOf(e.name.toLowerCase()) >= 0; })[0];
        var sameYear = eps.filter(function (e) { return yearOf(e.air_date) === card.yani_year; });
        if (!hit && sameYear.length === 1) hit = sameYear[0];
        say(hit && hit.episode_number);
      }, function () {
        say(0);
      });
    }
  }

  function looksAnime(movie) {
    var animated = (movie.genres || []).some(function (g) { return g.id === 16; });
    return animated && ['ja', 'zh', 'ko'].indexOf(movie.original_language) >= 0;
  }

  // TMDB/CUB card -> yani anime_url: by KP id when the card has one, else by title + year.
  function findYani(movie, done) {
    // Non-animation pages must not wait for yani (CUB cards carry a KP id on every movie).
    if (!(movie.genres || []).some(function (g) { return g.id === 16; })) return done(null);
    var kp = +(movie.kinopoisk_id || movie.kp_id);
    if (kp) {
      return get('/anime?limit=1&kp_ids=' + kp, function (list) {
        list.length ? done(list[0].anime_url) : byTitle();
      }, byTitle);
    }
    byTitle();

    function byTitle() {
      if (!looksAnime(movie)) return done(null);
      var tv = !!(movie.original_name || movie.name);
      var year = yearOf(movie.first_air_date || movie.release_date);
      // yani is a Russian site: its search hits the Russian title first, the original is a fallback.
      var queries = [movie.name || movie.title, movie.original_name || movie.original_title].filter(Boolean);
      // Search is fuzzy (a Japanese title returns any film of that year), so the name must match too.
      var norm = function (t) {
        return String(t || '').toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9\u3040-\u30ff\u4e00-\u9fff]+/g, '');
      };
      var alt = movie.alternative_titles || {};
      var names = [movie.title, movie.name, movie.original_title, movie.original_name].concat((alt.titles || alt.results || []).map(function (t) {
        return t.title;
      })).map(norm).filter(function (t) {
        return t.length >= 3;
      });
      // 2 = same name, 1 = one name starts the other ("Title" vs "Title | Часть 2"), 0 = other anime.
      var score = function (titles) {
        var best = 0;
        titles.forEach(function (title) {
          var t = norm(title);
          if (t.length < 3) return;
          names.forEach(function (n) {
            if (n === t) best = 2;else if (best < 1 && (n.indexOf(t) === 0 || t.indexOf(n) === 0)) best = 1;
          });
        });
        return best;
      };

      (function next(i) {
        if (i >= queries.length) return done(null);
        get('/search?limit=10&q=' + encodeURIComponent(queries[i]), function (list) {
          var near = list.filter(function (a) {
            return Math.abs((a.year || 0) - year) <= 1;
          }).slice(0, 5);
          if (!near.length) return next(i + 1);
          var scores = [];
          var left = near.length;

          var pick = function () {
            var top = Math.max.apply(null, scores);
            if (!top) return next(i + 1);
            var pool = near.filter(function (a, k) {
              return scores[k] === top;
            });
            var hit = pool.filter(function (a) {
              return (a.type && a.type.alias !== 'movie') === tv && a.year === year;
            })[0] || pool[0];
            done(hit.anime_url);
          };

          // Search results carry only the Russian title; other languages live in the anime record.
          near.forEach(function (a, k) {
            var own = score([a.title]);
            var settle = function (value) {
              scores[k] = value;
              if (--left === 0) pick();
            };
            if (own === 2) return settle(2);
            get('/anime/' + a.anime_url + '?need_videos=false', function (full) {
              settle(Math.max(own, score([full.title].concat(full.other_titles || []))));
            }, function () {
              settle(own);
            });
          });
        }, function () {
          next(i + 1);
        });
      })(0);
    }
  }

  // done({order, ai, users}) for the anime on this page, or done(null) when it is not on yani.
  function yaniData(movie, pageKey, url, done) {
    var withUrl = function (url) {
      if (!url) return done(null);
      get('/anime/' + url + '?need_videos=false', function (anime) {
        var order = anime.viewing_order && anime.viewing_order.length > 1 ? anime.viewing_order.map(toCard) : [];
        var lists = [];
        var left = RECS.length;
        RECS.forEach(function (r, i) {
          var take = function (recs) {
            lists[i] = (Array.isArray(recs) ? recs : []).map(toCard);
            if (--left === 0) finish();
          };
          get('/anime/' + anime.anime_id + '/recommendations?from_ai=' + r.ai, take, take);
        });

        function finish() {
          var sent = false;
          var send = function () {
            if (sent) return;
            sent = true;
            var self = [pageKey, 'y' + anime.anime_id];
            if (anime.remote_ids && anime.remote_ids.kp_id) self.push('kp' + anime.remote_ids.kp_id);
            done({
              order: order.length ? orderItems(order, anime.anime_id, pageKey, movie.name || movie.title, seasonNumbers(movie)) : [],
              ai: uniq(lists[0], self),
              users: uniq(lists[1], self),
              // Franchise entry pages for the Kodik balancer: seasons and OVA are separate there.
              urls: order.map(function (c) { return c.yani_url; }),
              show: sameShow(order, pageKey),
              shikimori: anime.remote_ids && anime.remote_ids.shikimori_id ? [anime.remote_ids.shikimori_id] : [],
              ovas: ovaList(order, pageKey, movie.name || movie.title)
            });
          };
          // TMDB posters are cosmetic: a cold cache needs dozens of searches, so wait at most 1 s
          // and let the rest fill the cache for next time (cards keep their yani posters meanwhile).
          enrich(order.concat(lists[0], lists[1]), send);
          setTimeout(send, 1000);
        }
      }, function () {
        done(null);
      });
    };

    url ? withUrl(url) : findYani(movie, withUrl);
  }

  // Lampa overwrites recomend/simular titles with its own; this keeps ours.
  function row(title, results) {
    var r = { results: results };
    Object.defineProperty(r, 'title', { get: function () { return title; }, set: function () {}, enumerable: true });
    return r;
  }

  // Runs before Lampa builds the page, so yani lists take the place of Lampa's recommendations/similar.
  function wrapFull(name) {
    var src = Lampa.Api.sources[name];
    if (!src || !src.full) return;
    var orig = src.full;
    src.full = function (params, oncomplete, onerror) {
      orig.call(src, params, function (data) {
        var called = false;
        var finish = function (res) {
          if (called) {
            // The 3 s timer won (a cold yani lookup is slower than that): put the answer into the live page.
            if (res && (res.order.length || res.ai.length || res.users.length) && lastFull && lastFull.data === data && params === Lampa.Activity.active()) addLate(lastFull, data, res, pageKey);
            return;
          }
          called = true;
          // The user left the page while we waited: don't build into a dead activity.
          if (params.component === 'full' && params !== Lampa.Activity.active()) return;
          if (res && (res.ai.length || res.users.length)) {
            delete data.recomend;
            delete data.simular;
            if (res.ai.length) data.recomend = row(tr('yani_recs_ai'), res.ai);
            if (res.users.length) data.simular = row(tr('yani_recs_users'), res.users);
          }
          if (res && res.urls.length) {
            data.movie.yani_order_urls = res.urls;
            data.movie.yani_show_urls = res.show;
            data.movie.yani_shikimori = res.shikimori;
            data.movie.yani_ovas = res.ovas;
          }
          if (res && res.order.length) {
            data.yani_order = res.order;
            data.yani_page = pageKey;
          }
          oncomplete(data);
        };
        // Never hold the page longer than this; it then opens with Lampa's rows only.
        setTimeout(finish, 3000);
        if (!data || !data.movie) return finish();
        var pageKey = (params.method || (data.movie.name ? 'tv' : 'movie')) + data.movie.id;
        yaniData(data.movie, pageKey, params.yani_url, finish);
      }, onerror);
    };
  }

  // A yani answer after the page is built, as a live change (no rebuild: it would add a history entry, drop the
  // focus and strand an open Select): the button into the row, the yani rows in place of TMDB's two.
  function addLate(e, data, res, pageKey) {
    try {
      if (res.urls.length) {
        data.movie.yani_order_urls = res.urls;
        data.movie.yani_show_urls = res.show;
        data.movie.yani_shikimori = res.shikimori;
      }
      if (res.order.length) {
        data.yani_order = res.order;
        data.yani_page = pageKey;
        addOrderButton(e);
        // Lampa binds hover/click only to what is .selector when the controller collects; the start buttons do it again on toggle.
        if (Lampa.Controller.enabled().name === 'full_start') Lampa.Controller.toggle('full_start');
      }
      if (!res.ai.length && !res.users.length) return;
      var link = e.link;
      var rows = link.rows;
      [data.recomend, data.simular].forEach(function (old) {
        var i = old ? rows.map(function (r) { return r[1]; }).indexOf(old) : -1;
        if (i < 0) return;
        if (link.items[i]) link.items.splice(i, 1)[0].destroy();
        rows.splice(i, 1);
      });
      var built = link.items.length >= rows.length; // all rows exist already: the new ones are made now, else Lampa makes them on scroll
      if (res.ai.length) rows.push(['cards', row(tr('yani_recs_ai'), res.ai)]);
      if (res.users.length) rows.push(['cards', row(tr('yani_recs_users'), res.users)]);
      if (built) {
        link.fragment = document.createDocumentFragment();
        rows.slice(link.items.length).forEach(function (r) { link.emit('createAndAppend', r); });
        link.scroll.append(link.fragment);
      }
    } catch (x) {
      console.log('yummyani late', x && x.message);
    }
  }

  function addOrderButton(e) {
    var buttons = e.body.find('.full-start-new__buttons, .full-start__buttons').first();
    if (!buttons.length || buttons.find('.button--yani-order').length) return;
    var btn = $('<div class="full-start__button selector button--yani-order">' + ORDER_ICON + '<span>' + tr('yani_order') + '</span></div>');
    btn.on('hover:enter', function () {
      var ctrl = Lampa.Controller.enabled().name;
      Lampa.Select.show({
        title: tr('yani_order_title'),
        items: e.data.yani_order,
        onSelect: function (a) {
          // YaniFilm.pick (:143-149): a TV season block opens Lampa's episodes screen on that season.
          if (a.season) return Lampa.Activity.push({ url: '', title: Lampa.Lang.translate('title_episodes'), component: 'episodes', card: e.data.movie, season: a.season, page: 1 });
          var own = a.card.tmdb === 0 || insideShow(a.card, e.data.yani_page);
          // YaniFilm.pick (:151-155): an OVA/special inside this show or with no TMDB card opens its «Где смотреть» (openPart).
          if (!a.selected && a.card.yani_type !== 'tv' && own) return window.YummyAnime.openPart(e.data.movie, a.card.yani_url, a.card.title || a.card.name);
          // This page itself or a part of its show: Kodik has each part as its own entry, so open it straight on that part.
          if (a.selected || own || keyOf(a.card) === e.data.yani_page) return openKodik(a.card, e.data.movie);
          // Own TMDB page: open it as usual.
          Lampa.Activity.push({ url: '', component: 'full', id: a.card.id, method: a.card.original_name ? 'tv' : 'movie', card: a.card, source: 'yani' });
        },
        onBack: function () {
          Lampa.Controller.toggle(ctrl);
        }
      });
    });
    var play = buttons.find('.button--play');
    play.length ? play.after(btn) : buttons.append(btn);
  }

  // Opens the Kodik balancer straight on one yani part (online_mod reads `yani_only_shikimori`).
  // The TMDB card is kept as-is, so watch history and resume keep working.
  function openKodik(card, base) {
    get('/anime/' + card.yani_url + '?need_videos=false', function (a) {
      var shiki = a.remote_ids && a.remote_ids.shikimori_id;
      if (!shiki) return Lampa.Noty.show(T('«{name}» нет в Kodik').replace('{name}', a.title || card.title));
      var movie = {};
      for (var k in base) movie[k] = base[k];
      movie.yani_only_shikimori = shiki;
      var parts = around(base.yani_show_urls || base.yani_order_urls || [], card.yani_url);
      movie.yani_show_urls = parts;
      movie.yani_part_index = parts.indexOf(card.yani_url);
      Lampa.Activity.push({
        url: '',
        title: T('Онлайн'),
        component: 'online_mod',
        page: 1,
        search: a.title,
        balancer: 'kodik',
        movie: movie
      });
    }, function () {
      Lampa.Noty.show(T('YummyAnime: не удалось получить данные'));
    });
  }

  function randomCard() {
    return { id: 'random', source: 'yani', yani_random: true, title: T('Случайное аниме'), img: DICE };
  }

  // Lampa's own continue row hides Japanese shows outside its anime category screen.
  // Adds them back: stock new-episode cards stay first, the rest in history order, stock cap 19.
  function mergeAnime(results) {
    var fav = Lampa.Favorite;
    var anime = fav && fav.continues ? fav.continues('anime') : [];
    var seen = {};
    results.forEach(function (c) { seen[c.id] = true; });
    var all = results.concat(anime.filter(function (c) { return !seen[c.id]; }));
    var order = {};
    (fav && fav.get ? fav.get({ type: 'history' }) || [] : []).forEach(function (c, i) {
      if (!(c.id in order)) order[c.id] = i;
    });
    var back = window.lx_news && window.lx_news.back ? window.lx_news.back().map(function (c) { return c.id; }) : []; // a new episode after «Просмотрено» (news.js)
    var rank = function (c) { return back.indexOf(c.id) >= 0 ? back.indexOf(c.id) - back.length : c.id in order ? order[c.id] : 1e9 + all.indexOf(c); };
    var fresh = all.filter(function (c) { return c.subscribe; });
    var rest = all.filter(function (c) { return !c.subscribe; }).sort(function (a, b) { return rank(a) - rank(b); });
    return fresh.concat(rest).slice(0, 19);
  }

  // No url: the row is history, not a pageable yani list.
  function continueAnime() {
    var results = mergeAnime([]);
    return results.length ? { title: Lampa.Lang.translate('title_continue'), results: results } : null;
  }

  var source = {
    title: 'YummyAnime',
    category: function (params, oncomplete, onerror) {
      var parts = SECTIONS.map(function (s) {
        return function (call) {
          // Current season comes from yani's own home feed: same titles, switches season by itself.
          if (s.feed) return get('/feed', function (feed) {
            var top = feed && feed.top_carousel;
            if (!top || !top.items || !top.items.length) return call();
            var q = seasonQuery(top);
            enrich(top.items.map(toCard), function (cards) {
              call({ title: T(s.title), url: q, source: 'yani', results: shown(cards), total_pages: 2 });
            });
          }, function () {
            call();
          });
          get('/anime?limit=' + LIMIT + '&' + s.q, function (list) {
            enrich(list.map(toCard), function (cards) {
              cards = shown(cards);
              if (s.random && cards.length) cards.unshift(randomCard());
              // YaniScreen.java:255-295: the Random row has the dice only, no More tile
              call({ title: T(s.title), url: s.q, source: 'yani', results: cards, total_pages: s.random ? 1 : 2 });
            });
          }, function () {
            call();
          }, s.random);
        };
      });
      // ContentRows only reach tmdb/cub category screens, so our screen adds the row itself.
      var cont = continueAnime();
      if (cont) parts.unshift(function (call) {
        call(cont);
      });
      function load(ok, err) {
        Lampa.Api.partNext(parts, parts.length, ok, err);
      }
      load(oncomplete, function () {
        if (onerror) onerror();
        // YaniScreen.java:241-245: every section failed and no card is shown
        setTimeout(function () {
          var act = Lampa.Activity.active();
          var html = act && act.activity && act.activity.render && act.activity.render();
          if (html && html.find) html.find('.empty__title').text(T('YummyAnime не ответил. Назад и откройте снова.')).end().find('.empty__descr').text('');
        }, 0);
      });
      return load;
    },
    list: function (params, oncomplete, onerror) {
      var page = params.page || 1;
      var section = SECTIONS.filter(function (s) { return s.q === params.url; })[0] || {};
      var pages = section.max ? Math.ceil(section.max / LIMIT) : Infinity;
      get('/anime?limit=' + LIMIT + '&offset=' + (page - 1) * LIMIT + '&' + params.url, function (list) {
        enrich(list.map(toCard), function (cards) {
          oncomplete({ results: shown(cards), page: page, total_pages: list.length < LIMIT || page >= pages ? page : page + 1 });
        });
      }, onerror, section.random);
    },
    full: function (params, oncomplete, onerror) {
      var tries = 3;
      var fail = function (card) {
        if (params.card && params.card.yani_random && --tries > 0) return random();
        Lampa.Noty.show(T('YummyAnime: «{name}» не найдено в TMDB').replace('{name}', card.title || card.name || ''));
        // Lampa's full onError reads status.blocked, so it needs an object.
        if (onerror) onerror({});
      };
      var open = function (card, found) {
        if (!found) return fail(card);
        // Opened from a row: still say where the special is inside the show.
        card.tmdb = found;
        if (insideShow(card)) specialNote(card);
        // The activity continues as a normal TMDB card; yani_url keeps the exact yani match.
        params.id = found.id;
        params.method = found.method;
        params.source = 'tmdb';
        params.yani_url = card.yani_url;
        Lampa.Api.sources.tmdb.full(params, oncomplete, onerror);
      };
      var search = function (card, full) {
        findTmdb(full, function (found) {
          if (found !== undefined) {
            var entry = {};
            entry[card.yani_url] = found;
            remember(entry);
          }
          open(card, found);
        });
      };
      var resolve = function (card) {
        // YaniFilm.java:223-249: a stored 0 (searched, not on TMDB) is a known answer, not searched again
        var known = card.tmdb !== undefined ? card.tmdb : Lampa.Storage.get(STORE, '{}')[card.yani_url];
        if (known !== undefined) return open(card, known);
        // List items carry only the Russian title; the full record has other_titles for the TMDB search.
        get('/anime/' + card.yani_url + '?need_videos=false', function (a) {
          search(card, toCard(a));
        }, function () {
          search(card, card);
        });
      };
      var random = function () {
        get('/anime?limit=1&sort=random', function (list) {
          list.length ? resolve(toCard(list[0])) : fail({});
        }, function () {
          if (onerror) onerror({});
        }, true);
      };
      // A reload or Back: Lampa keeps only ?card=<anime_id>&media=&source=yani, no card. The record is asked by that id; an OVA page
      // (marked by openPart) is rebuilt as «Где смотреть», any other title goes the usual way to its TMDB card.
      if (!params.card || !params.card.yani_url && !params.card.yani_random) {
        return get('/anime/' + params.id + '?need_videos=false', function (a) {
          var mark = Lampa.Storage.get(PARTS, '{}')[a.anime_id];
          var show = function () {
            return showPart(a, mark && { yani_show_urls: mark.urls }, mark && mark.shared);
          };
          if (mark && show()) return;
          params.card = toCard(a);
          var was = fail;
          fail = function (card) {
            if (show()) return; // not on TMDB, but a part with ids to ask a source with
            was(card);
          };
          resolve(params.card);
        }, function () {
          Lampa.Noty.show(T('YummyAnime: не удалось получить данные'));
          if (onerror) onerror({});
        });
      }
      params.card && params.card.yani_random ? random() : resolve(params.card || {});
    }
  };

  // Shikimori ids of the whole viewing order for the Kodik balancer (online_mod).
  // Starter page's own id is already known; other parts need their record, cached by `get`.
  function shikimoriIds(movie, done) {
    var urls = (movie.yani_show_urls || movie.yani_order_urls || []).slice(); // Kodik's parts: this show's only (sameShow)
    // Viewing-order sequence matters: Kodik seasons are numbered in this order.
    var own = (movie.yani_shikimori || []).slice();
    var ids = new Array(urls.length);
    var i = 0;
    var running = 0;
    var closed = false;
    var timer = setTimeout(finish, 3000);

    function finish() {
      if (closed) return;
      closed = true;
      clearTimeout(timer);
      if (urls.length) return done(ids);
      // No order urls: the page's own id is all we have.
      var out = [];
      own.forEach(function (id) {
        id = +id;
        if (id && out.indexOf(id) < 0) out.push(id);
      });
      done(out);
    }

    function tick() {
      if (closed) return;
      while (running < 4 && i < urls.length) {
        running++;
        (function (index) {
          get('/anime/' + urls[index] + '?need_videos=false', function (a) {
            if (a.remote_ids && a.remote_ids.shikimori_id) ids[index] = a.remote_ids.shikimori_id;
            running--;
            tick();
          }, function () {
            running--;
            tick();
          });
        })(i++);
      }
      if (!running && i >= urls.length) finish();
    }

    urls.length ? tick() : finish();
  }

  window.YummyAnime = window.YummyAnime || {};
  window.YummyAnime.shikimoriIds = shikimoriIds;
  // one OVA/special of the card's viewing order, opened on Kodik (the «OVA» entry of «По сериям»' season list)
  // @module ova-part
  // LampaX YaniFilm.ova: the OVA as a film of its own for «Где смотреть», from the part's yani record `a` (response of
  // /anime/<url>): its Shikimori id (Kodik, limited to this part, its neighbours from the viewing order `base`), its Kinopoisk
  // id (Alloha), title, original title, year, description. Its id is the part's own (source yani), so its watch marks are
  // not the show's. shared: its Kinopoisk id is the show's (sharedKp), left out. Null: nothing to ask a source with.
  function partCard(a, base, url, shared) {
    var ids = a && a.remote_ids || {};
    var shiki = +ids.shikimori_id || 0;
    if (!a || !(shiki || +ids.kp_id)) return null;
    var kp = shared ? 0 : +ids.kp_id || 0;
    var parts = (base && (base.yani_show_urls || base.yani_order_urls) || []);
    parts = parts.indexOf(url) >= 0 ? parts : [url];
    var poster = a.poster && (a.poster.big || a.poster.medium || a.poster.fullsize) || '';
    var other = a.other_titles && a.other_titles[0] || '';
    return {
      id: a.anime_id,
      source: 'yani',
      yani_url: url,
      title: a.title || '',
      original_title: other || a.title || '',
      release_date: a.year ? String(a.year) : '',
      overview: a.description || '',
      img: poster.indexOf('//') === 0 ? 'https:' + poster : poster,
      kinopoisk_id: kp || undefined,
      kp_id: kp || undefined,
      genres: [{ id: 16, name: 'Animation' }],
      original_language: 'ja',
      yani_only_shikimori: shiki || undefined,
      yani_part_index: parts.indexOf(url),
      yani_show_urls: parts,
      // the part's own MAL id (Shikimori's is the same): the TorBox plugin asks a film's torrents by the Kitsu id made from it,
      // as the TV app does for an OVA; not the show's
      yani_shikimori: +ids.myanimelist_id || shiki ? [String(+ids.myanimelist_id || shiki)] : []
    };
  }
  // YummyAnime files some specials under their show's Kinopoisk id (Mashle's «Mysterious Letter»: 5332447), and Alloha answered it
  // with the show, whose first episode played (LampaX AllohaApi.ovaKp). Such an id is known to be another title's, or is the card's own.
  function sharedKp(a, show, ask, done) {
    var kp = +(a.remote_ids && a.remote_ids.kp_id) || 0;
    if (!kp || kp === show) return done(!!kp);
    ask('/anime?limit=1&kp_ids=' + kp, function (list) {
      done(!!(list && list[0] && list[0].anime_url && list[0].anime_url !== a.anime_url));
    }, function () { done(false); });
  }
  // @end ova-part

  // An OVA/special of the card's viewing order: online_mod's «Где смотреть» for it (the TV app's WhereScreen for an OVA);
  // without online_mod's screen, or without an id to ask with, straight on Kodik as before.
  var partBusy = '';
  var PARTS = 'yummyani_parts';
  // an OVA page in place of the one being opened (the reload of its URL): false without online_mod's screen or an id to ask with
  function showPart(a, base, shared) {
    var card = partCard(a, base, a.anime_url, shared);
    if (!card || !Lampa.Component.get('online_mod_variants')) return false;
    Lampa.Activity.replace({ url: '', title: card.title, component: 'online_mod_variants', card: card, name: '', page: 1 });
    return true;
  }
  window.YummyAnime.openPart = function (movie, url, title) {
    if (partBusy === url) return; // OK pressed again while its record is asked
    partBusy = url;
    var from = Lampa.Activity.active();
    get('/anime/' + url + '?need_videos=false', function (a) {
      sharedKp(a, window.online_mod_kp_of ? window.online_mod_kp_of(movie) : 0, get, function (shared) {
        partBusy = '';
        if (Lampa.Activity.active() !== from) return; // Back pressed meanwhile: nothing opens over another screen
        var card = partCard(a, movie, url, shared);
        if (!card || !Lampa.Component.get('online_mod_variants')) return openKodik({ yani_url: url, title: title }, movie);
        var marks = Lampa.Storage.get(PARTS, '{}'); // so a reload of ?card=<id>&source=yani knows this id is an OVA page
        marks[card.id] = { urls: card.yani_show_urls, shared: shared };
        if (Object.keys(marks).length > 200) marks = {};
        Lampa.Storage.set(PARTS, JSON.stringify(marks));
        Lampa.Activity.push({ url: '', title: card.title, component: 'online_mod_variants', card: card, name: '', page: 1 });
      });
    }, function () {
      partBusy = '';
      Lampa.Noty.show(T('YummyAnime: не удалось получить данные'));
    });
  };

  // @module ova-select
  // LampaX Episodes.seasonsSheet: Lampa's «Season» select on the episodes screen lists the seasons from the first and
  // «OVA» (the card's yani_ovas) after the last; Lampa lists them last to first with no OVA. Null: not a season select.
  function seasonSelectItems(items, ovas, current) {
    if (!items || !items.length || !ovas || !ovas.length) return null;
    for (var i = 0; i < items.length; i++) if (!items[i] || typeof items[i].season !== 'number') return null;
    var out = items.slice().sort(function (a, b) { return a.season - b.season; });
    out.push({ title: 'OVA', subtitle: String(ovas.length), ova: true, selected: current === 'ova' });
    return out;
  }

  // The OVAs as one season of Lampa's episodes screen (LampaX Episodes.ovasOf): the header «OVA» with the count, a row
  // per OVA (its picture, «title · kind year») that open(o) answers. Lampa fills row.params itself, so its onEnter is
  // swapped on the way out.
  function ovaMeta(o) {
    return [o.vote ? '★ ' + o.vote : '', o.year || '', o.kind, T(o.rel)].filter(Boolean).join(' • ');
  }
  function ovaSeason(ovas, open, count) {
    return {
      name: 'OVA',
      // Lampa sets the screen's season count from this: the real one, so Left and the select still reach every season
      seasons_count: count,
      overview: '',
      vote_average: 0,
      air_date: '',
      episodes: ovas.map(function (o, i) {
        var kept = {};
        var ep = {
          episode_number: i + 1,
          // not 0: Lampa's mark of a row is made from its season and number, and TMDB's specials (season 0) have the same numbers
          season_number: 'ova',
          // YaniOrder.ovaMeta (:274-283): «★ vote • year • kind • relation» after the title (Lampa's row has no second text line)
          name: o.title + (ovaMeta(o) ? ' · ' + ovaMeta(o) : ''),
          // a dated row: Lampa greys out and counts the days to an undated one; the year is all YummyAnime gives
          air_date: (o.year || 2000) + '-01-01',
          runtime: 0,
          img: o.img || ''
        };
        Object.defineProperty(ep, 'params', {
          enumerable: true,
          get: function () {
            var p = {};
            for (var k in kept) p[k] = kept[k];
            p.onEnter = function () { open(o); };
            return p;
          },
          set: function (v) { kept = v || {}; }
        });
        return ep;
      })
    };
  }

  // The season Left/Right goes to from `current` (a number, or 'ova' after the last season); null at either end.
  function seasonNeighbour(current, step, total, hasOva) {
    var order = [];
    for (var i = 1; i <= total; i++) order.push(i);
    if (hasOva) order.push('ova');
    var at = order.indexOf(current) + step;
    return order.indexOf(current) < 0 || at < 0 || at >= order.length ? null : order[at];
  }

  // LampaX Episodes.zeroOf: the «00» row above episode 1 (no name: Lampa writes «Серия 0»).
  function zeroEpisode(season, card) {
    return { episode_number: 0, season_number: season, name: '', air_date: '', runtime: 0, original_name: card.original_name };
  }
  // A copy of Lampa's season data with the «00» row first: the data is Lampa's cached TMDB answer, never written to.
  function withZero(d, row) {
    var out = {};
    for (var k in d) out[k] = d[k];
    out.episodes = [row].concat(d.episodes);
    if (d.episodes_original && d.episodes_original !== d.episodes) out.episodes_original = [row].concat(d.episodes_original);
    else if (d.episodes_original) out.episodes_original = out.episodes;
    return out;
  }
  // What Left/Right on the season header does: a key held down or pressed again while the screen is drawn again is taken
  // and does nothing; a season past either end is not taken (Lampa's own Left opens the menu).
  function seasonKey(to, repeat, busy) {
    if (repeat || busy) return to === null ? 'pass' : 'ignore';
    return to === null ? 'pass' : 'go';
  }
  // @end ova-select
  // online_mod's «По сериям» shows the OVAs as a season the same way
  window.YummyAnime.ovaSeason = function (card, count) {
    return ovaSeason(card.yani_ovas || [], function (o) { window.YummyAnime.openPart(card, o.url, o.title); }, count);
  };
  window.YummyAnime.zeroEpisode = zeroEpisode;

  // The episodes screen as the TV app's Episodes.java: «OVA» after the last season (a season-like list), Left/Right on the
  // season header between seasons and OVA, a season's «00» row when Kodik or Alloha have its episode 0.
  function wrapEpisodes() {
    var onEpisodes = function (card) {
      var act = Lampa.Activity.active();
      return act && act.component === 'episodes' && act.card && card && act.card.id === card.id ? act : null;
    };
    var ovas = function (act) { return act.card.yani_ovas || []; };
    var show = Lampa.Select.show;
    Lampa.Select.show = function (params) {
      var act = Lampa.Activity.active();
      var items = act && act.component === 'episodes' && act.card && params && seasonSelectItems(params.items, ovas(act), act.season);
      if (!items) return show.apply(this, arguments);
      var copy = {};
      for (var k in params) copy[k] = params[k];
      copy.items = items;
      copy.onSelect = function (a) {
        return params.onSelect.call(this, a.ova ? { season: 'ova', title: a.title } : a);
      };
      return show.call(this, copy);
    };

    // the screen being built (Lampa.Api.seasons is asked for it by season, before it is the active activity)
    var building = null;
    var made = Lampa.Component.get('episodes');
    Lampa.Component.add('episodes', function (object) {
      building = object;
      return made.apply(this, arguments);
    });
    var lastKey = 0;

    var seasons = Lampa.Api.seasons;
    Lampa.Api.seasons = function (card, from, done) {
      var mine = building && from && from.length === 1 && building.card && card && building.card.id === card.id &&
        from[0] === (building.season || Lampa.Utils.countSeasons(card));
      if (!mine) return seasons.apply(this, arguments);
      // the screen's own question, once: online_mod's prefetch and its own episodes screen ask for the same card and season
      var object = building;
      building = null;
      var season = from[0];
      if (season === 'ova') {
        var v = {};
        v.ova = ovaSeason(card.yani_ovas || [], function (o) { window.YummyAnime.openPart(card, o.url, o.title); },
          object.seasons_count || Lampa.Utils.countSeasons(card));
        return done(v);
      }
      var zero = window.online_mod_zero;
      return seasons.call(this, card, from, function (v) {
        var d = v && v[season];
        var has = function (list) { return list.some(function (e) { return e.episode_number === 0; }); };
        if (d && d.episodes && zero && season > 0 && !has(d.episodes_original || d.episodes)) {
          // a known answer goes into the list now; a late one redraws the screen when the focus is still on its header
          var sync = true;
          zero(card, season, function (hit) {
            if (!hit) return;
            if (sync) v[season] = withZero(d, zeroEpisode(season, card));
            else {
              var now = onEpisodes(card);
              if (now && (now.season || Lampa.Utils.countSeasons(card)) === season && $('.season-info.focus:not(.online-mod-allsrc)').length) Lampa.Activity.replace({ season: season });
            }
          });
          sync = false;
        }
        done(v);
      }, arguments[3], arguments[4]);
    };

    // Left/Right on the season header: the season before and after (OVA sits after the last season)
    document.addEventListener('keydown', function (e) {
      if (e.keyCode !== 37 && e.keyCode !== 39 || !$('.season-info.focus:not(.online-mod-allsrc)').length) return;
      var act = Lampa.Activity.active();
      if (!act || (act.component !== 'episodes' && act.component !== 'online_mod_episodes') || !act.card) return;
      var total = act.seasons_count || Lampa.Utils.countSeasons(act.card);
      var to = seasonNeighbour(act.season || Lampa.Utils.countSeasons(act.card), e.keyCode === 39 ? 1 : -1, total, ovas(act).length > 0);
      var what = seasonKey(to, e.repeat, Date.now() - lastKey < 600);
      if (what === 'pass') return;
      e.stopImmediatePropagation();
      e.preventDefault();
      if (what === 'go') {
        lastKey = Date.now();
        Lampa.Activity.replace({ season: to });
      }
    }, true);
  }
  window.YummyAnime.mirrorGet = mirrorGet; // online_mod's animeSkip reads the mirror through it

  function start() {
    Lampa.Lang.add(TEXT);
    wrapEpisodes();
    Lampa.Api.sources.yani = source;
    ['yummyani_tmdb', 'yummyani_tmdb2', 'yummyani_tmdb3', 'yummyani_tmdb4'].forEach(function (old) {
      if (Lampa.Storage.get(old, '')) Lampa.Storage.set(old, '');
    });

    Lampa.Menu.addButton(ICON, 'YummyAnime', function () {
      Lampa.Activity.push({ url: '', title: 'YummyAnime', component: 'category', source: 'yani', page: 1 });
    });

    // The stock continue row is private to core; its output is reachable only through ContentRows.call.
    if (Lampa.ContentRows && Lampa.ContentRows.call && !Lampa.ContentRows.yani_merged) {
      Lampa.ContentRows.yani_merged = true;
      var orig = Lampa.ContentRows.call;
      Lampa.ContentRows.call = function (screen, params, calls) {
        var before = calls ? calls.slice() : [];
        var r = orig.apply(this, arguments);
        if (screen === 'main' && calls) {
          var title = Lampa.Lang.translate('title_continue');
          calls.forEach(function (fn, i) {
            if (typeof fn !== 'function' || before.indexOf(fn) >= 0) return;
            calls[i] = function (call) {
              var rest = Array.prototype.slice.call(arguments, 1);
              return fn.apply(this, [function (data) {
                if (data && data.title === title && data.results) data.results = mergeAnime(data.results);
                return call.apply(this, arguments);
              }].concat(rest));
            };
            calls[i].row_name = fn.row_name; // the row's own, which Lampa and filter.js know it by
            calls[i].row_title = fn.row_title;
          });
          // Stock row returns nothing without non-Japanese shows; put ours in its slot (index 1).
          var fav = Lampa.Favorite;
          var row = !(params && (params.genres || params.keywords)) && fav && fav.continues && !fav.continues('tv').length && Lampa.Storage.get('content_rows_continue_watch', 'true') && continueAnime();
          if (row) {
            var line = function (call) { call(row); };
            line.row_name = 'continue_watch'; // the stock row's, for rows.js
            line.row_title = title;
            calls.splice(1, 0, line);
          }
        }
        return r;
      };
    }

    wrapFull('tmdb');
    wrapFull('cub');

    Lampa.Listener.follow('full', function (e) {
      if (e.type === 'complite') lastFull = e;
      if (e.type === 'complite' && e.body && e.data && e.data.yani_order) addOrderButton(e);
    });
  }

  if (window.appready) start();
  else {
    Lampa.Listener.follow('app', function (e) {
      if (e.type === 'ready') start();
    });
  }
})();

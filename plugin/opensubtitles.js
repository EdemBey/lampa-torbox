(function () {
  'use strict';
  if (window.lampa_opensubtitles_ready) return;
  window.lampa_opensubtitles_ready = true;

  var API = 'https://api.opensubtitles.com/api/v1';
  var statusCache = {};
  var searchCache = {};
  var searchPending = {};
  var current = null;
  var nativeSubs = [];
  var openSubs = [];
  var session = 0;
  var popularSource = null;
  var popularCache = {};
  var popularGeneration = 0;

  function storage(name, def) {
    try { return Lampa.Storage.get(name, def); } catch (e) { return def; }
  }
  function text(v) { return String(v == null ? '' : v).trim(); }
  function enabled() {
    var v = storage('opensubtitles_enabled', true);
    return v !== false && v !== 'false';
  }
  function server() {
    var value = text(storage('opensubtitles_server', '') || storage('online_mod_alloha_server', ''));
    if (!value || /^file:/i.test(value)) return '';
    return value.replace(/\/+$/, '');
  }
  var FLAGS = {
    'ab': 'ge',
    'af': 'za',
    'sq': 'al',
    'am': 'et',
    'ar': 'sa',
    'an': 'es',
    'hy': 'am',
    'as': 'in',
    'at': 'es',
    'az-az': 'az',
    'eu': 'es',
    'be': 'by',
    'bn': 'bd',
    'bs': 'ba',
    'br': 'fr',
    'bg': 'bg',
    'my': 'mm',
    'ca': 'es',
    'ze': 'cn',
    'zh-ca': 'hk',
    'zh-cn': 'cn',
    'zh-tw': 'tw',
    'hr': 'hr',
    'cs': 'cz',
    'da': 'dk',
    'pr': 'af',
    'nl': 'nl',
    'en': 'gb',
    'eo': 'un',
    'et': 'ee',
    'ex': 'es',
    'fi': 'fi',
    'fr': 'fr',
    'gd': 'gb',
    'gl': 'es',
    'ka': 'ge',
    'de': 'de',
    'el': 'gr',
    'he': 'il',
    'hi': 'in',
    'hu': 'hu',
    'is': 'is',
    'ig': 'ng',
    'id': 'id',
    'ia': 'fr',
    'ga': 'ie',
    'it': 'it',
    'ja': 'jp',
    'kn': 'in',
    'kk': 'kz',
    'km': 'kh',
    'ko': 'kr',
    'ku': 'iq',
    'lv': 'lv',
    'lt': 'lt',
    'lb': 'lu',
    'mk': 'mk',
    'ms': 'my',
    'ml': 'in',
    'ma': 'in',
    'mr': 'in',
    'mn': 'mn',
    'me': 'me',
    'nv': 'us',
    'ne': 'np',
    'se': 'no',
    'no': 'no',
    'oc': 'fr',
    'or': 'in',
    'fa': 'ir',
    'pl': 'pl',
    'pt-pt': 'pt',
    'pt-br': 'br',
    'pm': 'mz',
    'ps': 'af',
    'ro': 'ro',
    'ru': 'ru',
    'sx': 'in',
    'sr': 'rs',
    'sd': 'pk',
    'si': 'lk',
    'sk': 'sk',
    'sl': 'si',
    'so': 'so',
    'az-zb': 'ir',
    'es': 'es',
    'sp': 'es',
    'ea': 'mx',
    'sw': 'tz',
    'sv': 'se',
    'sy': 'sy',
    'tl': 'ph',
    'ta': 'in',
    'tt': 'ru',
    'te': 'in',
    'tm-td': 'tl',
    'th': 'th',
    'tp': 'un',
    'tr': 'tr',
    'tk': 'tm',
    'uk': 'ua',
    'ur': 'pk',
    'uz': 'uz',
    'vi': 'vn',
    'cy': 'gb'
  };
  function flagCode(lang) { var l = String(lang || '').toLowerCase(); return FLAGS[l] || (/^[a-z]{2}$/.test(l) ? l : ''); }
  function flagUrl(lang) { var code = flagCode(lang); return code ? 'https://flagcdn.com/w160/' + code + '.png' : ''; }

  function languageList() {
    var value = text(storage('opensubtitles_languages', 'ru,en')).toLowerCase();
    if (value === 'none') return [];
    var out = [];
    value.split(',').forEach(function (part) {
      part = part.trim();
      if (/^[a-z]{2,3}(?:-[a-z]{2,4})?$/.test(part) && out.indexOf(part) < 0) out.push(part);
    });
    return out;
  }
  function active() {
    try { return Lampa.Activity && Lampa.Activity.active ? Lampa.Activity.active() : null; } catch (e) { return null; }
  }
  function movie() {
    var a = active() || {};
    return a.movie || a.card || a.data && (a.data.movie || a.data.card) || {};
  }
  function pin() {
    var a = active() || {};
    return a.pin || a.watch_pin || a.episode && (a.episode.season_number || a.episode.episode_number ? a.episode : null) || {};
  }
  function number(value) {
    var n = parseInt(value, 10);
    return isNaN(n) || n < 0 ? 0 : n;
  }
  function episodeFromTitle(value) {
    var s = text(value);
    var m = /(?:^|[ ._-])S(\d{1,3})[ ._-]*E(\d{1,3})(?:$|[ ._-])/i.exec(s);
    if (m) return { season: number(m[1]), episode: number(m[2]) };
    m = /(?:сезон|season)\s*(\d+).*?(?:серия|episode|эпизод)\s*(\d+)/i.exec(s);
    return m ? { season: number(m[1]), episode: number(m[2]) } : null;
  }
  function metadata(item, card) {
    var m = card || movie();
    var p = card ? {} : pin();
    var fromTitle = episodeFromTitle(item && item.title);
    var season = number(item && (item.season_number != null ? item.season_number : item.season));
    var episode = number(item && (item.episode_number != null ? item.episode_number : item.episode));
    if (!season) season = number(p.season != null ? p.season : p.season_number);
    if (!episode) episode = number(p.episode != null ? p.episode : p.episode_number);
    if ((!season || !episode) && fromTitle) { season = fromTitle.season; episode = fromTitle.episode; }
    var movieTitle = text(m.original_title || m.title || m.name);
    var title = movieTitle || text(item && (item.original_title || item.title || item.name));
    var imdb = text(item && (item.imdb_id || item.imdb)) || text(m.imdb_id || m.imdb);
    var tmdb = text(item && (item.tmdb_id || item.tmdb)) || text(m.id && m.source !== 'kp' ? m.id : '');
    imdb = imdb.replace(/^tt/i, '');
    tmdb = /^\d+$/.test(tmdb) ? tmdb : '';
    if (!title && !imdb && !tmdb) return null;
    var key = (imdb ? 'imdb:' + imdb : tmdb ? 'tmdb:' + tmdb : 'title:' + title.toLowerCase()) + ':' + season + ':' + episode;
    var mediaType = season || episode || m.media_type === 'tv' || m.original_name || (m.name && !m.title && m.media_type !== 'movie') ? 'tv' : 'movie';
    return { title: title, imdb: imdb, tmdb: tmdb, season: season, episode: episode, mediaType: mediaType, key: key };
  }
  function query(meta, lang, limit) {
    var q = [];
    function add(k, v) { if (v !== undefined && v !== null && text(v)) q.push(encodeURIComponent(k) + '=' + encodeURIComponent(text(v))); }
    add('languages', lang);
    add('limit', limit || 20);
    if (meta.imdb && meta.season && meta.episode) add('parent_imdb_id', meta.imdb); else if (meta.imdb) add('imdb_id', meta.imdb);
    if (meta.tmdb) add('tmdb_id', meta.tmdb);
    if (meta.season) add('season_number', meta.season);
    if (meta.episode) add('episode_number', meta.episode);
    if (meta.title) add('query', meta.title);
    return q.join('&');
  }
  function request(url, method, body, key, done, fail) {
    fail = typeof fail === 'function' ? fail : function () {};
    var xhr = new XMLHttpRequest();
    xhr.open(method || 'GET', url, true);
    xhr.setRequestHeader('Accept', 'application/json');
    if (key) xhr.setRequestHeader('Api-Key', key);
    if (body) xhr.setRequestHeader('Content-Type', 'application/json');
    xhr.timeout = 15000;
    xhr.onload = function () {
      if (xhr.status < 200 || xhr.status >= 300) return fail(xhr.status);
      var value;
      try { value = JSON.parse(xhr.responseText); } catch (e) { return fail(0); }
      done(value);
    };
    xhr.onerror = xhr.ontimeout = function () { fail(0); };
    try { xhr.send(body ? JSON.stringify(body) : null); } catch (e) { fail(0); }
  }
  function helperStatus(base, done) {
    var cached = statusCache[base];
    if (cached && cached.until > Date.now()) return done(cached.ok);
    request(base + '/opensubtitles/status', 'GET', null, '', function (answer) {
      var ok = !!(answer && answer.enabled);
      statusCache[base] = { ok: ok, until: Date.now() + 300000 };
      done(ok);
    }, function () {
      statusCache[base] = { ok: false, until: Date.now() + 30000 };
      done(false);
    });
  }
  function resolveMetadata(meta, done) {
    if (!meta || meta.imdb || !meta.tmdb || !window.Lampa || !Lampa.TMDB || !Lampa.TMDB.api || !Lampa.TMDB.key) return done(meta);
    var m = movie();
    var type = meta.mediaType || (m && (m.name || m.original_name) ? 'tv' : 'movie');
    var url, tmdbKey;
    try { tmdbKey = typeof Lampa.TMDB.key === 'function' ? Lampa.TMDB.key() : Lampa.TMDB.key; url = Lampa.TMDB.api(type + '/' + meta.tmdb + '/external_ids?api_key=' + encodeURIComponent(tmdbKey)); } catch (e) { return done(meta); }
    request(url, 'GET', null, '', function (answer) {
      var imdb = text(answer && answer.imdb_id).replace(/^tt/i, '');
      if (imdb) {
        meta.imdb = imdb;
        meta.key = 'imdb:' + imdb + ':' + meta.season + ':' + meta.episode;
      }
      done(meta);
    }, function () { done(meta); });
  }
  function normalizeRows(answer, lang) {
    var rows = Array.isArray(answer && answer.items) ? answer.items : Array.isArray(answer && answer.data) ? answer.data : [];
    var out = [];
    rows.forEach(function (row) {
      var a = row && row.attributes || row || {};
      var files = Array.isArray(a.files) ? a.files : [];
      var file = row.fileId != null || row.file_id != null ? row : files[0];
      var id = file && (file.file_id != null ? file.file_id : file.fileId);
      if (!/^\d+$/.test(text(id))) return;
      var l = text(row.language || a.language || lang).toLowerCase();
      var release = text(row.release || a.release || a.feature_details && a.feature_details.title || file.file_name || file.fileName);
      out.push({
        fileId: parseInt(id, 10), via: row.via || '', language: l || lang, release: release,
        label: text(row.label || release || l || lang), forced: !!(row.forced || a.foreign_parts_only),
        hearingImpaired: !!(row.hearingImpaired || a.hearing_impaired),
        downloadCount: Number(row.downloadCount || a.download_count) || 0,
      });
    });
    out.sort(function (a, b) { return Number(b.forced) - Number(a.forced) || Number(b.downloadCount) - Number(a.downloadCount) || a.label.localeCompare(b.label); });
    return out;
  }
  function searchOne(meta, lang, done) {
    var base = server();
    var key = (base || 'direct') + '|' + meta.mediaType + '|' + meta.key + '|' + lang;
    var cached = searchCache[key];
    if (cached && cached.until > Date.now()) return done(cached.list.slice(), cached.summary);
    if (searchPending[key]) return searchPending[key].push(done);
    searchPending[key] = [done];
    var finish = function (list, summary) {
      var keys = Object.keys(searchCache);
      if (keys.length >= 300) delete searchCache[keys[0]];
      searchCache[key] = { list: list, summary: summary, until: Date.now() + (list.length || summary ? 300000 : 10000) };
      var waiting = searchPending[key] || [];
      delete searchPending[key];
      waiting.forEach(function (cb) { try { cb(list.slice(), summary); } catch (e) {} });
    };
    var askDirect = function () {
      var apiKey = text(storage('opensubtitles_api_key', ''));
      if (!apiKey) return finish([]);
      request(API + '/subtitles?' + query(meta, lang, 20), 'GET', null, apiKey, function (answer) { var list = normalizeRows(answer, lang); list.forEach(function (x) { x.via = 'direct'; }); finish(list); }, function () { finish([]); });
    };
    if (!base) return askDirect();
    var keyless = [];
    var doneKeyless = false;
    var finishKeyless = function (list) {
      if (doneKeyless) return;
      doneKeyless = true;
      keyless = list || [];
      helperStatus(base, function (available) {
        if (!available) return finish(keyless);
        request(base + '/opensubtitles/search?' + query(meta, lang, 20), 'GET', null, '', function (answer) {
          var extra = normalizeRows(answer, lang);
          extra.forEach(function (x) { x.via = 'helper'; });
          finish(keyless.concat(extra));
        }, function () { finish(keyless); });
      });
    };
    request(base + '/subtitles/search?' + query(meta, lang, lang ? 20 : 1) + '&type=' + meta.mediaType, 'GET', null, '', function (answer) {
      if (!lang) return finish([], answer);
      var list = normalizeRows(answer, lang);
      list.forEach(function (x) { x.via = 'subtitledb'; });
      finishKeyless(list);
    }, function () { if (lang) finishKeyless([]); else finish([]); });
  }
  function searchMeta(meta, done) {
    if (!meta) return done([]);
    var langs = languageList();
    var all = [], left = langs.length;
    if (!left) { langs = ['ru', 'en']; left = langs.length; }
    langs.forEach(function (lang) {
      searchOne(meta, lang, function (list) {
        all = all.concat(list);
        if (!--left) {
          var seen = {};
          all = all.filter(function (x) {
            var k = (x.via || '') + ':' + x.fileId + ':' + x.language;
            if (seen[k]) return false;
            seen[k] = true;
            return true;
          });
          done(all);
        }
      });
    });
  }
  function externalAndroid() {
    try { return !!(Lampa.Platform && Lampa.Platform.is && Lampa.Platform.is('android') && Lampa.Storage && Lampa.Storage.field && Lampa.Storage.field('player') === 'android'); } catch (e) { return false; }
  }
  function savedKey(meta, lang) { return 'opensubs_pick_' + meta.key + ':' + lang; }
  function savedId(meta, lang) { return text(storage(savedKey(meta, lang), '')); }
  function saveSelected() {
    if (!current || !current.meta || !current.installed) return;
    current.installed.some(function (item) {
      if (!item.selected || !item.osFileId) return false;
      if (current.saved !== item) {
        try { Lampa.Storage.set(savedKey(current.meta, item.language || ''), String(item.osFileId)); current.saved = item; } catch (e) {}
      }
      return true;
    });
  }
  function label(item) {
    var out = (item.via === 'subtitledb' ? 'SDB ' : 'OS ') + String(item.language || '').toUpperCase();
    if (item.forced) out += ' · Forced';
    if (item.hearingImpaired) out += ' · SDH';
    if (item.label) out += ' · ' + item.label.slice(0, 64);
    return out;
  }
  function subtitleUrl(item) {
    var base = server();
    if (!base || item.via === 'direct') return item.url || '';
    if (item.via === 'subtitledb') return base + '/subtitles/download.vtt?id=' + encodeURIComponent(item.fileId);
    return base + '/opensubtitles/download.vtt?file_id=' + encodeURIComponent(item.fileId);
  }
  var LANGUAGE_NAMES = { russian: 'ru', ukrainian: 'uk', english: 'en', belarusian: 'be', polish: 'pl', german: 'de', french: 'fr', spanish: 'es', italian: 'it', japanese: 'ja', chinese: 'zh', korean: 'ko', turkish: 'tr', portuguese: 'pt', arabic: 'ar' };
  function inferLanguage(track) {
    if (track && track.language) return String(track.language).toLowerCase();
    var value = String(track && (track.label || track.name || track.title) || '').toLowerCase();
    var m = /\(([^)]+)\)/.exec(value);
    var name = m ? m[1].trim() : value;
    if (LANGUAGE_NAMES[name]) return LANGUAGE_NAMES[name];
    for (var key in LANGUAGE_NAMES) if (name.indexOf(key) >= 0) return LANGUAGE_NAMES[key];
    return '';
  }
  function decorateTrackObject(track) {
    if (!track || (track.__opensubsDraw && track.onDraw)) return track;
    var lang = inferLanguage(track);
    if (!lang) return track;
    track.language = lang;
    var oldDraw = track.onDraw;
    track.onDraw = function (node) {
      if (oldDraw) try { oldDraw(node); } catch (e) {}
      drawTrack(node, track);
    };
    track.__opensubsDraw = true;
    return track;
  }

  function drawTrack(node, track) {
    var title = node && node.find ? node.find('.selectbox-item__title') : null;
    var src = flagUrl(track && track.language);
    if (!title || !title.length || !src) return;
    title.empty();
    $('<img>').addClass('opensubs-track-flag').attr({ src: src, alt: track.language, loading: 'lazy' }).appendTo(title);
    $('<span>').text(track.label || track.language.toUpperCase()).appendTo(title);
  }
  function buildTrack(item, url) {
    var track = { label: label(item), url: url, language: item.language, flagCode: flagCode(item.language), opensubtitles: true, osFileId: item.fileId, forced: item.forced, hearingImpaired: item.hearingImpaired, saved: !!item.saved };
    track.onDraw = function (node) { drawTrack(node, track); };
    return track;
  }
  function materializeDirect(meta, items, done) {
    var direct = items.filter(function (x) { return x && x.via === 'direct'; });
    if (!direct.length) return done([]);
    var picked = direct.filter(function (x) { return savedId(meta, x.language) && String(x.fileId) === savedId(meta, x.language); })[0] || direct[0];
    downloadDirect({ osFileId: picked.fileId }, function (url) {
      done(url ? [buildTrack(picked, url)] : []);
    });
  }

  function languageRank(lang) {
    var list = languageList();
    var i = list.indexOf(String(lang || '').toLowerCase());
    return i < 0 ? list.length + 1 : i;
  }
  function makeTracks(items, meta) {
    var out = [];
    items.forEach(function (item) {
      var saved = savedId(meta, item.language);
      item.saved = saved && String(item.fileId) === saved;
      var url = subtitleUrl(item);
      if (!url) return;
      out.push(buildTrack(item, url));
    });
    out.sort(function (a, b) { return languageRank(a.language) - languageRank(b.language) || Number(b.saved) - Number(a.saved) || a.label.localeCompare(b.label); });
    return out;
  }
  function sourceTracks(data) {
    var list = data && Array.isArray(data.subtitles) ? data.subtitles : [];
    return list.filter(function (x) { return x && x.url && x.label != null; }).map(function (x) { return decorateTrackObject(x); });
  }
  function sameTrack(a, b) { return a && b && (a.url && b.url ? a.url === b.url : a.label === b.label && a.language === b.language); }
  function mergeTracks(data) {
    var out = sourceTracks(data).slice();
    nativeSubs.forEach(function (item) {
      item = decorateTrackObject(item);
      if (!item || item.index === -1 || out.some(function (x) { return sameTrack(x, item); })) return;
      if (!item.url) return out.push(item);
      var copy = {};
      Object.keys(item).forEach(function (key) {
        if (key !== 'ready' && key !== 'mode') copy[key] = item[key];
      });
      out.push(copy);
    });
    openSubs.forEach(function (item) {
      if (item && !out.some(function (x) { return sameTrack(x, item); })) out.push(item);
    });
    if (!out.length) return;
    if (Lampa.Player && typeof Lampa.Player.subtitles === 'function') {
      try { Lampa.Player.subtitles(out); return; } catch (e) {}
    }
    if (current && current.data) current.data.subtitles = out;
  }
  function applySearch(meta, results, my) {
    if (my !== session || !current) return;
    current.meta = meta;
    var direct = results.some(function (x) { return x && x.via === 'direct'; });
    if (direct) return materializeDirect(meta, results, function (tracks) {
      if (my !== session || !current) return;
      openSubs = tracks;
      mergeTracks(current.data);
    });
    openSubs = makeTracks(results, meta);
    mergeTracks(current.data);
  }
  function onStart(data) {
    session++;
    current = { data: data, meta: null };
    nativeSubs = [];
    openSubs = [];
    var my = session;
    if (!enabled()) return;
    var meta = metadata(data);
    resolveMetadata(meta, function (resolved) {
      if (my !== session || !resolved) return;
      searchMeta(resolved, function (results) { applySearch(resolved, results, my); });
    });
  }
  function onSubs(e) {
    if (!current || !e || !Array.isArray(e.subs)) return;
    var installed = e.subs.filter(function (track) { return track && track.opensubtitles; });
    if (installed.length) {
      current.installed = installed.map(decorateTrackObject);
      return;
    }
    current.installed = null;
    nativeSubs = e.subs.slice();
    var playback = current;
    if (openSubs.length) setTimeout(function () {
      if (current === playback && !playback.installed) mergeTracks(playback.data);
    }, 0);
  }
  function onLoaded() {
    if (current && !current.installed && openSubs.length) mergeTracks(current.data);
  }
  function onDestroy() {
    saveSelected();
    session++;
    current = null;
    nativeSubs = [];
    openSubs = [];
  }
  function downloadDirect(item, done) {
    var key = text(storage('opensubtitles_api_key', ''));
    if (!key || !item || !item.osFileId) return done('');
    request(API + '/download', 'POST', { file_id: item.osFileId, sub_format: 'vtt' }, key, function (answer) { done(text(answer && answer.link)); }, function () { done(''); });
  }
  function prepareExternalItem(item, done) {
    var meta = metadata(item);
    resolveMetadata(meta, function (resolved) {
      if (!resolved) return done();
      searchMeta(resolved, function (results) {
        var base = server();
        if (base) {
          var tracks = makeTracks(results, resolved);
          if (tracks.length) {
            item.subtitles = (Array.isArray(item.subtitles) ? item.subtitles : []).concat(tracks);
            item.subs = item.subtitles;
          }
          return done();
        }
        var picked = results[0];
        if (!picked) return done();
        downloadDirect({ osFileId: picked.fileId }, function (url) {
          if (url) {
            var track = buildTrack(picked, url);
            item.subtitles = (Array.isArray(item.subtitles) ? item.subtitles : []).concat([track]);
            item.subs = item.subtitles;
          }
          done();
        });
      });
    });
  }
  function prepare(first, playlist, done) {
    done = typeof done === 'function' ? done : function () {};
    if (!enabled()) { if (first) first.__opensubtitlesPrepared = true; return done(); }
    if (first && first.__opensubtitlesPrepared) return done();
    if (!externalAndroid()) {
      if (first) first.__opensubtitlesPrepared = true;
      return done();
    }
    var list = (playlist || []).filter(function (item, index, all) { return item && all.indexOf(item) === index; });
    if (first && list.indexOf(first) < 0) list.unshift(first);
    var left = list.length;
    var finished = false;
    var finish = function () { if (finished) return; finished = true; list.forEach(function (item) { item.__opensubtitlesPrepared = true; item.__opensubtitlesPending = false; }); done(); };
    var timer = setTimeout(finish, 10000);
    list.forEach(function (item) {
      item.__opensubtitlesPending = true;
      prepareExternalItem(item, function () { if (!--left) { clearTimeout(timer); finish(); } });
    });
    if (!list.length) { clearTimeout(timer); finish(); }
  }
  function cardLanguageItems(results) {
    var counts = {};
    var order = languageList();
    (results || []).forEach(function (x) {
      var lang = x && String(x.language || '').toLowerCase();
      if (lang) counts[lang] = (counts[lang] || 0) + 1;
    });
    return order.concat(Object.keys(counts)).filter(function (x, i, a) { return counts[x] && a.indexOf(x) === i; }).map(function (lang) {
      return { language: lang, count: counts[lang] };
    });
  }
  function drawLanguageItem(node, item) {
    var title = node && node.find ? node.find('.selectbox-item__title') : null;
    if (!title || !title.length || !item) return;
    var src = flagUrl(item.language);
    title.empty();
    if (src) $('<img>').addClass('opensubs-track-flag').attr({ src: src, alt: item.language, loading: 'lazy' }).appendTo(title);
    var suffix = '';
    if (item.selected) suffix = ' \u2713';
    else if (item.available === false) suffix = ' \u2717';
    else if (item.available === true) suffix = item.count ? ' \u00b7 ' + item.count + ' \u0432\u0430\u0440\u0438\u0430\u043d\u0442\u043e\u0432 \u2713' : ' \u2713';
    $('<span>').text(String(item.language || '').toUpperCase() + suffix).appendTo(title);
  }
  function showLanguageList(items) {
    items = Array.isArray(items) ? items : [];
    if (!Lampa.Select || !Lampa.Select.show) return;
    var available = {};
    items.forEach(function (item) {
      if (item && item.language && !available[item.language]) available[item.language] = item;
    });
    var preferred = languageList();
    var shown = [];
    preferred.forEach(function (lang) {
      var item = available[lang];
      shown.push({ language: lang, count: item ? item.count : 0, available: !!item, preferred: true });
    });
    var other = items.filter(function (item, index, list) {
      return item && item.language && preferred.indexOf(item.language) < 0 && list.findIndex(function (x) { return x && x.language === item.language; }) === index;
    });
    if (other.length) {
      shown.push({ separator: true, title: '\u041d\u0430\u0439\u0434\u0435\u043d\u043d\u044b\u0435 \u044f\u0437\u044b\u043a\u0438' });
      other.forEach(function (item) { shown.push({ language: item.language, count: item.count, available: true }); });
    }
    Lampa.Select.show({
      title: '\u0421\u0443\u0431\u0442\u0438\u0442\u0440\u044b',
      items: shown.map(function (item) {
        if (item.separator) return item;
        var out = {
          title: String(item.language || '').toUpperCase(),
          subtitle: item.available ? (item.count ? item.count + ' \u0432\u0430\u0440\u0438\u0430\u043d\u0442\u043e\u0432 \u2713' : '\u2713') : '\u043d\u0435\u0442',
          language: item.language,
          count: item.count,
          available: item.available
        };
        out.onDraw = function (node) { drawLanguageItem(node, item); };
        return out;
      })
    });
  }
  function cardInfoNode(render) {
    render = render || $('.activity--active');
    var node = render && render.find ? render.find('.opensubs-full-info').first() : $();
    if (!node || !node.length) {
      node = $('<div class="full-start__button selector opensubs-full-info" data-subtitle="OpenSubtitles"><div class="opensubs-card-content"></div></div>');
      var row = render && render.find ? render.find('.full-start-new__buttons, .full-start__buttons').first() : $();
      if (row && row.length) row.append(node);
    }
    var content = node.find('.opensubs-card-content').first();
    if (!content.length) {
      var legacy = node.children('span').first();
      content = $('<div class="opensubs-card-content"></div>');
      if (legacy.length) content.append(legacy.contents());
      if (legacy.length) legacy.replaceWith(content); else node.append(content);
    }
    if (!node.data('opensubs-bound')) {
      node.data('opensubs-bound', true);
      node.off('hover:enter.opensubs').on('hover:enter.opensubs', function () {
        showLanguageList(node.data('opensubs-items') || []);
      });
      renderCardLanguages(node, [], true);
    }
    return node;
  }
  function cardDisplayLanguages(items) {
    var preferred = languageList();
    var available = {};
    (items || []).forEach(function (x) { if (x && x.language) available[x.language] = true; });
    if (preferred.length) return preferred.slice(0, 4).map(function (lang) { return { language: lang, available: !!available[lang] }; });
    var first = (items || [])[0];
    return first && first.language ? [{ language: first.language, available: true }] : [];
  }
  function renderCardLanguages(node, items, searching) {
    var span = node && node.find ? node.find('.opensubs-card-content').first() : $();
    if (!span || !span.length) return;
    items = Array.isArray(items) ? items : [];
    span.empty();
    span.append('<svg class="opensubs-card-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H4z"/><path d="M8 20h8M12 16v4"/><path d="M7 9h10M7 12h6"/></svg>');
    if (!searching) {
      cardDisplayLanguages(items).forEach(function (entry) {
        var lang = entry.language;
        var src = flagUrl(lang);
        if (src) $('<img>').addClass('opensubs-card-flag' + (entry.available ? '' : ' opensubs-card-flag--missing')).attr({ src: src, alt: lang, loading: 'lazy', title: lang.toUpperCase() }).appendTo(span);
      });
    }
    $('<span>').addClass('opensubs-card-count').text(searching ? '\u2026' : '+' + items.length).appendTo(span);
    node.data('opensubs-items', items);
  }
  function showCardSubtitleLanguages(e) {
    var card = e && e.data && e.data.movie;
    if (!card && e && e.activity) card = e.activity.movie || e.activity.card;
    if (!card) return;
    var render = e.object && e.object.activity && e.object.activity.render ? e.object.activity.render() : e.activity && e.activity.render ? e.activity.render() : null;
    var node = cardInfoNode(render);
    var requestId = (node.data('opensubs-request') || 0) + 1;
    node.data('opensubs-request', requestId);
    renderCardLanguages(node, [], true);
    summaryPublic({ card: card }, function (summary) {
      if (node.data('opensubs-request') === requestId) renderCardLanguages(node, summary.languages, false);
    });
  }
  function installCardInfo() {
    if (!Lampa.Listener || Lampa.__opensubtitlesCardInfo) return;
    Lampa.__opensubtitlesCardInfo = true;
    Lampa.Listener.follow('full', function (e) { if (e && e.type === 'complite') showCardSubtitleLanguages(e); });
  }

  var LANGUAGE_OPTIONS = [
    ['ab', 'Abkhazian'],
    ['af', 'Afrikaans'],
    ['sq', 'Albanian'],
    ['am', 'Amharic'],
    ['ar', 'Arabic'],
    ['an', 'Aragonese'],
    ['hy', 'Armenian'],
    ['as', 'Assamese'],
    ['at', 'Asturian'],
    ['az-az', 'Azerbaijani'],
    ['eu', 'Basque'],
    ['be', 'Belarusian'],
    ['bn', 'Bengali'],
    ['bs', 'Bosnian'],
    ['br', 'Breton'],
    ['bg', 'Bulgarian'],
    ['my', 'Burmese'],
    ['ca', 'Catalan'],
    ['ze', 'Chinese bilingual'],
    ['zh-ca', 'Chinese Cantonese'],
    ['zh-cn', 'Chinese Simplified'],
    ['zh-tw', 'Chinese Traditional'],
    ['hr', 'Croatian'],
    ['cs', 'Czech'],
    ['da', 'Danish'],
    ['pr', 'Dari'],
    ['nl', 'Dutch'],
    ['en', 'English'],
    ['eo', 'Esperanto'],
    ['et', 'Estonian'],
    ['ex', 'Extremaduran'],
    ['fi', 'Finnish'],
    ['fr', 'French'],
    ['gd', 'Gaelic'],
    ['gl', 'Galician'],
    ['ka', 'Georgian'],
    ['de', 'German'],
    ['el', 'Greek'],
    ['he', 'Hebrew'],
    ['hi', 'Hindi'],
    ['hu', 'Hungarian'],
    ['is', 'Icelandic'],
    ['ig', 'Igbo'],
    ['id', 'Indonesian'],
    ['ia', 'Interlingua'],
    ['ga', 'Irish'],
    ['it', 'Italian'],
    ['ja', 'Japanese'],
    ['kn', 'Kannada'],
    ['kk', 'Kazakh'],
    ['km', 'Khmer'],
    ['ko', 'Korean'],
    ['ku', 'Kurdish'],
    ['lv', 'Latvian'],
    ['lt', 'Lithuanian'],
    ['lb', 'Luxembourgish'],
    ['mk', 'Macedonian'],
    ['ms', 'Malay'],
    ['ml', 'Malayalam'],
    ['ma', 'Manipuri'],
    ['mr', 'Marathi'],
    ['mn', 'Mongolian'],
    ['me', 'Montenegrin'],
    ['nv', 'Navajo'],
    ['ne', 'Nepali'],
    ['se', 'Northern Sami'],
    ['no', 'Norwegian'],
    ['oc', 'Occitan'],
    ['or', 'Odia'],
    ['fa', 'Persian'],
    ['pl', 'Polish'],
    ['pt-pt', 'Portuguese European'],
    ['pt-br', 'Portuguese Brazilian'],
    ['pm', 'Portuguese Mozambique'],
    ['ps', 'Pushto'],
    ['ro', 'Romanian'],
    ['ru', 'Russian'],
    ['sx', 'Santali'],
    ['sr', 'Serbian'],
    ['sd', 'Sindhi'],
    ['si', 'Sinhalese'],
    ['sk', 'Slovak'],
    ['sl', 'Slovenian'],
    ['so', 'Somali'],
    ['az-zb', 'South Azerbaijani'],
    ['es', 'Spanish'],
    ['sp', 'Spanish European'],
    ['ea', 'Spanish Latin American'],
    ['sw', 'Swahili'],
    ['sv', 'Swedish'],
    ['sy', 'Syriac'],
    ['tl', 'Tagalog'],
    ['ta', 'Tamil'],
    ['tt', 'Tatar'],
    ['te', 'Telugu'],
    ['tm-td', 'Tetum'],
    ['th', 'Thai'],
    ['tp', 'Toki Pona'],
    ['tr', 'Turkish'],
    ['tk', 'Turkmen'],
    ['uk', 'Ukrainian'],
    ['ur', 'Urdu'],
    ['uz', 'Uzbek'],
    ['vi', 'Vietnamese'],
    ['cy', 'Welsh']
  ];
  function preferredCodes() { return languageList(); }
  function updatePreferredSettings() { try { Lampa.Settings.update(); } catch (e) {} }
  function openPreferredLanguages(filter) {
    var selected = preferredCodes();
    var q = String(filter || '').toLowerCase().trim();
    var names;
    try { names = new Intl.DisplayNames([storage('language', 'ru')], { type: 'language', fallback: 'none' }); } catch (e) {}
    var items = [{ title: '\u041f\u043e\u0438\u0441\u043a \u044f\u0437\u044b\u043a\u0430\u2026', search: true }];
    LANGUAGE_OPTIONS.forEach(function (entry) {
      var localized = entry[1];
      try { if (names) localized = names.of(entry[0]) || localized; } catch (e) {}
      if (q && (entry[0] + ' ' + entry[1] + ' ' + localized).toLowerCase().indexOf(q) < 0) return;
      var isSelected = selected.indexOf(entry[0]) >= 0;
      items.push({
        title: entry[0].toUpperCase(),
        subtitle: localized,
        language: entry[0],
        selected: isSelected,
        onDraw: function (node) { drawLanguageItem(node, { language: entry[0], selected: isSelected }); }
      });
    });
    Lampa.Select.show({ title: '\u041f\u0440\u0435\u0434\u043f\u043e\u0447\u0438\u0442\u0430\u0435\u043c\u044b\u0435 \u044f\u0437\u044b\u043a\u0438', items: items, onSelect: function (item) {
      if (item.search) return Lampa.Input.edit({ title: '\u041f\u043e\u0438\u0441\u043a \u044f\u0437\u044b\u043a\u0430', value: q, free: true, nosave: true }, function (value) { setTimeout(function () { openPreferredLanguages(value); }, 0); });
      if (!item.language) return;
      var next = preferredCodes().slice();
      var at = next.indexOf(item.language);
      if (at >= 0) next.splice(at, 1); else next.push(item.language);
      try { Lampa.Storage.set('opensubtitles_languages', next.join(',') || 'none'); } catch (e) {}
      updatePreferredSettings();
      setTimeout(function () { openPreferredLanguages(q); }, 0);
    } });
  }

  function addSettings() {
    if (!Lampa.SettingsApi) return;
    if (!document.getElementById('opensubs-card-style')) { var css = document.createElement('style'); css.id = 'opensubs-card-style'; css.textContent = '.opensubs-full-info{opacity:.85}.opensubs-full-info span{white-space:nowrap}.opensubs-card-icon{width:24px;height:24px;vertical-align:-6px;margin-right:.35em;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linejoin:round}.opensubs-card-content{display:flex;align-items:center;white-space:nowrap;opacity:1!important}.opensubs-card-count{font-size:.95em;margin-left:.25em}.opensubs-card-flag{width:22px;height:14px;object-fit:cover;border-radius:3px;vertical-align:-2px;margin-left:.2em;box-shadow:0 1px 2px rgba(0,0,0,.35)}.opensubs-card-flag--missing{opacity:.5;filter:grayscale(1)}.opensubs-track-flag{width:28px;height:18px;object-fit:cover;border-radius:4px;vertical-align:-4px;margin-right:.55em;box-shadow:0 1px 3px rgba(0,0,0,.35)}'; document.head.appendChild(css); }
    Lampa.SettingsApi.addComponent({ component: 'opensubtitles', name: 'Субтитры', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 5h16v11H4z"/><path d="M8 20h8M12 16v4"/><path d="M7 9h10M7 12h6"/></svg>' });
    Lampa.SettingsApi.addParam({ component: 'opensubtitles', param: { name: 'opensubtitles_enabled', type: 'trigger', default: true }, field: { name: 'Субтитры', description: 'Автоматически добавлять внешние субтитры при запуске видео' } });
    Lampa.SettingsApi.addParam({ component: 'opensubtitles', param: { name: 'opensubtitles_home_enabled', type: 'trigger', default: false }, field: { name: '\u0420\u044f\u0434 \u043d\u0430 \u0433\u043b\u0430\u0432\u043d\u043e\u0439', description: '\u041f\u043e\u043a\u0430\u0437\u044b\u0432\u0430\u0442\u044c \u043f\u043e\u043f\u0443\u043b\u044f\u0440\u043d\u044b\u0435 \u0444\u0438\u043b\u044c\u043c\u044b, \u0434\u043b\u044f \u043a\u043e\u0442\u043e\u0440\u044b\u0445 \u0435\u0441\u0442\u044c \u0441\u0443\u0431\u0442\u0438\u0442\u0440\u044b \u043d\u0430 \u0432\u0430\u0448\u0438 \u043f\u0440\u0435\u0434\u043f\u043e\u0447\u0438\u0442\u0430\u0435\u043c\u044b\u0435 \u044f\u0437\u044b\u043a\u0438.' } });
    Lampa.SettingsApi.addParam({ component: 'opensubtitles', param: { name: 'opensubtitles_languages_picker', type: 'button' }, field: { name: 'Предпочитаемые языки', description: 'Выберите языки в селекторе. Они будут первыми в меню субтитров.' }, onRender: function (item) { item.find('.settings-param__value').text(preferredCodes().map(function (x) { return x.toUpperCase(); }).join(', ')); }, onChange: function () { openPreferredLanguages(''); } });
    Lampa.SettingsApi.addParam({ component: 'opensubtitles', param: { name: 'opensubtitles_provider_title', type: 'title' }, field: { name: 'OpenSubtitles' } });
    Lampa.SettingsApi.addParam({ component: 'opensubtitles', param: { name: 'opensubtitles_api_key', type: 'input', values: '', default: '', placeholder: 'API key' }, field: { name: 'OpenSubtitles API key (необязательно)' , description: 'Ключ OpenSubtitles.com. На LampaX сервере задаётся через OPENSUBTITLES_API_KEY.' } });
    Lampa.SettingsApi.addParam({ component: 'opensubtitles', param: { name: 'opensubtitles_server', type: 'input', values: '', default: '', placeholder: 'http://192.168.1.50:8790' }, field: { name: 'Адрес сервера субтитров', description: 'Оставьте пустым для адреса из настройки Lampac/Alloha.' } });
  }
  function installPlayerHook() {
    if (!window.Lampa || !Lampa.Player || typeof Lampa.Player.play !== 'function' || Lampa.Player.__opensubtitlesHook) return;
    Lampa.Player.__opensubtitlesHook = true;
    var play = Lampa.Player.play;
    Lampa.Player.play = function (data) {
      if (!data || data.__opensubtitlesPrepared) return play.apply(this, arguments);
      if (data.__opensubtitlesPending) return;
      var self = this;
      var list = Array.isArray(data.playlist) ? data.playlist : [data];
      prepare(data, list, function () { play.call(self, data); });
    };
  }
  function searchPublic(item, done) {
    done = typeof done === 'function' ? done : function () {};
    var card = item && item.card ? item.card : item;
    var meta = metadata(item && item.card ? item : {}, card);
    resolveMetadata(meta, function (resolved) {
      if (!resolved) return done([]);
      searchMeta(resolved, done);
    });
  }
  function summaryPublic(item, done) {
    var card = item && item.card ? item.card : item;
    var meta = metadata(item && item.card ? item : {}, card);
    var base = server();
    function combine(summary, tracks) {
      var counts = summary && summary.languages || {};
      var titleCounts = Object.keys(counts).length > 0;
      var total = titleCounts ? 0 : Number(summary && summary.total) || 0;
      var languages = Object.keys(counts).map(function (code) {
        total += counts[code];
        return { language: code, count: counts[code] };
      });
      var extra = tracks.filter(function (track) { return track.via !== 'subtitledb'; });
      cardLanguageItems(titleCounts ? extra : tracks).forEach(function (item) {
        var match = languages.filter(function (row) { return row.language === item.language; })[0];
        if (match) match.count += item.count; else languages.push(item);
      });
      done({ total: Math.max(total + extra.length, tracks.length), languages: languages });
    }
    if (!meta) return combine(null, []);
    if (!base) return searchPublic(item, function (tracks) { combine(null, tracks); });
    searchOne(meta, '', function (unused, summary) {
      helperStatus(base, function (available) {
        if (!available && summary && summary.languages && Object.keys(summary.languages).length) return combine(summary, []);
        searchPublic(item, function (tracks) { combine(summary, tracks); });
      });
    });
  }
  function searchPopularWithSubtitles(done) {
    var languages = languageList();
    var key = languages.join(',') + '|' + text(storage('language', 'ru'));
    var cached = popularCache[key];
    if (cached && cached.until > Date.now()) return done(cached.rows.slice());
    if (!languages.length || !window.Lampa || !Lampa.TMDB || !Lampa.TMDB.api || !Lampa.TMDB.key) return done([]);
    var tmdbKey;
    var language = text(storage('tmdb_lang', storage('language', 'ru')));
    var endpoint;
    try {
      tmdbKey = typeof Lampa.TMDB.key === 'function' ? Lampa.TMDB.key() : Lampa.TMDB.key;
      endpoint = Lampa.TMDB.api('movie/popular?api_key=' + encodeURIComponent(tmdbKey) + '&language=' + encodeURIComponent(language) + '&page=1');
    } catch (e) { return done([]); }
    var generation = ++popularGeneration;
    request(endpoint, 'GET', null, '', function (answer) {
      if (generation !== popularGeneration) return;
      var candidates = Array.isArray(answer && answer.results) ? answer.results.filter(function (item) {
        return item && item.id;
      }).slice(0, 20) : [];
      var rows = [];
      var at = 0;
      var active = 0;
      function next() {
        if (generation !== popularGeneration) return;
        while (active < 4 && at < candidates.length) {
          (function (card) {
            card.media_type = 'movie';
            active++;
            summaryPublic(card, function (summary) {
              active--;
              if (generation !== popularGeneration) return;
              var found = (summary.languages || []).filter(function (item) { return languages.indexOf(item.language) >= 0; });
              if (found.length) {
                card.source = 'tmdb';
                card.__opensubsLanguages = found.map(function (item) { return item.language; });
                rows.push(card);
              }
              if (at >= candidates.length && active === 0) {
                rows.sort(function (a, b) { return b.__opensubsLanguages.length - a.__opensubsLanguages.length || Number(b.popularity || 0) - Number(a.popularity || 0); });
                popularCache[key] = { rows: rows.slice(), until: Date.now() + 15 * 60 * 1000 };
                done(rows.slice());
              } else next();
            });
          })(candidates[at++]);
        }
        if (!candidates.length && !active) done([]);
      }
      next();
    }, function () { if (generation === popularGeneration) done([]); });
  }
  function installPopularHomeRow() {
    if (!Lampa.ContentRows || typeof Lampa.ContentRows.add !== 'function' || Lampa.__opensubtitlesHomeRow) return;
    Lampa.__opensubtitlesHomeRow = true;
    Lampa.ContentRows.add({
      name: 'opensubtitles_popular',
      title: '\u041f\u043e\u043f\u0443\u043b\u044f\u0440\u043d\u043e\u0435 \u0441 \u0441\u0443\u0431\u0442\u0438\u0442\u0440\u0430\u043c\u0438',
      screen: 'main',
      index: 5,
      call: function () {
        var enabled = storage('opensubtitles_home_enabled', false);
        if (enabled !== true && enabled !== 'true') return [];
        return function (done) {
          searchPopularWithSubtitles(function (rows) {
            if (!rows.length) return done();
            done({ title: '\u041f\u043e\u043f\u0443\u043b\u044f\u0440\u043d\u043e\u0435 \u0441 \u0441\u0443\u0431\u0442\u0438\u0442\u0440\u0430\u043c\u0438', results: rows, total: rows.length, total_pages: 1, page: 1 });
          });
        };
      }
    });
  }
  function installPopularSearch() {
    if (!Lampa.Search || typeof Lampa.Search.addSource !== 'function' || !Lampa.Search.listener || popularSource) return;
    popularSource = {
      title: '',
      params: { lazy: true, card_view: 6, nofound: '\u041d\u0435\u0442 \u043f\u043e\u043f\u0443\u043b\u044f\u0440\u043d\u044b\u0445 \u0444\u0438\u043b\u044c\u043c\u043e\u0432 \u0441 \u0432\u0430\u0448\u0438\u043c\u0438 \u0441\u0443\u0431\u0442\u0438\u0442\u0440\u0430\u043c\u0438' },
      search: function (params, done) {
        searchPopularWithSubtitles(function (rows) {
          var group = { title: '\u041f\u043e\u043f\u0443\u043b\u044f\u0440\u043d\u043e\u0435 \u0441 \u0441\u0443\u0431\u0442\u0438\u0442\u0440\u0430\u043c\u0438', type: 'mixed', results: rows, total: rows.length, total_pages: 1 };
          done(rows.length ? [group] : []);
        });
      }
    };
    function updateTitle() {
      var languages = languageList();
      popularSource.title = '\u041f\u043e\u043f\u0443\u043b\u044f\u0440\u043d\u043e\u0435 \u0441 \u0441\u0443\u0431\u0442\u0438\u0442\u0440\u0430\u043c\u0438' + (languages.length ? ' · ' + languages.map(function (lang) { return lang.toUpperCase(); }).join(', ') : '');
      popularSource.params.start_typing = languages.length ? '\u041f\u043e\u0438\u0441\u043a \u0444\u0438\u043b\u044c\u043c\u043e\u0432 \u0441 \u0432\u0430\u0448\u0438\u043c\u0438 \u0441\u0443\u0431\u0442\u0438\u0442\u0440\u0430\u043c\u0438...' : '\u0412\u044b\u0431\u0435\u0440\u0438\u0442\u0435 \u044f\u0437\u044b\u043a\u0438 \u0432 \u043d\u0430\u0441\u0442\u0440\u043e\u0439\u043a\u0430\u0445 \u0441\u0443\u0431\u0442\u0438\u0442\u0440\u043e\u0432';
    }
    updateTitle();
    Lampa.Search.addSource(popularSource);
    Lampa.Search.listener.follow('sources', function (event) {
      if (!event || !event.sources || !event.sources.listener) return;
      updateTitle();
      event.sources.listener.follow('create', function (entry) {
        if (entry && entry.source === popularSource && entry.result) entry.result.search('popular subtitles', true);
      });
    });
  }
  window.OpenSubtitles = {
    summary: summaryPublic,
    prepare: prepare,
    metadata: metadata,
    search: searchPublic,
    languages: function () { return languageList().join(','); },
    preferred: function () { return languageList().slice(); },
    flag: flagUrl,
    version: '0.3.0'
  };
  function start() {
    if (!window.Lampa) return;
    addSettings();
    installPlayerHook();
    installCardInfo();
    installPopularSearch();
    installPopularHomeRow();
    setTimeout(function () {
      var a = active();
      if (a && a.component === 'full') showCardSubtitleLanguages({ activity: a });
    }, 500);
    if (Lampa.Player && Lampa.Player.listener) {
      Lampa.Player.listener.follow('start', onStart);
      Lampa.Player.listener.follow('destroy', onDestroy);
    }
    if (Lampa.PlayerVideo && Lampa.PlayerVideo.listener) {
      Lampa.PlayerVideo.listener.follow('subs', onSubs);
      Lampa.PlayerVideo.listener.follow('loadeddata', onLoaded);
      Lampa.PlayerVideo.listener.follow('timeupdate', saveSelected);
    }
  }
  if (window.appready) start();
  else if (window.Lampa && Lampa.Listener) Lampa.Listener.follow('app', function (e) { if (e.type === 'ready') start(); });
})();

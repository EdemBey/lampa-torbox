/* TorBox Lampa Plugin — Reliability Refactor
 * ---------------------------------------------------------------------
 * Goals met:
 *  - Robust magnet/BTIH parsing (hex & RFC4648 base32 → lower-case hex)
 *  - Full network hardening (proxy required, API key scoped only to TorBox,
 *    timeouts, abort propagation, retries, actionable Noty errors)
 *  - LRU cache with TTL (no cross-title bleed, stale eviction)
 *  - Filters/sort persistence, deduped lists, stable sort, cached-only toggle
 *  - Episodes: mkv/mp4/avi filter, natural sort, watched persist, continue panel
 *  - Safe storage parsing, JSON fallbacks, idempotent style injection
 *  - UX/Sec: API key masked; the TorBox key goes to your own server if set, else straight to TorBox on Android, else via the CORS proxy, which sees it
 *  - Performance: minimal DOM thrash; style injected once; result caps & dedup
 *  - Compatibility: public surface (component id, templates, settings keys)
 * --------------------------------------------------------------------- */

try {
  console.log('[TorBox] boot strap', '51.2.14');
  (function () {
  'use strict';

  // ───────────────────────────── Guard (idempotent load) ─────────────────────────────
  const PLUGIN_FLAG = 'torbox_lampa_plugin_integrated_v2';
  if (window[PLUGIN_FLAG]) return;
  window[PLUGIN_FLAG] = true;

  // ───────────────────────────── Constants / Config ─────────────────────────────
  const VERSION = '51.2.14';

  // Torrentio's TorBox integration expects the TorBox API key in the URL path
  // (`/torbox=<key>/`). It is the same key as the plugin's "API key" setting,
  // so `torrentioKey()` falls back to Config.apiKey. An explicit
  // ?torrentio_key=..., localStorage.torrentio_key or the constant below can
  // override it, but normally the settings key is enough.
  const TORRENTIO_KEY = '';
  const TORRENTIO_BASE = 'https://torrentio.strem.fun';

  const SCRIPT_KEY = (() => {
    try {
      const src = (document.currentScript && document.currentScript.src) || '';
      const u = new URL(src);
      return (
        u.searchParams.get('torrentio_key') ||
        u.searchParams.get('torrentio') ||
        ''
      ).replace(/\s+/g, '');
    } catch (_) {
      return '';
    }
  })();

  const CONST = {
    CACHE_LIMIT: 128,
    CACHE_TTL_MS: 10 * 60 * 1000, // 10 minutes
    TORBOX_API_TIMEOUT_MS: 20 * 1000, // 20 seconds
    PUBLIC_PARSER_TIMEOUT_MS: 5 * 1000, // 5 seconds
    PARSER_COOLDOWN_MS: 15 * 60 * 1000, // 15 minutes
    TRACKING_POLL_INTERVAL_MS: 10 * 1000, // 10 seconds
    MAX_DRAW_ITEMS: 300, // Guard against very large result sets
    RAW_CACHE_HASH_LIMIT: 64,
    MAX_WATCHED_EPISODES: 250,
    MAX_SNAPSHOT_BYTES: 4096,
    TRACK_RETRIES_MIN: 3,
    TRACK_RETRIES_MAX: 120,
    TRACK_INTERVAL_MIN_MS: 3000,
    TRACK_INTERVAL_MAX_MS: 60000,
  };

  const DEFAULT_VIDEO_EXTENSIONS = 'mkv,mp4,avi,ts,m4v,webm';

  const PUBLIC_PARSERS = [
    // These are TorBox-compatible tracker indexer gateways frequently used by Lampa plugins.
    // If one is down, the next will be tried.
    { name: 'MaxVol', url: 'jr.maxvol.pro', key: '' },
    { name: 'Jacred', url: 'jacred.xyz', key: '' },
  ];

  const ICON =
    '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" ' +
    'xmlns="http://www.w3.org/2000/svg"><path d="M3 7L12 2L21 7V17L12 22L3 17V7Z" stroke="currentColor" stroke-width="2"/>' +
    '<path d="M12 22V12" stroke="currentColor" stroke-width="2"/>' +
    '<path d="M21 7L12 12L3 7" stroke="currentColor" stroke-width="2"/></svg>';

  // ───────────────────────────── Safe Storage wrapper ─────────────────────────────
  const safeStorage = (() => {
    try {
      localStorage.setItem('__torbox_test__', '1');
      localStorage.removeItem('__torbox_test__');
      return localStorage;
    } catch (_) {
      const mem = {};
      return {
        getItem: (k) => (k in mem ? mem[k] : null),
        setItem: (k, v) => (mem[k] = String(v)),
        removeItem: (k) => delete mem[k],
        clear: () => Object.keys(mem).forEach((k) => delete mem[k]),
      };
    }
  })();

  const Store = {
    get(key, def = null) {
      try {
        const v = safeStorage.getItem(key);
        return v !== null ? v : def;
      } catch {
        return def;
      }
    },
    set(key, val) {
      try {
        safeStorage.setItem(key, String(val));
      } catch {
        /* ignore storage errors (private mode, etc.) */
      }
    },
  };

  // The old local playlist server setting is gone; drop its stored value.
  try {
    safeStorage.removeItem('torbox_playlist_endpoint');
  } catch {
    /* ignore storage errors */
  }

  const DebugTelemetry = {
    logs: [],
    lastError: null,
    parserAttempts: [],
    selectedParser: null,
    torrentio: null,
  };

  const pushDebugLog = (level, args) => {
    try {
      const msg = args
        .map((a) => {
          if (typeof a === 'string') return a;
          try {
            return JSON.stringify(a);
          } catch {
            return String(a);
          }
        })
        .join(' ');
      DebugTelemetry.logs.push({
        ts: new Date().toISOString(),
        level,
        msg,
      });
      if (DebugTelemetry.logs.length > 50) {
        DebugTelemetry.logs = DebugTelemetry.logs.slice(-50);
      }
    } catch {
      /* ignore telemetry errors */
    }
  };

  const parseBoolean = (value, fallback = false) => {
    if (value === true || value === false) return value;
    const normalized = String(value ?? '').trim().toLowerCase();
    if (['1', 'true', 'on', 'yes'].includes(normalized)) return true;
    if (['0', 'false', 'off', 'no'].includes(normalized)) return false;
    return fallback;
  };

  // User-entered connection values (stored below) always take precedence.
  const DEFAULT_PROXY_URL = 'https://my-torbox-proxy.slonce70.workers.dev';
  // Only keyless public-parser requests may use it; the TorBox key never goes to a third party by default
  // (native talks to api.torbox.app directly, TorBoxDirect.java:153-157). Older builds seeded it into the setting: clear that.
  if (Store.get('torbox_proxy_url') === DEFAULT_PROXY_URL) Store.set('torbox_proxy_url', '');

  // Without a scheme the helper URL would be relative and the API key would go to the Lampa host.
  const normalizeHelperServer = (v) => {
    const s = String(v || '').trim().replace(/\/+$/, '');
    return s && !/^https?:\/\//i.test(s) ? `http://${s}` : s;
  };

  // what this browser decodes, the transcode settings and a session id, as the /smart query
  const smartSid = Math.random().toString(36).slice(2, 10);
  const smartQuery = () => {
    const can = (t) => { try { return window.MediaSource ? MediaSource.isTypeSupported(t) : false; } catch { return false; } };
    const caps = {
      hevc: can('video/mp4; codecs="hvc1.1.6.L93.B0"'),
      hevc10: can('video/mp4; codecs="hvc1.2.4.L153.B0"'),
      av1: can('video/mp4; codecs="av01.0.05M.08"'),
      av110: can('video/mp4; codecs="av01.0.05M.10"'),
      hi10: can('video/mp4; codecs="avc1.6E0033"'),
      ac3: can('audio/mp4; codecs="ac-3"'),
      eac3: can('audio/mp4; codecs="ec-3"'),
      mkv: !!document.createElement('video').canPlayType('video/x-matroska'),
      gpu: Lampa.Storage.get('torbox_smart_gpu', false) === true || Lampa.Storage.get('torbox_smart_gpu', false) === 'true',
    };
    // the player menu's «Transcoding» (ddd_player.js): always transcode asks the server for it
    if (smartMode() === 'force') caps.force = true;
    return Object.keys(caps).filter((k) => caps[k]).map((k) => k + '=1').join('&') + '&maxh=' + (parseInt(Lampa.Storage.get('torbox_smart_maxh', '1080'), 10) || 1080) + '&sid=' + smartSid;
  };
  // «Transcoding» in the player menu: auto (the server decides), force (always), direct (never: the file as it is)
  const smartMode = () => String(Lampa.Storage.get('lx_smart_mode', 'auto') || 'auto');

  // Lampa's CUB preroll («Advertising») plays before any video it doesn't take for a continuation; the TV app has none.
  // As online_mod's startPlayer: the item is marked continue_play and is the player playlist's own entry, so Lampa skips it.
  function playNoAd(cfg) {
    cfg.continue_play = true;
    try {
      const list = Lampa.PlayerPlaylist && typeof Lampa.PlayerPlaylist.get === 'function' ? Lampa.PlayerPlaylist.get() : null;
      if (Array.isArray(list)) { list.length = 0; list.push(cfg); }
    } catch (e) { /* no playlist: Lampa may show its ad */ }
    return Lampa.Player.play(cfg);
  }

  // TorrServer for torrents with no TorBox key: the Docker image's own (/ts, «Built-in TorrServer LampaX» in Settings →
  // TorrServer), else the link picked in Lampa's TorrServer settings, with its login; a torrent is 'ts:<hash>' as its id
  // The LampaX helper (server/: /ts, /smart): Settings → Alloha's server address, which the Docker image sets to the page's
  // own (lampa-defaults.js) and a TV app is given by hand; a TV app's page is file://, so the page's origin never is it
  const helper = () => {
    const s = String(Lampa.Storage.get('online_mod_alloha_server', '') || '').trim().replace(/\/+$/, '');
    return s && !/^https?:\/\//i.test(s) ? 'http://' + s : s;
  };
  const TorrServer = {
    names: new Map(),
    // «Built-in TorrServer LampaX» (on by default): the helper's /ts, wherever a helper is set
    builtin: () => localStorage.getItem('lx_ts_builtin') !== 'false' && !!helper(),
    base() {
      if (TorrServer.builtin()) return helper() + '/ts';
      const two = Lampa.Storage.get('torrserver_use_link', 'one') === 'two';
      const s = String(Lampa.Storage.get(two ? 'torrserver_url_two' : 'torrserver_url', '') || Lampa.Storage.get(two ? 'torrserver_url' : 'torrserver_url_two', '') || '').trim().replace(/\/+$/, '');
      return s && !/^https?:\/\//i.test(s) ? 'http://' + s : s;
    },
    // Lampa's login for its TorrServer goes with API requests only, as Lampa sends it (streams carry none)
    auth() {
      if (TorrServer.builtin() || !Lampa.Storage.field('torrserver_auth')) return {};
      return { Authorization: 'Basic ' + btoa(unescape(encodeURIComponent(Lampa.Storage.get('torrserver_login', '') + ':' + Lampa.Storage.value('torrserver_password', '')))) };
    },
    owns: (tid) => String(tid || '').startsWith('ts:'),
    link(tid, fid) {
      const hash = String(tid).slice(3);
      const name = TorrServer.names.get(hash + ':' + fid) || 'video';
      return `${TorrServer.base()}/stream/${encodeURIComponent(name)}?link=${hash}&index=${encodeURIComponent(fid)}&play`;
    },
    // the page's own helper (it serves /smart too); any other TorrServer gets the direct link only
    ours: () => !!helper() && TorrServer.base().startsWith(helper()),
    // the player url that made a smart stream, and its config for the one retry with a forced transcode
    smartUrl: '',
    lastCfg: null,
    retried: false,
    watching: false,
    // the helper also serves /smart: ffmpeg makes what this browser can't play; anything else keeps the direct link
    async play(tid, fid) {
      const direct = TorrServer.link(tid, fid);
      if (!TorrServer.ours() || smartMode() === 'direct') return direct;
      const q = smartQuery();
      try {
        const r = await fetch(`${helper()}/smart/${String(tid).slice(3)}/${encodeURIComponent(fid)}/info.json?${q}`);
        if (!r.ok) return direct;
        const info = await r.json();
        if (info.direct) return direct;
        TorrServer.smartUrl = helper() + info.url;
        TorrServer.retried = false;
        TorrServer.watch();
        return TorrServer.smartUrl;
      } catch (e) { return direct; }
    },
    // a player error on a smart stream: one more try with the server's full transcode; on a raw TorBox link: one try through /smart
    watch() {
      if (TorrServer.watching || !Lampa.PlayerVideo?.listener) return;
      TorrServer.watching = true;
      Lampa.PlayerVideo.listener.follow('error', async (e) => {
        // hls.js reports stalls and slow fragments as non-fatal errors and recovers by itself: a transcode is no answer to them
        if (e && e.fatal === false) return;
        const cfg = TorrServer.lastCfg;
        if (!cfg || TorrServer.retried) return;
        let url;
        // a timeout is a source slower than the film: x264 reads the same source, it would only start over
        if (/TimeOut/i.test(String(e?.error || ''))) return;
        if (cfg.url === TorrServer.smartUrl) {
          // a source that refuses (429, expired, Torrentio's clip) answers info.json with that error: a forced transcode would only ask it again
          const ok = await fetch(TorrServer.smartUrl.replace('/master.m3u8', '/info.json')).then((r) => r.ok, () => false);
          if (!ok) return;
          url = TorrServer.smartUrl + '&force=1';
        }
        else if (cfg.url === Smart.raw) { url = await Smart.link(cfg.url, '', true); if (url === cfg.url) return; }
        else return;
        TorrServer.retried = true;
        TorrServer.smartUrl = url;
        Lampa.Player.close();
        setTimeout(() => { const c = { ...cfg, url }; TorrServer.lastCfg = c; playNoAd(c); }, 300);
      });
    },
    // «Transcode on GPU»'s status line: what the server's startup probe found
    async gpuStatus() {
      try {
        const r = await fetch(helper() + '/smart/caps');
        const name = { vaapi: 'VAAPI', nvenc: 'NVIDIA NVENC', qsv: 'Intel Quick Sync', amf: 'AMD AMF', videotoolbox: 'Apple VideoToolbox' }[(await r.json()).gpu];
        return name ? translate('torbox_smart_gpu_found') + ' (' + name + ')' : translate('torbox_smart_gpu_none');
      } catch (e) { return translate('torbox_smart_gpu_none'); }
    },
    async ask(body, signal) {
      const r = await fetch(TorrServer.base() + '/torrents', { method: 'POST', headers: { 'Content-Type': 'application/json', ...TorrServer.auth() }, body: JSON.stringify(body), signal });
      if (r.status === 401) throw { type: 'network', message: translate('torbox_ts_auth') };
      if (!r.ok) throw { type: 'network', message: 'TorrServer ' + r.status };
      return r.json();
    },
    // adds the magnet and waits for its file list (metadata from peers): TorBox's torrent data shape
    async files(item, signal) {
      $('.loading-layer .loading-layer__text').text(translate('torbox_ts_add'));
      await TorrServer.ask({ action: 'add', link: item.magnet, title: item.raw_title || item.title || '', save_to_db: false }, signal);
      for (let i = 0; i < 90; i++) {
        const t = await TorrServer.ask({ action: 'get', hash: item.hash }, signal);
        // the peers found so far: a torrent nobody seeds shows 0 for the whole wait
        $('.loading-layer .loading-layer__text').text(`${translate('torbox_ts_wait')} ${Number(t?.active_peers) || 0} / ${Number(t?.total_peers) || 0}`);
        const stats = Array.isArray(t?.file_stats) ? t.file_stats : [];
        if (stats.length) {
          stats.forEach((f) => TorrServer.names.set(item.hash + ':' + f.id, String(f.path || '').split('/').pop()));
          return { id: 'ts:' + item.hash, files: stats.map((f) => ({ id: f.id, name: f.path, size: f.length })) };
        }
        await new Promise((ok) => setTimeout(ok, 1000));
      }
      throw { type: 'network', message: 'TorrServer: no peers' };
    },
  };

  // TorBox links through the page's own helper: /smart makes what this browser can't play (HEVC 10 bit, E-AC3, MKV with voices)
  const Smart = {
    avail: null,
    ok: false,
    raw: '', // the TorBox link last handed to the player as it is, for the retry through /smart
    available() {
      Smart.avail = Smart.avail || fetch(helper() + '/smart/caps', { signal: AbortSignal.timeout(5000) }).then((r) => (r.ok ? r.json() : null)).then((j) => !!(j && j.gpu), () => false).then((ok) => (Smart.ok = ok));
      return Smart.avail;
    },
    // the CDN itself, or Torrentio's TorBox resolve link (a film's direct_url), which redirects there
    cdn(u) { try { const x = new URL(u); const h = x.hostname; return /(^|\.)tb-cdn\.st$/i.test(h) || h === 'api.torbox.app' || (h === 'torrentio.strem.fun' && x.pathname.startsWith('/resolve/torbox/')); } catch (e) { return false; } },
    // a cheap guess from the file name; the server's probe makes the real decision
    hinted: (name) => /\.(mkv|avi|ts|m2ts|wmv|flv|mov)$/i.test(name || '') || /x265|hevc|h\.?265|10[ ._-]?bit|hi10|\bdts|truehd|atmos|e-?ac-?3|\bac-?3\b|dd\+|ddp?[ ._]?\d/i.test(name || ''),
    // the link for the chosen file: asks the server, so a playable file keeps its direct link
    async link(url, name, any) {
      Smart.raw = url;
      if (!Smart.cdn(url) || smartMode() === 'direct' || !(await Smart.available())) return url;
      // the error retry must be armed for a raw link too, not only after a smart one
      TorrServer.watch();
      if (!(any || smartMode() === 'force' || Smart.hinted(name))) return url;
      try {
        const r = await fetch(helper() + '/smart/source', { method: 'POST', body: JSON.stringify({ url }) });
        if (!r.ok) return url;
        const { token } = await r.json();
        const i = await fetch(`${helper()}/smart/${token}/0/info.json?${smartQuery()}`);
        // Torrentio sent its clip instead of the file: say why, as the player would only show "corrupted"
        if (i.status === 409) {
          const why = await i.text();
          Lampa.Noty.show(/rar/.test(why) ? translate('torbox_smart_rar') : /download/.test(why) && !/failed/.test(why) ? translate('torbox_smart_downloading') : translate('torbox_smart_failed'), { type: 'error' });
        }
        if (!i.ok) return url;
        const info = await i.json();
        TorrServer.watch();
        if (info.direct) return url;
        TorrServer.smartUrl = helper() + info.url;
        TorrServer.retried = false;
        return TorrServer.smartUrl;
      } catch (e) { return url; }
    },
    // a playlist item: no probe at build time, the server answers when the item is played
    item: (url, name) => (Smart.cdn(url) && Smart.hinted(name) && Smart.ok ? `${helper()}/smart/u/master.m3u8?url=${encodeURIComponent(url)}&${smartQuery()}` : url),
  };

  const Config = {
    get debug() {
      return Store.get('torbox_debug', '0') === '1';
    },
    set debug(v) {
      if (typeof v === 'string') {
        const normalized = v.trim().toLowerCase();
        if (['0', 'false', 'off', 'no'].includes(normalized)) v = false;
        else if (['1', 'true', 'on', 'yes'].includes(normalized)) v = true;
      }
      Store.set('torbox_debug', v ? '1' : '0');
    },
    get proxyUrl() {
      return Store.get('torbox_proxy_url', '') || '';
    },
    set proxyUrl(v) {
      const normalized = String(v || '')
        .replace(/[\r\n]+/g, '')
        .trim();
      Store.set('torbox_proxy_url', normalized);
    },
    get apiKey() {
      // Masked at rest via base64 to avoid casual shoulder‑surfing in devtools.
      const b64 = Store.get('torbox_api_key_b64', '');
      if (!b64) return '';
      try {
        return atob(b64);
      } catch {
        Store.set('torbox_api_key_b64', '');
        return '';
      }
    },
    set apiKey(v) {
      const normalized = String(v || '')
        .replace(/[\r\n]+/g, '')
        .trim();
      Store.set('torbox_api_key_b64', normalized ? btoa(normalized) : '');
    },
  };
  const LOG = (...args) => {
    pushDebugLog('log', args);
    if (Config.debug) console.log('[TorBox]', ...args);
  };

  const translate = (key) => {
    try {
      if (window.Lampa && Lampa.Lang && typeof Lampa.Lang.translate === 'function') {
        const value = Lampa.Lang.translate(key);
        if (value !== undefined) return value;
      }
    } catch (err) {
      LOG('Translate error', err);
    }
    return key;
  };

  const translateWithParams = (key, params = {}) => {
    const base = translate(key) || '';
    return base.replace(/\{(\w+)\}/g, (match, p1) => (p1 in params ? params[p1] : match));
  };

  // ───────────────────────────── Utilities ─────────────────────────────
  const Utils = {
    escapeHtml(str = '') {
      const div = document.createElement('div');
      div.textContent = String(str);
      return div.innerHTML;
    },
    formatBytes(bytes = 0, speed = false) {
      const B = Number(bytes) || 0;
      const k = 1024;
      const units = speed
        ? ['B/s', 'KB/s', 'MB/s', 'GB/s', 'TB/s']
        : ['B', 'KB', 'MB', 'GB', 'TB'];
      if (B <= 0) return speed ? '0 KB/s' : '0 B';
      const i = Math.min(Math.floor(Math.log(B) / Math.log(k)), units.length - 1);
      return (B / Math.pow(k, i)).toFixed(2) + ' ' + units[i];
    },
    formatTime(sec = 0) {
      const s = Math.max(0, Math.floor(Number(sec) || 0));
      if (!isFinite(s) || s > 30 * 24 * 3600) return translate('torbox_time_infinite');
      const h = Math.floor(s / 3600);
      const m = Math.floor((s % 3600) / 60);
      const r = s % 60;
      const parts = [];
      if (h) parts.push(translateWithParams('torbox_time_hours_short', { value: h }));
      if (m) parts.push(translateWithParams('torbox_time_minutes_short', { value: m }));
      parts.push(translateWithParams('torbox_time_seconds_short', { value: r }));
      return parts.filter(Boolean).join(' ');
    },
    formatAge(iso) {
      if (!iso) return translate('torbox_not_available');
      const d = new Date(iso);
      if (isNaN(d)) return translate('torbox_not_available');
      const diff = Math.floor((Date.now() - d.getTime()) / 1000);
      const m = Math.floor(diff / 60);
      const h = Math.floor(m / 60);
      const days = Math.floor(h / 24);
      if (diff < 60) return translateWithParams('torbox_age_seconds', { value: diff });
      if (m < 60) return translateWithParams('torbox_age_minutes', { value: m });
      if (h < 24) return translateWithParams('torbox_age_hours', { value: h });
      return translateWithParams('torbox_age_days', { value: days });
    },
    getQualityLabel(title = '', raw) {
      if (raw?.info?.quality) {
        const normalized = String(raw.info.quality)
          .replace(/[^0-9a-z.+-]/gi, '')
          .toUpperCase();
        if (normalized) {
          if (normalized === 'UHD' || normalized === '4K') return '4K';
          if (/^\d{3,4}P$/.test(normalized)) return normalized;
          if (/^\d{3,4}$/.test(normalized)) return `${normalized}P`;
          if (['FHD', 'HD', 'SD'].includes(normalized)) return normalized;
        }
      }
      if (/2160p|4k|uhd/i.test(title)) return '4K';
      if (/1080p|fhd/i.test(title)) return 'FHD';
      if (/720p|hd/i.test(title)) return 'HD';
      return 'SD';
    },
    naturalEpisodeSort(a, b) {
      // Stable, natural sort by file name with numeric segments and then by original index
      const chunk = /(\d+)/g;
      const aa = a.name.split(chunk);
      const bb = b.name.split(chunk);
      for (let i = 0; i < Math.min(aa.length, bb.length); i++) {
        if (i % 2) {
          const d = Number(aa[i]) - Number(bb[i]);
          if (d) return d;
        } else {
          const d = aa[i].localeCompare(bb[i]);
          if (d) return d;
        }
      }
      // Tie-breaker by original index for stable sort
      return (a.__idx ?? 0) - (b.__idx ?? 0);
    },
    clamp(v, min, max) {
      return Math.max(min, Math.min(max, v));
    },
    normalizeProgress(p) {
      const n = Number(p);
      if (!isFinite(n) || n < 0) return 0;
      if (n <= 1) return Utils.clamp(n * 100, 0, 100);
      return Utils.clamp(n, 0, 100);
    },
    // Classify a TorBox torrent record into a UI phase:
    //  - 'ready'       : finished AND has files -> can start playback
    //  - 'finalizing'  : downloaded but not yet playable (TorBox is caching/
    //                    preparing files) -> show a "preparing" message, NOT a
    //                    stale download ETA/speed
    //  - 'downloading' : still downloading -> show progress + ETA
    downloadPhase(d) {
      if (!d || typeof d !== 'object') return 'downloading';
      const finished =
        d.download_state === 'completed' ||
        d.download_state === 'uploading' ||
        !!d.download_finished;
      const hasFiles = Array.isArray(d.files) && d.files.length > 0;
      if (finished && hasFiles) return 'ready';
      const downloadDone =
        finished || Utils.normalizeProgress(d.progress) >= 100 || d.download_state === 'cached';
      return downloadDone ? 'finalizing' : 'downloading';
    },
    sanitizeTokenList(value, { uppercase = false } = {}) {
      const items = String(Array.isArray(value) ? value.join(',') : value || '')
        .split(',')
        .map((item) => String(item || '').replace(/[\r\n]+/g, '').trim())
        .filter(Boolean)
        .map((item) => (uppercase ? item.toUpperCase() : item));
      return Array.from(new Set(items));
    },
    safeClassSelector(str = '') {
      return String(str || '')
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 4)
        .map((part) => part.replace(/[^\w-]/g, ''))
        .filter(Boolean)
        .map((part) => `.${part}`)
        .join('');
    },

    // ─── BTIH helpers ─────────────────────────────────────────────────
    isHex40(s) {
      return typeof s === 'string' && /^[a-fA-F0-9]{40}$/.test(s);
    },
    isBase32Btih(s) {
      return typeof s === 'string' && /^[A-Z2-7]{32}$/.test(s);
    },
    base32ToHex(b32) {
      // RFC 4648 base32 (uppercase, no padding)
      const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
      let bits = '';
      for (const c of b32) {
        const val = alphabet.indexOf(c);
        if (val < 0) throw new Error('Invalid base32 char');
        bits += val.toString(2).padStart(5, '0');
      }
      const out = [];
      for (let i = 0; i + 4 <= bits.length; i += 4) {
        out.push(parseInt(bits.slice(i, i + 4), 2).toString(16));
      }
      const hex = out.join('').toLowerCase();
      // BTIH is exactly 20 bytes = 40 hex chars
      return hex.length >= 40 ? hex.slice(0, 40) : hex.padEnd(40, '0');
    },
    btihFromMagnetOrFields(obj) {
      // Try fields first (case-insensitive variants)
      const direct =
        obj.InfoHash ||
        obj.infoHash ||
        obj.Hash ||
        obj.hash ||
        null;

      const tryNormalize = (raw) => {
        if (!raw) return null;
        const s = String(raw).trim();
        if (Utils.isHex40(s)) return s.toLowerCase();
        const upper = s.toUpperCase();
        if (Utils.isBase32Btih(upper)) return Utils.base32ToHex(upper);
        return null;
      };

      let normalized = tryNormalize(direct);
      if (normalized) return normalized;

      // Magnet parsing:
      const magnet = obj.MagnetUri || obj.magnet || obj.magnetUri || '';
      if (!magnet || typeof magnet !== 'string') return null;

      // Extract xt=urn:btih:VALUE (VALUE may be hex or base32).
      // Hybrid/v2 magnets carry multiple xt params (urn:btih + urn:btmh) in any
      // order, so pick the btih-bearing one explicitly instead of trusting position.
      const q = magnet.split('?')[1] || '';
      const params = new URLSearchParams(q);
      const xt = (params.getAll('xt') || []).find((v) => /^urn:btih:/i.test(v)) || '';
      const raw = xt.replace(/^urn:btih:/i, '');
      // URLSearchParams already decodes once; a second decode of a malformed
      // sequence (e.g. a stray %) throws URIError and would discard the whole
      // parser response, so fall back to the undecoded value.
      let val;
      try {
        val = decodeURIComponent(raw);
      } catch {
        val = raw;
      }

      normalized = tryNormalize(val);
      return normalized;
    },
  };

  // @module release-tags
  // Everything the list can tell about a release before playing it: from the
  // title (Torrentio flags, tracker tags like "Dub + Sub Rus, Eng") and from
  // ffprobe when the parser sent it. Language codes match the preferred-langs
  // setting (RU, EN, UK...).
  const parseReleaseTags = (title, raw) => {
    const t = String(title || '');
    const probe = Array.isArray(raw && raw.ffprobe) ? raw.ffprobe : [];
    const iso = { rus: 'RU', eng: 'EN', ukr: 'UK', jpn: 'JA', jap: 'JA', kor: 'KO', chi: 'ZH', zho: 'ZH', fre: 'FR', fra: 'FR', ger: 'DE', deu: 'DE', spa: 'ES', ita: 'IT', pol: 'PL', por: 'PT', tur: 'TR', hin: 'HI', ara: 'AR', kaz: 'KK', bel: 'BE', ua: 'UK' };
    const flag = { GB: 'EN', US: 'EN', UA: 'UK', JP: 'JA', KR: 'KO', CN: 'ZH', TW: 'ZH', MX: 'ES', BR: 'PT', IN: 'HI', KZ: 'KK', BY: 'BE' };
    const langOf = (code) => {
      const c = String(code || '').toLowerCase();
      if (!c || c === 'und' || c === 'mul') return '';
      return iso[c] || (c.length === 2 ? c.toUpperCase() : '');
    };
    const add = (list, v) => v && !list.includes(v) && list.push(v);
    const tokenRe = /(?:^|[^a-z])(rus|eng|ukr|ua|jpn|jap|kor|chi|fre|fra|ger|deu|spa|ita|pol|por|tur|kaz)(?![a-z])/gi;
    const tokens = (s) => [...String(s).matchAll(tokenRe)].map((m) => langOf(m[1]));

    const audio = [];
    const subs = [];
    const voice = [];
    const sound = [];

    // Subtitles first, so "Sub (Rus, Eng)" is not read as audio languages.
    let rest = t.replace(
      /(?:^|[^a-z])(?:sub(?:s|titles?)?|субт\w*)(?![a-z])\s*[:(]?\s*((?:(?:rus|eng|ukr|ua|jpn|jap|kor|chi|fre|fra|ger|deu|spa|ita|pol|por|tur|kaz)[\s,/+&]*)*)\)?/gi,
      (m, langs) => {
        const found = tokens(' ' + langs);
        found.forEach((l) => add(subs, l));
        if (!found.length) add(subs, 'SUB');
        return ' ';
      }
    );
    if (/multi[\s.-]?subs?/i.test(t)) add(subs, 'MULTI');

    // Torrentio marks languages with flag emoji.
    for (const m of rest.matchAll(/([\u{1F1E6}-\u{1F1FF}])([\u{1F1E6}-\u{1F1FF}])/gu)) {
      const cc = String.fromCharCode(m[1].codePointAt(0) - 0x1f1e6 + 65, m[2].codePointAt(0) - 0x1f1e6 + 65);
      add(audio, flag[cc] || cc);
    }
    tokens(rest).forEach((l) => add(audio, l));

    const voices = [
      [/(?:^|[^a-z])dub(?:bed)?(?![a-z])|дубл/i, 'Dubbed'], // ReleaseTags.java:109: the tag is 'Dubbed', shown translated (voiceLabel)
      [/(?:^|[^a-z])mvo(?![a-z])|многоголос/i, 'MVO'],
      [/(?:^|[^a-z])dvo(?![a-z])|двухголос/i, 'DVO'],
      [/(?:^|[^a-z])avo(?![a-z])|авторск/i, 'AVO'],
      [/(?:^|[^a-z])vo(?![a-z])|одноголос/i, 'VO'],
    ];
    // "Dub (Ukr)" names its language; a bare Dub/MVO is the Russian tracker convention.
    voices.forEach(([re, label]) => {
      const m = rest.match(re);
      if (!m) return;
      add(voice, label);
      const after = rest.slice(m.index + m[0].length).match(/^[a-zа-я]*\s*\(([^)]*)\)/i);
      const langs = after ? tokens(' ' + after[1]) : [];
      (langs.length ? langs : ['RU']).forEach((l) => add(audio, l));
    });
    if (/(?:^|[^a-z])original(?![a-z])|оригинал/i.test(rest)) add(voice, 'Original');
    if (/multi[\s.-]?audio|(?:^|[^a-z])multi(?![a-z.-]?subs?)/i.test(rest)) add(audio, 'MULTI');

    // ffprobe beats guesses from the title.
    probe.forEach((s) => {
      const lang = langOf(s && s.tags && (s.tags.language || s.tags.LANGUAGE));
      if (s && s.codec_type === 'audio') add(audio, lang);
      if (s && s.codec_type === 'subtitle') add(subs, lang || 'SUB');
    });
    if (subs.length > 1 && subs.includes('SUB')) subs.splice(subs.indexOf('SUB'), 1);

    // Sound format
    if (/atmos/i.test(t)) add(sound, 'Atmos');
    if (/true[\s.-]?hd/i.test(t)) add(sound, 'TrueHD');
    if (/dts[\s.:-]?x(?![a-z])/i.test(t)) add(sound, 'DTS:X');
    else if (/dts[\s.-]?hd/i.test(t)) add(sound, 'DTS-HD');
    else if (/(?:^|[^a-z])dts(?![a-z])/i.test(t)) add(sound, 'DTS');
    if (/dd\+|ddp|e-?ac-?3/i.test(t)) add(sound, 'DD+');
    else if (/(?:^|[^a-z])(?:ac-?3|dd)(?![a-z+])/i.test(t)) add(sound, 'DD');
    if (/(?:^|[^a-z])aac(?![a-z])/i.test(t)) add(sound, 'AAC');
    if (/flac/i.test(t)) add(sound, 'FLAC');
    const probeCodec = { truehd: 'TrueHD', eac3: 'DD+', ac3: 'DD', dts: 'DTS', aac: 'AAC', flac: 'FLAC', opus: 'Opus' };
    let channels = 0;
    probe.forEach((s) => {
      if (!s || s.codec_type !== 'audio') return;
      const c = probeCodec[String(s.codec_name || '').toLowerCase()];
      if (c && !(c === 'DTS' && sound.some((x) => /^DTS/.test(x)))) add(sound, c);
      channels = Math.max(channels, Number(s.channels) || 0);
    });
    const ch = t.match(/(?:^|\D)([2-9])[\s.]([01])(?!\d|\s*[gmkt]i?b)/i) || t.match(/(?:^|[^a-z\d])([68])ch(?![a-z])/i);
    if (ch) add(sound, ch[2] !== undefined ? `${ch[1]}.${ch[2]}` : ch[1] === '8' ? '7.1' : '5.1');
    else if (channels >= 8) add(sound, '7.1');
    else if (channels >= 6) add(sound, '5.1');

    // Video
    const v = probe.find((s) => s && s.codec_type === 'video');
    const w = v ? Number(v.width) || 0 : 0;
    const res =
      w >= 3000 || /2160p|(?:^|[^a-z\d])(?:4k|uhd)(?![a-z])/i.test(t) ? '4K'
      : w >= 1800 || /1080[pi]/i.test(t) ? '1080p'
      : w >= 1200 || /720p/i.test(t) ? '720p'
      : w > 0 ? `${Number(v.height) || w}p`
      : /(?:480|576)p/i.test(t) ? 'SD' : '';
    const vt = String((raw && raw.info && raw.info.videotype) || '');
    const dv = /(?:^|[^a-z])(?:dv|dovi)(?![a-z])|dolby[\s.]?vision/i.test(t) || /dovi|vision/i.test(vt);
    const hdr = /hdr10\+|hdr10plus/i.test(t) ? 'HDR10+' : /hdr10/i.test(t) ? 'HDR10' : /hdr/i.test(t) || /hdr/i.test(vt) ? 'HDR' : '';
    const codecName = String((v && v.codec_name) || '').toLowerCase();
    const codec =
      codecName === 'hevc' || /hevc|[hx][\s.]?265/i.test(t) ? 'HEVC'
      : codecName === 'av1' || /(?:^|[^a-z])av1(?![a-z\d])/i.test(t) ? 'AV1'
      : codecName === 'h264' || /(?:^|[^a-z])avc(?![a-z])|[hx][\s.]?264/i.test(t) ? 'AVC'
      : codecName ? codecName.toUpperCase() : '';
    const sources = [
      [/remux/i, 'Remux'], [/bd-?rip|br-?rip/i, 'BDRip'], [/blu-?ray|(?:^|[^a-z])bd(?:25|50|66|100)?(?![a-z])/i, 'BluRay'],
      [/web-?dl/i, 'WEB-DL'], [/web-?rip/i, 'WEBRip'], [/(?:^|[^a-z])web(?![a-z])/i, 'WEB'], [/hdtv/i, 'HDTV'],
      [/dvd/i, 'DVD'], [/cam-?rip|(?:^|[^a-z])(?:cam|ts|tc|telesync|telecine)(?![a-z])/i, 'CAM'],
    ];
    const source = (sources.find(([re]) => re.test(t)) || [])[1] || '';

    return {
      res,
      hdr: [dv ? 'DV' : '', hdr].filter(Boolean),
      codec,
      bit10: /10[\s.-]?bit|hi10/i.test(t) || /10le|p010/.test(String((v && v.pix_fmt) || '')),
      source,
      audio,
      voice,
      sound,
      subs,
      studios: Array.isArray(raw && raw.info && raw.info.voices) ? raw.info.voices.filter(Boolean).map(String) : [],
    };
  };
  // @end release-tags

  const sanitizeExtensions = (value) => {
    const parts = String(Array.isArray(value) ? value.join(',') : value || '')
      .split(/[,\s]+/)
      .map((ext) => ext.replace(/[^a-z0-9]/gi, '').toLowerCase())
      .filter(Boolean);
    const unique = Array.from(new Set(parts));
    return unique.length ? unique : DEFAULT_VIDEO_EXTENSIONS.split(',');
  };

  const setVideoExtensions = (value) => {
    const sanitized = sanitizeExtensions(value);
    const serialized = sanitized.join(',');
    if (Store.get('torbox_video_extensions', '') !== serialized) {
      Store.set('torbox_video_extensions', serialized);
    }
    return sanitized;
  };

  const getVideoExtensions = () => setVideoExtensions(Store.get('torbox_video_extensions', DEFAULT_VIDEO_EXTENSIONS));

  const normalizeTrackRetries = (value) => {
    const num = Math.round(Number(value));
    return Utils.clamp(Number.isFinite(num) ? num : 24, CONST.TRACK_RETRIES_MIN, CONST.TRACK_RETRIES_MAX);
  };

  const setTrackRetries = (value) => {
    const safe = normalizeTrackRetries(value);
    Store.set('torbox_track_retries', String(safe));
    return safe;
  };

  const getTrackRetries = () => setTrackRetries(Store.get('torbox_track_retries', '24'));

  const normalizeTrackInterval = (value) => {
    const num = Math.round(Number(value));
    return Utils.clamp(
      Number.isFinite(num) ? num : CONST.TRACKING_POLL_INTERVAL_MS,
      CONST.TRACK_INTERVAL_MIN_MS,
      CONST.TRACK_INTERVAL_MAX_MS
    );
  };

  const setTrackIntervalMs = (value) => {
    const safe = normalizeTrackInterval(value);
    Store.set('torbox_track_interval_ms', String(safe));
    return safe;
  };

  const getTrackIntervalMs = () => setTrackIntervalMs(Store.get('torbox_track_interval_ms', CONST.TRACKING_POLL_INTERVAL_MS));

  const setStoredBool = (key, value) => {
    const bool = parseBoolean(value, false);
    Store.set(key, bool ? '1' : '0');
    return bool;
  };
  const getStoredBool = (key, fallback = false) => parseBoolean(Store.get(key, fallback ? '1' : '0'), fallback);

  const setDefaultCachedOnly = (value) => setStoredBool('torbox_default_cached_only', value);
  const getDefaultCachedOnly = () => getStoredBool('torbox_default_cached_only', false);

  const setPreferPermanentLink = (value) => setStoredBool('torbox_requestdl_permanent', value);
  const getPreferPermanentLink = () => getStoredBool('torbox_requestdl_permanent', false);

  const ParserHealth = (() => {
    const STORAGE_KEY = 'torbox_parser_health_v1';
    let cache = null;

    const load = () => {
      if (cache) return cache;
      try {
        const parsed = JSON.parse(Store.get(STORAGE_KEY, '{}'));
        cache = parsed && typeof parsed === 'object' ? parsed : {};
      } catch {
        cache = {};
      }
      return cache;
    };

    const save = () => {
      try {
        Store.set(STORAGE_KEY, JSON.stringify(load()));
      } catch {
        /* ignore storage errors */
      }
    };

    const normalizeDomain = (domain) => String(domain || '').trim().toLowerCase();

    const getEntry = (domain) => {
      const key = normalizeDomain(domain);
      if (!key) return {};
      const entry = load()[key];
      return entry && typeof entry === 'object' ? entry : {};
    };

    const updateEntry = (domain, patch) => {
      const key = normalizeDomain(domain);
      if (!key) return {};
      const next = Object.assign({}, getEntry(key), patch || {});
      load()[key] = next;
      save();
      return next;
    };

    const getCooldownUntil = (domain) => {
      const raw = Number(getEntry(domain).cooldownUntil) || 0;
      if (raw > Date.now()) return raw;
      if (raw) updateEntry(domain, { cooldownUntil: 0 });
      return 0;
    };

    return {
      getCooldownUntil,
      isCoolingDown(domain) {
        return getCooldownUntil(domain) > Date.now();
      },
      markFailure(domain, kind) {
        const now = Date.now();
        return updateEntry(domain, {
          lastFailureAt: now,
          lastFailureKind: String(kind || 'failure'),
          cooldownUntil: now + CONST.PARSER_COOLDOWN_MS,
        });
      },
      markSuccess(domain) {
        return updateEntry(domain, {
          lastSuccessAt: Date.now(),
          cooldownUntil: 0,
        });
      },
    };
  })();

  const setDebugOverlayEnabled = (value) => setStoredBool('torbox_debug_overlay', value);
  const getDebugOverlayEnabled = () => getStoredBool('torbox_debug_overlay', false);

  const setAutoPickMovieFile = (value) => setStoredBool('torbox_auto_pick_movie_file', value);
  const getAutoPickMovieFile = () => getStoredBool('torbox_auto_pick_movie_file', true);

  const normalizeQualityOrder = (value) => {
    const allowed = ['4K', 'FHD', 'HD', 'SD'];
    const items = Utils.sanitizeTokenList(value, { uppercase: true }).filter((item) => allowed.includes(item));
    return items.length ? items : allowed;
  };
  const setQualityOrder = (value) => {
    const order = normalizeQualityOrder(value);
    Store.set('torbox_pref_quality_order', order.join(','));
    return order;
  };
  const getQualityOrder = () => setQualityOrder(Store.get('torbox_pref_quality_order', '4K,FHD,HD,SD'));

  const setPreferredAudioLangs = (value) => {
    const langs = Utils.sanitizeTokenList(value, { uppercase: true });
    Store.set('torbox_pref_audio_langs', langs.join(','));
    return langs;
  };
  const getPreferredAudioLangs = () => setPreferredAudioLangs(Store.get('torbox_pref_audio_langs', ''));
  // Sources.audio (Sources.java:274-280): DDD's audio_lang for the picked languages, Russian first then Ukrainian; '' = the player's own
  // @module audiolang
  const audioLangParam = (langs) => {
    const picked = (langs || []).map((l) => String(l).toUpperCase());
    return [picked.includes('RU') ? 'ru' : '', picked.includes('UK') || picked.includes('UA') ? 'uk' : ''].filter(Boolean).join(',');
  };
  // @end audiolang
  const voiceLabel = (v) => (v === 'Dubbed' ? translate('torbox_voice_dubbed') : v);

  const setPreferredVideoCodecs = (value) => {
    const codecs = Utils.sanitizeTokenList(value, { uppercase: true });
    Store.set('torbox_pref_video_codecs', codecs.join(','));
    return codecs;
  };
  const getPreferredVideoCodecs = () => setPreferredVideoCodecs(Store.get('torbox_pref_video_codecs', ''));

  const setExcludedTrackers = (value) => {
    const trackers = Utils.sanitizeTokenList(value, { uppercase: false });
    Store.set('torbox_excluded_trackers', trackers.join(','));
    return trackers;
  };
  const getExcludedTrackers = () => setExcludedTrackers(Store.get('torbox_excluded_trackers', ''));

  const isCachedFlagTrue = (flag) => {
    if (flag === true || flag === 'true') return true;
    if (flag === false || flag === 'false') return false;
    if (typeof flag === 'number') return flag > 0;
    if (typeof flag === 'string') {
      const norm = flag.toLowerCase();
      if (['1', 'true', 'cached', 'ready', 'available', 'complete', 'completed'].includes(norm)) return true;
      if (['0', 'false', 'missing', 'not_cached'].includes(norm)) return false;
    }
    if (flag && typeof flag === 'object') {
      if ('cached' in flag) return isCachedFlagTrue(flag.cached);
      if ('ready' in flag) return isCachedFlagTrue(flag.ready);
      if ('status' in flag) return isCachedFlagTrue(flag.status);
      if ('available' in flag) return isCachedFlagTrue(flag.available);
      return Object.values(flag).some(isCachedFlagTrue);
    }
    return false;
  };

  // ───────────────────────────── In-memory LRU cache with TTL ─────────────────────────────
  const Cache = (() => {
    const map = new Map(); // k -> {ts, val}
    return {
      get(k) {
        if (!map.has(k)) return null;
        const entry = map.get(k);
        if (Date.now() - entry.ts > CONST.CACHE_TTL_MS) {
          map.delete(k);
          return null;
        }
        // LRU promote
        map.delete(k);
        map.set(k, entry);
        return entry.val;
      },
      set(k, v) {
        if (map.has(k)) map.delete(k);
        map.set(k, { ts: Date.now(), val: v });
        // Evict oldest
        if (map.size > CONST.CACHE_LIMIT) {
          const oldestKey = map.keys().next().value;
          map.delete(oldestKey);
        }
      },
      clear() {
        map.clear();
      },
    };
  })();

  // @module picks
  // LampaX's ▶ Play and Search sheet, as pure rules (Sources.best, TorBoxRows.isDisc, ParserQuery).
  const Picks = {
    // TorBoxRows.isDisc: a whole Blu-ray disc (the player can't open one), by its name and size
    isDisc(text, bytes, filename) {
      const has = (re, s) => new RegExp(re, 'i').test(String(s || ''));
      if (has('\\.(mkv|mp4|avi|webm|mov)$', filename)) return false;
      return has('blu-?ray[ ._-]?disc|full[ ._-]?blu-?ray|complete[ ._-]+(uhd[ ._-]+)?blu-?ray|\\bbdmv\\b|\\bbd(25|50|66|100)\\b|\\.iso\\b', text)
        || (bytes >= 15e9 && has('\\bblu-?ray\\b', text) && has('\\b(avc|hevc|vc-?1|mpeg-?2)\\b', text) && !has('remux|x26[45]|\\bweb|rip\\b', text));
    },
    // ▶ Play's release: the biggest cached one in the wanted audio languages (none wanted: any), never a whole disc;
    // the first of equal sizes (the list's own order). items: the list's rows {cached, size, raw_title, filename, audio_langs}
    // maxBytes: a ceiling (0 none) that gives way when nothing is under it
    // soft: the languages are a guess (the interface's), not the user's: a release tagged with one is preferred, then an untagged
    // one, then any, so something cached always starts
    best(items, wanted, maxBytes = 0, soft = false) {
      const want = new Set((wanted || []).map((l) => String(l).toUpperCase()));
      const langs = (t) => (t.audio_langs || []).map((l) => String(l).toUpperCase());
      const ok = (items || []).filter((t) => t && t.cached && !Picks.isDisc(t.raw_title, t.size, t.filename));
      const tiers = soft && want.size
        ? [ok.filter((t) => langs(t).some((l) => want.has(l))), ok.filter((t) => !langs(t).length), ok]
        : [want.size ? ok.filter((t) => langs(t).some((l) => want.has(l))) : ok];
      const pick = (list) => list.reduce((best, t) => (!best || (Number(t.size) || 0) > (Number(best.size) || 0) ? t : best), null);
      for (const tier of tiers) {
        if (!tier.length) continue;
        // maxBytes: a ceiling that gives way when nothing in the tier is under it
        const under = maxBytes ? tier.filter((t) => !(Number(t.size) > maxBytes)) : tier;
        return pick(under.length ? under : tier);
      }
      return null;
    },
    // No audio language set (native: all): the interface language's, ru -> RU, uk -> UK or RU, else EN
    defaultLangs: (ui) => ({ ru: ['RU'], uk: ['UK', 'RU'] }[String(ui || '').toLowerCase()] || ['EN']),
    // ParserQuery.offered: one row per text the parsers can be asked by, each the very text sent as Query=
    offered(imdb, kp, name, original, year) {
      const out = [];
      const n = String(name || '').trim();
      const o = String(original || '').trim();
      const y = String(year || '').trim();
      if (/^tt\d+$/.test(String(imdb || ''))) out.push({ kind: 'imdb', query: imdb });
      if (kp > 0) out.push({ kind: 'kp', query: 'kp' + kp }); // MaxVol answers kp<id>, bare digits 0 (measured by LampaX)
      if (n) out.push({ kind: 'title', query: `${n} ${y}`.trim() });
      if (o && o.toLowerCase() !== n.toLowerCase()) out.push({ kind: 'original', query: `${o} ${y}`.trim() });
      return out;
    },
    // ParserQuery.cis: a Russian/Ukrainian/CIS title: its origin countries, or with none its original language
    cis(countries, lang) {
      const CIS = ['RU', 'UA', 'BY', 'KZ', 'UZ', 'KG', 'TJ', 'AM', 'AZ', 'GE', 'MD'];
      if (Array.isArray(countries) && countries.length) return countries.some((c) => CIS.includes(String(c).toUpperCase()));
      return ['ru', 'uk', 'be', 'kk'].includes(String(lang || '').toLowerCase());
    },
    // ParserQuery.autoOrder: what Auto asks the parsers by, in order: kp<id> first for a CIS title with a known id
    autoOrder(imdb, kp, cis) {
      const out = [];
      if (cis && kp > 0) out.push('kp');
      if (/^tt\d+$/.test(String(imdb || ''))) out.push('imdb');
      out.push('names');
      return out;
    },
  };
  // @end picks

  // @module mergefilters
  // The stored filters over the defaults, a missing key is "all" (SourceFilter.java:130-140); bad JSON throws
  const mergeFilters = (defaults, json) => {
    const o = JSON.parse(json);
    if (!o || typeof o !== 'object' || Array.isArray(o)) throw new Error('bad filters');
    return Object.fromEntries(Object.keys(defaults).map((k) => [k, typeof o[k] === 'string' ? o[k] : 'all']));
  };
  // @end mergefilters

  // @module packfiles
  // TorBoxRows' file rules (TorBoxRows.java:437-511) as pure functions over a torrent's video files {id, name, short_name, size}.
  const PackFiles = (() => {
    const leafOf = (f) => String((f && f.short_name) || (f && f.name) || '').split('/').pop();
    const baseOf = (f) => String((f && f.name) || '').split('/').pop();
    // no sample clips (TorBoxRows.java:431,448-452)
    const videos = (files) => (files || []).filter((f) => f && !/\bsample\b/i.test(f.name || ''));
    // {season, episode} the file name says (TorBoxRows.java:432-446), null when none
    const episodeOf = (name) => {
      const res = [/S(\d{1,2})[ ._-]?E(\d{1,3})(?!\d)/i, /(?:^|[^\d])(\d{1,2})x(\d{2,3})(?!\d)/i, /S(\d{1,2})[ ._-]?EP(\d{1,3})(?!\d|\s*-\s*\d)/i, /\bS(\d{1,2}) - (\d{1,3})(?![\w-])/i];
      for (const re of res) {
        const m = re.exec(String(name || ''));
        if (m) return { season: parseInt(m[1], 10), episode: parseInt(m[2], 10) };
      }
      return null;
    };
    // The season a file's own folder names ("Season 2/", "S02/", "2 сезон/"); 0: none, or several ("S01-S03/")
    // (TorBoxRows.folderSeason)
    const folderSeason = (path) => {
      const parts = String(path || '').split('/');
      if (parts.length < 2) return 0;
      const re = /(?:^|[^a-zа-яё0-9])(?:season|сезон|s)[\s._-]*(\d{1,3})(?!\d)|(?:^|[^a-zа-яё0-9])(\d{1,3})[\s._-]*(?:season|сезон)/gi;
      let found = 0;
      let m;
      while ((m = re.exec(parts[parts.length - 2]))) {
        const n = parseInt(m[1] || m[2], 10);
        if (found && found !== n) return 0;
        found = n;
      }
      return found;
    };
    // File of a season pack whose name carries this episode (S01E02, 1x02, "_-_02_", "Серия 2"), TorBoxRows.java:466-478
    const matchEpisode = (files, season, episode) => {
      if (!season || !episode) return null;
      const sep = '[\\s._\\-\\[\\](){}]';
      const patterns = [
        new RegExp(`s0?${season}[\\s._-]*e0?${episode}(?!\\d)`, 'i'),
        new RegExp(`\\b0?${season}x0?${episode}\\b`, 'i'),
        new RegExp(`(?:серия|эпизод)[\\s._-]*0?${episode}(?!\\d)`, 'i'),
        new RegExp(`\\b0?${episode}\\s*(?:серия|эпизод)`, 'i'),
        // a bare number, not the season's ("Season 2 - 01"), not 2.0, 02.5 or 1080/x265; "02.mkv" and "02v2" are episode 2
        new RegExp(`(?:^|${sep})0?${episode}(?:v\\d)?(?!\\d|[.,]\\d)(?:${sep}|$)`, 'i'),
      ];
      const seasonWord = /(?:season|сезон)[\s._]*\d+/gi;
      // folders tell seasons apart only when the pack has several ("Season 1/", "Season 2/"): one root folder ("S2",
      // "S01-04") filters nothing, its numbering may not be the card's
      const byFolder = new Set(files.map((f) => folderSeason(f && f.name))).size > 1;
      // the most specific pattern across all the files: a later S01E02 beats an earlier bare 02 (TorBoxRows.matchEpisode)
      for (let i = 0; i < patterns.length; i++) {
        const last = i === patterns.length - 1;
        const hit = files.find((f) => {
          const folder = folderSeason(f && f.name);
          if (byFolder && folder && folder !== season) return false; // "Season 1/02.mkv" is not season 2's
          return patterns[i].test(last ? baseOf(f).replace(seasonWord, ' ') : baseOf(f));
        });
        if (hit) return hit;
      }
      return null;
    };
    // The release's own name says it ends before this episode («1-6 из 8», «[+6 серия]», «S01E01-06») or is another single
    // one. Anything unclear is not said: a release wrongly hidden is worse than one that fails to open
    const lacksEpisode = (name, episode) => {
      const title = String(name || '').split('\n')[0];
      if (!episode || !title) return false;
      if (/s\d{1,2}[\s._]?e\d{1,3}\s*[-–]\s*s\d/i.test(title)) return false; // runs into another season
      const other = /(?:сезон|season|диск|disc|dvd|част)[a-zа-яё]*\s*:?\s*$/i; // «Сезоны: 1-3 из 5» counts no episodes
      const otherAfter = /^\d*\s*(?:сезон|season|диск|disc|dvd|част)/i;
      let last = 0;
      [
        /s\d{1,2}[\s._]?e(\d{1,3})(?:\s*[-–]\s*e|[-–])(\d{1,3})(?![\da-zа-яё])/gi,
        /(\d{1,3})\s*[-–]\s*(\d{1,3})\s*(?:сери[яий]\s*)?(?:из|of)\s*(?=\d)/gi,
        /(?:серии|серия|эпизоды)\s*:?\s*(\d{1,3})\s*[-–]\s*(\d{1,3})(?!\d)\s*/gi,
        /\[\s*\+()\s*(\d{1,3})\s*серия\s*\]/gi,
      ].forEach((re) => {
        let m;
        while ((m = re.exec(title))) {
          if (other.test(title.slice(0, m.index)) || otherAfter.test(title.slice(re.lastIndex))) continue;
          if (Number(m[2]) >= Number(m[1])) last = Math.max(last, Number(m[2]));
        }
      });
      if (last) return last < episode;
      const all = title.match(/s\d{1,2}[\s._]?e\d{1,3}/gi);
      if (!all || all.length !== 1) return false;
      const at = title.indexOf(all[0]) + all[0].length;
      if (/^(?:[\s._+&,-]*e\d|\s*[+&,]\s*\d{1,3}(?!\d))/i.test(title.slice(at))) return false; // two episodes in one
      return Number(/e(\d+)$/i.exec(all[0])[1]) !== episode;
    };
    return {
      lacksEpisode,
      leafOf,
      episodeOf,
      // Film.heading: what a source list or the player calls what is played: "Foundation · S3 E5", a film's name alone
      heading: (name, season, episode) => (season > 0 ? `${name} · S${season} E${episode}` : String(name || '')),
      matchEpisode,
      // A film's file: by name, else Torrentio's index if a video, else the biggest video; null: none (TorBoxRows.java:454-461)
      film(files, fileIdx, name) {
        const vids = videos(files);
        if (name) {
          const hit = vids.find((f) => f.short_name === name || baseOf(f) === name);
          if (hit) return hit;
        }
        const byIdx = fileIdx == null ? null : vids.find((f) => Number(f.id) === Number(fileIdx));
        if (byIdx) return byIdx;
        return vids.reduce((b, f) => (!b || (Number(f.size) || 0) > (Number(b.size) || 0) ? f : b), null);
      },
      // An episode's file: the one the season/episode name, else Torrentio's file name; a pack of several videos with neither:
      // null, never the first file; a single video plays (TorBoxRows.java:482-490)
      episode(files, season, episode, name) {
        const vids = videos(files);
        const m = matchEpisode(vids, season, episode);
        if (m) return m;
        if (name) {
          const hit = vids.find((f) => leafOf(f).toLowerCase() === String(name).toLowerCase());
          if (hit) return hit;
        }
        return vids.length === 1 ? vids[0] : null;
      },
      // The pack's playlist: only files whose names carry an episode, one per episode (the bigger), by season/episode;
      // [] when the current file has none or is not in it (TorBoxRows.java:492-511)
      playlist(files, current) {
        if (!current || !episodeOf(leafOf(current))) return [];
        const all = videos(files)
          .map((f) => ({ ...episodeOf(leafOf(f)), file: f }))
          .filter((e) => e.season !== undefined)
          .sort((a, b) => a.season - b.season || a.episode - b.episode || (Number(b.file.size) || 0) - (Number(a.file.size) || 0));
        const one = all.filter((e, i) => !i || e.season !== all[i - 1].season || e.episode !== all[i - 1].episode);
        return one.some((e) => String(e.file.id) === String(current.id)) ? one : [];
      },
    };
  })();
  // @end packfiles

  // What the parsers are asked by on each card ('' or none: Auto), chosen in the Search sheet; kept until the page closes
  const ASKED = new Map();
  const askedKey = (movie) => `${movie && (movie.name || movie.first_air_date) ? 'tv' : 'movie'}${movie && movie.id}`;
  const askedFor = (movie) => ASKED.get(askedKey(movie)) || '';

  // A release's other episodes found, kept for the page's life: a repeat play asks only the episodes not found yet
  const RELEASE_MEMORY = new Map(); // imdb|season|release → Map(episode → {episode, hash, fileIdx, name})
  const RELEASE_LISTS_MS = 8000; // the other episodes' lists, together
  const RELEASE_WINDOW = 10; // episodes either side of the playing one
  const RELEASE_MISSES = new Set(); // imdb|season|release|episode with no such release

  // The card's Kinopoisk id: its own field, else what online_mod's search found (window.online_mod_kp_of, when it shares it); 0 none
  const kpOf = (movie) => {
    const own = +(movie && (movie.kinopoisk_id || movie.kp_id));
    if (own > 0) return own;
    try {
      return (typeof window.online_mod_kp_of === 'function' && +window.online_mod_kp_of(movie)) || 0;
    } catch (e) {
      return 0;
    }
  };

  // @module cardpick
  // The season and episode a card names. An anime season's episode 0 (online_mod's «00») keeps its season: LampaX asks
  // that season's torrents as a season (WhereScreen -> showSources(film, card, season, 0); TorBoxRows.matchEpisode takes none
  // below 1), so its pick is {season, 0}, never the bare season list. null: no season, or no episode named.
  const cardPick = (m) => {
    const s = Number(m && (m.season_number || m.season)) || 0;
    const e = m && (m.episode_number ?? m.episode);
    return s && e != null && e !== '' && Number(e) >= 0 ? { season: s, episode: Number(e), title: '' } : null;
  };
  // @end cardpick

  // @module nextaired
  // LampaX LocalMine.Show.after (029fbef): the aired episode after (s, e), the next season's first after a season's last;
  // null: not known to exist, or not aired yet. seasons: [{season, episodes}], last: the card's last_episode_to_air.
  const NextAired = {
    after(seasons, last, s, e) {
      const lastS = Number(last && last.season_number) || 0;
      const lastE = Number(last && last.episode_number) || 0;
      const list = (seasons || []).map((x) => ({ n: Number(x.season) || 0, c: Number(x.episodes) || 0 }));
      const cur = list.find((x) => x.n === s);
      if (!cur || !cur.c) return null;
      let next = [s, e + 1];
      if (e >= cur.c) {
        const later = list.filter((x) => x.n > s && x.c > 0).sort((a, b) => a.n - b.n)[0];
        if (!later) return null;
        next = [later.n, 1];
      }
      return next[0] < lastS || (next[0] === lastS && next[1] <= lastE) ? { season: next[0], episode: next[1] } : null;
    },
  };
  // @end nextaired

  // @module release
  // A release that puts each episode out as its own torrent (LampaX TorBoxRows, bc49724 and 1617084): the names are all
  // alike but for the number, "[Cytox] ... S03E09 1080p ... x265" then "S03E10"
  const ReleaseRun = {
    // A release's name without its episode: the number, and an episode's own title up to the resolution, dropped, the
    // season kept, separators folded; '' when it names no episode.
    of(title) {
      const t = String(title || '').split('\n')[0]; // Torrentio's second line holds the seeders, size and tracker
      const m = /\bS(\d{1,2})E\d{1,4}\b/i.exec(t);
      if (!m) return '';
      const rest = t.slice(m.index + m[0].length).replace(/^[\s\S]*?(?=\b\d{3,4}p\b)/i, '');
      return (t.slice(0, m.index) + ' s' + parseInt(m[1], 10) + 'e ' + rest).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    },
    // Among another episode's rows, the one of the same release as title; the most seeded of several; null when none.
    // Not by tracker: one group's E07 is on one tracker, E08 on another.
    same(rows, title) {
      const want = ReleaseRun.of(title);
      if (!want) return null;
      let best = null;
      (rows || []).forEach((e) => {
        if (ReleaseRun.of(e.Title) === want && (!best || (Number(e.Seeders) || 0) > (Number(best.Seeders) || 0))) best = e;
      });
      return best;
    },
    // The season's last aired episode from `episode` on; next(e) is the aired episode after e as {season, episode} or null
    lastAired(season, episode, next) {
      let e = episode;
      for (let guard = 0; guard < 1000; guard++) {
        const n = next(e);
        if (!n || n.season !== season) break;
        e = n.episode;
      }
      return e;
    },
    before: (episode) => Array.from({ length: Math.max(0, episode - 1) }, (_, i) => episode - 1 - i), // nearest first
    after: (episode, last) => Array.from({ length: Math.max(0, last - episode) }, (_, i) => episode + 1 + i),
    // One side from the chosen episode out, while at(n) finds the release (null: none, or no answer in time); the chosen
    // torrent's own hash ends a side too (a two-episode release listed under its second).
    async side(order, at, chosenHash) {
      const out = [];
      for (const n of order) {
        const k = await at(n);
        if (!k || String(k.hash).toLowerCase() === String(chosenHash).toLowerCase()) break;
        out.push(k);
      }
      return out;
    },
    // A side from the chosen one out while TorBox has each cached: the first it lacks ends the side (opening it would
    // start a download in the account). has: a Set of lower-case hashes; null (it could not say): none.
    cachedRun(side, has) {
      const out = [];
      for (const k of side) {
        if (!has || !has.has(String(k.hash).toLowerCase())) break;
        out.push(k);
      }
      return out;
    },
  };
  // @end release

  // ───────────────────────────── Networking (own server / Android native / CORS proxy) ─────────────────────────────
  const Api = (() => {
    const TB_MAIN = 'https://api.torbox.app/v1/api';

    function requireProxy(base) {
      if (!base || !String(base).trim()) {
        const err = { type: 'validation', message: translate('torbox_error_cors_missing') };
        throw err;
      }
    }

    function requireApiKey() {
      if (!Config.apiKey) {
        const err = { type: 'validation', message: translate('torbox_error_api_key_missing') };
        throw err;
      }
    }

    function parseJsonSafe(text) {
      try {
        return typeof text === 'string' ? JSON.parse(text) : text;
      } catch {
        return null;
      }
    }

    function extractApiDetail(json, text) {
      const direct =
        json?.detail ||
        json?.message ||
        json?.error ||
        json?.data?.detail ||
        json?.data?.message ||
        '';
      const normalized = String(direct || '').replace(/\s+/g, ' ').trim();
      if (normalized) return Utils.escapeHtml(normalized);

      const plain = String(text || '').trim();
      if (plain && plain.length <= 180 && !/^</.test(plain)) return Utils.escapeHtml(plain);
      return '';
    }

    function buildProxyUrl(base, target) {
      const raw = String(base || '').trim();
      if (!raw) return raw;

      try {
        const proxyUrl = new URL(raw);
        proxyUrl.searchParams.set('url', target);
        return proxyUrl.toString();
      } catch (_) {
        if (raw.includes('{url}')) {
          return raw.replace('{url}', encodeURIComponent(target));
        }
        if (raw.includes('%s')) {
          return raw.replace('%s', encodeURIComponent(target));
        }

        const hasQuery = raw.includes('?');
        const endsWithJoin = /[?&]$/.test(raw);
        if (/[?&]url=/.test(raw)) {
          return raw.replace(/([?&]url=)[^&#]*/i, (_, prefix) => `${prefix}${encodeURIComponent(target)}`);
        }
        const joiner = hasQuery ? (endsWithJoin ? '' : '&') : '?';
        return `${raw}${joiner}url=${encodeURIComponent(target)}`;
      }
    }

    // The same «Адрес своего сервера» field online_mod uses for Alloha/Turbo/HDrezka.
    function helperServer() {
      try {
        return normalizeHelperServer(Lampa.Storage.get('online_mod_alloha_server', ''));
      } catch (_) {
        return '';
      }
    }

    function canUseNative() {
      try {
        return !!(Lampa.Platform.is('android') && typeof Lampa.Reguest === 'function');
      } catch (_) {
        return false;
      }
    }

    // Lampa's native network on Android is not bound by CORS. Success gets the body only (HTTP 2xx);
    // errors get a jqXHR-like object with status/responseText, as online_mod relies on.
    function nativeRequest(url, fetchOptions, headers, signal, timeoutMs) {
      return new Promise((resolve, reject) => {
        const net = new Lampa.Reguest();
        const onAbort = () => {
          net.clear();
          const e = new Error('aborted');
          e.name = 'AbortError';
          reject(e);
        };
        if (signal.aborted) return onAbort();
        signal.addEventListener('abort', onAbort, { once: true });

        let post = false;
        if ((fetchOptions.method || 'GET').toUpperCase() === 'POST') {
          const body = fetchOptions.body;
          // FormData cannot cross the native bridge; TorBox takes the same fields url-encoded.
          post = typeof FormData !== 'undefined' && body instanceof FormData ? new URLSearchParams(body).toString() : String(body || '');
          headers = Object.assign({ 'Content-Type': 'application/x-www-form-urlencoded' }, headers);
        }

        // Slightly longer than our own timer, so the caller's timeout message wins.
        net.timeout(timeoutMs + 1000);
        net['native'](
          url,
          (str) => {
            signal.removeEventListener('abort', onAbort);
            resolve({ status: 200, text: typeof str === 'string' ? str : JSON.stringify(str) });
          },
          (a, c) => {
            signal.removeEventListener('abort', onAbort);
            if (a && a.status) resolve({ status: a.status, text: a.responseText || '' });
            else reject(new Error((net.errorDecode && net.errorDecode(a, c)) || translate('torbox_error_network')));
          },
          post,
          { dataType: 'text', headers }
        );
      });
    }

    async function request(url, opt = {}, outerSignal) {
      const { timeoutMs: optTimeoutMs, is_torbox_api: isTorBoxApiFlag, ...fetchOptions } = opt;
      const isTorBox = isTorBoxApiFlag !== false; // default true (only TorBox gets the API key)
      if (isTorBox) requireApiKey();

      // TorBox API: own server, then Android native, then the CORS proxy (api.torbox.app answers CORS for torbox.app
      // only, so a browser needs one). A public parser: Android native, else straight (they send CORS), the proxy only
      // if that fails.
      const helper = isTorBox && url.startsWith(TB_MAIN + '/') ? helperServer() : '';
      let mode = helper ? 'helper' : canUseNative() ? 'native' : isTorBox ? 'proxy' : 'direct';
      // An empty field turns the proxy off for TorBox only; public parsers carry no key and still need one in a browser.
      const proxyBase = isTorBox ? Config.proxyUrl : Config.proxyUrl || DEFAULT_PROXY_URL;
      if (mode === 'proxy') requireProxy(proxyBase);

      const controller = new AbortController();
      const timeoutMs = Math.max(1, Number(optTimeoutMs) || CONST.TORBOX_API_TIMEOUT_MS);
      const t = setTimeout(() => controller.abort(), timeoutMs);
      const onOuterAbort = () => controller.abort();
      if (outerSignal) outerSignal.addEventListener('abort', onOuterAbort, { once: true });

      const headers = Object.assign({}, fetchOptions.headers || {});
      delete headers.Authorization; // never forward auth headers through proxy
      // TorBox takes Authorization: Bearer; only the CORS worker takes X-Api-Key (and converts it).
      const authFor = (m) =>
        !isTorBox ? headers : m === 'proxy' ? { ...headers, 'X-Api-Key': Config.apiKey } : { ...headers, Authorization: `Bearer ${Config.apiKey}` };

      try {
        let status;
        let text;
        if (mode === 'helper') {
          const res = await fetch(`${helper}/torbox/${url.slice(TB_MAIN.length + 1)}`, { ...fetchOptions, headers: authFor('helper'), signal: controller.signal });
          status = res.status;
          text = await res.text();
          // Old helper image without the /torbox route (alloha.mjs catch-all): retry once the next way.
          if (status === 404 && text === 'not found') mode = canUseNative() ? 'native' : 'proxy';
          // Native would follow the permanent-link redirect and download the video.
          if (mode === 'native') url = url.replace('&redirect=true', '');
        }
        if (mode === 'direct') {
          try {
            const res = await fetch(url, { ...fetchOptions, headers, signal: controller.signal });
            status = res.status;
            text = await res.text();
          } catch (e) {
            if (controller.signal.aborted || !proxyBase) throw e;
            mode = 'proxy'; // no CORS from this parser
          }
        }
        if (mode === 'native') {
          try {
            ({ status, text } = await nativeRequest(url, fetchOptions, authFor('native'), controller.signal, timeoutMs));
          } catch (e) {
            // the app's own network failed (no answer at all: DNS, network): the WebView's, through the proxy
            if (controller.signal.aborted || !proxyBase) throw e;
            LOG('Native request failed, trying the proxy', e?.message || e);
            mode = 'proxy';
          }
        }
        if (mode === 'proxy') {
          requireProxy(proxyBase);
          const res = await fetch(buildProxyUrl(proxyBase, url), { ...fetchOptions, headers: authFor('proxy'), signal: controller.signal });
          status = res.status;
          text = await res.text();
        }
        const json = parseJsonSafe(text);
        const detail = extractApiDetail(json, text);
        const withDetail = (base) => (detail ? `${base}: ${detail}` : base);

        // Common error mapping
        if (status === 401) throw { type: 'auth', status, message: withDetail(translate('torbox_error_401')) };
        if (status === 403) throw { type: 'auth', status, message: withDetail(translate('torbox_error_403')) };
        if (status === 404) throw { type: 'api', status, message: withDetail(translate('torbox_error_404')) };
        if (status === 429) throw { type: 'network', status, message: withDetail(translate('torbox_error_429')) };
        if (status >= 500) throw { type: 'network', status, message: withDetail(translateWithParams('torbox_error_server', { status })) };
        if (status >= 400) throw { type: 'network', status, message: withDetail(translateWithParams('torbox_error_request', { status })) };

        // Direct URL (some TorBox endpoints may return a plain link)
        if (text.startsWith('http')) return { success: true, url: text };

        if (!json) throw { type: 'api', message: translate('torbox_error_bad_json') };

        if (json.success === false) {
          // Escape the server/proxy-supplied detail like every other error path
          // (extractApiDetail) — it ends up rendered by Lampa.Noty.
          const apiDetail = Utils.escapeHtml(String(json.detail || json.message || ''));
          throw { type: 'api', message: apiDetail || translate('torbox_error_api') };
        }
        return json;
      } catch (e) {
        if (e.name === 'AbortError') {
          // Distinguish timeout vs. external abort
          if (!outerSignal || !outerSignal.aborted) {
            throw {
              type: 'network',
              message: translateWithParams('torbox_error_timeout', {
                seconds: timeoutMs / 1000,
              }),
              timeoutMs,
            };
          }
          throw e; // external abort
        }
        if (e.type) throw e;
        throw { type: 'network', message: e && e.message ? e.message : translate('torbox_error_network') };
      } finally {
        clearTimeout(t);
        if (outerSignal) outerSignal.removeEventListener('abort', onOuterAbort);
      }
    }

    // @module parserrows
    // lower case, accents dropped, anything but letters and digits one space (TorBoxRows.words, TorBoxRows.java:343-347)
    const parserWords = (s) =>
      String(s == null ? '' : s)
        .normalize('NFD')
        .replace(/\p{M}/gu, '')
        .toLowerCase()
        .replace(/['’]/g, '')
        .replace(/&/g, ' and ')
        .replace(/[^\p{L}\p{N}]+/gu, ' ')
        .trim();
    // A parser row of this title and season (TorBoxRows.ofThis, TorBoxRows.java:339-353): its info.seasons, when it says them, hold
    // the season asked for (0: a film), and its title or original name holds one of the title's names as words (none: every row)
    const parserRowOfThis = (item, names, season) => {
      const info = item && item.info;
      const seasons = info && Array.isArray(info.seasons) ? info.seasons : [];
      if (season > 0 && seasons.length && !seasons.some((x) => Number(x) === season)) return false;
      const wanted = (names || []).map(parserWords).filter(Boolean);
      if (!wanted.length) return true;
      const title = ` ${parserWords(`${(item && item.Title) || ''} ${(info && info.originalname) || ''}`)} `;
      return wanted.some((n) => title.includes(` ${n} `));
    };
    // @end parserrows

    function normalizeParserResults(rawResults = [], names = [], season = 0) {
      const items = Array.isArray(rawResults) ? rawResults : [];
      const entriesByHash = new Map();
      let invalidCount = 0;

      items.forEach((item) => {
        if (!parserRowOfThis(item, names, season)) return;
        const hash = Utils.btihFromMagnetOrFields(item);
        if (!hash) {
          invalidCount += 1;
          return;
        }
        if (!entriesByHash.has(hash)) entriesByHash.set(hash, item);
      });

      return {
        rawCount: items.length,
        validCount: entriesByHash.size,
        invalidCount,
        entriesByHash,
      };
    }

    function classifyParserFailure(err = {}) {
      const statusCode = Number(err?.status) || 0;
      const message = String(err?.message || '');
      const lower = message.toLowerCase();

      if (Number(err?.timeoutMs) > 0 || /timeout|timed out|time out/i.test(message)) {
        return { status: 'timeout', cooldown: true, reason: message || 'timeout', statusCode };
      }
      if (statusCode >= 500) {
        return { status: 'http_error', cooldown: true, reason: `http_${statusCode}`, statusCode };
      }
      if (statusCode >= 400) {
        return { status: 'http_error', cooldown: false, reason: `http_${statusCode}`, statusCode };
      }
      if (
        /err_connection_closed|ssl|tls|handshake|fetch failed|network|econnreset|connection closed|connection reset/.test(lower)
      ) {
        return { status: 'network', cooldown: true, reason: message || 'network', statusCode };
      }
      return { status: 'network', cooldown: true, reason: message || 'network', statusCode };
    }

    function parseTorrentioSize(text) {
      const m = String(text || '').match(/([\d.]+)\s*(TB|GB|MB|KB)/i);
      if (!m) return 0;
      const value = parseFloat(m[1]) || 0;
      const unit = m[2].toUpperCase();
      const mult = unit === 'TB' ? 1024 ** 4 : unit === 'GB' ? 1024 ** 3 : unit === 'MB' ? 1024 ** 2 : 1024;
      return Math.round(value * mult);
    }

    function parseTorrentioSeeders(text) {
      const m = String(text || '').match(/(?:👤|seeders?|сид\w*)[^\d]{0,6}(\d+)/i);
      return m ? Number(m[1]) || 0 : null; // null: the row says nothing about seeders
    }

    function torrentioKey() {
      return String(
        Store.get('torrentio_key', '') || SCRIPT_KEY || Config.apiKey || TORRENTIO_KEY || ''
      )
        .replace(/\s+/g, '')
        .trim();
    }


    // @module kitsu
    // An anime's torrents by Kitsu's id too (LampaX's TorBoxRows, 2026-12-07): Torrentio files many anime under Kitsu only
    // (Mugyutto! Black Clover's 7 releases by Kitsu, 0 by IMDb), and an OVA has no IMDb id at all.
    const Kitsu = {
      url: (mal) => 'https://kitsu.app/api/edge/mappings?filter%5BexternalSite%5D=myanimelist/anime&filter%5BexternalId%5D=' + mal + '&include=item',
      // the mapped anime's Kitsu id; 0: none
      of(json) {
        const hit = (json && json.included || []).find((a) => a && a.type === 'anime' && /^\d+$/.test(String(a.id)));
        return hit ? Number(hit.id) : 0;
      },
      // Kitsu has an entry per season: a TMDB season is YummyAnime's TV part of the same place and size (online_mod's
      // watch alt: y and ys), else none
      malFor(parts, ids, counts, season) {
        if (!Array.isArray(parts) || !Array.isArray(ids) || season < 1 || parts.length !== Object.keys(counts).length || ids.length < parts.length) return '';
        if (parts.some((n, i) => n !== counts[i + 1])) return '';
        const id = String(ids[season - 1] || '');
        return /^\d+$/.test(id) ? id : '';
      },
      // Kitsu numbers each entry's episodes from 1; a film (an OVA) is its episode 1, asked as a series so the answer
      // names the file inside a pack
      path: (kitsu, series, episode) => `series/kitsu:${kitsu}:${series ? (episode == null ? 1 : episode) : 1}`
    };
    // @end kitsu
    const kitsuIds = new Map(); // MAL id -> Kitsu's, for the run

    // The card's MAL id for this season: a series' season by YummyAnime's TV part in its place, a film by its own
    // YummyAnime page (yummyani's yani_shikimori); '' when it is not an anime or none is known.
    function malOf(movie, isSeries, season) {
      if (!isSeries) return String((movie.yani_shikimori || [])[0] || '').replace(/\D/g, '');
      let alts = {};
      try {
        alts = Lampa.Storage.get('online_mod_watch_alt', '{}') || {};
      } catch (e) {}
      const alt = alts[(movie.source && movie.source !== 'cub' ? movie.source : 'tmdb') + '_' + movie.id];
      if (!alt) return '';
      const counts = {};
      (movie.seasons || []).forEach((s) => {
        if (s.season_number > 0 && s.episode_count > 0) counts[s.season_number] = s.episode_count;
      });
      return Kitsu.malFor(alt.y, alt.ys, counts, season || 1);
    }

    async function kitsuOf(mal, signal) {
      if (!mal) return 0;
      if (kitsuIds.has(mal)) return kitsuIds.get(mal);
      try {
        const res = await fetch(Kitsu.url(mal), { signal });
        const id = res.ok ? Kitsu.of(await res.json()) : 0;
        if (res.ok) kitsuIds.set(mal, id);
        return id;
      } catch (e) {
        return 0; // asked again next time
      }
    }

    // Torrentio is keyed by IMDb, so the search no longer depends on the title. An anime is asked by Kitsu's id too,
    // the two lists merged by hash (the IMDb one first).
    async function torrentioPaths(movie, signal) {
      const imdb = String(movie.imdb_id || '').trim();
      const season = Number(movie.season_number || movie.season || 0) || 0;
      const episodeAt = movie.episode_number ?? movie.episode; // 0 is an episode (a special), none is not
      const episode = episodeAt == null || episodeAt === '' ? null : Number(episodeAt) || 0;
      const isSeries =
        season > 0 ||
        !!movie.first_air_date ||
        movie.media_type === 'tv' ||
        !!movie.number_of_seasons;
      const kitsu = await kitsuOf(malOf(movie, isSeries, season), signal);
      const paths = [];
      if (/^tt\d+$/.test(imdb)) paths.push(isSeries ? `series/${imdb}:${season || 1}:${episode == null ? 1 : episode}` : `movie/${imdb}`);
      if (kitsu) paths.push(Kitsu.path(kitsu, isSeries, episode));
      return paths;
    }

    async function searchTorrentio(movie, signal) {
      // No IMDb id (and no Kitsu one): Torrentio knows titles by IMDb id alone, so it is not asked (LampaX TorBoxDirect.listed, ba9614c);
      // the parsers search such a title by its name and year (searchParsers' qsCommon)
      const paths = await torrentioPaths(movie, signal);
      if (!paths.length) return new Map();
      const out = new Map();
      for (const [i, path] of paths.entries()) {
        try {
          (await torrentioAt(path, signal)).forEach((v, hash) => {
            if (!out.has(hash)) out.set(hash, v);
          });
        } catch (e) {
          if (i === 0 || paths.length === 1) throw e; // a failed Kitsu list leaves the IMDb one
          LOG('Torrentio by Kitsu failed', e?.message || e);
        }
      }
      return out;
    }

    async function torrentioAt(path, signal) {
      const key = torrentioKey();
      const prefix = key ? `/torbox=${encodeURIComponent(key)}` : '';
      const url = `${TORRENTIO_BASE}${prefix}/stream/${path}.json`;

      LOG('Torrentio request', url.replace(/torbox=[^/]+/, 'torbox=***'));

      // TorBoxDirect.java:279-283: 10 s, then it fails (the parsers' rows stay)
      const ctl = new AbortController();
      const stop = () => ctl.abort();
      const timer = setTimeout(stop, 10000);
      if (signal) signal.addEventListener('abort', stop, { once: true });
      let json;
      let res;
      try {
        res = await fetch(url, { signal: ctl.signal, cache: 'no-store' });
        if (!res.ok) {
          throw { type: 'network', status: res.status, message: `Torrentio HTTP ${res.status}` };
        }
        json = await res.json();
      } catch (e) {
        if (ctl.signal.aborted && !(signal && signal.aborted)) throw { type: 'network', message: 'Torrentio timed out' };
        throw e;
      } finally {
        clearTimeout(timer);
        if (signal) signal.removeEventListener('abort', stop);
      }
      const streams = Array.isArray(json?.streams) ? json.streams : [];
      // A bad or expired TorBox key comes back as a single "TB error" stream
      // without infoHash. Surface its text instead of silently showing nothing.
      const tbError = streams.find((s) => !s?.infoHash && /TB error/i.test(String(s?.name || '')));
      DebugTelemetry.torrentio = {
        status: res.status,
        streams: streams.length,
        error: tbError ? String(tbError.title || 'TB error') : '',
      };
      if (tbError) {
        throw { type: 'api', message: `Torrentio: ${Utils.escapeHtml(String(tbError.title || 'TB error'))}` };
      }
      const out = torrentioStreams(streams);
      LOG('Torrentio streams', streams.length, 'with hash', out.size, 'direct', [...out.values()].filter((v) => v._directUrl).length);
      return out;
    }

    function torrentioStreams(streams) {
      const out = new Map();

      streams.forEach((s) => {
        // With a TorBox key Torrentio sends only a resolve URL: infoHash and
        // fileIdx are stripped, and bingeGroup carries the hash only for packs.
        // The hash is in the URL: /resolve/<moch>/<key>/<hash>/<file>/<idx|undefined>/<file>
        const resolve = String(s?.url || '').match(/\/resolve\/[^/]+\/[^/]*\/([a-f0-9]{40})/i);
        const bingeHash = String(s?.behaviorHints?.bingeGroup || '').match(/(?:torrentio|comet\|[a-z]+)\|([a-f0-9]{40})/i); // LampaX TorBoxRows.BINGE (b3a8735)
        const hash = String(
          s?.infoHash || (bingeHash && bingeHash[1]) || (resolve && resolve[1]) || ''
        ).toLowerCase();
        if (!/^[a-f0-9]{40}$/.test(hash)) return;
        const title = String(s.title || s.name || '');
        const entry = {
          InfoHash: hash,
          MagnetUri: `magnet:?xt=urn:btih:${hash}`,
          Title: title,
          Size: parseTorrentioSize(title),
          _bytes: StreamsRows.bytesOf(title),
          Seeders: parseTorrentioSeeders(title),
          Peers: 0,
          Tracker: StreamsRows.trackerOf(title), // TorBoxRows.java:177, not a fixed 'torrentio'
          PublishDate: '',
          _directUrl: typeof s.url === 'string' ? s.url : '',
          _fileIdx: Number.isInteger(s.fileIdx) ? s.fileIdx : null,
          _filename: (s.behaviorHints && s.behaviorHints.filename) || '',
          _origin: 'torrentio',
          _tagText: StreamsRows.tagText(s, title, s.behaviorHints && s.behaviorHints.filename)
        };

        const existing = out.get(hash);
        if (!existing) {
          out.set(hash, entry);
          return;
        }
        // The same season pack can arrive as several streams. Do not let a
        // stream without a ready URL overwrite one that has it.
        const merged = { ...existing };
        if (!merged._directUrl) merged._directUrl = entry._directUrl;
        if (!merged._filename) merged._filename = entry._filename;
        if (merged._fileIdx == null) merged._fileIdx = entry._fileIdx;
        out.set(hash, merged);
      });

      return out;
    }

    // @module comet
    const StreamsRows = {
      // LampaX TorBoxRows.SIZE: a title's "💾 <n> <K|M|G|T>B" in bytes, decimal (Entry.bytes); 0 when none
      bytesOf(title) {
        const m = String(title || '').match(/💾\s*(([\d.]+)\s*([KMGT])B)/);
        const n = m ? parseFloat(m[2]) : NaN;
        return isNaN(n) ? 0 : n * Math.pow(1000, 'KMGT'.indexOf(m[3]) + 1);
      },
      // TorBoxRows.TRACKER (TorBoxRows.java:128,177): the tracker after ⚙️ on the stats line (the one with 👤); '' when none
      trackerOf(title) {
        const stats = String(title || '').split('\n').find((l) => l.includes('\u{1F464}')) || '';
        const m = stats.match(/\u2699\uFE0F?\s*(.+)/);
        return m ? m[1].trim() : '';
      },
      // TorBoxRows.java:155: tags and disc detection read the stream's name, the title and the file name together
      tagText(s, title, filename) {
        return [s && s.name, title, filename].filter(Boolean).join(' ');
      },
      // LampaX TorBoxRows.cometConfig (b3a8735): Comet takes its settings as a base64 JSON config in its path: the user's
      // TorBox key, or none ('': plain torrents with infoHash, played as a magnet); 50 releases a resolution (a film is ~1500)
      cometConfig(key) {
        const c = {
          maxResultsPerResolution: 50,
          maxSize: 0,
          cachedOnly: false,
          removeTrash: true,
          deduplicateStreams: true,
          enableTorrent: !key,
          debridServices: key ? [{ service: 'torbox', apiKey: key }] : [],
          languages: { required: [], allowed: ['en', 'ru'], exclude: [], preferred: ['ru'] }
        };
        return btoa(unescape(encodeURIComponent(JSON.stringify(c))));
      },
      // LampaX TorBoxRows.cometEntries (b3a8735): Comet's streams as Torrentio's. Its description "📄 <file>\n[📹 …\n⭐ …\n]💾 <size>
      // 🔎 <tracker>[\n<flags>]" becomes "<file>\n👤 0 💾 <size> ⚙️ <tracker>\n<flags>\n<the rest>" (no seeders). An uncached
      // release ([TB⬇️]) loses its link: TorBox's own check and download play it. The streams go on to torrentioStreams.
      cometStreams(streams) {
        const statsRe = /💾\s*([\d.]+\s*[KMGT]B)(?:\s*🔎\s*(.*))?/;
        streams.forEach((st) => {
          if (!st || typeof st !== 'object') return;
          const d = String(st.description == null ? '' : st.description).split('\n');
          let size = '', tracker = '', flags = '', rest = '';
          for (let j = 1; j < d.length; j++) {
            const m = d[j].match(statsRe);
            if (m) {
              size = m[1];
              tracker = m[2] == null ? '' : m[2].trim();
            } else if (d[j].startsWith('📹') || d[j].startsWith('⭐')) rest += '\n' + d[j];
            else flags = d[j];
          }
          st.title = d[0].replace(/^📄\s*/, '') + '\n👤 0 💾 ' + size + ' ⚙️ ' + tracker + '\n' + flags + rest;
          if (String(st.name == null ? '' : st.name).includes('⬇')) delete st.url;
          // TorBoxRows.java:221-225: without a key Comet's behaviorHints.filename is the release's title, not a file: dropped
          const hints = st.behaviorHints;
          if (hints && typeof hints === 'object' && !/\.(mkv|mp4|m4v|avi|mov|webm|ts|m2ts|wmv)$/i.test(String(hints.filename || ''))) delete hints.filename;
        });
        return streams;
      },
      // LampaX TorBoxRows.dedupe (b3a8735): one row per release: the same file and size under another hash (Torrentio's and
      // Comet's copies of it from other trackers) is a duplicate; the one with a link to play at once is kept, else the first
      dedupe(all) {
        const out = new Map();
        all.forEach((e, hash) => {
          const name = String(e._filename || String(e.Title || '').split('\n')[0]).toLowerCase();
          const bytes = e._bytes != null ? e._bytes : Number(e.Size) || 0;
          const k = bytes > 0 ? name + '|' + Math.round(bytes / 1e8) : hash; // 0.1 GB: Comet rounds to it
          const had = out.get(k);
          if (!had || (!had.e._directUrl && e._directUrl)) out.set(k, { e, hash });
        });
        const res = new Map();
        out.forEach((v) => res.set(v.hash, v.e));
        return res;
      },
      // LampaX TorBoxRows.merge(tio, comet): Torrentio's row keeps its own; Comet's fills the file index, name and link
      merge(base, extra) {
        extra.forEach((c, hash) => {
          const p = base.get(hash);
          base.set(hash, !p ? c : Object.assign({}, p, {
            _fileIdx: c._fileIdx != null ? c._fileIdx : p._fileIdx,
            _filename: c._filename || p._filename || '',
            _directUrl: c._directUrl || p._directUrl || ''
          }));
        });
        return base;
      }
    };
    // @end comet

    // LampaX TorBoxDirect.comet (b3a8735): Comet beside Torrentio, by the same id; one that fails leaves Torrentio's rows
    const COMET_BASE = 'https://cometfortheweebs.midnightignite.me'; // the owner's own Comet instance
    async function searchComet(movie, signal) {
      if (Store.get('torbox_comet', 'on') === 'off') return new Map();
      const paths = await torrentioPaths(movie, signal);
      if (!paths.length) return new Map();
      const ctl = new AbortController();
      const stop = () => ctl.abort();
      const timer = setTimeout(stop, 10000);
      if (signal) signal.addEventListener('abort', stop, { once: true });
      try {
        const url = `${COMET_BASE}/${StreamsRows.cometConfig(torrentioKey())}/stream/${paths[0]}.json`;
        const res = await fetch(url, { signal: ctl.signal, cache: 'no-store', redirect: 'manual' });
        if (!res.ok) throw new Error(`Comet HTTP ${res.status}`); // not the URL: it holds the key
        const json = await res.json();
        return torrentioStreams(StreamsRows.cometStreams(Array.isArray(json?.streams) ? json.streams : []));
      } finally {
        clearTimeout(timer);
        if (signal) signal.removeEventListener('abort', stop);
      }
    }

    // Both indexers run in parallel; Torrentio wins on hash collisions because
    // it is the only one that can carry a ready-to-play TorBox link.
    // opts.asked: the Search sheet's text, the parsers asked by it alone (even with them off) and Torrentio's part kept
    // in opts.kept (LampaX TorBoxDirect.listed); without it Auto: a CIS title with a known Kinopoisk id asks kp<id> first
    async function searchPublicTrackers(movie, signal, opts = {}) {
      const asked = String(opts.asked || '').trim();
      const noParsers = () => ({ entriesByHash: new Map(), diagnostics: [] });
      const failed = (e) => ({ error: e, entriesByHash: new Map(), diagnostics: [] });
      const byAuto = () =>
        // the indexers don't know a new title's IMDb id yet (0 by id, 25 by name for one): by name then
        searchParsers(movie, signal).catch(failed).then((r) => (r && r.entriesByHash && r.entriesByHash.size) || !/^tt\d+$/.test(String(movie.imdb_id || '')) ? r : searchParsers(movie, signal, true));
      const askParsers = () => {
        if (asked) return searchParsers(movie, signal, false, asked);
        if (Store.get('torbox_parsers', 'off') !== 'on') return Promise.resolve(noParsers());
        const kp = kpOf(movie);
        if (Picks.autoOrder(movie.imdb_id, kp, Picks.cis(movie.origin_country, movie.original_language))[0] !== 'kp') return byAuto();
        return searchParsers(movie, signal, false, 'kp' + kp).then((r) => (r && r.entriesByHash && r.entriesByHash.size ? r : byAuto()), byAuto);
      };
      const kept = asked && opts.kept && opts.kept.tio; // TorBoxDirect.java:203: only a typed search reuses it
      let tioFailed = false; // TorBoxDirect.java:266: a failed or aborted Torrentio is not kept
      let tioError = null; // TorBoxDirect.java:268: with nothing else listed, Torrentio's own error is the list's
      const [tio, comet, parsers] = await Promise.all([
        kept
          ? Promise.resolve(kept)
          : searchTorrentio(movie, signal).catch((e) => {
              LOG('Torrentio failed', e?.message || e);
              tioFailed = true;
              if (!(signal && signal.aborted)) tioError = e;
              if (e && e.type === 'api' && e.message) Lampa.Noty.show(e.message);
              return new Map();
            }),
        kept
          ? Promise.resolve(new Map())
          : searchComet(movie, signal).catch((e) => {
              LOG('Comet failed', e?.message || e);
              return new Map();
            }),
        askParsers().catch(failed)
      ]);

      if (!kept) {
        StreamsRows.merge(tio, comet); // LampaX TorBoxDirect.listed (b3a8735): tio = merge(tio, comet)
        if (opts.kept && !tioFailed && !(signal && signal.aborted)) opts.kept.tio = tio; // a Search by another text asks the parsers alone
      }
      let merged = new Map();
      (parsers.entriesByHash || new Map()).forEach((value, hash) => merged.set(hash, value));
      tio.forEach((value, hash) => {
        const existing = merged.get(hash);
        if (!existing) {
          merged.set(hash, value);
          return;
        }
        merged.set(
          hash,
          Object.assign({}, existing, {
            _directUrl: value._directUrl || existing._directUrl || '',
            _fileIdx: value._fileIdx != null ? value._fileIdx : existing._fileIdx,
            _filename: value._filename || existing._filename || '',
            _origin: 'torrentio'
          })
        );
      });

      merged = StreamsRows.dedupe(merged); // TorBoxRows.dedupe(merge(found, tio))
      if (!merged.size) {
        throw (
          tioError || parsers.error || { type: 'api', message: translate('torbox_error_public_parsers_empty') }
        );
      }

      const parser =
        parsers.parser ||
        (tio.size
          ? { name: 'Torrentio', domain: 'torrentio.strem.fun', valid_count: tio.size, raw_count: tio.size }
          : null);

      return {
        parser,
        entriesByHash: merged,
        diagnostics: parsers.diagnostics || []
      };
    }

    // forced: the Search sheet's choice, sent as Query= as it is
    async function searchParsers(movie, signal, byName, forced) {
      // Try parsers sequentially until we get valid results (Failover strategy).
      // TMDB TV cards carry the title in .name/.original_name and the date in
      // .first_air_date, not .title/.year — mirror generateSearchCombinations so
      // series searches are not degraded to a year-only/empty query.
      const searchTitle = (movie.title || movie.name || '').trim();
      const searchOriginal = (movie.original_title || movie.original_name || '').trim();
      const yearRaw = (movie.year || movie.release_date || movie.first_air_date || '').toString();
      const searchYear = yearRaw ? yearRaw.slice(0, 4) : '';
      // The indexers understand an IMDb id in Query and return the right title
      // without the noise of a text search. `Category`, `title` and `year` are
      // not sent: a CSV Category makes the API answer with zero results, and
      // `title=<id>` does the same.
      const imdbId = String(movie.imdb_id || '').trim();
      const qsCommon = forced
        ? { Query: forced }
        : !byName && /^tt\d+$/.test(imdbId)
        ? { Query: imdbId }
        : { Query: `${searchTitle} ${searchYear}`.trim() };

      // Merge custom parsers
      const customStr = Store.get('torbox_custom_parsers', '').trim();
      const customParsers = customStr
        .split(',')
        .map((s) => s.trim())
        .filter((s) => s && s.length > 3)
        .map((entry, i) => {
          // Normalize through URL() so a pasted full URL (path/query/fragment) or
          // an invalid host does not produce a garbled request URL.
          try {
            const u = new URL(/^https?:\/\//i.test(entry) ? entry : `https://${entry}`);
            const host = `${u.host}${u.pathname.replace(/\/+$/, '')}`;
            return host ? { name: `Custom ${i + 1}`, url: host, key: '' } : null;
          } catch {
            return null;
          }
        })
        .filter(Boolean);

      const parsers = [...customParsers, ...PUBLIC_PARSERS];
      const parserAttempts = [];
      let selectedParser = null;

      const setParserTelemetry = (attempts, parserMeta) => {
        DebugTelemetry.parserAttempts = attempts.slice(-20);
        DebugTelemetry.selectedParser = parserMeta
          ? {
              name: parserMeta.name,
              domain: parserMeta.domain,
              valid_count: parserMeta.valid_count,
              raw_count: parserMeta.raw_count,
            }
          : null;
      };

      const activeParsers = parsers.filter((parser) => !ParserHealth.isCoolingDown(parser.url));
      const useCooldownAwarePass = activeParsers.length > 0;
      const passParsers = useCooldownAwarePass ? activeParsers : parsers;

      if (useCooldownAwarePass) {
        parsers
          .filter((parser) => ParserHealth.isCoolingDown(parser.url))
          .forEach((parser) => {
            const cooldownUntil = ParserHealth.getCooldownUntil(parser.url);
            parserAttempts.push({
              name: parser.name,
              domain: parser.url,
              elapsed_ms: 0,
              status: 'cooldown_skip',
              raw_count: 0,
              valid_count: 0,
              invalid_count: 0,
              cooldown_until: cooldownUntil ? new Date(cooldownUntil).toISOString() : null,
              reason: 'cooldown_active',
            });
          });
      }

      for (const p of passParsers) {
        if (signal.aborted) break;
        const qs = new URLSearchParams(qsCommon);
        if (p.key) qs.set('apikey', p.key);
        const url = `https://${p.url}/api/v2.0/indexers/all/results?${qs.toString()}`;
        LOG('Parser query', p.name, qs.toString());
        const startedAt = Date.now();

        try {
          LOG('Parser try:', p.name, url);
          const json = await request(
            url,
            { method: 'GET', is_torbox_api: false, timeoutMs: CONST.PUBLIC_PARSER_TIMEOUT_MS },
            signal
          );
          const list = Array.isArray(json?.Results) ? json.Results : [];
          // the card's own names, unless the user asked by their own text (TorBoxDirect.java:210-212)
          const names = forced ? [] : [movie.title, movie.name, movie.original_title, movie.original_name];
          const normalized = normalizeParserResults(list, names, Number(movie.season_number || movie.season || 0) || 0);
          const attempt = {
            name: p.name,
            domain: p.url,
            elapsed_ms: Date.now() - startedAt,
            status: normalized.validCount > 0 ? 'success' : normalized.rawCount > 0 ? 'invalid_payload' : 'empty',
            raw_count: normalized.rawCount,
            valid_count: normalized.validCount,
            invalid_count: normalized.invalidCount,
            cooldown_until: null,
            reason: normalized.validCount > 0 ? 'valid_hashes' : normalized.rawCount > 0 ? 'no_valid_hashes' : 'no_results',
          };
          parserAttempts.push(attempt);
          LOG('Parser result:', p.name, {
            raw: normalized.rawCount,
            valid: normalized.validCount,
            invalid: normalized.invalidCount,
            status: attempt.status,
          });

          if (normalized.validCount > 0) {
            ParserHealth.markSuccess(p.url);
            selectedParser = {
              name: p.name,
              domain: p.url,
              valid_count: normalized.validCount,
              raw_count: normalized.rawCount,
            };
            setParserTelemetry(parserAttempts, selectedParser);
            return {
              parser: selectedParser,
              entriesByHash: normalized.entriesByHash,
              diagnostics: parserAttempts.slice(),
            };
          }

          if (attempt.status === 'invalid_payload') {
            const health = ParserHealth.markFailure(p.url, attempt.status);
            attempt.cooldown_until = health?.cooldownUntil ? new Date(health.cooldownUntil).toISOString() : null;
          }
        } catch (e) {
          const failure = classifyParserFailure(e);
          const attempt = {
            name: p.name,
            domain: p.url,
            elapsed_ms: Date.now() - startedAt,
            status: failure.status,
            raw_count: 0,
            valid_count: 0,
            invalid_count: 0,
            cooldown_until: null,
            reason: failure.reason,
            status_code: failure.statusCode || null,
          };
          if (failure.cooldown) {
            const health = ParserHealth.markFailure(p.url, failure.status);
            attempt.cooldown_until = health?.cooldownUntil ? new Date(health.cooldownUntil).toISOString() : null;
          }
          parserAttempts.push(attempt);
          LOG('Parser failed:', p.name, e.message || e);
        } finally {
          setParserTelemetry(parserAttempts, selectedParser);
        }
      }

      const hadInvalidPayload = parserAttempts.some((attempt) => attempt.status === 'invalid_payload');
      setParserTelemetry(parserAttempts, selectedParser);
      throw hadInvalidPayload
        ? { type: 'api', message: translate('torbox_error_public_parsers_invalid') }
        : { type: 'api', message: translate('torbox_error_public_parsers_empty') };
    }

    async function checkCached(hashes, signal, listFiles) {
      // TorBox accepts up to 100 hashes per call. Returns { data: { [hashHexLower]: true/false } }
      if (!Array.isArray(hashes) || !hashes.length) return {};
      const acc = {};
      for (let i = 0; i < hashes.length; i += 100) {
        if (signal?.aborted) break; // stop issuing chunk requests once cancelled
        const chunk = hashes.slice(i, i + 100);
        const qs = new URLSearchParams();
        chunk.forEach((h) => qs.append('hash', h));
        qs.set('format', 'object');
        qs.set('list_files', listFiles ? 'true' : 'false'); // a cached release's files say which episodes it has
        try {
          const r = await request(
            `${TB_MAIN}/torrents/checkcached?${qs.toString()}`,
            { method: 'GET', timeoutMs: CONST.TORBOX_API_TIMEOUT_MS },
            signal
          );
          if (r?.data) Object.assign(acc, r.data);
        } catch (e) {
          LOG('checkCached error:', e.message || e);
          // the file lists make a large answer: without them the releases are at least still known as cached
          if (listFiles && !signal?.aborted) Object.assign(acc, await checkCached(chunk, signal, false));
        }
      }
      return acc;
    }

    function addMagnet(magnet, signal) {
      const fd = new FormData();
      fd.append('magnet', magnet);
      fd.append('seed', '3');
      return request(
        `${TB_MAIN}/torrents/createtorrent`,
        { method: 'POST', body: fd, timeoutMs: CONST.TORBOX_API_TIMEOUT_MS },
        signal
      );
    }

    async function myList(id, signal) {
      const json = await request(
        `${TB_MAIN}/torrents/mylist?id=${encodeURIComponent(id)}&bypass_cache=true`,
        { method: 'GET', timeoutMs: CONST.TORBOX_API_TIMEOUT_MS },
        signal
      );
      if (json && json.data && !Array.isArray(json.data)) json.data = [json.data];
      return json;
    }

    async function requestDl(tid, fid, signal) {
      if (TorrServer.owns(tid)) return { data: await TorrServer.play(tid, fid) };
      // TorBox API expects token query parameter alongside the auth header.
      // Optional permanent-link mode can be enabled; if it fails, we fallback to classic request.
      const base = `${TB_MAIN}/torrents/requestdl?torrent_id=${encodeURIComponent(tid)}&file_id=${encodeURIComponent(fid)}&token=${encodeURIComponent(Config.apiKey)}`;
      // The native Android client would follow the redirect and download the video itself.
      if (!getPreferPermanentLink() || (!helperServer() && canUseNative())) {
        return request(base, { method: 'GET', timeoutMs: CONST.TORBOX_API_TIMEOUT_MS }, signal);
      }

      try {
        const preferred = await request(
          `${base}&redirect=true`,
          { method: 'GET', timeoutMs: CONST.TORBOX_API_TIMEOUT_MS },
          signal
        );
        const preferredUrl = preferred?.url || preferred?.data;
        if (typeof preferredUrl === 'string' && /^https?:\/\//i.test(preferredUrl)) return preferred;
      } catch (e) {
        LOG('Permanent requestdl failed, fallback to classic', e?.message || e);
      }

      return request(base, { method: 'GET', timeoutMs: CONST.TORBOX_API_TIMEOUT_MS }, signal);
    }

    // One episode's Torrentio list with no key in the path (infoHash and fileIdx kept, no links): all a release's other
    // episodes need (LampaX TorBoxDirect.torrentio(at, false)). Rows as searchTorrentio's.
    async function listEpisode(imdb, season, episode, signal) {
      const res = await fetch(`${TORRENTIO_BASE}/stream/series/${imdb}:${season}:${episode}.json`, { signal, cache: 'no-store' });
      if (!res.ok) throw { type: 'network', status: res.status, message: `Torrentio HTTP ${res.status}` };
      const json = await res.json();
      return [...torrentioStreams(Array.isArray(json?.streams) ? json.streams : []).values()];
    }

    return { searchPublicTrackers, listEpisode, checkCached, addMagnet, myList, requestDl };
  })();

  // ───────────────────────────── Errors → Noty (actionable) ─────────────────────────────
  const ErrorHandler = {
    show(kind, err) {
      const t = kind || err?.type || 'error';
      const msg = err?.message || translate('torbox_error_unknown');
      DebugTelemetry.lastError = {
        ts: new Date().toISOString(),
        type: t,
        message: String(msg),
      };
      const prefix =
        t === 'auth' ? translate('torbox_error_prefix_auth') :
        t === 'validation' ? translate('torbox_error_prefix_validation') :
        t === 'network' ? translate('torbox_error_prefix_network') :
        t === 'api' ? translate('torbox_error_prefix_api') : translate('torbox_error_prefix_generic');
      try {
        Lampa.Noty.show(`${prefix}: ${msg}`, { type: 'error' });
      } catch {
        console.error('[TorBox]', prefix + ': ' + msg);
      }
      LOG('ERR', t, err);
    },
  };

  // ───────────────────────────── Search helpers ─────────────────────────────
  function generateSearchCombinations(movie = {}) {
    const combosMap = new Map();
    const addCombo = (query, tags = [], label) => {
      const normalized = String(query || '').replace(/\s+/g, ' ').trim();
      if (!normalized) return;
      const key = normalized.toLowerCase();
      const tagSet = new Set(tags.filter(Boolean));
      if (combosMap.has(key)) {
        const existing = combosMap.get(key);
        tagSet.forEach((tag) => existing.tags.add(tag));
        if (label && label.length < existing.label.length) existing.label = label;
        return;
      }
      combosMap.set(key, {
        query: normalized,
        label: label || normalized,
        tags: tagSet,
      });
    };

    const nameMap = new Map();
    const registerName = (value, tags = []) => {
      const normalized = String(value || '').replace(/\s+/g, ' ').trim();
      if (!normalized) return;
      const key = normalized.toLowerCase();
      if (!nameMap.has(key)) {
        nameMap.set(key, { value: normalized, tags: new Set(tags) });
      } else {
        const existing = nameMap.get(key);
        tags.forEach((tag) => existing.tags.add(tag));
      }
    };

    const title = (movie.title || movie.name || '').trim();
    const orig = (movie.original_title || movie.original_name || '').trim();
    const localizedTranslations = Array.isArray(movie.translations)
      ? movie.translations
          .map((t) => (t && t.data ? t.data.title : t?.title || t?.name || ''))
          .filter(Boolean)
      : [];

    if (title) registerName(title, ['base']);
    if (orig && orig.toLowerCase() !== title.toLowerCase()) registerName(orig, ['original']);
    localizedTranslations.forEach((name) => registerName(name, ['translation']));

    const pushDynamicName = (value) => {
      if (!value) return;
      if (typeof value === 'string') registerName(value, ['alt']);
      else if (Array.isArray(value)) value.forEach((item) => pushDynamicName(item));
      else if (value && typeof value === 'object') {
        if (value.title) pushDynamicName(value.title);
        if (value.name) pushDynamicName(value.name);
        if (value.value) pushDynamicName(value.value);
      }
    };

    Object.keys(movie).forEach((key) => {
      if (!/title|name/i.test(key)) return;
      if (['title', 'name', 'original_title', 'original_name'].includes(key)) return;
      pushDynamicName(movie[key]);
    });

    if (Array.isArray(movie?.alternative_titles?.titles)) {
      movie.alternative_titles.titles.forEach((entry) => pushDynamicName(entry?.title));
    }

    const names = Array.from(nameMap.values()).map((entry) => ({
      value: entry.value,
      tags: Array.from(entry.tags),
    }));

    const yearRaw = (movie.release_date || movie.first_air_date || movie.year || '').toString();
    const year = yearRaw ? yearRaw.slice(0, 4) : '';
    const season = movie.season_number || movie.season || null;
    const episode = movie.episode_number || movie.episode || null;

    const keywords = [movie.keywords, movie.tags]
      .flat()
      .filter(Boolean)
      .reduce((acc, item) => {
        if (typeof item === 'string') acc.push(item);
        if (item && typeof item === 'object') {
          if (item.name) acc.push(item.name);
          if (item.title) acc.push(item.title);
        }
        return acc;
      }, []);

    names.forEach((entry) => {
      addCombo(entry.value, entry.tags);
      if (year) addCombo(`${entry.value} ${year}`, [...entry.tags, 'year']);
      if (season) {
        const sNum = String(season).padStart(2, '0');
        addCombo(`${entry.value} S${sNum}`, [...entry.tags, 'season']);
        addCombo(`${entry.value} season ${season}`, [...entry.tags, 'season']);
        if (episode) {
          const eNum = String(episode).padStart(2, '0');
          addCombo(`${entry.value} S${sNum}E${eNum}`, [...entry.tags, 'season', 'episode']);
          addCombo(`${entry.value} ${season} сезон ${episode} серия`, [...entry.tags, 'season', 'episode']);
        }
      }
    });

    if (title && orig && title.toLowerCase() !== orig.toLowerCase()) {
      addCombo(`${title} ${orig}`, ['mix']);
      if (year) addCombo(`${title} ${orig} ${year}`, ['mix', 'year']);
    }

    const primaryNames = names
      .filter((entry) => entry.tags.includes('base') || entry.tags.includes('original') || entry.tags.includes('translation'))
      .slice(0, 3);

    keywords.slice(0, 10).forEach((kw) => {
      primaryNames.forEach((entry) => {
        addCombo(`${entry.value} ${kw}`, [...entry.tags, 'keyword']);
        if (year) addCombo(`${entry.value} ${kw} ${year}`, [...entry.tags, 'keyword', 'year']);
      });
    });

    if (movie.imdb_id) addCombo(movie.imdb_id, ['id']);
    if (movie.tmdb_id || movie.id) addCombo(`tmdb:${movie.tmdb_id || movie.id}`, ['id']);

    const limit = 40;
    const result = Array.from(combosMap.values())
      .map((entry) => ({
        query: entry.query,
        label: entry.label,
        tags: Array.from(entry.tags).filter((tag, idx, arr) => tag !== 'base' && arr.indexOf(tag) === idx),
      }))
      .filter((entry) => entry.query.length)
      .slice(0, limit);

    if (Config.debug) LOG('Search combinations', result);

    return result;
  }

  // ───────────────────────────── Main Component ─────────────────────────────
  function MainComponent(object) {
    /** Internal state */
    let scroll = new Lampa.Scroll({ mask: true, over: true, step: 250 });
    let files = new Lampa.Explorer(object);
    let filter = new Lampa.Filter(object);
    // LampaX's source list head: «Sources», then what for, how many found and the sort under it
    const headBox = $('<div class="torbox-head"><div class="torbox-head__title"></div><div class="torbox-head__sub"></div></div>');
    const hideBar = () => {
      filter.render().hide();
      headBox.hide();
    };
    let abort = new AbortController();
    let initialized = false;
    let lastFocused = null;
    let cachedToggleBtn = null;
    let activeTorrentController = null;
    let pendingPlayback = null;

    this.activity = object.activity;
    window.__torbox_active_component = this;

    /** Sorting */
    const sortVariants = [
      { key: 'seeders', labelKey: 'torbox_sort_seeders_desc', field: 'last_known_seeders', reverse: true },
      { key: 'size_desc', labelKey: 'torbox_sort_size_desc', field: 'size', reverse: true },
      { key: 'size_asc', labelKey: 'torbox_sort_size_asc', field: 'size', reverse: false },
      { key: 'age', labelKey: 'torbox_sort_age', field: 'publish_timestamp', reverse: true },
    ];

    const defaultFilters = {
      quality: 'all',
      tracker: 'all',
      video_type: 'all',
      translation: 'all',
      lang: 'all',
      video_codec: 'all',
      audio_codec: 'all',
    };

    const loadFilters = () => {
      try {
        return mergeFilters(defaultFilters, Store.get('torbox_filters_v2', JSON.stringify(defaultFilters)));
      } catch {
        Store.set('torbox_filters_v2', JSON.stringify(defaultFilters));
        return { ...defaultFilters };
      }
    };

    const loadCachedOnly = () => {
      const stored = Store.get('torbox_show_only_cached', null);
      if (stored === null || stored === '') return getDefaultCachedOnly();
      return parseBoolean(stored, false);
    };

    const state = {
      all_torrents: [],
      sort: Store.get('torbox_sort_method', 'seeders'),
      filters: loadFilters(),
      last_hash: null,
      view: 'torrents', // 'torrents' | 'episodes' | 'picker'
      pickerLevel: 'seasons', // 'seasons' | 'episodes'
      picked: null, // { season, episode, title }
      current_torrent_data: null,
      search_query: null,
      show_only_cached: loadCachedOnly(),
    };

    const readPreferenceState = () => ({
      qualityOrder: getQualityOrder(),
      audioLangs: getPreferredAudioLangs(),
      videoCodecs: getPreferredVideoCodecs(),
      excludedTrackers: getExcludedTrackers(),
    });

    const isTrackerExcluded = (torrentTrackers, excludedSet) => {
      if (!excludedSet || !excludedSet.size) return false;
      return (Array.isArray(torrentTrackers) ? torrentTrackers : []).some((tracker) =>
        excludedSet.has(String(tracker || '').toLowerCase())
      );
    };

    const rawTorrentByHash = new Map();
    let debugOverlayEl = null;

    const storeRawTorrent = (hash, raw) => {
      if (!hash || !raw) return;
      rawTorrentByHash.delete(hash);
      rawTorrentByHash.set(hash, raw);
      if (rawTorrentByHash.size > CONST.RAW_CACHE_HASH_LIMIT) {
        const oldest = rawTorrentByHash.keys().next().value;
        rawTorrentByHash.delete(oldest);
      }
    };

    const getRawTorrentByHash = (hash) => (hash ? rawTorrentByHash.get(hash) || null : null);

    const FocusZones = Object.freeze({
      CONTINUE: 'continue',
      LIST: 'list',
      FILTER: 'filter',
      FILE: 'file',
      FILE_DOWNLOAD: 'file_download',
      EMPTY: 'empty',
    });

    const focusState = {
      zone: null,
      index: 0,
    };

    const describeElementForDebug = (element) => {
      if (!element || !element.length) return '-';
      const classes = Utils.safeClassSelector(element.attr('class') || '') || element.prop('tagName') || '-';
      const hash = element.attr('data-hash') || '';
      return hash ? `${classes}[data-hash="${hash}"]` : classes;
    };

    const ensureDebugOverlay = () => {
      const shouldShow = Config.debug && getDebugOverlayEnabled();
      if (!shouldShow) {
        if (debugOverlayEl) {
          debugOverlayEl.remove();
          debugOverlayEl = null;
        }
        return;
      }
      if (debugOverlayEl && debugOverlayEl.length) return;

      debugOverlayEl = $('<div class="torbox-debug-overlay" aria-live="polite"></div>');
      debugOverlayEl.css({
        position: 'fixed',
        right: '1em',
        bottom: '1em',
        zIndex: 99999,
        maxWidth: '36em',
        padding: '.7em .9em',
        borderRadius: '.6em',
        background: 'rgba(0,0,0,.78)',
        color: '#fff',
        fontSize: '.85em',
        lineHeight: '1.35',
        pointerEvents: 'none',
        whiteSpace: 'pre-line',
      });
      $('body').append(debugOverlayEl);
    };

    const updateDebugOverlay = (element) => {
      ensureDebugOverlay();
      if (!debugOverlayEl || !debugOverlayEl.length) return;

      const lines = [
        `TorBox ${VERSION}`,
        `view: ${state.view}`,
        `zone/index: ${focusState.zone || '-'} / ${focusState.index}`,
        `element: ${describeElementForDebug(element)}`,
      ];
      if (DebugTelemetry.selectedParser?.name) {
        lines.push(`parser: ${DebugTelemetry.selectedParser.name} (${DebugTelemetry.selectedParser.valid_count || 0})`);
      }
      const tio = DebugTelemetry.torrentio;
      if (tio) {
        lines.push(
          `torrentio: HTTP ${tio.status}, streams ${tio.streams}${tio.error ? `, error: ${tio.error}` : ''}`
        );
      }
      debugOverlayEl.text(lines.join('\n'));
    };

    const buildDiagnosticsReport = () => ({
      generated_at: new Date().toISOString(),
      version: VERSION,
      settings: {
        proxy_url: Config.proxyUrl || '',
        debug: !!Config.debug,
        debug_overlay: getDebugOverlayEnabled(),
        prefer_permanent_link: getPreferPermanentLink(),
        default_cached_only: getDefaultCachedOnly(),
        auto_pick_movie_file: getAutoPickMovieFile(),
        quality_order: getQualityOrder(),
        preferred_audio_langs: getPreferredAudioLangs(),
        preferred_video_codecs: getPreferredVideoCodecs(),
        excluded_trackers: getExcludedTrackers(),
        video_extensions: getVideoExtensions(),
      },
      state: {
        view: state.view,
        sort: state.sort,
        show_only_cached: state.show_only_cached,
        focus_zone: focusState.zone,
        focus_index: focusState.index,
        items_total: state.all_torrents.length,
      },
      last_error: DebugTelemetry.lastError,
      selected_parser: DebugTelemetry.selectedParser,
      parser_attempts: DebugTelemetry.parserAttempts.slice(-20),
      logs_tail: DebugTelemetry.logs.slice(-50),
    });

    const isTorrentsView = () => state.view === 'torrents';

    const getFilterFocusItems = () => {
      if (!filter || typeof filter.render !== 'function') return $();
      const container = filter.render();

      // Lampa's built-in filter bar uses `.filter--search/.filter--sort/.filter--filter` buttons.
      // Some builds may use different class naming, so we keep a fallback.
      let items = container.find(
        '.torbox-cached-toggle.selector, .torbox-balancer.selector, .torbox-search.selector, .filter--search.selector, .filter--sort.selector, .filter--filter.selector'
      );

      if (!items || !items.length) {
        items = container.find('.filter__item.selector, .selector');
      }

      // Do not allow the optional back button to steal our primary routes.
      items = items.not('.filter--back');

      return items;
    };

    const getFocusCollection = (zone) => {
      if (!scroll || typeof scroll.render !== 'function') return $();
      const root = scroll.render();
      switch (zone) {
        case FocusZones.CONTINUE:
          return root.find('.torbox-watched-item.selector');
        case FocusZones.LIST:
          return root.find('.torbox-item.selector');
        case FocusZones.EMPTY:
          return root.find('.empty.selector');
        case FocusZones.FILTER:
          return getFilterFocusItems();
        case FocusZones.FILE:
          return root.find('.torbox-file-item.selector');
        case FocusZones.FILE_DOWNLOAD:
          return root.find('.torbox-file-download.selector');
        default:
          return $();
      }
    };

    const detectZone = (element) => {
      if (!element || !element.length) return null;
      if (element.hasClass('torbox-item')) return FocusZones.LIST;
      if (element.hasClass('torbox-watched-item')) return FocusZones.CONTINUE;
      if (
        element.hasClass('torbox-cached-toggle') ||
        element.hasClass('filter__item') ||
        element.hasClass('filter--search') ||
        element.hasClass('torbox-search') ||
        element.hasClass('filter--sort') ||
        element.hasClass('filter--filter') ||
        element.hasClass('filter--back') ||
        element.hasClass('simple-button--filter')
      ) {
        return FocusZones.FILTER;
      }
      if (element.hasClass('torbox-file-download')) return FocusZones.FILE_DOWNLOAD;
      if (element.hasClass('torbox-file-item')) return FocusZones.FILE;
      if (element.hasClass('empty')) return FocusZones.EMPTY;
      return null;
    };

    const updateFocusMetaFromElement = (element) => {
      if (!element || !element.length) return;
      const zone = element.data('torboxZone') || detectZone(element);
      const index = Number(element.data('torboxIndex')) || 0;
      focusState.zone = zone;
      focusState.index = index;
      lastFocused = element[0];
      if (zone === FocusZones.LIST) {
        const hashAttr = element.attr('data-hash');
        if (hashAttr) state.last_hash = hashAttr;
      }
      updateDebugOverlay(element);
    };

    const focusElement = (element) => {
      if (!element || !element.length) return false;
      updateFocusMetaFromElement(element);
      if (scroll && typeof scroll.render === 'function') {
        const focusContainer =
          focusState.zone === FocusZones.FILTER && filter && typeof filter.render === 'function'
            ? filter.render()
            : scroll.render();
        Lampa.Controller.collectionFocus(element[0], focusContainer);
        if (focusState.zone !== FocusZones.FILTER && typeof scroll.update === 'function') {
          scroll.update(element, true);
        }
      }
      return true;
    };

    const focusZone = (zone, index = 0) => {
      const collection = getFocusCollection(zone);
      if (!collection || !collection.length) return false;
      const clamped = Math.min(Math.max(index, 0), collection.length - 1);
      const target = collection.eq(clamped);
      return focusElement(target);
    };

    const focusListByIndex = (index = 0) => focusZone(FocusZones.LIST, index);
    const focusContinueItem = () => focusZone(FocusZones.CONTINUE, 0);
    const focusFilterItem = (index = 0) => focusZone(FocusZones.FILTER, index);
    const focusEmptyMessage = () => focusZone(FocusZones.EMPTY, 0);
    const focusFileItem = (index = 0) => focusZone(FocusZones.FILE, index);
    const focusFileDownload = (index = 0) => focusZone(FocusZones.FILE_DOWNLOAD, index);

    const focusFirstListItem = () => {
      if (!scroll || typeof scroll.render !== 'function') return;
      if (!isTorrentsView()) return;
      if (!focusListByIndex(0)) focusEmptyMessage();
    };

    const focusLastKnownListItem = () => {
      if (!scroll || typeof scroll.render !== 'function') return false;
      if (state.last_hash) {
        const saved = scroll.render().find(`[data-hash="${state.last_hash}"]`).first();
        if (saved.length) return focusElement(saved);
      }
      return focusListByIndex(0);
    };

    const hasContinueItem = () => getFocusCollection(FocusZones.CONTINUE).length > 0;

    const openFilterPanel = () => {
      try {
        const btn = filter && typeof filter.render === 'function' ? filter.render().find('.filter--filter') : null;
        if (btn && btn.length) {
          btn.trigger('hover:enter');
          return true;
        }
      } catch (e) {
        LOG('openFilterPanel trigger error', e);
      }
      try {
        filter.show(Lampa.Lang.translate('title_filter'), 'filter');
      } catch (e) {
        LOG('openFilterPanel show error', e);
      }
      return true;
    };

    const refreshFilterFocusBinding = () => {
      if (!filter || typeof filter.render !== 'function') return;
      const items = getFilterFocusItems();
      if (!items || !items.length) return;
      items.each((idx, el) => {
        const $el = $(el);
        $el
          .data('torboxZone', FocusZones.FILTER)
          .data('torboxIndex', idx)
          .addClass('torbox-filter-focus');
      });
      items.off('hover:focus.torboxNav').on('hover:focus.torboxNav', (e) => {
        updateFocusMetaFromElement($(e.currentTarget));
      });
    };

    const focusPrimaryFilterControl = () => {
      if (!filter || typeof filter.render !== 'function') return false;
      refreshFilterFocusBinding();
      const container = filter.render();

      // Prefer the actual "Filter" button: OK should open the filter list.
      let primary = container.find('.filter--filter.selector').first();
      if (!primary.length) primary = container.find('.filter--filter').first();
      if (primary.length) return focusElement(primary);

      return focusFilterItem(0);
    };

    const focusSearchControl = () => {
      if (!filter || typeof filter.render !== 'function') return false;
      refreshFilterFocusBinding();
      // Up from the list lands on the bar's first button: Filter (LampaX's order)
      return focusFilterItem(0);
    };

    const formatRefineTags = (tags) => {
      if (!Array.isArray(tags) || !tags.length) return '';
      const dictionary = {
        original: translate('torbox_refine_tag_original'),
        translation: translate('torbox_refine_tag_translation'),
        alt: translate('torbox_refine_tag_alt'),
        year: translate('torbox_refine_tag_year'),
        season: translate('torbox_refine_tag_season'),
        episode: translate('torbox_refine_tag_episode'),
        keyword: translate('torbox_refine_tag_keyword'),
        id: translate('torbox_refine_tag_id'),
        mix: translate('torbox_refine_tag_mix'),
      };
      const labels = tags
        .map((tag) => dictionary[tag])
        .filter(Boolean);
      return labels.join(' • ');
    };

    const focusRoutes = {
      [FocusZones.LIST]: {
        up: () => {
          if (focusState.index > 0) return focusListByIndex(focusState.index - 1);
          // Visual order in UI: Filter bar (search/sort/filter) -> Continue -> List.
          // So when user is at the first list item, Up should go to Continue first (if present),
          // and only then to the filter/search controls above it.
          if (hasContinueItem()) return focusContinueItem();
          if (focusSearchControl()) return true;
          Lampa.Controller.toggle('head');
          return true;
        },
        down: () => focusListByIndex(focusState.index + 1) || focusListByIndex(focusState.index),
        left: () => {
          Lampa.Controller.toggle('menu');
          return true;
        },
        right: () => {
          // UX for TV: Right from the list should immediately open the filter list
          // (not just move focus to the top filter button).
          openFilterPanel();
          return true;
        },
      },
      [FocusZones.CONTINUE]: {
        up: () => {
          if (focusSearchControl()) return true;
          Lampa.Controller.toggle('head');
          return true;
        },
        down: () => focusListByIndex(0) || true,
        left: () => {
          Lampa.Controller.toggle('menu');
          return true;
        },
        right: () => {
          // Match list behavior: Right opens filter list immediately.
          openFilterPanel();
          return true;
        },
      },
      [FocusZones.FILTER]: {
        up: () => {
          Lampa.Controller.toggle('head');
          return true;
        },
        down: () => (hasContinueItem() ? focusContinueItem() : focusLastKnownListItem() || focusListByIndex(0) || true),
        left: () => {
          if (focusState.index > 0) return focusFilterItem(focusState.index - 1);
          return focusLastKnownListItem() || focusContinueItem() || true;
        },
        right: () => focusFilterItem(focusState.index + 1) || focusFilterItem(focusState.index),
      },
      [FocusZones.EMPTY]: {
        up: () => {
          if (focusSearchControl()) return true;
          Lampa.Controller.toggle('head');
          return true;
        },
        down: () => true,
        left: () => {
          Lampa.Controller.toggle('menu');
          return true;
        },
        right: () => {
          openFilterPanel();
          return true;
        },
      },
      [FocusZones.FILE]: {
        up: () => focusFileItem(focusState.index - 1) || focusFileItem(focusState.index),
        down: () => focusFileItem(focusState.index + 1) || focusFileItem(focusState.index),
        left: () => {
          Lampa.Controller.toggle('menu');
          return true;
        },
        right: () => focusFileDownload(focusState.index) || true,
      },
      [FocusZones.FILE_DOWNLOAD]: {
        up: () => focusFileDownload(focusState.index - 1) || focusFileDownload(focusState.index),
        down: () => focusFileDownload(focusState.index + 1) || focusFileDownload(focusState.index),
        left: () => focusFileItem(focusState.index) || true,
        right: () => true,
      },
    };

    const ensureFocusExists = () => {
      if (!isTorrentsView()) return;
      if (focusState.zone && lastFocused) return;
      if (focusLastKnownListItem()) return;
      if (focusListByIndex(0)) return;
      if (hasContinueItem() && focusContinueItem()) return;
      if (focusSearchControl()) return;
      if (!focusListByIndex(0)) focusEmptyMessage();
    };

    const handleDirectionalNavigation = (direction) => {
      if (state.view === 'episodes') {
        const zone = focusState.zone || FocusZones.FILE;
        const handler = focusRoutes[zone]?.[direction];
        if (typeof handler === 'function' && handler()) return;
        if (Navigator.canmove(direction)) Navigator.move(direction);
        return;
      }

      if (!isTorrentsView()) {
        if (Navigator.canmove(direction)) Navigator.move(direction);
        return;
      }

      ensureFocusExists();

      const zone = focusState.zone || FocusZones.LIST;
      const handler = focusRoutes[zone]?.[direction];

      if (typeof handler === 'function') {
        const handled = handler();
        if (handled) return;
      }

      if (Navigator.canmove(direction)) Navigator.move(direction);
    };

    const movieStorageKey = () => object.movie.imdb_id || object.movie.id || 'unknown';

    const lastTorrentStorageKey = () => `torbox_last_torrent_data_${movieStorageKey()}`;

    const compactTorrentSnapshot = (src) => {
      if (!src || !src.hash || !src.magnet) return null;
      return {
        hash: src.hash,
        magnet: src.magnet,
        title: src.raw_title || src.title || '',
        size: Number(src.size) || 0,
        last_known_seeders: Number(src.last_known_seeders) || 0,
        last_known_peers: Number(src.last_known_peers) || 0,
        cached: !!src.cached,
        quality: src.quality || null,
        icon: src.icon || '',
      };
    };

    const saveLastTorrentSnapshot = (snapshot) => {
      const key = lastTorrentStorageKey();
      if (snapshot) {
        const normalized = Object.assign({}, snapshot, {
          title: (snapshot.title || '').slice(0, 320),
        });
        let payload = JSON.stringify(normalized);
        if (payload.length > CONST.MAX_SNAPSHOT_BYTES) {
          const minimal = {
            hash: normalized.hash,
            magnet: normalized.magnet,
            title: normalized.title,
            cached: !!normalized.cached,
            quality: normalized.quality || null,
            size: normalized.size || 0,
            last_known_seeders: normalized.last_known_seeders || 0,
            last_known_peers: normalized.last_known_peers || 0,
            icon: normalized.icon || '',
          };
          payload = JSON.stringify(minimal);
        }
        Store.set(key, payload);
      } else {
        Store.set(key, '');
      }
    };

    const loadLastTorrentSnapshot = () => {
      const raw = Store.get(lastTorrentStorageKey(), '');
      if (!raw) return null;
      try {
        const parsed = JSON.parse(raw);
        const snapshot = compactTorrentSnapshot(parsed);
        if (snapshot) {
          // Normalize legacy entries without compact fields
          saveLastTorrentSnapshot(snapshot);
          return snapshot;
        }
      } catch (err) {
        LOG('Continue panel parse error', err);
      }
      Store.set(lastTorrentStorageKey(), '');
      return null;
    };

    const buildContinueInfo = (snapshot) => {
      if (!snapshot) return translate('torbox_last_torrent_fallback');
      const icon = snapshot.icon || (snapshot.cached ? '⚡' : '☁️');
      const titleParts = [];
      if (snapshot.quality) titleParts.push(`[${Utils.escapeHtml(String(snapshot.quality))}]`);
      titleParts.push(Utils.escapeHtml(snapshot.title || translate('torbox_no_title')));
      const sizeText = snapshot.size ? Utils.formatBytes(snapshot.size) : translate('torbox_not_available');
      const seeders = snapshot.last_known_seeders ?? 0;
      return translateWithParams('torbox_continue_info_template', {
        icon,
        title: titleParts.join(' '),
        size: sizeText,
        seeders,
      });
    };

    const cancelActiveTorrentFlow = () => {
      if (activeTorrentController) {
        try {
          if (!activeTorrentController.signal.aborted) activeTorrentController.abort();
        } catch (err) {
          LOG('Abort active torrent flow error', err);
        }
      }
      activeTorrentController = null;
      const reverted = revertPendingPlayback();
      if (reverted && state.view === 'torrents') build();
    };

    // ───────────────────────────── Rendering helpers ─────────────────────────────
    this.buildTechBar = (tags) => {
      const esc = Utils.escapeHtml;
      const tag = (txt, cls) => `<span class="torbox-tag torbox-tag--${cls}">${esc(txt)}</span>`;
      const langLabel = { UK: 'UA', JA: 'JP', KO: 'KR', ZH: 'CN', SUB: 'SUB', MULTI: 'MULTI' };
      const lang = (l, cls) => tag(langLabel[l] || l, cls);
      const group = (icon, html) => (html ? `<span class="torbox-tags__group">${icon ? `<span class="torbox-tags__icon">${icon}</span>` : ''}${html}</span>` : '');

      const video =
        (tags.res ? tag(tags.res, 'res') : '') +
        tags.hdr.map((h) => tag(h === 'DV' ? 'Dolby Vision' : h, h === 'DV' ? 'dv' : 'hdr')).join('') +
        (tags.codec ? tag(tags.codec + (tags.bit10 ? ' 10bit' : ''), 'codec') : '') +
        (tags.source ? tag(tags.source, tags.source === 'CAM' ? 'bad' : 'source') : '');
      const audio =
        tags.audio.map((l) => lang(l, 'lang')).join('') +
        tags.voice.map((v) => tag(voiceLabel(v), 'voice')).join('') +
        tags.sound.map((x) => tag(x, 'sound')).join('');
      const subs = tags.subs.map((l) => lang(l, 'sub')).join('');
      const studios = tags.studios.length
        ? `<span class="torbox-tags__studios">${esc(tags.studios.slice(0, 3).join(', '))}${tags.studios.length > 3 ? ` +${tags.studios.length - 3}` : ''}</span>`
        : '';

      const html = group('', video) + group('🔊', audio) + group('💬', subs) + group('🎙', studios);
      return html ? `<div class="torbox-item__tech-bar">${html}</div>` : '';
    };

    const toViewItem = (raw, hashHex, cachedSet, cachedInfo) => {
      const v = Array.isArray(raw?.ffprobe) ? raw.ffprobe.find((s) => s.codec_type === 'video') : null;
      const a = Array.isArray(raw?.ffprobe) ? raw.ffprobe.filter((s) => s.codec_type === 'audio') : [];
      const trackers = String(raw?.Tracker || '')
        .split(/,\s*/)
        .map((item) => String(item || '').trim())
        .filter(Boolean);
      const primaryTracker = trackers[0] || translate('torbox_not_available');

      const tags = parseReleaseTags(raw?._tagText || raw?.Title, raw);
      const tech = {
        video_codec: v?.codec_name || tags.codec || null,
        audio_langs: tags.audio.filter((l) => l !== 'MULTI'),
        audio_codecs: [...new Set(a.map((s) => s?.codec_name).filter(Boolean))].map((x) => String(x).toUpperCase()),
      };

      const isCached = cachedSet.has(hashHex.toLowerCase());
      const publishDate = raw?.PublishDate ? new Date(raw.PublishDate) : null;

      const viewItem = {
        title: Utils.escapeHtml(String(raw?.Title || '').split('\n')[0] || translate('torbox_no_title')), // the first line: Torrentio's others are the file and the stats (LampaX TorBoxRows.entries)
        raw_title: raw?.Title || '',
        file_line: Utils.escapeHtml(String(raw?.Title || '').split('\n').slice(1).find((l) => l.trim() && !l.includes('\u{1F464}')) || raw?.Filename || ''), // a pack's file (Torrentio's 2nd line); size, seeders and source are in the lines under it
        size: Number(raw?.Size) || 0,
        magnet: raw?.MagnetUri || '',
        hash: hashHex,
        last_known_seeders: Number(raw?.Seeders) || 0,
        no_seeders: raw?.Seeders != null && raw.Seeders !== '' && !Number(raw.Seeders), // known to be 0, not just unknown
        last_known_peers: Math.max(Number(raw?.Peers) || 0, Number(raw?.Leechers) || 0), // TorBoxRows.java:310
        trackers,
        icon: raw?._directUrl ? '⚡' : isCached ? '⚡' : '☁️',
        cached: isCached || !!raw?._directUrl,
        // names only: the list is kept with the search, on a TV
        cached_files: cachedInfo && Array.isArray(cachedInfo.files) && cachedInfo.files.length
          ? cachedInfo.files.map((f) => ({ name: f.name, short_name: f.short_name })) : null,
        origin: raw?._origin || '',
        direct_url: raw?._directUrl || '',
        file_idx: Number.isInteger(raw?._fileIdx) ? raw._fileIdx : null,
        filename: raw?._filename || '',
        publish_date: raw?.PublishDate || '',
        publish_timestamp: publishDate && isFinite(publishDate) ? publishDate.getTime() : 0,
        age: Utils.formatAge(raw?.PublishDate),
        quality: Utils.getQualityLabel(raw?._tagText || raw?.Title || '', raw),
        video_type: String(raw?.info?.videotype || '').toLowerCase() || 'unknown',
        voices: Array.isArray(raw?.info?.voices) ? raw.info.voices : [],
        video_codec: tech.video_codec,
        audio_langs: tech.audio_langs,
        audio_codecs: tech.audio_codecs,
        info_formated:
          `[${Utils.getQualityLabel(raw?.Title || '', raw)}] ${Utils.formatBytes(raw?.Size)} ` +
          `| 🟢<span style="color:var(--color-good);">${Number(raw?.Seeders) || 0}</span>` +
          ` / 🔴<span style="color:var(--color-bad);">${Math.max(Number(raw?.Peers) || 0, Number(raw?.Leechers) || 0)}</span>`,
        meta_formated:
          (/(сезон|season|complete|серии из|\bS\d{1,2}\b(?!E\d))/i.test(raw?.Title || '')
            ? `📦 ${translate('torbox_pack')} | `
            : '') +
          `${translate('torbox_info_trackers')}: ${Utils.escapeHtml(primaryTracker)} ` +
          `| ${translate('torbox_info_added')}: ${Utils.formatAge(raw?.PublishDate) || translate('torbox_not_available')}`,
        tech_bar_html: this.buildTechBar(tags),
      };

      storeRawTorrent(hashHex, raw);
      return viewItem;
    };

    // ───────────────────────────── Core actions ─────────────────────────────
    const drawEpisodes = (torrentData, preferredFile = null) => {
      focusState.zone = FocusZones.FILE;
      focusState.index = 0;
      scroll.clear();
      hideBar();

      const mid = object.movie.imdb_id || object.movie.id || 'unknown';
      const torrentKey = torrentData.hash || torrentData.id;
      let watchedSet;
      try {
        const rawWatched = JSON.parse(Store.get(`torbox_watched_episodes_${mid}_${torrentKey}`, '[]'));
        let sanitized = Array.isArray(rawWatched) ? rawWatched.map((id) => String(id)).filter(Boolean) : [];
        if (sanitized.length > CONST.MAX_WATCHED_EPISODES) {
          sanitized = sanitized.slice(-CONST.MAX_WATCHED_EPISODES);
          Store.set(`torbox_watched_episodes_${mid}_${torrentKey}`, JSON.stringify(sanitized));
        } else if (sanitized.length !== (Array.isArray(rawWatched) ? rawWatched.length : 0)) {
          Store.set(`torbox_watched_episodes_${mid}_${torrentKey}`, JSON.stringify(sanitized));
        }
        watchedSet = new Set(sanitized);
      } catch {
        watchedSet = new Set();
        Store.set(`torbox_watched_episodes_${mid}_${torrentKey}`, '[]');
      }
      // Scope by torrent: TorBox file ids are per-torrent, so a movie-only key
      // would highlight/focus an unrelated file in a different release.
      const preferredFocusId =
        preferredFile && preferredFile.id !== undefined && preferredFile.id !== null ? String(preferredFile.id) : null;
      const storedLastPlayedId = Store.get(`torbox_last_played_file_${mid}_${torrentKey}${episodeScope()}`, null);

      const videoExtensions = getVideoExtensions();
      const videoRegex = new RegExp(
        `\\.(${videoExtensions.map((ext) => ext.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})$`,
        'i'
      );

      const vids = (Array.isArray(torrentData.files) ? torrentData.files : [])
        .filter((f) => videoRegex.test(f?.name || ''))
        .map((f, i) => Object.assign({ __idx: i }, f))
        .sort(Utils.naturalEpisodeSort);

      if (!vids.length) {
        ErrorHandler.show('validation', { message: translate('torbox_error_no_video_files') });
        return;
      }

      let focusEl = null;
      let firstFileEl = null;

      vids.forEach((file, idx) => {
        const clean = (file.name || '').split('/').pop();
        let item = Lampa.Template.get('torbox_episode_item', {
          title: Utils.escapeHtml(clean || file.name || translate('torbox_no_title')),
          size: Utils.formatBytes(file.size || 0),
          file_id: Utils.escapeHtml(String(file.id)),
          download_label: Utils.escapeHtml(translate('torbox_file_download')),
        });
        if (!firstFileEl) firstFileEl = item;

        const fileIdStr = String(file.id);
        const isWatched = watchedSet.has(fileIdStr);
        const isLastPlayed = storedLastPlayedId !== null && fileIdStr === String(storedLastPlayedId);
        const shouldFocus = preferredFocusId ? fileIdStr === preferredFocusId : isLastPlayed;
        const downloadBtn = item.find('.torbox-file-download');
        if (isWatched) item.addClass('torbox-file-item--watched');
        if (isLastPlayed) {
          item.addClass('torbox-file-item--last-played');
        }
        if (shouldFocus) {
          focusEl = item;
        }

        item
          .data('torboxZone', FocusZones.FILE)
          .data('torboxIndex', idx)
          .on('hover:focus', (e) => {
            const target = $(e.currentTarget);
            updateFocusMetaFromElement(target);
            scroll.update(target, true);
          })
          .on('hover:enter', () => {
            rememberPreferredFile(torrentData, file);
            play(torrentData, file, {
              onStart: ({ changed }) => {
                // Some Lampa builds may not reliably fire Player.callback on exit.
                // Mark the file as watched as soon as playback successfully starts,
                // so the UI/state is consistent when returning later.
                if (!watchedSet.has(fileIdStr) && changed) {
                  watchedSet.add(fileIdStr);
                  item.addClass('torbox-file-item--watched');
                }
              },
              onSuccess: ({ changed }) => {
                if (!watchedSet.has(fileIdStr) && changed) {
                  watchedSet.add(fileIdStr);
                  item.addClass('torbox-file-item--watched');
                }
                drawEpisodes(torrentData);
                Lampa.Controller.toggle('content');
              },
              onFail: () => Lampa.Controller.toggle('content'),
            });
          });

        downloadBtn
          .data('torboxZone', FocusZones.FILE_DOWNLOAD)
          .data('torboxIndex', idx)
          .attr('title', translate('torbox_file_download'))
          .on('hover:focus', (e) => {
            const target = $(e.currentTarget);
            updateFocusMetaFromElement(target);
            scroll.update(item, true);
          })
          .on('hover:enter', (e) => {
            if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
            if (e && typeof e.preventDefault === 'function') e.preventDefault();
            downloadFileLink(torrentData, file, downloadBtn);
          });

        scroll.append(item);
      });

      if (focusEl || firstFileEl) focusElement(focusEl || firstFileEl);
      Lampa.Controller.enable('content');
      updateDebugOverlay(focusEl || firstFileEl || null);
    };

    const _getPlayerConfig = (url, file, movie) => {
      const cleanName = (file?.name || '').split('/').pop();
      const cfg = {
        url,
        title: cleanName || movie.title || 'TorBox', // heading(season, episode) below once the episode is known
        poster: Lampa.Utils.cardImgBackgroundBlur(movie),
        id: movie.id,
        movie,
        // Lampa's player reads the card from `card` (header title, footer info).
        card: movie,
      };
      if (url === TorrServer.smartUrl || url === Smart.raw) TorrServer.lastCfg = cfg;
      // Lampa gives hls.js 10 s for every request: a segment of a torrent slower than the film's bitrate takes longer, and
      // the timeout was fatal. The server holds a segment up to 90 s while it is being made: the player waits (buffering)
      // shortcut: the playlist's other episodes keep Lampa's 10 s, give them this too if they stall the same way
      if (/\/smart\//.test(String(url))) cfg.hls_manifest_timeout = 120000;
      // Playback.java:123: the player starts on the user's audio languages (Audio languages setting)
      const audioLang = audioLangParam(getPreferredAudioLangs());
      if (audioLang) cfg.audio_lang = audioLang;
      // Infer season/episode numbers when present
      const s = (cleanName || '').match(/[Ss](\d{1,2})/);
      const e = (cleanName || '').match(/[Ee](\d{1,3})/);
      if (s) cfg.season = parseInt(s[1], 10);
      if (e) cfg.episode = parseInt(e[1], 10);
      // Episode without a season marker ("Show - 05.mkv"): Lampa treats it as season 1.
      if (!s && e && movie.number_of_seasons) cfg.season = 1;
      // Playback.java:123: the player's title is heading(season, episode), not the release's file name
      const pk = state.picked && state.picked.season > 0 ? state.picked : isSeriesContent() && cfg.season > 0 && cfg.episode != null ? cfg : null;
      cfg.title = PackFiles.heading(movie.title || movie.name || cleanName || 'TorBox', pk ? pk.season : 0, pk ? pk.episode : 0);
      // Lampa only records playback progress when the config carries a timeline.
      // Key on title/season/episode (Lampa's card.js convention) so the rotating
      // TorBox link never invalidates it. TV cards keep the title in original_name.
      const origTitle = movie.original_title || movie.original_name || movie.title || '';
      const tlKey =
        cfg.season != null && cfg.episode != null
          ? [cfg.season, cfg.season > 10 ? ':' : '', cfg.episode, origTitle].join('')
          : String(origTitle);
      // One "watched" with the online sources (online_mod's watch): only an unmistakable SxxEyy goes to the canonical key
      const strict = (cleanName || '').match(/(?:^|[^a-z0-9])s(\d{1,2})[ ._-]?e(\d{1,4})(?!\d)/i);
      const shared = window.online_mod_watch;
      if (Lampa.Timeline && typeof Lampa.Timeline.view === 'function') {
        cfg.timeline = strict && shared
          ? shared.view(movie, 'torbox', { season: strict[1], episode: strict[2] }, Lampa.Utils.hash(tlKey), null)
          : Lampa.Timeline.view(Lampa.Utils.hash(tlKey));
      }
      return cfg;
    };

    const _markWatched = (torrentHashOrId, fileId) => {
      const mid = object.movie.imdb_id || object.movie.id || 'unknown';
      const key = `torbox_watched_episodes_${mid}_${torrentHashOrId}`;
      let rawList;
      try {
        rawList = JSON.parse(Store.get(key, '[]'));
      } catch {
        rawList = [];
      }
      if (!Array.isArray(rawList)) rawList = [];

      const seen = new Set();
      const normalized = [];
      rawList.forEach((entry) => {
        const id = String(entry);
        if (!id || seen.has(id)) return;
        seen.add(id);
        normalized.push(id);
      });

      let changed = normalized.length !== rawList.length;
      const fileKey = String(fileId);
      if (fileKey && !seen.has(fileKey)) {
        normalized.push(fileKey);
        seen.add(fileKey);
        changed = true;
      }

      if (normalized.length > CONST.MAX_WATCHED_EPISODES) {
        const cut = normalized.slice(-CONST.MAX_WATCHED_EPISODES);
        normalized.length = 0;
        normalized.push(...cut);
        changed = true;
      }

      Store.set(key, JSON.stringify(normalized));
      // Match drawEpisodes' torrent-scoped read (file ids are per-torrent).
      if (fileKey) Store.set(`torbox_last_played_file_${mid}_${torrentHashOrId}${episodeScope()}`, fileKey);
      return changed;
    };

    const episodeScope = () =>
      state.picked && state.picked.season && state.picked.episode
        ? `_s${state.picked.season}e${state.picked.episode}`
        : '';

    const preferredFileStorageKey = (torrentData) => {
      const mid = object.movie.imdb_id || object.movie.id || 'unknown';
      const torrentKey = torrentData?.hash || torrentData?.id || 'unknown';
      // A season pack is one torrent: without the episode in the key the file
      // watched last wins and every episode replays it.
      return `torbox_preferred_file_${mid}_${torrentKey}${episodeScope()}`;
    };

    const rememberPreferredFile = (torrentData, file) => {
      const fid = file?.id;
      if (fid === undefined || fid === null) return;
      Store.set(preferredFileStorageKey(torrentData), String(fid));
    };

    const getRememberedFile = (torrentData, files) => {
      const remembered = Store.get(preferredFileStorageKey(torrentData), '');
      if (!remembered) return null;
      const list = Array.isArray(files) ? files : [];
      return list.find((file) => String(file?.id) === String(remembered)) || null;
    };

    const isSeriesContent = () => {
      const movie = object?.movie || {};
      return !!(
        movie.name ||
        movie.original_name ||
        movie.first_air_date ||
        movie.season_number ||
        movie.number_of_seasons ||
        (Array.isArray(movie.seasons) && movie.seasons.length) ||
        movie.media_type === 'tv'
      );
    };

    const pickBestVideoFile = (files) => {
      const list = Array.isArray(files) ? files : [];
      if (!list.length) return null;

      // Prefer real content files over extras/samples/trailers.
      const sampleRe = /(sample|trailer|тизер|teaser|featurette|extras?|behind[ ._-]?the[ ._-]?scenes)/i;
      const candidates = list.filter((file) => !sampleRe.test(String(file?.name || '').split('/').pop() || ''));
      const base = candidates.length ? candidates : list;

      return base
        .slice()
        .sort((a, b) => {
          const sizeA = Number(a?.size) || 0;
          const sizeB = Number(b?.size) || 0;
          if (sizeA !== sizeB) return sizeB - sizeA;
          const nameA = String(a?.name || '');
          const nameB = String(b?.name || '');
          return nameA.localeCompare(nameB);
        })[0] || null;
    };

    const matchEpisodeFile = PackFiles.matchEpisode;

    // Resolved file links are valid for a while; reuse them so reopening a
    // pack (or going back in Lampa) does not re-ask TorBox for everything.
    const DL_CACHE_TTL = 15 * 60 * 1000;
    const dlCache = new Map();

    const cachedFileLink = (torrentId, fileId) => {
      const key = `${torrentId}:${fileId}`;
      const hit = dlCache.get(key);
      if (!hit) return '';
      if (hit.exp < Date.now()) {
        dlCache.delete(key);
        return '';
      }
      return hit.url;
    };

    const fileLink = async (torrentId, file, currentFile, currentLink) => {
      if (currentFile && String(file.id) === String(currentFile.id)) return currentLink;
      const known = cachedFileLink(torrentId, file.id);
      if (known) return known;
      try {
        const dl = await Api.requestDl(torrentId, file.id);
        const url = normalizeSafeDownloadLink(dl?.url || dl?.data) || '';
        if (url) {
          if (dlCache.size > 400) dlCache.clear();
          dlCache.set(`${torrentId}:${file.id}`, { url, exp: Date.now() + DL_CACHE_TTL });
        }
        return url;
      } catch (e) {
        return '';
      }
    };

    // TorBox returns a specific nexus-* CDN node; nodes die independently and
    // the same /dld/<id>?token=... path works on the other nodes. Pick a live
    // one before handing URLs to the player or putting them in a playlist.
    const TB_CDN_RE = /^nexus-\d+\.ceur\.tb-cdn\.st$/i;
    const TB_CDN_FALLBACK_HOSTS = [
      '316', '318', '319', '321', '322', '324', '326', '328', '329', '330', '331'
    ].map((n) => `nexus-${n}.ceur.tb-cdn.st`);
    let liveCdnHost = '';
    let liveCdnHostCheckedAt = 0;
    const CDN_HOST_TTL_MS = 60 * 1000;

    /**
     * HEAD may be answered by an edge cache while GET already fails, so ask for
     * one byte instead. The CDN allows this range request from Lampa's origin.
     */
    const cdnHostAlive = async (host, sampleUrl) => {
      let target;
      try {
        target = new URL(sampleUrl);
        target.host = host;
      } catch (e) {
        return false;
      }
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 1200);
      try {
        const res = await fetch(target.href, {
          method: 'GET',
          headers: { Range: 'bytes=0-0' },
          cache: 'no-store',
          signal: controller.signal
        });
        return res.ok;
      } catch (e) {
        return false;
      } finally {
        clearTimeout(timer);
      }
    };

    const pickLiveCdnHost = async (urls) => {
      if (!Array.isArray(urls) || !urls.length) return '';
      let sample = '';
      const hosts = [];
      urls.forEach((url) => {
        try {
          const u = new URL(url);
          if (!TB_CDN_RE.test(u.host)) return;
          if (!sample) sample = url;
          if (!hosts.includes(u.host)) hosts.push(u.host);
        } catch (e) {
          /* ignore malformed URLs */
        }
      });
      if (!sample) return '';
      const candidates = [...hosts, ...TB_CDN_FALLBACK_HOSTS.filter((h) => !hosts.includes(h))];
      // First live host wins. Waiting for every dead node made startup feel
      // like a 5-second pause; dead nodes usually fail in milliseconds.
      return new Promise((resolve) => {
        let done = false;
        const finish = (host) => {
          if (done) return;
          done = true;
          if (host) {
            liveCdnHost = host;
            liveCdnHostCheckedAt = Date.now();
            LOG('Live CDN host', host);
          }
          resolve(host);
        };
        const timer = setTimeout(() => finish(''), 1500);
        candidates.forEach((host) => {
          cdnHostAlive(host, sample).then((ok) => {
            if (ok) {
              clearTimeout(timer);
              finish(host);
            }
          });
        });
      });
    };

    const rewriteCdnHost = (url, host) => {
      if (!url || !host) return url;
      try {
        const u = new URL(url);
        if (!TB_CDN_RE.test(u.host)) return url;
        u.host = host;
        return u.href;
      } catch (e) {
        return url;
      }
    };

    const cdnHostFresh = () =>
      !!liveCdnHost && Date.now() - liveCdnHostCheckedAt < CDN_HOST_TTL_MS;

    const ensureLiveCdnUrl = async (url) => {
      if (!url) return url;
      try {
        if (!TB_CDN_RE.test(new URL(url).host)) return url;
      } catch (e) {
        return url;
      }
      if (cdnHostFresh()) return rewriteCdnHost(url, liveCdnHost);
      const host = await pickLiveCdnHost([url]);
      return host ? rewriteCdnHost(url, host) : url;
    };

    const ensureLivePlaylist = async (items) => {
      if (!Array.isArray(items) || !items.length) return items;
      if (cdnHostFresh()) {
        return items.map((item) => ({ ...item, url: rewriteCdnHost(item.url, liveCdnHost) }));
      }
      const urls = items.map((item) => item.url).filter(Boolean);
      const host = await pickLiveCdnHost(urls);
      if (!host) return items;
      return items.map((item) => ({ ...item, url: rewriteCdnHost(item.url, host) }));
    };

    /** Links for every video file of a pack, for the player's playlist. */
    const buildPlaylist = async (torrentData, currentFile, currentLink, timeoutMs = 8000, onProgress) => {
      const videoExtensions = getVideoExtensions();
      const videoRegex = new RegExp(
        `\\.(${videoExtensions.map((e) => e.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})$`,
        'i'
      );

      // TorBoxRows.java:492-511: only files that carry an episode number, one per episode, in season/episode order
      const pack = PackFiles.playlist(
        (Array.isArray(torrentData?.files) ? torrentData.files : []).filter((f) => videoRegex.test(f?.name || '')),
        currentFile
      );
      const vids = pack.map((e) => e.file);

      if (vids.length < 2) return [];

      // A few at a time: sequential cost one round-trip per file, which is what
      // made a 12-episode pack take 10-15 s before playback started.
      const urls = new Array(vids.length).fill('');
      const deadline = Date.now() + timeoutMs;
      let cursor = 0;

      let done = 0;
      const worker = async () => {
        while (cursor < vids.length) {
          const idx = cursor++;
          if (Date.now() > deadline) return;
          urls[idx] = await fileLink(torrentData.id, vids[idx], currentFile, currentLink);
          done++;
          if (typeof onProgress === 'function') onProgress(done, vids.length);
        }
      };

      await Promise.all(
        Array.from({ length: Math.min(8, vids.length) }, () => worker())
      );

      const showName = object.movie?.title || object.movie?.name || '';
      const items = pack
        .map((e, idx) =>
          urls[idx]
            ? { title: PackFiles.heading(showName, e.season, e.episode), season: e.season, episode: e.episode, fname: String(e.file.name || '').split('/').pop(), url: urls[idx] }
            : null
        )
        .filter(Boolean);
      const live = await ensureLivePlaylist(items);
      return usesExternalPlayer() ? live : live.map((it) => ({ ...it, url: Smart.item(it.url, it.fname) }));
    };

    const playlistMode = () => {
      const mode = Store.get('torbox_playlist_mode', 'auto');
      return ['auto', 'on', 'off'].includes(mode) ? mode : 'auto';
    };

    /** Lampa keeps the external player choice in the `player` setting. */
    const usesExternalPlayer = () => {
      try {
        const p = Lampa.Storage.field('player');
        return !!p && p !== 'inner';
      } catch (e) {
        return false;
      }
    };

    const normalizeSafeDownloadLink = (link) => {
      if (!link || typeof link !== 'string') return null;

      try {
        const url = new URL(link.trim());
        if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
        return url.href;
      } catch (_) {
        return null;
      }
    };

    const resolveFileDownloadLink = async (torrentData, file) => {
      LOG('requestDl', torrentData.id, file?.id, file?.name);
      const dl = await Api.requestDl(torrentData.id, file.id);
      const link = normalizeSafeDownloadLink(dl?.url || dl?.data);
      if (!link) throw { type: 'api', message: translate('torbox_error_file_link') };
      try {
        LOG('requestDl host', new URL(link).host);
      } catch (e) {
        LOG('requestDl host parse failed', e?.message || e);
      }
      return link;
    };

    const getFileDownloadFilename = (file) => {
      const clean = String(file?.name || '').split('/').pop().trim();
      const fallback = `torbox-file-${file?.id ?? 'download'}.mp4`;
      const filename = (clean || fallback)
        .replace(/[\x00-\x1F\\/:*?"<>|]+/g, '_')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 180);
      return filename || fallback;
    };

    const getAndroidBridgeVersion = () => {
      try {
        if (typeof AndroidJS === 'undefined' || typeof AndroidJS.appVersion !== 'function') return 0;
        const parts = String(AndroidJS.appVersion() || '').split('-');
        const raw = parts.pop();
        const version = parseInt(raw, 10);
        return Number.isFinite(version) ? version : 0;
      } catch (_) {
        return 0;
      }
    };

    const canUseAndroidBrowser = () => {
      try {
        if (typeof AndroidJS !== 'undefined' && typeof AndroidJS.openBrowser === 'function') return true;
        return !!(
          typeof Lampa !== 'undefined' &&
          Lampa?.Platform?.is &&
          Lampa.Platform.is('android') &&
          Lampa?.Android?.openBrowser &&
          getAndroidBridgeVersion() >= 484
        );
      } catch (_) {
        return false;
      }
    };

    const tryAndroidDownloadOpen = (link) => {
      try {
        if (typeof AndroidJS !== 'undefined' && typeof AndroidJS.openBrowser === 'function') {
          AndroidJS.openBrowser(link);
          return true;
        }
      } catch (e) {
        LOG('AndroidJS download open failed', e?.message || e);
      }

      try {
        if (canUseAndroidBrowser()) {
          Lampa.Android.openBrowser(link);
          return true;
        }
      } catch (e) {
        LOG('Android download open failed', e?.message || e);
      }

      return false;
    };

    const closePreparedDownloadOpen = (opener) => {
      try {
        if (opener && !opener.closed && typeof opener.close === 'function') opener.close();
      } catch (_) {
        /* ignore cross-window close failures */
      }
    };

    const prepareFileDownloadOpen = (file) => {
      if (canUseAndroidBrowser()) return null;

      try {
        if (typeof window.open !== 'function') return null;
        const opener = window.open('', '_blank');
        if (!opener) return null;

        try {
          opener.opener = null;
          if (opener.document) {
            opener.document.title = getFileDownloadFilename(file);
            if (opener.document.body) {
              opener.document.body.style.font = '16px sans-serif';
              opener.document.body.style.padding = '24px';
              opener.document.body.textContent = translate('torbox_download_preparing');
            }
          }
        } catch (_) {
          /* Some WebViews expose an opener object but not its document. */
        }

        return opener;
      } catch (e) {
        LOG('Download target prepare failed', e?.message || e);
        return null;
      }
    };

    const clickAnchorDownload = (link, file) => {
      try {
        if (typeof document === 'undefined' || !document.body) return false;
        const filename = getFileDownloadFilename(file);
        const anchor = document.createElement('a');
        anchor.href = link;
        anchor.setAttribute('download', filename);
        anchor.setAttribute('target', '_blank');
        anchor.setAttribute('rel', 'noopener');
        anchor.style.display = 'none';
        document.body.appendChild(anchor);
        anchor.click();
        setTimeout(() => {
          try {
            anchor.remove();
          } catch (_) {
            /* ignore DOM cleanup failures */
          }
        }, 0);
        return true;
      } catch (e) {
        LOG('Anchor download failed', e?.message || e);
        return false;
      }
    };

    const tryOpenDownloadLink = (link) => {
      try {
        if (typeof window.open === 'function') {
          const opened = window.open(link, '_blank', 'noopener');
          if (opened) return true;
        }
      } catch (e) {
        LOG('Download link open failed', e?.message || e);
      }
      return false;
    };

    const startFileDownload = (link, file, opener) => {
      if (tryAndroidDownloadOpen(link)) return 'system';

      try {
        if (opener && !opener.closed) {
          opener.location.href = link;
          return 'system';
        }
      } catch (e) {
        LOG('Prepared download open failed', e?.message || e);
        closePreparedDownloadOpen(opener);
      }

      if (clickAnchorDownload(link, file) || tryOpenDownloadLink(link)) return 'attempted';
      return 'copy_only';
    };

    const downloadFileLink = async (torrentData, file, button) => {
      const btn = button && button.length ? button : null;
      if (btn && btn.data('torboxDownloading')) return;
      let opener = null;

      try {
        if (btn) {
          btn.data('torboxDownloading', true);
          btn.addClass('torbox-file-download--loading');
        }

        opener = prepareFileDownloadOpen(file);
        const link = await resolveFileDownloadLink(torrentData, file);
        const downloadState = startFileDownload(link, file, opener);
        opener = null;
        Lampa.Utils.copyTextToClipboard(link, () => {
          const message =
            downloadState === 'system'
              ? translate('torbox_download_started')
              : downloadState === 'attempted'
                ? translate('torbox_download_attempted')
                : translate('torbox_download_link_copied');
          Lampa.Noty.show(message);
        }, () => {
          const message =
            downloadState === 'system'
              ? translate('torbox_download_started_no_copy')
              : downloadState === 'attempted'
                ? translate('torbox_download_attempted_no_copy')
                : translate('torbox_download_link_copy_failed');
          Lampa.Noty.show(message);
        });
      } catch (e) {
        closePreparedDownloadOpen(opener);
        ErrorHandler.show(e?.type || 'error', e);
      } finally {
        if (btn) {
          btn.data('torboxDownloading', false);
          btn.removeClass('torbox-file-download--loading');
        }
        Lampa.Controller.toggle('content');
      }
    };

    // LampaX 029fbef: a torrent episode watched to the end with nothing after it in the player's list opens the next aired
    // episode's torrents. Lampa's player has no "ended" event the plugin can rely on: its 'destroy' (closing) is read, and
    // the timeline (96 %, as LampaX) says whether it was watched out. An external player sends nothing, so Lampa coming
    // back to the front (visibility, focus) is the cue, a moment later for the timeline it hands back.
    let endWatch = null;
    const offerNextOnEnd = (cfg, last) => {
      if (endWatch) endWatch();
      const m = object.movie || {};
      const pick = cfg.season != null && cfg.episode != null ? cfg : state.picked;
      const s = Number(pick && pick.season) || 0;
      const e = Number(pick && pick.episode) || 0;
      const seasons = (m.seasons || []).map((x) => ({ season: x.season_number, episodes: x.episode_count }));
      if (!s || !e || !seasons.length || !m.last_episode_to_air) return;

      const listener = Lampa.Player && Lampa.Player.listener;
      const external = usesExternalPlayer();
      let timer = null;
      const stop = () => {
        clearTimeout(timer);
        if (listener) listener.remove('destroy', onGone);
        document.removeEventListener('visibilitychange', onBack);
        window.removeEventListener('focus', onBack);
        endWatch = null;
      };
      const fire = () => {
        stop();
        if (!last.value || !scroll || Lampa.Activity.active()?.activity !== this.activity) return;
        const view = (cfg.timeline && Lampa.Timeline?.view?.(cfg.timeline.hash)) || cfg.timeline;
        if (!view || !(view.percent >= 96)) return;
        const next = NextAired.after(seasons, m.last_episode_to_air, s, e);
        if (next) search(false, null, { season: next.season, episode: next.episode, title: '' });
      };
      const onGone = () => {
        if (!external) timer = setTimeout(fire, 300);
      };
      const onBack = () => {
        if (document.visibilityState === 'hidden') return;
        clearTimeout(timer);
        timer = setTimeout(fire, 1500);
      };
      if (listener) listener.follow('destroy', onGone);
      if (external) {
        document.addEventListener('visibilitychange', onBack);
        window.addEventListener('focus', onBack);
      }
      endWatch = stop;
    };

    // ── A release whose every episode is its own torrent (LampaX bc49724, 1617084): the earlier and next episodes as one
    // playlist. The other episodes' keyless Torrentio lists are asked in one wave; each side runs out from this episode while
    // the same release has it (and TorBox has it cached); a next episode's torrent is added only when it becomes current:
    // its item's `url` is a function the player calls then (Lampa's playlist takes one), so the TorBox key and the files
    // are asked for only the episodes watched. The built-in player only: an external one gets plain links.
    const isVideoName = (name) =>
      new RegExp(`\\.(${getVideoExtensions().map((e) => e.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})$`, 'i').test(name || '');

    const resolveEpisode = async (k, season, signal) => {
      let data;
      const magnet = `magnet:?xt=urn:btih:${k.hash}`;
      if (!Config.apiKey) {
        data = await TorrServer.files({ hash: k.hash, magnet, raw_title: k.name }, signal);
      } else {
        const idKey = `torbox_id_for_hash_${k.hash}`;
        let id = Store.get(idKey, '');
        if (!id) {
          const res = await Api.addMagnet(magnet, signal);
          id = res?.data?.torrent_id || res?.data?.id;
          if (!id) throw { type: 'api', message: translate('torbox_error_no_torrent_id') };
          Store.set(idKey, String(id));
        }
        data = await track(id, signal);
      }
      const vids = (Array.isArray(data.files) ? data.files : []).filter((f) => isVideoName(f?.name));
      const idx = Number(k.fileIdx);
      const file = matchEpisodeFile(vids, season, k.episode) || (Number.isInteger(idx) && idx >= 0 && vids[idx]) || pickBestVideoFile(vids);
      if (!file) throw { type: 'validation', message: translate('torbox_error_no_video_files') };
      const link = await ensureLiveCdnUrl(await resolveFileDownloadLink(data, file));
      return usesExternalPlayer() ? link : await Smart.link(link, String(file.name || '').split('/').pop());
    };

    // The playlist item of another episode: its config as a played file's (title, timeline), its link asked when it opens
    const lazyEpisodeItem = (k, season) => {
      const two = (n) => String(n).padStart(2, '0');
      const item = _getPlayerConfig('', { name: `S${two(season)}E${two(k.episode)}` }, object.movie);
      const releaseName = String(k.name || '').split('/').pop();
      item.title = PackFiles.heading(object.movie?.title || object.movie?.name || releaseName, season, k.episode);
      item.season = season;
      item.episode = k.episode;
      item.callback = () => {
        // a later "Continue" goes on in this episode's own torrent
        saveLastEpisode({ season, episode: k.episode });
        saveLastTorrentSnapshot({ hash: k.hash, magnet: `magnet:?xt=urn:btih:${k.hash}`, title: releaseName || item.title, size: 0, cached: true, icon: '⚡' });
      };
      const ask = (call) => {
        resolveEpisode(k, season, new AbortController().signal)
          .then((url) => {
            item.url = url;
            call();
          })
          .catch((e) => {
            item.url = ask; // asked again when it is pressed again
            ErrorHandler.show(e?.type || 'error', e);
            try { Lampa.Player.close(); } catch (x) { /* already closed */ }
          });
      };
      item.url = ask;
      return item;
    };

    // The release's playlist around the episode being played: [earlier..., this one, later...]; null: not a one-episode release,
    // nothing found, or too late. current: the playing item (its url the player was given).
    const releasePlaylist = async (torrentData, file, current) => {
      const m = object.movie || {};
      const imdb = String(m.imdb_id || '');
      const title = String(torrentData.__title || '');
      const season = Number(state.picked?.season || current.season) || 0;
      const episode = Number(state.picked?.episode || current.episode) || 0;
      if (!/^tt\d+$/.test(imdb) || !season || !episode || !ReleaseRun.of(title) || !(Config.apiKey || TorrServer.base())) return null;
      const seasons = (m.seasons || []).map((x) => ({ season: x.season_number, episodes: x.episode_count }));
      const total = (seasons.find((x) => x.season === season) || {}).episodes || episode;
      const last = m.last_episode_to_air
        ? ReleaseRun.lastAired(season, episode, (e) => NextAired.after(seasons, m.last_episode_to_air, season, e))
        : total;
      const key = `${imdb}|${season}|${ReleaseRun.of(title)}`;
      if (!RELEASE_MEMORY.has(key)) RELEASE_MEMORY.set(key, new Map());
      const kept = RELEASE_MEMORY.get(key);
      const hash = String(torrentData.hash || '').toLowerCase();
      kept.set(episode, { episode, hash, fileIdx: torrentData.__fileIdx, name: file?.name || '' });

      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), RELEASE_LISTS_MS);
      try {
        // ±RELEASE_WINDOW episodes; each side asks one list at a time (two at once), the next ones first; an episode with
        // no such release is remembered for the session
        const back = ReleaseRun.before(episode).slice(0, RELEASE_WINDOW);
        const ahead = ReleaseRun.after(episode, last).slice(0, RELEASE_WINDOW);
        const at = async (n) => {
          if (kept.has(n)) return kept.get(n);
          const miss = `${key}|${n}`;
          if (RELEASE_MISSES.has(miss)) return null;
          let rows = null;
          try {
            rows = await Api.listEpisode(imdb, season, n, ctl.signal);
          } catch (x) {
            return null; // not remembered: it may only be late
          }
          const e = ReleaseRun.same(rows, title);
          if (!e) {
            RELEASE_MISSES.add(miss);
            return null;
          }
          const k = { episode: n, hash: e.InfoHash, fileIdx: e._fileIdx, name: e._filename };
          kept.set(n, k);
          return k;
        };
        const [before, after] = await Promise.all([ReleaseRun.side(back, at, hash), ReleaseRun.side(ahead, at, hash)]);
        clearTimeout(timer); // the deadline is for the lists: what was found is kept and checked with the request's own timeout
        let has = null;
        if (!Config.apiKey) {
          has = new Set([...before, ...after].map((k) => k.hash)); // TorrServer takes any
        } else if (before.length + after.length) {
          // one check for all: an uncached episode ends its side (opening it would start a download in the account)
          const map = await Api.checkCached([...before, ...after].map((k) => k.hash));
          has = new Set(Object.entries(map || {}).filter(([, flag]) => isCachedFlagTrue(flag)).map(([h]) => h.toLowerCase()));
        }
        const cb = ReleaseRun.cachedRun(before, has);
        const ca = ReleaseRun.cachedRun(after, has);
        LOG('Release playlist', { before: before.length, after: after.length, cached: cb.length + ca.length });
        if (!cb.length && !ca.length) return null;
        return {
          list: [...cb.slice().reverse().map((k) => lazyEpisodeItem(k, season)), current, ...ca.map((k) => lazyEpisodeItem(k, season))],
          last: !ca.length,
        };
      } catch (e) {
        LOG('Release playlist failed', e?.message || e);
        return null;
      } finally {
        clearTimeout(timer);
      }
    };

    const play = async (torrentData, file, callbacks = {}) => {
      const { onSuccess, onFail, onFinally, onStart } = callbacks || {};
      let playbackStarted = false;
      let finished = false;

      try {
        preparePlaybackState(torrentData);

        if (object.movie?.id) Lampa.Favorite.add('history', object.movie);

        // the link and the server's look at the file (TorrServer finding the data, ffprobe) take seconds: the click shows at once
        Lampa.Loading.start(() => {}, translate(TorrServer.owns(torrentData?.id) ? 'torbox_ts_prepare' : 'torbox_loading_prepare'));
        let link, playUrl;
        try {
          link = await ensureLiveCdnUrl(await resolveFileDownloadLink(torrentData, file));
          // no probe for an external player: it gets the raw link
          playUrl = usesExternalPlayer() ? link : await Smart.link(link, String(file?.name || '').split('/').pop());
        } finally {
          Lampa.Loading.stop();
        }

        const playbackConfig = _getPlayerConfig(playUrl, file, object.movie);

        // A season pack can go to the player as a playlist: the chosen episode
        // starts, the rest of the season is one "next" away.
        const mode = playlistMode();
        const external = usesExternalPlayer();
        const hasPack =
          isSeriesContent() && Array.isArray(torrentData?.files) && torrentData.files.length > 1;
        const wantPlaylist = hasPack && mode !== 'off';
        // 029fbef offers the next episode only when nothing follows in the player's list: unknown yet counts as last
        const playlistLast = { value: true };
        const thisName = String(file?.name || '').split('/').pop();
        const noteLast = (list) => {
          if (list.length > 1) playlistLast.value = list[list.length - 1].fname === thisName;
        };

        // An external player receives the list once, inside the launch intent,
        // so it has to be ready before start. Bound the wait.
        if (wantPlaylist && !external) {
          buildPlaylist(torrentData, file, link, 20000)
            .then((list) => {
              // the playing item must carry the url the player was given
              list.forEach((it) => { if (it.fname === String(file?.name || '').split('/').pop()) it.url = playUrl; });
              if (list.length > 1 && Lampa.Player && typeof Lampa.Player.playlist === 'function') {
                Lampa.Player.playlist(list);
                noteLast(list);
              }
            })
            .catch((e) => LOG('Playlist build failed', e?.message || e));
        }

        if (wantPlaylist && external) {
          // Lampa builds DDD's `video_list` extras itself when the config carries
          // a `playlist`: intent.data stays the chosen episode, so the player
          // starts on it and prev/next follow the real order. No server needed.
          const loadingText = (done, total) =>
            translateWithParams('torbox_playlist_progress', { done, total: total || 0 });
          try {
            try {
              Lampa.Loading.start(() => {}, translate('torbox_playlist_preparing'));
            } catch (e) {}
            const list = await buildPlaylist(torrentData, file, link, 12000, (done, total) => {
              try {
                $('.loading-layer .loading-layer__text').text(loadingText(done, total));
              } catch (e) {}
            });
            if (list.length > 1) {
              playbackConfig.playlist = list;
              noteLast(list);
            }
          } catch (e) {
            LOG('Playlist build failed', e?.message || e);
          } finally {
            try {
              Lampa.Loading.stop();
            } catch (e) {}
          }
        }

        // An episode that is a torrent of its own: its release's other episodes go with it as a playlist (inner player)
        if (isSeriesContent() && !external && mode !== 'off' && (torrentData?.files || []).filter((f) => isVideoName(f?.name)).length <= 1) {
          // not waited for: the episode starts at once, the playlist is set when the neighbours are found
          releasePlaylist(torrentData, file, { ...playbackConfig }).then((around) => {
            if (!around || !playbackStarted) return;
            if (typeof Lampa.Player.opened === 'function' && !Lampa.Player.opened()) return;
            // the same playback: another video may have been started while the neighbours were looked for
            const now = typeof Lampa.Player.playdata === 'function' ? Lampa.Player.playdata() : null;
            if (now && now.url !== playbackConfig.url) return;
            Lampa.Player.playlist(around.list);
            playlistLast.value = around.last;
          }).catch((e) => LOG('Release playlist not set', e?.message || e));
        }

        const startResult = playNoAd(playbackConfig);
        playbackStarted = startResult !== false;
        if (playbackStarted) offerNextOnEnd(playbackConfig, playlistLast);
        if (!playbackStarted) {
          throw { type: 'cancel', message: translate('torbox_error_player_cancelled') };
        }

        if (pendingPlayback) pendingPlayback.started = true;



        // Mark watched as early as possible after successful player start.
        // We still also mark on Player.callback; this early mark improves UX robustness.
        let changedAtStart = false;
        try {
          changedAtStart = _markWatched(torrentData.hash || torrentData.id, file.id);
        } catch (e) {
          LOG('Mark watched onStart error', e);
        }
        if (typeof onStart === 'function') onStart({ torrentData, file, changed: changedAtStart });

        Lampa.Player.callback(() => {
          // Lampa calls this in place of its own Controller.toggle('content'): without it the remote stayed in the closed player
          Lampa.Controller.toggle('content');
          if (finished) return;
          finished = true;
          const changed = _markWatched(torrentData.hash || torrentData.id, file.id);
          finalizePendingPlayback();
          if (typeof onSuccess === 'function') onSuccess({ torrentData, file, changed });
        });
      } catch (e) {
        if (!playbackStarted) {
          const reverted = revertPendingPlayback();
          if (reverted && state.view === 'torrents') build();
        }
        if (typeof onFail === 'function') onFail(e);
        if (e?.type !== 'cancel') ErrorHandler.show(e.type || 'error', e);
      } finally {
        if (typeof onFinally === 'function') onFinally({ started: playbackStarted, file, torrentData });
      }
    };

    const updateContinueWatchingPanel = (snapshotParam) => {
      if (state.view !== 'torrents') return;

      const snapshot = snapshotParam ?? loadLastTorrentSnapshot();
      let panel = scroll.body().find('.torbox-watched-item');

      if (snapshot) {
        const info = buildContinueInfo(snapshot);

        if (panel.length) {
          panel.find('.torbox-watched-item__info').text(info);
          panel.data('torboxSnapshot', snapshot);
          panel.data('torboxZone', FocusZones.CONTINUE);
          panel.data('torboxIndex', 0);
          // Panel may be created outside a collection refresh; ensure it's navigable.
          try {
            if (Lampa.Controller && typeof Lampa.Controller.collectionAppend === 'function') {
              Lampa.Controller.collectionAppend(panel);
            }
          } catch {}
        } else {
          const historyItem = Lampa.Template.get('torbox_watched_item', {
            title: translate('torbox_continue_watching'),
            info,
          });
          historyItem
            .data('torboxSnapshot', snapshot)
            .data('torboxZone', FocusZones.CONTINUE)
            .data('torboxIndex', 0);
          historyItem
            .on('hover:focus', (e) => {
              const target = $(e.currentTarget);
              updateFocusMetaFromElement(target);
              scroll.update(target, true);
            })
            .on('hover:enter', (e) => {
              const snap = $(e.currentTarget).data('torboxSnapshot');
              if (snap) onTorrentClick(snap);
            });
          scroll.body().prepend(historyItem);
          try {
            if (Lampa.Controller && typeof Lampa.Controller.collectionAppend === 'function') {
              Lampa.Controller.collectionAppend(historyItem);
            }
          } catch {}
        }
      } else if (panel.length) {
        const panelEl = panel[0];
        panel.remove();
        try {
          if (window.Navigator && typeof Navigator.remove === 'function' && panelEl) {
            Navigator.remove(panelEl);
          }
        } catch {}
        if (focusState.zone === FocusZones.CONTINUE) {
          focusState.zone = null;
          focusState.index = 0;
          lastFocused = null;
        }
      }
    };

    const videoFiles = (files) => {
      const videoExtensions = Store.get('torbox_video_extensions', 'mkv,mp4,avi,ts,m4v,webm')
        .split(',')
        .map((ext) => ext.trim().toLowerCase())
        .filter(Boolean);
      const videoRegex = new RegExp(
        `\\.(${videoExtensions.map((ext) => ext.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})$`,
        'i'
      );
      return (Array.isArray(files) ? files : []).filter((f) => videoRegex.test(f?.name || ''));
    };

    const selectFile = (torrentData) => {
      const vids = videoFiles(torrentData.files);
      if (!vids.length) {
        ErrorHandler.show('validation', { message: translate('torbox_error_no_video_files') });
        return;
      }

      const openFileList = (preferredFile = null) => {
        state.view = 'episodes';
        state.current_torrent_data = torrentData;
        drawEpisodes(torrentData, preferredFile);
      };

      const wantedFile = String(torrentData.__preferredFile || '')
        .split('/')
        .pop()
        .toLowerCase();
      const baseName = (name) =>
        String(name || '')
          .split('/')
          .pop()
          .toLowerCase();

      // Native: an episode (season > 0) plays the file its name carries, else Torrentio's file name, else a single video; a pack
      // with none says so (TorBoxDirect.java:461-462, TorBoxRows.java:482-490); no picking by hand.
      if (state.picked && state.picked.season > 0) {
        const f = PackFiles.episode(vids, state.picked.season, state.picked.episode, wantedFile);
        LOG('selectFile', `S${state.picked.season}E${state.picked.episode}`, 'wanted', wantedFile, 'matched', f?.name || null);
        if (f) return play(torrentData, f);
        ErrorHandler.show('validation', { message: translateWithParams('torbox_no_episode', { s: state.picked.season, e: state.picked.episode }) });
        return;
      }

      // A film: the exact name, then Torrentio's file index, then the biggest video, at once (TorBoxDirect.java:454-461)
      if (!isSeriesContent()) {
        const f = PackFiles.film(vids, torrentData.__fileIdx, String(torrentData.__preferredFile || '').split('/').pop());
        if (f) return play(torrentData, f);
      }

      // Torrentio release names the exact episode file; play it for single-file releases.
      if (wantedFile) {
        const exact = vids.find((file) => baseName(file.name) === wantedFile);
        if (exact) {
          play(torrentData, exact);
          return;
        }
        const idx = Number(torrentData.__fileIdx);
        if (Number.isInteger(idx) && idx >= 0 && vids[idx]) {
          play(torrentData, vids[idx]);
          return;
        }
      }

      const remembered = getRememberedFile(torrentData, vids);
      if (remembered) {
        openFileList(remembered);
        return;
      }

      openFileList();
    };

    const beginPendingPlayback = (hash, snapshot) => {
      const previousSnapshot = loadLastTorrentSnapshot();
      pendingPlayback = {
        hash,
        snapshot: snapshot || null,
        previousSnapshot,
        previousHash: previousSnapshot?.hash || null,
        started: false,
      };
    };

    const revertPendingPlayback = () => {
      if (!pendingPlayback || pendingPlayback.started) return false;
      saveLastTorrentSnapshot(pendingPlayback.previousSnapshot || null);
      updateContinueWatchingPanel(pendingPlayback.previousSnapshot || null);
      state.last_hash = pendingPlayback.previousHash || null;
      pendingPlayback = null;
      return true;
    };

    const finalizePendingPlayback = () => {
      pendingPlayback = null;
    };

    const preparePlaybackState = (source) => {
      if (!source || !source.hash) return null;
      if (pendingPlayback && pendingPlayback.hash === source.hash) return pendingPlayback.snapshot || null;
      const original = state.all_torrents.find((t) => t.hash === source.hash) || source;
      const snapshot = compactTorrentSnapshot(original);
      if (!snapshot) return null;
      beginPendingPlayback(source.hash, snapshot);
      saveLastTorrentSnapshot(snapshot);
      updateContinueWatchingPanel(snapshot);
      if (original?.markAsLastPlayed) setTimeout(() => original.markAsLastPlayed(), 0);
      return snapshot;
    };

    const track = (id, signal) =>
      new Promise((resolve, reject) => {
        let active = true;
        let retries = 0;
        let pollTimer = null;
        const maxRetries = getTrackRetries();
        const intervalMs = getTrackIntervalMs();
        const scheduleNext = () => {
          pollTimer = setTimeout(loop, intervalMs);
        };

        const cancel = () => {
          if (!active) return;
          active = false;
          if (pollTimer) clearTimeout(pollTimer);
          signal.removeEventListener('abort', cancel);
          Lampa.Loading.stop();
          reject({ name: 'AbortError', message: translate('torbox_error_aborted') });
        };
        signal.addEventListener('abort', cancel);

        const loop = async () => {
          if (!active) return;

          if (retries++ > maxRetries) {
            active = false;
            signal.removeEventListener('abort', cancel);
            return reject({ type: 'api', message: translate('torbox_error_torrent_timeout') });
          }

          try {
            const arr = (await Api.myList(id, signal))?.data || [];
            const d = arr[0];
            if (!d) {
              scheduleNext();
              return;
            }

            const phase = Utils.downloadPhase(d);

            if (phase === 'ready') {
              active = false;
              signal.removeEventListener('abort', cancel);
              resolve(d);
              return;
            }

            const loadingText = $('.loading-layer .loading-layer__text');
            if (phase === 'finalizing') {
              // Downloaded but TorBox is still caching/preparing files — a download
              // ETA/speed here is stale (shows nonsense like "24h"), so reassure the
              // user that it is being prepared rather than still downloading.
              loadingText.text(translate('torbox_loading_finalizing'));
            } else {
              const progress = Utils.normalizeProgress(d.progress);
              const speedTxt = Utils.formatBytes(d.download_speed, true);
              const etaTxt = Utils.formatTime(d.eta);
              const seeds = Number(d.seeds) || 0;
              const peers = Number(d.peers) || 0;
              loadingText.text(
                translateWithParams('torbox_loading_progress', {
                  progress: progress.toFixed(2),
                  speed: speedTxt,
                  seeds,
                  peers,
                  eta: etaTxt,
                })
              );
            }
            scheduleNext();
          } catch (e) {
            active = false;
            signal.removeEventListener('abort', cancel);
            reject(e);
          }
        };

        loop();
      });

    const onTorrentClick = async (item) => {
      // Torrentio (with a TorBox key) already returns the final file link:
      // skip add -> track -> file pick and play it right away.
      // For series this URL is often tied to one file of a season pack and
      // cannot be switched to another episode, so use the TorBox flow there.
      const seriesRequest = isSeriesContent() || !!state.picked;
      if (item?.direct_url && !seriesRequest) {
        try {
          if (object.movie?.id) Lampa.Favorite.add('history', object.movie);
        } catch (e) {
          LOG('History save error', e);
        }
        const name = String(item.filename || item.raw_title || '').split('/').pop();
        const directLink = await ensureLiveCdnUrl(item.direct_url);
        const config = _getPlayerConfig(usesExternalPlayer() ? directLink : await Smart.link(directLink, name), { name }, object.movie);
        const started = playNoAd(config);
        if (started === false) {
          ErrorHandler.show('cancel', { message: translate('torbox_error_player_cancelled') });
        }
        return;
      }
      if (item?.direct_url) {
        LOG('Series direct URL skipped, using TorBox flow', item.filename || item.raw_title || '');
      }

      if (!item?.magnet) {
        return ErrorHandler.show('validation', { message: translate('torbox_error_no_magnet') });
      }
      if (!item?.hash || !Utils.isHex40(item.hash)) {
        return ErrorHandler.show('validation', { message: translate('torbox_error_bad_hash') });
      }

      try {
        preparePlaybackState(item);
      } catch (e) {
        LOG('History save error', e);
      }

      const storageKey = `torbox_id_for_hash_${item.hash}`;
      const savedId = Store.get(storageKey, '');

      cancelActiveTorrentFlow();

      const controller = new AbortController();
      const signal = controller.signal;
      activeTorrentController = controller;

      Lampa.Loading.start(() => controller.abort(), translate(!Config.apiKey && TorrServer.base() ? 'torbox_ts_connect' : 'torbox_loading_connect'));

      const finalizeTracker = () => {
        if (activeTorrentController === controller) activeTorrentController = null;
      };

      const processAndOpen = (data, hash) => {
        data.hash = hash;
        // Torrentio already knows which file inside the pack is the episode.
        data.__preferredFile = item.filename || '';
        data.__fileIdx = item.file_idx != null ? item.file_idx : null;
        data.__title = item.raw_title || item.title || '';
        Lampa.Loading.stop();
        finalizeTracker();
        selectFile(data);
      };

      const addThenTrack = (magnet, hash) => {
        $('.loading-layer .loading-layer__text').text(translate('torbox_loading_add'));
        Api.addMagnet(magnet, signal)
          .then((res) => {
            const newId = res?.data?.torrent_id || res?.data?.id;
            if (!newId) throw { type: 'api', message: translate('torbox_error_no_torrent_id') };
            Store.set(storageKey, String(newId));
            LOG('New TorBox ID saved', newId, 'for', hash);
            $('.loading-layer .loading-layer__text').text(translate('torbox_loading_wait'));
            return track(newId, signal);
          })
          .then((data) => processAndOpen(data, hash))
          .catch((err) => {
            Lampa.Loading.stop();
            finalizeTracker();
            if (err?.name !== 'AbortError') ErrorHandler.show(err.type || 'error', err);
          });
      };

      // No TorBox key: Lampa's TorrServer (the Docker image's /ts, or the user's own) gives the file list, and the episode
      // is picked and played as with TorBox, straight away (as the TV app hands DDD the episode's file)
      if (!Config.apiKey && TorrServer.base()) {
        TorrServer.files(item, signal)
          .then((data) => processAndOpen(data, item.hash))
          .catch((err) => {
            Lampa.Loading.stop();
            finalizeTracker();
            if (err?.name !== 'AbortError') ErrorHandler.show(err.type || 'error', err);
          });
        return;
      }

      if (savedId) {
        LOG('Using saved TorBox ID:', savedId);
        $('.loading-layer .loading-layer__text').text(translate('torbox_loading_wait'));
        track(savedId, signal)
          .then((data) => processAndOpen(data, item.hash))
          .catch((err) => {
            // If ID became stale (deleted/expired), re-add magnet and retry
            const stale = err?.type === 'api' || /not\s*found/i.test(err?.message || '');
            if (err?.name !== 'AbortError' && stale) {
              LOG('Stale TorBox ID, re-adding magnet...');
              Store.set(storageKey, '');
              addThenTrack(item.magnet, item.hash);
            } else {
              Lampa.Loading.stop();
              finalizeTracker();
              if (err?.name !== 'AbortError') ErrorHandler.show(err.type || 'error', err);
            }
          });
      } else {
        LOG('No saved TorBox ID. Adding...');
        addThenTrack(item.magnet, item.hash);
      }
    };

    // ───────────────────────────── Search/Build pipeline ─────────────────────────────
    // n: rows shown (null while loading); «title · S1 E2 · 12 found · Seeders»
    const updateHead = (n) => {
      const m = object.movie || {};
      const pick = state.picked || (Number(m.season_number) > 0 ? { season: m.season_number, episode: m.episode_number } : null);
      const parts = [(pick ? m.name || m.title : m.title || m.name) || ''];
      if (pick) parts[0] += ` · ${translate('torbox_season_short')}${pick.season} ${translate('torbox_episode_short')}${pick.episode}${state.picked && state.picked.title ? ` «${state.picked.title}»` : ''}`;
      if (state.search_query) parts.push(`${translate('torbox_search_query')}: ${state.search_query}`);
      if (n != null) {
        const total = state.all_torrents.length;
        parts.push(
          (n === total ? translate('torbox_n_found') : translate('torbox_n_of')).replace('{n}', n).replace('{total}', total)
        );
        const sort = sortVariants.find((x) => x.key === state.sort) || sortVariants[0];
        parts.push(translate(sort.labelKey));
      }
      headBox.find('.torbox-head__title').text(translate('torbox_sources_title'));
      headBox.find('.torbox-head__sub').text(parts.filter(Boolean).join(' · '));
    };

    const build = () => {
      buildFilter();
      // Ensure filter is visible (in case we came back from episodes view)
      if (filter && typeof filter.render === 'function') filter.render().show();
      headBox.show();
      if (cachedToggleBtn) updateCachedToggleVisual();
      const filtered = applyFiltersSort();
      updateHead(filtered.length);
      if (Config.debug) {
        const snapshotRaw = Store.get(lastTorrentStorageKey(), '') || '';
        LOG('TorBox render stats', {
          total: state.all_torrents.length,
          filtered: filtered.length,
          cachedOnly: state.show_only_cached,
          snapshotBytes: snapshotRaw.length,
          rawCache: rawTorrentByHash.size,
        });
      }
      draw(filtered);
      updateDebugOverlay(lastFocused ? $(lastFocused) : null);
    };

    const Modules = Object.freeze({
      utils: {
        sanitizeExtensions,
        setVideoExtensions,
        getVideoExtensions,
        generateSearchCombinations,
      },
      state: {
        setTrackRetries,
        getTrackRetries,
        setTrackIntervalMs,
        getTrackIntervalMs,
      },
      cache: {
        storeRawTorrent,
        getRawTorrentByHash,
      },
      ui: {
        focusFirstListItem,
        formatRefineTags,
        updateContinueWatchingPanel,
      },
      diagnostics: {
        buildReport: buildDiagnosticsReport,
      },
    });

    this.modules = Modules;

    // A cached release's file list is known: the same check as on opening it. Else only what its name admits
    const lacksPicked = (t) => {
      if (!state.picked || !(state.picked.season > 0)) return false;
      if (t.cached_files) {
        return !PackFiles.episode(videoFiles(t.cached_files), state.picked.season, state.picked.episode, String(t.filename || '').split('/').pop());
      }
      // Torrentio has already named the file of this episode inside the release, whatever its numbering
      if (t.filename || t.file_idx != null) return false;
      return PackFiles.lacksEpisode(t.raw_title || t.title, Number(state.picked.episode));
    };

    const applyFiltersSort = () => {
      const prefs = readPreferenceState();
      const excludedTrackersSet = new Set(
        (prefs.excludedTrackers || []).map((item) => String(item || '').toLowerCase())
      );
      const qualityRank = new Map((prefs.qualityOrder || []).map((quality, idx) => [quality, idx]));
      const audioRank = new Map((prefs.audioLangs || []).map((lang, idx) => [lang, idx]));
      const codecRank = new Map((prefs.videoCodecs || []).map((codec, idx) => [codec, idx]));

      const preferenceScore = (torrent) => {
        const quality = String(torrent?.quality || '').toUpperCase();
        const qualityScore = qualityRank.has(quality) ? qualityRank.get(quality) : qualityRank.size + 1;

        const langs = Array.isArray(torrent?.audio_langs)
          ? torrent.audio_langs.map((lang) => String(lang || '').toUpperCase())
          : [];
        const audioScore = langs.length
          ? langs.reduce((best, lang) => Math.min(best, audioRank.has(lang) ? audioRank.get(lang) : audioRank.size + 1), audioRank.size + 1)
          : audioRank.size + 1;

        const codec = String(torrent?.video_codec || '').toUpperCase();
        const codecScore = codecRank.has(codec) ? codecRank.get(codec) : codecRank.size + 1;

        return qualityScore * 100 + audioScore * 10 + codecScore;
      };

      // Apply filters
      const rules = [
        (t) => !state.show_only_cached || !!t.cached,
        (t) => !lacksPicked(t),
        // no TorBox key: TorrServer downloads from the swarm, and a torrent nobody seeds (a debrid cache's row) never starts
        (t) => !!Config.apiKey || !TorrServer.base() || !t.no_seeders,
        (t) => !isTrackerExcluded(t.trackers, excludedTrackersSet),
        (t) => state.filters.quality === 'all' || t.quality === state.filters.quality,
        (t) => state.filters.video_type === 'all' || t.video_type === state.filters.video_type,
        (t) => state.filters.translation === 'all' || (Array.isArray(t.voices) && t.voices.includes(state.filters.translation)),
        (t) => state.filters.lang === 'all' || (Array.isArray(t.audio_langs) && t.audio_langs.includes(state.filters.lang)),
        (t) => state.filters.video_codec === 'all' || (t.video_codec && t.video_codec.toUpperCase() === state.filters.video_codec.toUpperCase()),
        (t) => state.filters.audio_codec === 'all' || (Array.isArray(t.audio_codecs) && t.audio_codecs.includes(state.filters.audio_codec.toUpperCase())),
        (t) => state.filters.tracker === 'all' || (Array.isArray(t.trackers) && t.trackers.includes(state.filters.tracker)),
      ];

      let list = state.all_torrents.filter((t) => rules.every((fn) => fn(t)));

      // Stable sort by index when equal
      const sort = sortVariants.find((s) => s.key === state.sort) || sortVariants[0];
      list = list
        .map((x, i) => ({ x, i }))
        .sort((A, B) => {
          const a = A.x[sort.field] ?? 0;
          const b = B.x[sort.field] ?? 0;
          if (a < b) return -1;
          if (a > b) return 1;

          const prefA = preferenceScore(A.x);
          const prefB = preferenceScore(B.x);
          if (prefA !== prefB) return prefA - prefB;

          return A.i - B.i; // stable
        })
        .map((q) => q.x);

      if (sort.reverse) list.reverse();

      // strictly by the chosen field, quality rank, then the list's own order (SourceFilter.java:184-199)

      // Guard: cap number of rendered items (performance on low-end)
      if (list.length > CONST.MAX_DRAW_ITEMS) list = list.slice(0, CONST.MAX_DRAW_ITEMS);

      return list;
    };

    const draw = (items) => {
      lastFocused = null;
      focusState.zone = null;
      focusState.index = 0;
      scroll.clear();

      // Playback progress (Lampa internal storage may be object or JSON string)
      let viewDataForMovie = null;
      try {
        const viewRaw = Lampa.Storage.get('view', '{}');
        const viewObj = typeof viewRaw === 'string' ? JSON.parse(viewRaw) : viewRaw;
        viewDataForMovie = viewObj?.[object.movie?.id];
      } catch {
        viewDataForMovie = null;
      }

      if (state.picked && seriesInfo()) {
        const label =
          `${translate('torbox_season')} ${state.picked.season} · ` +
          `${translate('torbox_episode')} ${state.picked.episode}` +
          (state.picked.title ? ` — ${Utils.escapeHtml(state.picked.title)}` : '');
        scroll.append($(`<div class="torbox-ep-current">${label}</div>`));
      }

      if (!Array.isArray(items) || !items.length) {
        return empty(translate('torbox_empty_filters'));
      }

      // Last played hash marker
      const lastSnapshot = loadLastTorrentSnapshot();
      let lastHash = lastSnapshot?.hash || null;

      items.forEach((data, idx) => {
        const lastPlayedIcon =
          lastHash && data.hash === lastHash
            ? `<span class="torbox-item__last-played-icon"><svg viewBox="0 0 24 24"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 14.5V7.5l5.25 3.5L11 16.5z" fill="currentColor"></path></svg></span>`
            : '';

        const item = Lampa.Template.get('torbox_item', {
          ...data,
          // a tinted glyph, not an emoji: green ⚡ cached, gray ☁ not (LampaX's source row)
          icon: `<span class="torbox-item__icon torbox-item__icon--${data.cached ? 'on' : 'off'}">${data.cached ? '⚡\uFE0E' : '<svg viewBox="0 0 24 24" width="1em" height="1em"><path fill="currentColor" d="M19.4 10a7 7 0 0 0-13.3-1.5A5.5 5.5 0 0 0 6.5 19.5h12a4.8 4.8 0 0 0 .9-9.5z"/></svg>'}</span>`,
          last_played_icon: lastPlayedIcon,
        });

        item.data('torboxZone', FocusZones.LIST).data('torboxIndex', idx);

        // Playback progress (if present)
        if (viewDataForMovie && viewDataForMovie.total > 0 && viewDataForMovie.time >= 0) {
          const percent = Math.round((viewDataForMovie.time / viewDataForMovie.total) * 100);
          item.append(
            `<div class="torbox-item__progress"><div style="width:${Utils.clamp(percent, 0, 100)}%"></div></div>`
          );

          const timeWidget = Lampa.Template.get('player_time', {
            time: Lampa.Utils.secondsToTime(viewDataForMovie.time),
            left: Lampa.Utils.secondsToTime(viewDataForMovie.total - viewDataForMovie.time),
          });
          item.find('.torbox-item__main-info').after(timeWidget);
        }

        // Method used by "onTorrentClick" to mark the last played visually and persistently
        data.markAsLastPlayed = () => {
          scroll.render().find('.torbox-item__last-played-icon').remove();
          const titleEl = item.find('.torbox-item__title');
          if (titleEl.length && !titleEl.find('.torbox-item__last-played-icon').length) {
            titleEl.prepend(
              `<span class="torbox-item__last-played-icon"><svg viewBox="0 0 24 24"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 14.5V7.5l5.25 3.5L11 16.5z" fill="currentColor"></path></svg></span>`
            );
          }
          const snapshot = compactTorrentSnapshot(data);
          saveLastTorrentSnapshot(snapshot);
          updateContinueWatchingPanel(snapshot);
        };

        item
          .on('hover:focus', (e) => {
            const target = $(e.currentTarget);
            target.data('torboxIndex', idx);
            updateFocusMetaFromElement(target);
            scroll.update(target, true);
            state.last_hash = data.hash;
          })
          .on('hover:enter', () => onTorrentClick(data))
          .on('hover:long', () => {
            Lampa.Select.show({
              title: translate('torbox_actions_title'),
              items: [{ title: translate('torbox_actions_copy_magnet') }],
              onSelect: () => {
                Lampa.Utils.copyTextToClipboard(data.magnet, () =>
                  Lampa.Noty.show(translate('torbox_actions_copied'))
                );
                Lampa.Controller.toggle('content');
              },
              onBack: () => Lampa.Controller.toggle('content'),
            });
          });

        scroll.append(item);
      });

      Lampa.Controller.enable('content');

      updateContinueWatchingPanel(lastSnapshot);

      if (state.last_hash) {
        const saved = scroll.render().find(`[data-hash="${state.last_hash}"]`).first();
        if (saved.length && focusElement(saved)) return;
      }

      focusFirstListItem();
    };

    const empty = (msg) => {
      scroll.clear();
      const el = Lampa.Template.get('torbox_empty', {
        message: Utils.escapeHtml(msg || translate('torbox_empty_list')),
      });
      el
        .addClass('selector')
        .data('torboxZone', FocusZones.EMPTY)
        .data('torboxIndex', 0)
        .on('hover:focus', (e) => {
          const target = $(e.currentTarget);
          updateFocusMetaFromElement(target);
          scroll.update(target, true);
        })
        .on('hover:enter', () =>
          Lampa.Noty.show(translate('torbox_no_results_prompt'))
        );
      scroll.append(el);
      Lampa.Controller.enable('content');
      updateDebugOverlay(el);
    };

    const reset = () => {
      lastFocused = null;
      scroll.clear();
      scroll.reset();
    };

    const generateKeyForMovie = (customTitle, pick = null) => {
      if (customTitle) return `torbox_custom_search_${customTitle}`;
      const mid = object.movie?.id || object.movie?.imdb_id || 'unknown';
      // The episode picked in our own UI lives in `pick`, not in object.movie.
      // Keying on object.movie alone gave every episode the same cache entry,
      // so E1 replayed E2's list (and its Torrentio links).
      const season = pick
        ? Number(pick.season) || 0
        : Number(object.movie?.season_number || object.movie?.season || 0) || 0;
      const episode = pick
        ? Number(pick.episode) || 0
        : Number(object.movie?.episode_number || object.movie?.episode || 0) || 0;
      const tag = season || episode ? `_s${season}_e${episode}` : '';
      return `torbox_hybrid_${mid}${tag}`;
    };

    const buildFilter = () => {
      const buildOne = (key, titleKey, arrays) => {
        const uni = [...new Set(arrays.flat().filter(Boolean).map((x) => String(x)))].sort((a, b) =>
          a.toUpperCase().localeCompare(b.toUpperCase())
        );
        const items = [
          {
            title: translate('torbox_filter_all'),
            value: 'all',
            selected: state.filters[key] === 'all',
          },
          ...uni.map((v) => ({
            title: Utils.escapeHtml(voiceLabel(v).toUpperCase()),
            value: v,
            selected: state.filters[key] === v,
          })),
        ];
        const subRaw = state.filters[key] === 'all' ? translate('torbox_filter_all') : state.filters[key].toUpperCase();
        const sub = Utils.escapeHtml(subRaw);
        return { title: translate(titleKey), subtitle: sub, items, stype: key };
      };

      const baseItems = [
        // no «Refine search» row: native leaves it out, Torrentio is asked by IMDb id (SourcesScreen.java:325-334)
        buildOne('quality', 'torbox_filter_quality', state.all_torrents.map((t) => t.quality)),
        buildOne('video_type', 'torbox_filter_video_type', state.all_torrents.map((t) => t.video_type)),
        buildOne('translation', 'torbox_filter_translation', state.all_torrents.map((t) => t.voices || [])),
        buildOne('lang', 'torbox_filter_audio_lang', state.all_torrents.map((t) => t.audio_langs || [])),
        buildOne('video_codec', 'torbox_filter_video_codec', state.all_torrents.map((t) => (t.video_codec ? [t.video_codec] : []))),
        buildOne('audio_codec', 'torbox_filter_audio_codec', state.all_torrents.map((t) => t.audio_codecs || [])),
        buildOne('tracker', 'torbox_filter_tracker', state.all_torrents.map((t) => t.trackers || [])),
        { title: translate('torbox_filter_reset'), reset: true },
        { title: translate('torbox_filter_refresh'), refresh: true },
      ];

      filter.set('filter', baseItems);
      filter.render().find('.filter--filter span').text(translate('torbox_filter_title'));
      filter
        .render()
        .find('.filter--search input')
        .attr('placeholder', state.search_query || object.movie.title || object.movie.name);

      const chosen = baseItems
        .filter((f) => f.stype && state.filters[f.stype] !== 'all')
        .map((f) => Utils.escapeHtml(`${f.title}: ${state.filters[f.stype]}`));
      filter.chosen('filter', chosen);

      const sorts = sortVariants.map((s) => ({
        key: s.key,
        title: translate(s.labelKey),
        field: s.field,
        reverse: s.reverse,
        selected: s.key === state.sort,
      }));
      filter.set('sort', sorts);
      filter.render().find('.filter--sort span').text(translate('torbox_sort_title'));

      // Ensure cachedToggleBtn is present and bound
      if (cachedToggleBtn && !filter.render().find('.torbox-cached-toggle').length) {
        filter.render().find('.filter--sort').before(cachedToggleBtn);
      }

      refreshFilterFocusBinding();
    };

    const seriesInfo = () => {
      const m = object.movie || {};
      const isSeries =
        m.media_type === 'tv' ||
        !!m.first_air_date ||
        !!m.number_of_seasons ||
        (Array.isArray(m.seasons) && m.seasons.length > 0);
      if (!isSeries) return null;

      const seasons = Array.isArray(m.seasons) && m.seasons.length
        ? m.seasons
            .map((s) => ({
              season: Number(s.season_number ?? s.season) || 0,
              episodes: Number(s.episode_count ?? s.episodes) || 0
            }))
            .filter((s) => s.season > 0)
        : Array.from({ length: Number(m.number_of_seasons) || 1 }, (_, i) => ({
            season: i + 1,
            episodes: Number(m.number_of_episodes) || 0
          }));

      return { seasons };
    };

    const lastEpisodeKey = () =>
      `torbox_last_episode_${object.movie?.imdb_id || object.movie?.id || 'unknown'}`;

    const saveLastEpisode = (pick) => {
      try {
        Store.set(
          lastEpisodeKey(),
          JSON.stringify({ season: pick.season, episode: pick.episode, title: pick.title || '' })
        );
      } catch {}
    };

    const lastWatchedEpisode = () => {
      try {
        const v = JSON.parse(Store.get(lastEpisodeKey(), 'null'));
        return v && v.season && v.episode ? v : null;
      } catch {
        return null;
      }
    };

    const bindPickerFocus = (item) =>
      item.on('hover:focus', (e) => {
        const el = $(e.currentTarget);
        if (typeof scroll.update === 'function') scroll.update(el, true);
      });

    const makeBackItem = (label, onEnter) => {
      const item = $(
        `<div class="torbox-item selector torbox-back-item"><span class="torbox-back-item__icon">‹</span> ${Utils.escapeHtml(
          label
        )}</div>`
      );
      item.on('hover:enter', onEnter);
      bindPickerFocus(item);
      return item;
    };

    const renderSeasonList = (seasons, onPick, focusSeason) => {
      scroll.clear();
      state.view = 'picker';
      state.pickerLevel = 'seasons';
      hideBar();

      const current = focusSeason || (state.picked && state.picked.season);
      let focusTarget = null;

      seasons.forEach((block) => {
        const item = $(`
          <div class="torbox-item selector torbox-season-item">
            <div class="torbox-ep-body">
              <div class="torbox-item__title">${translate('torbox_season')} ${block.season}</div>
              <div class="torbox-ep-sub">${block.episodes.length} ${translate('torbox_episodes_short')}</div>
            </div>
          </div>`);
        item.on('hover:enter', () => onPick(block));
        bindPickerFocus(item);
        scroll.append(item);
        if (current === block.season && !focusTarget) focusTarget = item;
      });

      Lampa.Controller.toggle('content');
      if (focusTarget && focusElement(focusTarget)) return;
      focusFirstListItem();
    };

    const renderEpisodeList = (seasons, block, onPick) => {
      scroll.clear();
      state.view = 'picker';
      state.pickerLevel = 'episodes';
      hideBar();

      scroll.append(
        makeBackItem(translate('torbox_back_to_seasons'), () =>
          renderSeasonList(seasons, (b) => renderEpisodeList(seasons, b, onPick), block.season)
        )
      );

      const last = lastWatchedEpisode();
      let focusTarget = null;

      block.episodes.forEach((ep) => {
        const isLast = last && last.season === ep.season && last.episode === ep.episode;
        const code = `S${String(ep.season).padStart(2, '0')}E${String(ep.episode).padStart(2, '0')}`;
        const name = ep.title ? ` · ${Utils.escapeHtml(ep.title)}` : '';
        const badge = isLast
          ? `<span class="torbox-ep-continue">${translate('torbox_continue')}</span>`
          : '';
        const date = (ep.released || '').slice(0, 10);

        const item = $(`
          <div class="torbox-item selector torbox-ep-item">
            <div class="torbox-ep-thumb">${
              ep.thumb
                ? `<img src="${ep.thumb}" loading="lazy" alt="">`
                : '<span class="torbox-ep-thumb__empty"></span>'
            }</div>
            <div class="torbox-ep-body">
              <div class="torbox-item__title">${Utils.escapeHtml(code)}${name}${badge}</div>
              <div class="torbox-ep-sub">${Utils.escapeHtml(date)}</div>
            </div>
          </div>`);

        item.on('hover:enter', () =>
          onPick({ season: ep.season, episode: ep.episode, title: ep.title || '' })
        );
        bindPickerFocus(item);
        scroll.append(item);
        if (isLast && !focusTarget) focusTarget = item;
      });

      Lampa.Controller.toggle('content');
      if (focusTarget && focusElement(focusTarget)) return;
      focusFirstListItem();
    };

    const openEpisodePicker = (onPick, preferSeason) => {
      const imdb = String(object.movie?.imdb_id || '').trim();
      state.view = 'picker';
      hideBar();
      empty(translate('torbox_episodes_loading'));

      const fallback = () => {
        const info = seriesInfo();
        const seasons =
          info && info.seasons.length
            ? info.seasons.map((s) => ({
                season: s.season,
                episodes: Array.from({ length: s.episodes || 24 }, (_, i) => ({
                  season: s.season,
                  episode: i + 1,
                  title: '',
                  thumb: '',
                  released: ''
                }))
              }))
            : [];
        if (!seasons.length) return onPick({ season: 1, episode: 1 });
        if (preferSeason) {
          const block = seasons.find((x) => x.season === preferSeason) || seasons[0];
          return renderEpisodeList(seasons, block, onPick);
        }
        renderSeasonList(seasons, (block) => renderEpisodeList(seasons, block, onPick));
      };

      if (!/^tt\d+$/.test(imdb)) return fallback();

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12000);

      fetch(`https://v3-cinemeta.strem.io/meta/series/${imdb}.json`, {
        signal: controller.signal,
        cache: 'no-store'
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((json) => {
          clearTimeout(timer);
          const videos = json && json.meta && json.meta.videos;
          if (!Array.isArray(videos) || !videos.length) return fallback();

          const bySeason = new Map();
          videos.forEach((v) => {
            const season = Number(v.season) || 0;
            const episode = Number(v.number) || 0;
            if (!season || !episode) return;
            if (!bySeason.has(season)) bySeason.set(season, []);
            bySeason.get(season).push({
              season,
              episode,
              title: v.name || '',
              thumb: v.thumbnail || '',
              released: v.released || ''
            });
          });

          const seasons = [...bySeason.entries()]
            .sort((a, b) => a[0] - b[0])
            .map(([, episodes]) => ({
              season: episodes[0].season,
              episodes: episodes.sort((a, b) => a.episode - b.episode)
            }));

          if (preferSeason) {
            const block = seasons.find((x) => x.season === preferSeason) || seasons[0];
            return renderEpisodeList(seasons, block, onPick);
          }
          renderSeasonList(seasons, (block) => renderEpisodeList(seasons, block, onPick));
        })
        .catch(() => {
          clearTimeout(timer);
          fallback();
        });
    };

    // Reopen the picker on the season of the episode in use.
    const showEpisodesForCurrent = () => {
      const season = (state.picked && state.picked.season) || 1;
      openEpisodePicker((pick) => search(false, null, pick), season);
    };

    // LampaX ▶ Play with Play picks on «Best cached» (FilmPage.pickSource): the card's button opened this screen to start the
    // biggest cached release in the preferred audio languages at once; none: the list stays, with a line saying why
    const playBestOnce = () => {
      if (!object.autoplay) return;
      object.autoplay = false;
      const explicit = getPreferredAudioLangs();
      let ui = '';
      try { ui = Lampa.Storage.field('language'); } catch (e) {}
      // set by the user: as native (any size); not set: the interface language's, and no 40 GiB+ remux on a TV
      const rows = state.all_torrents.filter((t) => !lacksPicked(t));
      const best = explicit.length ? Picks.best(rows, explicit) : Picks.best(rows, Picks.defaultLangs(ui), 43e9, true);
      if (best) {
        LOG('Play picks: best cached', best.hash, best.size);
        onTorrentClick(best);
      } else {
        Lampa.Noty.show(translateWithParams('torbox_play_none', { langs: (explicit.length ? explicit : Picks.defaultLangs(ui)).join(', ') }));
      }
    };

    // Torrentio's and Comet's part of the list asked last for this card and episode: a Search by another text asks only the parsers
    const keptTios = new Map();
    const keptTio = (key) => {
      if (!keptTios.has(key)) keptTios.set(key, {});
      return keptTios.get(key);
    };

    const search = (force = false, customTitle = null, episodePick = null) => {
      state.view = 'torrents';
      cancelActiveTorrentFlow();
      abort.abort();
      abort = new AbortController();
      const signal = abort.signal;
      DebugTelemetry.parserAttempts = [];
      DebugTelemetry.selectedParser = null;
      DebugTelemetry.torrentio = null;

      this.activity.loader(true);
      reset();
      state.search_query = customTitle;

      const baseMovie = customTitle
        ? { ...object.movie, title: customTitle, original_title: customTitle, year: '' }
        : object.movie;

      // Prefer an explicit pick, then the episode Lampa passes, then the last
      // one we played. Only ask when nothing is known.
      let pick = episodePick;
      if (!customTitle && !pick) {
        const m = object.movie || {};
        pick = cardPick(m) || lastWatchedEpisode();
      }

      const movieForSearch = pick
        ? { ...baseMovie, season_number: pick.season, episode_number: pick.episode }
        : baseMovie;

      // A different episode must not inherit the previous selection/highlight.
      const episodeChanged =
        !!pick &&
        (!state.picked ||
          state.picked.season !== pick.season ||
          state.picked.episode !== pick.episode);

      if (pick) {
        state.picked = pick;
        saveLastEpisode(pick);
      }
      if (episodeChanged) state.last_hash = null;

      // the Search sheet's choice for this card (a typed title of the filter's magnifier is its own search)
      const asked = customTitle ? '' : askedFor(object.movie);
      const searchKey = generateKeyForMovie(customTitle, pick);
      const cacheKey = asked ? `${searchKey}|pq|${asked}` : searchKey;
      const cached = !force && Cache.get(cacheKey);
      if (cached) {
        state.all_torrents = cached;
        LOG('Loaded from RAM cache:', state.all_torrents.length);
        build();
        playBestOnce();
        this.activity.loader(false);
        return;
      }

      // Nothing known: ask for season and episode before searching.
      if (!customTitle && !pick && seriesInfo()) {
        this.activity.loader(false);
        empty(translate('torbox_pick_episode_hint'));
        openEpisodePicker((chosen) => search(force, null, chosen));
        return;
      }

      empty(
        customTitle
          ? translateWithParams('torbox_search_custom', { query: Utils.escapeHtml(customTitle) })
          : translate('torbox_search_fetching')
      );

      Api.searchPublicTrackers(movieForSearch, signal, { asked, kept: keptTio(searchKey) })
        .then((parserPayload) => {
          if (signal.aborted) return;
          const mapByHash = parserPayload?.entriesByHash;
          if (!(mapByHash instanceof Map) || !mapByHash.size) {
            return empty(translate('torbox_search_parser_empty'));
          }

          const hashes = Array.from(mapByHash.keys());
          empty(translateWithParams('torbox_check_cache_progress', { count: hashes.length }));

          return Api.checkCached(hashes, signal, !!(state.picked && state.picked.season > 0)).then((cachedMap) => ({ mapByHash, cachedMap }));
        })
        .then((payload) => {
          if (!payload || signal.aborted) return;

          const cachedEntries = Object.entries(payload.cachedMap || {});
          const cachedSet = new Set(
            cachedEntries
              .filter(([, flag]) => isCachedFlagTrue(flag))
              .map(([h]) => h.toLowerCase())
          );
          const list = [];

          payload.mapByHash.forEach((raw, hex) => {
            list.push(toViewItem(raw, hex, cachedSet, (payload.cachedMap || {})[hex]));
          });

          Cache.set(cacheKey, list);
          state.all_torrents = list;
          build();
          playBestOnce();
        })
        .catch((err) => {
          if (!signal.aborted) {
            empty(err?.message || translate('torbox_generic_error'));
            ErrorHandler.show(err?.type || 'error', err);
          }
        })
        .finally(() => {
          this.activity.loader(false);
        });
    };

    // ───────────────────────────── Lifecycle & Controller ─────────────────────────────
    this.create = function () {
      this.activity.loader(false);
      scroll.body().addClass('torbox-list-container');
      updateHead(null);
      files.appendFiles(scroll.render());
      files.render().addClass('torbox-screen');
      files.appendHead(headBox);
      files.appendHead(filter.render());
      scroll.minus(files.render().find('.explorer__files-head'));
      return this.render();
    };

    this.render = function () {
      return files.render();
    };

    this.initialize = function () {
      Lampa.Controller.add('content', {
        toggle: () => {
          if (isTorrentsView()) {
            Lampa.Controller.collectionSet(filter.render(), scroll.render());
          } else {
            // Episodes view: filter is hidden, keep navigation only within file list.
            Lampa.Controller.collectionSet(scroll.render());
          }
          Lampa.Controller.collectionFocus(lastFocused || false, scroll.render());
          ensureFocusExists();
        },
        up: () => handleDirectionalNavigation('up'),
        down: () => handleDirectionalNavigation('down'),
        left: () => handleDirectionalNavigation('left'),
        right: () => handleDirectionalNavigation('right'),
        back: this.back.bind(this),
      });

      Lampa.Controller.toggle('content');

      // Filter events
      filter.onSelect = (type, a, b) => {
        Lampa.Select.close();
        if (type === 'sort') {
          state.sort = a.key;
          Store.set('torbox_sort_method', a.key);
        } else if (type === 'filter') {
          if (a.refresh) return search(true);
          if (a.reset) state.filters = JSON.parse(JSON.stringify(defaultFilters));
          else if (a.stype) state.filters[a.stype] = b.value;
          Store.set('torbox_filters_v2', JSON.stringify(state.filters));
        }
        state.last_hash = null; // reset focus
        build();
        Lampa.Controller.toggle('content');
      };
      filter.onBack = () => Lampa.Controller.toggle('content');
      filter.onSearch = (v) => search(true, v);
      if (filter.addButtonBack) filter.addButtonBack();

      // Cached-only toggle button
      const toggleMarkup = `
        <span class="torbox-cached-toggle__icon">☁️</span>
        <div class="torbox-cached-toggle__label"></div>
      `;
      cachedToggleBtn = $(
        `<div class="simple-button simple-button--filter selector torbox-cached-toggle" role="button" aria-pressed="false">${toggleMarkup}</div>`
      );
      cachedToggleBtn.on('hover:enter', () => {
          state.show_only_cached = !state.show_only_cached;
          Store.set('torbox_show_only_cached', state.show_only_cached ? '1' : '0');
          build();
          cachedToggleBtn.removeClass('focus');
          lastFocused = null;
          focusState.zone = null;
          focusState.index = 0;
        });
      filter.render().find('.filter--sort').before(cachedToggleBtn);
      updateCachedToggleVisual();

      // LampaX 6e41928: the way back to the online sources for the same card and episode (online_mod's «Где смотреть»);
      // it opens over this list, so Back returns here.
      if (typeof Lampa.Component.get === 'function' && Lampa.Component.get('online_mod_variants')) {
        const balancerBtn = $(
          `<div class="simple-button simple-button--filter selector torbox-balancer" role="button"><span>${Utils.escapeHtml(translate('torbox_all_sources'))}</span></div>`
        );
        balancerBtn.on('hover:enter', () => {
          const movie = object.movie || {};
          const act = { url: '', title: movie.title || movie.name || '', component: 'online_mod_variants', card: movie, name: '', page: 1 };
          if (seriesInfo() && state.picked) act.pin = { season: state.picked.season, episode: state.picked.episode };
          Lampa.Activity.push(act);
        });
        filter.render().find('.filter--sort').before(balancerBtn);
      }

      // LampaX 910f22d, 0902aac: «Поиск»: what the parsers are asked by, and «Открытые парсеры»
      const searchBtn = $(
        `<div class="simple-button simple-button--filter selector torbox-search" role="button"><span>${Utils.escapeHtml(translate('torbox_search_button'))}</span></div>`
      );
      // LampaX SourcesScreen.openSearch: the card's Kinopoisk id is looked up once (KpId.resolve) before the sheet shows,
      // so its «Кинопоиск» row is there; found or not, the sheet opens
      searchBtn.on('hover:enter', () => {
        const movie = object.movie || {};
        if (kpOf(movie) || typeof window.online_mod_kp_resolve !== 'function') return openSearchSheet();
        let shown = false;
        const show = () => { if (!shown) { shown = true; openSearchSheet(); } };
        setTimeout(show, 5000); // a slow Kinopoisk API never holds the sheet back for long
        window.online_mod_kp_resolve(movie, show);
      });
      filter.render().find('.filter--sort').after(searchBtn);

      // LampaX's order: Filter, Sort, Search, then the plugin's own (the parsers' search, cached only, all sources)
      const bar = filter.render();
      const sortBtn = bar.find('.filter--sort');
      // one «Поиск» as LampaX (SourcesScreen: Filter, Sort, Search): its sheet's «Свой запрос…» is what Lampa's own search box did
      bar.find('.filter--search').remove();
      sortBtn.parent().append(bar.find('.filter--filter'), sortBtn, bar.find('.torbox-search'), bar.find('.torbox-cached-toggle'), bar.find('.torbox-balancer'));

      empty(translate('torbox_loading_initial'));
      search();
    };

    // The Search sheet: «Открытые парсеры», Auto (IMDb, then the names; a CIS title with a Kinopoisk id asks kp<id> first) and a
    // row per text the card has, each the very text sent; a choice asks the parsers by it alone, even with them off, and keeps
    // Torrentio's part of the list (LampaX SourcesScreen.searchSheet).
    const openSearchSheet = () => {
      const movie = object.movie || {};
      const now = askedFor(movie);
      const kp = kpOf(movie);
      const year = String(movie.release_date || movie.first_air_date || movie.year || '').slice(0, 4);
      const offered = Picks.offered(movie.imdb_id, kp, movie.title || movie.name, movie.original_title || movie.original_name, year);
      const parsersOn = Store.get('torbox_parsers', 'off') === 'on';
      const kpFirst = Picks.autoOrder(movie.imdb_id, kp, Picks.cis(movie.origin_country, movie.original_language))[0] === 'kp';
      const label = { imdb: 'IMDb', kp: translate('torbox_search_kp'), title: translate('torbox_search_title'), original: translate('torbox_search_title') };
      const custom = !!now && !offered.some((o) => o.query === now);
      const items = [
        { title: translate('torbox_search_open_parsers'), subtitle: translate('torbox_search_parsers_desc'), selected: parsersOn, parsers: true },
        { title: translate('torbox_search_auto'), subtitle: translate(kpFirst ? 'torbox_search_default_kp' : 'torbox_search_default'), selected: !now, query: '' },
        ...offered.map((o) => ({ title: `${label[o.kind]}: ${o.query}`, selected: o.query === now, query: o.query })),
        { title: translate('torbox_search_own'), subtitle: custom ? now : '', selected: custom, custom: true },
      ];
      const ask = (query) => {
        if (query) ASKED.set(askedKey(movie), query);
        else ASKED.delete(askedKey(movie));
        search(true);
        Lampa.Controller.toggle('content');
      };
      Lampa.Select.show({
        title: translate('torbox_search_title_sheet'),
        items,
        onBack: () => Lampa.Controller.toggle('content'),
        onSelect: (a) => {
          if (a.parsers) {
            Store.set('torbox_parsers', parsersOn ? 'off' : 'on');
            return ask(now);
          }
          if (!a.custom) return ask(a.query);
          Lampa.Controller.toggle('content');
          Lampa.Input.edit({ free: true, title: translate('torbox_search_own'), nosave: true, value: now }, (v) => {
            const q = String(v || '').trim();
            q ? ask(q) : Lampa.Controller.toggle('content');
          });
        },
      });
    };

    this.start = function () {
      if (Lampa.Activity.active().activity !== this.activity) return;
      Lampa.Background.immediately(Lampa.Utils.cardImgBackgroundBlur(object.movie));
      if (!initialized) {
        initialized = true;
        this.initialize();
        return;
      }
      // Re-entering a series: ask for the episode again instead of showing the
      // torrent list left over from the previous visit.
      if (seriesInfo()) {
        search();
        Lampa.Controller.toggle('content');
        return;
      }
      build();
      Lampa.Controller.toggle('content');
    };

    this.back = function () {
      // 1. File list -> torrents
      if (state.view === 'episodes') {
        state.view = 'torrents';
        filter.render().show();
        revertPendingPlayback();
        build();
        return;
      }
      // 2. Picker -> episodes -> seasons -> out
      if (state.view === 'picker') {
        if (state.pickerLevel === 'episodes') {
          openEpisodePicker((pick) => search(false, null, pick));
          return;
        }
        cancelActiveTorrentFlow();
        abort.abort();
        Lampa.Activity.backward();
        return;
      }
      // 3. Torrents of a series -> the season's episodes (not when «Где смотреть» picked the episode: back goes there)
      if (seriesInfo() && state.picked && !object.where) {
        cancelActiveTorrentFlow();
        abort.abort();
        showEpisodesForCurrent();
        return;
      }
      cancelActiveTorrentFlow();
      abort.abort();
      Lampa.Activity.backward();
    };

    this.destroy = function () {
      cancelActiveTorrentFlow();
      abort.abort();
      Lampa.Controller.clear('content');
      try {
        if (scroll) scroll.destroy();
        if (files) files.destroy();
        if (filter) filter.destroy();
      } catch {}
      if (debugOverlayEl) {
        debugOverlayEl.remove();
        debugOverlayEl = null;
      }
      if (window.__torbox_active_component === this) {
        window.__torbox_active_component = null;
      }
      scroll = files = filter = lastFocused = null;
    };

    this.pause = function () {};
    this.stop = function () {};

    function updateCachedToggleVisual() {
      if (!cachedToggleBtn) return;
      const on = state.show_only_cached;
      const iconEl = cachedToggleBtn.find('.torbox-cached-toggle__icon');
      const labelEl = cachedToggleBtn.find('.torbox-cached-toggle__label');
      const icon = on ? '⚡' : '☁️';
      const labelKey = on ? 'torbox_cached_toggle_cached' : 'torbox_cached_toggle_all';
      const hintKey = on ? 'torbox_cached_toggle_hint_cached' : 'torbox_cached_toggle_hint_all';
      const labelText = translate(labelKey);
      const hintText = translate(hintKey);

      iconEl.text(icon);
      labelEl.text(labelText);
      cachedToggleBtn
        .toggleClass('torbox-cached-toggle--active', on)
        .attr('title', hintText)
        .attr('aria-label', hintText)
        .attr('aria-pressed', String(on));
    }
  }

  // ───────────────────────────── Integration with Lampa ─────────────────────────────
  (function integrate() {
    let fullListener = null;

    const launchTorBox = (movieData = {}, autoplay = false) => {
      const title = movieData.title || movieData.name || '';
      Lampa.Activity.push({
        component: 'torbox_main',
        title: `${Lampa.Lang.translate('title_torbox')} - ${title}`,
        movie: movieData,
        autoplay,
      });
    };

    // Settings → Play picks: «Best cached»: a film's button starts the release picked for it (needs the user's TorBox key: with none
    // the TorrServer flow lists the releases as it did, and a series' episode is asked for first)
    const playPicks = (movie) =>
      Store.get('torbox_play_picks', 'best') === 'best' && !!Config.apiKey && !(movie && (movie.name || movie.first_air_date || movie.number_of_seasons || movie.media_type === 'tv'));

    const manifest = {
      type: 'video',
      version: VERSION,
      name: 'TorBox',
      description: translate('torbox_manifest_description'),
      component: 'torbox_main',
      onContextMenu: () => true,
      onContextLauch: (card) => launchTorBox(card || {}),
    };

    // i18n
    Lampa.Lang.add({
      torbox_watch_torrent: { ru: 'Смотреть торрент', en: 'Watch torrent', uk: 'Дивитися торент', be: 'Глядзець торэнт' },
      torbox_watch: { ru: 'Смотреть через TorBox', en: 'Watch via TorBox', uk: 'Дивитися через TorBox', be: 'Глядзець праз TorBox' },
      title_torbox: { ru: 'TorBox', uk: 'TorBox', be: 'TorBox', en: 'TorBox' },
      torbox_search_query: { ru: 'Поиск', en: 'Search', uk: 'Пошук', be: 'Пошук' },
      torbox_sources_title: { ru: 'Источники', en: 'Sources', uk: 'Джерела', be: 'Крыніцы' },
      torbox_n_found: { ru: 'найдено: {n}', en: '{n} found', uk: 'знайдено: {n}', be: 'знойдзена: {n}' },
      torbox_n_of: { ru: '{n} из {total}', en: '{n} of {total}', uk: '{n} з {total}', be: '{n} з {total}' },
      torbox_season_short: { ru: 'S', en: 'S', uk: 'S', be: 'S' }, // as online_mod's: «С» and «Э» read badly
      torbox_episode_short: { ru: 'E', en: 'E', uk: 'E', be: 'E' },
      torbox_all_sources: { ru: 'Все источники', en: 'All sources', uk: 'Усі джерела', be: 'Усе крыніцы' },
      torbox_cached_toggle_all: { ru: 'Все торренты', en: 'All torrents', uk: 'Усі торенти', be: 'Усе торэнты' },
      torbox_cached_toggle_cached: { ru: 'Только кешированные', en: 'Cached only', uk: 'Лише кешовані', be: 'Толькі кэшаваныя' },
      torbox_cached_toggle_hint_all: { ru: 'Показаны все торренты', en: 'Showing all torrents', uk: 'Показано всі торенти', be: 'Паказаны ўсе торэнты' },
      torbox_cached_toggle_hint_cached: { ru: 'Показаны только кешированные', en: 'Showing cached torrents only', uk: 'Показано лише кешовані торенти', be: 'Паказаны толькі кэшаваныя' },
      torbox_time_infinite: { ru: '∞', en: '∞', uk: '∞', be: '∞' },
      torbox_time_hours_short: { ru: '{value}ч', en: '{value}h', uk: '{value}год', be: '{value}г' },
      torbox_time_minutes_short: { ru: '{value}м', en: '{value}m', uk: '{value}хв', be: '{value}хв' },
      torbox_time_seconds_short: { ru: '{value}с', en: '{value}s', uk: '{value}с', be: '{value}с' },
      torbox_age_seconds: { ru: '{value}с назад', en: '{value}s ago', uk: '{value}с тому', be: '{value}с таму' },
      torbox_age_minutes: { ru: '{value}м назад', en: '{value}m ago', uk: '{value}хв тому', be: '{value}хв таму' },
      torbox_age_hours: { ru: '{value}ч назад', en: '{value}h ago', uk: '{value}год тому', be: '{value}г таму' },
      torbox_age_days: { ru: '{value}д назад', en: '{value}d ago', uk: '{value}д тому', be: '{value}дз таму' },
      torbox_not_available: { ru: 'н/д', en: 'n/a', uk: 'н/д', be: 'н/д' },
      torbox_error_cors_missing: {
        ru: 'В браузере ключу TorBox нужен свой сервер: укажите «Адрес своего сервера» в настройках TorBox.',
        en: 'In a browser the TorBox key needs your own helper server: set «Own server address» in TorBox settings.',
        uk: 'У браузері ключу TorBox потрібен свій сервер: вкажіть «Адресу свого сервера» в налаштуваннях TorBox.',
        be: 'У браўзеры ключу TorBox патрэбны свой сервер: укажыце «Адрас свайго сервера» ў наладах TorBox.',
      },
      torbox_error_api_key_missing: {
        ru: 'API‑ключ TorBox не задан. Введите ключ в настройках TorBox.',
        en: 'TorBox API key is missing. Enter it in TorBox settings.',
        uk: 'API-ключ TorBox не задано. Введіть його в налаштуваннях TorBox.',
        be: 'API‑ключ TorBox не зададзены. Увядзіце ключ у наладах TorBox.',
      },
      torbox_error_401: {
        ru: '401 – неверный API‑ключ',
        en: '401 – invalid API key',
        uk: '401 – некоректний API-ключ',
        be: '401 – няправільны API‑ключ',
      },
      torbox_error_403: {
        ru: '403 – доступ запрещён, проверьте права ключа',
        en: '403 – access denied, check key permissions',
        uk: '403 – доступ заборонено, перевірте права ключа',
        be: '403 – доступ забаронены, праверце правы ключа',
      },
      torbox_error_404: {
        ru: '404 – ресурс не найден',
        en: '404 – resource not found',
        uk: '404 – ресурс не знайдено',
        be: '404 – рэсурс не знойдзены',
      },
      torbox_error_429: {
        ru: '429 – слишком много запросов, попробуйте позже',
        en: '429 – too many requests, try again later',
        uk: '429 – забагато запитів, спробуйте пізніше',
        be: '429 – занадта шмат запытаў, паспрабуйце пазней',
      },
      torbox_error_server: {
        ru: 'Ошибка сервера ({status})',
        en: 'Server error ({status})',
        uk: 'Помилка сервера ({status})',
        be: 'Памылка сервера ({status})',
      },
      torbox_error_request: {
        ru: 'Ошибка запроса ({status})',
        en: 'Request error ({status})',
        uk: 'Помилка запиту ({status})',
        be: 'Памылка запыту ({status})',
      },
      torbox_error_bad_json: {
        ru: 'Некорректный JSON в ответе',
        en: 'Invalid JSON in response',
        uk: 'Некоректний JSON у відповіді',
        be: 'Некарэктны JSON у адказе',
      },
      torbox_error_api: {
        ru: 'Неизвестная ошибка API',
        en: 'Unknown API error',
        uk: 'Невідома помилка API',
        be: 'Невядомая памылка API',
      },
      torbox_error_no_torrent_id: {
        ru: 'ID торрента не получен',
        en: 'Torrent ID was not received',
        uk: 'ID торенту не отримано',
        be: 'ID торэнта не атрыманы',
      },
      torbox_error_timeout: {
        ru: 'Таймаут запроса ({seconds} сек)',
        en: 'Request timeout ({seconds} s)',
        uk: 'Тайм-аут запиту ({seconds} с)',
        be: 'Тайм-аўт запыту ({seconds} с)',
      },
      torbox_error_network: {
        ru: 'Сетевая ошибка',
        en: 'Network error',
        uk: 'Мережева помилка',
        be: 'Сеткавая памылка',
      },
      torbox_error_public_parsers_empty: {
        ru: 'Публичные парсеры недоступны или вернули пустой список',
        en: 'Public parsers unavailable or returned no results',
        uk: 'Публічні парсери недоступні або повернули порожній список',
        be: 'Публічныя парсеры недаступныя або вярнулі пусты спіс',
      },
      torbox_error_public_parsers_invalid: {
        ru: 'Публичные парсеры ответили невалидными данными',
        en: 'Public parsers returned invalid data',
        uk: 'Публічні парсери повернули невалідні дані',
        be: 'Публічныя парсеры адказалі некарэктнымі данымі',
      },
      torbox_error_unknown: {
        ru: 'Неизвестная ошибка',
        en: 'Unknown error',
        uk: 'Невідома помилка',
        be: 'Невядомая памылка',
      },
      torbox_error_prefix_auth: { ru: 'Авторизация', en: 'Auth', uk: 'Авторизація', be: 'Аўтарызацыя' },
      torbox_error_prefix_validation: { ru: 'Проверка настроек', en: 'Validation', uk: 'Перевірка налаштувань', be: 'Праверка налад' },
      torbox_error_prefix_network: { ru: 'Сеть', en: 'Network', uk: 'Мережа', be: 'Сетка' },
      torbox_error_prefix_api: { ru: 'TorBox', en: 'TorBox', uk: 'TorBox', be: 'TorBox' },
      torbox_error_prefix_generic: { ru: 'Ошибка', en: 'Error', uk: 'Помилка', be: 'Памылка' },
      torbox_no_title: { ru: 'Без названия', en: 'Untitled', uk: 'Без назви', be: 'Без назвы' },
      torbox_info_trackers: { ru: 'Трекеры', en: 'Trackers', uk: 'Трекери', be: 'Трэкеры' },
      torbox_info_added: { ru: 'Добавлено', en: 'Added', uk: 'Додано', be: 'Дададзена' },
      torbox_error_no_video_files: {
        ru: 'Видеофайлы не найдены',
        en: 'Video files not found',
        uk: 'Відеофайли не знайдені',
        be: 'Відэафайлы не знойдзены',
      },
      torbox_error_file_link: {
        ru: 'Не удалось получить ссылку на файл',
        en: 'Failed to obtain file link',
        uk: 'Не вдалося отримати посилання на файл',
        be: 'Не ўдалося атрымаць спасылку на файл',
      },
      torbox_file_download: {
        ru: 'Ссылка для загрузки',
        en: 'Download link',
        uk: 'Посилання для завантаження',
        be: 'Спасылка для спампоўкі',
      },
      torbox_download_link_copied: {
        ru: 'Ссылка для загрузки скопирована',
        en: 'Download link copied',
        uk: 'Посилання для завантаження скопійовано',
        be: 'Спасылка для спампоўкі скапіравана',
      },
      torbox_download_link_copy_failed: {
        ru: 'Ссылка получена, но не скопирована',
        en: 'Download link obtained, but not copied',
        uk: 'Посилання отримано, але не скопійовано',
        be: 'Спасылка атрымана, але не скапіравана',
      },
      torbox_download_link_opened: {
        ru: 'Ссылка открыта и скопирована',
        en: 'Download link opened and copied',
        uk: 'Посилання відкрито та скопійовано',
        be: 'Спасылка адкрыта і скапіравана',
      },
      torbox_download_preparing: {
        ru: 'TorBox готовит ссылку для загрузки...',
        en: 'TorBox is preparing the download link...',
        uk: 'TorBox готує посилання для завантаження...',
        be: 'TorBox рыхтуе спасылку для спампоўкі...',
      },
      torbox_download_attempted: {
        ru: 'Попробовали открыть загрузку, ссылка скопирована',
        en: 'Tried to open the download, link copied',
        uk: 'Спробували відкрити завантаження, посилання скопійовано',
        be: 'Паспрабавалі адкрыць спампоўку, спасылка скапіравана',
      },
      torbox_download_attempted_no_copy: {
        ru: 'Попробовали открыть загрузку',
        en: 'Tried to open the download',
        uk: 'Спробували відкрити завантаження',
        be: 'Паспрабавалі адкрыць спампоўку',
      },
      torbox_download_started: {
        ru: 'Загрузка передана системе, ссылка скопирована',
        en: 'Download sent to the system, link copied',
        uk: 'Завантаження передано системі, посилання скопійовано',
        be: 'Спампоўка перададзена сістэме, спасылка скапіравана',
      },
      torbox_download_started_no_copy: {
        ru: 'Загрузка передана системе',
        en: 'Download sent to the system',
        uk: 'Завантаження передано системі',
        be: 'Спампоўка перададзена сістэме',
      },
      torbox_error_player_cancelled: {
        ru: 'Воспроизведение отменено',
        en: 'Playback cancelled',
        uk: 'Відтворення скасовано',
        be: 'Прайграванне скасавана',
      },
      torbox_last_torrent_fallback: {
        ru: 'Последний просмотренный торрент',
        en: 'Last viewed torrent',
        uk: 'Останній переглянутий торент',
        be: 'Апошні прагледжаны торэнт',
      },
      torbox_continue_watching: { ru: 'Продолжить просмотр', en: 'Continue watching', uk: 'Продовжити перегляд', be: 'Працягнуць прагляд' },
      torbox_continue_info_template: {
        ru: '{icon} {title} • {size} • 🟢 {seeders}',
        en: '{icon} {title} • {size} • 🟢 {seeders}',
        uk: '{icon} {title} • {size} • 🟢 {seeders}',
        be: '{icon} {title} • {size} • 🟢 {seeders}',
      },
      torbox_error_aborted: {
        ru: 'Отменено пользователем',
        en: 'Cancelled by user',
        uk: 'Скасовано користувачем',
        be: 'Скасавана карыстальнікам',
      },
      torbox_error_torrent_timeout: {
        ru: 'Торрент не найден в TorBox (таймаут)',
        en: 'Torrent not found in TorBox (timeout)',
        uk: 'Торент не знайдено в TorBox (тайм-аут)',
        be: 'Торэнт не знойдзены ў TorBox (тайм-аўт)',
      },
      torbox_loading_progress: {
        ru: 'Загрузка: {progress}% | {speed} | 👤 {seeds}/{peers} | ⏳ {eta}',
        en: 'Loading: {progress}% | {speed} | 👤 {seeds}/{peers} | ⏳ {eta}',
        uk: 'Завантаження: {progress}% | {speed} | 👤 {seeds}/{peers} | ⏳ {eta}',
        be: 'Загрузка: {progress}% | {speed} | 👤 {seeds}/{peers} | ⏳ {eta}',
      },
      torbox_error_no_magnet: {
        ru: 'Magnet‑ссылка не найдена',
        en: 'Magnet link not found',
        uk: 'Magnet-посилання не знайдено',
        be: 'Magnet‑спасылка не знойдзена',
      },
      torbox_error_bad_hash: {
        ru: 'Некорректный BTIH‑хеш',
        en: 'Invalid BTIH hash',
        uk: 'Некоректний BTIH-хеш',
        be: 'Некарэктны BTIH‑хэш',
      },
      torbox_loading_connect: {
        ru: 'TorBox: Подключение...',
        en: 'TorBox: Connecting...',
        uk: 'TorBox: Підключення...',
        be: 'TorBox: Падключэнне...',
      },
      torbox_ts_connect: { ru: 'TorrServer: подключение…', en: 'TorrServer: connecting…', uk: 'TorrServer: підключення…', be: 'TorrServer: падключэнне…' },
      torbox_ts_add: { ru: 'TorrServer: добавление торрента…', en: 'TorrServer: adding the torrent…', uk: 'TorrServer: додавання торента…', be: 'TorrServer: дадаванне торэнта…' },
      torbox_ts_prepare: { ru: 'TorrServer: готовим видео…', en: 'TorrServer: preparing the video…', uk: 'TorrServer: готуємо відео…', be: 'TorrServer: рыхтуем відэа…' },
      torbox_loading_prepare: { ru: 'TorBox: готовим видео…', en: 'TorBox: preparing the video…', uk: 'TorBox: готуємо відео…', be: 'TorBox: рыхтуем відэа…' },
      torbox_ts_auth: { ru: 'TorrServer: неверный логин или пароль (Настройки → TorrServer)', en: 'TorrServer: wrong login or password (Settings → TorrServer)', uk: 'TorrServer: невірний логін або пароль (Налаштування → TorrServer)', be: 'TorrServer: няправільны лагін або пароль (Налады → TorrServer)' },
      torbox_ts_builtin_name: { ru: 'Встроенный TorrServer LampaX', en: 'Built-in TorrServer LampaX', uk: 'Вбудований TorrServer LampaX', be: 'Убудаваны TorrServer LampaX' },
      torbox_ts_builtin_desc: { ru: 'TorrServer этого сервера, с перекодированием под браузер. Выключено — ссылка ниже, с логином и паролем', en: 'This server\'s TorrServer, with transcoding for the browser. Off: the link below, with its login', uk: 'TorrServer цього сервера, з перекодуванням під браузер. Вимкнено — посилання нижче, з логіном і паролем', be: 'TorrServer гэтага сервера, з перакадаваннем пад браўзер. Выключана — спасылка ніжэй, з лагінам і паролем' },
      torbox_ts_cache: { ru: 'Кеш TorrServer', en: 'TorrServer cache', uk: 'Кеш TorrServer', be: 'Кэш TorrServer' },
      torbox_ts_cache_d: { ru: 'Сколько видео держится в памяти впереди: больше — меньше остановок на медленной раздаче', en: 'How much video is kept ahead in memory: more means fewer stalls on a slow torrent', uk: 'Скільки відео тримається в пам\'яті попереду: більше — менше зупинок на повільній роздачі', be: 'Колькі відэа трымаецца ў памяці наперад: больш — менш спыненняў на павольнай раздачы' },
      torbox_ts_preload: { ru: 'Предзагрузка', en: 'Preload', uk: 'Передзавантаження', be: 'Перадзагрузка' },
      torbox_ts_preload_d: { ru: 'Какая часть кеша скачивается до начала просмотра', en: 'How much of the cache is downloaded before playback starts', uk: 'Яка частина кешу завантажується до початку перегляду', be: 'Якая частка кэша спампоўваецца да пачатку прагляду' },
      torbox_ts_conns: { ru: 'Соединения с пирами', en: 'Peer connections', uk: 'З\'єднання з пірами', be: 'Злучэнні з пірамі' },
      torbox_ts_conns_d: { ru: 'Сколько пиров качать одновременно', en: 'How many peers to download from at once', uk: 'Скільки пірів качати одночасно', be: 'З колькіх піраў спампоўваць адначасова' },
      torbox_ts_saved: { ru: 'TorrServer: сохранено', en: 'TorrServer: saved', uk: 'TorrServer: збережено', be: 'TorrServer: захавана' },
      torbox_ts_not_saved: { ru: 'TorrServer: не сохранено', en: 'TorrServer: not saved', uk: 'TorrServer: не збережено', be: 'TorrServer: не захавана' },
      torbox_ts_wait: { ru: 'TorrServer: ищем пиров, найдено', en: 'TorrServer: looking for peers, found', uk: 'TorrServer: шукаємо пірів, знайдено', be: 'TorrServer: шукаем піраў, знойдзена' },
      torbox_loading_add: {
        ru: 'TorBox: Добавление магнета...',
        en: 'TorBox: Adding magnet...',
        uk: 'TorBox: Додавання магнету...',
        be: 'TorBox: Дадаванне магнета...',
      },
      torbox_loading_wait: {
        ru: 'TorBox: Ожидание загрузки...',
        en: 'TorBox: Waiting for download...',
        uk: 'TorBox: Очікування завантаження...',
        be: 'TorBox: Чаканне загрузкі...',
      },
      torbox_loading_finalizing: {
        ru: 'TorBox: Загрузка завершена, готовим к запуску…',
        en: 'TorBox: Download complete, preparing to play…',
        uk: 'TorBox: Завантаження завершено, готуємо до запуску…',
        be: 'TorBox: Загрузка завершана, рыхтуем да запуску…',
      },
      torbox_empty_filters: {
        ru: 'Ничего не найдено по заданным фильтрам',
        en: 'No results for the selected filters',
        uk: 'Нічого не знайдено за вибраними фільтрами',
        be: 'Нічога не знойдзена па зададзеных фільтрах',
      },
      torbox_actions_title: { ru: 'Действия', en: 'Actions', uk: 'Дії', be: 'Дзеянні' },
      torbox_pick_season: { ru: 'Выберите сезон', en: 'Pick a season', uk: 'Оберіть сезон', be: 'Выберыце сезон' },
      torbox_continue: { ru: 'Продолжить', en: 'Continue', uk: 'Продовжити', be: 'Працягнуць' },
      torbox_back_to_seasons: { ru: 'К выбору сезона', en: 'Back to seasons', uk: 'До сезонів', be: 'Да выбару сезона' },
      torbox_episodes_short: { ru: 'серий', en: 'episodes', uk: 'серій', be: 'серый' },
      torbox_pack: { ru: 'сезон/сериал', en: 'season pack', uk: 'сезон/серіал', be: 'сезон/серыял' },
      torbox_playlist_preparing: {
        ru: 'Готовим список серий…',
        en: 'Preparing the episode list…',
        uk: 'Готуємо список серій…',
        be: 'Рыхтуем спіс серый…'
      },
      torbox_playlist_progress: {
        ru: 'Готовим список серий: {done} из {total}',
        en: 'Preparing the episode list: {done} of {total}',
        uk: 'Готуємо список серій: {done} з {total}',
        be: 'Рыхтуем спіс серый: {done} з {total}'
      },
      torbox_settings_playlist_name: { ru: 'Плейлист сезона', en: 'Season playlist', uk: 'Плейлист сезону', be: 'Плэйліст сезона' },
      torbox_settings_playlist_desc: {
        ru: 'Авто: собирать только для встроенного плеера. Внешний плеер получает список один раз при запуске.',
        en: 'Auto: build only for the built-in player. An external player gets the list once, at launch.',
        uk: 'Авто: збирати лише для вбудованого плеєра.',
        be: 'Аўта: збіраць толькі для ўбудаванага плэера. Знешні плэер атрымлівае спіс адзін раз пры запуску.'
      },
      torbox_settings_playlist_auto: { ru: 'Авто', en: 'Auto', uk: 'Авто', be: 'Аўта' },
      torbox_settings_playlist_on: { ru: 'Включён', en: 'On', uk: 'Увімкнено', be: 'Уключаны' },
      torbox_settings_playlist_off: { ru: 'Выключен', en: 'Off', uk: 'Вимкнено', be: 'Выключаны' },
      torbox_episodes_loading: { ru: 'Загрузка серий…', en: 'Loading episodes…', uk: 'Завантаження серій…', be: 'Загрузка серый…' },
      torbox_season: { ru: 'Сезон', en: 'Season', uk: 'Сезон', be: 'Сезон' },
      torbox_episode: { ru: 'Серия', en: 'Episode', uk: 'Серія', be: 'Серыя' },
      torbox_pick_episode_hint: { ru: 'Выберите серию', en: 'Pick an episode', uk: 'Оберіть серію', be: 'Выберыце серыю' },
      torbox_actions_copy_magnet: { ru: 'Скопировать Magnet', en: 'Copy magnet link', uk: 'Скопіювати Magnet', be: 'Скапіраваць Magnet' },
      torbox_actions_copied: {
        ru: 'Magnet‑ссылка скопирована',
        en: 'Magnet link copied',
        uk: 'Magnet-посилання скопійовано',
        be: 'Magnet‑спасылка скапіравана',
      },
      torbox_empty_list: { ru: 'Торренты не найдены', en: 'No torrents found', uk: 'Торенти не знайдені', be: 'Торэнты не знойдзены' },
      torbox_no_results_prompt: {
        ru: 'Нет результатов. Измените фильтры или уточните запрос.',
        en: 'No results. Adjust filters or refine the search.',
        uk: 'Немає результатів. Змініть фільтри або уточніть запит.',
        be: 'Няма вынікаў. Змяніце фільтры або ўдакладніце запыт.',
      },
      torbox_filter_all: { ru: 'Все', en: 'All', uk: 'Усі', be: 'Усе' },
      torbox_play: { ru: '▶ Играть', en: '▶ Play', uk: '▶ Грати', be: '▶ Прайграць' },
      torbox_play_any: { ru: 'любой язык', en: 'any language', uk: 'будь-яка мова', be: 'любая мова' },
      torbox_play_none: {
        ru: 'Нет в кеше ({langs}): откройте список торрентов',
        en: 'Nothing cached in {langs}: pick from the list',
        uk: 'Немає в кеші ({langs}): оберіть зі списку',
        be: 'Няма ў кэшы ({langs}): адкрыйце спіс торэнтаў'
      },
      torbox_settings_picks_name: { ru: 'Что запускать', en: 'Play picks', uk: 'Що запускати', be: 'Што запускаць' },
      torbox_settings_picks_desc: {
        ru: 'Лучший кешированный: кнопка фильма запускает самую большую раздачу, которую TorBox держит в кеше, на ваших языках аудио (нужен ключ TorBox). Спрашивать каждый раз: список торрентов.',
        en: "Best cached: a film's button starts the biggest release TorBox has cached in your audio languages (needs a TorBox key). Ask each time: the torrent list.",
        uk: 'Найкращий кешований: кнопка фільму запускає найбільшу роздачу з кешу TorBox вашими мовами аудіо (потрібен ключ TorBox). Питати щоразу: список торентів.',
        be: 'Найлепшы кэшаваны: кнопка фільма запускае самую вялікую раздачу, якую TorBox трымае ў кэшы, на вашых мовах аўдыя (патрэбны ключ TorBox). Пытацца кожны раз: спіс торэнтаў.'
      },
      torbox_settings_picks_best: { ru: 'Лучший кешированный', en: 'Best cached', uk: 'Найкращий кешований', be: 'Найлепшы кэшаваны' },
      torbox_settings_picks_ask: { ru: 'Спрашивать каждый раз', en: 'Ask each time', uk: 'Питати щоразу', be: 'Пытацца кожны раз' },
      torbox_search_button: { ru: 'Поиск', en: 'Search', uk: 'Пошук', be: 'Пошук' },
      torbox_search_title_sheet: { ru: 'Искать в парсерах по', en: 'Search the parsers by', uk: 'Шукати в парсерах за', be: 'Шукаць у парсерах па' },
      torbox_search_open_parsers: { ru: 'Открытые парсеры (MaxVol, Jacred)', en: 'Open parsers (MaxVol, Jacred)', uk: 'Відкриті парсери (MaxVol, Jacred)', be: 'Адкрытыя парсеры (MaxVol, Jacred)' },
      torbox_search_auto: { ru: 'Авто', en: 'Auto', uk: 'Авто', be: 'Аўта' },
      torbox_search_default: { ru: 'по умолчанию', en: 'default', uk: 'за замовчуванням', be: 'прадвызначана' },
      torbox_search_default_kp: { ru: 'по умолчанию: сначала Кинопоиск', en: 'default: Kinopoisk first', uk: 'за замовчуванням: спочатку Кінопошук', be: 'прадвызначана: спачатку Кінапошук' },
      torbox_search_kp: { ru: 'Кинопоиск', en: 'Kinopoisk', uk: 'Кінопошук', be: 'Кінапошук' },
      torbox_search_title: { ru: 'Название', en: 'Title', uk: 'Назва', be: 'Назва' },
      torbox_search_own: { ru: 'Свой запрос', en: 'Custom query', uk: 'Власний запит', be: 'Свой запыт' },
      torbox_search_parsers_desc: {
        ru: 'Больше раздач с датами и озвучками, иногда другие фильмы с тем же названием',
        en: 'More releases with dates and voices, sometimes other titles of the same name',
        uk: 'Більше роздач з датами й озвучками, іноді інші фільми з тією ж назвою',
        be: 'Больш раздач з датамі і агучкамі, часам іншыя фільмы з такой жа назвай'
      },
      torbox_filter_refine: { ru: 'Уточнить поиск', en: 'Refine search', uk: 'Уточнити пошук', be: 'Удакладніць пошук' },
      torbox_filter_quality: { ru: 'Качество', en: 'Quality', uk: 'Якість', be: 'Якасць' },
      torbox_filter_video_type: { ru: 'Тип видео', en: 'Video type', uk: 'Тип відео', be: 'Тып відэа' },
      torbox_voice_dubbed: { ru: 'Дубляж', en: 'Dubbed', uk: 'Дубляж', be: 'Дубляж' }, // Lang.java:151
      torbox_no_episode: { ru: 'В этой раздаче нет S{s}E{e}.', en: 'No S{s}E{e} in this release.', uk: 'У цій роздачі немає S{s}E{e}.', be: 'У гэтай раздачы няма S{s}E{e}.' },
      torbox_filter_translation: { ru: 'Перевод', en: 'Voiceover', uk: 'Озвучення', be: 'Пераклад' },
      torbox_filter_audio_lang: { ru: 'Язык аудио', en: 'Audio language', uk: 'Мова аудіо', be: 'Мова аўдыя' },
      torbox_filter_video_codec: { ru: 'Видео кодек', en: 'Video codec', uk: 'Відеокодек', be: 'Відэакодэк' },
      torbox_filter_audio_codec: { ru: 'Аудио кодек', en: 'Audio codec', uk: 'Аудіокодек', be: 'Аўдыякодэк' },
      torbox_filter_tracker: { ru: 'Трекер', en: 'Tracker', uk: 'Трекер', be: 'Трэкер' },
      torbox_filter_reset: { ru: 'Сбросить фильтры', en: 'Reset filters', uk: 'Скинути фільтри', be: 'Скінуць фільтры' },
      torbox_filter_refresh: { ru: 'Обновить список', en: 'Refresh list', uk: 'Оновити список', be: 'Абнавіць спіс' },
      torbox_filter_title: { ru: 'Фильтр', en: 'Filter', uk: 'Фільтр', be: 'Фільтр' },
      torbox_sort_seeders_desc: { ru: 'По сидам (убыв.)', en: 'Seeders (desc)', uk: 'За сідами (спадання)', be: 'Па сідах (спад.)' },
      torbox_sort_size_desc: { ru: 'По размеру (убыв.)', en: 'Size (desc)', uk: 'За розміром (спадання)', be: 'Па памеры (спад.)' },
      torbox_sort_size_asc: { ru: 'По размеру (возр.)', en: 'Size (asc)', uk: 'За розміром (зростання)', be: 'Па памеры (узр.)' },
      torbox_sort_age: { ru: 'По дате добавления', en: 'Recently added', uk: 'За датою додавання', be: 'Па даце дадання' },
      torbox_sort_title: { ru: 'Сортировка', en: 'Sorting', uk: 'Сортування', be: 'Сартаванне' },
      torbox_search_custom: { ru: 'Поиск: «{query}»…', en: 'Searching for “{query}”…', uk: 'Пошук: «{query}»…', be: 'Пошук: «{query}»…' },
      torbox_search_fetching: { ru: 'Получение списка…', en: 'Fetching list…', uk: 'Отримання списку…', be: 'Атрыманне спіса…' },
      torbox_search_parser_empty: {
        ru: 'Парсер не вернул результатов.',
        en: 'Parser returned no results.',
        uk: 'Парсер не повернув результатів.',
        be: 'Парсер не вярнуў вынікаў.',
      },
      torbox_search_no_valid_hashes: {
        ru: 'Не найдено валидных BTIH‑хешей (hex/base32).',
        en: 'No valid BTIH hashes found (hex/base32).',
        uk: 'Не знайдено валідних BTIH-хешів (hex/base32).',
        be: 'Не знойдзена правільных BTIH‑хэшаў (hex/base32).',
      },
      torbox_search_no_valid_results: {
        ru: 'Результаты без валидных BTIH‑хешей.',
        en: 'Results contain no valid BTIH hashes.',
        uk: 'Результати без валідних BTIH-хешів.',
        be: 'Вынікі без правільных BTIH‑хэшаў.',
      },
      torbox_check_cache_progress: {
        ru: 'Проверка кэша ({count})…',
        en: 'Checking cache ({count})…',
        uk: 'Перевірка кешу ({count})…',
        be: 'Праверка кэша ({count})…',
      },
      torbox_generic_error: { ru: 'Ошибка', en: 'Error', uk: 'Помилка', be: 'Памылка' },
      torbox_refine_not_enough_data: {
        ru: 'Недостаточно данных для уточнения запроса',
        en: 'Not enough data to refine the query',
        uk: 'Недостатньо даних для уточнення запиту',
        be: 'Недастаткова даных для ўдакладнення запыту',
      },
      torbox_refine_title: { ru: 'Уточнить поиск', en: 'Refine search', uk: 'Уточнити пошук', be: 'Удакладніць пошук' },
      torbox_refine_tag_original: { ru: 'Оригинал', en: 'Original', uk: 'Оригінал', be: 'Арыгінал' },
      torbox_refine_tag_translation: { ru: 'Перевод', en: 'Translation', uk: 'Переклад', be: 'Пераклад' },
      torbox_refine_tag_alt: { ru: 'Альтернативное название', en: 'Alternate title', uk: 'Альтернативна назва', be: 'Альтэрнатыўная назва' },
      torbox_refine_tag_year: { ru: 'Год', en: 'Year', uk: 'Рік', be: 'Год' },
      torbox_refine_tag_season: { ru: 'Сезон', en: 'Season', uk: 'Сезон', be: 'Сезон' },
      torbox_refine_tag_episode: { ru: 'Эпизод', en: 'Episode', uk: 'Епізод', be: 'Эпізод' },
      torbox_refine_tag_keyword: { ru: 'Ключевое слово', en: 'Keyword', uk: 'Ключове слово', be: 'Ключавое слова' },
      torbox_refine_tag_id: { ru: 'Идентификатор', en: 'Identifier', uk: 'Ідентифікатор', be: 'Ідэнтыфікатар' },
      torbox_refine_tag_mix: { ru: 'Комбинация', en: 'Combination', uk: 'Комбінація', be: 'Камбінацыя' },
      torbox_loading_initial: { ru: 'Загрузка...', en: 'Loading...', uk: 'Завантаження...', be: 'Загрузка...' },
      torbox_manifest_description: {
        ru: 'Плагин для просмотра торрентов через TorBox',
        en: 'TorBox plugin for streaming torrents',
        uk: 'Плагін для перегляду торентів через TorBox',
        be: 'Плагін для прагляду торэнтаў праз TorBox',
      },
      torbox_settings_server_name: { ru: 'Адрес своего сервера', en: 'Own server address', uk: 'Адреса свого сервера', be: 'Адрас свайго сервера' },
      torbox_settings_server_desc: {
        ru: 'Сервер из server/ (тот же, что в online_mod). Если указан, запросы к API TorBox идут через него; поиск Torrentio по-прежнему получает ключ напрямую',
        en: 'Server from server/ (the same one as in online_mod). If set, TorBox API requests go through it; the Torrentio search still gets the key directly',
        uk: 'Сервер із server/ (той самий, що в online_mod). Якщо вказано, запити до API TorBox ідуть через нього; пошук Torrentio, як і раніше, отримує ключ напряму',
        be: 'Сервер з server/ (той жа, што ў online_mod). Калі зададзены, запыты да API TorBox ідуць праз яго; пошук Torrentio па-ранейшаму атрымлівае ключ напрамую',
      },
      torbox_settings_proxy_name: { ru: 'URL CORS‑прокси', en: 'CORS proxy URL', uk: 'URL CORS-проксі', be: 'URL CORS‑проксі' },
      torbox_settings_proxy_desc: {
        ru: 'В браузере запросы к TorBox идут через этот прокси, и он видит ваш API‑ключ. Если выше задан «Адрес своего сервера», ключ идёт на ваш сервер; на Android без своего сервера — напрямую в TorBox',
        en: 'In a browser, TorBox requests go through this proxy, and it sees your API key. With «Own server address» set above, the key goes to your server; on Android without one, straight to TorBox',
        uk: 'У браузері запити до TorBox ідуть через цей проксі, і він бачить ваш API-ключ. Якщо вище задано «Адреса свого сервера», ключ іде на ваш сервер; на Android без свого сервера — напряму в TorBox',
        be: 'У браўзеры запыты да TorBox ідуць праз гэты проксі, і ён бачыць ваш API‑ключ. Калі вышэй зададзены «Адрас свайго сервера», ключ ідзе на ваш сервер; на Android без свайго сервера — напрамую ў TorBox',
      },
      torbox_settings_parsers_name: { ru: 'Торрент-парсеры', en: 'Torrent parsers', uk: 'Торент-парсери', be: 'Торэнт-парсеры' },
      torbox_settings_parsers_desc: {
        ru: 'Искать ещё и в открытых парсерах Jackett MaxVol и Jacred (больше раздач, с датами и озвучками, но и другие тайтлы с тем же русским названием). Выкл.: Torrentio и Comet.',
        en: 'Also search the public Jackett parsers MaxVol and Jacred (more releases, with dates and voices, but also other titles of the same Russian name). Off: Torrentio and Comet.',
        uk: 'Шукати ще й у відкритих парсерах Jackett MaxVol і Jacred. Вимк.: Torrentio і Comet.',
        be: 'Шукаць яшчэ і ў адкрытых парсерах Jackett MaxVol і Jacred (больш раздач, з датамі і агучкамі, але і іншыя тайтлы з такой жа рускай назвай). Выкл.: Torrentio і Comet.'
      },
      torbox_settings_comet_name: { ru: 'Comet', en: 'Comet', uk: 'Comet', be: 'Comet' },
      torbox_settings_comet_desc: {
        ru: 'Искать ещё и в Comet, дополнении Stremio вроде Torrentio (cometfortheweebs.midnightignite.me): больше раздач; ваш ключ TorBox уходит и ему. Выкл.: только Torrentio.',
        en: 'Also search Comet, a Stremio addon like Torrentio (cometfortheweebs.midnightignite.me): more releases; your TorBox key goes to it too. Off: Torrentio only.',
        uk: 'Шукати ще й у Comet, додатку Stremio на кшталт Torrentio (cometfortheweebs.midnightignite.me): більше роздач; ваш ключ TorBox іде і йому. Вимк.: лише Torrentio.',
        be: 'Шукаць яшчэ і ў Comet, дадатку Stremio накшталт Torrentio (cometfortheweebs.midnightignite.me): больш раздач; ваш ключ TorBox ідзе і яму. Выкл.: толькі Torrentio.',
      },
      torbox_smart_gpu_name: { ru: 'Перекодировать на видеокарте', en: 'Transcode on GPU', uk: 'Перекодовувати на відеокарті', be: 'Перакадоўваць на відэакарце' },
      torbox_smart_rar: { ru: 'Этот релиз упакован в RAR — TorBox не может его отдать. Выберите другой.', en: 'This release is packed in RAR — TorBox can’t stream it. Pick another one.', uk: 'Цей реліз запакований у RAR — TorBox не може його віддати. Оберіть інший.', be: 'Гэты рэліз запакаваны ў RAR — TorBox не можа яго аддаць. Выберыце іншы.' },
      torbox_smart_downloading: { ru: 'TorBox ещё скачивает этот релиз. Попробуйте позже или выберите другой.', en: 'TorBox is still downloading this release. Try later or pick another one.', uk: 'TorBox ще завантажує цей реліз. Спробуйте пізніше або оберіть інший.', be: 'TorBox яшчэ спампоўвае гэты рэліз. Паспрабуйце пазней або выберыце іншы.' },
      torbox_smart_failed: { ru: 'TorBox не смог скачать этот релиз. Выберите другой.', en: 'TorBox couldn’t download this release. Pick another one.', uk: 'TorBox не зміг завантажити цей реліз. Оберіть інший.', be: 'TorBox не змог спампаваць гэты рэліз. Выберыце іншы.' },
      torbox_smart_gpu_none: {
        ru: 'На сервере видеокарта не найдена — нужен сервер для Windows с видеокартой NVIDIA, Intel или AMD или ./start.sh на Linux с Intel/AMD/NVIDIA; на Mac с Apple Silicon — приложение LampaX Server; в Docker на Mac и Windows недоступно',
        en: 'No GPU found on the server: use the Windows server with an NVIDIA, Intel or AMD card, or ./start.sh on Linux with Intel/AMD/NVIDIA; on a Mac with Apple silicon, the LampaX Server app; not available in Docker on Mac or Windows',
        uk: 'На сервері відеокарту не знайдено: потрібен сервер для Windows з відеокартою NVIDIA, Intel або AMD або ./start.sh на Linux з Intel/AMD/NVIDIA; на Mac з Apple Silicon — застосунок LampaX Server; у Docker на Mac і Windows недоступно',
        be: 'На серверы відэакарта не знойдзена — патрэбны сервер для Windows з відэакартай NVIDIA, Intel або AMD ці ./start.sh на Linux з Intel/AMD/NVIDIA; на Mac з Apple Silicon — праграма LampaX Server; у Docker на Mac і Windows недаступна',
      },
      torbox_smart_gpu_found: { ru: 'Видеокарта найдена', en: 'GPU found', uk: 'Відеокарту знайдено', be: 'Відэакарта знойдзена' },
      torbox_smart_maxh_name: { ru: 'Максимальное качество при перекодировании', en: 'Maximum quality when transcoding', uk: 'Максимальна якість під час перекодування', be: 'Максімальная якасць пры перакадаванні' },
      torbox_settings_api_name: { ru: 'API‑ключ', en: 'API key', uk: 'API-ключ', be: 'API‑ключ' },
      torbox_settings_api_desc: {
        ru: 'Введите ваш API‑ключ от TorBox',
        en: 'Enter your TorBox API key',
        uk: 'Введіть свій API-ключ TorBox',
        be: 'Увядзіце ваш API‑ключ ад TorBox',
      },
      torbox_settings_debug_name: { ru: 'Debug‑режим', en: 'Debug mode', uk: 'Debug-режим', be: 'Debug‑рэжым' },
      torbox_settings_debug_desc: {
        ru: 'Подробные логи в консоль',
        en: 'Detailed logs in console',
        uk: 'Детальні логи у консолі',
        be: 'Падрабязныя логі ў кансоль',
      },
      torbox_settings_retries_name: {
        ru: 'Повторы отслеживания',
        en: 'Tracking retries',
        uk: 'Повтори відстеження',
        be: 'Паўторы адсочвання',
      },
      torbox_settings_retries_desc: {
        ru: 'Сколько раз запрашивать статус торрента перед тайм-аутом (3–120 попыток).',
        en: 'How many status polling attempts to perform before timing out (3–120 attempts).',
        uk: 'Скільки разів опитувати статус торента перед тайм-аутом (3–120 спроб).',
        be: 'Колькі разоў запытваць статус торэнта перад тайм-аўтам (3–120 спроб).',
      },
      torbox_settings_interval_name: {
        ru: 'Интервал отслеживания (мс)',
        en: 'Tracking interval (ms)',
        uk: 'Інтервал відстеження (мс)',
        be: 'Інтэрвал адсочвання (мс)',
      },
      torbox_settings_interval_desc: {
        ru: 'Задержка между запросами статуса торрента. Допустимо от 3000 до 60000 мс.',
        en: 'Delay between status polling requests. Allowed range: 3000–60000 ms.',
        uk: 'Затримка між запитами статусу торента. Допустимий діапазон: 3000–60000 мс.',
        be: 'Затрымка паміж запытамі статусу торэнта. Дапушчальна ад 3000 да 60000 мс.',
      },
      torbox_settings_video_ext_name: {
        ru: 'Видео-расширения',
        en: 'Video extensions',
        uk: 'Відеорозширення',
        be: 'Відэапашырэнні',
      },
      torbox_settings_video_ext_desc: {
        ru: 'Список допустимых расширений через запятую. Пустое значение вернёт настройки по умолчанию.',
        en: 'Comma-separated list of allowed extensions. Leave empty to restore defaults.',
        uk: 'Список дозволених розширень через кому. Порожнє значення поверне налаштування за замовчуванням.',
        be: 'Спіс дапушчальных пашырэнняў праз коску. Пустое значэнне верне прадвызначаныя налады.',
      },
      torbox_settings_custom_parsers_name: {
        ru: 'Пользовательские парсеры',
        en: 'Custom parsers',
        uk: 'Користувацькі парсери',
        be: 'Карыстальніцкія парсеры',
      },
      torbox_settings_custom_parsers_desc: {
        ru: 'Список доменов (через запятую) для поиска. Добавляются перед публичными.',
        en: 'Comma-separated list of domains for search. Added before public ones.',
        uk: 'Список доменів (через кому) для пошуку. Додаються перед публічними.',
        be: 'Спіс даменаў (праз коску) для пошуку. Дадаюцца перад публічнымі.',
      },
      torbox_settings_default_cached_name: {
        ru: 'По умолчанию: только кеш',
        en: 'Default: cached only',
        uk: 'За замовчуванням: лише кеш',
        be: 'Прадвызначана: толькі кэш',
      },
      torbox_settings_default_cached_desc: {
        ru: 'Если включено, новый экран TorBox стартует в режиме только кешированных торрентов.',
        en: 'If enabled, TorBox starts with cached-only mode on.',
        uk: 'Якщо увімкнено, TorBox стартує у режимі лише кешованих торентів.',
        be: 'Калі ўключана, новы экран TorBox стартуе ў рэжыме толькі кэшаваных торэнтаў.',
      },
      torbox_settings_permanent_link_name: {
        ru: 'Предпочитать permanent link',
        en: 'Prefer permanent link',
        uk: 'Надавати перевагу permanent link',
        be: 'Аддаваць перавагу permanent link',
      },
      torbox_settings_permanent_link_desc: {
        ru: 'Пробовать requestdl с redirect=true и откатываться на обычный режим при ошибке.',
        en: 'Try requestdl with redirect=true and fallback to classic mode on failure.',
        uk: 'Пробувати requestdl з redirect=true і відкотитись на класичний режим при помилці.',
        be: 'Спрабаваць requestdl з redirect=true і вяртацца да звычайнага рэжыму пры памылцы.',
      },
      torbox_settings_auto_pick_name: {
        ru: 'Автовыбор файла (фильмы)',
        en: 'Auto-pick file (movies)',
        uk: 'Автовибір файла (фільми)',
        be: 'Аўтавыбар файла (фільмы)',
      },
      torbox_settings_auto_pick_desc: {
        ru: 'Для фильмов выбирать лучший видеофайл автоматически (крупнейший, без sample/trailer).',
        en: 'For movies, auto-select the best video file (largest, excluding sample/trailer).',
        uk: 'Для фільмів автообирати найкращий відеофайл (найбільший, без sample/trailer).',
        be: 'Для фільмаў выбіраць найлепшы відэафайл аўтаматычна (найбуйнейшы, без sample/trailer).',
      },
      torbox_settings_quality_order_name: {
        ru: 'Приоритет качества',
        en: 'Quality priority',
        uk: 'Пріоритет якості',
        be: 'Прыярытэт якасці',
      },
      torbox_settings_quality_order_desc: {
        ru: 'Порядок через запятую: 4K,FHD,HD,SD. Используется как tie-break при сортировке.',
        en: 'Comma-separated order: 4K,FHD,HD,SD. Used as tie-break during sorting.',
        uk: 'Порядок через кому: 4K,FHD,HD,SD. Використовується як tie-break під час сортування.',
        be: 'Парадак праз коску: 4K,FHD,HD,SD. Выкарыстоўваецца як tie-break пры сартаванні.',
      },
      torbox_settings_audio_langs_name: {
        ru: 'Языки аудио',
        en: 'Audio languages',
        uk: 'Мови аудіо',
        be: 'Мовы аўдыя',
      },
      torbox_settings_audio_langs_desc: {
        ru: 'Раздачи на этих языках — первыми; ▶ Play берёт из них, плеер запускается на этой дорожке.',
        en: 'Sources in these languages first; ▶ Play picks among them and the player starts on them.',
        uk: 'Роздачі цими мовами — першими; ▶ Play бере з них, плеєр стартує на цій доріжці.',
        be: 'Раздачы на гэтых мовах — першымі; ▶ Play бярэ з іх, плэер запускаецца на гэтай дарожцы.',
      },
      torbox_settings_video_codecs_name: {
        ru: 'Предпочтительные видео кодеки',
        en: 'Preferred video codecs',
        uk: 'Бажані відеокодеки',
        be: 'Пажаданыя відэакодэкі',
      },
      torbox_settings_video_codecs_desc: {
        ru: 'Список кодеков через запятую (например: HEVC,AV1,H264).',
        en: 'Comma-separated codecs (for example: HEVC,AV1,H264).',
        uk: 'Список кодеків через кому (наприклад: HEVC,AV1,H264).',
        be: 'Спіс кодэкаў праз коску (напрыклад: HEVC,AV1,H264).',
      },
      torbox_settings_excluded_trackers_name: {
        ru: 'Исключить трекеры',
        en: 'Exclude trackers',
        uk: 'Виключити трекери',
        be: 'Выключыць трэкеры',
      },
      torbox_settings_excluded_trackers_desc: {
        ru: 'Трекеры через запятую будут исключены из результатов.',
        en: 'Comma-separated trackers will be excluded from results.',
        uk: 'Трекери через кому будуть виключені з результатів.',
        be: 'Трэкеры праз коску будуць выключаны з вынікаў.',
      },
      torbox_settings_debug_overlay_name: {
        ru: 'Debug overlay',
        en: 'Debug overlay',
        uk: 'Debug overlay',
        be: 'Debug overlay',
      },
      torbox_settings_debug_overlay_desc: {
        ru: 'Показывать на экране текущую зону/индекс фокуса и selector.',
        en: 'Show current focus zone/index and selector on screen.',
        uk: 'Показувати на екрані поточну зону/індекс фокуса та selector.',
        be: 'Паказваць на экране бягучую зону/індэкс фокусу і selector.',
      },
      torbox_settings_export_diag_name: {
        ru: 'Экспорт диагностики',
        en: 'Export diagnostics',
        uk: 'Експорт діагностики',
        be: 'Экспарт дыягностыкі',
      },
      torbox_settings_export_diag_desc: {
        ru: 'Скопировать JSON-отчет (версия, настройки без ключа, последний error, последние логи).',
        en: 'Copy JSON report (version, settings without key, last error, recent logs).',
        uk: 'Скопіювати JSON-звіт (версія, налаштування без ключа, остання помилка, останні логи).',
        be: 'Скапіраваць JSON-справаздачу (версія, налады без ключа, апошні error, апошнія логі).',
      },
      torbox_diag_copied: {
        ru: 'Диагностика скопирована в буфер обмена',
        en: 'Diagnostics copied to clipboard',
        uk: 'Діагностику скопійовано у буфер обміну',
        be: 'Дыягностыка скапіравана ў буфер абмену',
      },
      torbox_diag_copy_failed: {
        ru: 'Не удалось скопировать диагностику',
        en: 'Failed to copy diagnostics',
        uk: 'Не вдалося скопіювати діагностику',
        be: 'Не ўдалося скапіраваць дыягностыку',
      },
    });

    // Templates used by the component
    function addTemplates() {
      Lampa.Template.add(
        'torbox_item',
        '<div class="torbox-item selector" data-hash="{hash}">' +
          '<div class="torbox-item__title">{last_played_icon}{icon} {title}</div>' +
          '<div class="torbox-item__file">{file_line}</div>' +
          '<div class="torbox-item__main-info">{info_formated}</div>' +
          '<div class="torbox-item__meta">{meta_formated}</div>' +
          '{tech_bar_html}' +
        '</div>'
      );
      Lampa.Template.add('torbox_empty', '<div class="empty"><div class="empty__text">{message}</div></div>');
      Lampa.Template.add(
        'torbox_watched_item',
        '<div class="torbox-watched-item selector">' +
          '<div class="torbox-watched-item__icon"><svg viewBox="0 0 24 24"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 14.5V7.5l5.25 3.5L11 16.5z" fill="currentColor"></path></svg></div>' +
          '<div class="torbox-watched-item__body">' +
            '<div class="torbox-watched-item__title">{title}</div>' +
            '<div class="torbox-watched-item__info">{info}</div>' +
          '</div>' +
        '</div>'
      );
      Lampa.Template.add(
        'torbox_episode_item',
        '<div class="torbox-file-item selector" data-file-id="{file_id}">' +
          '<div class="torbox-file-item__body">' +
            '<div class="torbox-file-item__title">{title}</div>' +
            '<div class="torbox-file-item__subtitle">{size}</div>' +
          '</div>' +
          '<div class="torbox-file-download selector" role="button" aria-label="{download_label}">⬇</div>' +
        '</div>'
      );
    }

    // Settings (keeps original keys and public surface)
    function addSettings() {
      if (!Lampa.SettingsApi) return;
      Lampa.SettingsApi.addComponent({ component: 'torbox_enh', name: 'TorBox', icon: ICON });

      const params = [
        {
          // Same Lampa.Storage key as online_mod's field, so both plugins share one value.
          key: 'online_mod_alloha_server',
          name: translate('torbox_settings_server_name'),
          desc: translate('torbox_settings_server_desc'),
          type: 'input',
          default: '',
          placeholder: 'https://xxx.trycloudflare.com',
          get: () => normalizeHelperServer(Lampa.Storage.get('online_mod_alloha_server', '')),
          set: (v) => Lampa.Storage.set('online_mod_alloha_server', normalizeHelperServer(v)),
        },
        {
          key: 'torbox_proxy_url',
          name: translate('torbox_settings_proxy_name'),
          desc: translate('torbox_settings_proxy_desc'),
          type: 'input',
          default: '',
          get: () => Config.proxyUrl,
          set: (v) => (Config.proxyUrl = String(v || '').trim()),
        },
        {
          key: 'torbox_playlist_mode',
          name: translate('torbox_settings_playlist_name'),
          desc: translate('torbox_settings_playlist_desc'),
          type: 'select',
          values: {
            auto: translate('torbox_settings_playlist_auto'),
            on: translate('torbox_settings_playlist_on'),
            off: translate('torbox_settings_playlist_off'),
          },
          default: 'auto',
          get: () => Store.get('torbox_playlist_mode', 'auto'),
          set: (v) => Store.set('torbox_playlist_mode', ['auto', 'on', 'off'].includes(v) ? v : 'auto'),
        },
        {
          // LampaX Settings "Torrent parsers": off by default
          key: 'torbox_parsers',
          name: translate('torbox_settings_parsers_name'),
          desc: translate('torbox_settings_parsers_desc'),
          type: 'select',
          values: { on: translate('torbox_settings_playlist_on'), off: translate('torbox_settings_playlist_off') },
          default: 'off',
          get: () => Store.get('torbox_parsers', 'off'),
          set: (v) => Store.set('torbox_parsers', v === 'on' ? 'on' : 'off'),
        },
        {
          // LampaX Settings "Comet" (b3a8735): on by default
          key: 'torbox_comet',
          name: translate('torbox_settings_comet_name'),
          desc: translate('torbox_settings_comet_desc'),
          type: 'select',
          values: { on: translate('torbox_settings_playlist_on'), off: translate('torbox_settings_playlist_off') },
          default: 'on',
          get: () => Store.get('torbox_comet', 'on'),
          set: (v) => Store.set('torbox_comet', v === 'off' ? 'off' : 'on'),
        },
        {
          // LampaX Settings «Play picks» (3d34c76): a film's button starts the biggest cached release at once
          key: 'torbox_play_picks',
          name: translate('torbox_settings_picks_name'),
          desc: translate('torbox_settings_picks_desc'),
          type: 'select',
          values: { best: translate('torbox_settings_picks_best'), ask: translate('torbox_settings_picks_ask') },
          default: 'best',
          get: () => Store.get('torbox_play_picks', 'best'),
          set: (v) => Store.set('torbox_play_picks', v === 'ask' ? 'ask' : 'best'),
        },
        {
          key: 'torbox_api_key',
          name: translate('torbox_settings_api_name'),
          desc: translate('torbox_settings_api_desc'),
          type: 'input',
          default: '',
          get: () => Config.apiKey,
          set: (v) => (Config.apiKey = String(v || '').trim()),
          mask: true,
        },
      ];

      // Settings → TorrServer: the Docker image's own TorrServer or Lampa's links (lampa-defaults.js sets them up at start)
      if (helper()) {
        Lampa.SettingsApi.addParam({
          component: 'server',
          param: { name: 'lx_ts_builtin', type: 'trigger', default: true },
          field: { name: translate('torbox_ts_builtin_name'), description: translate('torbox_ts_builtin_desc') },
          // first in the section, above Lampa's links (onRender runs before the field is in the section)
          onRender: (field) => setTimeout(() => { if (field.parent().length) field.parent().prepend(field); }),
          onChange: (v) => {
            const on = v === true || v === 'true';
            if (on) Lampa.Storage.set('torrserver_url_two', helper() + '/ts');
            else if (/\/ts\/?$/.test(Lampa.Storage.get('torrserver_url_two', ''))) Lampa.Storage.set('torrserver_url_two', '');
            Lampa.Storage.set('torrserver_use_link', on ? 'two' : 'one');
          },
        });
      }

      // Settings → TorrServer: the built-in TorrServer's cache, preload and connections, read from it and set on it at once
      // (server/torrserver.mjs lets only these through); Lampa's storage only mirrors them for the select
      const TS_FIELDS = [
        { name: 'lx_ts_cache', key: 'CacheSize', title: 'torbox_ts_cache', values: { 64: '64 MB', 128: '128 MB', 256: '256 MB', 512: '512 MB', 1024: '1 GB' }, def: '256', toTs: (v) => +v * 1048576, fromTs: (v) => String(Math.round(v / 1048576)) },
        { name: 'lx_ts_preload', key: 'PreloadCache', title: 'torbox_ts_preload', values: { 0: '0%', 25: '25%', 50: '50%', 75: '75%', 95: '95%' }, def: '50', toTs: (v) => +v, fromTs: (v) => String(v) },
        { name: 'lx_ts_conns', key: 'ConnectionsLimit', title: 'torbox_ts_conns', values: { 25: '25', 50: '50', 100: '100', 200: '200' }, def: '100', toTs: (v) => +v, fromTs: (v) => String(v) },
      ];
      const tsSettings = (body) => fetch(helper() + '/ts/settings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
        .then((r) => (r.ok ? r.json().catch(() => ({})) : Promise.reject(new Error('TorrServer ' + r.status))));
      TS_FIELDS.forEach((f) => {
        Lampa.SettingsApi.addParam({
          component: 'server',
          param: { name: f.name, type: 'select', values: f.values, default: f.def },
          field: { name: translate(f.title), description: translate(f.title + '_d') },
          onRender: (field) => {
            if (!TorrServer.ours()) return field.hide();
            // the server's own value, not what this device chose last
            tsSettings({ action: 'get' }).then((cur) => {
              const v = cur && cur[f.key] != null ? f.fromTs(cur[f.key]) : '';
              if (!v) return;
              Lampa.Storage.set(f.name, v);
              field.find('.settings-param__value').text(f.values[v] || v);
            }, () => {});
          },
          onChange: (v) => {
            tsSettings({ action: 'set', sets: { [f.key]: f.toTs(v) } }).then(
              () => Lampa.Noty.show(translate('torbox_ts_saved')),
              (e) => Lampa.Noty.show(translate('torbox_ts_not_saved') + ': ' + e.message)
            );
          },
        });
      });

      // Smart stream (server/smart.mjs): only when the page's own helper is the TorrServer
      Lampa.SettingsApi.addParam({
        component: 'torbox_enh',
        param: { name: 'torbox_smart_gpu', type: 'trigger', default: false },
        field: { name: translate('torbox_smart_gpu_name'), description: '…' }, // non-empty, or Lampa renders no description line to fill
        onRender: (field) => {
          if (!TorrServer.ours()) return field.hide();
          TorrServer.gpuStatus().then((t) => field.find('.settings-param__descr').text(t));
        },
      });
      Lampa.SettingsApi.addParam({
        component: 'torbox_enh',
        param: { name: 'torbox_smart_maxh', type: 'select', values: { 2160: '2160p', 1440: '1440p', 1080: '1080p', 720: '720p', 480: '480p' }, default: '1080' },
        field: { name: translate('torbox_smart_maxh_name') },
        onRender: (field) => { if (!TorrServer.ours()) field.hide(); },
      });

      // Settings.java:402-410: «Audio languages», a sheet of All languages and checks; ▶ Play picks among them and the player starts on them
      Lampa.SettingsApi.addParam({
        component: 'torbox_enh',
        param: { name: 'torbox_pref_audio_langs_row', type: 'static', default: '' },
        field: { name: translate('torbox_settings_audio_langs_name'), description: translate('torbox_settings_audio_langs_desc') },
        onRender: (field) => {
          const show = () => field.find('.settings-param__value').text(getPreferredAudioLangs().join(', ') || translate('torbox_filter_all'));
          show();
          field.on('hover:enter', () => {
            const now = new Set(getPreferredAudioLangs());
            const done = () => { show(); Lampa.Controller.toggle('settings_component'); };
            Lampa.Select.show({
              title: translate('torbox_settings_audio_langs_name'),
              items: [
                { title: translate('torbox_filter_all'), all: true, selected: !now.size },
                ...['RU', 'UK', 'EN'].map((c) => ({ title: c === 'UK' ? 'UA' : c, code: c, checkbox: true, checked: now.has(c) })),
              ],
              onBack: done,
              onCheck: (a) => { now.has(a.code) ? now.delete(a.code) : now.add(a.code); setPreferredAudioLangs([...now].join(',')); },
              onSelect: (a) => { if (a.all) setPreferredAudioLangs(''); done(); },
            });
          });
        },
      });

      params.forEach((p) => {
        let currentField = null;
        Lampa.SettingsApi.addParam({
          component: 'torbox_enh',
          param: { name: p.key, type: p.type, values: p.values || '', default: p.default },
          field: { name: p.name, description: p.desc },
          onChange: (v) => {
            const value = typeof v === 'object' ? v.value : v;
            const sanitized = p.set ? p.set(value) : value;
            if (currentField && currentField.length) {
              const input = currentField.find('input');
              if (input.length) input.val(p.get());
            }
            return sanitized;
          },
          onRender: (field) => {
            currentField = field;
            const input = field.find('input');
            if (input.length) {
              input.val(p.get());
              if (p.mask) input.attr('type', 'password');
              if (p.inputmode) input.attr('inputmode', p.inputmode);
              if (p.placeholder) input.attr('placeholder', p.placeholder);
            }
            if (typeof p.render === 'function') p.render(field);
          },
        });
      });
    }

    function boot() {
      Lampa.Component.add('torbox_main', MainComponent);
      addTemplates();
      addSettings();

      if (fullListener) Lampa.Listener.remove('full', fullListener);
      fullListener = (e) => {
        if (e.type !== 'complite' || !e.data?.movie) return;
        const root = e.object?.activity?.render?.();
        if (!root?.length || root.find('.view--torbox').length) return;

        const picks = playPicks(e.data.movie);
        const btn = $(
          `<div class="full-start__button selector view--torbox" data-subtitle="TorBox">${ICON}<span>${picks ? translate('torbox_play') : translate('torbox_watch_torrent')}</span></div>`
        );
        btn.on('hover:enter', () => launchTorBox(e.data.movie || {}, playPicks(e.data.movie)));

        // Visible row, right after online_mod's button (or first if it isn't there yet).
        const row = root.find('.full-start-new__buttons, .full-start__buttons').first();
        const online = row.find('.view--online_mod');
        if (online.length) online.after(btn);
        else if (row.length) row.prepend(btn);
        else {
          const torrentBtn = root.find('.view--torrent');
          torrentBtn.length ? torrentBtn.after(btn) : root.find('.full-start__play').after(btn);
        }
      };
      Lampa.Listener.follow('full', fullListener);

      // Scoped styles (inject once)
      if (!document.getElementById('torbox-stable-styles')) {
        const css = document.createElement('style');
        css.id = 'torbox-stable-styles';
        css.textContent = `
          .torbox-list-container { display:block; padding:1em; }
          /* LampaX's source list (SourcesScreen): no poster column, a head, glass buttons, rows that draw nothing at rest and turn white under focus (as online_mod's «Где смотреть») */
          .torbox-screen .explorer__left { display:none; }
          .torbox-screen .explorer__files { width:100%; }
          .torbox-screen .explorer__files-head { padding:1.3em 1.5em 0; }
          .torbox-screen .explorer__files-head .scroll { padding-top:0; padding-bottom:0; }
          .torbox-screen .torbox-list-container { padding-top:0; }
          .torbox-head { padding:0 0 .7em; }
          .torbox-screen .torbox-ep-current { display:none; } /* the head says it, with the episode's name */
          .torbox-head__title { font-size:1.6em; font-weight:800; line-height:1.2; }
          .torbox-head__sub { margin-top:.25em; font-size:.95em; opacity:.6; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
          .torbox-screen .torrent-filter { flex-wrap:wrap; padding-bottom:0; }
          .torbox-screen .torrent-filter .simple-button, .torbox-screen .torrent-filter .torbox-cached-toggle { margin:0 .6em .6em 0; padding:0 1.3em; min-height:2.6em; display:inline-flex; align-items:center; justify-content:center; font-size:1.1em; font-weight:600; border-radius:1.5em; background:rgba(255,255,255,.08); color:inherit; transition:transform .15s, background-color .15s; }
          .torbox-screen .torrent-filter .simple-button.focus, .torbox-screen .torrent-filter .simple-button:hover, .torbox-screen .torrent-filter .torbox-cached-toggle.focus { background:#fff; color:#000; transform:scale(1.03); }
          body:not(.true--mobile):not(.touch-device) .torbox-screen .torrent-filter .filter--back { display:none; }
          .torbox-screen .filter--search > span, .torbox-screen .filter--search::after { margin-top:-.2em; }
          .torbox-screen .torbox-cached-toggle__label { margin:0; padding:0; background:none; font-size:1em; font-weight:600; }
          .torbox-screen .torbox-cached-toggle__icon { font-size:1.2em; }
          .torbox-screen .filter--search svg { display:none; }
          .torbox-screen .filter--search::after { content:attr(data-label); }
          .torbox-screen .filter--search div { display:none; }
          .torbox-screen .filter--filter > div { background:rgba(255,255,255,.18); }
          .torbox-screen .filter--filter.focus > div { background:rgba(0,0,0,.12); }
          .torbox-item { position:relative; padding:.7em 1.2em; margin:0 0 .45em 0; border-radius:1em; background:transparent; cursor:pointer; transition:transform .15s, background-color .15s; border:0; overflow:hidden; }
          .torbox-item:last-child { margin-bottom:0; }
          .torbox-item:hover, .torbox-item.focus,
          .torbox-watched-item:hover, .torbox-watched-item.focus,
          .torbox-file-item:hover, .torbox-file-item.focus {
            background:#fff; color:#111; transform:scale(1.012);
            box-shadow:0 .8em 2em rgba(0,0,0,.4);
          }
          .torbox-item__title { font-weight:600; margin-bottom:.3em; font-size:1.1em; line-height:1.35; display:flex; align-items:center; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
          .torbox-item__icon { margin-right:.4em; font-style:normal; }
          .torbox-item__icon--on { color:#2ecc71; }
          .torbox-item__icon--off { color:#8a8a8a; }
          .torbox-item.focus .torbox-item__icon--on, .torbox-item:hover .torbox-item__icon--on { color:#0a7d3e; }
          .torbox-item.focus .torbox-item__icon--off, .torbox-item:hover .torbox-item__icon--off { color:#4a4a4a; }
          .torbox-item__last-played-icon { display:inline-flex; width:1.1em; height:1.1em; margin-right:.5em; color:var(--color-second); }
          .torbox-item__last-played-icon svg{ width:100%; height:100%; }
          .torbox-item__file { font-size:.9em; opacity:.55; line-height:1.35; margin-bottom:.25em; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
          .torbox-item__file:empty { display:none; }
          .torbox-item__icon svg { vertical-align:-.12em; }
          .torbox-item__main-info { font-size:.95em; opacity:.72; line-height:1.4; margin-bottom:.25em; }
          .torbox-item__meta { font-size:.88em; opacity:.55; line-height:1.4; margin-bottom:.4em; }
          .torbox-item.focus .torbox-item__main-info span:first-of-type, .torbox-item:hover .torbox-item__main-info span:first-of-type { color:#0a7d3e !important; }
          .torbox-item.focus .torbox-item__main-info span:last-of-type, .torbox-item:hover .torbox-item__main-info span:last-of-type { color:#c0392b !important; }
          .torbox-item__progress { position:absolute; left:0; right:0; bottom:0; height:3px; background:rgba(255,255,255,.22); }
          .torbox-item__progress > div { height:100%; background:var(--color-primary); }
          .torbox-ep-season { font-weight:700; font-size:1.05em; opacity:.85; margin:1.1em 0 .6em; }
          .torbox-ep-item { display:flex; align-items:center; gap:.9em; padding:.5em; }
          .torbox-ep-thumb { flex:0 0 9.4em; width:9.4em; aspect-ratio:16/9; border-radius:.45em; overflow:hidden; background:rgba(255,255,255,.08); }
          .torbox-ep-thumb img { width:100%; height:100%; object-fit:cover; display:block; }
          .torbox-ep-body { flex:1 1 auto; min-width:0; }
          .torbox-ep-sub { font-size:.82em; opacity:.6; }
          .torbox-ep-continue { display:inline-block; margin-left:.6em; padding:.1em .45em; border-radius:.35em; background:var(--color-primary); color:#000; font-size:.8em; font-weight:700; }
          .torbox-ep-current { padding:.45em .6em; margin:0 0 .7em; border-left:3px solid var(--color-primary); font-weight:700; opacity:.95; }
          .torbox-back-item { opacity:.8; }
          .torbox-back-item__icon { display:inline-block; margin-right:.4em; font-size:1.2em; }
          .torbox-season-item { padding:.7em .5em; }
          .torbox-item__tech-bar { display:flex; flex-wrap:wrap; align-items:center; gap:.45em 1em; margin:.3em 0 0; padding:0; font-size:.82em; font-weight:600; }
          .torbox-tags__group { display:inline-flex; flex-wrap:wrap; align-items:center; gap:.35em; }
          .torbox-tags__icon { font-size:1.1em; margin-right:.1em; }
          .torbox-tags__studios { opacity:.85; font-weight:500; }
          .torbox-tag { padding:.2em .5em; border-radius:.4em; color:#fff; line-height:1.2; white-space:nowrap; }
          .torbox-tag--res { background:#2563eb; }
          .torbox-tag--hdr { background:linear-gradient(45deg,#f59e0b,#fbbf24); color:#1a1a1a; }
          .torbox-tag--dv { background:linear-gradient(45deg,#4b0082,#8a2be2); }
          .torbox-tag--codec { background:#16a34a; }
          .torbox-tag--source { background:rgba(255,255,255,.16); }
          .torbox-tag--bad { background:#dc2626; }
          .torbox-tag--lang { background:#f8fafc; color:#111; letter-spacing:.04em; }
          .torbox-tag--voice { background:#db2777; }
          .torbox-tag--sound { background:#ea580c; }
          .torbox-tag--sub { background:#0d9488; letter-spacing:.04em; }
          .torbox-item.focus .torbox-tag--source { background:rgba(0,0,0,.25); }
          .torbox-item.focus .torbox-tag--lang { box-shadow:0 0 0 1px rgba(0,0,0,.35); }
          .torbox-cached-toggle { display:inline-flex; align-items:center; justify-content:center; border:2px solid transparent; transition:.2s; gap:.5em; padding:0 .8em; min-height:2.5em; }
          .torbox-cached-toggle__icon { font-size:1.5em; line-height:1; }
          .torbox-cached-toggle__label { font-size:.85em; font-weight:500; white-space:nowrap; }
          .torbox-cached-toggle.focus, .torbox-cached-toggle:hover {
            background:var(--color-primary); color:var(--color-background); border-color:rgba(255,255,255,.28);
          }
          /* "Cached only" engaged: subtle accent border, NOT the selection fill, so it
             is not mistaken for keyboard focus (the ⚡ icon + label already show state). */
          .torbox-cached-toggle.torbox-cached-toggle--active:not(.focus):not(:hover) {
            border-color:var(--color-second);
          }
          .torbox-file-item { display:flex; justify-content:space-between; align-items:center; gap:1em; padding:1em 1.2em; margin-bottom:1em; border-radius:.8em; background:var(--color-background-light); transition:.25s; border:2px solid transparent; }
          .torbox-file-item__body { min-width:0; flex:1 1 auto; }
          .torbox-file-item__title { font-weight:600; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
          .torbox-file-item__subtitle { font-size:.9em; opacity:.75; }
          .torbox-file-download { flex:0 0 2.4em; width:2.4em; height:2.4em; display:flex; align-items:center; justify-content:center; border-radius:.5em; border:2px solid rgba(255,255,255,.18); background:rgba(0,0,0,.12); color:inherit; font-size:1.05em; line-height:1; }
          .torbox-file-download:hover, .torbox-file-download.focus { background:var(--color-second); color:var(--color-background); border-color:rgba(255,255,255,.35); }
          .torbox-file-download--loading { opacity:.55; pointer-events:none; }
          .torbox-file-item--last-played { border-left:4px solid var(--color-second); }
          .torbox-file-item--watched { color:#8a8a8a; }
          .torbox-watched-item { display:flex; align-items:center; padding:1em; margin-bottom:1em; border-radius:.8em; background:var(--color-background-light); border-left:4px solid var(--color-second); transition:.25s; border:2px solid transparent; }
          .torbox-watched-item__icon { flex-shrink:0; margin-right:1em; }
          .torbox-watched-item__icon svg{ width:2em; height:2em; }
          .torbox-watched-item__title { font-weight:600; }
          .torbox-watched-item__info { font-size:.9em; opacity:.75; }
        `;
        document.head.appendChild(css);
      }

      try {
        const plugins = Lampa?.Manifest?.plugins;
        const alreadyRegistered = Array.isArray(plugins)
          ? plugins.some((plugin) => plugin && plugin.name === manifest.name)
          : false;
        if (!alreadyRegistered) {
          Lampa.Manifest.plugins = manifest;
        }
      } catch (e) {
        // Fallback for non-standard builds where plugins setter is unavailable.
        LOG('Manifest registration fallback', e?.message || e);
        try {
          Lampa.Manifest.plugins[manifest.name] = manifest;
        } catch {}
      }
      LOG('TorBox plugin ready', manifest.version);
    }

    if (window.Lampa?.Activity) {
      boot();
    } else {
      const bootOnce = Lampa.Listener.follow('app', (e) => {
        if (e.type === 'ready') {
          boot();
          Lampa.Listener.remove('app', bootOnce);
        }
      });
    }
  })();
})();
} catch (torboxFatalError) {
  try {
    console.error('[TorBox] fatal boot error', torboxFatalError);
  } catch {}
  try {
    const msg = torboxFatalError && torboxFatalError.stack ? torboxFatalError.stack : String(torboxFatalError);
    localStorage.setItem('torbox_boot_error', msg);
  } catch {}
  try {
    if (window.Lampa?.Noty) {
      Lampa.Noty.show('TorBox boot error: ' + (torboxFatalError?.message || torboxFatalError), { type: 'error' });
    }
  } catch {}
}

// Settings → Остальное → «Тест скорости», as LampaX's (0af4c37): Cloudflare's test file downloaded for 8 seconds over
// 4 connections; the line says Mbit/s, the speed this device gets from the internet (the line and the Wi-Fi together).
(function () {
  'use strict';

  // The Russian text -> [English, Ukrainian, Belarusian]; any other interface language reads English
  var SAY = {
    'Недоступно': ['Not reachable', 'Недоступно', 'Недаступна'],
    'Мбит/с': ['Mbps', 'Мбіт/с', 'Мбіт/с'],
    'OK качает файл с Cloudflare 8 секунд по 4 соединениям (до ~100 МБ и больше трафика на быстрой линии): скорость, которую это устройство получает из интернета': ['OK downloads from Cloudflare for 8 seconds over 4 connections (up to ~100 MB or more of traffic on a fast line): the speed this device gets from the internet', 'OK завантажує файл із Cloudflare 8 секунд через 4 з’єднання (до ~100 МБ і більше трафіку на швидкій лінії): швидкість, яку цей пристрій отримує з інтернету', 'OK спампоўвае файл з Cloudflare 8 секунд праз 4 злучэнні (да ~100 МБ і больш трафіку на хуткай лініі): хуткасць, якую гэта прылада атрымлівае з інтэрнэту'],
    'Тестирование…': ['Testing…', 'Тестування…', 'Тэставанне…'],
    'Тест скорости': ['Speed test', 'Тест швидкості', 'Тэст хуткасці']
  };
  function T(ru) {
    var lang = Lampa.Storage.get('language', 'ru'), said = SAY[ru];
    return lang === 'ru' || !said ? ru : said[lang === 'uk' ? 1 : lang === 'be' ? 2 : 0];
  }

  if (window.lx_speedtest_plugin) return;
  window.lx_speedtest_plugin = true;

  var FILE = 'https://speed.cloudflare.com/__down?bytes=8000000'; // 8 MB a request (LampaX asks 25 MB; a headless Chrome behind a proxy reset anything over ~9 MB); Cloudflare refuses more than 50 MB
  var MS = 8000, STREAMS = 4, NAME = 'lx_speedtest';

  // @module speedtest-core
  // The pure half (tools/speedtest.test.mjs): bytes over ms to Mbit/s, and LampaX's line for it (Net.speedLine)
  function mbps(bytes, ms) {
    return ms > 0 ? bytes * 8 / 1000 / ms : 0;
  }
  function speedLine(v) {
    if (!(v > 0)) return T('Недоступно');
    return (v < 10 ? v.toFixed(1) : String(Math.round(v))) + ' ' + T('Мбит/с');
  }
  // @end speedtest-core

  var line = '', running = false;
  function show() {
    // the row is in the DOM only while Settings is open on it
    $('.settings-param[data-name="' + NAME + '"] .settings-param__descr').text(line || descr());
  }
  function descr() {
    return T('OK качает файл с Cloudflare 8 секунд по 4 соединениям (до ~100 МБ и больше трафика на быстрой линии): скорость, которую это устройство получает из интернета');
  }

  // one connection: the file again and again until the deadline, bytes counted as they come
  function stream(end, count, ctl) {
    var next = function () {
      if (Date.now() >= end) return Promise.resolve();
      return fetch(FILE + '&r=' + Math.random(), { cache: 'no-store', signal: ctl.signal }).then(function (r) {
        var reader = r.body.getReader();
        var pump = function () {
          return reader.read().then(function (x) {
            if (x.done) return next();
            count(x.value.length);
            if (Date.now() >= end) {
              ctl.abort();
              return;
            }
            return pump();
          });
        };
        return pump();
      });
    };
    return next().catch(function () {}); // this connection is done; the others go on
  }

  function test() {
    if (running) return;
    if (typeof fetch !== 'function' || !window.AbortController) {
      line = speedLine(0);
      return show();
    }
    running = true;
    line = T('Тестирование…');
    show();
    var bytes = 0, start = Date.now(), end = start + MS, ctl = new AbortController(), all = [];
    for (var i = 0; i < STREAMS; i++) all.push(stream(end, function (n) { bytes += n; }, ctl));
    setTimeout(function () { ctl.abort(); }, MS); // a stalled connection ends with the deadline too
    Promise.all(all).then(function () {
      running = false;
      line = speedLine(mbps(bytes, Math.min(Date.now(), end) - start));
      show();
    });
  }

  function start() {
    Lampa.SettingsApi.addParam({
      component: 'more',
      param: { name: NAME, type: 'button' },
      field: { name: T('Тест скорости'), description: descr() },
      onChange: test
    });
    Lampa.Settings.listener.follow('open', function (e) {
      if (e.name === 'more' && line) setTimeout(show, 0);
    });
  }

  if (window.appready) start();
  else {
    Lampa.Listener.follow('app', function (e) {
      if (e.type === 'ready') start();
    });
  }
})();

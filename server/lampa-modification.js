// Lampa loads ./plugins/modification.js on every start; the Docker image puts this file there.
// It installs the plugin bundle from the same server (the server address is set by defaults.js).
(function () {
  // Lampa runs this file several times per start: ultra.js guards itself, but would still be downloaded each time.
  if (window.lampa_docker_ultra) return;
  window.lampa_docker_ultra = true;
  Lampa.Utils.putScriptAsync([location.origin + '/ultra.js'], function () {});
  // A newer version of the server is told once on each device (server/update.mjs): in Docker nothing else can tell it.
  function update() {
    var net = new Lampa.Reguest();
    net.silent(location.origin + '/update', function (u) {
      if (!u || !u.latest || localStorage.getItem('lx_server_told') === u.latest) return;
      localStorage.setItem('lx_server_told', u.latest);
      var say = {
        ru: 'Вышла новая версия сервера LampaX: {v}. Обновите его там, где он запущен.',
        uk: 'Вийшла нова версія сервера LampaX: {v}. Оновіть його там, де він запущений.',
        be: 'Выйшла новая версія сервера LampaX: {v}. Абнавіце яго там, дзе ён запушчаны.',
        en: 'LampaX Server {v} is out. Update it where it runs.'
      };
      Lampa.Noty.show((say[Lampa.Storage.get('language', 'ru')] || say.en).replace('{v}', u.latest), { time: 10000 });
    });
  }
  // once Lampa is up: its start screen covers a message
  if (window.appready) update();
  else Lampa.Listener.follow('app', function (e) { if (e.type === 'ready') update(); });
})();

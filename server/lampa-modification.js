// Lampa loads ./plugins/modification.js on every start; the Docker image puts this file there.
// It installs the plugin bundle from the same server and points the plugins at this server,
// unless the user already entered another address in «Адрес своего сервера».
(function () {
  // Lampa runs this file several times per start: ultra.js guards itself, but would still be downloaded each time.
  if (window.lampa_docker_ultra) return;
  window.lampa_docker_ultra = true;
  if (!Lampa.Storage.get('online_mod_alloha_server', '')) Lampa.Storage.set('online_mod_alloha_server', location.origin);
  Lampa.Utils.putScriptAsync([location.origin + '/ultra.js'], function () {});
})();

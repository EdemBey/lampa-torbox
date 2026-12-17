// Lampa loads ./plugins/modification.js on every start; the Docker image puts this file there.
// It installs the plugin bundle from the same server (the server address is set by defaults.js).
(function () {
  // Lampa runs this file several times per start: ultra.js guards itself, but would still be downloaded each time.
  if (window.lampa_docker_ultra) return;
  window.lampa_docker_ultra = true;
  Lampa.Utils.putScriptAsync([location.origin + '/ultra.js'], function () {});
})();

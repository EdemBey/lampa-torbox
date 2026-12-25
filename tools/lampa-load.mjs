// Opens the served Lampa in a real Chrome and fails when ultra.js throws or does not run to its end: `node --check` sees syntax
// only, and one plugin that throws as it loads stops every plugin after it, for every user.
//   node tools/lampa-load.mjs http://127.0.0.1:8790        (CHROME: the browser, when it is not where it usually is)
// The browser reaches this server only: no other site's outage can fail it.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const url = process.argv[2];
const chrome = process.env.CHROME || (process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : 'google-chrome');
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'lampa-load-'));
const proc = spawn(chrome, ['--headless', '--no-sandbox', '--remote-debugging-port=0', '--user-data-dir=' + profile, '--window-size=1400,800',
  '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
let failed;
try {
  const port = await new Promise((ok, no) => {
    let err = '';
    proc.stderr.on('data', (d) => { err += d; const m = /DevTools listening on ws:\/\/[^:]+:(\d+)/.exec(err); if (m) ok(m[1]); });
    proc.on('error', no);
    proc.on('exit', () => no(new Error('Chrome did not start: ' + err.slice(-500))));
    setTimeout(() => no(new Error('Chrome gave no address in 60 s: ' + err.slice(-500))), 60000);
  });
  let tab;
  for (let i = 0; i < 40 && !tab; i++) { tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page'); if (!tab) await new Promise((r) => setTimeout(r, 250)); }
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  const waiting = {}; const errors = []; let id = 0;
  const send = (method, params = {}) => new Promise((ok) => { waiting[++id] = ok; ws.send(JSON.stringify({ id, method, params })); });
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.id) waiting[m.id](m.result);
    if (m.method === 'Runtime.exceptionThrown') { const e = m.params.exceptionDetails; errors.push(`${e.exception?.description || e.text} (${e.url}:${e.lineNumber + 1})`); }
    // caught and only logged: a guarded plugin (tools/build-ultra.mjs) that threw, and a handler of Lampa's own events that did
    if (m.method === 'Runtime.consoleAPICalled') { const s = m.params.args.map((a) => a.value ?? a.description).join(' '); if (/LampaX ultra: .* not run|send error:/.test(s)) errors.push(s); }
  };
  const ask = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true })).result?.value;
  await send('Runtime.enable'); await send('Page.enable');
  // a first start waits for a language to be picked
  await send('Page.addScriptToEvaluateOnNewDocument', { source: "localStorage.setItem('language', 'ru')" });
  await send('Page.navigate', { url });
  // the mark is the bundle's last line
  for (let i = 0; i < 120 && !errors.length && !(await ask('!!window.lx_ultra_done && !!window.appready')); i++) await new Promise((r) => setTimeout(r, 500));
  await new Promise((r) => setTimeout(r, 5000)); // what plugins do once Lampa is ready
  if (!(await ask('!!window.lx_ultra_done'))) errors.push('ultra.js did not run to its end');
  if (!(await ask('!!window.appready'))) errors.push('Lampa did not start');
  const menu = await ask(`[].map.call(document.querySelectorAll('.menu__text'), function (e) { return e.textContent }).join(', ')`);
  console.log('menu:', menu);
  failed = errors;
} finally {
  proc.removeAllListeners('exit'); proc.kill('SIGKILL');
  await new Promise((r) => setTimeout(r, 500));
  fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
}
if (failed.length) { console.error('Lampa with ultra.js failed:\n' + failed.join('\n')); process.exit(1); }
console.log('lampa-load OK');
process.exit(0);

// Drive a headless local Chrome over its debugging protocol. No packages needed (Node 22).
// Used only to render and test this folder's own files, served over local http (modules do not load from file://).
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

async function open({ width = 390, height = 844, dark = false, init = '', url = 'http://localhost:4392/' } = {}) {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'guide-test-'));
  const proc = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + path.join(work, 'profile'),
    '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files', '--no-first-run', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  process.on('exit', () => proc.kill());   // a failed test must not leave a browser running
  const browserUrl = await new Promise((resolve, reject) => {
    let log = '';
    const timer = setTimeout(() => reject(new Error('Chrome did not start: ' + log)), 20000);
    proc.stderr.on('data', (d) => {
      log += d;
      const hit = log.match(/DevTools listening on (ws:\S+)/);
      if (hit) { clearTimeout(timer); resolve(hit[1]); }
    });
  });
  const port = new URL(browserUrl).port;
  const target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });

  let next = 0;
  const waiting = new Map();
  const errors = [];
  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id) {
      const w = waiting.get(msg.id); waiting.delete(msg.id);
      if (msg.error) w.reject(new Error(msg.error.message)); else w.resolve(msg.result);
    } else if (msg.method === 'Runtime.exceptionThrown') {
      errors.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
    } else if (msg.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(msg.params.type)) {
      errors.push(msg.params.args.map((a) => a.value || a.description).join(' '));
    } else if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') {
      errors.push(msg.params.entry.text + ' ' + (msg.params.entry.url || ''));
    }
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    next += 1; waiting.set(next, { resolve, reject }); ws.send(JSON.stringify({ id: next, method, params }));
  });
  await send('Runtime.enable'); await send('Log.enable'); await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: true });
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: dark ? 'dark' : 'light' }] });

  const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  if (init) await send('Page.addScriptToEvaluateOnNewDocument', { source: init });
  await send('Page.navigate', { url });
  for (let i = 0; ; i++) {
    await sleep(100);
    if (await evaluate('document.readyState === "complete" && Boolean(window.PLAN || typeof PLAN !== "undefined")')) break;
    if (i > 150) throw new Error('page did not load: ' + errors.join('\n'));
  }
  const shot = async (file) => {
    const { data } = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(file, Buffer.from(data, 'base64'));
  };
  const close = () => { ws.close(); proc.kill(); };
  return { evaluate, shot, sleep, close, errors };
}

module.exports = { open };

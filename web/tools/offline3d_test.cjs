// The guide must still work when three.js cannot load. Run: node tools/offline3d_test.cjs
const http = require('http'), fs = require('fs'), path = require('path');
const { open } = require('./chrome.cjs');
const root = path.join(__dirname, '..');
const server = http.createServer((q, r) => {
  const rel = decodeURIComponent(q.url.split('?')[0]).replace(/^\/$/, '/index.html'), file = path.join(root, rel);
  if (/three\.module/.test(rel) || !file.startsWith(root) || !fs.existsSync(file)) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'Content-Type': rel.endsWith('.js') ? 'text/javascript' : rel.endsWith('.html') ? 'text/html' : 'application/octet-stream' });
  fs.createReadStream(file).pipe(r);
});
server.listen(0, '127.0.0.1', async () => {
  const browser = await open({ url: `http://127.0.0.1:${server.address().port}/` });
  const got = await browser.evaluate("(() => { document.querySelector('button.go').click(); return document.getElementById('main').textContent; })()");
  browser.close(); server.close();
  console.log(got ? `works without 3D (${got})` : 'FAILED: no session screen');
  process.exit(got ? 0 : 1);
});

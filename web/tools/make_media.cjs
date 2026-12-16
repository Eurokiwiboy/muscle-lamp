// Records docs/demo.gif and docs/screens.png from the running guide. Needs ffmpeg and a server on 4392 (or GUIDE_URL).
// Run from web/: node tools/make_media.cjs
const fs = require('fs'), os = require('os'), path = require('path');
const { execFileSync } = require('child_process');
const { open } = require('./chrome.cjs');

(async () => {
  const out = path.join(__dirname, '..', '..', 'docs'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'media-'));
  fs.mkdirSync(out, { recursive: true });
  const b = await open({ url: process.env.GUIDE_URL || 'http://localhost:4392/' });
  let n = 0;
  const film = async (seconds) => {   // 8 frames a second
    for (let i = 0; i < seconds * 8; i++) { const t = Date.now(); await b.shot(path.join(tmp, `f${String(n++).padStart(4, '0')}.png`)); await b.sleep(Math.max(0, 125 - (Date.now() - t))); }
  };
  const still = (name) => b.shot(path.join(tmp, name));
  const tap = (js) => b.evaluate(js + '; window.scrollTo(0, 0)');
  await b.sleep(800); await still('s1.png'); await film(1.5);
  await tap("document.querySelector('button.go').click()"); await b.sleep(1500); await still('s2.png'); await film(4);
  await tap("document.getElementById('main').click()"); await b.sleep(500); await still('s3.png'); await film(2);
  b.close();
  const ff = (args) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...args]);
  ff(['-framerate', '8', '-i', path.join(tmp, 'f%04d.png'), '-vf', 'scale=360:-1:flags=lanczos,split[a][b];[a]palettegen[p];[b][p]paletteuse=dither=bayer', '-loop', '0', path.join(out, 'demo.gif')]);
  ff(['-i', path.join(tmp, 's1.png'), '-i', path.join(tmp, 's2.png'), '-i', path.join(tmp, 's3.png'), '-filter_complex', '[0]scale=390:-1,pad=iw+24:ih:0:0:white[a];[1]scale=390:-1,pad=iw+24:ih:0:0:white[b];[2]scale=390:-1[c];[a][b][c]hstack=inputs=3', path.join(out, 'screens.png')]);
  console.log('wrote docs/demo.gif and docs/screens.png', n, 'frames', b.errors.length, 'page errors');
})();

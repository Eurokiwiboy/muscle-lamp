// Dump every demo's authored pose, frame by frame, for tools/build_clip.py. poses.js stays the single source.
//   node tools/pose_frames.cjs OUT.json [fps]
// Output is in Blender axes (x = body left, y = back, z = up), still in the solver's own units: build_clip.py
// rescales to the rig. Lying-on-the-back demos are mirrored (x flipped) because the rig lies face up by turning about
// its spine, which puts its left at -x. Keys keep their side: an earlier version also swapped L and R, which put every
// side-relative direction the wrong way round (elbows bent inwards, hands spread wider than authored; found 12 Dec).
const fs = require('fs');
const path = require('path');
const FORM = require(path.join(__dirname, '..', 'poses.js'));
const MUSCLES = require(path.join(__dirname, '..', 'muscles.js'));

const out = process.argv[2];
const fps = Number(process.argv[3] || 30);
if (!out) throw new Error('usage: node tools/pose_frames.cjs OUT.json [fps]');

// three.js view angles and default views from figure.js, so the clips frame each demo the same way
const { VIEWS, DEFAULT_VIEW } = require(path.join(__dirname, '..', 'figure.js')).FIGURE;

const toBlender = (v, mirror) => [mirror ? -v[2] : v[2], -v[0], v[1]];
const swap = (k) => k;   // see the header: sides are no longer swapped

const demos = {};
for (const d of FORM.DEMOS) {
  const mirror = Boolean(d.supine);
  const total = d.keys[d.keys.length - 1][0];
  const n = Math.round(total * fps);
  const frames = [];
  for (let i = 0; i < n; i++) {
    const p = FORM.poseAt(d, i / fps);
    const s = FORM.solve(p);
    const f = { lat: toBlender(p.lat || [0, 0, 1], mirror) };
    for (const k of ['P', 'chest', 'head', 'shL', 'shR', 'hpL', 'hpR']) f[swap(k, mirror)] = toBlender(s[k], mirror);
    for (const k of ['hL', 'hR', 'fL', 'fR', 'eL', 'eR', 'kL', 'kR']) f[swap(k, mirror)] = toBlender(p[k], mirror);
    for (const side of ['L', 'R']) {
      const t = FORM.toe(d, s, side), a = s['an' + side];
      f[swap('toe' + side, mirror)] = toBlender([t[0] - a[0], t[1] - a[1], t[2] - a[2]], mirror);
    }
    frames.push(f);
  }
  const [yaw, pitch] = VIEWS[DEFAULT_VIEW[d.id]];
  const view = toBlender([Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)], mirror);
  const band = (d.band || []).map((pair) => pair.map((k) => swap(k, mirror)));
  demos[d.id] = { name: d.name, total, frames, view, band, props: d.props || [], mirror, parts: MUSCLES.EXERCISE_MUSCLES[d.id].parts };
}
fs.writeFileSync(out, JSON.stringify({ fps, LEN: FORM.LEN, demos }));
console.log('wrote', out, Object.keys(demos).length, 'demos');

// The 3D muscle map. Model: Z-Anatomy muscles, see MODEL-LICENCE.txt. Tap a muscle to name it.
// Colours come from muscles.js, which gives the sources for each exercise's muscle list.
import * as THREE from 'three';
import { GLTFLoader } from './vendor/three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from './vendor/three/examples/jsm/controls/OrbitControls.js';

const MODEL = 'model/muscles.glb', INDEX = 'model/muscles.json', MODEL_MB = 10.9; // tools/check_model.py checks this against the file
const TISSUE = '#a3645e'; // muscle not used by the exercise: muted red-brown, so the vivid red of a main muscle still stands out
const EXTRA_WORDS = { adductors: 'inner thighs', calves: 'calves', forearm: 'forearms' };
const AZIMUTH = { front: 0, back: Math.PI, left: Math.PI / 2, right: -Math.PI / 2 }; // the body faces +z, its left side is +x
const SIDE = { ohp: 'front' }; // "shoulders" alone does not say front or rear deltoid; the press is front, the Y raise rear
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

let wrap, canvas, caption, renderer, scene, camera, controls;
let meshes = [], loading = null, exercise = null, turnedFor, picked = null, tween = null, dirty = true, lastPickMs = null, failed = false;
const mats = {};
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();

const css = (name, fallback) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
const groupWord = (g) => (window.MUSCLES && window.MUSCLES.NAMES[g]) || EXTRA_WORDS[g] || null;
const plan = () => (exercise && window.MUSCLES ? window.MUSCLES.EXERCISE_MUSCLES[exercise] : null);
const roleOf = (info) => { const ex = plan(); return (ex && (ex.parts[info.label + '|' + info.side] || ex.parts[info.label])) || null; };

// Tissue look: fine fibres along each muscle's long axis (worked out per mesh in fibres()), tendon parts pale and smoother,
// a thin wet coat. Colour stays a plain uniform so red = main and amber = helping still read at a glance.
const TISSUE_GLSL = `
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + 1.0), f.x), f.y); }
float fibre(vec2 q) { return 0.65 * vn(vec2(q.y * 260.0, q.x * 14.0)) + 0.35 * vn(vec2(q.y * 700.0, q.x * 30.0)); }`;
function tissue(shader, material) {
  shader.uniforms.tendonMix = material.userData.tendonMix;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec2 fib; attribute float tendon; varying vec2 vFib; varying float vTen;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFib = fib; vTen = tendon;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec2 vFib; varying float vTen; uniform float tendonMix;' + TISSUE_GLSL)
    .replace('#include <color_fragment>', `#include <color_fragment>
      float ten = vTen * tendonMix, fib0 = fibre(vFib), fade = clamp(1.0 - 1.5 * fwidth(vFib.y * 260.0), 0.0, 1.0);
      diffuseColor.rgb *= mix(1.0, 0.78 + 0.4 * fib0, fade * (1.0 - ten));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.82, 0.74), ten);`)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.32, ten);')
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { float hgt = fibre(vFib) * fade * (1.0 - ten) * 0.0009;   // ridges, as a bump on the true surface
        vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx);
        float det = dot(sx, r1) * faceDirection;
        normal = normalize(abs(det) * normal - sign(det) * (dFdx(hgt) * r1 + dFdy(hgt) * r2)); }`);
}
// fib = each vertex on the mesh's own long axis and its first cross axis, in metres (power iteration on the covariance)
function fibres(geo) {
  const p = geo.getAttribute('position'), n = p.count, c = [0, 0, 0], C = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < n; i++) { c[0] += p.getX(i); c[1] += p.getY(i); c[2] += p.getZ(i); }
  c[0] /= n; c[1] /= n; c[2] /= n;
  for (let i = 0; i < n; i++) {
    const d = [p.getX(i) - c[0], p.getY(i) - c[1], p.getZ(i) - c[2]];
    for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) C[3 * a + b] += d[a] * d[b];
  }
  const axis = (skip) => {
    let v = skip ? [skip[1], skip[2], skip[0]] : [1, 0.7, 0.3];
    for (let k = 0; k < 40; k++) {
      let w = [0, 1, 2].map((a) => C[3 * a] * v[0] + C[3 * a + 1] * v[1] + C[3 * a + 2] * v[2]);
      if (skip) { const s = w[0] * skip[0] + w[1] * skip[1] + w[2] * skip[2]; w = w.map((x, j) => x - s * skip[j]); }
      const len = Math.hypot(...w) || 1; v = w.map((x) => x / len);
    }
    return v;
  };
  const u = axis(null), v = axis(u), fib = new Float32Array(2 * n);
  for (let i = 0; i < n; i++) {
    const d = [p.getX(i) - c[0], p.getY(i) - c[1], p.getZ(i) - c[2]];
    fib[2 * i] = d[0] * u[0] + d[1] * u[1] + d[2] * u[2];
    fib[2 * i + 1] = d[0] * v[0] + d[1] * v[1] + d[2] * v[2];
  }
  geo.setAttribute('fib', new THREE.BufferAttribute(fib, 2));
  if (!geo.getAttribute('tendon')) geo.setAttribute('tendon', geo.getAttribute('_tendon') || new THREE.BufferAttribute(new Float32Array(n), 1));
}

function paintMaterials() {
  const set = (key, colour) => {
    if (!mats[key]) {
      mats[key] = new THREE.MeshPhysicalMaterial({ roughness: 0.55, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.22 });
      mats[key].userData.tendonMix = { value: key === 'pick' ? 0.45 : 0.9 };
      mats[key].onBeforeCompile = (shader) => tissue(shader, mats[key]);
    }
    mats[key].color.set(colour);
  };
  set('base', TISSUE);
  set('p', css('--prim', '#d6342c'));
  set('s', css('--sec', '#eda100'));
  set('pick', css('--accent', '#1c4fd8'));
  dirty = true;
}

function colourAll() {
  for (const m of meshes) {
    const role = roleOf(m.userData.info);
    m.material = m === picked ? mats.pick : role ? mats[role] : mats.base;
  }
  dirty = true;
}

function idleText() {
  if (failed) return 'The muscle model did not load. Reload the page to try again.';
  if (!meshes.length) return `Loading the muscle model (${MODEL_MB} MB).`;
  return exercise ? 'Red is a main muscle, amber a helping one. Tap any muscle to name it.' : 'Tap any muscle to name it. Drag to turn the model.';
}

function describe() {
  if (!picked) { caption.textContent = idleText(); return; }
  const info = picked.userData.info, role = roleOf(info), word = groupWord(info.group);
  const name = document.createElement('strong');
  name.textContent = `${info.label}, ${info.side === 'centre' ? 'centre' : info.side + ' side'}. `;
  let text = role === 'p' ? 'A main muscle for this exercise.' : role === 's' ? 'A helping muscle for this exercise.' : exercise ? 'Not on the list for this exercise.' : '';
  if (word) text += (text ? ' ' : '') + `Group: ${word}.`;
  caption.replaceChildren(name, text);
}

function build() {
  wrap = document.createElement('div');
  wrap.className = 'm3d';
  canvas = document.createElement('canvas');
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', '3D muscle model. Drag to turn it. Tap a muscle to name it.');
  const bar = document.createElement('div');
  bar.className = 'views';
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', 'Muscle model view');
  for (const [key, label] of [['front', 'Front'], ['back', 'Back'], ['left', 'Left side'], ['right', 'Right side']]) {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = label; b.onclick = () => turnTo(key);
    bar.append(b);
  }
  caption = document.createElement('p');
  caption.className = 'mcap';
  caption.setAttribute('aria-live', 'polite');
  const credit = document.createElement('p');
  credit.className = 'mcredit muted small';
  const link = document.createElement('a');
  link.href = 'MODEL-LICENCE.txt';
  link.textContent = 'Model credits and licence';
  const code = document.createElement('a');
  code.href = 'LICENSE.txt';
  code.textContent = 'code licence';
  // shown in place, so reading it mid-session does not leave the page
  const licence = document.createElement('pre');
  licence.className = 'licence';
  licence.hidden = true;
  for (const a of [link, code]) a.onclick = async (event) => {
    event.preventDefault();
    const open = licence.dataset.file !== a.getAttribute('href') || licence.hidden;
    licence.dataset.file = a.getAttribute('href');
    if (open) licence.textContent = await fetch(a.getAttribute('href')).then((r) => (r.ok ? r.text() : 'Could not load the licence.'));
    licence.hidden = !open;
  };
  credit.append('Muscles from Z-Anatomy (CC BY-SA 4.0), based on BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International. Colours come from ExRx and published EMG studies, not from measuring you. ', link, ', ', code, '.');
  wrap.append(canvas, bar, caption, credit, licence);
}

function init() {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(28, 1, 0.01, 50);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x404850, 0.85));
  const light = new THREE.DirectionalLight(0xffffff, 0.75);
  light.position.set(0.4, 0.6, 1);
  camera.add(light);
  scene.add(camera);
  controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.minPolarAngle = Math.PI * 0.3;
  controls.maxPolarAngle = Math.PI * 0.7;
  controls.addEventListener('change', () => { dirty = true; });
  controls.addEventListener('start', () => { tween = null; });
  paintMaterials();
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { paintMaterials(); colourAll(); });
  new ResizeObserver(resize).observe(canvas);
  // a short press without a drag is a tap
  let down = null;
  canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  canvas.addEventListener('pointerup', (e) => {
    if (!down) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y), quick = performance.now() - down.t < 600;
    down = null;
    if (moved < 7 && quick) pickAt(e.clientX, e.clientY);
  });
  requestAnimationFrame(loop);
}

function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  dirty = true;
}

function loop(now) {
  if (tween) {
    const t = Math.min(1, (now - tween.t0) / tween.ms), k = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    setAzimuth(tween.from + (tween.to - tween.from) * k);
    if (t >= 1) tween = null;
  }
  if (dirty && wrap.isConnected) { renderer.render(scene, camera); dirty = false; }
  requestAnimationFrame(loop);
}

const azimuth = () => Math.atan2(camera.position.x - controls.target.x, camera.position.z - controls.target.z);
function setAzimuth(a) {
  const off = camera.position.clone().sub(controls.target), r = Math.hypot(off.x, off.z);
  camera.position.set(controls.target.x + r * Math.sin(a), camera.position.y, controls.target.z + r * Math.cos(a));
  controls.update();
  dirty = true;
}
function turnTo(view) {
  if (!camera || !(view in AZIMUTH)) return;
  const from = azimuth();
  let to = AZIMUTH[view];
  while (to - from > Math.PI) to -= 2 * Math.PI;
  while (to - from < -Math.PI) to += 2 * Math.PI;
  if (still) setAzimuth(to); else tween = { from, to, t0: performance.now(), ms: 450 };
}

// show whichever side holds most of the main muscles
function sideFor() {
  if (SIDE[exercise]) return SIDE[exercise];
  const ex = plan();
  const main = ex ? meshes.filter((m) => roleOf(m.userData.info) === 'p') : [];
  if (!main.length) return null;
  const depth = main.reduce((sum, m) => sum + m.userData.depth, 0) / main.length;
  return depth < 0 ? 'back' : 'front';
}
function autoTurn() { const side = sideFor(); if (side) turnTo(side); }

function pickAt(x, y) {
  if (!meshes.length) return null;
  const r = canvas.getBoundingClientRect();
  ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
  const t0 = performance.now();
  ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObjects(meshes, false)[0];
  lastPickMs = performance.now() - t0;
  picked = hit ? hit.object : null;
  colourAll();
  describe();
  return picked ? picked.userData.info.node : null;
}

function load() {
  if (loading) return loading;
  caption.textContent = idleText();
  loading = Promise.all([
    fetch(INDEX).then((r) => { if (!r.ok) throw new Error('muscle index ' + r.status); return r.json(); }),
    new GLTFLoader().loadAsync(MODEL)
  ]).then(([index, gltf]) => {
    const byNode = new Map(index.map((m) => [m.node, m]));
    const model = gltf.scene;
    const box = new THREE.Box3().setFromObject(model);
    model.position.sub(box.getCenter(new THREE.Vector3()));
    scene.add(model);
    model.updateMatrixWorld(true);
    model.traverse((o) => {
      const info = o.isMesh && byNode.get(o.userData.name || o.name);
      if (!info) return;
      o.userData.info = info;
      fibres(o.geometry);
      o.userData.c =new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3());
      meshes.push(o);
    });
    // depth = how far in front of its neighbours (within 8 cm across and up) a muscle sits; arms hang behind the body's middle
    for (const m of meshes) {
      const c = m.userData.c;
      let sum = 0, n = 0;
      for (const o of meshes) {
        const d = o.userData.c;
        if (Math.abs(d.x - c.x) < 0.08 && Math.abs(d.y - c.y) < 0.08) { sum += d.z; n += 1; }
      }
      m.userData.depth = c.z - sum / n;
    }
    const size = box.getSize(new THREE.Vector3());
    const dist = (size.y / 2) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * 1.12;
    camera.position.set(0, 0, dist);
    controls.target.set(0, 0, 0);
    controls.minDistance = dist * 0.22;
    controls.maxDistance = dist * 1.3;
    controls.update();
  }).catch((e) => { failed = true; caption.textContent = idleText(); console.error(e); });
  return loading;
}

function apply() {
  if (!meshes.length) return;
  colourAll();
  describe();
  resize();
  if (exercise !== turnedFor) { turnedFor = exercise; if (exercise) autoTurn(); }
}

function mount(container, id) {
  if (!container) return Promise.resolve();
  if (!wrap) { build(); container.append(wrap); init(); } else if (wrap.parentNode !== container) container.append(wrap);
  if (id !== undefined) { if ((id || null) !== exercise) picked = null; exercise = id || null; }
  return load().then(apply);
}

function setExercise(id) {
  if ((id || null) !== exercise) picked = null;
  exercise = id || null;
  return wrap ? load().then(apply) : Promise.resolve();
}

function stats() {
  const lit = { p: 0, s: 0 };
  for (const m of meshes) { const role = roleOf(m.userData.info); if (role) lit[role] += 1; }
  return { meshes: meshes.length, lit, exercise, side: sideFor(), lastPickMs, failed, view: camera ? Math.round(azimuth() * 180 / Math.PI) : null };
}

window.MUSCLE3D = { mount, setExercise, turnTo, pickAt, stats };

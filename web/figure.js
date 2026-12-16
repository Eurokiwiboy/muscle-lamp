// The 3D figure: a grey body with the working muscles painted on it, main in red and helping in amber.
// Needs THREE (r149), window.FORM (poses.js) and window.MUSCLES (muscles.js).
(function (root) {
  // yaw 0 looks from the figure's left side (+z); +1.45 from the front of a standing figure; pitch 1.45 from above
  const VIEWS = { side: [0, 0.1], angle: [0.65, 0.3], front: [1.45, 0.14], back: [-1.45, 0.14], rear: [-0.8, 0.3], top: [0.001, 1.45] };
  const DEFAULT_VIEW = {
    pushup: 'angle', incline: 'angle', ohp: 'angle', pullapart: 'rear', row: 'rear', curl: 'angle', yraise: 'angle', angel: 'top',
    hollowtuck: 'angle', hollowlong: 'angle', hollow: 'angle', deadbug: 'angle', sideplank: 'angle', squat: 'angle',
    splitsquat: 'side', rdl: 'rear', bridge: 'angle'
  };

  // [muscle, segment, how far along it, which face, sideways shift, width, length, thickness]
  const TORSO = [
    ['chest', 0.77, 'front', 0.07, 0.14, 0.14, 0.055], ['abs', 0.37, 'front', 0, 0.105, 0.28, 0.04],
    ['obliques', 0.39, 'side', 0, 0.1, 0.27, 0.048], ['lats', 0.56, 'back', 0.068, 0.095, 0.25, 0.04],
    ['traps', 0.94, 'back', 0.05, 0.11, 0.15, 0.045], ['lower_back', 0.2, 'back', 0, 0.12, 0.17, 0.038],
    ['glutes', 0.0, 'back', 0.066, 0.125, 0.15, 0.075], ['hips', 0.03, 'front', 0.085, 0.08, 0.11, 0.045]
  ];
  const LIMBS = [
    ['biceps', 'upper', 0.55, 1, 0.075, 0.19, 0.04], ['triceps', 'upper', 0.52, -1, 0.075, 0.2, 0.04],
    ['quads', 'thigh', 0.52, 1, 0.115, 0.31, 0.055], ['hamstrings', 'thigh', 0.52, -1, 0.105, 0.3, 0.055]
  ];

  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

  function create(canvas, themeEl) {
    const T = root.THREE;
    const { solve, poseAt, DEMOS } = root.FORM;
    const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(root.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    const scene = new T.Scene();
    const camera = new T.PerspectiveCamera(30, 4 / 3, 0.1, 40);
    scene.add(new T.HemisphereLight(0xffffff, 0x49545c, 0.68));
    const sun = new T.DirectionalLight(0xffffff, 0.42);
    sun.position.set(1.5, 4, 2.5); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -2.5, right: 2.5, top: 2.5, bottom: -2.5 });
    scene.add(sun);

    const mats = {};
    for (const k of ['body', 'far', 'prim', 'sec', 'band', 'prop', 'floor']) mats[k] = new T.MeshLambertMaterial();
    const CSS = { body: '--fig', far: '--fig-far', prim: '--prim', sec: '--sec', band: '--band', prop: '--prop', floor: '--floor' };
    function paint() {
      const css = root.getComputedStyle(themeEl || root.document.documentElement);
      for (const k in mats) mats[k].color.set(css.getPropertyValue(CSS[k]).trim());
      ghostMat.color.copy(mats.prim.color);
    }
    new root.MutationObserver(paint).observe(root.document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    root.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', paint);

    const mesh = (geo, mat) => { const o = new T.Mesh(geo, mat); o.castShadow = true; scene.add(o); return o; };
    const Y = new T.Vector3(0, 1, 0);
    const v = (a) => new T.Vector3(a[0], a[1], a[2]);
    function rod(mat, ra, rb) {
      const shaft = mesh(new T.CylinderGeometry(rb, ra, 1, 20, 1, true), mat);
      const a = mesh(new T.SphereGeometry(ra, 20, 14), mat);
      const b = mesh(new T.SphereGeometry(rb, 20, 14), mat);
      const place = (p, q) => {
        const s = v(p), d = v(q).sub(s), n = d.length() || 1e-6;
        shaft.position.copy(s).addScaledVector(d, 0.5);
        shaft.quaternion.setFromUnitVectors(Y, d.divideScalar(n));
        shaft.scale.set(1, n, 1);
        a.position.copy(s); b.position.copy(v(q));
      };
      place.meshes = [shaft, a, b];
      return place;
    }
    const floor = mesh(new T.BoxGeometry(2.4, 0.02, 1.25), mats.floor);
    floor.position.y = -0.015; floor.receiveShadow = true; floor.castShadow = false;
    const bones = [
      [rod(mats.body, 0.105, 0.135), 'P', 'chest'], [rod(mats.body, 0.065, 0.065), 'shL', 'shR'],
      [rod(mats.body, 0.085, 0.085), 'hpL', 'hpR'], [rod(mats.body, 0.045, 0.04), 'chest', 'head'],
      [rod(mats.body, 0.058, 0.04), 'shL', 'elL'], [rod(mats.body, 0.04, 0.03), 'elL', 'haL'],
      [rod(mats.far, 0.058, 0.04), 'shR', 'elR'], [rod(mats.far, 0.04, 0.03), 'elR', 'haR'],
      [rod(mats.body, 0.082, 0.055), 'hpL', 'knL'], [rod(mats.body, 0.055, 0.038), 'knL', 'anL'],
      [rod(mats.far, 0.082, 0.055), 'hpR', 'knR'], [rod(mats.far, 0.055, 0.038), 'knR', 'anR']
    ];
    const head = mesh(new T.SphereGeometry(0.11, 24, 18), mats.body);
    const nose = mesh(new T.SphereGeometry(0.03, 12, 10), mats.far); // shows which way the face points
    const feet = [rod(mats.far, 0.045, 0.035), rod(mats.far, 0.045, 0.035)];
    const bands = [rod(mats.band, 0.011, 0.011), rod(mats.band, 0.011, 0.011), rod(mats.band, 0.011, 0.011)];
    const handles = [-0.25, 0.25].map((z) => { const g = mesh(new T.BoxGeometry(0.16, 0.1, 0.08), mats.prop); g.position.set(0.62, 0.045, z); return g; });
    const bench = mesh(new T.BoxGeometry(0.42, 0.42, 0.8), mats.prop);
    bench.position.set(0.76, 0.21, 0);

    const oval = new T.SphereGeometry(0.5, 22, 16);
    // a faint copy of each main muscle drawn through the body, so a chest facing the floor still shows
    const ghostMat = new T.MeshBasicMaterial({ transparent: true, opacity: 0.3, depthTest: false, depthWrite: false });
    const patches = [];
    const patch = (muscle, place) => {
      const o = mesh(oval, mats.prim), ghost = new T.Mesh(oval, ghostMat);
      ghost.renderOrder = 2; o.add(ghost);
      patches.push({ muscle, place, o, ghost });
    };
    const basis = new T.Matrix4();
    // put an oval on a surface: x across, y along the limb or spine, z out of the skin
    function lay(o, at, along, out, w, len, thick) {
      const y = along.clone().normalize();
      const z = out.clone().addScaledVector(y, -out.dot(y)).normalize();
      o.quaternion.setFromRotationMatrix(basis.makeBasis(new T.Vector3().crossVectors(y, z), y, z));
      o.position.copy(at); o.scale.set(w, len, thick);
    }
    for (const [muscle, t, face, shift, w, len, thick] of TORSO) {
      for (const s of (face === 'side' || shift ? [1, -1] : [0])) {
        patch(muscle, (o, f) => {
          const r = 0.105 + 0.03 * t;
          const dir = face === 'side' ? f.lat.clone().multiplyScalar(s).addScaledVector(f.front, 0.45).normalize()
            : f.front.clone().multiplyScalar(face === 'back' ? -1 : 1);
          // the chest wraps round towards the armpit, so it still shows when it faces the floor
          if (muscle === 'chest') dir.addScaledVector(f.lat, s * 0.45).normalize();
          const at = v(f.j.P).addScaledVector(f.spine, t * 0.5).addScaledVector(f.lat, s * shift).addScaledVector(dir, r - thick * 0.22);
          lay(o, at, f.spine, dir, w, len, thick);
        });
      }
    }
    const SEG = { upper: ['sh', 'el', 'ha', 0.058, 0.04], thigh: ['hp', 'kn', 'an', 0.082, 0.055] };
    for (const side of ['L', 'R']) {
      for (const [muscle, seg, t, face, w, len, thick] of LIMBS) {
        patch(muscle, (o, f) => {
          const [a, b, c, ra, rb] = SEG[seg];
          const A = v(f.j[a + side]), B = v(f.j[b + side]), axis = B.clone().sub(A).normalize();
          // the front of a limb is the torso's front, carried round with the limb from its hanging position
          const turn = new T.Quaternion().setFromUnitVectors(f.spine.clone().negate(), axis);
          const front = f.front.clone().applyQuaternion(turn);
          if (seg === 'upper') {
            // a bent elbow says exactly where the biceps is: the forearm folds towards it
            const fore = v(sub(f.j[c + side], f.j[b + side])).normalize();
            front.multiplyScalar(0.25).addScaledVector(fore.addScaledVector(axis, -fore.dot(axis)), 2);
          }
          front.addScaledVector(axis, -front.dot(axis)).normalize().multiplyScalar(face);
          const r = ra + (rb - ra) * t;
          lay(o, A.addScaledVector(B.sub(A), t).addScaledVector(front, r - thick * 0.22), axis, front, w, len, thick);
        });
      }
      const sign = side === 'L' ? 1 : -1;
      patch('shoulders', (o, f) => {
        const sh = v(f.j['sh' + side]), axis = v(f.j['el' + side]).sub(sh).normalize();
        const out = f.lat.clone().multiplyScalar(sign);
        lay(o, sh.addScaledVector(axis, 0.035).addScaledVector(out, 0.012), axis, out, 0.15, 0.17, 0.15);
      });
    }

    paint();

    let demo = DEMOS[0], yaw = 0.65, pitch = 0.3, radius = 2.6;
    const centre = new T.Vector3();

    function setDemo(id, view) {
      demo = DEMOS.find((d) => d.id === id);
      const lo = [9, 9, 9], hi = [-9, -9, -9];
      for (const [, pose] of demo.keys) {
        const s = solve(pose);
        for (const k of ['P', 'chest', 'head', 'haL', 'haR', 'anL', 'anR', 'knL', 'knR', 'elL', 'elR']) {
          for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], s[k][i]); hi[i] = Math.max(hi[i], s[k][i]); }
        }
      }
      centre.set((lo[0] + hi[0]) / 2, (Math.min(lo[1], 0) + hi[1] + 0.12) / 2, (lo[2] + hi[2]) / 2);
      radius = Math.max((hi[0] - lo[0] + 0.5) * 1.45, (hi[1] + 0.3) * 1.82, 2.2);
      handles.forEach((h) => { h.visible = (demo.props || []).includes('handles'); });
      bench.visible = (demo.props || []).includes('bench');
      const ex = root.MUSCLES.EXERCISE_MUSCLES[id];
      for (const p of patches) {
        const main = ex.p.includes(p.muscle), help = ex.s.includes(p.muscle);
        p.o.visible = main || help;
          p.o.material = main ? mats.prim : mats.sec;
        p.ghost.visible = main;
      }
      setView(view || DEFAULT_VIEW[id]);
    }
    const setView = (name) => { [yaw, pitch] = VIEWS[name]; };

    function draw(time) {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w || !h) return;
      const size = renderer.getSize(new T.Vector2());
      if (size.x !== w || size.y !== h) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
      const pose = poseAt(demo, time);
      const s = solve(pose);
      for (const [place, a, b] of bones) place(s[a], s[b]);
      const lat = v(pose.lat || [0, 0, 1]).normalize();
      const spine = v(sub(s.chest, s.P)).normalize();
      // lying on the back flips which way "front" is for the same left-side axis
      const front = new T.Vector3().crossVectors(spine, lat).normalize().multiplyScalar(demo.supine ? -1 : 1);
      const frame = { j: s, spine, lat, front };
      for (const p of patches) if (p.o.visible) p.place(p.o, frame);
      head.position.set(...s.head);
      nose.position.copy(v(s.head)).addScaledVector(front, 0.1);
      feet[0](s.anL, root.FORM.toe(demo, s, 'L')); feet[1](s.anR, root.FORM.toe(demo, s, 'R'));
      const pairs = (demo.band || []).map(([a, b]) => [s[a], s[b]]);
      if (pairs.length === 2) {
        pairs.push([[s.anL[0] + 0.07, 0.012, s.anL[2]], [s.anR[0] + 0.07, 0.012, s.anR[2]]]);
        pairs[0] = [pairs[2][0], pairs[0][1]]; pairs[1] = [pairs[2][1], pairs[1][1]];
      }
      bands.forEach((place, i) => { if (pairs[i]) place(...pairs[i]); place.meshes.forEach((o) => { o.visible = Boolean(pairs[i]); }); });
      const reach = radius * Math.max(1, 1.2 / camera.aspect);
      camera.position.set(centre.x + reach * Math.sin(yaw) * Math.cos(pitch), centre.y + reach * Math.sin(pitch), centre.z + reach * Math.cos(yaw) * Math.cos(pitch));
      camera.lookAt(centre);
      renderer.render(scene, camera);
    }

    let drag = null;
    canvas.addEventListener('pointerdown', (e) => { drag = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', (e) => {
      if (!drag) return;
      yaw -= (e.clientX - drag[0]) * 0.008;
      pitch = Math.min(Math.max(pitch + (e.clientY - drag[1]) * 0.006, 0.02), 1.45);
      drag = [e.clientX, e.clientY];
    });
    const end = () => { drag = null; };
    canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);

    return { setDemo, setView, draw, paint, patches, VIEWS, DEFAULT_VIEW };
  }

  root.FIGURE = { create, VIEWS, DEFAULT_VIEW };
})(this);

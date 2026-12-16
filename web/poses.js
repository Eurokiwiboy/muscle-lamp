// Exercise poses and joint solver. Used by index.html (browser) and the tools (node).
// The form has not been checked by a coach or physiotherapist.
// Units are metres. y is up, x runs along the body, z is left (+) to right (-).
(function (root) {
  const LEN = { thigh: 0.43, shin: 0.43, torso: 0.5, neck: 0.22, upper: 0.30, fore: 0.32, halfShoulder: 0.20, halfHip: 0.10 };

  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const size = (a) => Math.sqrt(dot(a, a));
  const unit = (a) => { const n = size(a); return n < 1e-9 ? [0, 1, 0] : mul(a, 1 / n); };

  // Two-bone reach: returns the middle joint and the end that can really be reached.
  function reach(start, target, a, b, pole) {
    const to = sub(target, start);
    const want = size(to);
    const d = Math.min(Math.max(want, Math.abs(a - b) + 1e-4), a + b - 1e-4);
    const dir = unit(to);
    const along = (a * a - b * b + d * d) / (2 * d);
    const out = Math.sqrt(Math.max(a * a - along * along, 0));
    const side = unit(sub(pole, mul(dir, dot(pole, dir))));
    return { mid: add(add(start, mul(dir, along)), mul(side, out)), end: add(start, mul(dir, d)), miss: Math.abs(want - d) };
  }

  function solve(p) {
    const lat = unit(p.lat || [0, 0, 1]);
    const spine = unit(sub(p.C, p.P));
    const chest = add(p.P, mul(spine, LEN.torso));
    const headDir = p.head ? unit(p.head) : spine;
    const out = { P: p.P, chest, head: add(chest, mul(headDir, LEN.neck)), miss: [] };
    for (const [k, s] of [['L', 1], ['R', -1]]) {
      const sh = add(chest, mul(lat, s * LEN.halfShoulder));
      const hp = add(p.P, mul(lat, s * LEN.halfHip));
      const arm = reach(sh, p['h' + k], LEN.upper, LEN.fore, p['e' + k]);
      const leg = reach(hp, p['f' + k], LEN.thigh, LEN.shin, p['k' + k]);
      out['sh' + k] = sh; out['el' + k] = arm.mid; out['ha' + k] = arm.end;
      out['hp' + k] = hp; out['kn' + k] = leg.mid; out['an' + k] = leg.end;
      out.miss.push({ limb: 'arm' + k, by: arm.miss }, { limb: 'leg' + k, by: leg.miss });
    }
    return out;
  }

  // Mirror helpers: give the left side, the right side is mirrored across z.
  function both(o) {
    const m = (v) => [v[0], v[1], -v[2]];
    const r = { P: o.P, C: o.C, hL: o.h, hR: m(o.h), fL: o.f, fR: m(o.f), eL: o.e, eR: m(o.e), kL: o.k, kR: m(o.k) };
    if (o.lat) r.lat = o.lat;
    if (o.head) r.head = o.head;
    return r;
  }

  const PUSH_E = [-1, 0, 0.45];   // elbows about 45 degrees from the sides at the bottom (was [-1, 0.2, 0.72]: 60 degrees, measured on the 3D clip 12 Dec)
  const DOWN_E = [0.3, -1, 0.6];
  const BACK_E = [-1, 0.4, 0.3];
  const SIDE_E = [0, -0.2, 1];
  const FWD_K = [1, 0.1, 0.05];
  const UP_K = [0.1, 1, 0.05];

  const push = (P, C, hx, hy, fx, e = PUSH_E) => both({ P, C, h: [hx, hy, 0.25], f: [fx, 0.12, 0.10], e, k: [0, -1, 0] });
  const INC_E = [-1, 0, 0.3];     // the incline needs less: [-1, 0, 0.45] still measured 55 degrees at the bottom
  const stand = (h, e, extra) => both(Object.assign({ P: [0, 0.93, 0], C: [0, 1.43, 0], h, f: [0, 0.07, 0.14], e, k: FWD_K }, extra || {}));

  const pushTop = push([0.169, 0.506, 0], [0.616, 0.73, 0], 0.62, 0.12, -0.6);
  const pushLow = push([0.249, 0.25, 0], [0.748, 0.29, 0], 0.62, 0.12, -0.6);   // chest level with the handle tops (0.06 lower put it 58 mm under them on the 3D clip)
  const incTop = push([0.072, 0.714, 0], [0.433, 1.05, 0], 0.55, 0.45, -0.55, INC_E);
  const incLow = push([0.2249, 0.4931, 0], [0.6754, 0.71, 0], 0.55, 0.45, -0.55, INC_E);   // chest stops at the bench top (C 0.60 put the 3D chest 115 mm into the bench); same straight line from the feet

  const supine = (o) => both(Object.assign({ P: [0, 0.12, 0], e: [0, 0, 1], k: UP_K, head: [1, 0.1, 0] }, o));
  const flat = supine({ C: [0.5, 0.12, 0], h: [-0.11, 0.08, 0.25], f: [-0.855, 0.10, 0.10] });
  const hollowTuck = supine({ C: [0.48, 0.25, 0], h: [-0.11, 0.28, 0.24], f: [-0.43, 0.55, 0.10], e: [0, -0.3, 1], head: [0.9, 0.45, 0] });
  const hollowFull = supine({ C: [0.48, 0.24, 0], h: [1.07, 0.34, 0.14], f: [-0.83, 0.34, 0.08], e: [0, 0, 1], head: [0.92, 0.3, 0] });

  const ready = supine({ C: [0.5, 0.12, 0], h: [-0.11, 0.08, 0.25], f: [-0.45, 0.07, 0.10] });
  const readyArmsUp = supine({ C: [0.5, 0.12, 0], h: [0.52, 0.73, 0.20], f: [-0.45, 0.07, 0.10] });
  const hollowLong = supine({ C: [0.48, 0.25, 0], h: [-0.11, 0.30, 0.24], f: [-0.79, 0.44, 0.10], e: [0, -0.3, 1], head: [0.9, 0.45, 0] });

  const bugStart = supine({ C: [0.5, 0.12, 0], h: [0.52, 0.73, 0.20], f: [-0.43, 0.55, 0.10] });
  const bugA = Object.assign({}, bugStart, { hL: [1.10, 0.18, 0.20], fR: [-0.84, 0.22, -0.10] });
  const bugB = Object.assign({}, bugStart, { hR: [1.10, 0.18, -0.20], fL: [-0.84, 0.22, 0.10] });

  const prone = (o) => both(Object.assign({ P: [0, 0.12, 0], f: [-0.855, 0.07, 0.10], e: [0, 0, 1], k: [0, -1, 0], head: [1, 0.15, 0] }, o));
  const yDown = prone({ C: [0.5, 0.13, 0], h: [0.936, 0.08, 0.636] });
  const yUp = prone({ C: [0.499, 0.145, 0], h: [0.934, 0.15, 0.635] });
  const angel = (hx, hz) => prone({ C: [0.499, 0.145, 0], h: [hx, 0.11, hz] });

  const side = (P, C, hipHand, ankleX) => ({
    P, C, lat: [0, 1, 0], head: [1, 0.2, 0],
    hR: [0.50, 0.04, 0.318], eR: [0, -0.7, -0.7],
    hL: hipHand, eL: [-0.2, 1, 0],
    fL: [ankleX, 0.19, 0], fR: [ankleX, 0.09, 0], kL: [0, 0, 1], kR: [0, 0, 1]
  });
  const sideDown = side([0.079, 0.271, 0], [0.50, 0.54, 0], [0.09, 0.42, 0.10], -0.755);
  const sideUp = side([0.022, 0.393, 0], [0.50, 0.54, 0], [0.05, 0.53, 0.10], -0.80);

  const bridge = (o) => both(Object.assign({ f: [-0.45, 0.07, 0.12], e: [0, 0, 1], k: UP_K, h: [-0.08, 0.07, 0.30], head: [1, 0.05, 0] }, o));
  const bridgeDown = bridge({ P: [0, 0.12, 0], C: [0.5, 0.12, 0] });
  const bridgeUp = bridge({ P: [0.02, 0.34, 0], C: [0.49, 0.13, 0] });

  const apart = (hx, hz, e) => stand([hx, 1.415, hz], e, SOFT);

  const rowLow = both({ P: [-0.22, 0.86, 0], C: [0.134, 1.214, 0], h: [0.17, 0.61, 0.20], f: [0, 0.07, 0.14], e: BACK_E, k: FWD_K, head: [1, 0.55, 0] });
  const rowHigh = Object.assign({}, rowLow, { hL: [0.02, 0.98, 0.22], hR: [0.02, 0.98, -0.22] });

  const SOFT = { P: [0, 0.915, 0], C: [0, 1.415, 0] };
  const rdlTop = stand([0.06, 0.815, 0.22], [-1, 0, 0.3], SOFT);
  const rdlLow = both({ P: [-0.25, 0.86, 0], C: [0.22, 1.03, 0], h: [0.06, 0.44, 0.22], f: [0, 0.07, 0.14], e: [-1, 0, 0.3], k: FWD_K, head: [1, 0.2, 0] });

  const squatTop = stand([0.60, 1.40, 0.18], DOWN_E, { f: [0, 0.07, 0.16], k: [1, 0.2, 0.36] });
  const squatLow = both({ P: [-0.21, 0.50, 0], C: [0.04, 0.933, 0], h: [0.64, 0.90, 0.18], f: [0, 0.07, 0.16], e: DOWN_E, k: [1, 0.2, 0.36], head: [0.4, 1, 0] });

  const split = (P, C) => ({
    P, C, hL: [P[0] + 0.12, P[1] + 0.05, 0.22], hR: [P[0] + 0.12, P[1] + 0.05, -0.22],
    eL: [-1, 0, 0.6], eR: [-1, 0, -0.6],
    fL: [0.35, 0.07, 0.11], fR: [-0.45, 0.12, -0.11], kL: [1, 0.3, 0], kR: [0.4, -1, 0]
  });
  const splitTop = split([-0.01, 0.82, 0], [0.03, 1.32, 0]);
  const splitLow = split([-0.02, 0.52, 0], [0.04, 1.02, 0]);

  const plankKeys = (a, b, hold) => [[0, a], [1.2, b], [1.2 + hold, b], [2.4 + hold, a], [3.0 + hold, a]];
  const rep = (a, b) => [[0, a], [2, b], [2.4, b], [3.6, a], [4.2, a]];

  const BAND_FEET_HANDS = [['anL', 'haL'], ['anR', 'haR']];

  const DEMOS = [
    { id: 'pushup', day: 'push', name: 'Strict push-up on handles', keys: rep(pushTop, pushLow), props: ['handles'],
      cues: ['Hands a little wider than your shoulders', 'One straight line from head to heels, no sagging', 'Lower until your chest is level with the handle tops', 'Elbows about 45 degrees from your sides', 'Press up until your arms are straight'] },
    { id: 'incline', day: 'push', name: 'Incline push-up', keys: rep(incTop, incLow), props: ['bench'],
      cues: ['Hands a little wider than your shoulders, on a bench or sofa that cannot slide, with clear room past it for your head', 'One straight line from head to heels', 'Lower until your chest nearly touches the edge, elbows about 45 degrees', 'Press up without snapping your elbows locked'] },
    { id: 'ohp', day: 'push', name: 'Band overhead press', band: BAND_FEET_HANDS,
      keys: rep(stand([0.12, 1.47, 0.26], DOWN_E), stand([0.04, 2.04, 0.22], DOWN_E)),
      cues: ['Stand on the middle of the band, under the middle of each foot, never the toes', 'Check the band first: a loop needs 80 cm or more lying flat, a strip 1.5 m or more', 'Ribs down, squeeze your glutes', 'Press up, ears between your arms', 'Lower under control'] },
    { id: 'pullapart', reach: 0.605, day: 'pull', name: 'Band pull-apart', band: [['haL', 'haR']],
      keys: [[0, apart(0.60, 0.13, DOWN_E)], [1, apart(0.43, 0.60, [-0.4, -1, 0.2])], [1.8, apart(0.08, 0.79, [-0.5, -1, 0])], [2.2, apart(0.08, 0.79, [-0.5, -1, 0])], [3, apart(0.43, 0.60, [-0.4, -1, 0.2])], [4, apart(0.60, 0.13, DOWN_E)]],
      cues: ['Palms up, knees soft, arms nearly straight', 'Squeeze your shoulder blades to pull the band apart', 'Keep your shoulders down, away from your ears', 'Pause, then return slowly. Turn your face slightly away from a worn band'] },
    { id: 'row', day: 'pull', name: 'Band bent-over row', band: BAND_FEET_HANDS, keys: rep(rowLow, rowHigh),
      cues: ['Stand on the band, both feet flat across it', 'Hinge at the hips with a flat back', 'Drive elbows back to your lower ribs', 'Band under the middle of each foot, never the toes. Check it for damage'] },
    { id: 'curl', elbowDown: true, day: 'pull', name: 'Band biceps curl', band: BAND_FEET_HANDS,
      keys: rep(stand([0.06, 0.83, 0.22], [-1, -0.2, 0.2]), stand([0.22, 1.34, 0.22], [-0.3, -1, 0.2])),
      cues: ['Band under the middle of each foot, never the toes. Palms face forwards', 'Elbows stay by your sides', 'Chest still, no leaning back', 'Three seconds down'] },
    { id: 'yraise', day: 'pull', name: 'Prone Y raise', keys: rep(yDown, yUp),
      cues: ['Lie face down, arms in a wide Y, thumbs up', 'Pull your shoulder blades back and down', 'Lift your arms a few centimetres from the shoulders', 'Keep your neck long and do not heave with your lower back'] },
    { id: 'angel', reach: 0.612, day: 'pull', name: 'Reverse snow angel', keys: [[0, angel(1.102, 0.274)], [0.8, angel(0.925, 0.635)], [1.6, angel(0.49, 0.811)], [2.4, angel(0.067, 0.635)], [3.2, angel(-0.11, 0.274)], [4.0, angel(0.067, 0.635)], [4.8, angel(0.49, 0.811)], [5.6, angel(0.925, 0.635)], [6.4, angel(1.102, 0.274)]],
      cues: ['Lie face down, arms just off the floor', 'Squeeze your shoulder blades, sweep from overhead to your hips', 'Go slowly, shoulders away from your ears', 'Stop short of any pinching in the shoulder'] },
    { id: 'hollowtuck', supine: true, day: 'core', name: 'Hollow hold, tuck', keys: plankKeys(ready, hollowTuck, 3),
      cues: ['Start with knees bent and press your lower back into the floor', 'Lift your shoulders, knees bent over your hips, arms by your sides', 'Chin off your chest, keep breathing', 'The set ends when your lower back lifts'] },
    { id: 'hollowlong', supine: true, day: 'core', name: 'Hollow hold, long legs', keys: plankKeys(ready, hollowLong, 3),
      cues: ['Start with knees bent, lower back pressed down', 'Lift your shoulders, then straighten your legs, arms by your sides', 'Higher legs are easier. Lower them only while your back stays down', 'The set ends when your lower back lifts'] },
    { id: 'hollow', reach: 0.6, supine: true, day: 'core', name: 'Hollow hold, full', keys: plankKeys(readyArmsUp, hollowFull, 3),
      cues: ['Start with knees bent, arms up, lower back pressed down', 'Reach your arms overhead and straighten your legs low', 'Shoulder blades off the floor, chin off your chest', 'The set ends when your lower back lifts'] },
    { id: 'deadbug', reach: 0.605, supine: true, day: 'core', name: 'Dead bug', keys: [[0, bugStart], [1.8, bugA], [2.2, bugA], [3.6, bugStart], [5.4, bugB], [5.8, bugB], [7.2, bugStart]],
      cues: ['Press your lower back into the floor', 'Reach the opposite arm and leg away', 'Stop just before your hand and heel touch the floor', 'Shorten the reach if your back lifts'] },
    { id: 'sideplank', day: 'core', name: 'Side plank', keys: plankKeys(sideDown, sideUp, 3),
      cues: ['Elbow right under your shoulder, feet stacked', 'Lift your hips until your body is straight', 'Do not roll forwards or back', 'Easier: bend your knees and rest on the lower one'] },
    { id: 'squat', day: 'legs', name: 'Squat', keys: rep(squatTop, squatLow),
      cues: ['Feet a little wider than hips, toes slightly out', 'Push your hips back, then sit down', 'Go until your thighs are level with the floor or close', 'Heels stay down, knees follow your toes'] },
    { id: 'splitsquat', day: 'legs', name: 'Split squat', keys: rep(splitTop, splitLow),
      cues: ['Long stance, back heel can lift', 'Lower until your back knee almost touches the floor', 'Torso upright, front knee follows your toes', 'Hold a wall if you wobble'] },
    { id: 'rdl', day: 'legs', name: 'Band Romanian deadlift', band: BAND_FEET_HANDS, keys: rep(rdlTop, rdlLow),
      cues: ['Band under the middle of each foot, never the toes. Knees soft', 'Push your hips back, back flat', 'Keep your hands close to your legs', 'Stop when your hamstrings are tight', 'Stand by driving hips forwards'] },
    { id: 'bridge', supine: true, day: 'legs', name: 'Glute bridge', keys: rep(bridgeDown, bridgeUp),
      cues: ['Knees bent, feet flat and hip-width apart', 'Lift hips until knees, hips and shoulders line up', 'Squeeze your glutes at the top', 'Do not arch your lower back'] }
  ];

  const ease = (t) => t * t * (3 - 2 * t);
  const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  function poseAt(demo, time) {
    const keys = demo.keys;
    const total = keys[keys.length - 1][0];
    const t = ((time % total) + total) % total;
    let i = 0;
    while (i < keys.length - 2 && t >= keys[i + 1][0]) i++;
    const [t0, a] = keys[i];
    const [t1, b] = keys[i + 1];
    const u = ease(Math.min(Math.max((t - t0) / (t1 - t0 || 1), 0), 1));
    const out = {};
    for (const k of Object.keys(a)) out[k] = lerp(a[k], b[k] || a[k], u);
    if (demo.reach || demo.elbowDown) {
      // keep the hand on an arc: round the shoulder for a straight arm, round the elbow for a curl
      const lat = unit(out.lat || [0, 0, 1]);
      const chest = add(out.P, mul(unit(sub(out.C, out.P)), LEN.torso));
      for (const [hand, s] of [['hL', 1], ['hR', -1]]) {
        const shoulder = add(chest, mul(lat, s * LEN.halfShoulder));
        const centre = demo.elbowDown ? add(shoulder, [0, -LEN.upper, 0]) : shoulder;
        out[hand] = add(centre, mul(unit(sub(out[hand], centre)), demo.elbowDown ? LEN.fore - 0.0005 : demo.reach));
      }
    }
    return out;
  }

  // where the toes point from the ankle, for a solved pose
  function toe(demo, s, side) {
    const an = s['an' + side], kn = s['kn' + side];
    if (demo.id === 'sideplank') return [an[0], Math.max(an[1] - 0.035, 0.035), an[2] + 0.14]; // forwards, with the face
    if (demo.id === 'pushup' || demo.id === 'incline') return [an[0] - 0.05, 0.03, an[2]];
    if (demo.id === 'yraise' || demo.id === 'angel') return [an[0] - 0.14, 0.05, an[2]];
    if (demo.supine && an[1] <= 0.16) return [an[0] - 0.14, 0.035, an[2]]; // away from the hips
    if (demo.id === 'splitsquat' && side === 'R') return [an[0] + 0.07, 0.03, an[2]];
    if (demo.id === 'squat') return [an[0] + 0.13, 0.035, an[2] + (side === 'L' ? 0.05 : -0.05)]; // slightly out
    if (an[1] > 0.16 && demo.day === 'core') return [an[0] - 0.12, an[1] + (kn[1] - an[1] > 0.2 ? -0.03 : 0.07), an[2]];
    return [an[0] + 0.14, Math.max(an[1] - 0.035, 0.035), an[2]];
  }

  const api = { LEN, DEMOS, solve, poseAt, toe };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FORM = api;
})(this);

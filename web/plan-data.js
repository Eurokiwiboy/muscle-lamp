// The sample plan. It is invented, and it is not coaching or medical advice.
// Load your own on the day screen instead of editing this; PLAN.md explains the format.
(function (root) {
  const kit = typeof module !== 'undefined' && module.exports ? require('./userplan.js') : root.PLANKIT;
  const move = (ex, sets, reps, extra) => Object.assign({ ex, sets, reps }, extra);
  const session = (title, minutes, detail, steps) => ({ title, minutes, detail, steps });

  const push = session('Push and trunk', 25, 'Stop each set with 2 or 3 clean reps left.', [
    move('pushup', 3, 'floor', { rest: 90 }), move('incline', 2, '8 to 12'), move('ohp', 2, '8 to 12'),
    { ex: 'hollow', type: 'hold', mode: 'target', sets: 3 }]);
  const pull = session('Pull', 25, 'Band work and back. Move slowly on the way down.', [
    move('row', 3, '10 to 15'), move('pullapart', 2, '15'), move('yraise', 2, '8'), move('curl', 2, '12')]);
  const legs = session('Legs', 25, 'Controlled reps. Keep your whole foot on the floor.', [
    move('squat', 3, '10 to 15'), move('splitsquat', 2, '8', { perSide: true }), move('rdl', 2, '12'), move('bridge', 2, '15'),
    { type: 'wait', label: 'Cool down walk', seconds: 300 }]);
  const core = session('Core and mobility', 15, 'An easy day. Stop each hold before your form goes.', [
    move('deadbug', 2, '6', { perSide: true }), move('angel', 2, '8'),
    { ex: 'sideplank', type: 'hold', sets: 2, mode: 'range', lo: 15, hi: 30, perSide: true, rest: 45 }]);

  const SAMPLE = { weeks: 8, week: [push, legs, pull, core, push, legs, core] };

  // a plan the user loaded on this phone wins over the sample; a damaged one is ignored
  let plan = null, own = false, template = SAMPLE;
  try {
    const saved = root.localStorage && root.localStorage.getItem('guide-plan');
    if (saved) { const loaded = JSON.parse(saved); plan = kit.expand(loaded); template = loaded; own = true; }
  } catch (e) { plan = null; }
  plan = plan || kit.expand(SAMPLE);
  Object.assign(plan, { own, template, sample: SAMPLE });
  if (typeof module !== 'undefined' && module.exports) module.exports = plan; else root.PLAN = plan;
})(this);

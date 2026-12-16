// The plan format: checks a week template and turns it into dated days. Also used to check a file a user loads.
(function (root) {
  const EXERCISES = ['pushup', 'incline', 'ohp', 'pullapart', 'row', 'curl', 'yraise', 'angel', 'hollow', 'hollowtuck',
    'hollowlong', 'deadbug', 'sideplank', 'squat', 'splitsquat', 'rdl', 'bridge'];

  const need = (ok, where, what) => { if (!ok) throw new Error(`${where}: ${what}`); };
  const whole = (v, min, max, where, what) => { need(Number.isInteger(v) && v >= min && v <= max, where, `${what} must be a whole number from ${min} to ${max}`); return v; };
  const text = (v, max, where, what) => { need(typeof v === 'string' && v.length <= max, where, `${what} must be text of at most ${max} characters`); return v; };
  const object = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

  // returns a clean copy, so nothing unknown from a loaded file reaches the page
  function step(s, where) {
    need(object(s), where, 'each step must be an object');
    if (s.type === 'wait') return { type: 'wait', label: text(s.label, 60, where, 'label'), seconds: whole(s.seconds, 10, 3600, where, 'seconds') };
    need(EXERCISES.includes(s.ex), where, `unknown exercise "${String(s.ex).slice(0, 30)}"`);
    const out = { ex: s.ex, type: s.type === undefined ? 'reps' : s.type, sets: whole(s.sets, 1, 20, where, 'sets'),
      perSide: s.perSide === true, rest: whole(s.rest === undefined ? 60 : s.rest, 0, 600, where, 'rest') };
    if (s.note !== undefined) out.note = text(s.note, 200, where, 'note');
    need(s.level === undefined || s.ex === 'hollow', where, 'level is for "hollow" only');
    if (s.level !== undefined) out.level = whole(s.level, 1, 3, where, 'level');
    if (out.type === 'reps') {
      need(typeof s.reps === 'string' && /^(floor|max|\d{1,3}( to \d{1,3})?)$/.test(s.reps), where, 'reps must be like "12", "8 to 12", "floor" or "max"');
      const [lo, hi] = s.reps.split(' to ').map(Number);
      need(!(hi < lo), where, 'the second rep number must not be smaller than the first');
      out.reps = s.reps;
    } else {
      need(out.type === 'hold', where, 'type must be "reps", "hold" or "wait"');
      need(['target', 'range', 'max'].includes(s.mode), where, 'mode must be "target", "range" or "max"');
      need(s.mode !== 'target' || s.ex === 'hollow', where, 'mode "target" is for "hollow" only');
      out.mode = s.mode;
      if (s.mode === 'range') {
        out.lo = whole(s.lo, 1, 600, where, 'lo');
        out.hi = whole(s.hi, out.lo, 600, where, 'hi');
      }
    }
    need((out.reps !== 'max' && out.mode !== 'max') || out.sets === 1, where, 'a "max" step has one set');
    return out;
  }

  function session(s, where) {
    need(object(s), where, 'a day must be a session or null');
    need(Array.isArray(s.steps) && s.steps.length >= 1 && s.steps.length <= 30, where, 'steps must list 1 to 30 steps');
    return { title: text(s.title, 80, where, 'title'), time: text(s.time === undefined ? '18:00' : s.time, 10, where, 'time'),
      minutes: whole(s.minutes === undefined ? 30 : s.minutes, 1, 600, where, 'minutes'),
      detail: text(s.detail === undefined ? '' : s.detail, 500, where, 'detail'), strength: true,
      steps: s.steps.map((x, i) => step(x, `${where}, step ${i + 1}`)) };
  }

  function check(plan) {
    need(object(plan), 'Plan', 'the file must hold one object');
    need(Array.isArray(plan.week) && plan.week.length === 7, 'Plan', '"week" must list 7 days, Monday first (null for a rest day)');
    need(plan.week.some((d) => d !== null), 'Plan', 'at least one day needs a session');
    const names = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
    return { week: plan.week.map((d, i) => (d === null ? null : session(d, names[i]))), weeks: whole(plan.weeks === undefined ? 8 : plan.weeks, 1, 52, 'Plan', 'weeks') };
  }

  // the plan always starts on the Monday of the current week, in the phone's own time zone
  function expand(template, now = new Date()) {
    const { week, weeks } = check(template);
    const format = new Intl.DateTimeFormat('en-CA');
    const monday = new Date(now);
    monday.setHours(12, 0, 0, 0);
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
    const days = {};
    for (let i = 0; i < weeks * 7; i++) {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      days[format.format(d)] = week[i % 7] === null ? [] : [week[i % 7]];
    }
    const dates = Object.keys(days);
    return { days, start: dates[0], end: dates[dates.length - 1],
      pain: 'Check with a doctor before you start a new exercise plan. Stop any movement that causes sharp pain, numbness, chest pain or faintness.' };
  }

  const api = { check, expand };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.PLANKIT = api;
})(this);

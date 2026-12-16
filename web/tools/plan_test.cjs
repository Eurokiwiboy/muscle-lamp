// Checks the plan format rules. Run: node tools/plan_test.cjs
const assert = require('assert');
const { check, expand } = require('../userplan.js');
const sample = require('../plan-data.js').sample;

check(sample);
const plan = expand(sample, new Date('2026-03-04T09:00:00'));   // a Wednesday
assert.strictEqual(plan.start, '2026-03-02');
assert.strictEqual(Object.keys(plan.days).length, 56);
assert.strictEqual(plan.days['2026-03-04'][0].title, 'Pull');

const one = (step) => ({ week: [{ title: 't', steps: [step] }, null, null, null, null, null, null] });
check(one({ ex: 'squat', sets: 3, reps: '10' }));
assert.strictEqual(expand(one({ ex: 'squat', sets: 1, reps: '1' }), new Date('2026-03-03T09:00:00')).days['2026-03-03'].length, 0);
const bad = [null, [], {}, { week: [] }, { week: Array(7).fill(null) }, { ...one({ ex: 'squat', sets: 1, reps: '1' }), weeks: 1e9 },
  one({ ex: '<img>', sets: 1, reps: '1' }), one({ ex: 'squat', sets: 1e9, reps: '1' }), one({ ex: 'squat', sets: 1, reps: 'lots' }),
  one({ ex: 'squat', type: 'hold', mode: 'target', sets: 1 }), one({ ex: 'sideplank', type: 'hold', mode: 'range', lo: 30, hi: 10, sets: 1 }),
  one({ type: 'wait', label: 'x', seconds: -1 }), one({ ex: 'squat', sets: 1, reps: '15 to 8' }), one({ ex: 'squat', sets: 1, reps: '5', level: 2 }), one({ ex: 'squat', sets: 3, reps: 'max' }), one({ ex: 'hollowtuck', type: 'hold', mode: 'target', sets: 1 })];
for (const b of bad) assert.throws(() => check(b), Error, JSON.stringify(b));
assert.ok(!('extra' in check(one({ ex: 'squat', sets: 1, reps: '1', extra: 'x' })).week[0].steps[0]));
console.log('plan format: all checks passed');

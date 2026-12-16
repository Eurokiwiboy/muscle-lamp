// Tap through every strength session at phone size and compare each screen with the plan data,
// including the 3D muscle model on each exercise screen. Needs the page served on local http.
// Run: GUIDE_URL=http://localhost:4392/ node tools/ui_test.cjs [folder-for-screenshots]
const fs = require('fs');
const path = require('path');
const { open } = require('./chrome.cjs');

// before the page loads: a clock the test can move, and a handle on the timer tick
const INIT = `
  window.__skew = 0; const realNow = Date.now.bind(Date); Date.now = () => realNow() + window.__skew;
  window.__ticks = []; const realInterval = window.setInterval.bind(window);
  window.setInterval = (fn, ms) => { window.__ticks.push(fn); return realInterval(fn, ms); };
  try { if (!sessionStorage.getItem('kept')) { localStorage.clear(); sessionStorage.setItem('kept', '1'); } } catch (e) {}
  // Chrome blocks vibration without a real tap, so count the calls instead
  window.__haptic = []; window.webkit = { messageHandlers: { haptic: { postMessage: (k) => window.__haptic.push(k) } } };
  window.__buzz = 0; navigator.vibrate = () => { window.__buzz += 1; return true; };
`;

// runs inside the page
function walk(date, number, opts) {
  const $ = (id) => document.getElementById(id);
  const bad = [];
  const shown = (id) => !$(id).hidden && $(id).offsetParent !== null;
  const pass = (seconds) => { window.__skew += seconds * 1000; window.__ticks.forEach((f) => f()); };
  const HOLLOW = ['hollowtuck', 'hollowlong', 'hollow'];
  $('date').value = date; $('date').dispatchEvent(new Event('change'));
  const sessions = PLAN.days[date].filter((s) => s.strength);
  const session = sessions[number];
  [...document.querySelectorAll('button.go')].filter((b) => b.textContent === 'Start session')[number].click();
  // what the screens should be, worked out here from the data, not by the app's own code
  const want = [];
  for (const s of session.steps) {
    if (s.type === 'wait') { want.push({ title: s.label, wait: true, seconds: s.seconds }); continue; }
    const id = s.ex === 'hollow' ? HOLLOW[(s.level || 1) - 1] : s.ex;
    const sets = s.sets;
    const name = FORM.DEMOS.find((d) => d.id === id).name;
    for (let n = 1; n <= sets; n++) {
      const sides = s.mode === 'range' && s.perSide ? 2 : 1;
      for (let side = 0; side < sides; side++) want.push({ title: name, s, n, sets, side });
    }
  }
  const got = [];
  let rests = 0;
  for (let guard = 0; guard < 200 && $('title').textContent !== 'Session done'; guard++) {
    const title = $('title').textContent, where = `${date} ${session.title} screen ${got.length + 1} (${title})`;
    if (document.documentElement.scrollWidth > innerWidth) bad.push(`${where}: page scrolls sideways`);
    const box = $('main').getBoundingClientRect();
    if (box.bottom > innerHeight + 1 || box.height < 56) bad.push(`${where}: main button is off screen or too small`);
    if (title === 'Rest') {
      rests += 1;
      pass(1);
      if (!shown('big') || !/^\d/.test($('big').textContent)) bad.push(`${where}: no rest countdown`);
      pass(120);
      if ($('main').textContent !== 'Start next set') bad.push(`${where}: rest did not end`);
      $('main').click();
      continue;
    }
    const w = want[got.length];
    got.push(title);
    if (!w || w.title !== title) { bad.push(`${where}: expected ${w ? w.title : 'the end'}`); break; }
    if (!shown('big')) bad.push(`${where}: the number is hidden`);
    if (w.wait) {
      if ($('big').textContent !== `${Math.floor(w.seconds / 60)}:${String(w.seconds % 60).padStart(2, '0')}`) bad.push(`${where}: wait shows ${$('big').textContent}`);
      $('main').click(); pass(w.seconds + 1);
      if ($('big').textContent !== '0') bad.push(`${where}: wait did not reach zero`);
      $('main').click();
      continue;
    }
    if (!shown('stageBox') || !shown('muscleBox') || !$('muscleBox').querySelector('canvas') || !$('cues').children.length) bad.push(`${where}: figure, 3D muscles or cues missing`);
    const exId = w.s.ex === 'hollow' ? HOLLOW[(w.s.level || 1) - 1] : w.s.ex, m3 = window.MUSCLE3D.stats();
    const wantClip = opts.clips.includes(exId), clipOn = shown('clip') && new RegExp(`clips/${exId}-(dark|light)\\.mp4$`).test($('clip').src);
    if (wantClip !== clipOn || wantClip === shown('view')) bad.push(`${where}: rendered clip ${clipOn ? 'on' : 'off'}, figure ${shown('view') ? 'on' : 'off'} for ${exId}`);
    if (m3.exercise !== exId || !m3.lit.p) bad.push(`${where}: 3D muscles show ${m3.exercise} with ${m3.lit.p} main parts lit, expected ${exId}`);
    if (w.sets > 1 && !$('sub').textContent.startsWith(`Set ${w.n} of ${w.sets}`)) bad.push(`${where}: shows "${$('sub').textContent}", expected set ${w.n} of ${w.sets}`);
    if (w.s.type === 'hold') {
      if (w.s.mode === 'range' && w.s.perSide && !$('sub').textContent.includes(w.side ? 'Right side' : 'Left side')) bad.push(`${where}: wrong side`);
      if (w.side) {   // the second side starts by itself
        if ($('say').textContent !== 'Switch sides.' || $('main').textContent !== 'Stop') bad.push(`${where}: did not switch sides by itself`);
        pass(5.2);
      } else { $('main').click(); pass(3.2); }
      const target = w.s.mode === 'target' ? 10 : w.s.mode === 'range' ? w.s.hi : 25;
      pass(target);
      if (Number($('big').textContent) < target) bad.push(`${where}: hold timer shows ${$('big').textContent}, expected ${target}`);
      if (w.s.mode !== 'max' && !$('target').classList.contains('hit')) bad.push(`${where}: no signal at the target`);
      $('main').click();
      if (!$('say').textContent.startsWith('Held ')) bad.push(`${where}: did not report the hold`);
      $('main').click();
    } else {
      const number_ = w.s.reps === 'max' ? 'Max' : w.s.reps === 'floor' ? '10' : w.s.reps.replace(' to ', '–');
      if ($('big').textContent !== number_) bad.push(`${where}: shows ${$('big').textContent}, expected ${number_}`);
      if (w.s.perSide !== $('unit').textContent.includes('each side')) bad.push(`${where}: "each side" is wrong`);
      $('main').click();
    }
  }
  if ($('title').textContent !== 'Session done') bad.push(`${date} ${session.title}: never reached the end`);
  if (got.length !== want.length) bad.push(`${date} ${session.title}: ${got.length} screens, expected ${want.length}`);
  $('main').click();
  if ($('day').hidden) bad.push(`${date}: did not return to the day screen`);
  return { bad, screens: got.length, rests };
}

(async () => {
  const shots = process.argv[2];
  if (shots) fs.mkdirSync(shots, { recursive: true });
  const browser = await open({ init: INIT, url: process.env.GUIDE_URL || 'http://localhost:4392/' });
  // load the 3D model once, the way opening the explorer would
  await browser.evaluate("document.getElementById('explore').open = true; window.MUSCLE3D.mount(document.getElementById('exploreBox')).then(() => window.MUSCLE3D.stats().meshes)");
  // the exercises app.js has a rendered clip for, read from its CLIPS table
  const CLIP_IDS = [...fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8').match(/const CLIPS = \{([^}]*)\}/)[1].matchAll(/(\w+): 'clips\//g)].map((x) => x[1]);
  const run = (date, number, opts) => browser.evaluate(`(${walk})(...${JSON.stringify([date, number, Object.assign({ clips: CLIP_IDS }, opts)])})`);
  const problems = [];
  const list = await browser.evaluate('Object.entries(PLAN.days).flatMap(([d, all]) => all.filter((s) => s.strength).map((s, i) => [d, i, s.title]))');
  let screens = 0, rests = 0;
  for (const [date, number] of list) {
    const r = await run(date, number, {});
    problems.push(...r.bad); screens += r.screens; rests += r.rests;
    if (problems.length > 25) break;
  }
  console.log(`walked ${list.length} strength sessions, ${screens} work and wait screens, ${rests} rests`);
  // the 3D figure really draws and really moves, for every exercise
  // every day screen shows its sessions and fits the width
  const days = await browser.evaluate(`(() => {
    const bad = [], field = document.getElementById('date');
    for (const [d, sessions] of Object.entries(PLAN.days)) {
      field.value = d; field.dispatchEvent(new Event('change'));
      const cards = [...document.querySelectorAll('#sessions > section')];
      if (cards.length !== sessions.length || cards.some((c, i) => !c.textContent.includes(sessions[i].title))) bad.push(d + ': day screen does not match the data');
      if (cards.filter((c) => c.querySelector('button.go')).length !== sessions.filter((x) => x.strength).length) bad.push(d + ': wrong number of start buttons');
      if (document.documentElement.scrollWidth > innerWidth) bad.push(d + ': day screen scrolls sideways');
    }
    return { bad, count: Object.keys(PLAN.days).length };
  })()`);
  problems.push(...days.bad);
  console.log(`opened ${days.count} day screens`);

  const flat = await browser.evaluate(`(async () => {
    const canvas = document.createElement('canvas');
    canvas.style.cssText = 'width:358px;height:300px'; document.body.appendChild(canvas);
    const figure = FIGURE.create(canvas, document.documentElement), bad = [];
    const copy = document.createElement('canvas'); copy.width = 90; copy.height = 75;
    const g = copy.getContext('2d', { willReadFrequently: true });
    const grab = (t) => { figure.draw(t); g.clearRect(0, 0, 90, 75); g.drawImage(canvas, 0, 0, 90, 75); return g.getImageData(0, 0, 90, 75).data; };
    for (const d of FORM.DEMOS) {
      figure.setDemo(d.id);
      const lit = new Set(figure.patches.filter((p) => p.o.visible).map((p) => p.muscle));
      const m = MUSCLES.EXERCISE_MUSCLES[d.id];
      const drawn = new Set(figure.patches.map((p) => p.muscle));   // the simple figure has patches for some areas only
      for (const name of [...m.p, ...m.s]) if (drawn.has(name) && !lit.has(name)) bad.push(d.id + ': ' + name + ' is not highlighted on the 3D figure');
      const a = grab(0), b = grab(d.id === 'angel' ? 3.2 : d.keys[1][0]);
      let painted = 0, moved = 0;
      for (let i = 0; i < a.length; i += 4) { if (a[i + 3] > 0) painted++; if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 3] - b[i + 3]) > 30) moved++; }
      if (painted < 300) bad.push(d.id + ': figure is blank');
      if (moved < 8) bad.push(d.id + ': nothing moves (' + moved + ' pixels)');
    }
    canvas.remove();
    return bad;
  })()`);
  problems.push(...flat);

  if (shots) {
    const at = async (name, code) => { await browser.evaluate(code); await browser.sleep(700); await browser.shot(path.join(shots, name + '.png')); };
    const day = (d) => `(() => { const e = document.getElementById('date'); e.value = '${d}'; e.dispatchEvent(new Event('change')); window.scrollTo(0,0); })()`;
    const tap = (id) => `document.getElementById('${id}').click()`;
    await at('1-day', day(await browser.evaluate('PLAN.start')));
    await at('2-reps', "[...document.querySelectorAll('button.go')].find((b) => b.textContent === 'Start session').click()");
    await at('3-after-set', tap('main'));
    await browser.evaluate(`${tap('quit')}; ${tap('quit')}`);
  }
  const buzzes = await browser.evaluate('window.__buzz');
  // swaps, the timed wait, history and loading a plan
  const timers = await browser.evaluate(`(() => {
    const bad = [], $ = (id) => document.getElementById(id), tap = (id) => $(id).click();
    const pass = (s) => { window.__skew += s * 1000; window.__ticks.forEach((f) => f()); };
    $('date').value = Object.keys(PLAN.days).find((k) => PLAN.days[k].some((s) => s.strength)); $('date').dispatchEvent(new Event('change'));
    document.querySelector('button.go').click();
    for (let i = 0; i < 9 && $('title').textContent !== 'Rest'; i++) tap('main');
    const before = $('big').textContent;
    tap('pause'); pass(40);
    if ($('big').textContent !== before || $('pause').textContent !== 'Resume timer') bad.push('pause did not hold the rest: ' + before + ' to ' + $('big').textContent);
    tap('extra');
    if ($('big').textContent === before) bad.push('adding time while paused did not show');
    tap('pause');
    window.__haptic.length = 0;
    for (let i = 0; i < 200 && $('main').textContent !== 'Start next set'; i++) pass(1);
    if (window.__haptic.join() !== 'tick,tick,tick,done') bad.push('end of rest signals: ' + window.__haptic.join());
    tap('mute');
    if ($('mute').textContent !== 'Sound off' || JSON.parse(localStorage.getItem('guide-settings')).sound !== 0) bad.push('mute was not kept');
    tap('mute'); tap('quit'); tap('quit');
    return bad;
  })()`);
  problems.push(...timers);
  const features = await browser.evaluate(`(() => {
    const bad = [], $ = (id) => document.getElementById(id), tap = (id) => $(id).click();
    const pick = (title) => {
      const d = Object.keys(PLAN.days).find((k) => PLAN.days[k].some((s) => s.title === title));
      $('date').value = d; $('date').dispatchEvent(new Event('change'));
      document.querySelector('button.go').click();
    };
    const leave = () => { tap('quit'); tap('quit'); };
    localStorage.removeItem('guide-history');
    pick('Push and trunk');
    const swaps = () => [...$('swap').querySelectorAll('button')];
    if ($('title').textContent !== 'Push-up' && !swaps().length) bad.push('no swap offered on the first exercise');
    swaps().find((b) => b.textContent.startsWith('Easier')).click();
    if (!/ncline/.test($('title').textContent) || $('big').textContent !== '8–12') bad.push('easier swap gave ' + $('title').textContent + ' ' + $('big').textContent);
    tap('main'); leave();
    const h = JSON.parse(localStorage.getItem('guide-history'));
    if (!h || h.length !== 1 || h[0].done !== 1) bad.push('history after one set: ' + JSON.stringify(h));
    if (!$('historyList').textContent.includes('Push and trunk')) bad.push('history not listed');
    localStorage.removeItem('guide-history');
    pick('Push and trunk');
    swaps().find((b) => b.textContent.startsWith('Easier')).click(); swaps().find((b) => b.textContent.startsWith('Harder')).click();
    if ($('big').textContent !== '10') bad.push('swapping back to the push-up gave ' + $('big').textContent);
    for (let i = 0; i < 200 && $('title').textContent !== 'Session done'; i++) { if (/^Start hold/.test($('main').textContent)) { tap('skipMove'); } else tap('main'); }
    leave();
    localStorage.removeItem('guide-history');
    pick('Pull');   // all reps, so Back and Set done really finishes a second time
    for (let i = 0; i < 200 && $('title').textContent !== 'Session done'; i++) tap('main');
    tap('back'); tap('main');
    const twice = JSON.parse(localStorage.getItem('guide-history'));
    if ($('title').textContent !== 'Session done' || twice.length !== 1 || twice[0].done !== twice[0].of) bad.push('going back after finishing gave ' + JSON.stringify(twice));
    leave();
    pick('Legs');
    for (let i = 0; i < 80 && $('title').textContent !== 'Cool down walk'; i++) tap('skipMove');
    if ($('title').textContent !== 'Cool down walk' || $('main').textContent !== 'Start 5 min timer') bad.push('wait screen: ' + $('title').textContent + ' / ' + $('main').textContent);
    leave();
    $('planText').value = '{"week":[]}'; tap('planLoadText');
    if (!$('planError').textContent.includes('did not load')) bad.push('a broken plan was not refused');
    const one = { title: 'My <b>day</b>', steps: [{ ex: 'squat', sets: 1, reps: '5' }] };
    $('planText').value = JSON.stringify({ weeks: 1, week: Array(7).fill(one) }); tap('planLoadText');
    return bad;
  })()`);
  problems.push(...features);
  await browser.sleep(2500);
  const own = await browser.evaluate("({ state: document.getElementById('planState').textContent, title: document.querySelector('#sessions h3').textContent, injected: Boolean(document.querySelector('#sessions h3 b')) })");
  if (!own.state.includes('your own plan') || own.title !== 'My <b>day</b>' || own.injected) problems.push('own plan did not load safely: ' + JSON.stringify(own));
  console.log('features checked: swaps, history, timed wait, own plan, pause, count-in, mute, side switch');

  console.log(`end-of-rest and hold signals fired: ${buzzes}`);
  if (buzzes < rests) problems.push('fewer signals than rests');
  problems.push(...browser.errors.map((e) => 'page error: ' + e));
  console.log(`${problems.length} problems`);
  problems.slice(0, 25).forEach((p) => console.log('  ' + p));
  browser.close();
  process.exit(problems.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

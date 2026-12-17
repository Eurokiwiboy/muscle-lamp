// The session guide: pick a day, then tap through its sets, holds and rests. Plan and history stay on this phone.
(function () {
  const { PLAN, FORM, MUSCLES, FIGURE, KEEP } = window;
  const $ = (id) => document.getElementById(id);
  const make = (tag, text, cls) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; };
  const button = (label, click, cls) => { const b = make('button', label, cls); b.type = 'button'; b.onclick = click; return b; };
  const HOLLOW = ['hollowtuck', 'hollowlong', 'hollow'];
  const LEVELS = ['1 Tuck', '2 Long legs', '3 Full'];
  const GET_READY = 3, SWITCH_SIDES = 5, NEXT_AFTER = 4;
  const CHAINS = [['incline', 'pushup'], ['squat', 'splitsquat'], HOLLOW];   // easier first

  // settings are remembered on this phone only; the page works the same if storage is blocked
  const settings = { floorReps: 10, hollowLevel: 1, hollowSecs: 10, sound: 1, voice: 0 };
  // only whole numbers in range are taken from storage, so a damaged value cannot stop the page
  const LIMITS = { floorReps: [1, 40], hollowLevel: [1, 3], hollowSecs: [5, 60], sound: [0, 1], voice: [0, 1] };
  try {
    const saved = JSON.parse(localStorage.getItem('guide-settings') || '{}');
    for (const [key, [min, max]] of Object.entries(LIMITS)) if (Number.isInteger(saved[key]) && saved[key] >= min && saved[key] <= max) settings[key] = saved[key];
  } catch (e) { /* defaults */ }
  const save = () => { try { localStorage.setItem('guide-settings', JSON.stringify(settings)); } catch (e) { /* not kept */ } };

  const today = () => new Intl.DateTimeFormat('en-CA').format(new Date());
  const clamp = (d) => (d < PLAN.start ? PLAN.start : d > PLAN.end ? PLAN.end : d);
  const shift = (d, n) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  const longDate = (d) => new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(d + 'T12:00:00Z'));
  let date = clamp(today());

  const demoOf = (step) => (step.ex === 'hollow' ? HOLLOW[(step.level || settings.hollowLevel) - 1] : step.ex);
  const nameOf = (step) => (step.type === 'wait' ? step.label : FORM.DEMOS.find((d) => d.id === demoOf(step)).name);
  const side = (step) => (step.perSide ? ' a side' : '');
  const span = (s) => (s < 60 ? `${s} s` : s % 60 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${s / 60} min`);
  function prescription(step, sets) {
    if (step.type === 'wait') return span(step.seconds);
    if (step.reps === 'max') return 'one max set';
    if (step.mode === 'max') return 'one max hold';
    const count = `${sets} ${sets === 1 ? 'set' : 'sets'}`;
    if (step.mode === 'target') return `${count} of ${settings.hollowSecs} s`;
    if (step.mode === 'range') return `${count} of ${step.lo} to ${step.hi} s${side(step)}`;
    return `${count} of ${step.reps === 'floor' ? settings.floorReps : step.reps}${side(step)}`;
  }
  // one entry per screen: work, rest or wait
  function screensFor(steps) {
    const list = [];
    steps.filter((s) => !s.skip).forEach((step, index, live) => {
      if (step.type === 'wait') { list.push({ kind: 'wait', step, index }); return; }
      for (let set = 1; set <= step.sets; set++) {
        const sides = step.mode === 'range' && step.perSide ? ['Left side', 'Right side'] : [''];
        for (const which of sides) list.push({ kind: 'work', step, index, set, which });
        const nextIsWait = set === step.sets && live[index + 1] && live[index + 1].type === 'wait';
        const last = set === step.sets && index === live.length - 1;
        if (!last && !nextIsWait && step.rest) list.push({ kind: 'rest', seconds: step.rest, step, index });
      }
    });
    return list;
  }

  // ---- what today's session becomes: moves that hurt are swapped or left out, and targets follow how they felt
  const chainOf = (step) => CHAINS.find((c) => c.includes(demoOf(step)));
  function change(step, next) {
    const chain = chainOf(step);
    if (!chain || !chain.includes(next)) return;   // only within a family, whatever storage says
    const level = HOLLOW.indexOf(next) + 1;
    step.ex = level ? 'hollow' : next;
    step.level = level || undefined;
    if (next === 'splitsquat') step.perSide = true;
    if (next === 'squat') step.perSide = false;
    if (next !== 'pushup' && step.reps === 'floor') { step.floor = true; step.reps = '8 to 12'; }
    if (next === 'pushup' && step.floor) step.reps = 'floor';
  }
  function planned(list, saved) {
    const avoid = KEEP.avoided(), tune = saved ? saved.base.tune : KEEP.tuned();
    return list.map((original, i) => {
      const step = Object.assign({}, original);
      if (step.type === 'wait') return step;
      if (saved) {
        const c = saved.choices[i] || {};
        if (c.ex !== demoOf(step)) change(step, c.ex);
        step.skip = c.skip === true;
      } else {
        for (let n = 0; n < 3 && avoid[demoOf(step)] && avoid[demoOf(step)] !== 'skip'; n++) change(step, avoid[demoOf(step)]);
        step.skip = avoid[demoOf(step)] === 'skip';
      }
      return KEEP.harder(step, tune[demoOf(step)] || 0);
    });
  }

  // ---- day screen
  function stepper(label, key, min, max, unit) {
    const row = make('div', undefined, 'set-row');
    const out = make('output', settings[key] + unit);
    const change = (by) => { settings[key] = Math.min(max, Math.max(min, settings[key] + by)); out.textContent = settings[key] + unit; save(); renderSessions(); };
    const box = make('div', undefined, 'step');
    const less = button('−', () => change(-1)), more = button('+', () => change(1));
    less.setAttribute('aria-label', 'Lower ' + label); more.setAttribute('aria-label', 'Raise ' + label);
    box.append(less, out, more);
    row.append(make('span', label), box);
    return row;
  }
  function renderSettings(steps) {
    const box = $('settings');
    const floor = steps.some((s) => s.reps === 'floor');
    const holds = steps.some((s) => s.ex === 'hollow' && (!s.level || s.mode === 'target'));
    box.hidden = !floor && !holds;
    box.replaceChildren(make('h3', 'Your numbers'));
    if (floor) {
      box.append(stepper('Floor push-up reps', 'floorReps', 1, 40, ''), make('p', 'About 60 percent of the most clean reps you can do.', 'muted small'));
    }
    if (holds) {
      const row = make('div', undefined, 'set-row'), seg = make('div', undefined, 'seg');
      LEVELS.forEach((label, i) => {
        const b = button(label, () => { settings.hollowLevel = i + 1; save(); renderDay(); });
        b.setAttribute('aria-pressed', String(settings.hollowLevel === i + 1));
        seg.append(b);
      });
      row.append(make('span', 'Hollow hold level'), seg);
      box.append(row, stepper('Hollow hold time', 'hollowSecs', 5, 60, ' s'),
        make('p', 'About 60 percent of your best clean hold. Move up a level when 3 holds of 30 s are clean.', 'muted small'));
    }
  }
  function sessionCard(session) {
    const card = make('section', undefined, 'card');
    card.append(make('h3', session.title), make('p', `${session.time}, about ${session.minutes} min`, 'muted'));
    if (!session.strength) { card.append(make('p', session.detail)); return card; }
    const { steps } = session;
    const list = make('ul', undefined, 'moves');
    const mine = planned(steps);
    for (const s of mine) {
      const li = make('li');
      li.append(make('span', nameOf(s)), make('span', s.skip ? 'left out, it hurt' : prescription(s, s.sets)));
      list.append(li);
    }
    card.append(list);
    if (mine.some((s) => !s.skip)) card.append(button('Start session', () => start(session), 'go'));
    if (Object.keys(KEEP.avoided()).length) card.append(button('Put back moves that hurt', () => { KEEP.remove('guide-avoid'); renderSessions(); }));
    const words = make('details');
    words.append(make('summary', 'The plan, word for word'), make('p', session.detail));
    card.append(words);
    return card;
  }
  function renderSessions() {
    const cards = PLAN.days[date].map(sessionCard);
    const saved = KEEP.savedSession();
    const session = saved && (PLAN.days[saved.date] || []).find((s) => s.strength && s.title === saved.title);
    if (session && saved.at > 0) {
      const card = make('section', undefined, 'card stack');
      card.append(make('h3', 'You were part way through'), make('p', `${session.title}, ${saved.done.length} sets done.`, 'muted'),
        button('Carry on', () => start(session, saved), 'go'),
        button('Forget it', () => { KEEP.dropSession(); renderSessions(); }));
      cards.unshift(card);
    }
    $('sessions').replaceChildren(...cards);
  }
  function renderDay() {
    $('date').value = date; $('date').min = PLAN.start; $('date').max = PLAN.end;
    $('prev').disabled = date === PLAN.start; $('next').disabled = date === PLAN.end;
    const now = today();
    const strength = PLAN.days[date].filter((s) => s.strength);
    $('dayLabel').textContent = `${longDate(date)}${date === now ? ', today' : ''}.` + (strength.length ? '' : ' No strength session.');
    renderSessions();
    $('painRule').textContent = PLAN.pain;
    renderSettings(strength.flatMap((s) => s.steps));
    renderHistory();
  }
  const go = (d) => { date = clamp(d); renderDay(); };
  $('prev').onclick = () => go(shift(date, -1));
  $('next').onclick = () => go(shift(date, 1));
  $('date').onchange = () => { if ($('date').value) go($('date').value); };

  // ---- your plan and history, kept on this phone only
  const readHistory = () => { try { const h = JSON.parse(localStorage.getItem('guide-history') || '[]'); return Array.isArray(h) ? h.filter((x) => x && typeof x.date === 'string' && typeof x.title === 'string' && [x.done, x.of, x.minutes].every(Number.isInteger)) : []; } catch (e) { return []; } };
  function renderHistory() {
    const all = readHistory();
    $('historyList').replaceChildren(...all.slice(-20).reverse().map((h) => {
      const li = make('li');
      li.append(make('span', `${h.date}, ${h.title}`), make('span', `${h.done} of ${h.of} sets, ${h.minutes} min`));
      return li;
    }));
    $('historyEmpty').hidden = all.length > 0;
    $('historyText').hidden = true;
    $('historyClear').textContent = 'Clear history';
  }
  $('historyExport').onclick = () => { $('historyText').value = JSON.stringify(readHistory(), null, 1); $('historyText').hidden = false; $('historyText').select(); };
  let clearArmed = 0;
  $('historyClear').onclick = () => {
    if (Date.now() - clearArmed > 4000) { clearArmed = Date.now(); $('historyClear').textContent = 'Tap again to clear'; setTimeout(() => { $('historyClear').textContent = 'Clear history'; }, 4000); return; }
    try { localStorage.removeItem('guide-history'); } catch (e) { /* nothing kept */ }
    $('historyClear').textContent = 'Clear history'; renderHistory();
  };
  $('planSample').hidden = !PLAN.own;
  $('planState').textContent = PLAN.own ? 'You are using your own plan.' : 'You are using the invented sample plan.';
  $('planFile').onchange = async () => {
    const file = $('planFile').files[0];
    if (!file) return;
    try {
      if (file.size > 100000) throw new Error('The file is over 100 KB.');
      const clean = window.PLANKIT.check(JSON.parse(await file.text()));
      localStorage.setItem('guide-plan', JSON.stringify(clean));
      location.reload();
    } catch (e) { $('planError').textContent = `That plan did not load. ${e.message}`; $('planFile').value = ''; }
  };
  $('planSample').onclick = () => { localStorage.removeItem('guide-plan'); location.reload(); };
  $('planShow').onclick = () => { $('planText').value = JSON.stringify(PLAN.template, null, 1); $('planText').hidden = false; $('planText').select(); };
  $('planLoadText').onclick = () => {
    try {
      const clean = window.PLANKIT.check(JSON.parse($('planText').value));
      localStorage.setItem('guide-plan', JSON.stringify(clean));
      location.reload();
    } catch (e) { $('planError').textContent = `That plan did not load. ${e.message}`; }
  };

  // ---- session screens
  let current = null, started = 0, ended = 0, done = new Set(), base = null, day = '';
  let figure = null, screens = [], at = 0, steps = [];
  let timer = null; // { phase: 'idle' | 'ready' | 'run' | 'stopped', from, until, held, rang }
  let clock = 0, lastFrame = null, frozen = false, sound = null, lock = null, quitArmed = 0;
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // every demo has a looping clip in both themes, rendered in Blender from our own rig (see MODEL-LICENCE.txt);
  // tools/check_model.py fails if a file is missing or a demo in poses.js has no entry here
  const CLIPS = {
    pushup: 'clips/pushup', incline: 'clips/incline', ohp: 'clips/ohp', pullapart: 'clips/pullapart', row: 'clips/row',
    curl: 'clips/curl', yraise: 'clips/yraise', angel: 'clips/angel', hollowtuck: 'clips/hollowtuck', hollowlong: 'clips/hollowlong',
    hollow: 'clips/hollow', deadbug: 'clips/deadbug', sideplank: 'clips/sideplank', squat: 'clips/squat', splitsquat: 'clips/splitsquat',
    rdl: 'clips/rdl', bridge: 'clips/bridge',
  };

  // a locked phone or a call leaves the sound suspended, so wake it before use and on any touch
  const wake = () => { try { if (sound && sound.state !== 'running') sound.resume(); } catch (e) { /* silent is fine */ } };
  function tone(frequency, seconds) {
    if (!settings.sound) return;
    wake();
    try {
      const o = sound.createOscillator(), g = sound.createGain();
      o.frequency.value = frequency; g.gain.value = 0.25; o.connect(g); g.connect(sound.destination);
      o.start(); o.stop(sound.currentTime + seconds);
    } catch (e) { /* silent is fine */ }
  }
  // the iPhone app turns these into a buzz; a browser has no such handler
  const buzz = (kind) => { try { window.webkit.messageHandlers.haptic.postMessage(kind); } catch (e) { /* not in the app */ } };
  function beep() {
    tone(880, 0.35); buzz('done');
    if (navigator.vibrate) navigator.vibrate(250);
  }
  // 3, 2, 1 before a countdown ends, once per number
  function countIn(left) {
    if (left < 1 || left > 3 || timer.count === left) return;
    timer.count = left; tone(600, 0.1); buzz('tick');
  }
  document.addEventListener('pointerdown', wake);
  // the iPhone app speaks and listens; a browser speaks only
  const app = (name) => (window.webkit && window.webkit.messageHandlers ? window.webkit.messageHandlers[name] : undefined);
  function speak(text) {
    if (!settings.sound) return;
    try {
      if (app('say')) app('say').postMessage(text);
      else if (window.speechSynthesis) { speechSynthesis.cancel(); speechSynthesis.speak(new SpeechSynthesisUtterance(text)); }
    } catch (e) { /* silent is fine */ }
  }
  const listen = (on) => { if (app('voice')) app('voice').postMessage({ on }); };
  const running = () => Boolean(timer) && at < screens.length && (timer.phase === 'run' || timer.phase === 'ready');
  const paused = () => (running() ? Boolean(timer.paused) : frozen);
  function renderTools() {
    // one button pauses whatever is moving: the timer and the clip together
    $('pause').hidden = at >= screens.length || (screens[at] && screens[at].kind === 'wait' && !running());
    $('pause').textContent = paused() ? (running() ? 'Resume' : 'Play') : 'Pause';
    $('voice').hidden = !app('voice');
    $('voice').textContent = settings.voice ? 'Voice on' : 'Voice off';
    $('voice').setAttribute('aria-pressed', String(Boolean(settings.voice)));
    $('mute').textContent = settings.sound ? 'Sound on' : 'Sound off';
    $('mute').setAttribute('aria-pressed', String(!settings.sound));
  }
  async function keepAwake() {
    try { lock = await navigator.wakeLock.request('screen'); } catch (e) { lock = null; }
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !$('run').hidden) { keepAwake(); wake(); } });

  function start(session, saved) {
    steps = planned(session.steps, saved);   // copies, so a swap lasts for this session only
    current = session; ended = 0;
    screens = screensFor(steps);
    day = saved ? saved.date : date;
    base = saved ? saved.base : { tune: KEEP.tuned(), floorReps: settings.floorReps, hollowSecs: settings.hollowSecs };
    started = saved ? saved.started : Date.now();
    done = new Set(saved ? saved.done.filter((i) => Number.isInteger(i) && i >= 0 && i < screens.length) : []);
    at = saved ? Math.min(Math.max(saved.at, 0), screens.length - 1) : 0;
    // beeps join music that is already playing instead of stopping it
    if (navigator.audioSession) navigator.audioSession.type = 'ambient';
    try { sound = sound || new (window.AudioContext || window.webkitAudioContext)(); sound.resume(); } catch (e) { sound = null; }
    $('day').hidden = true; $('run').hidden = false;
    if (!figure && window.THREE) {
      try { figure = FIGURE.create($('view'), document.documentElement); } catch (e) { figure = null; }
    }
    $('view').hidden = !figure; $('noThree').hidden = Boolean(figure);
    keepAwake();
    if (settings.voice) listen(true);
    show();
  }
  function leave() {
    if (at < screens.length) record(false);
    KEEP.dropSession();
    listen(false);
    $('run').hidden = true; $('day').hidden = false; timer = null; $('clip').pause();
    if (lock) lock.release().catch(() => {});
    renderDay(); window.scrollTo(0, 0);
    if ($('explore').open && window.MUSCLE3D) window.MUSCLE3D.mount($('exploreBox'), $('exPick').value || null);
  }
  const clockText = (s) => (s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : String(s));

  function demoFor(step) {
    const id = demoOf(step);
    const demo = FORM.DEMOS.find((d) => d.id === id);
    clock = still ? 1.9 : 0; frozen = still;
    if (figure) figure.setDemo(id);
    // a rendered muscle clip replaces the figure where one exists (tools/build_squat.py); the camera buttons do not apply to it
    const clip = CLIPS[id], v = $('clip');
    v.hidden = !clip; $('view').hidden = Boolean(clip) || !figure; $('noThree').hidden = Boolean(clip) || Boolean(figure);
    $('views').hidden = Boolean(clip) || !figure;
    if (clip) {
      const theme = getComputedStyle(document.documentElement).colorScheme.includes('dark') ? 'dark' : 'light';
      if (!v.src.endsWith(`${clip}-${theme}.mp4`)) { v.poster = `${clip}-${theme}-poster.jpg`; v.src = `${clip}-${theme}.mp4`; }
      if (frozen) v.pause(); else v.play().catch(() => {});
    } else if (v.src) { v.pause(); v.removeAttribute('src'); v.removeAttribute('poster'); v.load(); }
    if (window.MUSCLE3D) window.MUSCLE3D.mount($('muscleBox'), id);
    const m = MUSCLES.EXERCISE_MUSCLES[id];
    $('legend').replaceChildren(make('span', 'Main: ' + m.main), ...(m.help ? [make('span', 'Helping: ' + m.help, 'help')] : []), ...(m.note ? [make('span', m.note, 'note')] : []));
    $('cues').replaceChildren(...demo.cues.map((c) => make('li', c)));
  }
  function noteFor(screen) {
    const s = screen.step, parts = [];
    if (s.note) parts.push(s.note);
    if (s.reps === 'floor') parts.push('Stop with 2 or 3 clean reps left.');
    if (s.ex === 'incline') parts.push('Leave 2 reps in hand. Use lower hands once 3 sets of 12 are clean twice.');
    if (s.mode === 'target' || s.mode === 'max') parts.push('Stop when your lower back lifts.');
    return parts.join(' ');
  }
  function renderSwap(screen) {
    const s = screen.step, box = $('swap');
    if (screen.kind === 'rest' && screens[at + 1].step !== s) { renderRating(s); return; }
    const chain = screen.kind === 'work' && chainOf(s);
    const id = screen.kind === 'work' ? demoOf(s) : null;
    const options = chain ? [['Easier', chain[chain.indexOf(id) - 1]], ['Harder', chain[chain.indexOf(id) + 1]]].filter((o) => o[1]) : [];
    box.hidden = screen.kind !== 'work';
    box.replaceChildren(...options.map(([word, next]) => button(`${word}: ${FORM.DEMOS.find((d) => d.id === next).name}`, () => { change(s, next); show(); })),
      ...(screen.kind === 'work' ? [button('That hurts', () => hurt(s))] : []));
  }
  // swap to an easier move, or leave this one out, today and from now on
  function hurt(step) {
    const id = demoOf(step), chain = chainOf(step), easier = chain && chain[chain.indexOf(id) - 1];
    const avoid = KEEP.avoided();
    avoid[id] = easier || 'skip';
    KEEP.write('guide-avoid', avoid);
    if (easier) { change(step, easier); show(); } else skipExercise();
    $('say').textContent = easier ? 'Switched to an easier move. Stop if it still hurts.' : 'Left out, today and from now on.';
  }
  // one tap after an exercise sets its next target
  function renderRating(step) {
    const box = $('swap');
    box.hidden = step.type === 'wait' || step.reps === 'max' || step.mode === 'max';
    if (box.hidden) return;
    const rate = (by, chosen) => {
      const clamp = (key, v) => Math.min(LIMITS[key][1], Math.max(LIMITS[key][0], v));
      if (step.reps === 'floor') settings.floorReps = clamp('floorReps', base.floorReps + by);
      else if (step.mode === 'target') settings.hollowSecs = clamp('hollowSecs', base.hollowSecs + 5 * by);
      else {
        const tune = KEEP.tuned(), id = demoOf(step), v = Math.max(-5, Math.min(5, (base.tune[id] || 0) + by));
        if (v) tune[id] = v; else delete tune[id];
        KEEP.write('guide-tune', tune);
      }
      save();
      box.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === chosen)));
    };
    box.replaceChildren(make('span', 'How was that?'), ...[['Easy', 1], ['Right', 0], ['Hard', -1]].map(([word, by]) => { const b = button(word, () => rate(by, b)); return b; }));
  }
  function skipExercise() {
    const index = screens[at].index;
    let i = at;
    while (i < screens.length && (screens[i].index === index || screens[i].kind === 'rest')) i += 1;
    if (i >= screens.length) finish(); else { at = i; show(); }
  }
  function remember() {
    KEEP.saveSession({ date: day, title: current.title, started, at, done: [...done], base,
      choices: steps.map((s) => (s.type === 'wait' ? null : { ex: demoOf(s), skip: s.skip === true })) });
  }
  function show() {
    const screen = screens[at];
    quitArmed = 0; $('quit').textContent = 'End session';
    $('extra').hidden = true; $('say').textContent = ''; $('target').classList.remove('hit');
    $('back').disabled = at === 0;
    const work = screens.filter((x) => x.kind !== 'rest');
    $('progress').replaceChildren(...work.map((x) => { const i = screens.indexOf(x); return make('i', undefined, i === at ? 'now' : done.has(i) || (x.kind === 'wait' && i < at) ? 'done' : ''); }));
    $('count').textContent = `Exercise ${screen.index + 1} of ${steps.filter((s) => !s.skip).length}`;
    remember();
    const wait = screen.kind === 'wait';
    $('nowRow').hidden = false; // finishing a session hides it
    for (const id of ['stageBox', 'legend', 'cues', 'muscleBox']) $(id).hidden = wait;
    $('nowRow').style.gridTemplateColumns = wait ? 'minmax(0,1fr)' : '';
    $('nowRow').classList.toggle('waitbox', wait);
    $('skipMove').hidden = wait || screen.kind === 'rest';
    $('note').textContent = '';
    renderSwap(screen);
    timer = null;
    if (wait) {
      $('title').textContent = screen.step.label; $('sub').textContent = '';
      timer = { phase: 'idle', total: screen.step.seconds };
      $('big').textContent = clockText(screen.step.seconds); $('unit').textContent = '';
      $('main').textContent = `Start ${span(screen.step.seconds)} timer`;
    } else if (screen.kind === 'rest') {
      const next = screens[at + 1];
      $('title').textContent = 'Rest';
      $('sub').textContent = `Next: ${nameOf(next.step)}${next.step.sets > 1 ? `, set ${next.set} of ${next.step.sets}` : ''}`;
      demoFor(next.step);
      timer = { phase: 'run', until: Date.now() + screen.seconds * 1000 };
      $('main').textContent = 'Skip rest';
      speak(`Rest. Then ${nameOf(next.step)}.`);
      $('extra').hidden = false; $('extra').textContent = 'Add 30 s';
    } else {
      const s = screen.step;
      $('title').textContent = nameOf(s);
      $('sub').textContent = [s.sets > 1 ? `Set ${screen.set} of ${s.sets}` : 'One set', screen.which].filter(Boolean).join(', ');
      demoFor(s);
      $('note').textContent = noteFor(screen);
      if (s.type === 'hold') {
        timer = { phase: 'idle' };
        $('big').textContent = '0';
        $('unit').textContent = s.mode === 'target' ? `of ${settings.hollowSecs} seconds` : s.mode === 'range' ? `of ${s.lo} to ${s.hi} seconds` : 'seconds, as long as it stays clean';
        $('main').textContent = 'Start hold';
      } else {
        $('big').textContent = s.reps === 'max' ? 'Max' : s.reps === 'floor' ? settings.floorReps : s.reps.replace(' to ', '–');
        $('big').style.fontSize = '';
        $('unit').textContent = s.reps === 'max' ? 'clean reps' : 'reps' + (s.perSide ? ' each side' : '');
        $('main').textContent = 'Set done';
      }
      const amount = s.type === 'hold' ? $('unit').textContent : `${$('big').textContent.replace('–', ' to ')} ${$('unit').textContent}`;
      speak(`${nameOf(s)}${screen.which ? ', ' + screen.which : ''}. ${amount.replace('Max clean', 'As many clean')}.`);
    }
    tickTimer();
    window.scrollTo(0, 0);
  }
  function record(finished) {
    if (!done.size && !(finished && screens.every((x) => x.kind === 'wait'))) return;
    if (finished && !ended) ended = Date.now();   // going Back later does not add minutes
    const entry = { id: started, date: today(), title: current.title, done: done.size, of: screens.filter((x) => x.kind === 'work').length,
      minutes: Math.max(1, Math.round(((ended || Date.now()) - started) / 60000)) };
    try { localStorage.setItem('guide-history', JSON.stringify([...readHistory().filter((h) => h.id !== started), entry].slice(-500))); } catch (e) { /* not kept */ }
  }
  function finish() {
    record(true);
    KEEP.dropSession();
    timer = null;
    const last = screens[screens.length - 1];
    if (done.has(screens.length - 1)) renderRating(last.step); else $('swap').hidden = true;
    $('title').textContent = 'Session done';
    $('sub').textContent = 'If your watch is recording, stop and save it now.';
    for (const id of ['stageBox', 'legend', 'cues', 'nowRow', 'muscleBox']) $(id).hidden = true;
    $('skipMove').hidden = true; $('extra').hidden = true;
    listen(false); speak('Session done.');
    $('note').textContent = 'Saved to History on this phone. Pain that is sharp, numb or worse tomorrow means stop that movement.';
    $('progress').replaceChildren(...screens.filter((x) => x.kind !== 'rest').map((x) => make('i', undefined, x.kind === 'wait' || done.has(screens.indexOf(x)) ? 'done' : '')));
    $('count').textContent = '';
    $('main').textContent = 'Back to the day';
    at = screens.length;
    renderTools();
  }
  function startHold(seconds, say) {
    timer = { phase: 'ready', from: Date.now() + seconds * 1000, rang: 0, say };
    $('main').textContent = 'Stop';
    tickTimer();
  }
  function stopHold(held) {
    timer = { phase: 'stopped', held, next: Date.now() + NEXT_AFTER * 1000 };
    done.add(at);
    $('big').textContent = held;
    $('say').textContent = `Held ${held} seconds.`;
    $('main').textContent = 'Next';
    $('extra').hidden = false; $('extra').textContent = 'Redo hold';
  }
  function advance() {
    if (at >= screens.length - 1) { finish(); return; }
    at += 1; show();
    // the second side starts by itself, after time to turn over
    if (screens[at].which === 'Right side' && screens[at - 1].which === 'Left side') {
      beep(); speak('Switch sides.'); startHold(SWITCH_SIDES, 'Switch sides.');
    }
  }

  $('main').onclick = () => {
    if (at >= screens.length) { leave(); return; }
    const screen = screens[at];
    // a set counts when its button moves on; a hold counts once it has been stopped
    if (screen.kind === 'work' && (screen.step.type !== 'hold' || timer.phase === 'stopped')) done.add(at);
    if (screen.kind === 'wait') {
      if (timer.phase === 'idle') { timer = { phase: 'run', until: Date.now() + timer.total * 1000 }; $('main').textContent = 'Done, continue'; } else advance();
    } else if (screen.kind === 'work' && screen.step.type === 'hold') {
      if (timer.phase === 'idle') {
        startHold(GET_READY);
      } else if (timer.phase === 'ready') { show(); } else if (timer.phase === 'run') {
        stopHold(Math.floor(((timer.paused || Date.now()) - timer.from) / 1000));
      } else advance();
    } else advance();
  };
  $('extra').onclick = () => {
    if (screens[at].kind === 'rest') { timer.until = Math.max(timer.until, timer.paused || Date.now()) + 30000; timer.count = 0; $('main').textContent = 'Skip rest'; $('say').textContent = ''; $('target').classList.remove('hit'); tickTimer(); } else show();
  };
  $('back').onclick = () => {
    if (at >= screens.length) { at = screens.length - 1; show(); return; }
    let i = at - 1;
    while (i > 0 && screens[i].kind === 'rest') i -= 1;
    at = Math.max(i, 0); show();
  };
  $('skipMove').onclick = skipExercise;
  $('quit').onclick = () => {
    if (at >= screens.length || Date.now() - quitArmed < 4000) { leave(); return; }
    quitArmed = Date.now(); $('quit').textContent = 'Tap again to end';
  };
  $('pause').onclick = () => {
    const stop = !paused();
    if (running()) {
      if (stop) timer.paused = Date.now();
      else {
        const gap = Date.now() - timer.paused;
        if (timer.until) timer.until += gap;
        if (timer.from) timer.from += gap;
        delete timer.paused;
      }
    }
    frozen = stop;
    if (!$('clip').hidden) { if (frozen) $('clip').pause(); else $('clip').play().catch(() => {}); }
    renderTools(); tickTimer();
  };
  $('voice').onclick = () => { settings.voice = settings.voice ? 0 : 1; save(); listen(Boolean(settings.voice)); renderTools(); };
  // what the iPhone app heard. Nothing said can end a session.
  let lastWord = 0;
  window.guideVoiceState = (state) => {
    if (state === 'listening') return;
    settings.voice = 0; save(); renderTools();
    $('say').textContent = state === 'denied' ? 'Voice needs the microphone and speech recognition, in Settings.' : 'Voice is not available on this phone.';
  };
  window.guideVoice = (word) => {
    if (!settings.voice || $('run').hidden || at >= screens.length || Date.now() - lastWord < 800) return;
    const screen = screens[at], phase = timer && timer.phase;
    const hold = screen.kind === 'work' && screen.step.type === 'hold';
    let press = null;
    if (word === 'pause') press = paused() ? null : 'pause';
    else if (word === 'resume') press = paused() ? 'pause' : null;
    else if (paused()) press = word === 'start' ? 'pause' : null;
    else if (word === 'stop') press = hold && running() ? 'main' : null;
    else if (word === 'start') press = phase === 'idle' || $('main').textContent === 'Start next set' ? 'main' : null;
    else if (word === 'done') press = (hold ? phase === 'run' || phase === 'stopped' : screen.kind === 'work') ? 'main' : null;
    else if (word === 'next') press = hold && phase !== 'stopped' ? null : screen.kind === 'wait' && phase !== 'run' ? null : 'main';
    if (!press || $(press).hidden) return;
    lastWord = Date.now();
    $(press).click();
  };
  $('mute').onclick = () => { settings.sound = settings.sound ? 0 : 1; save(); renderTools(); };
  document.querySelectorAll('[data-view]').forEach((b) => { b.onclick = () => { if (figure) figure.setView(b.dataset.view); }; });

  // timers read the real clock, so a locked or sleeping phone does not slow them
  function tickTimer() {
    renderTools();
    if (!timer || at >= screens.length) return;
    const screen = screens[at], now = timer.paused || Date.now();   // a paused timer sees no time pass
    if (screen.kind === 'rest' || screen.kind === 'wait') {
      if (timer.phase !== 'run') return;
      const left = Math.max(0, Math.ceil((timer.until - now) / 1000));
      $('big').textContent = clockText(left);
      $('unit').textContent = screen.kind === 'rest' ? 'rest' : '';
      countIn(left);
      if (left === 0 && !$('target').classList.contains('hit')) {
        beep(); $('target').classList.add('hit');
        $('say').textContent = screen.kind === 'rest' ? 'Rest over.' : 'Time is up.';
        $('main').textContent = screen.kind === 'rest' ? 'Start next set' : 'Done, continue';
        // a rest before a hold runs straight into it, so a plank needs no touch
        if (screen.kind === 'rest' && screens[at + 1].step.type === 'hold') { advance(); speak('Get ready.'); startHold(SWITCH_SIDES); }
      }
      return;
    }
    if (timer.phase === 'ready') {
      const left = Math.ceil((timer.from - now) / 1000);
      if (left > 0) { $('big').textContent = left; $('say').textContent = timer.say || 'Get into position.'; countIn(left); return; }
      timer.phase = 'run'; timer.count = 0; $('say').textContent = 'Hold.'; beep();
    }
    if (timer.phase === 'stopped') { if (Date.now() >= timer.next) $('main').click(); return; }
    if (timer.phase !== 'run') return;
    const held = Math.max(0, Math.floor((now - timer.from) / 1000));
    $('big').textContent = held;
    const s = screen.step;
    const marks = s.mode === 'target' ? [settings.hollowSecs] : s.mode === 'range' ? [s.lo, s.hi] : [];
    if (timer.rang < marks.length && held >= marks[timer.rang]) {
      timer.rang += 1; beep(); $('target').classList.add('hit');
      $('say').textContent = s.mode === 'range' && timer.rang === 1 ? `${s.lo} seconds. Go to ${s.hi} if it stays clean.` : 'Target reached.';
    }
    const top = s.mode === 'target' ? settings.hollowSecs : s.mode === 'range' ? s.hi : 0;   // a max hold ends when you say or tap
    if (top) { countIn(top - held); if (held >= top) stopHold(top); }
  }
  setInterval(tickTimer, 200);

  function frame(now) {
    if (lastFrame !== null && !frozen) clock += Math.min((now - lastFrame) / 1000, 0.1);
    lastFrame = now;
    if (figure && !$('run').hidden && !$('stageBox').hidden) figure.draw(clock);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // muscle explorer on the day screen; the 3D model loads only when it is opened
  $('exPick').append(new Option('None, just the muscles', ''));
  Object.keys(MUSCLES.EXERCISE_MUSCLES).forEach((id) => {
    const demo = FORM.DEMOS.find((d) => d.id === id);
    if (demo) $('exPick').append(new Option(demo.name, id));
  });
  $('explore').addEventListener('toggle', () => {
    if ($('explore').open && window.MUSCLE3D) window.MUSCLE3D.mount($('exploreBox'), $('exPick').value || null);
  });
  $('exPick').onchange = () => { if (window.MUSCLE3D) window.MUSCLE3D.setExercise($('exPick').value || null); };

  renderDay();
})();

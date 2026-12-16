// Which muscles each exercise works, and our own front and back muscle map.
// Main: the ExRx target, plus any ExRx synergist that EMG in the same study shows working at least as hard as the target.
// Helping: the other ExRx synergists, plus stabilisers that EMG shows at about 20% of their maximum or more. Other
// stabilisers stay plain. With no ExRx page, EMG for the exercise itself decides (the top muscles main, the rest at 20% or
// more helping); with neither, the list is an anatomical inference and muscle-research.md marks it so.
// Sources, dates, and what is measured versus inferred are in muscle-research.md.
// Labels are model/muscles.json's; "Label|left" or "Label|right" colours one side.
// Each list is grouped under the body area the simple figure lights up; the legend words come from the muscles.
(function (root) {
  const ERECTORS = ['Iliocostalis lumborum', 'Iliocostalis thoracis', 'Longissimus thoracis', 'Spinalis thoracis'];
  const PECS = ['Sternocostal head of pectoralis major', 'Clavicular head of pectoralis major', '(Abdominal part of pectoralis major muscle)'];
  const TRICEPS = ['Long head of triceps brachii', 'Lateral head of triceps brachii', 'Medial head of triceps brachii'];
  const HAMSTRINGS = ['Long head of biceps femoris', 'Semitendinosus', 'Semimembranosus'];
  const QUADS = ['Vastus lateralis', 'Vastus medialis', 'Vastus intermedius', 'Rectus femoris'];
  const DELTOID = ['Clavicular part of deltoid', 'Acromial part of deltoid', 'Scapular spinal part of deltoid'];
  const BICEPS = ['Long head of biceps brachii', 'Short head of biceps brachii'];
  const RHOMBOIDS = ['Rhomboid major', 'Rhomboid minor'];
  const WORDS = {
    'Sternocostal head of pectoralis major': 'chest', '(Abdominal part of pectoralis major muscle)': 'chest',
    'Clavicular head of pectoralis major': 'upper chest', 'Clavicular part of deltoid': 'front shoulders',
    'Acromial part of deltoid': 'side shoulders', 'Scapular spinal part of deltoid': 'rear shoulders', Coracobrachialis: 'coracobrachialis (inner upper arm)',
    'Long head of triceps brachii': 'triceps', 'Lateral head of triceps brachii': 'triceps', 'Medial head of triceps brachii': 'triceps',
    'Long head of biceps brachii': 'biceps', 'Short head of biceps brachii': 'biceps', Brachialis: 'brachialis (under the biceps)',
    Brachioradialis: 'brachioradialis (forearm)', 'Serratus anterior': 'serratus (side of the ribs)',
    'Rectus abdominis': 'abs (six-pack)', 'Transversus abdominis': 'deep abs', 'External abdominal oblique': 'outer side abs',
    'Internal abdominal oblique': 'inner side abs', 'Descending part of trapezius': 'upper traps',
    'Transverse part of trapezius': 'middle traps', 'Ascending part of trapezius': 'lower traps', 'Rhomboid major': 'rhomboids',
    'Rhomboid minor': 'rhomboids', 'Latissimus dorsi': 'lats', 'Teres major': 'teres major', Infraspinatus: 'rotator cuff (back of the shoulder blade)',
    'Teres minor': 'rotator cuff (back of the shoulder blade)', 'Iliocostalis lumborum': 'lower back', 'Iliocostalis thoracis': 'lower back',
    'Longissimus thoracis': 'lower back', 'Spinalis thoracis': 'lower back', 'Multifidus lumborum': 'deep lower back (multifidus)',
    'Quadratus lumborum': 'deep lower back (quadratus lumborum)', 'Vastus lateralis': 'front thighs (vasti)', 'Vastus medialis': 'front thighs (vasti)',
    'Vastus intermedius': 'front thighs (vasti)', 'Rectus femoris': 'rectus femoris (hip flexor)', 'Gluteus maximus': 'glutes',
    'Gluteus medius': 'side glutes (gluteus medius)', 'Long head of biceps femoris': 'hamstrings', Semitendinosus: 'hamstrings',
    Semimembranosus: 'hamstrings', 'Adductor magnus': 'inner thighs (adductor magnus)', Iliacus: 'hip flexors', 'Psoas major': 'hip flexors',
    Soleus: 'calves (soleus)'
  };
  // a whole set listed together reads as one word
  const SETS = [[QUADS, 'front thighs (quads)'], [DELTOID, 'shoulders (front, side and rear)']];
  const side = (list, s) => list.map((l) => l + '|' + s);

  // main and help: { body area: [muscle labels] }. Main wins when a muscle is listed in both. sides names the two sides
  // ({ left: 'on the back leg' }) for a helper that is a main muscle on the other side, so the legend tells them apart.
  function m(main, help, note, sides) {
    const parts = {};
    const take = (spec, code) => Object.keys(spec).map((area) => { spec[area].forEach((l) => { parts[l] = parts[l] || code; }); return area; });
    const p = take(main, 'p'), s = take(help, 's').filter((area) => !p.includes(area));
    const say = (spec, code) => {
      const keys = Object.values(spec).flat().filter((l) => parts[l] === code), labels = keys.map((l) => l.split('|')[0]);
      const words = [];
      keys.forEach((k, i) => {
        const l = labels[i], set = SETS.find(([ls]) => ls.includes(l) && ls.every((x) => labels.includes(x)));
        let w = set ? set[1] : WORDS[l];
        const [, sd] = k.split('|');
        if (code === 's' && sides && sd && mainWords.includes(w)) w += ' ' + sides[sd];
        words.push(w);
      });
      return [...new Set(words)].join(', ');
    };
    const mainWords = say(main, 'p').split(', ');
    return { p, s, parts, main: mainWords.join(', '), help: say(help, 's'), note: note || '' };
  }
  const hollowTuck = { abs: ['Rectus abdominis'], obliques: ['External abdominal oblique'] };
  const hollowHelp = { obliques: ['Internal abdominal oblique'], abs: ['Transversus abdominis'] };
  const hipFlexors = { hips: ['Iliacus', 'Psoas major'], quads: ['Rectus femoris'] };
  const EXERCISE_MUSCLES = {
    pushup: m({ chest: PECS, shoulders: ['Clavicular part of deltoid'] },
      { triceps: TRICEPS.concat('Coracobrachialis'), serratus: ['Serratus anterior'], abs: ['Rectus abdominis'] }),
    incline: m({ chest: PECS, shoulders: ['Clavicular part of deltoid'] },
      { triceps: TRICEPS.concat('Coracobrachialis'), serratus: ['Serratus anterior'] }),
    ohp: m({ shoulders: ['Clavicular part of deltoid'] },
      { shoulders: ['Acromial part of deltoid'], triceps: TRICEPS.concat('Coracobrachialis'), chest: ['Clavicular head of pectoralis major'],
        serratus: ['Serratus anterior'], traps: ['Transverse part of trapezius', 'Ascending part of trapezius'] }),
    pullapart: m({ traps: ['Transverse part of trapezius', 'Ascending part of trapezius'] },
      { traps: ['Descending part of trapezius'].concat(RHOMBOIDS), rotator_cuff: ['Infraspinatus', 'Teres minor'],
        shoulders: ['Scapular spinal part of deltoid', 'Acromial part of deltoid'] }),
    row: m({ lats: ['Latissimus dorsi'], traps: ['Ascending part of trapezius'], shoulders: ['Scapular spinal part of deltoid'] },
      { traps: ['Transverse part of trapezius'].concat(RHOMBOIDS), lats: ['Teres major'], rotator_cuff: ['Infraspinatus', 'Teres minor'],
        biceps: BICEPS.concat('Brachialis'), forearm: ['Brachioradialis'], chest: ['Sternocostal head of pectoralis major'],
        lower_back: ERECTORS.concat('Multifidus lumborum') }),
    curl: m({ biceps: BICEPS }, { biceps: ['Brachialis'], forearm: ['Brachioradialis'] }),
    yraise: m({ traps: ['Ascending part of trapezius', 'Transverse part of trapezius'] },
      { shoulders: DELTOID, serratus: ['Serratus anterior'], traps: ['Descending part of trapezius'] }),
    angel: m({ traps: ['Transverse part of trapezius', 'Ascending part of trapezius'] },
      { shoulders: ['Scapular spinal part of deltoid'], lats: ['Latissimus dorsi', 'Teres major'], traps: RHOMBOIDS, rotator_cuff: ['Infraspinatus'] }),
    hollowtuck: m(hollowTuck, hollowHelp),
    hollowlong: m(hollowTuck, Object.assign({}, hollowHelp, hipFlexors)),
    hollow: m(hollowTuck, Object.assign({}, hollowHelp, hipFlexors)),
    deadbug: m({ abs: ['Rectus abdominis', 'Transversus abdominis'], obliques: ['Internal abdominal oblique'] },
      Object.assign({ obliques: ['External abdominal oblique'] }, hipFlexors)),
    sideplank: m({ obliques: side(['External abdominal oblique', 'Internal abdominal oblique'], 'right'), glutes: side(['Gluteus medius'], 'right') },
      { lower_back: side(['Multifidus lumborum'], 'right'), glutes: side(['Gluteus medius'], 'left') },
      'Colours show the right side down. The lower side works hardest; do both sides.', { left: 'on the upper side' }),
    squat: m({ quads: QUADS }, { glutes: ['Gluteus maximus'], adductors: ['Adductor magnus'], calves: ['Soleus'] }),
    splitsquat: m({ quads: side(QUADS, 'left') },
      { glutes: side(['Gluteus maximus'], 'left'), adductors: side(['Adductor magnus'], 'left'), calves: side(['Soleus'], 'left'),
        quads: side(QUADS, 'right') },
      'Colours show the left leg in front. The back leg helps; do both sides.', { right: 'on the back leg' }),
    rdl: m({ glutes: ['Gluteus maximus'], hamstrings: HAMSTRINGS },
      { adductors: ['Adductor magnus'], lower_back: ERECTORS }),
    bridge: m({ glutes: ['Gluteus maximus'] }, { hamstrings: HAMSTRINGS, lower_back: ERECTORS.concat('Multifidus lumborum') })
  };

  const NAMES = {
    chest: 'chest', abs: 'abs', obliques: 'side abs', shoulders: 'shoulders', triceps: 'triceps', biceps: 'biceps',
    forearm: 'forearms', traps: 'upper back (traps)', lats: 'lats', lower_back: 'lower back', glutes: 'glutes',
    hips: 'hips', quads: 'front thighs (quads)', hamstrings: 'hamstrings'
  };

  // Our own simple map. Each shape is [muscle, cx, cy, rx, ry, tilt]; left-side shapes are mirrored.
  const FRONT = [
    ['shoulders', 31, 47, 7, 8, 25], ['chest', 41, 53, 9.5, 8.5, 0], ['biceps', 26, 64, 4.6, 11, 10],
    ['forearm', 21, 90, 3.6, 13, 12], ['abs', 45.5, 75, 4.2, 15, 0], ['obliques', 37.5, 77, 3, 13, -6],
    ['hips', 39, 96, 6, 5, -25], ['quads', 40, 126, 7.5, 23, 3], ['adductors', 46.5, 117, 2.8, 15, -6]
  ];
  const BACK = [
    ['traps', 44, 46, 7.5, 12, 22], ['shoulders', 31, 47, 7, 8, 25], ['triceps', 26, 64, 4.6, 11, 10],
    ['forearm', 21, 90, 3.6, 13, 12], ['lats', 40, 68, 7, 14, -16], ['lower_back', 46, 84, 4.2, 9, 0],
    ['glutes', 42, 101, 8.5, 9.5, 0], ['hamstrings', 41, 130, 7, 20, 3], ['calves', 41, 174, 5, 16, 2]
  ];

  const level = (ex, name) => (ex.p.includes(name) ? 'p' : ex.s.includes(name) ? 's' : 'u');

  function body(x) {
    // silhouette behind the muscles
    return '<g class="mm-body" transform="translate(' + x + ' 0)"><circle cx="50" cy="19" r="11"/>' +
      '<path d="M44 29h12v6l16 4c6 3 7 9 8 17l5 22 4 28-6 1-7-27-6-18-3 18-1 14 3 8c2 14 0 30-3 46l-2 14 1 26-2 18h-8l-2-20-1-22-2-28-2 28-1 22-2 20h-8l-2-18 1-26-2-14c-3-16-5-32-3-46l3-8-1-14-3-18-6 18-7 27-6-1 4-28 5-22c1-8 2-14 8-17l16-4z"/></g>';
  }

  function mapSVG(id) {
    const ex = EXERCISE_MUSCLES[id];
    const side = (list, x) => body(x) + '<g transform="translate(' + x + ' 0)">' + list.map(([name, cx, cy, rx, ry, tilt]) => {
      const one = (px, a) => '<ellipse class="mm-' + level(ex, name) + '" cx="' + px + '" cy="' + cy + '" rx="' + rx + '" ry="' + ry + '" transform="rotate(' + a + ' ' + px + ' ' + cy + ')"/>';
      return one(cx, tilt) + one(100 - cx, -tilt);
    }).join('') + '</g>';
    const label = 'Muscle map, front and back. Main: ' + ex.p.map((n) => NAMES[n]).join(', ') +
      (ex.s.length ? '. Helping: ' + ex.s.map((n) => NAMES[n]).join(', ') : '');
    return '<svg class="mm" viewBox="0 0 200 224" role="img" aria-label="' + label + '">' + side(FRONT, 0) + side(BACK, 100) +
      '<text x="50" y="220">Front</text><text x="150" y="220">Back</text></svg>';
  }

  const words = (list) => list.map((n) => NAMES[n]).join(', ');
  const api = { EXERCISE_MUSCLES, NAMES, WORDS, FRONT, BACK, mapSVG, words };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MUSCLES = api;
})(this);

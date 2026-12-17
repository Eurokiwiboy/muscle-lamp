// Loads three.js once, shares it with the older scripts, then starts the guide. If 3D fails, sets and timers still work.
try {
  const THREE = await import('three');
  await import('./muscle3d.js');
  window.THREE = THREE;
} catch (e) { console.warn('3D did not load', e); }

for (const src of ['poses.js', 'muscles.js', 'figure.js', 'userplan.js', 'plan-data.js', 'keep.js', 'app.js']) {
  await new Promise((done, fail) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = done;
    s.onerror = () => fail(new Error('Could not load ' + src));
    document.body.append(s);
  });
}

// What this phone keeps between sessions: a half-finished session, what hurt, how hard it felt, backups.
(function (root) {
  const read = (key, fallback) => { try { const v = JSON.parse(localStorage.getItem(key)); return v === null ? fallback : v; } catch (e) { return fallback; } };
  const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* not kept */ } };
  const remove = (key) => { try { localStorage.removeItem(key); } catch (e) { /* nothing kept */ } };
  const object = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const map = (key, ok) => { const v = read(key, {}); return object(v) ? Object.fromEntries(Object.entries(v).filter(([, x]) => ok(x))) : {}; };

  const avoided = () => map('guide-avoid', (x) => typeof x === 'string');
  const tuned = () => map('guide-tune', (x) => Number.isInteger(x) && Math.abs(x) <= 5);

  // one step harder or easier: a rep for sets, five seconds for holds
  function harder(step, by) {
    if (!by) return step;
    const s = Object.assign({}, step);
    if (typeof s.reps === 'string' && /^\d/.test(s.reps)) s.reps = s.reps.split(' to ').map((n) => Math.max(1, Number(n) + by)).join(' to ');
    if (s.mode === 'range') { s.lo = Math.max(Math.min(s.lo, 5), s.lo + 5 * by); s.hi = Math.max(s.lo, s.hi + 5 * by); }
    return s;
  }

  // a session is offered again for three hours after it was last on screen
  const saveSession = (state) => write('guide-resume', Object.assign({ seen: Date.now() }, state));
  const dropSession = () => remove('guide-resume');
  function savedSession() {
    const s = read('guide-resume', null);
    const ok = object(s) && Date.now() - s.seen < 3 * 3600000 && typeof s.date === 'string' && typeof s.title === 'string'
      && Number.isInteger(s.at) && Number.isInteger(s.started) && Array.isArray(s.done) && Array.isArray(s.choices) && object(s.base) && object(s.base.tune);
    return ok ? s : null;
  }

  // ---- backup: one file holding everything this phone keeps
  const KEPT = ['guide-plan', 'guide-history', 'guide-settings', 'guide-avoid', 'guide-tune'];
  const backup = () => JSON.stringify({ app: 'muscle-lamp', version: 1, data: Object.fromEntries(KEPT.map((k) => [k, read(k, null)])) }, null, 1);
  function restore(text) {
    if (text.length > 1000000) throw new Error('The file is over 1 MB.');
    const file = JSON.parse(text);
    if (!object(file) || file.app !== 'muscle-lamp' || !object(file.data)) throw new Error('That is not a Muscle Lamp backup.');
    const data = file.data;
    if (data['guide-plan'] !== null && data['guide-plan'] !== undefined) data['guide-plan'] = root.PLANKIT.check(data['guide-plan']);
    for (const key of KEPT) {
      const v = data[key];
      if (v === null || v === undefined) { remove(key); continue; }
      if (key === 'guide-history' ? !Array.isArray(v) : !object(v)) throw new Error(`The backup is damaged at ${key}.`);
      write(key, v);
    }
  }

  const api = { read, write, remove, avoided, tuned, harder, saveSession, savedSession, dropSession, backup, restore };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  root.KEEP = api;

  const $ = (id) => document.getElementById(id);
  $('backupSave').onclick = () => {
    const share = root.webkit && root.webkit.messageHandlers && root.webkit.messageHandlers.share;
    if (share) { share.postMessage(backup()); return; }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([backup()], { type: 'application/json' }));
    a.download = 'muscle-lamp-backup.json'; a.click(); URL.revokeObjectURL(a.href);
  };
  $('backupFile').onchange = async () => {
    const file = $('backupFile').files[0];
    if (!file) return;
    try { restore(await file.text()); location.reload(); }
    catch (e) { $('backupError').textContent = `That backup did not load. ${e.message}`; $('backupFile').value = ''; }
  };
  // the iPhone app says when this install stops opening (a free Apple ID gives seven days)
  if (Number.isFinite(root.GUIDE_EXPIRES)) {
    const when = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(root.GUIDE_EXPIRES));
    const soon = root.GUIDE_EXPIRES - Date.now() < 2 * 86400000;
    $('expiry').textContent = soon ? `This install stops opening on ${when}. Plug the phone into your Mac and install it again. Your history stays.`
      : `This install works until ${when}.`;
    $('expiry').className = soon ? 'card' : 'muted small';
    $('expiry').hidden = false;
    if (soon) $('day').insertBefore($('expiry'), $('sessions'));
  }
})(this);

import * as Q from './questions.js?v=20261219';

// ------------------------------------------------------------------ settings
// endpoint: the Google Apps Script web-app URL (ends in /exec). Empty = the form cannot submit.
// open:     false until the HRPP determination is in hand; then true.
// protocol: the HRPP determination or protocol number, shown on the information sheet.
// advisor:  "Name, email" of the faculty advisor, shown on the information sheet.
// manuscript: path of the accepted-manuscript PDF; empty = the download button is hidden.
const CONFIG = {
  endpoint: 'https://script.google.com/macros/s/AKfycbxcnfVpp5YFR94nk4MeEsZj2VybOwkwiXiMiIkNcwWND8KeLiL6GyVBQQcB_bCAM-lftg/exec',
  open: false,
  protocol: '',
  advisor: '',
  manuscript: '../assets/papers/Mansourihanis_Wang_2026_Cities_accepted_manuscript.pdf',
};

const preview = new URLSearchParams(location.search).has('preview');
const STORE = 'lucq-v1.3-draft';
const $ = id => document.getElementById(id);
const steps = [...document.querySelectorAll('.step')].map(s => s.dataset.step);
let state = { answers: {}, step: 'welcome', cLocked: false, readArticle: false };

// ---------------------------------------------------------------- storage (local only)
function save() { try { localStorage.setItem(STORE, JSON.stringify(state)); } catch (e) { /* storage unavailable */ } }
function load() { try { const s = JSON.parse(localStorage.getItem(STORE)); if (s && s.answers) state = s; } catch (e) { /* ignore */ } }
function clearDraft() { try { localStorage.removeItem(STORE); } catch (e) { /* ignore */ } }

// ---------------------------------------------------------------- building the questions
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function choiceItem(q, options, numbered) {
  const opts = options.map((o, i) => {
    const v = numbered ? String(i + 1) : o;
    const lab = numbered ? `<b>${i + 1}</b><span>${esc(o)}</span>` : `<span>${esc(o)}</span>`;
    return `<label class="opt"><input type="radio" name="${q.id}" value="${esc(v)}">${lab}</label>`;
  }).join('');
  return `<fieldset class="q" data-q="${q.id}"><legend><span class="qid">${q.id}.</span> ${esc(q.text)}</legend>
    <div class="opts ${numbered ? 'scale' : ''}">${opts}</div>
    <button type="button" class="link clear" data-clear="${q.id}">clear</button></fieldset>`;
}
function textItem(id, text, rows = 3) {
  return `<div class="q"><label class="qlab" for="${id}"><span class="qid">${id}.</span> ${esc(text)}</label>
    <textarea id="${id}" name="${id}" rows="${rows}" maxlength="3000"></textarea></div>`;
}
function scoreItem(q) {
  return `<div class="q score" data-q="${q.id}"><div class="qlab"><span class="qid">${q.id}.</span> ${esc(q.text)}</div>
    <div class="score-row">
      <input type="range" min="0" max="4" step="0.1" value="2" id="${q.id}_r" aria-label="${esc(q.text)}: score slider">
      <input type="number" min="0" max="4" step="0.1" inputmode="decimal" id="${q.id}" name="${q.id}" placeholder="0–4" aria-label="${esc(q.text)}: score">
      <label class="cj"><input type="checkbox" id="${q.id}_cj"> Cannot judge</label>
    </div>
    <div class="ticks"><span>0 incompatible</span><span>2 neutral</span><span>4 fully compatible</span></div>
    <p class="error" id="${q.id}_err" hidden>Please enter a score between 0 and 4.</p></div>`;
}

$('qA').innerHTML = Q.A.map(q => choiceItem(q, q.options, false)).join('');
$('qB').innerHTML = Q.B.map(q => choiceItem(q, Q.SCALE_B, true)).join('') + textItem('B7', Q.B7, 2);
$('qC').innerHTML = Q.C.map(scoreItem).join('');
$('results').innerHTML = Q.RESULTS.map(r => `<li>${esc(r)}</li>`).join('');
$('qD').innerHTML = Q.D.map(q => choiceItem(q, Q.SCALE_5, true)).join('');
$('qE').innerHTML = Q.E.map(q => choiceItem(q, Q.SCALE_5, true)).join('');
$('qF').innerHTML = Q.F.map(q => choiceItem(q, Q.SCALE_5, true)).join('');
$('qG').innerHTML = Q.G.map(q => textItem(q.id, q.text, 4)).join('');
$('dNote').textContent = 'Note: ' + Q.D_NOTE;
$('eNote').textContent = 'Note: ' + Q.E_NOTE;

// ---------------------------------------------------------------- settings on the page
if (CONFIG.advisor) $('advisorLine').textContent = `Faculty advisor: ${CONFIG.advisor}.`;
if (CONFIG.protocol) $('protocolLine').textContent = `This study was reviewed by the Texas Tech University HRPP (${CONFIG.protocol}).`;
for (const id of ['amLink', 'amLink2']) {
  if (CONFIG.manuscript) {
    $(id).href = CONFIG.manuscript;
    $(id).addEventListener('click', () => { state.readArticle = true; save(); });
  } else $(id).hidden = true;
}
if (!CONFIG.manuscript) $('amNote').textContent = 'The free full text (accepted manuscript) will be linked here. The version of record is at the DOI.';
// In preview mode a test response can be sent; its last column reads "preview-test" in the sheet.
const testMode = preview && !CONFIG.open && !!CONFIG.endpoint;
const canSubmit = (CONFIG.open && CONFIG.endpoint) || testMode;
if (!CONFIG.open || !CONFIG.endpoint) {
  $('closed').hidden = false;
  $('closed').innerHTML = preview
    ? (testMode
      ? '<strong>Preview.</strong> This questionnaire is not open yet. A response sent from this preview is saved as a test (marked <code>preview-test</code> in the last column of the sheet).'
      : '<strong>Preview.</strong> This questionnaire is not open yet. You can go through every section, but answers cannot be submitted.')
    : '<strong>This questionnaire is not open yet.</strong> Thank you for your interest; please come back when the invitation has been published.';
  if (!preview) {
    document.querySelectorAll('.step').forEach(s => { s.hidden = true; });
    document.querySelector('.progress').hidden = true;
  }
  if (!testMode) $('submit').disabled = true;
  else $('submit').textContent = 'Send a test response';
}

// ---------------------------------------------------------------- answers in and out of the form
function readForm() {
  const a = state.answers;
  document.querySelectorAll('input[type=radio]:checked').forEach(r => { a[r.name] = r.value; });
  document.querySelectorAll('textarea').forEach(t => { a[t.id] = t.value; });
  for (const q of Q.C) {
    if ($(q.id + '_cj').checked) a[q.id] = 'cannot judge';
    else a[q.id] = $(q.id).value;
  }
  save();
}
function writeForm() {
  const a = state.answers;
  for (const [k, v] of Object.entries(a)) {
    const r = document.querySelector(`input[type=radio][name="${k}"][value="${CSS.escape(v)}"]`);
    if (r) r.checked = true;
    const t = document.querySelector(`textarea#${k}`);
    if (t) t.value = v;
  }
  for (const q of Q.C) {
    const v = a[q.id];
    if (v === 'cannot judge') { $(q.id + '_cj').checked = true; setCJ(q.id, true); }
    else if (v !== undefined && v !== '') { $(q.id).value = v; $(q.id + '_r').value = v; }
  }
  Q.C.forEach(q => syncUnset(q.id));
  lockC(state.cLocked);
}
function syncUnset(id) { $(id + '_r').classList.toggle('unset', $(id).value === ''); }
function setCJ(id, on) { $(id).disabled = on; $(id + '_r').disabled = on; if (on) $(id).value = ''; }
function lockC(on) {
  for (const q of Q.C) {
    $(q.id).disabled = on || $(q.id + '_cj').checked;
    $(q.id + '_r').disabled = on || $(q.id + '_cj').checked;
    $(q.id + '_cj').disabled = on;
  }
  $('lockNote').innerHTML = on
    ? '<strong>Your Section C scores are locked</strong> because you have seen the results summary.'
    : 'When you continue, the results summary opens and your Section C scores are locked, so that they stay independent of the model scores.';
  $('toResults').textContent = on ? 'Next: results summary' : 'Lock my scores and see the results';
}

// Section C inputs: slider and number stay in step; one decimal; 0..4
for (const q of Q.C) {
  const num = $(q.id), rng = $(q.id + '_r'), cj = $(q.id + '_cj'), err = $(q.id + '_err');
  rng.addEventListener('input', () => { num.value = Number(rng.value).toFixed(1); err.hidden = true; syncUnset(q.id); readForm(); });
  num.addEventListener('input', () => {
    const v = parseFloat(num.value);
    err.hidden = num.value === '' || (v >= 0 && v <= 4);
    if (v >= 0 && v <= 4) rng.value = v;
    syncUnset(q.id); readForm();
  });
  num.addEventListener('blur', () => { const v = parseFloat(num.value); if (v >= 0 && v <= 4) { num.value = (Math.round(v * 10) / 10).toFixed(1); readForm(); } });
  cj.addEventListener('change', () => { setCJ(q.id, cj.checked); err.hidden = true; syncUnset(q.id); readForm(); });
}
document.addEventListener('change', e => { if (e.target.matches('input[type=radio]')) readForm(); });
document.addEventListener('input', e => { if (e.target.matches('textarea')) readForm(); });
document.addEventListener('click', e => {
  const c = e.target.closest('[data-clear]');
  if (c) { document.querySelectorAll(`input[name="${c.dataset.clear}"]`).forEach(r => { r.checked = false; }); delete state.answers[c.dataset.clear]; save(); }
});

// ---------------------------------------------------------------- navigation
const LABELS = { A: 'Section A of G', B: 'Section B of G', C: 'Section C of G', R: 'Results summary', D: 'Section D of G', E: 'Section E of G', F: 'Section F of G', G: 'Section G of G' };
function show(step) {
  if (['R', 'D', 'E', 'F', 'G'].includes(step) && !state.cLocked) step = 'C';   // results never before Section C
  document.querySelectorAll('.step').forEach(s => { s.hidden = s.dataset.step !== step; });
  state.step = step;
  if (step === 'done') clearDraft(); else save();
  const i = steps.indexOf(step);
  $('bar').style.width = `${Math.max(0, i) / (steps.length - 1) * 100}%`;
  $('stepLabel').textContent = LABELS[step] || '';
  if (step === 'G') renderReview();
  window.scrollTo({ top: 0, behavior: 'smooth' });
  const h = document.querySelector(`.step[data-step="${step}"] h1, .step[data-step="${step}"] h2`);
  if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
}
document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => { readForm(); show(b.dataset.go); }));
$('notEligible').addEventListener('click', () => { $('ineligibleMsg').hidden = false; });
$('clearDraft').addEventListener('click', () => {
  clearDraft(); state = { answers: {}, step: 'info', cLocked: false, readArticle: false };
  document.querySelectorAll('input[type=radio]').forEach(r => { r.checked = false; });
  document.querySelectorAll('textarea, input[type=number]').forEach(t => { t.value = ''; });
  for (const q of Q.C) { $(q.id + '_cj').checked = false; $(q.id + '_r').value = 2; syncUnset(q.id); }
  lockC(false);
});
$('toResults').addEventListener('click', () => {
  readForm();
  let bad = false;
  for (const q of Q.C) {
    const v = state.answers[q.id];
    const ok = v === '' || v === undefined || v === 'cannot judge' || (parseFloat(v) >= 0 && parseFloat(v) <= 4);
    $(q.id + '_err').hidden = ok; if (!ok) bad = true;
  }
  if (bad) return;
  state.cLocked = true; lockC(true); save(); show('R');
});

// ---------------------------------------------------------------- review and submit
function renderReview() {
  readForm();
  const items = [...Q.A, ...Q.B, ...Q.C, ...Q.D, ...Q.E, ...Q.F].map(q => q.id);
  const blank = items.filter(id => !state.answers[id]);
  $('review').innerHTML = blank.length
    ? `<p><strong>${items.length - blank.length} of ${items.length}</strong> rating questions answered. Unanswered (optional): ${blank.join(', ')}. You can go back to any section except Section C, which is locked.</p>`
    : `<p><strong>All ${items.length}</strong> rating questions answered.</p>`;
}
$('submit').addEventListener('click', async () => {
  readForm();
  if (!canSubmit) return;
  const a = state.answers;
  const payload = { hp: $('hp').value };
  for (const f of Q.FIELDS) payload[f] = a[f] ?? '';
  payload.version = Q.VERSION;
  payload.read_article_before_submit = testMode ? 'preview-test' : (state.readArticle ? 'yes' : 'no');
  const btn = $('submit'); btn.disabled = true; btn.textContent = 'Sending…'; $('submitError').hidden = true;
  try {
    let ok = false;
    try {
      const r = await fetch(CONFIG.endpoint, { method: 'POST', body: JSON.stringify(payload) });   // text/plain: no preflight
      ok = r.ok;
    } catch (e) {
      await fetch(CONFIG.endpoint, { method: 'POST', mode: 'no-cors', body: JSON.stringify(payload) });
      ok = true;   // an opaque response: the request reached the server
    }
    if (!ok) throw new Error('server');
    clearDraft();
    state = { answers: {}, step: 'done', cLocked: true, readArticle: false };
    show('done');
  } catch (e) {
    $('submitError').hidden = false;
    $('submitError').textContent = 'Your answers could not be sent. Please check your connection and try again; they are still saved in this browser.';
    btn.disabled = false; btn.textContent = testMode ? 'Send a test response' : 'Submit my answers';
  }
});

// ---------------------------------------------------------------- start
load();
writeForm();
if (canSubmit || preview) show(state.step === 'done' ? 'welcome' : state.step);

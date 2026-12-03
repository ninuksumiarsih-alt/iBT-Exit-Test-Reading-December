const WEB_APP_URL = 'https://script.google.com/macros/s/AKfycbzzNbtUhC_Omr1Awfa1bB5pRAa0H55u2REprhUpwAhZkcW4Ed6IEOHMNPsS8W2iPx_8/exec';
const NEXT_TEST_URL = 'https://www.classmarker.com/online-test/start/?quiz=6qh6b10cd97ac8b3';   // link shown after students submit
const MINUTES = [20, 9];   // time limit for Module 1 and Module 2 (change these numbers)

const $ = s => document.querySelector(s);
let mods = [], m = 0, i = 0, ans = {}, t0, tick, end, busy = false;

fetch('questions.json').then(r => r.json()).then(d => { mods = d.modules; })
  .catch(() => { $('#err').textContent = 'Could not load questions.json'; });

$('#t1').textContent = MINUTES[0]; $('#t2').textContent = MINUTES[1];
const count = mod => mod.sections.reduce((n, s) => n + s.qs.length + (s.text.match(/\{M\d-/g) || []).length, 0);
const show = id => ['start', 'intro', 'test', 'done'].forEach(x => $('#' + x).hidden = x !== id);

$('#go').onclick = () => {
  if (!$('#name').value.trim() || !$('#cls').value.trim()) { $('#err').textContent = 'Enter your name and class.'; return; }
  if (!mods.length) { $('#err').textContent = 'Questions are still loading. Try again.'; return; }
  t0 = Date.now();
  m = 0; startModule();
};

function intro(k, note) {
  m = k; clearInterval(tick);
  $('#mod').textContent = mods[k].name; $('#timer').textContent = '';
  $('#introH').textContent = mods[k].name;
  $('#introNote').textContent = note;
  $('#introP').textContent = count(mods[k]) + ' questions. Time limit: ' + MINUTES[k] + ' minutes.';
  $('#introL').innerHTML = '<li>The timer starts when you press Begin.</li>' +
    '<li>You can move back and forth inside this module.</li>' +
    (k < mods.length - 1 ? '<li>When you finish or time runs out, you go on to Module ' + (k + 2) + '.</li><li>You cannot return to this module afterwards.</li>'
                          : '<li>When you finish or time runs out, your answers are submitted.</li>');
  $('#begin').textContent = 'Begin ' + mods[k].name;
  show('intro');
}

$('#begin').onclick = startModule;
function startModule() {
  i = 0; end = Date.now() + MINUTES[m] * 60000;
  clock(); tick = setInterval(clock, 500);
  show('test'); render();
}

function clock() {
  const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
  $('#timer').textContent = Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0');
  $('#timer').className = left <= 60 ? 'low' : '';
  if (left === 0) timeUp();
}

function timeUp() {
  clearInterval(tick);
  if (m < mods.length - 1) intro(m + 1, 'Time is up for ' + mods[m].name + '.');
  else submit();
}

function gaps(t) {
  return t.replace(/\{(M\d-\d+)\|([^|]*)\|(\d+)\|([^}]*)\}/g, (x, id, a, n, b) =>
    `<span class="w"><sup>${id.split('-')[1]}</sup>${a}<input data-id="${id}" maxlength="${n}" style="width:${(+n * 1.2).toFixed(1)}ch" value="${ans[id] || ''}" autocomplete="off" autocapitalize="off" spellcheck="false">${b}</span>`);
}

function render() {
  const secs = mods[m].sections, s = secs[i];
  const text = s.text.split('\n\n').map(p => '<p>' + gaps(p).replace(/\[([A-D])\]/g, '<b>[$1]</b>') + '</p>').join('');
  const qs = s.qs.map(q => `<div class="q"><p><b>${q.id.split('-')[1]}.</b> ${q.q}</p>` +
    q.o.map((o, k) => `<label><input type="radio" name="${q.id}" value="${'ABCD'[k]}" ${ans[q.id] === 'ABCD'[k] ? 'checked' : ''}> ${'ABCD'[k]}. ${o}</label>`).join('') + '</div>').join('');
  $('#mod').textContent = mods[m].name;
  $('#body').innerHTML = `<div class="cols"><div class="pane"><h2>${s.title}</h2>${s.dir ? `<p class="dir">${s.dir}</p>` : ''}${s.head ? `<h3>${s.head}</h3>` : ''}${text}</div>` +
    (qs ? `<div class="pane">${qs}</div>` : '') + '</div>';
  if (!qs) $('#body .cols').style.gridTemplateColumns = '1fr';
  $('#back').disabled = i === 0;
  $('#next').textContent = i < secs.length - 1 ? 'Next' : (m < mods.length - 1 ? 'Finish ' + mods[m].name : 'Submit');
  $('#pos').textContent = (i + 1) + ' / ' + secs.length;
  window.scrollTo(0, 0);
}

function save(e) {
  const el = e.target;
  if (el.dataset && el.dataset.id) ans[el.dataset.id] = el.value.trim();
  else if (el.type === 'radio') ans[el.name] = el.value;
}
document.addEventListener('input', save);
document.addEventListener('change', save);

$('#back').onclick = () => { i--; render(); };
$('#next').onclick = () => {
  if (i < mods[m].sections.length - 1) { i++; render(); return; }
  const mine = Object.keys(ans).filter(k => ans[k] && k.startsWith('M' + (m + 1) + '-')).length;
  const miss = count(mods[m]) - mine;
  const last = m === mods.length - 1;
  const msg = (miss > 0 ? miss + ' questions are unanswered. ' : '') +
    (last ? 'Submit your test?' : 'You cannot return to ' + mods[m].name + '. Continue?');
  if (!confirm(msg)) return;
  clearInterval(tick);
  if (last) submit(); else intro(m + 1, '');
};

async function submit() {
  if (busy) return; busy = true;
  clearInterval(tick);
  show('done'); $('#retry').hidden = true; $('#timer').textContent = '';
  $('#doneH').textContent = 'Sending'; $('#doneP').textContent = 'Please wait. Do not close this page.';
  const body = { name: $('#name').value.trim(), className: $('#cls').value.trim(), answers: ans, timeSeconds: Math.floor((Date.now() - t0) / 1000) };
  try {
    const r = await fetch(WEB_APP_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) });
    const j = await r.json();
    if (!j.ok) throw new Error(j.error || 'The script returned an error');
    $('#doneH').textContent = 'Submitted';
    $('#doneP').textContent = 'Your answers have been saved.';
    if (/^https?:\/\//.test(NEXT_TEST_URL)) {
      const a = document.createElement('a');
      a.href = NEXT_TEST_URL; a.className = 'next'; a.textContent = 'Go to the next test';
      $('#doneP').after(a);
    }
  } catch (e) {
    $('#doneH').textContent = 'Not saved yet';
    $('#doneP').textContent = 'Your answers were not confirmed (' + e.message + '). Press Try again. If it keeps failing, tell your teacher.';
    $('#retry').hidden = false;
  }
  busy = false;
}
$('#retry').onclick = submit;

/* T-Log — TRT injection & daily wellbeing tracker. All data is stored locally on the device. */
'use strict';

// ─────────────────────────── Constants ───────────────────────────
const KEY = 't-log.v1';

const ALL_SITES = [
  'Left glute', 'Right glute',
  'Left ventroglute', 'Right ventroglute',
  'Left delt', 'Right delt',
  'Left quad', 'Right quad',
  'Abdomen left (SubQ)', 'Abdomen right (SubQ)',
];

const METRICS = [
  { key: 'mood',      label: 'Mood',             short: 'Mood',      low: 'Low',     high: 'Great' },
  { key: 'energy',    label: 'Energy',           short: 'Energy',    low: 'Drained', high: 'Charged' },
  { key: 'sharpness', label: 'Mental sharpness', short: 'Sharpness', low: 'Foggy',   high: 'Razor sharp' },
  { key: 'libido',    label: 'Libido',           short: 'Libido',    low: 'None',    high: 'High' },
  { key: 'sleep',     label: 'Sleep quality',    short: 'Sleep',     low: 'Poor',    high: 'Excellent' },
];

const SIDE_EFFECTS = [
  'Acne', 'Oily skin', 'Water retention', 'Irritability', 'Anxiety',
  'Night sweats', 'Headache', 'Injection-site pain', 'Nipple sensitivity', 'Low motivation',
];

// ─────────────────────────── Storage ───────────────────────────
function freshDb() {
  return {
    version: 1,
    settings: {
      compound: 'Testosterone Cypionate',
      dose: 100,
      concentration: 200,
      interval: 7,
      unit: 'lb',
      theme: 'system',
      reminderTime: '09:00',
      sites: ['Left glute', 'Right glute', 'Left delt', 'Right delt', 'Left quad', 'Right quad'],
    },
    injections: [], // {id, at:'YYYY-MM-DDTHH:MM', compound, doseMg, concentration, volumeMl, site, notes}
    checkins: [],   // {date:'YYYY-MM-DD', weight, unit, mood, energy, sharpness, libido, sleep, sides:[], notes}
  };
}

function loadDb() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return normalize(JSON.parse(raw));
  } catch (e) { console.warn('Could not read saved data', e); }
  return freshDb();
}

function normalize(d) {
  const base = freshDb();
  return {
    version: 1,
    settings: { ...base.settings, ...(d.settings || {}) },
    injections: Array.isArray(d.injections) ? d.injections : [],
    checkins: Array.isArray(d.checkins) ? d.checkins : [],
  };
}

let db = loadDb();
let persistAsked = false;

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
  } catch (e) {
    toast('Could not save — storage is full or blocked');
    return;
  }
  if (!persistAsked && navigator.storage && navigator.storage.persist) {
    persistAsked = true;
    navigator.storage.persist().then(updateStorageInfo).catch(() => {});
  }
}

// ─────────────────────────── Helpers ───────────────────────────
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const todayStr = () => ymd(new Date());
const parseYmd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const nowLocal = () => { const d = new Date(); return `${ymd(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const dayOf = at => parseYmd(at.slice(0, 10));
const DAY = 864e5;
const daysBetween = (a, b) => Math.round((startOfDay(b) - startOfDay(a)) / DAY);
const startOfDay = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, d.getHours(), d.getMinutes());
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = v => { const n = parseFloat(v); return Number.isFinite(n) ? n : null; };
const round = (n, p = 1) => Math.round(n * 10 ** p) / 10 ** p;

const fmtDate = (d, opts = { weekday: 'short', month: 'short', day: 'numeric' }) => d.toLocaleDateString(undefined, opts);
const fmtTime = d => d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

function convertWeight(v, from, to) {
  if (v == null || from === to) return v;
  return from === 'kg' ? v * 2.20462 : v / 2.20462;
}
const weightIn = c => (c.weight == null ? null : convertWeight(c.weight, c.unit || 'lb', db.settings.unit));

const sortedInjections = () => [...db.injections].sort((a, b) => a.at.localeCompare(b.at));
const sortedCheckins = () => [...db.checkins].sort((a, b) => a.date.localeCompare(b.date));
const lastInjection = () => { const s = sortedInjections(); return s[s.length - 1] || null; };

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('show'), 2200);
}

function download(name, text, type) {
  const blob = new Blob([text], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

const ICON = {
  edit: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4"/></svg>',
  del: '<svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',
};

// ─────────────────────────── Theme ───────────────────────────
function applyTheme() {
  const t = db.settings.theme;
  if (t === 'system') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.setAttribute('data-theme', t);
  const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
  $('meta[name=theme-color]').setAttribute('content', bg || '#0f1522');
}

// ─────────────────────────── Navigation ───────────────────────────
let currentView = 'today';
function show(view) {
  currentView = view;
  if (view === 'inject' && !editingInjId) resetInjForm(); // fresh time + suggested site
  if (view === 'today') $('#ciDate').value = '';         // default back to today
  $$('.view').forEach(v => v.classList.toggle('active', v.id === 'view-' + view));
  $$('#tabbar button').forEach(b => b.classList.toggle('on', b.dataset.view === view));
  hideTip();
  window.scrollTo(0, 0);
  render();
}
$('#tabbar').addEventListener('click', e => {
  const b = e.target.closest('button[data-view]');
  if (b) show(b.dataset.view);
});

function render() {
  $('#topDate').textContent = fmtDate(new Date(), { weekday: 'long', month: 'short', day: 'numeric' });
  if (currentView === 'today') renderToday();
  if (currentView === 'inject') renderInject();
  if (currentView === 'trends') renderTrends();
  if (currentView === 'history') renderHistory();
  if (currentView === 'settings') renderSettings();
}

// ─────────────────────────── Injection schedule ───────────────────────────
function nextDue() {
  const last = lastInjection();
  if (!last) return null;
  const lastAt = new Date(last.at);
  const due = new Date(lastAt.getTime() + db.settings.interval * DAY);
  return { last, lastAt, due, daysUntil: daysBetween(new Date(), due) };
}

function siteLastUsed() {
  const map = {};
  for (const i of sortedInjections()) map[i.site] = i.at;
  return map;
}

function suggestedSite() {
  const sites = db.settings.sites.length ? db.settings.sites : ALL_SITES;
  const used = siteLastUsed();
  // Least-recently-used site in rotation; never-used sites come first (in list order).
  return [...sites].sort((a, b) => (used[a] || '').localeCompare(used[b] || ''))[0];
}

function renderDueCard() {
  const el = $('#dueCard');
  const nd = nextDue();
  el.className = 'card due';
  if (!nd) {
    el.innerHTML = `<div class="label">Next injection</div>
      <div class="big">No injections yet</div>
      <div class="sub">Log your first one to start the schedule.</div>
      <button class="btn primary" data-go="inject">Log</button>`;
  } else {
    const { daysUntil, due, lastAt } = nd;
    let big;
    if (daysUntil > 1) big = `In ${daysUntil} days`;
    else if (daysUntil === 1) big = 'Tomorrow';
    else if (daysUntil === 0) { big = 'Due today'; el.classList.add('today'); }
    else { big = `Overdue ${-daysUntil} day${daysUntil === -1 ? '' : 's'}`; el.classList.add('overdue'); }
    const elapsed = Math.min(1, Math.max(0, (Date.now() - lastAt) / (due - lastAt)));
    el.innerHTML = `<div class="label">Next injection</div>
      <div class="big">${big}</div>
      <div class="sub">${fmtDate(due)} · try <b>${esc(suggestedSite())}</b></div>
      <button class="btn primary" data-go="inject">Log</button>
      <div class="progress" aria-hidden="true"><div style="width:${elapsed * 100}%"></div></div>`;
  }
}
document.addEventListener('click', e => {
  const g = e.target.closest('[data-go]');
  if (g) show(g.dataset.go);
});

// ─────────────────────────── Today / check-in ───────────────────────────
const ciState = { ratings: {}, sides: new Set() };

function buildCheckinForm() {
  $('#ratingFields').innerHTML = METRICS.map(m => `
    <div class="rating" data-metric="${m.key}">
      <div class="rating-top"><span class="name">${m.label}</span><span class="val"></span></div>
      <div class="scale" role="radiogroup" aria-label="${m.label}">
        ${Array.from({ length: 10 }, (_, i) => `<button type="button" role="radio" data-v="${i + 1}">${i + 1}</button>`).join('')}
      </div>
      <div class="scale-ends"><span>${m.low}</span><span>${m.high}</span></div>
    </div>`).join('');
  $('#sideChips').innerHTML = SIDE_EFFECTS.map(s => `<button type="button" class="chip" data-side="${esc(s)}">${esc(s)}</button>`).join('');
}

function paintRatings() {
  $$('#ratingFields .rating').forEach(r => {
    const v = ciState.ratings[r.dataset.metric];
    $$('.scale button', r).forEach(b => {
      const bv = +b.dataset.v;
      b.classList.toggle('sel', bv === v);
      b.classList.toggle('fill', v != null && bv < v);
      b.setAttribute('aria-checked', bv === v);
    });
    $('.val', r).innerHTML = v ? `<b>${v}</b>/10` : 'tap to rate';
  });
  $$('#sideChips .chip').forEach(c => c.classList.toggle('on', ciState.sides.has(c.dataset.side)));
}

$('#ratingFields').addEventListener('click', e => {
  const b = e.target.closest('.scale button');
  if (!b) return;
  const key = b.closest('.rating').dataset.metric;
  const v = +b.dataset.v;
  ciState.ratings[key] = ciState.ratings[key] === v ? null : v; // tap again to clear
  paintRatings();
});
$('#sideChips').addEventListener('click', e => {
  const c = e.target.closest('.chip');
  if (!c) return;
  const s = c.dataset.side;
  ciState.sides.has(s) ? ciState.sides.delete(s) : ciState.sides.add(s);
  paintRatings();
});

function loadCheckinIntoForm(date) {
  $('#ciDate').value = date;
  $('#ciDate').max = todayStr();
  const c = db.checkins.find(x => x.date === date);
  ciState.ratings = {};
  ciState.sides = new Set(c?.sides || []);
  METRICS.forEach(m => { ciState.ratings[m.key] = c?.[m.key] ?? null; });
  const w = c ? weightIn(c) : null;
  $('#ciWeight').value = w == null ? '' : round(w, 1);
  $('#ciWeightUnit').textContent = db.settings.unit;
  $('#ciNotes').value = c?.notes || '';
  $('#ciSave').textContent = c ? 'Update check-in' : 'Save check-in';
  paintRatings();
}

$('#ciDate').addEventListener('change', e => { if (e.target.value) loadCheckinIntoForm(e.target.value); });

$('#checkinForm').addEventListener('submit', e => {
  e.preventDefault();
  const date = $('#ciDate').value || todayStr();
  const entry = {
    date,
    weight: num($('#ciWeight').value),
    unit: db.settings.unit,
    sides: [...ciState.sides],
    notes: $('#ciNotes').value.trim(),
  };
  METRICS.forEach(m => { entry[m.key] = ciState.ratings[m.key] ?? null; });
  const hasData = entry.weight != null || entry.notes || entry.sides.length || METRICS.some(m => entry[m.key] != null);
  if (!hasData) { toast('Add at least one rating, weight or note'); return; }
  db.checkins = db.checkins.filter(c => c.date !== date).concat(entry);
  save();
  toast(date === todayStr() ? 'Check-in saved ✓' : `Saved for ${fmtDate(parseYmd(date))}`);
  renderToday();
});

function avg(arr) { const v = arr.filter(x => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; }

function renderWeekStats() {
  const today = startOfDay(new Date());
  const inRange = (c, from, to) => { const d = parseYmd(c.date); return d > addDays(today, -from) && d <= addDays(today, -to); };
  const thisWk = db.checkins.filter(c => inRange(c, 7, 0));
  const prevWk = db.checkins.filter(c => inRange(c, 14, 7));
  if (!thisWk.length) { $('#weekStats').innerHTML = '<div class="empty" style="grid-column:1/-1">No check-ins in the last 7 days yet.</div>'; return; }

  const tiles = [];
  const sortedW = sortedCheckins().filter(c => c.weight != null);
  const latestW = sortedW[sortedW.length - 1];
  if (latestW) {
    const w = weightIn(latestW);
    const ref = sortedW.filter(c => parseYmd(c.date) <= addDays(today, -7)).pop();
    let d = '';
    if (ref) { const diff = w - weightIn(ref); d = `${diff >= 0 ? '+' : ''}${round(diff, 1)} ${db.settings.unit}`; }
    tiles.push(`<div class="stat"><div class="k">Weight</div><div class="v">${round(w, 1)}<span class="small muted"> ${db.settings.unit}</span></div><div class="d">${d}</div></div>`);
  }
  for (const m of METRICS) {
    const a = avg(thisWk.map(c => c[m.key]));
    if (a == null) continue;
    const p = avg(prevWk.map(c => c[m.key]));
    let d = '', cls = '';
    if (p != null) {
      const diff = a - p;
      cls = diff > 0.25 ? 'up' : diff < -0.25 ? 'down' : '';
      d = `${diff > 0.25 ? '▲' : diff < -0.25 ? '▼' : '•'} ${diff >= 0 ? '+' : ''}${round(diff, 1)}`;
    }
    tiles.push(`<div class="stat"><div class="k">${m.short}</div><div class="v">${round(a, 1)}</div><div class="d ${cls}">${d}</div></div>`);
  }
  tiles.push(`<div class="stat"><div class="k">Check-ins</div><div class="v">${thisWk.length}<span class="small muted">/7</span></div><div class="d">this week</div></div>`);
  $('#weekStats').innerHTML = tiles.join('') + '<p class="muted small stats-note">Averages for the last 7 days; arrows compare with the 7 days before.</p>';
}

function renderToday() {
  renderDueCard();
  const sel = $('#ciDate').value;
  loadCheckinIntoForm(sel && sel <= todayStr() ? sel : todayStr());
  renderWeekStats();
}

// ─────────────────────────── Inject ───────────────────────────
let editingInjId = null;
let selectedSite = null;

function resetInjForm() {
  editingInjId = null;
  const s = db.settings;
  $('#injAt').value = nowLocal();
  $('#injCompound').value = s.compound;
  $('#injDose').value = s.dose;
  $('#injConc').value = s.concentration;
  $('#injNotes').value = '';
  selectedSite = suggestedSite();
  $('#injTitle').textContent = 'Log injection';
  $('#injSave').textContent = 'Save injection';
  $('#injCancelEdit').hidden = true;
}

function updateVolume() {
  const dose = num($('#injDose').value), conc = num($('#injConc').value);
  $('#injVolume').innerHTML = dose && conc ? `Draw <b>${round(dose / conc, 2)} mL</b> (${round(dose / conc * 100, 0)} units on a U-100 syringe)` : '';
}
['#injDose', '#injConc'].forEach(s => $(s).addEventListener('input', updateVolume));

function renderSiteGrid() {
  const used = siteLastUsed();
  const suggest = suggestedSite();
  const sites = [...new Set([...db.settings.sites, ...(selectedSite && !db.settings.sites.includes(selectedSite) ? [selectedSite] : [])])];
  $('#siteHint').textContent = suggest ? `· suggested: ${suggest}` : '';
  $('#siteGrid').innerHTML = sites.map(s => {
    const last = used[s] ? `last ${fmtDate(dayOf(used[s]), { month: 'short', day: 'numeric' })}` : 'not used yet';
    return `<button type="button" class="site ${s === selectedSite ? 'on' : ''} ${s === suggest ? 'suggest' : ''}" data-site="${esc(s)}">
      <span class="s-name">${esc(s)}</span><span class="s-last">${last}</span></button>`;
  }).join('') || '<p class="muted small">Choose rotation sites in Settings.</p>';
}
$('#siteGrid').addEventListener('click', e => {
  const b = e.target.closest('.site');
  if (!b) return;
  selectedSite = b.dataset.site;
  renderSiteGrid();
});

$('#injForm').addEventListener('submit', e => {
  e.preventDefault();
  const at = $('#injAt').value;
  const doseMg = num($('#injDose').value);
  if (!at || doseMg == null) { toast('Date and dose are required'); return; }
  if (!selectedSite) { toast('Pick an injection site'); return; }
  const concentration = num($('#injConc').value);
  const entry = {
    id: editingInjId || uid(),
    at,
    compound: $('#injCompound').value.trim() || db.settings.compound,
    doseMg,
    concentration,
    volumeMl: concentration ? round(doseMg / concentration, 3) : null,
    site: selectedSite,
    notes: $('#injNotes').value.trim(),
  };
  const wasEdit = !!editingInjId;
  db.injections = db.injections.filter(i => i.id !== entry.id).concat(entry);
  save();
  toast(wasEdit ? 'Injection updated ✓' : 'Injection logged ✓');
  resetInjForm();
  renderInject();
});
$('#injCancelEdit').addEventListener('click', () => { resetInjForm(); renderInject(); });

function editInjection(id) {
  const i = db.injections.find(x => x.id === id);
  if (!i) return;
  show('inject');
  editingInjId = id;
  $('#injAt').value = i.at;
  $('#injCompound').value = i.compound;
  $('#injDose').value = i.doseMg;
  $('#injConc').value = i.concentration ?? '';
  $('#injNotes').value = i.notes || '';
  selectedSite = i.site;
  $('#injTitle').textContent = 'Edit injection';
  $('#injSave').textContent = 'Update injection';
  $('#injCancelEdit').hidden = false;
  updateVolume();
  renderSiteGrid();
}

function deleteInjection(id) {
  if (!confirm('Delete this injection?')) return;
  db.injections = db.injections.filter(i => i.id !== id);
  if (editingInjId === id) resetInjForm();
  save();
  toast('Deleted');
  render();
}

function injItem(i) {
  const d = new Date(i.at);
  return `<div class="item">
    <div class="ic inj" aria-hidden="true">💉</div>
    <div class="body">
      <div class="t">${round(i.doseMg, 1)} mg · ${esc(i.site)}</div>
      <div class="s">${fmtDate(d)} · ${fmtTime(d)}${i.volumeMl ? ` · ${round(i.volumeMl, 2)} mL` : ''}</div>
      ${i.compound !== db.settings.compound ? `<div class="s">${esc(i.compound)}</div>` : ''}
      ${i.notes ? `<div class="s">${esc(i.notes)}</div>` : ''}
    </div>
    <div class="acts">
      <button class="icon-btn" data-edit-inj="${i.id}" aria-label="Edit">${ICON.edit}</button>
      <button class="icon-btn" data-del-inj="${i.id}" aria-label="Delete">${ICON.del}</button>
    </div></div>`;
}

function renderInject() {
  updateVolume();
  renderSiteGrid();
  const recent = sortedInjections().reverse().slice(0, 6);
  $('#injRecent').innerHTML = recent.length ? recent.map(injItem).join('') : '<div class="empty">No injections logged yet.</div>';
}

// ─────────────────────────── Trends / charts ───────────────────────────
let range = 30;
$('#rangeSeg').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  range = +b.dataset.range;
  $$('#rangeSeg button').forEach(x => x.classList.toggle('on', x === b));
  renderTrends();
});

function niceDomain(min, max) {
  if (min === max) { min -= 1; max += 1; }
  const span = max - min, pad = span * 0.15;
  const step = niceStep((span + 2 * pad) / 4);
  return { lo: Math.floor((min - pad) / step) * step, hi: Math.ceil((max + pad) / step) * step, step };
}
function niceStep(raw) {
  const p = 10 ** Math.floor(Math.log10(raw)), f = raw / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
}

const chartRegistry = [];

function lineChart(host, pts, opts) {
  // pts: [{t: Date (midnight), y}]
  const W = 340, H = 170, L = 34, R = 10, T = 10, B = 24;
  const { start, end, injections, yLo, yHi, yStep, fmt, unit } = opts;
  const x = t => L + ((t - start) / Math.max(DAY, end - start)) * (W - L - R);
  const y = v => T + (1 - (v - yLo) / (yHi - yLo)) * (H - T - B);

  let g = '<g class="grid axis">';
  for (let v = yLo; v <= yHi + 1e-9; v += yStep) {
    g += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 6}" y="${y(v) + 3.5}" text-anchor="end">${round(v, 1)}</text>`;
  }
  // x ticks: ~4 dates
  const spanDays = Math.max(1, Math.round((end - start) / DAY));
  const tickEvery = Math.max(1, Math.ceil(spanDays / 4));
  for (let i = 0; i <= spanDays; i += tickEvery) {
    const t = addDays(start, i);
    const tx = x(t);
    if (tx > W - R - 14) continue;
    g += `<text x="${tx}" y="${H - 6}" text-anchor="${i === 0 ? 'start' : 'middle'}">${fmtDate(t, { month: 'short', day: 'numeric' })}</text>`;
  }
  g += '</g>';

  let inj = '';
  for (const t of injections) {
    if (t < start || t > end) continue;
    inj += `<line class="inj" x1="${x(t)}" x2="${x(t)}" y1="${T}" y2="${H - B}"/>`;
  }

  let line = '', dots = '', avgLine = '';
  if (pts.length) {
    // break the line where there is a gap > 3 days
    let d = '';
    pts.forEach((p, i) => {
      const gap = i > 0 && (p.t - pts[i - 1].t) > 3 * DAY;
      d += `${i === 0 || gap ? 'M' : 'L'}${round(x(p.t), 2)},${round(y(p.y), 2)}`;
    });
    line = `<path class="line" d="${d}"/>`;
    if (pts.length <= 45) dots = pts.map(p => `<circle class="dot" cx="${round(x(p.t), 2)}" cy="${round(y(p.y), 2)}" r="3.5"/>`).join('');
    // 7-day rolling average when there are enough points
    if (pts.length >= 10) {
      let ad = '';
      pts.forEach((p, i) => {
        const win = pts.filter(q => q.t <= p.t && q.t > p.t - 7 * DAY);
        const a = win.reduce((s, q) => s + q.y, 0) / win.length;
        ad += `${i === 0 ? 'M' : 'L'}${round(x(p.t), 2)},${round(y(a), 2)}`;
      });
      avgLine = `<path class="avg" d="${ad}"/>`;
    }
  }

  host.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opts.title)} chart">
    ${g}${inj}${avgLine}${line}${dots}
    <line class="cross" y1="${T}" y2="${H - B}" visibility="hidden"/>
    <circle class="hl" r="5" visibility="hidden"/>
  </svg>`;

  const svg = host.querySelector('svg');
  const cross = svg.querySelector('.cross'), hl = svg.querySelector('.hl');
  const pick = ev => {
    if (!pts.length) return;
    const r = svg.getBoundingClientRect();
    const sx = (ev.clientX - r.left) * (W / r.width);
    let best = pts[0], bd = Infinity;
    for (const p of pts) { const dd = Math.abs(x(p.t) - sx); if (dd < bd) { bd = dd; best = p; } }
    const px = x(best.t), py = y(best.y);
    cross.setAttribute('x1', px); cross.setAttribute('x2', px); cross.setAttribute('visibility', 'visible');
    hl.setAttribute('cx', px); hl.setAttribute('cy', py); hl.setAttribute('visibility', 'visible');
    const injNote = injections.some(t => daysBetween(t, best.t) === 0) ? '<br>💉 injection day' : '';
    showTip(`${fmtDate(best.t)}<br><b>${fmt(best.y)}</b>${unit ? ' ' + unit : ''}${injNote}`,
      r.left + px * (r.width / W), r.top + py * (r.height / H));
  };
  const clear = () => { cross.setAttribute('visibility', 'hidden'); hl.setAttribute('visibility', 'hidden'); hideTip(); };
  svg.addEventListener('pointerdown', pick);
  svg.addEventListener('pointermove', pick);
  svg.addEventListener('pointerleave', clear);
  chartRegistry.push(clear);
}

function showTip(html, cx, cy) {
  const tip = $('#tip');
  tip.innerHTML = html;
  tip.hidden = false;
  const w = tip.offsetWidth, h = tip.offsetHeight;
  let left = Math.min(Math.max(8, cx - w / 2), window.innerWidth - w - 8);
  let top = cy - h - 14;
  if (top < 60) top = cy + 14;
  tip.style.left = left + 'px';
  tip.style.top = top + 'px';
}
function hideTip() { $('#tip').hidden = true; }
document.addEventListener('pointerdown', e => { if (!e.target.closest('.chart')) { hideTip(); chartRegistry.forEach(f => f()); } });
window.addEventListener('scroll', hideTip, { passive: true });

function renderTrends() {
  chartRegistry.length = 0;
  const checkins = sortedCheckins();
  const injDates = sortedInjections().map(i => dayOf(i.at));
  const end = startOfDay(new Date());
  let start;
  if (range) start = addDays(end, -(range - 1));
  else {
    const firsts = [checkins[0] && parseYmd(checkins[0].date), injDates[0]].filter(Boolean);
    start = firsts.length ? new Date(Math.min(...firsts)) : addDays(end, -29);
    if (end - start < 6 * DAY) start = addDays(end, -6);
  }
  const inWin = checkins.filter(c => { const d = parseYmd(c.date); return d >= start && d <= end; });
  const injInWin = injDates.filter(d => d >= start && d <= end).length;

  const series = [
    { key: 'weight', title: `Weight`, unit: db.settings.unit, get: c => weightIn(c), fmt: v => round(v, 1) },
    ...METRICS.map(m => ({ key: m.key, title: m.label, unit: '/10', get: c => c[m.key], fmt: v => round(v, 1), fixed: true })),
  ];

  const host = $('#charts');
  host.innerHTML = '';
  if (!checkins.length) {
    host.innerHTML = '<div class="card"><div class="empty">Your charts will appear here after your first check-in.</div></div>';
  }
  for (const s of checkins.length ? series : []) {
    const pts = inWin.map(c => ({ t: parseYmd(c.date), y: s.get(c) })).filter(p => p.y != null);
    const card = document.createElement('div');
    card.className = 'card chart-card';
    const a = avg(pts.map(p => p.y));
    let meta = pts.length ? `avg <b>${round(a, 1)}</b>${s.fixed ? '' : ' ' + s.unit}` : 'no data in this range';
    if (pts.length > 1 && !s.fixed) {
      const diff = pts[pts.length - 1].y - pts[0].y;
      meta += ` · change ${diff >= 0 ? '+' : ''}${round(diff, 1)} ${s.unit}`;
    }
    card.innerHTML = `<h2>${s.title}</h2>
      <div class="chart-meta"><span>${meta}</span>${injInWin ? '<span class="key-inj">injection</span>' : ''}${pts.length >= 10 ? '<span class="muted">··· 7-day avg</span>' : ''}</div>
      <div class="chart"></div>`;
    host.appendChild(card);
    let dom;
    if (s.fixed) dom = { lo: 0, hi: 10, step: 2 };
    else if (pts.length) dom = niceDomain(Math.min(...pts.map(p => p.y)), Math.max(...pts.map(p => p.y)));
    else dom = { lo: 0, hi: 10, step: 2 };
    lineChart(card.querySelector('.chart'), pts, {
      title: s.title, start, end, injections: injDates, yLo: dom.lo, yHi: dom.hi, yStep: dom.step, fmt: s.fmt, unit: s.unit === '/10' ? '/ 10' : s.unit,
    });
  }
  renderCycle();
}

function renderCycle() {
  const inj = sortedInjections().map(i => dayOf(i.at));
  const cis = sortedCheckins();
  const table = $('#cycleTable'), ins = $('#cycleInsights');
  ins.innerHTML = '';
  if (!inj.length || !cis.length) {
    table.innerHTML = '<div class="empty">Needs at least one injection and a few check-ins.</div>';
    return;
  }
  const maxDay = Math.max(1, Math.ceil(db.settings.interval));
  const buckets = {}; // metric -> day -> [values]
  let counted = 0;
  for (const c of cis) {
    const d = parseYmd(c.date);
    let last = null;
    for (const t of inj) { if (t <= d) last = t; else break; }
    if (!last) continue;
    const raw = daysBetween(last, d);
    if (raw > maxDay * 2) continue; // long gap — not part of a normal cycle
    const day = Math.min(raw, maxDay); // last bucket = "late"
    counted++;
    for (const m of METRICS) {
      if (c[m.key] == null) continue;
      ((buckets[m.key] ||= {})[day] ||= []).push(c[m.key]);
    }
  }
  if (!counted) { table.innerHTML = '<div class="empty">No check-ins after an injection yet.</div>'; return; }

  const days = Array.from({ length: maxDay + 1 }, (_, i) => i);
  const head = days.map(d => `<th>${d === maxDay ? `D${d}+` : 'D' + d}</th>`).join('');
  const rows = METRICS.map(m => {
    const cells = days.map(d => {
      const v = avg(buckets[m.key]?.[d] || []);
      if (v == null) return '<td class="na">–</td>';
      const pct = Math.round(8 + ((v - 1) / 9) * 70); // sequential: one hue, light→dark
      const ink = pct > 50 ? 'color:#fff' : '';
      return `<td style="background:color-mix(in srgb, var(--accent) ${pct}%, var(--surface));${ink}" title="${m.label}, day ${d}: ${round(v, 1)} (n=${buckets[m.key][d].length})">${round(v, 1)}</td>`;
    }).join('');
    return `<tr><th class="rowh">${m.short}</th>${cells}</tr>`;
  }).join('');
  table.innerHTML = `<div class="cycle-wrap"><table class="cycle"><thead><tr><th class="rowh"></th>${head}</tr></thead><tbody>${rows}</tbody></table></div>
    <p class="muted small">D0 = injection day. Based on ${counted} check-in${counted === 1 ? '' : 's'}.</p>`;

  const lines = [];
  for (const m of ['energy', 'mood', 'sharpness', 'libido']) {
    const per = days.map(d => ({ d, v: avg(buckets[m]?.[d] || []), n: (buckets[m]?.[d] || []).length })).filter(x => x.v != null && x.n >= 2);
    if (per.length < 3) continue;
    const hi = per.reduce((a, b) => (b.v > a.v ? b : a)), lo = per.reduce((a, b) => (b.v < a.v ? b : a));
    if (hi.v - lo.v < 0.75) continue;
    const name = METRICS.find(x => x.key === m).label;
    lines.push(`<p><b>${name}</b> peaks around day ${hi.d} (${round(hi.v, 1)}) and dips around day ${lo.d}${lo.d === maxDay ? '+' : ''} (${round(lo.v, 1)}).</p>`);
  }
  if (lines.length) ins.innerHTML = lines.join('') + '<p class="muted small">Patterns like a late-cycle dip are worth raising with your prescriber (e.g. more frequent, smaller doses).</p>';
}

// ─────────────────────────── History ───────────────────────────
let histFilter = 'all';
$('#histSeg').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  histFilter = b.dataset.filter;
  $$('#histSeg button').forEach(x => x.classList.toggle('on', x === b));
  renderHistory();
});

function ciItem(c) {
  const tags = METRICS.filter(m => c[m.key] != null).map(m => `<span class="tag">${m.short} ${c[m.key]}</span>`);
  const w = weightIn(c);
  return `<div class="item">
    <div class="ic ci" aria-hidden="true">📝</div>
    <div class="body">
      <div class="t">Check-in${w != null ? ` · ${round(w, 1)} ${db.settings.unit}` : ''}</div>
      ${tags.length ? `<div class="tags">${tags.join('')}</div>` : ''}
      ${c.sides?.length ? `<div class="s">Side effects: ${c.sides.map(esc).join(', ')}</div>` : ''}
      ${c.notes ? `<div class="s">${esc(c.notes)}</div>` : ''}
    </div>
    <div class="acts">
      <button class="icon-btn" data-edit-ci="${c.date}" aria-label="Edit">${ICON.edit}</button>
      <button class="icon-btn" data-del-ci="${c.date}" aria-label="Delete">${ICON.del}</button>
    </div></div>`;
}

function renderHistory() {
  const items = [];
  if (histFilter !== 'ci') db.injections.forEach(i => items.push({ date: i.at.slice(0, 10), sort: i.at, html: injItem(i) }));
  if (histFilter !== 'inj') db.checkins.forEach(c => items.push({ date: c.date, sort: c.date + 'T99', html: ciItem(c) }));
  items.sort((a, b) => b.sort.localeCompare(a.sort));
  if (!items.length) { $('#historyList').innerHTML = '<div class="empty">Nothing logged yet.</div>'; return; }
  let out = '', cur = '';
  for (const it of items) {
    if (it.date !== cur) { cur = it.date; out += `<div class="day">${fmtDate(parseYmd(cur), { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}</div>`; }
    out += it.html;
  }
  $('#historyList').innerHTML = out;
}

document.addEventListener('click', e => {
  const t = e.target.closest('[data-edit-inj],[data-del-inj],[data-edit-ci],[data-del-ci]');
  if (!t) return;
  if (t.dataset.editInj) editInjection(t.dataset.editInj);
  else if (t.dataset.delInj) deleteInjection(t.dataset.delInj);
  else if (t.dataset.editCi) { show('today'); loadCheckinIntoForm(t.dataset.editCi); $('#checkinForm').scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  else if (t.dataset.delCi) {
    if (!confirm('Delete this check-in?')) return;
    db.checkins = db.checkins.filter(c => c.date !== t.dataset.delCi);
    save(); toast('Deleted'); render();
  }
});

// ─────────────────────────── Settings ───────────────────────────
function renderSettings() {
  const s = db.settings;
  $('#setCompound').value = s.compound;
  $('#setDose').value = s.dose;
  $('#setConc').value = s.concentration;
  $('#setInterval').value = s.interval;
  $('#setUnit').value = s.unit;
  $('#setTheme').value = s.theme;
  $('#setRemTime').value = s.reminderTime;
  $('#setSites').innerHTML = ALL_SITES.map(x => `<button type="button" class="chip ${s.sites.includes(x) ? 'on' : ''}" data-site="${esc(x)}">${esc(x)}</button>`).join('');
  updateStorageInfo();
}

function updateStorageInfo() {
  const el = $('#storageInfo');
  if (!el) return;
  const counts = `${db.injections.length} injection${db.injections.length === 1 ? '' : 's'}, ${db.checkins.length} check-in${db.checkins.length === 1 ? '' : 's'} stored.`;
  el.textContent = counts;
  if (navigator.storage && navigator.storage.persisted) {
    navigator.storage.persisted().then(p => { el.textContent = counts + (p ? ' Storage is persistent.' : ''); }).catch(() => {});
  }
}

function bindSetting(sel, key, parse = v => v, after) {
  $(sel).addEventListener('change', e => {
    const v = parse(e.target.value);
    if (v == null || v === '') { renderSettings(); return; }
    db.settings[key] = v;
    save();
    after && after();
    toast('Saved');
  });
}
const pos = v => { const n = num(v); return n != null && n > 0 ? n : null; };
bindSetting('#setCompound', 'compound', v => v.trim() || null);
bindSetting('#setDose', 'dose', pos);
bindSetting('#setConc', 'concentration', pos);
bindSetting('#setInterval', 'interval', pos);
bindSetting('#setUnit', 'unit');
bindSetting('#setTheme', 'theme', v => v, applyTheme);
bindSetting('#setRemTime', 'reminderTime');

$('#setSites').addEventListener('click', e => {
  const c = e.target.closest('.chip');
  if (!c) return;
  const s = c.dataset.site, sites = db.settings.sites;
  if (sites.includes(s)) {
    if (sites.length === 1) { toast('Keep at least one site'); return; }
    db.settings.sites = sites.filter(x => x !== s);
  } else {
    db.settings.sites = ALL_SITES.filter(x => sites.includes(x) || x === s);
  }
  save();
  c.classList.toggle('on');
});

// Calendar reminders (.ics) — Samsung Calendar and Google Calendar both import these.
function icsDate(d) { return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`; }
function makeIcs({ title, desc, start, rrule }) {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//T-Log//EN', 'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT', `UID:${uid()}@t-log`, `DTSTAMP:${stamp}`,
    `DTSTART:${icsDate(start)}`, `DTEND:${icsDate(new Date(start.getTime() + 15 * 60e3))}`,
    `RRULE:${rrule}`, `SUMMARY:${title}`, `DESCRIPTION:${desc}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${title}`, 'TRIGGER:PT0M', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n');
}
function reminderStart(dayDate) {
  const [h, m] = (db.settings.reminderTime || '09:00').split(':').map(Number);
  return new Date(dayDate.getFullYear(), dayDate.getMonth(), dayDate.getDate(), h, m);
}
$('#btnIcs').addEventListener('click', () => {
  const interval = db.settings.interval;
  if (!Number.isInteger(interval)) { toast('Calendar repeats need a whole-day interval'); return; }
  const nd = nextDue();
  let day = nd ? startOfDay(nd.due) : startOfDay(new Date());
  if (day < startOfDay(new Date())) day = startOfDay(new Date());
  download('t-log-injection-reminder.ics', makeIcs({
    title: 'TRT injection due', desc: `${db.settings.dose} mg ${db.settings.compound}. Log it in T-Log.`,
    start: reminderStart(day), rrule: `FREQ=DAILY;INTERVAL=${interval}`,
  }), 'text/calendar');
  toast('Open the downloaded file to add it to your calendar');
});
$('#btnIcsDaily').addEventListener('click', () => {
  download('t-log-daily-checkin.ics', makeIcs({
    title: 'T-Log daily check-in', desc: 'Rate mood, energy, sharpness and log weight.',
    start: reminderStart(startOfDay(new Date())), rrule: 'FREQ=DAILY',
  }), 'text/calendar');
  toast('Open the downloaded file to add it to your calendar');
});

// Backup / restore / CSV
$('#btnExport').addEventListener('click', () => {
  download(`t-log-backup-${todayStr()}.json`, JSON.stringify(db, null, 2), 'application/json');
  db.settings.lastBackup = todayStr();
  save();
});
$('#btnImport').addEventListener('click', () => $('#importFile').click());
$('#importFile').addEventListener('change', async e => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try {
    const data = normalize(JSON.parse(await f.text()));
    if (!confirm(`Restore ${data.injections.length} injections and ${data.checkins.length} check-ins? This replaces the data currently on this phone.`)) return;
    db = data;
    save();
    applyTheme();
    toast('Backup restored ✓');
    render();
  } catch (err) {
    toast('That file is not a valid T-Log backup');
  }
});
const csvCell = v => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const toCsv = rows => rows.map(r => r.map(csvCell).join(',')).join('\n');
$('#btnCsvCi').addEventListener('click', () => {
  const rows = [['date', `weight_${db.settings.unit}`, ...METRICS.map(m => m.key), 'side_effects', 'notes']];
  sortedCheckins().forEach(c => { const w = weightIn(c); rows.push([c.date, w == null ? '' : round(w, 1), ...METRICS.map(m => c[m.key]), (c.sides || []).join('; '), c.notes]); });
  download(`t-log-checkins-${todayStr()}.csv`, toCsv(rows), 'text/csv');
});
$('#btnCsvInj').addEventListener('click', () => {
  const rows = [['datetime', 'compound', 'dose_mg', 'concentration_mg_ml', 'volume_ml', 'site', 'notes']];
  sortedInjections().forEach(i => rows.push([i.at.replace('T', ' '), i.compound, i.doseMg, i.concentration, i.volumeMl, i.site, i.notes]));
  download(`t-log-injections-${todayStr()}.csv`, toCsv(rows), 'text/csv');
});
$('#btnErase').addEventListener('click', () => {
  if (!confirm('Erase ALL injections, check-ins and settings from this phone? This cannot be undone.')) return;
  if (prompt('Type ERASE to confirm') !== 'ERASE') return;
  db = freshDb();
  save();
  applyTheme();
  resetInjForm();
  toast('All data erased');
  render();
});

// ─────────────────────────── Boot ───────────────────────────
buildCheckinForm();
applyTheme();
resetInjForm();
render();
window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
// Re-render when returning to the app (e.g. the next day) so "today" stays correct.
document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js').catch(err => console.warn('SW registration failed', err));
}

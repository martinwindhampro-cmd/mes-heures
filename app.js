'use strict';
const KEY = 'mes-heures-v2';
/* Compte d'essai : des données inventées, rangées à part, jamais synchronisées. */
const DEMO = localStorage.getItem('mes-heures-demo') === '1';
const STORE = DEMO ? 'mes-heures-essai' : KEY;
const STEP = 15;
const LETTERS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const DAYNAMES = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
const ICONS = {
  home: '<path d="M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>',
  now: '<path d="M12 20h9M16.500 3.500a2.100 2.100 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  leave: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
  days: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  plan: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  sum: '<path d="M5 20v-8M12 20V4M19 20v-5"/>',
  prof: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.500 2 8 6"/>'
};
const $ = s => document.querySelector(s);

/* ---------- Données ---------- */
let DB = load();
let J = DB.jobs.find(j => j.id === DB.current) || null;   // contrat actif
function load() {
  try { return D.normalize(JSON.parse(localStorage.getItem(STORE))); }
  catch { return D.normalize(null); }
}
function saveLocal() { localStorage.setItem(STORE, JSON.stringify(DB)); }
/* Enregistre sur l'appareil, puis dans le compte si on est connecté. */
function save() { saveLocal(); if (!DEMO) Sync.changed(); }
/* Une modification du contrat (réglages, planning, horaires habituels) : sa date sert à la fusion. */
function edit() { J.mod = Date.now(); save(); }
function useJob(id) { DB.current = id; J = DB.jobs.find(j => j.id === id) || null; saveLocal(); }

/* ---------- Outils ---------- */
const today = () => C.iso(new Date());
/* Planning effectif ; un contrat sans fin est rempli deux mois au-delà de la date consultée. */
function sched(around) {
  const far = [today(), sel, psel, month + '-28', around || ''].sort().pop();
  return C.schedule(J.cfg, J.rota, J.plan, C.addDays(far, 62));
}
const dur = m => `${Math.floor(m / 60)} h ${String(Math.round(m % 60)).padStart(2, '0')}`;
const fr = n => String(n).replace('.', ',');
const eur = v => v.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });
const dlabel = (s, o) => C.parse(s).toLocaleDateString('fr-FR', o || { weekday: 'short', day: 'numeric', month: 'short' });
const short = s => dlabel(s, { day: 'numeric', month: 'short' });
const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
const mlabel = m => dlabel(m + '-15', { month: 'long', year: 'numeric' });
const clockOf = ms => new Date(ms).toTimeString().slice(0, 5);
const list = () => Object.values(J.days).sort((a, b) => a.date < b.date ? -1 : 1);
const hhmm = m => { m = ((m % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
const minutes = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const jobName = j => j.cfg.job || 'Mon travail';
const jobSub = j => [C.KINDS[j.cfg.kind].label, j.cfg.client].filter(Boolean).join(' · ');
const seg = (action, options, value, extra) => `<div class="seg">${options.map(([v, label]) => `<button data-a="${action}" data-v="${v}" ${extra || ''} class="${String(v) === String(value) ? 'on' : ''}">${label}</button>`).join('')}</div>`;

/* ---------- Argent ---------- */
const bonus = () => C.KINDS[J.cfg.kind].bonus;
/* Les lignes du net, communes aux tableaux. */
const netLines = () => [['Salaire des heures', 'pay'], J.cfg.ifm && [`${bonus()} ${J.cfg.ifm} %`, 'ifm'], J.cfg.iccp && [`Congés payés ${J.cfg.iccp} %`, 'iccp']].filter(Boolean);
function money(basePaid, baseAll, minPaid, minAll) {
  const p = C.netParts(basePaid, J.cfg), a = C.netParts(baseAll, J.cfg);
  const gap = a.total - p.total;
  return `<div class="tiles"><div class="tile"><small>Payé réellement</small><b>${eur(p.total)}</b><span>${dur(minPaid)}</span></div>
    <div class="tile all"><small>Si tout était payé</small><b>${eur(a.total)}</b><span>${dur(minAll)}</span></div></div>
    <table><tr><th>Détail net</th><th>Payé</th><th>Tout payé</th></tr>
    ${netLines().map(([label, k]) => `<tr><td>${label}</td><td>${eur(p[k])}</td><td>${eur(a[k])}</td></tr>`).join('')}
    <tr class="total"><td>Total net</td><td class="green">${eur(p.total)}</td><td class="violet">${eur(a.total)}</td></tr>
    <tr class="brut"><td>Total brut</td><td>${eur(C.money(basePaid, J.cfg).brut)}</td><td>${eur(C.money(baseAll, J.cfg).brut)}</td></tr></table>
    ${minAll > minPaid ? `<div class="alert">Non payé : ${dur(minAll - minPaid)} · ${eur(gap)} net</div>` : ''}`;
}
const supPills = t => `<div class="pills"><span class="pill warn">Heures sup ${dur(t.extra)}</span>${t.extra - t.unpaid ? `<span class="pill ok">${dur(t.extra - t.unpaid)} payées</span>` : ''}${t.unpaid ? `<span class="pill no">${dur(t.unpaid)} non payées</span>` : ''}</div>`;
function forecastCard(keep, title, around) {
  const f = C.forecast(sched(around), J.cfg, keep), n = C.netParts(f.base, J.cfg);
  if (!f.minutes) return `<h2>${title}</h2><p class="mut">Remplissez le planning, ou vos horaires habituels dans le Profil, pour voir le salaire prévu.</p>`;
  return `<h2>${title}</h2><table><tr><td>Heures prévues</td><td>${dur(f.minutes)}</td></tr>${netLines().map(([label, k]) => `<tr><td>${label}</td><td>${eur(n[k])}</td></tr>`).join('')}<tr class="total"><td>Total net prévu</td><td class="violet">${eur(n.total)}</td></tr></table>`;
}

/* ---------- Ma journée ---------- */
let tab = 'home', sel = today(), psel = today(), period = 'month', month = today().slice(0, 7);
const sub = { now: 'day', leave: 'mine', sum: 'month', prof: 'contract' };
let sheet = null, imp = null;
let mode = 'paid', part = 0, dirty = false, extraDay = null;
const cutOf = date => J.days[date] ? J.days[date].cut : J.cfg.cut;

/* Les valeurs proposées pour une date : enregistrée, sinon planning, sinon base du profil. */
function proposed(date) {
  const plan = sched(date), p = plan[date], d = J.days[date];
  const base = d && d.base != null ? d.base : C.base(date, plan, J.cfg);
  if (d) return { s: clockOf(d.s), e: clockOf(d.e), base };
  if (p && !p.off) return { s: p.s, e: p.e, base };
  return { s: '08:00', e: hhmm(480 + (base || J.cfg.dayBase) + J.cfg.cut), base };
}
function open(date) {
  sel = date; tab = 'now'; sub.now = 'day'; sheet = null; dirty = false;
  if (J) {
    const d = J.days[date], x = d && C.split(d, sched(), J.cfg);
    mode = !x || !x.extra || x.unpaid === 0 ? 'paid' : x.unpaid === x.extra ? 'unpaid' : 'part';
    part = mode === 'part' ? x.extra - x.unpaid : STEP;
  }
  render();
}
function weekNav(action, start) {
  return `<div class="head weeknav"><button data-a="${action}" data-n="-7" aria-label="Semaine précédente">‹</button><b>Semaine du ${short(start)}</b><button data-a="${action}" data-n="7" aria-label="Semaine suivante">›</button></div>`;
}
function strip() {
  const start = C.monday(sel), plan = sched();
  const days = LETTERS.map((letter, i) => {
    const date = C.addDays(start, i), d = J.days[date], p = plan[date];
    const note = d ? `${Math.floor(C.worked(d) / 60)}h${String(C.worked(d) % 60).padStart(2, '0')}` : p ? (p.off ? 'repos' : p.s) : '';
    return `<button data-a="pick" data-d="${date}" class="${d ? 'done' : ''} ${date === today() ? 'today' : ''} ${date === sel ? 'on' : ''}" aria-label="${dlabel(date)}">${letter}<b>${C.parse(date).getDate()}</b><i>${note}</i></button>`;
  }).join('');
  return weekNav('week', start) + `<div class="strip">${days}</div>`;
}
const stepper = (id, minus, plus, middle) => `<div class="stepper"><button data-a="step" data-f="${id}" data-n="-${STEP}" aria-label="${minus}">−</button>${middle}<button data-a="step" data-f="${id}" data-n="${STEP}" aria-label="${plus}">+</button></div>`;
const subnav = (key, options) => `<div class="subnav">${seg('sub', options, sub[key], `data-t="${key}"`)}</div>`;
const jobChip = () => `<button class="job" data-a="tab" data-t="prof"><i></i><span>${esc(jobName(J))}${J.cfg.client ? ' · ' + esc(J.cfg.client) : ''}</span></button>`;
const nowNav = () => subnav('now', [['day', 'Jour'], ['week', 'Semaine'], ['list', 'Mes jours']]);
function vNowDay() {
  const d = J.days[sel], p = sched()[sel], v = proposed(sel), a = J.abs[sel], hol = L.holiday(sel);
  const planned = [hol && esc(hol), !p ? 'Pas de planning ce jour' : p.off ? 'Repos prévu' : `Prévu ${p.s} – ${p.e}`].filter(Boolean).join(' · ');
  const time = (id, label, value) => `<div class="field"><span>${label}</span>${stepper(id, `${label} 15 minutes plus tôt`, `${label} 15 minutes plus tard`, `<input id="${id}" type="time" value="${value}" aria-label="${label}">`)}</div>`;
  const head = `${nowNav()}${jobChip()}<h1>${dlabel(sel, { weekday: 'long', day: 'numeric', month: 'long' })}</h1><p class="mut">${planned}</p>
    ${J.cfg.rate ? '' : '<div class="alert">Indiquez votre taux horaire dans le Profil, ou ajoutez votre contrat.</div>'}
    ${strip()}`;
  /* Jour de repos : rien n'est rempli d'avance, pour ne pas noter des heures par erreur. */
  if (!d && p && p.off && extraDay !== sel) return `${head}<div class="card"><p style="margin-bottom:10px">${a ? `Noté ce jour : <b>${esc(L.ABS[a.k])}</b>.` : 'Rien à saisir : c’est un repos.'}</p><button style="width:100%" data-a="workrest">J’ai travaillé ce jour</button></div>`;
  return `${head}
    <div class="card" id="form">
      ${a ? `<div class="alert" style="margin-top:0">Noté ce jour : ${esc(L.ABS[a.k])}. Enregistrer des heures le remplacera.</div>` : ''}
      ${time('f-s', 'Arrivée', v.s)}
      ${time('f-e', 'Départ', v.e)}
      <div class="chips"><button data-a="asplanned">Comme prévu</button>${[15, 30, 45, 60].map(n => `<button data-a="more" data-n="${n}">+${n === 60 ? '1 h' : n + ' min'}</button>`).join('')}</div>
      <div class="result" id="result"></div>
      <button class="main big" data-a="saveday" id="save"></button>
      <details class="more" ${mode === 'paid' ? '' : 'open'}><summary>Options : base du jour, heures sup non payées</summary>
        <div class="field compact"><span>Base du jour</span>${stepper('f-b', 'Diminuer la base', 'Augmenter la base', '<output id="b-view"></output>')}<input id="f-b" type="hidden" value="${v.base}"></div>
        <div id="extra"><p class="question">Ces heures sup sont-elles payées ?</p>
          <div id="modes">${seg('mode', [['paid', 'Payées'], ['unpaid', 'Non payées'], ['part', 'Une partie']], mode)}</div>
          <div class="field compact" id="part"><span>Dont payées</span>${stepper('f-part', 'Moins de minutes payées', 'Plus de minutes payées', '<output id="part-view"></output>')}</div></div></details>
      ${d ? '<button class="link" data-a="del">Supprimer cette journée</button>' : ''}
    </div>
    <div class="card"><h2 id="t-day"></h2><div id="live-day"></div></div>
    <div class="card"><h2 id="t-week"></h2><div id="live-week"></div></div>`;
}

/* La semaine d'un coup : tout est pré-rempli d'après le planning, il reste à confirmer. */
const DAY_KINDS = [['w', 'Travaillé'], ['r', 'Repos'], ['conge', 'Congé payé'], ['maladie', 'Maladie'], ['absence', 'Absence'], ['recup', 'Récupération']];
function vWeek() {
  const start = C.monday(sel), plan = sched(), t = today();
  let editable = 0, pending = 0;
  const lines = LETTERS.map((_, i) => {
    const date = C.addDays(start, i), d = J.days[date], p = plan[date], a = J.abs[date], hol = L.holiday(date);
    const planned = p && !p.off && !hol;
    const title = `<b>${dlabel(date, { weekday: 'long', day: 'numeric' })}</b>`;
    const closed = !d && !a && (date > t ? (planned ? `à venir · prévu ${p.s} – ${p.e}` : 'à venir') : !L.inContract(J.cfg, date) ? 'hors contrat' : '');
    if (closed) return `<div class="wday"><div class="head">${title}<span class="mut">${closed}</span></div></div>`;
    const k = d ? 'w' : a ? a.k : planned ? 'w' : 'r';
    const s = d ? clockOf(d.s) : planned ? p.s : '', e = d ? clockOf(d.e) : planned ? p.e : '';
    const done = d || a || k === 'r';
    editable++; if (!done) pending++;
    return `<div class="wday k-${k === 'w' ? 'worked' : k === 'r' ? 'rest' : k}" data-wd="${date}"><div class="head"><div>${title}<div class="mut">${done ? (d || a ? '✓ confirmé' : hol ? esc(hol) : 'repos') : 'pré-rempli'}</div></div>
      <select aria-label="${dlabel(date)}">${DAY_KINDS.map(([v, label]) => `<option value="${v}" ${v === k ? 'selected' : ''}>${label}</option>`).join('')}</select></div>
      <div class="row times" ${k === 'w' ? '' : 'hidden'}><label>Arrivée<input type="time" data-f="s" value="${s}"></label><label>Départ<input type="time" data-f="e" value="${e}"></label></div></div>`;
  }).join('');
  return `${nowNav()}${jobChip()}<h1>Ma semaine</h1>${weekNav('wk', start)}
    <div class="card" id="wform">${lines}<div class="result" id="wtotal" ${editable ? '' : 'hidden'}></div>
      <button class="main big" data-a="saveweek" id="wsave" ${pending ? '' : 'disabled'}>${!editable ? 'Rien à confirmer' : pending ? 'Confirmer ma semaine' : 'Semaine confirmée ✓'}</button></div>`;
}
function weekTotal(changed) {
  if (!$('#wform')) return;
  let total = 0;
  for (const line of document.querySelectorAll('#wform [data-wd]')) {
    const q = f => line.querySelector(`[data-f="${f}"]`).value;
    if (line.querySelector('select').value === 'w' && q('s') && q('e')) total += C.worked(C.manual(line.dataset.wd, q('s'), q('e'), J.days[line.dataset.wd] ? J.days[line.dataset.wd].cut : J.cfg.cut));
  }
  const over = total - J.cfg.week * 60;
  $('#wtotal').className = 'result' + (over > 0 ? ' hot' : '');
  $('#wtotal').innerHTML = `<span class="mut">Total ${dur(total)} · contrat ${dur(J.cfg.week * 60)}</span><b>${over > 0 ? dur(over) + ' en plus' : over < 0 ? dur(-over) + ' en moins' : 'Pile le contrat'}</b>`;
  if (changed) { $('#wsave').disabled = false; $('#wsave').textContent = 'Confirmer ma semaine'; }
}

const vNow = () => sub.now === 'list' ? nowNav() + vDays() : sub.now === 'week' ? vWeek() : vNowDay();
/* La journée telle qu'elle est affichée, ou null si incomplète. */
function draft() {
  const s = $('#f-s').value, e = $('#f-e').value;
  if (!s || !e) return null;
  const d = C.manual(sel, s, e, cutOf(sel));
  d.base = +$('#f-b').value;
  if (C.worked(d) <= 0) return null;
  const { extra } = C.split(d, {}, J.cfg);
  d.unpaid = mode === 'paid' ? 0 : mode === 'part' ? extra - Math.min(extra, part) : 'all';
  return d;
}
function preview() {
  if (tab !== 'now' || !$('#form')) return;
  const plan = sched(), d = draft(), wk = C.monday(sel);
  const week = list().filter(x => x.date !== sel && C.monday(x.date) === wk);
  if (d) week.push(d);
  const t = C.totals(week, plan, J.cfg), day = C.totals(week, plan, J.cfg, x => x === sel && !!d);
  const x = d ? C.split(d, plan, J.cfg) : { extra: 0, worked: 0 };
  part = Math.min(part, x.extra);
  $('#b-view').textContent = dur(+$('#f-b').value);
  $('#result').className = 'result' + (x.extra ? ' hot' : '');
  $('#result').innerHTML = d
    ? `<span class="mut">Travaillé ${dur(x.worked)} · base ${dur(d.base)}${d.cut && d.e - d.s > d.cut * 60000 ? ` · pause de ${d.cut} min déduite` : ''}</span><b>${x.extra ? `${dur(x.extra)} sup` : x.worked < d.base ? `${dur(d.base - x.worked)} en moins` : 'Pile la base'}</b>`
    : '<span class="mut">Indiquez l’arrivée et le départ</span>';
  $('#extra').hidden = !x.extra;
  $('#part').hidden = mode !== 'part';
  $('#part-view').textContent = dur(part);
  for (const b of $('#modes').firstElementChild.children) b.classList.toggle('on', b.dataset.v === mode);
  const saved = J.days[sel] && !dirty;
  $('#save').textContent = saved ? 'Journée enregistrée ✓' : J.days[sel] ? 'Enregistrer la modification' : 'Confirmer ma journée';
  $('#save').disabled = !d || !!saved;
  $('#t-day').textContent = saved ? 'Cette journée' : 'Cette journée (pas encore enregistrée)';
  $('#t-week').textContent = saved || !d ? 'La semaine' : 'La semaine, avec cette journée';
  $('#live-day').innerHTML = money(day.basePaid, day.baseAll, day.paid, day.worked);
  $('#live-week').innerHTML = supPills(t) + money(t.basePaid, t.baseAll, t.paid, t.worked);
}
function touched() { dirty = true; preview(); }

/* ---------- Heures ---------- */
function vDays() {
  const plan = sched(), months = {};
  for (const d of list().reverse()) (months[d.date.slice(0, 7)] ||= []).push(d);
  const cards = Object.keys(months).map(m => `<div class="card"><h2>${mlabel(m)}</h2>${months[m].map(d => {
    const s = C.split(d, plan, J.cfg);
    const tags = (s.unpaid ? `<span class="pill no">${dur(s.unpaid)} sup non payé</span> ` : '') + (s.extra - s.unpaid ? `<span class="pill ok">${dur(s.extra - s.unpaid)} sup payé</span>` : '');
    return `<div class="item">${shiftRow(d.date, plan)}<div class="mut" style="margin:4px 0 0 54px">base ${dur(d.base ?? C.base(d.date, plan, J.cfg))}</div>${tags ? `<div style="margin-left:54px">${tags}</div>` : ''}</div>`;
  }).join('')}</div>`).join('');
  return `<h1>Mes heures</h1>${cards || '<div class="card empty">Aucune journée saisie.<br>Enregistrez la première depuis l’onglet Journée.</div>'}`;
}

/* ---------- Planning ---------- */
function vPlan() {
  const start = C.monday(psel), c = J.cfg, plan = sched();
  const model = J.rota.on && J.rota.n > 1 && c.from && start >= C.monday(c.from) && (!c.to || start <= c.to) ? `<p class="mut" style="text-align:center">Semaine type ${C.rotaIndex(start, c, J.rota) + 1}</p>` : '';
  const rows = LETTERS.map((_, i) => {
    const date = C.addDays(start, i), p = plan[date] || {};
    const flex = c.to && c.flex && date > c.to && date <= c.flex ? ' <span class="pill">souplesse</span>' : '';
    return `<div class="item" data-plan="${date}"><div class="head"><b>${dlabel(date)}${flex}</b><label><input type="checkbox" data-f="off" ${p.off ? 'checked' : ''}>Repos</label></div>
      <div class="row" style="margin-top:6px"><label>Début<input type="time" data-f="s" value="${p.s || ''}" ${p.off ? 'disabled' : ''}></label><label>Fin<input type="time" data-f="e" value="${p.e || ''}" ${p.off ? 'disabled' : ''}></label></div>
      ${J.rota.on ? `<button class="small" style="margin-top:8px" data-a="usual" data-d="${date}" ${J.plan[date] ? '' : 'hidden'}>Exception · revenir à l’habituel</button>` : ''}</div>`;
  }).join('');
  return `<h2 style="margin-top:22px">Planning semaine par semaine</h2><p class="mut">${J.rota.on ? 'Pré-rempli avec vos horaires habituels. Changez un jour pour créer une exception.' : 'Pour pré-remplir automatiquement, activez les horaires habituels dans le Profil.'}</p>
    ${weekNav('pweek', start)}${model}<div class="card">${rows}</div><div class="card" id="forecast">${planForecast()}</div>`;
}
function planForecast() {
  const start = C.monday(psel);
  return forecastCard(d => C.monday(d) === start, 'Prévu cette semaine');
}

/* ---------- Bilan ---------- */
const SUMS = [['month', 'Ce mois'], ['hist', 'Historique'], ['count', 'Compteur'], ['all', 'Contrat']];
function vSum() {
  period = sub.sum === 'all' ? 'all' : 'month';
  if (sub.sum === 'hist') return vHist();
  if (sub.sum === 'count') return vCounter();
  const inside = period === 'month' ? d => d.startsWith(month) : () => true;
  const plan = sched();
  const t = C.totals(list(), plan, J.cfg, inside);
  const p = C.netParts(t.basePaid, J.cfg), a = C.netParts(t.baseAll, J.cfg);
  const weeks = t.weeks.map(w => `<tr><td>${short(w.start)}</td><td>${dur(w.worked)}</td><td>${dur(w.unpaid)}</td><td class="green">${eur(C.netParts(w.basePaid, J.cfg).total)}</td></tr>`).join('');
  const name = period === 'month' ? mlabel(month) : 'tout le contrat';
  const whole = period === 'all' && !J.cfg.to;
  return `<h1>Bilan</h1>${subnav('sum', SUMS)}
    ${period === 'month' ? `<div class="head weeknav"><button data-a="month" data-n="-1" aria-label="Mois précédent">‹</button><b>${mlabel(month)}</b><button data-a="month" data-n="1" aria-label="Mois suivant">›</button></div>` : ''}
    <div class="hero"><small>Net à toucher · ${name}</small><b>${eur(p.total)}</b><small>${dur(t.paid)} payées · ${eur(C.money(t.basePaid, J.cfg).brut)} brut</small>
      <p><span>Si tout était payé</span><strong>${eur(a.total)}</strong></p></div>
    <div class="card"><h2>Détail</h2>${supPills(t)}${money(t.basePaid, t.baseAll, t.paid, t.worked)}${t.prem > 0.005 ? `<p class="mut" style="margin-top:10px">Dont majorations (nuit, dimanche, férié) : ${eur(C.netParts(t.prem, J.cfg).total)} net</p>` : ''}</div>
    ${period === 'month' ? vFees() + vSlip(t) : ''}
    ${whole ? '' : `<div class="card">${forecastCard(inside, 'Prévu au planning', period === 'month' ? month + '-28' : J.cfg.to)}</div>`}
    <div class="card"><h2>Par semaine</h2>${weeks ? `<table><tr><th>Semaine du</th><th>Travaillé</th><th>Non payé</th><th>Net</th></tr>${weeks}</table>` : '<p class="mut">Aucune journée sur cette période.</p>'}</div>
    ${period === 'month' ? vExport() : '<div class="card"><button data-a="csv" style="width:100%">Exporter mes heures (tableur)</button></div>'}
    <p class="mut" style="margin-top:14px">Estimation : net à ${J.cfg.net} % du brut ; au-delà de ${J.cfg.week} h par semaine, +${J.cfg.maj1} % sur les ${J.cfg.tier} premières heures puis +${J.cfg.maj2} %. ${J.cfg.premOn ? 'Majorations de nuit, dimanche et férié incluses.' : 'Majorations de nuit, dimanche et férié non comptées (réglage dans le Profil).'} Acomptes non comptés. Seule la fiche de paie fait foi.</p>`;
}

/* ---------- Profil ---------- */
const field = (k, label, type) => `<label>${label}<input data-cfg="${k}" type="${type || 'number'}" ${type ? '' : 'step="any" min="0" inputmode="decimal"'} value="${esc(J.cfg[k])}"></label>`;
function weekHours(w) { return C.planMinutes({ s: w.s, e: w.e }, J.cfg.cut) * w.days.filter(Boolean).length; }
function vRota() {
  const r = J.rota, c = J.cfg;
  let html = `<div class="card"><h2>Mes horaires habituels</h2><p class="question" style="margin-top:0">Les mêmes horaires tous les jours de la semaine ?</p>
    ${seg('same', [[1, 'Oui'], [0, 'Non']], r.on ? 1 : 0)}`;
  if (!r.on) return html + '<p class="mut" style="margin-top:10px">Remplissez alors chaque jour dans l’onglet Planning.</p></div>';
  if (!c.from) return html + '<div class="alert">Indiquez la date de début du contrat ci-dessous.</div></div>';
  html += `<p class="question">Combien de semaines différentes tournent ?</p>${seg('count', [[1, 1], [2, 2], [3, 3], [4, 4]], r.n)}
    <p class="mut" style="margin-top:10px">${r.n === 1 ? 'La même semaine se répète. Si vos horaires se décalent d’une semaine à l’autre, choisissez 2, 3 ou 4.' : 'Les semaines types s’enchaînent dans l’ordre puis recommencent.'}</p></div>`;
  for (let i = 0; i < r.n; i++) {
    const w = r.weeks[i], dates = [];
    for (let d = C.monday(c.from), n = 0; n < 12 && dates.length < 3 && (!c.to || d <= c.to); d = C.addDays(d, 7), n++) if (C.rotaIndex(d, c, r) === i) dates.push(short(d));
    html += `<div class="card"><h2>${r.n === 1 ? 'Ma semaine' : `Semaine type ${i + 1}`}</h2><p class="mut">${dates.length ? `Semaine${dates.length > 1 ? 's' : ''} du ${dates.join(', ')}${!c.to || dates.length === 3 ? '…' : ''}` : 'Pas utilisée avant la fin du contrat'}</p>
      <div class="row"><label>Arrivée<input type="time" data-rota="${i}" data-f="s" value="${w.s}"></label><label>Départ<input type="time" data-rota="${i}" data-f="e" value="${w.e}"></label></div>
      <p class="mut" style="margin-top:12px">Jours travaillés</p><div class="days">${w.days.map((on, j) => `<button data-a="day" data-w="${i}" data-v="${j}" class="${on ? 'on' : ''}" aria-label="${DAYNAMES[j]}" aria-pressed="${on}">${LETTERS[j]}</button>`).join('')}</div>
      <p style="margin-top:12px"><span class="pill">Total <b id="wh-${i}">${dur(weekHours(w))}</b></span></p></div>`;
  }
  return html;
}
const SYNC_TXT = { syncing: 'Synchronisation…', idle: 'À jour', wait: 'En attente de connexion, rien n’est perdu', loading: 'Chargement…' };
/* Navigateur intégré à une autre appli (réseaux sociaux, WebView) : Google y bloque la connexion. */
const embedded = () => /FBAN|FBAV|Instagram|LinkedInApp|Snapchat|TikTok|; wv[)]| Line[/]/.test(navigator.userAgent);
/* Page de connexion à l'ouverture, tant qu'on ne s'est pas connecté ni choisi de continuer sans compte. */
const ENTRY_KEY = 'mes-heures-entree';
const gate = () => !DEMO && !localStorage.getItem(ENTRY_KEY) && !Sync.user();
const acctShown = () => gate() || (!N && tab === 'prof' && sub.prof === 'account');
const vGate = () => `<div class="welcome"><img class="logo" src="icon-180.png?v=19" alt=""><h1>Mes Heures</h1><p class="mut">Notez vos horaires le soir, voyez votre salaire et vos heures sup.</p></div>
  ${vAccount()}
  <button class="big" style="width:100%;margin-top:12px" data-a="skip">Continuer sans compte</button>
  <button class="link" style="color:var(--acc)" data-a="demo">Essayer avec un exemple</button>
  <p class="mut" style="text-align:center;margin-top:10px">Sans compte, tout reste sur votre appareil. Vous pourrez vous connecter plus tard dans Profil › Compte.</p>`;
const GBUTTON = '<button class="gbtn" data-a="google"><i aria-hidden="true">G</i>Se connecter avec Google</button>';
function vAccount() {
  if (DEMO) return `<div class="card"><h2>Compte d’essai</h2><p class="mut" style="margin-bottom:10px">Tout est inventé et reste sur cet appareil. Vos propres données n’ont pas bougé.</p><button style="width:100%" data-a="demooff">Quitter l’essai</button></div>`;
  const st = Sync.status(), u = Sync.user();
  if (st === 'off') return `<div class="card"><h2>Compte</h2><p class="mut">Connexion indisponible pour l’instant (hors ligne ?). L’appli fonctionne normalement sur cet appareil.</p></div>`;
  if (!u) return `<div class="card"><h2>Compte</h2><p class="mut" style="margin-bottom:10px">Connectez-vous avec Google pour retrouver vos heures sur tous vos appareils. Facultatif : une fois connecté, vos données sont stockées chez Google (Firebase), liées à votre compte, et vous seul y avez accès.</p>
    ${embedded() ? '<div class="alert" style="margin-bottom:10px">Vous êtes dans le navigateur intégré d’une autre appli : Google y refuse la connexion. Ouvrez ce lien dans Chrome ou Safari.</div>' : ''}${Sync.returning() ? '<p class="mut"><b>Connexion en cours…</b></p>' : GBUTTON}${acctErr ? `<p class="mut" style="margin-top:8px">Connexion impossible (${esc(acctErr)}).</p>` : ''}</div>`;
  return `<div class="card"><h2>Compte</h2><p style="margin-bottom:4px"><b>${esc(u.displayName || 'Connecté')}</b></p><p class="mut">${esc(u.email || '')}</p>
    <p class="mut" style="margin-top:8px">${SYNC_TXT[st] || ''}</p>
    <div class="row"><button data-a="signout">Se déconnecter</button></div>
    <button class="link" data-a="delacct">Supprimer mon compte et mes données en ligne</button></div>`;
}
/* ---------- Saisie simplifiée : valider, automatique, rappel ---------- */
const ENTRY = [['day', 'Chaque jour'], ['week', 'Une fois par semaine'], ['auto', 'Automatique']];
const ENTRY_TXT = {
  day: 'Vous notez vos heures le soir. Un bouton « Comme prévu » est proposé sur l’accueil quand rien ne change.',
  week: 'Vous validez votre semaine d’un coup, par exemple le dimanche : un seul bouton « Tout valider comme prévu », et vous ne corrigez que les jours qui ont changé.',
  auto: 'Chaque jour prévu au planning est noté automatiquement, aux horaires prévus. Vous ne touchez à rien, sauf les jours qui changent : modifiez-les ou notez une absence.'
};
/* Jours passés, prévus au planning mais pas saisis. */
function missDays() {
  if (!J) return [];
  const plan = sched(), t = today(), out = [];
  for (let d = [J.cfg.from || t, C.addDays(t, -45)].sort().pop(); d < t; d = C.addDays(d, 1)) if (L.dayKind(J, plan, d, t) === 'miss') out.push(d);
  return out;
}
/* Une journée « comme prévu » : horaires du planning, base du planning, rien en heures sup. */
function dayFromPlan(date, plan) {
  const p = plan[date], d = C.manual(date, p.s, p.e, J.cfg.cut);
  d.base = C.planMinutes(p, J.cfg.cut); d.unpaid = 'all'; d.mod = Date.now(); d.auto = true;
  return d;
}
function fillDays(dates, skipDeleted) {
  const plan = sched(); let n = 0;
  for (const date of dates) {
    const p = plan[date];
    if (!p || p.off || J.days[date] || J.abs[date] || (skipDeleted && J.del[date])) continue;
    J.days[date] = dayFromPlan(date, plan); n++;
  }
  if (n) save();
  return n;
}
/* Mode automatique : tout ce qui est prévu depuis « autoSince » est noté, y compris aujourd'hui une fois l'heure de fin passée. */
function autoFill() {
  if (!J || J.cfg.entry !== 'auto') return 0;
  const t = today(), plan = sched(), now = new Date().toTimeString().slice(0, 5), dates = [];
  for (let d = J.cfg.autoSince || t, i = 0; d <= t && i < 400; d = C.addDays(d, 1), i++) {
    const k = L.dayKind(J, plan, d, t), p = plan[d];
    if (k === 'miss' || (d === t && k === 'plan' && p && !p.off && p.e > p.s && now >= p.e)) dates.push(d);
  }
  return fillDays(dates, true);
}
function vTodo() {
  const miss = missDays(), e = J.cfg.entry;
  let html = '';
  if (miss.length) {
    const shown = miss.slice(-7).map(d => esc(dlabel(d, { weekday: 'short', day: 'numeric' }))).join(', ') + (miss.length > 7 ? ` et ${miss.length - 7} autres` : '');
    html += `<div class="card todo"><h2>${e === 'week' ? 'Ma semaine à valider' : 'À valider'}</h2><p class="mut" style="margin-bottom:10px">${miss.length} jour${miss.length > 1 ? 's' : ''} prévu${miss.length > 1 ? 's' : ''} sans saisie : ${shown}.</p>
      <button class="main big" style="margin-top:0" data-a="fillmiss">Tout valider comme prévu</button>
      <button class="link" data-a="goweek">Vérifier la semaine jour par jour</button></div>`;
  }
  return html;
}
const DOW_SHORT = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
function vEntry() {
  const c = J.cfg, def = c.remind || (c.entry === 'day' ? '20:00' : '18:00');
  return `<div class="card"><h2>Ma façon de saisir</h2>${seg('entry', ENTRY, c.entry)}
    <p class="mut" style="margin-top:10px">${ENTRY_TXT[c.entry] || ENTRY_TXT.day}</p>
    <h2 style="margin-top:18px">Rappel</h2>
    <div class="row" style="margin-top:0"><label>Heure du rappel<input data-cfg="remind" type="time" value="${def}"></label></div>
    ${c.entry === 'day' ? '' : `<p class="mut" style="margin-top:12px">Le jour de la semaine</p>${seg('rdow', DOW_SHORT.map((l, i) => [i, l]), c.remindDow)}`}
    <button style="width:100%;margin-top:12px" data-a="ics">Ajouter le rappel à mon agenda</button>
    <p class="mut" style="margin-top:8px">Une appli installée ne peut pas vous notifier toute seule : le rappel passe par l’agenda de votre téléphone, qui le répète ${c.entry === 'day' ? 'aux jours travaillés' : 'chaque semaine'}. Ouvrez le fichier téléchargé pour l’ajouter.</p></div>`;
}
/* Fichier agenda (.ics) avec un rappel répété. */
function icsText() {
  const c = J.cfg, [h, m] = (c.remind || (c.entry === 'day' ? '20:00' : '18:00')).split(':'), codes = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
  let set;
  if (c.entry === 'day') {
    const used = new Set();
    if (J.rota.on) J.rota.weeks.slice(0, J.rota.n).forEach(w => w.days.forEach((v, i) => v && used.add(i)));
    set = used.size ? [...used].sort() : [0, 1, 2, 3, 4, 5, 6];
  } else set = [c.remindDow];
  let start = today();
  for (let i = 0; i < 7 && !set.includes((C.parse(start).getDay() + 6) % 7); i++) start = C.addDays(start, 1);
  const rule = set.length === 7 ? 'FREQ=DAILY' : `FREQ=WEEKLY;BYDAY=${set.map(i => codes[i]).join(',')}`;
  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z', link = location.origin + location.pathname;
  const title = c.entry === 'day' ? 'Noter mes heures' : 'Valider ma semaine (Mes Heures)';
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Mes Heures//FR', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT', `UID:rappel-${J.id}@mes-heures`, `DTSTAMP:${stamp}`,
    `DTSTART:${start.replace(/-/g, '')}T${h.padStart(2, '0')}${m}00`, 'DURATION:PT15M', `RRULE:${rule}`, `SUMMARY:${title}`, `DESCRIPTION:Ouvrir Mes Heures ${link}`,
    'BEGIN:VALARM', 'TRIGGER:PT0M', 'ACTION:DISPLAY', `DESCRIPTION:${title}`, 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join(String.fromCharCode(13, 10));
}

/* ---------- Majorations (option du contrat) ---------- */
function vPrem() {
  const c = J.cfg;
  return `<h2 style="margin-top:18px">Majorations</h2><p class="question" style="margin-top:0">Votre poste a des majorations (nuit, dimanche, jour férié) ?</p>
    ${seg('prem', [[1, 'Oui'], [0, 'Non']], c.premOn ? 1 : 0)}
    ${c.premOn ? `<div class="row"><label>Nuit de<input data-cfg="nightFrom" type="time" value="${esc(c.nightFrom)}"></label><label>à<input data-cfg="nightTo" type="time" value="${esc(c.nightTo)}"></label></div>
      <div class="row">${field('nightPct', 'Nuit +%')}${field('sunPct', 'Dimanche +%')}${field('holPct', 'Férié +%')}</div>
      <p class="mut" style="margin-top:8px">Reprenez les taux de votre contrat ou de votre convention : ceux proposés sont courants, à adapter (le 1er mai est à 100 % ; ailleurs ça dépend). Si une nuit tombe un dimanche, la plus forte majoration s’applique, pas leur somme. Elles s’ajoutent à votre taux de base.</p>` : '<p class="mut" style="margin-top:10px">Laissez « Non » si votre taux horaire est le même à toute heure.</p>'}`;
}

/* ---------- Contrôle de la fiche de paie ---------- */
function vSlip(t) {
  const s = J.slips[month] || { h: '', brut: '', net: '' }, c = J.cfg;
  const inp = (k, label) => `<label>${label}<input data-slip="${k}" type="number" step="any" min="0" inputmode="decimal" value="${s[k]}"></label>`;
  const head = `<div class="card" id="slip"><h2>Ma fiche de paie · ${esc(mlabel(month))}</h2><p class="mut" style="margin-bottom:10px">Ajoutez la fiche depuis l’accueil, ou recopiez ses chiffres ici : l’appli les compare à votre contrat et à vos heures.</p>
    <div class="row" style="margin-top:0">${inp('h', 'Heures payées')}${inp('brut', 'Brut €')}${inp('net', 'Net payé €')}</div>`;
  if (s.h === '' && s.brut === '' && s.net === '') return head + '</div>';
  const chk = C.checkSlip(s, list(), c, month);
  if (chk) return head + vMonthly(s, chk) + '</div>';
  const mine = C.money(t.basePaid, c).brut, loaded = (1 + c.ifm / 100) * (1 + c.iccp / 100), out = [];
  if (s.h !== '' && t.worked) {
    const gap = Math.round(s.h * 60) - t.paid;
    if (gap <= -15) out.push(['no', `La fiche compte ${dur(-gap)} de moins que vos heures payées, soit environ ${eur(-gap / 60 * c.rate * loaded)} brut.`]);
    else if (gap >= 15) out.push(['warn', `La fiche compte ${dur(gap)} de plus que vos heures payées : peut-être des heures sup payées que vous n’aviez pas notées comme telles.`]);
    else out.push(['ok', 'Les heures de la fiche concordent avec les vôtres.']);
  }
  if (s.brut !== '' && mine > 0) {
    const diff = s.brut - mine;
    if (Math.abs(diff) / mine > 0.02) out.push([diff < 0 ? 'no' : 'warn', `Le brut de la fiche est ${diff < 0 ? 'inférieur' : 'supérieur'} de ${eur(Math.abs(diff))} à votre calcul : vérifiez le taux, les primes et les majorations.`]);
    else out.push(['ok', 'Le brut de la fiche correspond à votre calcul.']);
  }
  const pct = s.brut && s.net ? Math.round(s.net / s.brut * 1000) / 10 : 0;
  const fit = pct && Math.abs(pct - c.net) >= 0.5 ? `<button style="width:100%;margin-top:10px" data-a="slipfit" data-v="${pct}">Affiner mon net : ${fr(pct)} % du brut au lieu de ${fr(c.net)} %</button>` : '';
  return head + `<table style="margin-top:12px"><tr><th></th><th>Fiche</th><th>Mon calcul</th></tr>
    <tr><td>Heures</td><td>${s.h === '' ? '—' : dur(Math.round(s.h * 60))}</td><td>${dur(t.paid)}</td></tr>
    <tr><td>Brut</td><td>${s.brut === '' ? '—' : eur(s.brut)}</td><td>${eur(mine)}</td></tr>
    <tr><td>Net</td><td>${s.net === '' ? '—' : eur(s.net)}</td><td>${eur(C.netParts(t.basePaid, c).total)}</td></tr></table>
    ${out.map(([k, x]) => `<div class="${k === 'ok' ? 'pill ok' : 'alert'}" style="${k === 'ok' ? 'display:block;margin-top:10px;white-space:normal' : ''}">${x}</div>`).join('')}${fit}
    <p class="mut" style="margin-top:10px">Ces écarts sont des pistes, pas une preuve : seule la fiche fait foi. En cas de doute, montrez ce tableau à votre employeur.</p></div>`;
}

/* Salaire au mois : on compare le salaire au contrat, et les heures sup aux heures saisies. */
function vMonthly(s, k) {
  const out = [], line = (kind, text) => out.push([kind, text]);
  if (!k.entries) line('warn', 'Aucune heure saisie ce mois : je vérifie le salaire, pas les heures sup.');
  else if (k.over - k.slipOver >= 15) line('no', `Il manque ${dur(k.over - k.slipOver)} d’heures sup sur la fiche, soit environ ${eur(k.overPay * (1 - k.slipOver / k.over))} brut.`);
  else if (k.slipOver - k.over >= 15) line('warn', `La fiche paie ${dur(k.slipOver - k.over)} d’heures sup de plus que vos saisies.`);
  else line('ok', 'Heures sup : la fiche concorde avec vos saisies.');
  if (k.partial) line('warn', 'Premier ou dernier mois du contrat : le salaire n’est pas comparé.');
  else if (k.gap !== null && Math.abs(k.gap) > Math.max(2, k.expected * 0.01)) line(k.gap < 0 ? 'no' : 'warn', `Le brut est ${k.gap < 0 ? 'inférieur' : 'supérieur'} de ${eur(Math.abs(k.gap))} à ce que prévoit le contrat.`);
  else if (k.gap !== null) line('ok', 'Salaire brut conforme au contrat.');
  return `<table style="margin-top:12px"><tr><th></th><th>Fiche</th><th>Attendu</th></tr>
    <tr><td>Brut</td><td>${s.brut === '' ? '—' : eur(s.brut)}</td><td>${eur(k.expected)}</td></tr>
    <tr><td>Heures sup</td><td>${dur(k.slipOver)}</td><td>${k.entries ? dur(k.over) : '—'}</td></tr></table>
    ${out.map(([kind, x]) => `<div class="${kind === 'ok' ? 'pill ok' : 'alert'}" style="${kind === 'ok' ? 'display:block;margin-top:10px;white-space:normal' : ''}">${x}</div>`).join('')}
    <p class="mut" style="margin-top:10px">Ces écarts sont des pistes, pas une preuve : seule la fiche fait foi.</p>`;
}

/* ---------- Compteur d'heures ---------- */
const signed = m => (m < 0 ? '−' : '') + dur(Math.abs(m));
function vCounter() {
  const c = J.cfg, plan = sched(), ct = L.counter(J, plan, today());
  const head = `<h1>Bilan</h1>${subnav('sum', SUMS)}`;
  if (!ct) return head + '<div class="card empty">Indiquez la date de début du contrat (Profil › Contrat) pour suivre vos heures.</div>';
  let html = head + `<div class="hero"><small>Heures à récupérer</small><b>${signed(ct.balance)}</b><small>${dur(ct.extra)} en plus non payées · ${dur(ct.taken)} récupérées${ct.planned ? ` · ${dur(ct.planned)} posées à venir` : ''}</small></div>
    <div class="card"><h2>Récupérer des heures</h2><p class="mut" style="margin-bottom:10px">Les heures en plus non payées s’accumulent ici. Pour en récupérer, touchez un jour dans le calendrier, puis « Récupération » : le compteur baisse de la durée prévue ce jour-là. Période suivie : du ${esc(short(ct.start))} au ${esc(short(ct.end))}.</p>
      <button class="main big" style="margin-top:0" data-a="tab" data-t="home">Ouvrir le calendrier</button></div>
    <div class="card"><h2>Contrat annualisé</h2><p class="question" style="margin-top:0">Vos heures se comptent sur l’année ?</p>${seg('annual', [[1, 'Oui'], [0, 'Non']], c.annual ? 1 : 0)}`;
  if (c.annual) {
    html += `<div class="row">${field('annualHours', 'Heures de l’année (contrat)')}${field('annualFrom', 'Début de la période', 'date')}</div>`;
    if (ct.target) {
      const pct = Math.min(100, Math.round(ct.worked / ct.target * 100));
      html += `<div class="bar"><i style="width:${Math.max(2, pct)}%"></i></div><p style="margin-top:10px"><b>${dur(ct.worked)}</b> faites sur ${dur(ct.target)}</p>
        <p class="mut">${ct.remaining <= 0 ? `Vous avez dépassé de ${dur(-ct.remaining)} : les heures en plus sont à compter.` : ct.weeksLeft ? `Il reste ${dur(ct.remaining)} sur ${ct.weeksLeft} semaine${ct.weeksLeft > 1 ? 's' : ''}, soit ${dur(Math.round(ct.perWeek))} par semaine en moyenne.` : `Il manque ${dur(ct.remaining)} : la période est terminée.`}</p>`;
    }
    html += '<p class="mut" style="margin-top:8px">Le salaire reste calculé semaine par semaine dans l’appli : ce compteur sert de suivi.</p>';
  }
  html += '</div>';
  if (c.week > 0 && c.week < 35) {
    const weeks = L.complementary(C.totals(list(), plan, c).weeks, c).slice(-8).reverse();
    html += `<div class="card"><h2>Heures complémentaires</h2><p class="mut" style="margin-bottom:8px">Temps partiel : les heures au-delà de ${fr(c.week)} h par semaine. La limite habituelle est de 10 % du contrat, soit ${dur(Math.round(c.week * 6))} par semaine (une convention peut aller plus loin).</p>
      ${weeks.length ? weeks.map(w => `<div class="item"><div class="head"><span>Semaine du ${esc(short(w.start))}</span><span class="pill ${w.high ? 'no' : 'ok'}">${dur(w.over)}${w.high ? ' · au-dessus de la limite' : ''}</span></div></div>`).join('') : '<p class="mut">Aucune pour l’instant.</p>'}</div>`;
  }
  return html;
}

/* ---------- Frais et avantages ---------- */
const feesOn = c => c.kmDay > 0 || c.mealVal > 0 || c.panier > 0;
function vFees() {
  const c = J.cfg;
  if (!feesOn(c)) return `<div class="card"><h2>Frais et avantages</h2><p class="mut" style="margin-bottom:10px">Trajets, titres-restaurant, paniers : ajoutez-les pour voir leur total chaque mois.</p><button style="width:100%" data-a="goprof" data-s="pay">Ajouter mes frais</button></div>`;
  const f = L.fees(J, month), rows = [];
  if (c.kmDay > 0) rows.push([`Trajet : ${fr(f.km)} km × ${fr(c.kmRate)} €`, f.kmPay]);
  if (c.mealVal > 0) rows.push([`Titres-restaurant : ${f.days} × ${eur(c.mealVal)}, part employeur ${fr(c.mealShare)} %`, f.mealEmp]);
  if (c.panier > 0) rows.push([`Paniers : ${f.days} × ${eur(c.panier)}`, f.basket]);
  return `<div class="card"><h2>Frais et avantages</h2><p class="mut" style="margin-bottom:8px">${f.days} jour${f.days > 1 ? 's' : ''} travaillé${f.days > 1 ? 's' : ''} ce mois-ci.</p>
    <table>${rows.map(([a, b]) => `<tr><td>${a}</td><td>${eur(b)}</td></tr>`).join('')}<tr class="total"><td>Total du mois</td><td class="green">${eur(f.total)}</td></tr></table>
    ${c.mealVal > 0 ? `<p class="mut" style="margin-top:8px">Votre part des titres-restaurant : ${eur(f.mealOwn)}.</p>` : ''}<p class="mut">Hors salaire : non compté dans le net ci-dessus.</p></div>`;
}
const vFeesCfg = () => `<div class="card"><h2>Frais et avantages</h2><div class="row" style="margin-top:0">${field('kmDay', 'Trajet aller-retour (km par jour)')}${field('kmRate', 'Indemnité € par km')}</div>
    <div class="row">${field('mealVal', 'Titre-restaurant (valeur €)')}${field('mealShare', 'Part employeur %')}</div><div class="row">${field('panier', 'Panier repas (€ par jour)')}</div>
    <p class="mut" style="margin-top:8px">Comptés pour chaque journée travaillée et affichés dans le Bilan, avec un total par mois. Laissez 0 ce qui ne vous concerne pas.</p></div>
  <div class="card"><h2>Objectif de revenu</h2><div class="row" style="margin-top:0">${field('goal', 'Net visé par mois (€)')}</div>
    <p class="mut" style="margin-top:8px">Facultatif : l’accueil vous dit combien il manque pour l’atteindre, et combien d’heures cela représente. 0 pour ne rien afficher.</p></div>`;

/* ---------- Objectif de revenu ---------- */
function vGoal(net) {
  const c = J.cfg;
  if (!(c.goal > 0)) return '';
  const perHour = c.rate * (1 + c.ifm / 100) * (1 + c.iccp / 100) * c.net / 100;
  const hours = m => perHour > 0 ? ` (environ ${dur(Math.ceil(m / perHour * 4) * 15)} de plus)` : '';
  const current = month === today().slice(0, 7);
  const fut = current ? C.netParts(C.forecast(sched(), c, d => d.startsWith(month) && d > today()).base, c).total : 0;
  const left = c.goal - net, rest = c.goal - net - fut, pct = Math.min(100, Math.round(net / c.goal * 100));
  const msg = left <= 0 ? `Objectif atteint : ${eur(net)} sur ${eur(c.goal)}.` : `Il manque ${eur(left)} pour atteindre ${eur(c.goal)}${hours(left)}.`;
  const plan = left > 0 && current ? (rest <= 0 ? 'Avec votre planning à venir, vous y serez.' : `Avec votre planning à venir, il manquera encore ${eur(rest)}${hours(rest)}.`) : '';
  return `<div class="card goal"><div class="head"><h2 style="margin:0">Mon objectif</h2><span class="pill ${left <= 0 ? 'ok' : ''}">${pct} %</span></div><div class="bar"><i style="width:${Math.max(2, pct)}%"></i></div>
    <p style="margin-top:10px"><b>${msg}</b></p>${plan ? `<p class="mut">${plan}</p>` : ''}</div>`;
}

/* ---------- Export du mois ---------- */
function reportHtml(m) {
  const c = J.cfg, plan = sched(), days = list().filter(d => d.date.startsWith(m)), t = C.totals(list(), plan, c, d => d.startsWith(m));
  const brut = C.money(t.basePaid, c).brut, net = C.netParts(t.basePaid, c).total, f = L.fees(J, m), sl = J.slips[m];
  const rows = days.map(d => { const s = C.split(d, plan, c); return { date: d.date, a: `${clockOf(d.s)} – ${clockOf(d.e)}`, b: dur(s.worked), x: s.extra ? dur(s.extra) + (s.unpaid ? ` (dont ${dur(s.unpaid)} non payées)` : '') : '', r: d.auto ? 'Horaires prévus' : '' }; });
  for (const d of Object.keys(J.abs).filter(d => d.startsWith(m))) rows.push({ date: d, a: '', b: '', x: '', r: L.ABS[J.abs[d].k] });
  rows.sort((x, y) => x.date < y.date ? -1 : 1);
  const line = [jobName(J), C.KINDS[c.kind].label, c.client, c.place].filter(Boolean).map(esc).join(' · ');
  return `<h1>Récapitulatif d’heures de travail</h1><h2>${esc(cap(mlabel(m)))}</h2><p>${line}<br>Taux horaire brut : ${eur(c.rate)}</p>
    <table><tr><th>Date</th><th>Horaires</th><th>Durée</th><th>Heures sup</th><th>Remarque</th></tr>
    ${rows.map(r => `<tr><td>${esc(dlabel(r.date, { weekday: 'short', day: 'numeric', month: 'short' }))}</td><td>${r.a}</td><td>${r.b}</td><td>${esc(r.x)}</td><td>${esc(r.r)}</td></tr>`).join('') || '<tr><td colspan="5">Aucune journée.</td></tr>'}</table>
    <h2>Totaux</h2><table><tr><td>Heures travaillées</td><td>${dur(t.worked)}</td></tr><tr><td>Heures payées</td><td>${dur(t.paid)}</td></tr>${t.unpaid ? `<tr><td>Heures en plus non payées</td><td>${dur(t.unpaid)}</td></tr>` : ''}
    <tr><td>Salaire brut estimé</td><td>${eur(brut)}</td></tr><tr><td>Salaire net estimé</td><td>${eur(net)}</td></tr>
    ${feesOn(c) ? `<tr><td>Frais et avantages</td><td>${eur(f.total)}</td></tr>` : ''}
    ${sl && (sl.net !== '' || sl.brut !== '') ? `<tr><td>Fiche de paie : brut / net</td><td>${sl.brut === '' ? '—' : eur(sl.brut)} / ${sl.net === '' ? '—' : eur(sl.net)}</td></tr>` : ''}</table>
    <p class="small-print">Document établi par le salarié à partir de ses propres relevés (application Mes Heures), le ${esc(dlabel(today(), { day: 'numeric', month: 'long', year: 'numeric' }))}. Les montants sont des estimations : seule la fiche de paie fait foi.</p>`;
}
function vExport() {
  return `<div class="card"><h2>Exporter ce mois</h2><p class="mut" style="margin-bottom:10px">Pour un litige, un dossier de location ou un prêt.</p>
    <div class="row" style="margin-top:0"><button class="main" data-a="pdf">PDF du mois</button><button data-a="csv" data-m="${month}">Tableur du mois</button></div>
    <button class="link" style="color:var(--mut)" data-a="csv">Tableur de tout le contrat</button></div>`;
}

/* ---------- Papiers (coffre à documents) ---------- */
let docs = [], docsFor = '', dimp = null;
async function loadDocs() {
  try { docs = await Vault.list(J.id); docErr = ''; } catch { docs = []; docErr = 'Le coffre n’est pas disponible sur ce navigateur (navigation privée ?).'; }
  if (tab === 'prof' && sub.prof === 'docs' && !N) redraw();
}
let docErr = '';
const sizeOf = n => n > 1e6 ? fr(Math.round(n / 1e5) / 10) + ' Mo' : Math.max(1, Math.round(n / 1024)) + ' Ko';
/* La fiche de paie lue, à confirmer d'un seul bouton. */
function vSlipCard() {
  const f = dimp.found;
  f.month ||= today().slice(0, 7);
  const j = D.slipJob(DB.jobs, f, DB.current), empty = !f.h && !f.brut && !f.net;
  const inp = (k, label) => impField('dimp', k, label, 'number', f[k]);
  const info = [f.client && ['Employeur', esc(f.client)], f.week && ['Heures par semaine', `${fr(f.week)} h`],
    f.cpLeft !== undefined && ['Congés : acquis / pris / solde', `${fr(f.cpAcq)} / ${fr(f.cpTaken)} / ${fr(f.cpLeft)}`]].filter(Boolean);
  const where = j ? `Elle ira dans « ${esc(jobName(j))}${j.cfg.client ? ' · ' + esc(j.cfg.client) : ''} » et mettra à jour son taux et son net.` : 'Aucun de vos contrats ne correspond à cette fiche : l’appli en crée un d’après elle.';
  return `<div class="card"><h2>Vérifiez et confirmez</h2><p class="mut" style="margin-bottom:10px">${empty ? 'Je n’ai rien pu lire : remplissez à la main.' : 'Fiche de paie lue. ' + where}${dimp.ocr && !empty ? ' Document scanné : relisez bien.' : ''}</p>
    <div class="row" style="margin-top:0">${impField('dimp', 'month', 'Mois', 'month', f.month)}${inp('h', 'Heures payées')}</div>
    <div class="row">${inp('brut', 'Brut €')}${inp('net', 'Net payé €')}</div>
    <div class="row">${inp('rate', 'Taux brut €/h')}${inp('hs', 'Heures sup payées')}</div>
    ${info.length ? `<table style="margin-top:12px">${info.map(([a, b]) => `<tr><td>${a}</td><td><b>${b}</b></td></tr>`).join('')}</table>` : ''}
    <button class="main big" data-a="savedoc">Confirmer et comparer</button><button class="link" style="color:var(--mut)" data-a="dropdoc">Annuler</button></div>`;
}
/* Un contrat créé d'après une fiche de paie, quand aucun ne lui correspond. */
function jobFromSlip(f, m) {
  const week = f.week || 35;
  return D.newJob({ kind: 'other', ifm: 0, iccp: 0, cpRate: 2.5, job: f.job || '', client: f.client || '', convention: f.convention || '', from: f.entry || m + '-01',
    rate: f.rate || 0, week, dayBase: Math.round(week / 5 * 60), ...CT.majorations(week, !!f.convention) });
}
/* Range la fiche dans son contrat (créé au besoin) et met à jour le taux et le net. */
function applySlip(f, { h, brut, net }) {
  const m = f.month;
  let j = D.slipJob(DB.jobs, f, DB.current);
  if (!j) { j = jobFromSlip(f, m); DB.jobs.push(j); }
  /* Une fiche plus ancienne que d'autres déjà ajoutées ne change pas les réglages. */
  if (!Object.keys(j.slips).some(x => x > m)) {
    if (f.rate) j.cfg.rate = f.rate;
    if (f.cotis && brut > f.cotis) j.cfg.net = Math.round((brut - f.cotis) / brut * 1000) / 10;
  }
  j.slips[m] = { h, brut, net, mod: Date.now() };
  for (const k of ['hs', 'nature', 'cotis', 'rate']) if (f[k] !== undefined) j.slips[m][k] = f[k];
  j.mod = Date.now(); useJob(j.id);
  return j;
}
const vDocForm = () => `${vImport()}<button class="link" style="color:var(--mut)" data-a="pickother">Garder un autre fichier (attestation, courrier…)</button>`;
function vDocs() {
  if (docsFor !== J.id) { docsFor = J.id; loadDocs(); }
  const label = d => d.type === 'paie' ? `Fiche de paie · ${esc(cap(mlabel(d.month)))}` : d.type === 'contrat' ? 'Contrat' + (d.month ? ` · ${esc(cap(mlabel(d.month)))}` : '') : esc(d.name);
  const groups = [['paie', 'Fiches de paie'], ['contrat', 'Contrats'], ['autre', 'Autres']].map(([k, title]) => {
    const rows = docs.filter(d => d.type === k);
    return rows.length ? `<div class="card"><h2>${title}</h2>${rows.map(d => `<div class="item"><div class="head"><div><b>${label(d)}</b><div class="mut">${esc(d.name)} · ${sizeOf(d.size)}${d.net !== '' && d.net != null ? ` · net ${eur(d.net)}` : ''}</div></div>
      <div class="acts"><button class="small" data-a="opendoc" data-i="${d.id}">Ouvrir</button><button class="small" data-a="deldoc" data-i="${d.id}" aria-label="Supprimer">✕</button></div></div></div>`).join('')}</div>` : '';
  }).join('');
  return `${vDocForm()}${docErr ? `<div class="alert">${esc(docErr)}</div>` : ''}${groups || (docErr ? '' : '<div class="card empty">Aucun document pour l’instant.</div>')}
    <p class="mut" style="margin-top:12px">Les fichiers restent sur cet appareil : ils ne sont pas envoyés à votre compte. Gardez-en aussi une copie ailleurs.</p>`;
}
/* Fichier simplement gardé dans le coffre. */
async function addDoc(file) {
  if (file.size > 15e6) { docErr = 'Ce fichier dépasse 15 Mo.'; return redraw(); }
  try { await Vault.add({ jobId: J.id, type: 'autre', name: file.name.slice(0, 80), month: today().slice(0, 7) }, file); } catch { docErr = 'Enregistrement impossible (espace plein ?).'; }
  loadDocs();
}

/* ---------- Accueil : calendrier du mois ---------- */
const KIND_LABEL = { worked: 'Travaillé', rest: 'Repos', holiday: 'Férié', absence: 'Absence', maladie: 'Maladie', conge: 'Congé payé', recup: 'Récupération', plan: 'Prévu', miss: 'À saisir' };
const LEGEND = [['worked', 'Travaillé'], ['rest', 'Repos'], ['holiday', 'Férié'], ['absence', 'Absence'], ['conge', 'Congé'], ['recup', 'Récup.'], ['plan', 'Prévu'], ['miss', 'À saisir']];
const monthNav = () => `<div class="head weeknav"><button data-a="month" data-n="-1" aria-label="Mois précédent">‹</button><b>${cap(mlabel(month))}</b><button data-a="month" data-n="1" aria-label="Mois suivant">›</button></div>`;
function nextHolidays(from, n) {
  const out = [], y = +from.slice(0, 4);
  for (const date of Object.keys({ ...L.holidays(y), ...L.holidays(y + 1) }).sort()) if (date >= from && out.length < n) out.push(date);
  return out;
}
/* Le planning de la semaine : un créneau par jour, coloré selon son état. */
let pweek = 0;
function shiftRow(date, plan) {
  const t = today(), d = J.days[date], p = plan[date], kind = L.dayKind(J, plan, date, t);
  let main = KIND_LABEL[kind] || 'Hors contrat', side = '';
  if (d) { main = `${clockOf(d.s)} – ${clockOf(d.e)}`; side = dur(C.worked(d)); }
  else if ((kind === 'plan' || kind === 'miss') && p && !p.off) { main = `${p.s} – ${p.e}`; side = kind === 'miss' ? 'à confirmer' : 'prévu'; }
  return `<div class="sday${date === t ? ' today' : ''}"><span>${dlabel(date, { weekday: 'short' })}<b>${C.parse(date).getDate()}</b></span>
    <button class="shift k-${kind}" data-a="daysheet" data-d="${date}">${main}<em>${side}</em></button></div>`;
}
/* Planning : la semaine en créneaux, ou le mois en calendrier. */
let pview = 'week';
function vWeekPlan(plan) {
  const t = today(), start = C.addDays(C.monday(t), pweek * 7), dates = LETTERS.map((_, i) => C.addDays(start, i));
  const worked = dates.reduce((n, d) => n + (J.days[d] ? C.worked(J.days[d]) : 0), 0), goal = J.cfg.week * 60;
  const pending = dates.some(d => { const k = L.dayKind(J, plan, d, t); return k === 'miss' || (d === t && k === 'plan' && !J.days[d]); });
  return `${weekNav('hweek', start)}${dates.map(d => shiftRow(d, plan)).join('')}
    <div class="head wsum"><span><b>${dur(worked)}</b> notées</span><span class="mut">contrat ${dur(goal)}</span></div>
    <div class="bar"><i class="${worked > goal ? 'over' : ''}" style="width:${goal ? Math.min(100, Math.round(worked / goal * 100)) : 0}%"></i></div>
    <button class="${pending ? 'main big' : 'big'}" style="width:100%" data-a="goweek" data-w="${start}">${pending ? 'Confirmer ma semaine' : 'Voir la semaine en détail'}</button>`;
}
function vMonthPlan(plan) {
  const cells = L.monthGrid(J, plan, month, today()), cnt = L.monthCounts(cells);
  const grid = cells.map(c => {
    const d = J.days[c.date], note = d ? Math.round(C.worked(d) / 6) / 10 + ' h' : '';
    return `<button data-a="daysheet" data-d="${c.date}" class="cal k-${c.kind} ${c.in ? '' : 'out'} ${c.date === today() ? 'today' : ''}" aria-label="${dlabel(c.date)} : ${KIND_LABEL[c.kind] || 'Hors contrat'}${c.holiday ? ', ' + c.holiday : ''}"><b>${C.parse(c.date).getDate()}</b><i>${c.in ? note : ''}</i></button>`;
  }).join('');
  const pills = [cnt.worked && `<span class="pill ok">${cnt.worked} jour${cnt.worked > 1 ? 's' : ''} travaillé${cnt.worked > 1 ? 's' : ''}</span>`, cnt.miss && `<span class="pill warn">${cnt.miss} à saisir</span>`,
    (cnt.absence + cnt.maladie) && `<span class="pill no">${cnt.absence + cnt.maladie} absence${cnt.absence + cnt.maladie > 1 ? 's' : ''}</span>`, cnt.conge && `<span class="pill vio">${cnt.conge} congé${cnt.conge > 1 ? 's' : ''}</span>`].filter(Boolean).join('');
  return `${monthNav()}<div class="cal-head">${LETTERS.map(l => `<span>${l}</span>`).join('')}</div><div class="cal-grid">${grid}</div>
    <div class="legend">${LEGEND.map(([k, l]) => `<span><i class="dot k-${k}"></i>${l}</span>`).join('')}</div>
    ${pills ? `<div class="pills" style="margin:12px 0 0">${pills}</div>` : ''}`;
}
function vPlanning() {
  const plan = sched(C.addDays(today(), pweek * 7 + 7));
  return `<div class="card" data-swipe><h2>Mon planning</h2>${seg('pview', [['week', 'Semaine'], ['month', 'Mois']], pview)}
    ${pview === 'week' ? vWeekPlan(plan) : vMonthPlan(plan)}</div>`;
}

/* La journée en cours, à confirmer d'un geste. */
function nextShift(plan) {
  for (let i = 1; i <= 21; i++) {
    const d = C.addDays(today(), i), p = plan[d];
    if (p && !p.off && L.dayKind(J, plan, d, today()) === 'plan') return { d, p };
  }
  return null;
}
function vToday() {
  const t = today(), plan = sched(C.addDays(t, 21)), d = J.days[t], a = J.abs[t], p = plan[t], k = L.dayKind(J, plan, t, t), n = nextShift(plan);
  const write = label => `<button data-a="workedon" data-d="${t}">${label}</button>`;
  let kind = k, title, note, actions;
  if (d) { kind = 'worked'; title = `${clockOf(d.s)} – ${clockOf(d.e)}`; note = `✓ Journée enregistrée · ${dur(C.worked(d))}`; actions = write('Modifier'); }
  else if (a) { title = L.ABS[a.k]; note = 'Noté pour aujourd’hui'; actions = `<button data-a="daysheet" data-d="${t}">Changer</button>`; }
  else if (k === 'plan' && p && !p.off) { title = `${p.s} – ${p.e}`; note = 'Votre service du jour'; actions = `<button class="main" data-a="todayplan">Confirmer</button>${write('Autre horaire')}`; }
  else { title = k === 'holiday' ? L.holiday(t) : k === 'none' ? 'Hors contrat' : 'Repos'; note = 'Pas de service prévu'; actions = write('J’ai travaillé'); }
  return `<div class="card today-card t-${kind}"><small>Aujourd’hui</small><b>${esc(title)}</b><p class="mut">${note}</p>
    <div class="row">${actions}</div>
    ${n ? `<p class="next">Prochain service : <b>${dlabel(n.d, { weekday: 'long', day: 'numeric' })}</b>, ${n.p.s} – ${n.p.e}</p>` : ''}</div>`;
}
function vTop() {
  const u = !DEMO && Sync.user(), first = u && u.displayName ? u.displayName.trim().split(' ')[0] : '';
  return `<div class="top"><img src="icon-180.png?v=19" alt=""><div><h1>Bonjour${first ? ' ' + esc(first) : ''}</h1><p class="mut">${cap(dlabel(today(), { weekday: 'long', day: 'numeric', month: 'long' }))}</p></div></div>`;
}

/* Les horaires prévus des quatre prochaines semaines, pour l'agenda du téléphone. */
function planIcs() {
  const end = C.addDays(today(), 28), plan = sched(end), stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
  const at = (date, time) => `${date.replace(/-/g, '')}T${time.replace(':', '')}00`;
  const text = v => v.replace(/([\\,;])/g, '\\$1');
  const events = [];
  for (let d = today(); d <= end; d = C.addDays(d, 1)) {
    const p = plan[d];
    if (!p || p.off || L.dayKind(J, plan, d, today()) !== 'plan') continue;
    events.push(['BEGIN:VEVENT', `UID:${J.id}-${d}@mes-heures`, `DTSTAMP:${stamp}`, `DTSTART:${at(d, p.s)}`, `DTEND:${at(p.e <= p.s ? C.addDays(d, 1) : d, p.e)}`,
      `SUMMARY:${text('Travail · ' + jobName(J))}`, ...(J.cfg.client ? [`LOCATION:${text(J.cfg.client)}`] : []), 'END:VEVENT']);
  }
  return events.length ? ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Mes Heures//FR', ...events.flat(), 'END:VCALENDAR'].join('\r\n') + '\r\n' : '';
}

function vHome() {
  const plan = sched(), inM = d => d.startsWith(month), t = C.totals(list(), plan, J.cfg, inM);
  const net = C.netParts(t.basePaid, J.cfg).total, f = C.forecast(plan, J.cfg, inM), fnet = f.minutes ? C.netParts(f.base, J.cfg).total : 0;
  const lv = L.leave(J, today()), nh = nextHolidays(today(), 1)[0];
  return `${vTop()}${jobChip()}
    ${imp || dimp ? vImport() : ''}
    ${vToday()}
    ${DEMO ? vDemoTips() : ''}
    ${vTodo()}
    <div class="hero"><div class="head"><small>Net à toucher · ${mlabel(month)}</small><button class="small" data-a="tab" data-t="sum">Détail</button></div>
      <b>${eur(net)}</b><small>${dur(t.paid)} travaillées${t.unpaid ? ` · ${dur(t.unpaid)} sup non payées` : ''}</small>
      ${fnet ? `<div class="bar"><i style="width:${Math.min(100, Math.round(net / fnet * 100))}%"></i></div><p><span>Prévu sur le mois entier</span><strong>${eur(fnet)}</strong></p>` : ''}</div>
    ${vPlanning()}
    ${imp || dimp ? '' : '<button class="big" style="width:100%;margin-top:12px" data-a="pickpdf">Ajouter un contrat ou une fiche de paie</button>'}
    ${vGoal(net)}
    <div class="card"><div class="head"><div><small class="mut">Prochain jour férié</small><div><b>${nh ? esc(dlabel(nh, { weekday: 'long', day: 'numeric', month: 'long' })) : '—'}</b></div><div class="mut">${nh ? esc(L.holiday(nh)) : ''}</div></div>
      <button class="small" data-a="tab" data-t="leave">Congés</button></div>
      ${lv.rate > 0 ? `<p class="mut" style="margin-top:10px">Congés restants : <b>${fr(lv.left)} jour${lv.left > 1 ? 's' : ''}</b></p>` : ''}</div>
    ${planIcs() ? '<button class="big" style="width:100%;margin-top:12px" data-a="planics">Mettre mes horaires dans mon agenda</button>' : ''}
    ${installEvt ? '<button class="big" style="width:100%;margin-top:12px" data-a="install">Installer l’appli sur ce téléphone</button>' : ''}`;
}
/* La fiche d'un jour : ce que l'on peut y faire. */
function vSheet() {
  const plan = sched(sheet), k = L.dayKind(J, plan, sheet, today()), p = plan[sheet], d = J.days[sheet], h = L.holiday(sheet);
  const info = [KIND_LABEL[k] || 'Hors contrat', h, d ? `${clockOf(d.s)} – ${clockOf(d.e)}` : p && !p.off ? `${p.s} – ${p.e}` : ''].filter(Boolean).map(esc).join(' · ');
  const marked = !!J.abs[sheet];
  const b = (key, label, cls) => `<button data-a="mark" data-k="${key}" class="${cls || ''}">${label}</button>`;
  return `<button class="backdrop" data-a="closesheet" aria-label="Fermer"></button>
    <div class="panel" role="dialog" aria-label="${esc(dlabel(sheet))}"><div class="grab"></div>
      <h2 style="margin-bottom:2px">${esc(dlabel(sheet, { weekday: 'long', day: 'numeric', month: 'long' }))}</h2><p class="mut" style="margin-bottom:12px">${info}</p>
      <button class="main big" style="margin-top:0" data-a="gowrite" data-d="${sheet}">${d ? 'Voir ou modifier mes heures' : 'Saisir mes heures'}</button>
      <div class="row">${b('conge', 'Congé payé', k === 'conge' ? 'on' : '')}${b('maladie', 'Maladie', k === 'maladie' ? 'on' : '')}${b('absence', 'Absence', k === 'absence' ? 'on' : '')}${b('recup', 'Récupération', k === 'recup' ? 'on' : '')}</div>
      ${marked ? `<button class="link" style="color:var(--mut)" data-a="mark" data-k="clear">Retirer ce marquage</button>` : ''}
      <button class="link" style="color:var(--mut)" data-a="closesheet">Fermer</button></div>`;
}

/* ---------- Congés ---------- */
let ideaList = [];
function vLeave() {
  const lv = L.leave(J, today());
  const sub_ = subnav('leave', [['mine', 'Mes congés'], ['ideas', 'Idées']]);
  if (sub.leave === 'ideas') return `<h1>Congés</h1>${sub_}${vIdeas(lv)}`;
  const t = C.totals(list(), sched(), J.cfg, () => true), ind = C.netParts(t.basePaid, J.cfg);
  const marks = Object.keys(J.abs).filter(d => J.abs[d].k === 'conge').sort().reverse();
  const hero = lv.rate > 0
    ? `<div class="hero"><small>Congés restants</small><b>${fr(lv.left)} jour${lv.left > 1 ? 's' : ''}</b><small>${fr(lv.acquired)} acquis · ${lv.taken} pris${lv.planned ? ` · ${lv.planned} déjà posés à venir` : ''}</small></div>`
    : lv.indemnity ? `<div class="hero"><small>Indemnité de congés payés (${J.cfg.iccp} %)</small><b>${eur(ind.iccp)}</b><small>déjà acquise sur vos heures, versée en fin de contrat</small></div>`
      : `<div class="hero"><small>Congés</small><b>—</b><small>Indiquez vos jours acquis par mois plus bas</small></div>`;
  return `<h1>Congés</h1>${sub_}${hero}
    <div class="card"><h2>Poser des congés</h2><div class="row" style="margin-top:0"><label>Du<input id="lv-from" type="date" value="${today()}"></label><label>Au<input id="lv-to" type="date" value="${today()}"></label></div>
      <button class="main big" data-a="addleave" style="margin-top:12px">Ajouter ces jours</button><p class="mut" style="margin-top:8px">Seuls vos jours normalement travaillés sont comptés : week-ends, repos et jours fériés sont ignorés.</p></div>
    <div class="card"><h2>Congés notés</h2>${marks.length ? marks.map(d => `<div class="item"><div class="head"><b>${esc(dlabel(d, { weekday: 'long', day: 'numeric', month: 'long' }))}</b><button class="small" data-a="unmark" data-d="${d}">Retirer</button></div></div>`).join('') : '<p class="mut">Aucun pour l’instant.</p>'}</div>
    <div class="card"><h2>Régler mes congés</h2><div class="row" style="margin-top:0">${field('cpRate', 'Jours acquis par mois')}${field('cpOpen', 'Déjà acquis au départ')}</div>
      <p class="mut" style="margin-top:8px">Un CDI ou un contrat classique donne en général 2,5 jours ouvrables par mois (30 par an). En intérim ou en CDD, les congés sont le plus souvent payés en fin de contrat : laissez 0.</p></div>`;
}
function vIdeas(lv) {
  const plan = sched(C.addDays(today(), 400));
  const on = lv.rate > 0 || !lv.indemnity;
  const small = on ? L.ideas(J, plan, today(), { maxLeave: 2, limit: 4 }) : [], big = on ? L.ideas(J, plan, today(), { maxLeave: 5, minRatio: 1.6, minTotal: 8, limit: 2 }) : [];
  ideaList = [...small, ...big];
  const card = (c, i) => `<div class="card idea"><div class="head"><div><b>${esc(dlabel(c.from, { weekday: 'short', day: 'numeric', month: 'long' }))} → ${esc(dlabel(c.to, { weekday: 'short', day: 'numeric', month: 'long' }))}</b>
      <div class="mut">${c.leave.length} jour${c.leave.length > 1 ? 's' : ''} posé${c.leave.length > 1 ? 's' : ''} · <b>${c.total} jours de repos</b></div><div class="mut">${esc(c.label)}</div></div>
      <button class="small" data-a="takeidea" data-i="${i}">Poser</button></div></div>`;
  const cards = (small.length ? '<h2 class="sect">Petites pauses</h2>' + small.map((c, i) => card(c, i)).join('') : '') + (big.length ? '<h2 class="sect">Une vraie coupure</h2>' + big.map((c, i) => card(c, small.length + i)).join('') : '');
  const hol = nextHolidays(today(), 6).map(d => `<div class="item"><div class="head"><span>${esc(dlabel(d, { weekday: 'long', day: 'numeric', month: 'long' }))}</span><span class="mut">${esc(L.holiday(d))}</span></div></div>`).join('');
  const none = lv.indemnity && !(lv.rate > 0) ? '<div class="card empty">Vos congés sont payés en fin de contrat : pas de jours à poser.<br>Les idées apparaissent dès que vous avez des jours de congé acquis (voir « Mes congés »).</div>'
    : '<div class="card empty">Pas d’idée intéressante pour le moment.</div>';
  return `<p class="mut" style="margin-top:12px">Quelques idées, sans obligation : des jours à poser autour des ponts et jours fériés pour obtenir plus de repos.</p>${cards || none}
    <div class="card"><h2>Prochains jours fériés</h2>${hol}</div>`;
}

/* ---------- Historique des mois ---------- */
function vHist() {
  const rows = L.history(J, sched()), max = Math.max(1, ...rows.map(r => r.net));
  const total = rows.reduce((a, r) => ({ net: a.net + r.net, w: a.w + r.worked }), { net: 0, w: 0 });
  const cards = rows.map(r => `<div class="card hist"><div class="head"><h2 style="margin:0">${esc(cap(mlabel(r.month)))}</h2><b class="green">${eur(r.net)}</b></div>
    <div class="bar"><i style="width:${Math.max(3, Math.round(r.net / max * 100))}%"></i></div>
    <div class="pills" style="margin:10px 0 0"><span class="pill">${dur(r.worked)} travaillées</span><span class="pill">${r.days} jour${r.days > 1 ? 's' : ''}</span>${r.extra ? `<span class="pill warn">${dur(r.extra)} sup${r.unpaid ? ` dont ${dur(r.unpaid)} non payées` : ''}</span>` : ''}
    ${r.conge ? `<span class="pill vio">${r.conge} congé${r.conge > 1 ? 's' : ''}</span>` : ''}${r.maladie ? `<span class="pill no">${r.maladie} maladie</span>` : ''}${r.recup ? `<span class="pill vio">${r.recup} récup.</span>` : ''}${r.absence ? `<span class="pill no">${r.absence} absence${r.absence > 1 ? 's' : ''}</span>` : ''}</div>
    ${r.netAll - r.net > 0.5 ? `<p class="mut" style="margin-top:8px">Si tout avait été payé : ${eur(r.netAll)}</p>` : ''}</div>`).join('');
  return `<h1>Bilan</h1>${subnav('sum', SUMS)}
    ${rows.length ? `<div class="hero"><small>Total depuis le début</small><b>${eur(total.net)}</b><small>${dur(total.w)} travaillées sur ${rows.length} mois</small></div>${cards}` : '<div class="card empty">Pas encore d’historique.<br>Il se remplit au fil de vos journées enregistrées.</div>'}`;
}

/* ---------- Lecture d'un contrat PDF ---------- */
const FOUND_LABELS = { kind: 'Type de contrat', job: 'Poste', client: 'Entreprise', agency: 'Agence', place: 'Lieu', from: 'Début', to: 'Fin', flex: 'Souplesse jusqu’au', week: 'Heures par semaine', inPct: 'Heures au-delà de 35 h', rate: 'Taux horaire brut', monthly: 'Salaire mensuel brut', ifm: 'Prime de fin de contrat', iccp: 'Congés payés', trial: 'Période d’essai', convention: 'Convention collective' };
function foundValue(k, v) {
  if (k === 'kind') return C.KINDS[v].label;
  if (['from', 'to', 'flex'].includes(k)) return dlabel(v, { day: 'numeric', month: 'long', year: 'numeric' });
  if (k === 'rate') return `${String(v).replace('.', ',')} €/h`;
  if (k === 'monthly') return eur(v);
  if (k === 'week') return `${String(v).replace('.', ',')} h`;
  if (k === 'inPct') return `payées +${v} %, comprises au salaire`;
  if (k === 'ifm' || k === 'iccp') return `${v} %`;
  return String(v);
}
/* Un contrat déjà dans l'appli qui ressemble à celui lu (même entreprise, ou mêmes dates). */
function sameJob(f) {
  const n = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const overlaps = c => (!f.from || !c.to || f.from <= c.to) && (!f.to || !c.from || f.to >= c.from);
  return DB.jobs.find(j => (f.client && n(j.cfg.client) && n(j.cfg.client) === n(f.client) && overlaps(j.cfg)) || (f.from && j.cfg.from === f.from && (!f.to || j.cfg.to === f.to))) || null;
}
const WORKDAYS = [true, true, true, true, true, false, false];
const impField = (attr, k, label, type, v) => `<label>${label}<input data-${attr}="${k}" type="${type}" ${type === 'number' ? 'step="any" min="0" inputmode="decimal"' : ''} value="${esc(v ?? '')}"></label>`;
function vImport() {
  if (dimp) return vSlipCard();
  if (!imp) return `<div class="card"><h2>Ajouter un contrat ou une fiche de paie</h2><p class="mut" style="margin-bottom:10px">PDF ou photo : l’appli reconnaît le document et remplit tout. Vous n’avez plus qu’à confirmer. La lecture se fait sur votre appareil, le fichier n’est envoyé nulle part.</p>
    <button class="main big" style="margin-top:0" data-a="pickpdf">Choisir un fichier</button></div>`;
  if (imp.busy) return `<div class="card"><h2>Lecture en cours…</h2><p class="mut">${esc(imp.msg)}</p><div class="bar" style="margin-top:12px"><i style="width:${Math.round(imp.pct * 100)}%"></i></div><p class="mut" style="margin-top:8px">Un scan peut prendre une minute la première fois.</p></div>`;
  if (imp.err) return `<div class="card"><h2>Lecture impossible</h2><p class="mut">${esc(imp.err)}</p><button data-a="dropimp" style="width:100%;margin-top:12px">Fermer</button></div>`;
  const f = imp.found, days = f.days || WORKDAYS, inp = (k, label, type) => impField('imp', k, label, type, f[k]);
  const shown = ['kind', 'job', 'client', 'rate', 'week', 'from', 'to'];
  const rows = Object.keys(FOUND_LABELS).filter(k => k in f && !shown.includes(k)).map(k => `<tr><td>${FOUND_LABELS[k]}</td><td>${esc(foundValue(k, f[k]))}</td></tr>`).join('');
  const same = sameJob(f), perks = imp.perks.map(p => `<tr><td>${esc(p.l)}</td><td>${esc(p.v)}</td></tr>`).join('');
  const missing = [!f.rate && 'le taux horaire', !f.week && 'les heures par semaine', !(f.start && f.end) && 'vos horaires habituels', !f.from && 'la date de début'].filter(Boolean);
  const lead = same
    ? `<button class="main big" data-a="applypdf" data-t="${same.id}">Confirmer et mettre à jour « ${esc(jobName(same))} »</button><button class="big" style="margin-top:8px;width:100%" data-a="applypdf" data-t="new">Confirmer comme nouveau contrat</button>`
    : `<button class="main big" data-a="applypdf" data-t="new">Confirmer ce contrat</button>${J ? `<button class="big" style="margin-top:8px;width:100%" data-a="applypdf" data-t="${J.id}">Mettre à jour « ${esc(jobName(J))} »</button>` : ''}`;
  return `<div class="card"><h2>Vérifiez et confirmez</h2>
    <p class="mut">${same ? `Ressemble à votre contrat « ${esc(jobName(same))} ».` : 'Nouveau contrat détecté.'} Tout est pré-rempli : corrigez seulement ce qui est faux.${imp.ocr ? ' Document scanné : relisez bien.' : ''}</p>
    ${missing.length ? `<div class="alert">Pas trouvé dans le document : ${missing.join(', ')}. Complétez si vous le pouvez.</div>` : ''}
    <div class="stack" style="margin-top:12px"><label>Type de contrat<select data-imp="kind">${f.kind ? '' : '<option value="">À préciser</option>'}${Object.entries(C.KINDS).map(([k, v]) => `<option value="${k}" ${f.kind === k ? 'selected' : ''}>${v.label}</option>`).join('')}</select></label>
      ${inp('job', 'Poste', 'text')}${inp('client', 'Entreprise', 'text')}</div>
    <div class="row">${inp('rate', 'Taux brut €/h', 'number')}${inp('week', 'Heures par semaine', 'number')}</div>
    <div class="row">${inp('from', 'Début', 'date')}${inp('to', 'Fin', 'date')}</div>
    <div class="row">${inp('start', 'Arrivée habituelle', 'time')}${inp('end', 'Départ habituel', 'time')}</div>
    <p class="mut" style="margin-top:10px">Jours travaillés</p><div class="days">${days.map((on, i) => `<button data-a="impday" data-v="${i}" class="${on ? 'on' : ''}" aria-label="${DAYNAMES[i]}" aria-pressed="${on}">${LETTERS[i]}</button>`).join('')}</div>
    ${rows || perks ? `<table style="margin-top:12px">${rows}${perks}</table>` : ''}${lead}<button class="link" style="color:var(--mut)" data-a="dropimp">Annuler</button></div>`;
}
/* Les réglages d'un contrat lu : seulement ce qui a été trouvé. */
function patchFromFound(f) {
  const cfg = {};
  for (const k of ['kind', 'job', 'client', 'agency', 'place', 'from', 'to', 'flex', 'rate', 'monthly', 'week', 'trial', 'convention', 'inPct', 'maj1', 'tier', 'maj2']) if (k in f) cfg[k] = f[k];
  const kind = C.KINDS[f.kind] ? f.kind : null;
  if (kind) Object.assign(cfg, { ifm: C.KINDS[kind].ifm, iccp: C.KINDS[kind].iccp, cpRate: C.KINDS[kind].cp });
  if ('ifm' in f) cfg.ifm = f.ifm;
  if ('iccp' in f) cfg.iccp = f.iccp;
  if (f.week) cfg.dayBase = Math.round(f.week / 5 * 60);
  return cfg;
}
function applyRota(job, f) {
  if (!(f.start && f.end)) return;
  job.rota.on = true; job.rota.n = 1;
  job.rota.weeks[0] = { s: f.start, e: f.end, days: (f.days || WORKDAYS).slice() };
}
const readingShown = () => !!N || tab === 'home' || (tab === 'prof' && (sub.prof === 'contract' || sub.prof === 'docs'));
/* Un seul bouton pour les contrats et les fiches de paie : l'appli reconnaît le document. */
async function readDoc(file) {
  const show = () => { if (readingShown()) redraw(); };
  dimp = null;
  if (file.size > 15e6) { imp = { err: 'Ce fichier dépasse 15 Mo.' }; return show(); }
  imp = { busy: true, msg: 'Ouverture…', pct: 0.02 }; show();
  try {
    const r = await PDFRead.read(file, (msg, pct) => { imp = { busy: true, msg, pct }; show(); });
    if (CT.isSlip(r.text)) { imp = null; dimp = { file, found: CT.slip(r.text).found, ocr: r.ocr }; }
    else {
      const p = CT.parse(r.text);
      imp = p.score ? { found: p.found, perks: p.perks, score: p.score, ocr: r.ocr, file } : { err: 'Je n’ai reconnu ni contrat ni fiche de paie dans ce fichier. Est-il bien lisible ?' };
    }
  } catch { imp = { err: 'Ce fichier ne peut pas être lu. Essayez un autre PDF, ou saisissez les informations à la main.' }; }
  show();
}

/* ---------- Profil ---------- */
const money_ = n => eur(Math.round(n * 100) / 100);
function vSummary() {
  const c = J.cfg;
  if (!(c.rate > 0)) return '';
  const monthlyBrut = C.monthly(c), real = c.rate * (1 + c.ifm / 100) * (1 + c.iccp / 100);
  const rows = [['Taux horaire brut', `${String(c.rate).replace('.', ',')} €`], ['Salaire brut mensuel (base)', money_(monthlyBrut)], ['Net mensuel estimé', money_(monthlyBrut * c.net / 100)]];
  if (c.ifm || c.iccp) rows.push([`Taux réel avec primes (+${c.ifm} % et +${c.iccp} %)`, `${real.toFixed(2).replace('.', ',')} €/h`], ['Net mensuel avec primes', money_(monthlyBrut * (1 + c.ifm / 100) * (1 + c.iccp / 100) * c.net / 100)]);
  const perks = J.perks.map((p, i) => `<tr><td>${esc(p.l)}<div class="mut">${esc(p.v)}</div></td><td><button class="small" data-a="rmperk" data-i="${i}">Retirer</button></td></tr>`).join('');
  return `<div class="card"><h2>Ce que rapporte le contrat</h2><table>${rows.map(([a, b]) => `<tr><td>${a}</td><td><b>${b}</b></td></tr>`).join('')}</table>
    <p class="mut" style="margin-top:8px">Estimation sur ${c.week} h par semaine, net à ${c.net} % du brut.</p>
    ${perks ? `<h2 style="margin-top:16px">Avantages</h2><table>${perks}</table>` : ''}</div>`;
}
function vContract() {
  const c = J.cfg;
  const jobs = DB.jobs.map(j => `<button data-a="job" data-v="${j.id}" class="${j === J ? 'on' : ''}"><span>${esc(jobName(j))}<small>${esc(jobSub(j))}</small></span><span>${j === J ? '✓' : ''}</span></button>`).join('');
  return `<div class="card"><h2>Mes contrats</h2><div class="stack jobs">${jobs}<button data-a="newjob">＋ Nouveau contrat</button></div></div>
    ${vImport()}
    <div class="card"><h2>Le travail</h2>${seg('kind', Object.entries(C.KINDS).map(([k, v]) => [k, v.label]), c.kind)}
      <div class="stack" style="margin-top:12px">${field('job', 'Poste', 'text')}${field('client', 'Entreprise', 'text')}${c.kind === 'interim' ? field('agency', 'Agence', 'text') : ''}${field('place', 'Lieu de travail', 'text')}</div>
      <div class="row">${field('from', 'Début', 'date')}${field('to', 'Fin (vide si aucune)', 'date')}</div>
      ${c.kind === 'interim' ? `<div class="row">${field('flex', 'Fin de souplesse', 'date')}</div>` : ''}
      <div class="stack" style="margin-top:12px">${field('convention', 'Convention collective', 'text')}${field('trial', 'Période d’essai', 'text')}</div>${vPrem()}</div>
    ${vSummary()}`;
}
function vHours() {
  const c = J.cfg;
  return `<div class="card"><h2>Heures</h2><div class="row" style="margin-top:0">${field('week', 'Par semaine (contrat)')}<label>Base par jour<input data-cfg="dayBase" type="time" value="${hhmm(c.dayBase)}"></label></div>
      <div class="row">${field('cut', 'Pause non payée (min/jour)')}</div>
      <p class="mut" style="margin-top:8px">Laissez 0 si la pause est comptée. La base par jour sert les jours sans planning. La pause s’applique aux journées saisies ensuite.</p></div>`;
}
function vPay() {
  const c = J.cfg;
  return `<div class="card"><h2>Rémunération</h2><div class="row" style="margin-top:0">${field('rate', 'Taux brut €/h')}${field('net', 'Net ≈ % du brut')}</div>
      <div class="row">${field('ifm', `${bonus()} %`)}${field('iccp', 'Congés payés %')}</div>
      <div class="row">${field('monthly', 'Salaire mensuel brut (indicatif)')}</div>
      <p class="mut" style="margin-top:8px">Si votre contrat donne un salaire mensuel, divisez-le par ses heures du mois (151,67 pour 35 h) pour obtenir le taux horaire. Net : environ 78 % du brut pour un non-cadre, 75 % pour un cadre.</p>
      <h2 style="margin-top:18px">Majoration des heures sup</h2>
      <div class="row" style="margin-top:0">${field('maj1', 'Premières heures +%')}${field('tier', 'Nombre d’heures')}${field('maj2', 'Ensuite +%')}</div></div>`;
}
function vAcct() {
  return `${vAccount()}
    <div class="card"><h2>Sauvegarde</h2><p class="mut" style="margin-bottom:10px">Vos données restent sur cet appareil. Sauvegardez-les de temps en temps, ou pour changer de téléphone.</p>
      <div class="row" style="margin-top:0"><button data-a="export">Sauvegarder</button><button data-a="import">Restaurer</button></div></div>
    ${DEMO ? '' : '<div class="card"><h2>Essayer</h2><p class="mut" style="margin-bottom:10px">Un compte d’exemple, à part, pour tester l’appli sans toucher à vos données.</p><button style="width:100%" data-a="demo">Essayer avec un exemple</button></div>'}
    <button class="link" data-a="deljob">Supprimer ce contrat</button>`;
}
function vProf() {
  const body = sub.prof === 'hours' ? vEntry() + vRota() + vHours() + vPlan() : sub.prof === 'pay' ? vPay() + vFeesCfg() : sub.prof === 'docs' ? vDocs() : sub.prof === 'account' ? vAcct() : vContract();
  return `<h1>Profil</h1><p class="mut">Modifications enregistrées automatiquement</p>${subnav('prof', [['contract', 'Contrat'], ['hours', 'Horaires'], ['pay', 'Paie'], ['docs', 'Papiers'], ['account', 'Compte']])}${body}`;
}

/* ---------- Nouveau contrat ---------- */
const blank = () => ({ kind: 'interim', job: '', client: '', rate: '', week: '35', from: today(), to: '' });
let N = null;
function vNew() {
  const f = (k, label, type, hint) => `<label>${label}<input data-new="${k}" type="${type}" ${type === 'number' ? 'step="any" min="0" inputmode="decimal"' : ''} placeholder="${hint || ''}" value="${esc(N[k])}"></label>`;
  return `${J ? '<h1>Nouveau contrat</h1>' : '<div class="welcome"><img class="logo" src="icon-180.png?v=19" alt=""><h1>Mes Heures</h1><p class="mut">Notez vos horaires le soir, voyez votre salaire et vos heures sup.</p></div>'}
    ${J ? '' : Sync.user() ? vAccount() : '<button class="link" style="color:var(--acc)" data-a="gate">Se connecter avec Google</button>'}
    ${vImport()}
    <div class="card"><h2>${imp ? 'Ou saisissez à la main' : 'Votre travail'}</h2>${seg('nkind', Object.entries(C.KINDS).map(([k, v]) => [k, v.label]), N.kind)}
      <div class="stack" style="margin-top:12px">${f('job', 'Poste', 'text', 'Serveur, vendeuse, préparateur…')}${f('client', 'Entreprise (facultatif)', 'text')}</div>
      <div class="row">${f('rate', 'Taux brut €/h', 'number', 'Sur votre contrat')}${f('week', 'Heures par semaine', 'number')}</div>
      <div class="row">${f('from', 'Début', 'date')}${f('to', 'Fin (facultatif)', 'date')}</div>
      <div id="n-err"></div>
      <button class="main big" data-a="create">Commencer</button>
      ${J ? '<button class="link" data-a="cancel">Annuler</button>' : ''}</div>
    ${J ? '' : '<button class="link" style="color:var(--acc)" data-a="import">J’ai déjà une sauvegarde</button>'}
    ${J || DEMO ? '' : '<button class="link" style="color:var(--acc)" data-a="demo">Essayer avec un exemple</button>'}
    <p class="mut" style="text-align:center;margin-top:10px">Sans compte, tout reste sur votre appareil.</p>`;
}

/* ---------- Compte d'essai ---------- */
let demoState = DEMO && !DB.jobs.length ? 'build' : '';
/* Les jours où l'exemple dépasse l'horaire (minutes). En novembre, la fiche n'en paie que 2 h sur 6. */
const DEMO_EXTRA = { '2026-10-07': 60, '2026-10-14': 60, '2026-10-15': 60, '2026-10-21': 60, '2026-11-04': 120, '2026-11-05': 60, '2026-11-18': 120, '2026-11-25': 60 };
const demoBar = () => '<div class="demo"><span><b>Compte d’essai</b> · données inventées</span><button class="small" data-a="demooff">Quitter</button></div>';
const vDemoTips = () => `<div class="card"><h2>Pour essayer</h2><p class="mut" style="margin-bottom:10px">Un contrat à 39 h et deux fiches de paie inventés, avec les heures déjà notées. En novembre, la fiche oublie des heures sup.</p>
  <button class="main big" style="margin-top:0" data-a="demonov">Voir la fiche de novembre</button>
  <p class="mut" style="margin-top:10px">Pour tester l’ajout vous-même : <a href="exemples/contrat.pdf" download>contrat</a> · <a href="exemples/fiche-octobre.pdf" download>fiche d’octobre</a> · <a href="exemples/fiche-novembre.pdf" download>fiche de novembre</a></p></div>`;
const vDemoWait = () => demoState === 'error'
  ? '<div class="card"><h2>Essai indisponible</h2><p class="mut">Les documents d’exemple n’ont pas pu être lus. Vérifiez votre connexion et réessayez.</p></div>'
  : '<div class="card"><h2>Préparation de l’essai…</h2><p class="mut">Lecture du contrat et des fiches d’exemple.</p></div>';
/* Construit l'exemple avec la vraie lecture des documents : ce qu'on voit est ce que fait l'appli. */
async function buildDemo() {
  try {
    const open_ = async name => { const r = await fetch(`exemples/${name}.pdf`); if (!r.ok) throw new Error(name); return new File([await r.blob()], name + '.pdf', { type: 'application/pdf' }); };
    const read = async file => (await PDFRead.read(file)).text;
    const contract = await open_('contrat'), p = CT.parse(await read(contract));
    const j = D.newJob(patchFromFound(p.found)); applyRota(j, p.found); j.perks = p.perks.slice(); j.mod = Date.now();
    DB.jobs.push(j); useJob(j.id);
    await Vault.add({ jobId: j.id, type: 'contrat', name: contract.name, month: '2026-10' }, contract).catch(() => {});
    for (const name of ['fiche-octobre', 'fiche-novembre']) {
      const file = await open_(name), f = CT.slip(await read(file)).found;
      applySlip(f, f);
      await Vault.add({ jobId: j.id, type: 'paie', name: file.name, month: f.month, h: f.h, brut: f.brut, net: f.net }, file).catch(() => {});
    }
    const plan = C.schedule(J.cfg, J.rota, J.plan, today());
    for (const date of Object.keys(plan).sort()) {
      const x = plan[date];
      if (date >= today() || x.off || L.holiday(date)) continue;
      const extra = DEMO_EXTRA[date] || 0, d = C.manual(date, x.s, hhmm(minutes(x.e) + extra), J.cfg.cut);
      d.base = C.planMinutes(x, J.cfg.cut); d.unpaid = extra ? 0 : 'all'; d.mod = Date.now();
      J.days[date] = d;
    }
    save(); demoState = ''; tab = 'home'; month = today().slice(0, 7);
  } catch { localStorage.removeItem(STORE); demoState = 'error'; }
  render();
}

/* ---------- Actions ---------- */
function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
/* Redessine sans faire remonter la page. */
function redraw() { const y = scrollY; render(); scrollTo(0, y); }
function goto(t) {
  sheet = null;
  if (t === 'home' && pview === 'week') month = today().slice(0, 7);
  if (t !== 'now') { tab = t; render(); }
  else { open(today()); if (J && J.cfg.entry === 'week') { sub.now = 'week'; render(); } }
  scrollTo(0, 0);
}
/* Note des congés sur les jours normalement travaillés entre deux dates ; une journée déjà saisie est remplacée. */
function markLeave(from, to) {
  const plan = sched(to), now = Date.now();
  for (let d = from; d <= to; d = C.addDays(d, 1)) {
    if (!L.isWorkday(plan, d, J.plan) || !L.inContract(J.cfg, d)) continue;
    if (J.days[d]) { delete J.days[d]; J.del[d] = now; }
    J.abs[d] = { k: 'conge', mod: now + 1 };
  }
  edit();
}
let acctErr = '';
/* Après une confirmation : un message, et un bouton pour revenir en arrière. */
let toastTimer = 0, undoLast = null;
function toast(msg, undo) {
  const box = $('#toast');
  undoLast = undo;
  box.innerHTML = `<span>${esc(msg)}</span><button data-a="undo">Annuler</button>`;
  box.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { box.hidden = true; undoLast = null; }, 6000);
  if (navigator.vibrate) navigator.vibrate(15);
}
function undoable(msg, run) {
  const job = J, before = JSON.parse(JSON.stringify({ d: job.days, a: job.abs }));
  run();
  const dates = [...new Set([before.d, before.a, job.days, job.abs].flatMap(Object.keys))]
    .filter(x => JSON.stringify([before.d[x], before.a[x]]) !== JSON.stringify([job.days[x], job.abs[x]]));
  if (!dates.length) return;
  toast(msg, () => {
    const now = Date.now();
    for (const x of dates) {
      delete job.days[x]; delete job.abs[x]; job.del[x] = now;
      if (before.d[x]) job.days[x] = { ...before.d[x], mod: now + 1 };
      if (before.a[x]) job.abs[x] = { ...before.a[x], mod: now + 1 };
    }
    job.mod = now; save();
    if (tab === 'now') open(sel); else redraw();
  });
}
const UNDOABLE = { todayplan: 'Journée confirmée', fillmiss: 'Jours confirmés', saveday: 'Journée enregistrée', saveweek: 'Semaine confirmée', mark: 'C’est noté', del: 'Journée supprimée' };

/* Android propose d'installer l'appli : on garde la proposition pour un bouton. */
let installEvt = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; if (tab === 'home' && !N && !demoState && !gate()) redraw(); });

/* Glisser le planning du doigt change de semaine ou de mois. */
let touch = null;
addEventListener('touchstart', e => { touch = e.target.closest('[data-swipe]') ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
addEventListener('touchend', e => {
  if (!touch) return;
  const dx = e.changedTouches[0].clientX - touch[0], dy = e.changedTouches[0].clientY - touch[1];
  touch = null;
  if (Math.abs(dx) < 60 || Math.abs(dx) < 1.5 * Math.abs(dy)) return;
  const n = dx < 0 ? 1 : -1;
  if (pview === 'week') A.hweek({ dataset: { n: n * 7 } }); else A.month({ dataset: { n } });
}, { passive: true });

const A = {
  undo: () => { const u = undoLast; $('#toast').hidden = true; undoLast = null; if (u) u(); },
  workedon: el => { extraDay = el.dataset.d; open(el.dataset.d); scrollTo(0, 0); },
  pview: el => { pview = el.dataset.v; if (pview === 'week') month = today().slice(0, 7); redraw(); },
  planics: () => download('mes-horaires.ics', planIcs(), 'text/calendar'),
  install: () => { const e = installEvt; installEvt = null; if (e) e.prompt(); redraw(); },
  signout: async () => { if (await Sync.flush() || confirm('Des modifications ne sont pas encore envoyées. Se déconnecter quand même ? Elles restent sur cet appareil.')) { localStorage.removeItem(ENTRY_KEY); Sync.signOut(); } },
  google: () => Sync.signIn(),
  demo: () => { localStorage.setItem('mes-heures-demo', '1'); localStorage.removeItem('mes-heures-essai'); location.reload(); },
  async demooff() {
    for (const j of DB.jobs) await Vault.removeJob(j.id).catch(() => {});
    localStorage.removeItem('mes-heures-demo'); localStorage.removeItem('mes-heures-essai'); location.reload();
  },
  demonov: () => { month = '2026-11'; tab = 'sum'; sub.sum = 'month'; render(); $('#slip').scrollIntoView(); },
  skip: () => { localStorage.setItem(ENTRY_KEY, 'sans'); render(); scrollTo(0, 0); },
  gate: () => { localStorage.removeItem(ENTRY_KEY); render(); scrollTo(0, 0); },
  delacct: async () => {
    if (!confirm('Supprimer votre compte et toutes vos données en ligne ? Les données de cet appareil sont conservées. Action définitive.')) return;
    try { await Sync.remove(); } catch { alert('Suppression impossible pour le moment. Déconnectez-vous, reconnectez-vous puis réessayez.'); }
  },
  tab: el => goto(el.dataset.t),
  goprof: el => { sheet = null; tab = 'prof'; sub.prof = el.dataset.s; render(); scrollTo(0, 0); },
  annual: el => { J.cfg.annual = +el.dataset.v; edit(); redraw(); },
  pdf() { $('#report').innerHTML = reportHtml(month); window.print(); },
  pickother: () => $('#doc').click(),
  dropdoc: () => { dimp = null; redraw(); },
  async savedoc() {
    const f = dimp.found, m = f.month, file = dimp.file, val = v => v >= 0 ? v : '';
    if (!/^[0-9]{4}-[0-9]{2}$/.test(m)) return;
    const h = val(f.h), brut = val(f.brut), net = val(f.net);
    if (h === '' && brut === '' && net === '') return;
    const j = applySlip(f, { h, brut, net });
    save();
    try { await Vault.add({ jobId: j.id, type: 'paie', name: file.name.slice(0, 80), month: m, h, brut, net }, file); } catch { docErr = 'Enregistrement impossible (espace plein ?).'; }
    dimp = null; docsFor = ''; N = null; month = m; tab = 'sum'; sub.sum = 'month'; render(); scrollTo(0, 0);
  },
  async opendoc(el) {
    const blob = await Vault.file(el.dataset.i); if (!blob) return;
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.target = '_blank'; a.rel = 'noopener'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 120000);
  },
  async deldoc(el) { if (confirm('Supprimer ce document de cet appareil ?')) { await Vault.remove(el.dataset.i).catch(() => {}); loadDocs(); } },
  entry(el) {
    J.cfg.entry = el.dataset.v;
    if (el.dataset.v === 'auto') { const m = today().slice(0, 7) + '-01'; J.cfg.autoSince = [J.cfg.from || m, m].sort().pop(); }
    edit(); autoFill(); redraw();
  },
  rdow: el => { J.cfg.remindDow = +el.dataset.v; edit(); redraw(); },
  prem: el => { J.cfg.premOn = +el.dataset.v; edit(); redraw(); },
  fillmiss: () => { fillDays(missDays()); redraw(); },
  todayplan: () => { fillDays([today()]); redraw(); },
  ics() { if (!J.cfg.remind) { J.cfg.remind = J.cfg.entry === 'day' ? '20:00' : '18:00'; edit(); } download('rappel-mes-heures.ics', icsText(), 'text/calendar'); },
  slipfit: el => { J.cfg.net = +el.dataset.v; edit(); redraw(); },
  sub: el => { sub[el.dataset.t] = el.dataset.v; redraw(); },
  daysheet: el => { sheet = el.dataset.d; redraw(); },
  closesheet: () => { sheet = null; redraw(); },
  gowrite: el => open(el.dataset.d),
  mark(el) {
    const d = sheet, k = el.dataset.k, now = Date.now();
    if (k === 'clear') { delete J.abs[d]; J.del[d] = now; }
    else { if (J.days[d]) { delete J.days[d]; J.del[d] = now; } J.abs[d] = { k, mod: now + 1 }; }
    sheet = null; edit(); redraw();
  },
  unmark: el => { delete J.abs[el.dataset.d]; J.del[el.dataset.d] = Date.now(); edit(); redraw(); },
  addleave() {
    const from = $('#lv-from').value, to = $('#lv-to').value;
    if (!from || !to || to < from) return;
    markLeave(from, to); redraw();
  },
  takeidea: el => { const c = ideaList[+el.dataset.i]; if (c) { markLeave(c.from, c.to); sub.leave = 'mine'; redraw(); } },
  pickpdf: () => $('#pdf').click(),
  dropimp: () => { imp = null; redraw(); },
  impday: el => { const d = (imp.found.days || WORKDAYS).slice(), i = +el.dataset.v; d[i] = !d[i]; imp.found.days = d; redraw(); },
  rmperk: el => { J.perks.splice(+el.dataset.i, 1); edit(); redraw(); },
  applypdf(el) {
    const f = imp.found, patch = patchFromFound(f);
    if (el.dataset.t === 'new') {
      const j = D.newJob(patch); applyRota(j, f); j.perks = imp.perks.slice();
      j.mod = Date.now(); DB.jobs.push(j); useJob(j.id);
    } else {
      useJob(el.dataset.t); Object.assign(J.cfg, patch); applyRota(J, f);
      if (imp.perks.length) J.perks = imp.perks.slice();
      J.mod = Date.now();
    }
    if (imp.file) Vault.add({ jobId: J.id, type: 'contrat', name: imp.file.name.slice(0, 80), month: (f.from || '').slice(0, 7) }, imp.file).then(() => { docsFor = ''; }).catch(() => {});
    save(); imp = null; N = null; month = (J.cfg.to && J.cfg.to < today() && J.cfg.from ? J.cfg.from : today()).slice(0, 7); sub.prof = 'contract'; redraw();
  },
  pick: el => { const from = tab; open(el.dataset.d); if (from !== 'now') scrollTo(0, 0); },
  week: el => open(C.addDays(sel, +el.dataset.n)),
  pweek: el => { psel = C.addDays(psel, +el.dataset.n); redraw(); },
  period: el => { period = el.dataset.v; redraw(); },
  month: el => { const d = C.parse(month + '-15'); d.setMonth(d.getMonth() + +el.dataset.n); month = C.iso(d).slice(0, 7); redraw(); },
  step(el) {
    const f = el.dataset.f, n = +el.dataset.n;
    if (f === 'f-part') { const d = draft(); part = Math.max(0, Math.min(d ? C.split(d, {}, J.cfg).extra : 0, part + n)); }
    else if (f === 'f-b') $('#f-b').value = Math.max(0, Math.min(1425, +$('#f-b').value + n));
    else $('#' + f).value = hhmm(minutes($('#' + f).value || proposed(sel)[f === 'f-s' ? 's' : 'e']) + n);
    touched();
  },
  asplanned() {
    const p = sched()[sel], planned = p && !p.off;
    const base = planned ? C.planMinutes(p, cutOf(sel)) : J.cfg.dayBase;
    const s = planned ? p.s : $('#f-s').value || '08:00';
    $('#f-s').value = s; $('#f-e').value = planned ? p.e : hhmm(minutes(s) + base + cutOf(sel)); $('#f-b').value = base;
    touched();
  },
  /* Départ = fin normale (arrivée prévue + base + pause) plus le temps choisi. */
  more(el) {
    const p = sched()[sel], start = p && !p.off ? p.s : $('#f-s').value || '08:00';
    $('#f-e').value = hhmm(minutes(start) + +$('#f-b').value + cutOf(sel) + +el.dataset.n);
    touched();
  },
  mode: el => { mode = el.dataset.v; touched(); },
  del() { J.del[sel] = Date.now(); delete J.days[sel]; edit(); open(sel); },
  saveday() {
    const d = draft(); if (!d) return;
    const now = Date.now(); d.mod = now + 1;
    if (J.abs[sel]) { delete J.abs[sel]; J.del[sel] = now; }
    J.days[sel] = d; edit(); dirty = false; redraw();
  },
  workrest: () => { extraDay = sel; redraw(); },
  hweek: el => { pweek += +el.dataset.n / 7; redraw(); },
  wk: el => { sel = C.addDays(sel, +el.dataset.n); redraw(); },
  goweek: el => { tab = 'now'; sub.now = 'week'; sel = (el && el.dataset.w) || today(); render(); scrollTo(0, 0); },
  saveweek() {
    const plan = sched(), now = Date.now();
    for (const line of document.querySelectorAll('#wform [data-wd]')) {
      const date = line.dataset.wd, k = line.querySelector('select').value, d = J.days[date], a = J.abs[date];
      const s = line.querySelector('[data-f="s"]').value, e = line.querySelector('[data-f="e"]').value;
      if (k === 'w') {
        if (!s || !e || (d && clockOf(d.s) === s && clockOf(d.e) === e)) continue;
        const n = C.manual(date, s, e, d ? d.cut : J.cfg.cut);
        if (C.worked(n) <= 0) continue;
        n.base = d && d.base != null ? d.base : C.base(date, plan, J.cfg);
        n.unpaid = d && C.split(d, plan, J.cfg).extra ? d.unpaid : 0;
        n.mod = now + 1;
        if (a) { delete J.abs[date]; J.del[date] = now; }
        J.days[date] = n;
      } else if (k === 'r') {
        if (d || a) { delete J.days[date]; delete J.abs[date]; J.del[date] = now; }
      } else if (!a || a.k !== k) {
        if (d) { delete J.days[date]; J.del[date] = now; }
        J.abs[date] = { k, mod: now + 1 };
      }
    }
    edit(); redraw();
  },
  usual: el => { delete J.plan[el.dataset.d]; edit(); redraw(); },
  same: el => { J.rota.on = el.dataset.v === '1'; edit(); redraw(); },
  count: el => { J.rota.n = +el.dataset.v; edit(); redraw(); },
  day: el => { const w = J.rota.weeks[+el.dataset.w], j = +el.dataset.v; w.days[j] = !w.days[j]; edit(); redraw(); },
  kind(el) {
    const k = el.dataset.v;
    if (k === J.cfg.kind) return;
    Object.assign(J.cfg, { kind: k, ifm: C.KINDS[k].ifm, iccp: C.KINDS[k].iccp }); edit(); redraw();
  },
  job: el => { useJob(el.dataset.v); month = today().slice(0, 7); psel = sel = today(); redraw(); },
  newjob: () => { N = blank(); render(); scrollTo(0, 0); },
  cancel: () => { N = null; render(); },
  nkind: el => { N.kind = el.dataset.v; redraw(); },
  create() {
    const rate = parseFloat(N.rate), week = parseFloat(N.week);
    const error = !(rate > 0) ? 'Indiquez votre taux horaire brut.' : !(week > 0 && week <= 60) ? 'Indiquez vos heures par semaine.' : !N.from ? 'Indiquez la date de début.' : N.to && N.to < N.from ? 'La fin est avant le début.' : '';
    if (error) { $('#n-err').innerHTML = `<div class="alert">${error}</div>`; return; }
    const j = D.newJob({ kind: N.kind, job: N.job.trim(), client: N.client.trim(), rate, week, from: N.from, to: N.to,
      ifm: C.KINDS[N.kind].ifm, iccp: C.KINDS[N.kind].iccp, dayBase: Math.round(week / 5 * 60) });
    j.mod = Date.now(); DB.jobs.push(j); useJob(j.id); save(); N = null;
    month = today().slice(0, 7); psel = today(); open(today()); scrollTo(0, 0);
  },
  deljob() {
    if (!confirm(`Supprimer « ${jobName(J)} » et toutes ses journées ? C’est définitif.`)) return;
    Vault.removeJob(J.id).catch(() => {}); docsFor = '';
    DB.gone[J.id] = Date.now(); DB.jobs = DB.jobs.filter(j => j !== J); useJob(DB.jobs[0] ? DB.jobs[0].id : ''); save();
    if (J) redraw(); else { N = blank(); render(); }
  },
  csv(el) {
    const n = v => v.toFixed(2).replace('.', ','), plan = sched();
    const m = el && el.dataset.m || '', rows = [['Date', 'Arrivée', 'Départ', 'Travaillé (h)', 'Base (h)', 'Heures sup (h)', 'Payé (h)', 'Non payé (h)', 'Remarque']];
    for (const d of list().filter(x => x.date.startsWith(m))) { const s = C.split(d, plan, J.cfg); rows.push([d.date, clockOf(d.s), clockOf(d.e), n(s.worked / 60), n((d.base ?? C.base(d.date, plan, J.cfg)) / 60), n(s.extra / 60), n(s.paid / 60), n(s.unpaid / 60), d.auto ? 'Horaires prévus' : '']); }
    for (const d of Object.keys(J.abs).filter(x => x.startsWith(m)).sort()) rows.push([d, '', '', '', '', '', '', '', L.ABS[J.abs[d].k]]);
    const header = rows.shift(); rows.sort((x, y) => x[0] < y[0] ? -1 : 1); rows.unshift(header);
    download(`heures-${m || today()}.csv`, '﻿' + rows.map(r => r.join(';')).join('\r\n'), 'text/csv');
  },
  export: () => download(`mes-heures-${today()}.json`, JSON.stringify(DB), 'application/json'),
  import: () => $('#file').click()
};
document.addEventListener('click', e => {
  const el = e.target.closest('[data-a]');
  if (!el) return;
  const msg = UNDOABLE[el.dataset.a];
  if (msg && J) undoable(msg, () => A[el.dataset.a](el)); else A[el.dataset.a](el);
});
document.addEventListener('input', e => {
  if (e.target.dataset.new) N[e.target.dataset.new] = e.target.value;
  else if (e.target.closest('#form')) touched();
});
document.addEventListener('change', async e => {
  const el = e.target, row = el.closest('[data-plan]');
  if (el.dataset.new) N[el.dataset.new] = el.value;
  else if (el.dataset.imp || el.dataset.dimp) {
    /* Les corrections sont gardées : un réaffichage ne les efface pas. */
    const k = el.dataset.imp || el.dataset.dimp, f = el.dataset.imp ? imp.found : dimp.found;
    const v = el.type === 'number' ? parseFloat(el.value) : el.value.trim();
    if (v === '' || Number.isNaN(v)) delete f[k]; else f[k] = v;
    if (el.dataset.imp && k === 'week' && f.week && 'inPct' in f) Object.assign(f, CT.majorations(f.week, /caf/i.test(f.convention || '')));
  }
  else if (el.closest('#wform')) {
    const line = el.closest('[data-wd]');
    line.querySelector('.times').hidden = line.querySelector('select').value !== 'w';
    weekTotal(true);
  }
  else if (el.closest('#form')) touched();
  else if (row) {
    const date = row.dataset.plan, q = f => row.querySelector(`[data-f="${f}"]`);
    if (el.dataset.f === 'off' && !el.checked && !(q('s').value && q('e').value)) { q('s').value = J.rota.weeks[0].s || '08:00'; q('e').value = J.rota.weeks[0].e || '15:00'; }
    if (q('off').checked) J.plan[date] = { off: true };
    else if (q('s').value && q('e').value) J.plan[date] = { s: q('s').value, e: q('e').value };
    else delete J.plan[date];
    for (const f of ['s', 'e']) q(f).disabled = q('off').checked;
    const usual = row.querySelector('[data-a="usual"]');
    if (usual) usual.hidden = !J.plan[date];
    edit(); $('#forecast').innerHTML = planForecast();
  } else if (el.dataset.rota) {
    const i = +el.dataset.rota, w = J.rota.weeks[i];
    w[el.dataset.f] = el.value; edit(); $('#wh-' + i).textContent = dur(weekHours(w));
  } else if (el.dataset.cfg) {
    const k = el.dataset.cfg;
    const v = k === 'dayBase' ? (el.value ? minutes(el.value) : NaN) : el.type === 'number' ? parseFloat(el.value) : el.value;
    if (typeof v === 'number' ? v >= 0 : el.type !== 'time' || v !== '') { J.cfg[k] = v; edit(); }
    /* Les dates changent le calendrier des semaines types : on le réaffiche. */
    if (el.type === 'date') redraw();
  } else if (el.dataset.slip) {
    const cur = J.slips[month] || { h: '', brut: '', net: '' }, n = parseFloat(el.value);
    J.slips[month] = { h: cur.h, brut: cur.brut, net: cur.net, [el.dataset.slip]: n >= 0 ? n : '', mod: Date.now() };
    edit(); redraw();
  } else if (el.id === 'doc' && el.files[0]) {
    const file = el.files[0]; el.value = ''; addDoc(file);
  } else if (el.id === 'pdf' && el.files[0]) {
    const file = el.files[0]; el.value = ''; readDoc(file);
  } else if (el.id === 'file' && el.files[0]) {
    try {
      const next = D.normalize(JSON.parse(await el.files[0].text()));
      if (!next.jobs.length) throw 0;
      if (!DB.jobs.length || confirm('Remplacer toutes les données de cet appareil par cette sauvegarde ?')) { DB = next; useJob(next.current); N = null; open(today()); }
    } catch { alert('Ce fichier n’est pas une sauvegarde de Mes Heures.'); }
    el.value = '';
  }
});

const VIEWS = { home: ['Accueil', vHome], now: ['Saisie', vNow], leave: ['Congés', vLeave], sum: ['Bilan', vSum], prof: ['Profil', vProf] };
let shownTab = '';
function render() {
  if (tab !== shownTab) { shownTab = tab; const v = $('#view'); v.classList.remove('in'); void v.offsetWidth; v.classList.add('in'); }
  if (demoState) { $('#view').innerHTML = demoBar() + vDemoWait(); $('#nav').hidden = true; $('#sheet').hidden = true; return; }
  if (!J && !N) N = blank();
  if (gate()) {
    $('#view').innerHTML = vGate(); $('#nav').hidden = true; $('#sheet').hidden = true;
    return;
  }
  $('#view').innerHTML = (DEMO ? demoBar() : '') + (N ? vNew() : VIEWS[tab][1]());
  $('#nav').hidden = !!N;
  $('#nav').innerHTML = Object.entries(VIEWS).map(([k, v]) => `<button data-a="tab" data-t="${k}" class="${k === tab ? 'on' : ''}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[k]}</svg>${v[0]}</button>`).join('');
  const box = $('#sheet');
  box.innerHTML = sheet && !N ? vSheet() : ''; box.hidden = !(sheet && !N);
  if (!N) { preview(); weekTotal(false); }
}
autoFill();
open(today()); tab = 'home'; render();
if (J) saveLocal();
if (demoState) buildDemo();
document.addEventListener('visibilitychange', () => { if (!document.hidden && autoFill() && !N && !(document.activeElement && document.activeElement.matches('input'))) redraw(); });
if (!DEMO) Sync.init({
  error: e => { acctErr = e; redraw(); },
  status: () => { if ((acctShown() || (tab === 'prof' && !N)) && !(document.activeElement && document.activeElement.matches('input'))) redraw(); },
  user: u => {
    const waiting = gate() || (!localStorage.getItem(ENTRY_KEY) && u);
    if (u) localStorage.setItem(ENTRY_KEY, 'compte');
    if (waiting || !J || (tab === 'prof' && !N)) redraw();
  },
  snapshot: () => D.normalize(DB),
  remote(r) {
    const merged = r ? D.merge(D.normalize(DB), r) : D.normalize(DB);
    if (D.stable(D.sync(merged)) !== D.stable(D.sync(DB))) {
      const first = !J;
      DB = { ...merged, current: merged.jobs.some(j => j.id === DB.current) ? DB.current : merged.current };
      J = DB.jobs.find(j => j.id === DB.current) || null; saveLocal();
      /* Première connexion sur un appareil vide : les contrats du compte arrivent, on quitte l'écran d'accueil. */
      if (first && J && N) { N = null; imp = null; tab = 'home'; month = today().slice(0, 7); render(); }
      else if (!N && !(document.activeElement && document.activeElement.matches('input'))) redraw();
    }
    return merged;
  }
});
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js');

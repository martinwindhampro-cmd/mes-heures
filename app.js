'use strict';
const KEY = 'mes-heures-v2';
const STEP = 15;
const LETTERS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const DAYNAMES = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
const ICONS = {
  now: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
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
  try { return D.normalize(JSON.parse(localStorage.getItem(KEY))); }
  catch { return D.normalize(null); }
}
function saveLocal() { localStorage.setItem(KEY, JSON.stringify(DB)); }
/* Enregistre sur l'appareil, puis dans le compte si on est connecté. */
function save() { saveLocal(); Sync.changed(); }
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
const eur = v => v.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });
const dlabel = (s, o) => C.parse(s).toLocaleDateString('fr-FR', o || { weekday: 'short', day: 'numeric', month: 'short' });
const short = s => dlabel(s, { day: 'numeric', month: 'short' });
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
let tab = 'now', sel = today(), psel = today(), period = 'month', month = today().slice(0, 7);
let mode = 'unpaid', part = 0, dirty = false;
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
  sel = date; tab = 'now'; dirty = false;
  if (J) {
    const d = J.days[date], x = d && C.split(d, sched(), J.cfg);
    mode = !x || !x.extra || x.unpaid === x.extra ? 'unpaid' : x.unpaid === 0 ? 'paid' : 'part';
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
const jobChip = () => `<button class="job" data-a="tab" data-t="prof"><i></i><span>${esc(jobName(J))}${J.cfg.client ? ' · ' + esc(J.cfg.client) : ''}</span></button>`;
function vNow() {
  const d = J.days[sel], p = sched()[sel], v = proposed(sel);
  const planned = !p ? 'Pas de planning ce jour' : p.off ? 'Repos prévu' : `Prévu ${p.s} – ${p.e}`;
  const time = (id, label, value) => `<div class="field"><span>${label}</span>${stepper(id, `${label} 15 minutes plus tôt`, `${label} 15 minutes plus tard`, `<input id="${id}" type="time" value="${value}" aria-label="${label}">`)}</div>`;
  return `${jobChip()}<h1>${dlabel(sel, { weekday: 'long', day: 'numeric', month: 'long' })}</h1><p class="mut">${planned}</p>
    ${J.cfg.rate ? '' : '<div class="alert">Indiquez votre taux horaire dans le Profil.</div>'}
    ${strip()}
    <div class="card" id="form">
      ${time('f-s', 'Arrivée', v.s)}
      ${time('f-e', 'Départ', v.e)}
      <div class="chips"><button data-a="asplanned">Comme prévu</button>${[15, 30, 45, 60].map(n => `<button data-a="more" data-n="${n}">+${n === 60 ? '1 h' : n + ' min'}</button>`).join('')}</div>
      <div class="field compact"><span>Base du jour</span>${stepper('f-b', 'Diminuer la base', 'Augmenter la base', '<output id="b-view"></output>')}<input id="f-b" type="hidden" value="${v.base}"></div>
      <div class="result" id="result"></div>
      <div id="extra"><p class="question">Ces heures sup sont-elles payées ?</p>
        <div id="modes">${seg('mode', [['unpaid', 'Non payées'], ['paid', 'Payées'], ['part', 'Une partie']], mode)}</div>
        <div class="field compact" id="part"><span>Dont payées</span>${stepper('f-part', 'Moins de minutes payées', 'Plus de minutes payées', '<output id="part-view"></output>')}</div></div>
      <button class="main big" data-a="saveday" id="save"></button>
      ${d ? '<button class="link" data-a="del">Supprimer cette journée</button>' : ''}
    </div>
    <div class="card"><h2 id="t-day"></h2><div id="live-day"></div></div>
    <div class="card"><h2 id="t-week"></h2><div id="live-week"></div></div>`;
}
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
  $('#save').textContent = saved ? 'Journée enregistrée ✓' : J.days[sel] ? 'Enregistrer la modification' : 'Enregistrer ma journée';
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
    return `<div class="item"><div class="head"><div><b>${dlabel(d.date)}</b><div class="mut">${clockOf(d.s)} – ${clockOf(d.e)} · ${dur(s.worked)} (base ${dur(d.base ?? C.base(d.date, plan, J.cfg))})</div>${tags}</div>
      <button class="small" data-a="pick" data-d="${d.date}">Modifier</button></div></div>`;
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
  return `<h1>Planning</h1><p class="mut">${J.rota.on ? 'Pré-rempli avec vos horaires habituels. Changez un jour pour créer une exception.' : 'Pour pré-remplir automatiquement, activez les horaires habituels dans le Profil.'}</p>
    ${weekNav('pweek', start)}${model}<div class="card">${rows}</div><div class="card" id="forecast">${planForecast()}</div>`;
}
function planForecast() {
  const start = C.monday(psel);
  return forecastCard(d => C.monday(d) === start, 'Prévu cette semaine');
}

/* ---------- Bilan ---------- */
function vSum() {
  const inside = period === 'month' ? d => d.startsWith(month) : () => true;
  const plan = sched();
  const t = C.totals(list(), plan, J.cfg, inside);
  const p = C.netParts(t.basePaid, J.cfg), a = C.netParts(t.baseAll, J.cfg);
  const weeks = t.weeks.map(w => `<tr><td>${short(w.start)}</td><td>${dur(w.worked)}</td><td>${dur(w.unpaid)}</td><td class="green">${eur(C.netParts(w.basePaid, J.cfg).total)}</td></tr>`).join('');
  const name = period === 'month' ? mlabel(month) : 'tout le contrat';
  const whole = period === 'all' && !J.cfg.to;
  return `<h1>Bilan</h1><div style="margin-top:12px">${seg('period', [['month', 'Par mois'], ['all', 'Tout le contrat']], period)}</div>
    ${period === 'month' ? `<div class="head weeknav"><button data-a="month" data-n="-1" aria-label="Mois précédent">‹</button><b>${mlabel(month)}</b><button data-a="month" data-n="1" aria-label="Mois suivant">›</button></div>` : ''}
    <div class="hero"><small>Net à toucher · ${name}</small><b>${eur(p.total)}</b><small>${dur(t.paid)} payées · ${eur(C.money(t.basePaid, J.cfg).brut)} brut</small>
      <p><span>Si tout était payé</span><strong>${eur(a.total)}</strong></p></div>
    <div class="card"><h2>Détail</h2>${supPills(t)}${money(t.basePaid, t.baseAll, t.paid, t.worked)}</div>
    ${whole ? '' : `<div class="card">${forecastCard(inside, 'Prévu au planning', period === 'month' ? month + '-28' : J.cfg.to)}</div>`}
    <div class="card"><h2>Par semaine</h2>${weeks ? `<table><tr><th>Semaine du</th><th>Travaillé</th><th>Non payé</th><th>Net</th></tr>${weeks}</table>` : '<p class="mut">Aucune journée sur cette période.</p>'}</div>
    <div class="card"><button data-a="csv" style="width:100%">Exporter mes heures (Excel)</button></div>
    <p class="mut" style="margin-top:14px">Estimation : net à ${J.cfg.net} % du brut ; au-delà de ${J.cfg.week} h par semaine, +${J.cfg.maj1} % sur les ${J.cfg.tier} premières heures puis +${J.cfg.maj2} %. Dimanches, nuits, jours fériés et acomptes non comptés. Seule la fiche de paie fait foi.</p>`;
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
function vAccount() {
  const st = Sync.status(), u = Sync.user();
  if (st === 'off') return `<div class="card"><h2>Compte</h2><p class="mut">Connexion indisponible pour l’instant (hors ligne ?). L’appli fonctionne normalement sur cet appareil.</p></div>`;
  if (!u) return `<div class="card"><h2>Compte</h2><p class="mut" style="margin-bottom:10px">Connectez-vous avec Google pour retrouver vos heures sur tous vos appareils. Facultatif : une fois connecté, vos données sont stockées chez Google (Firebase), liées à votre compte, et vous seul y avez accès.</p>
    <div id="gbtn" style="min-height:44px"></div>${acctErr ? `<p class="mut" style="margin-top:8px">Connexion impossible (${esc(acctErr)}).</p>` : ''}</div>`;
  return `<div class="card"><h2>Compte</h2><p style="margin-bottom:4px"><b>${esc(u.displayName || 'Connecté')}</b></p><p class="mut">${esc(u.email || '')}</p>
    <p class="mut" style="margin-top:8px">${SYNC_TXT[st] || ''}</p>
    <div class="row"><button data-a="signout">Se déconnecter</button></div>
    <button class="link" data-a="delacct">Supprimer mon compte et mes données en ligne</button></div>`;
}
function vProf() {
  const c = J.cfg;
  const jobs = DB.jobs.map(j => `<button data-a="job" data-v="${j.id}" class="${j === J ? 'on' : ''}"><span>${esc(jobName(j))}<small>${esc(jobSub(j))}</small></span><span>${j === J ? '✓' : ''}</span></button>`).join('');
  return `<h1>Profil</h1><p class="mut">Modifications enregistrées automatiquement</p>
    <div class="card"><h2>Mes contrats</h2><div class="stack jobs">${jobs}<button data-a="newjob">＋ Nouveau contrat</button></div></div>
    ${vRota()}
    <div class="card"><h2>Le travail</h2>${seg('kind', Object.entries(C.KINDS).map(([k, v]) => [k, v.label]), c.kind)}
      <div class="stack" style="margin-top:12px">${field('job', 'Poste', 'text')}${field('client', 'Entreprise', 'text')}${c.kind === 'interim' ? field('agency', 'Agence', 'text') : ''}</div>
      <div class="row">${field('from', 'Début', 'date')}${field('to', 'Fin (vide si aucune)', 'date')}</div>
      ${c.kind === 'interim' ? `<div class="row">${field('flex', 'Fin de souplesse', 'date')}</div>` : ''}</div>
    <div class="card"><h2>Heures</h2><div class="row" style="margin-top:0">${field('week', 'Par semaine (contrat)')}<label>Base par jour<input data-cfg="dayBase" type="time" value="${hhmm(c.dayBase)}"></label></div>
      <div class="row">${field('cut', 'Pause non payée (min/jour)')}</div>
      <p class="mut" style="margin-top:8px">Laissez 0 si la pause est comptée. La base par jour sert les jours sans planning. La pause s’applique aux journées saisies ensuite.</p></div>
    <div class="card"><h2>Rémunération</h2><div class="row" style="margin-top:0">${field('rate', 'Taux brut €/h')}${field('net', 'Net ≈ % du brut')}</div>
      <div class="row">${field('ifm', `${bonus()} %`)}${field('iccp', 'Congés payés %')}</div>
      <p class="mut" style="margin-top:8px">Salaire mensuel : divisez le brut par le nombre d’heures du mois (151,67 pour 35 h). Net : environ 78 % du brut pour un non-cadre, 75 % pour un cadre.</p>
      <h2 style="margin-top:18px">Majoration des heures sup</h2>
      <div class="row" style="margin-top:0">${field('maj1', 'Premières heures +%')}${field('tier', 'Nombre d’heures')}${field('maj2', 'Ensuite +%')}</div></div>
    ${vAccount()}
    <div class="card"><h2>Sauvegarde</h2><p class="mut" style="margin-bottom:10px">Vos données restent sur cet appareil. Sauvegardez-les de temps en temps, ou pour changer de téléphone.</p>
      <div class="row" style="margin-top:0"><button data-a="export">Sauvegarder</button><button data-a="import">Restaurer</button></div></div>
    <button class="link" data-a="deljob">Supprimer ce contrat</button>`;
}

/* ---------- Nouveau contrat ---------- */
const blank = () => ({ kind: 'interim', job: '', client: '', rate: '', week: '35', from: today(), to: '' });
let N = null;
function vNew() {
  const f = (k, label, type, hint) => `<label>${label}<input data-new="${k}" type="${type}" ${type === 'number' ? 'step="any" min="0" inputmode="decimal"' : ''} placeholder="${hint || ''}" value="${esc(N[k])}"></label>`;
  return `${J ? '<h1>Nouveau contrat</h1>' : '<div class="welcome"><img class="logo" src="icon-180.png" alt=""><h1>Mes Heures</h1><p class="mut">Notez vos horaires le soir, voyez votre salaire et vos heures sup.</p></div>'}
    <div class="card"><h2>Votre travail</h2>${seg('nkind', Object.entries(C.KINDS).map(([k, v]) => [k, v.label]), N.kind)}
      <div class="stack" style="margin-top:12px">${f('job', 'Poste', 'text', 'Serveur, vendeuse, préparateur…')}${f('client', 'Entreprise (facultatif)', 'text')}</div>
      <div class="row">${f('rate', 'Taux brut €/h', 'number', 'Sur votre contrat')}${f('week', 'Heures par semaine', 'number')}</div>
      <div class="row">${f('from', 'Début', 'date')}${f('to', 'Fin (facultatif)', 'date')}</div>
      <div id="n-err"></div>
      <button class="main big" data-a="create">Commencer</button>
      ${J ? '<button class="link" data-a="cancel">Annuler</button>' : ''}</div>
    ${J ? '' : '<button class="link" style="color:var(--acc)" data-a="import">J’ai déjà une sauvegarde</button>'}
    <p class="mut" style="text-align:center;margin-top:10px">Aucun compte : tout reste sur votre appareil.</p>`;
}

/* ---------- Actions ---------- */
function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
/* Redessine sans faire remonter la page. */
function redraw() { const y = scrollY; render(); scrollTo(0, y); }
function goto(t) { if (t === 'now') open(today()); else { tab = t; render(); } scrollTo(0, 0); }
let acctErr = '';
const A = {
  signout: async () => { if (await Sync.flush() || confirm('Des modifications ne sont pas encore envoyées. Se déconnecter quand même ? Elles restent sur cet appareil.')) Sync.signOut(); },
  delacct: async () => {
    if (!confirm('Supprimer votre compte et toutes vos données en ligne ? Les données de cet appareil sont conservées. Action définitive.')) return;
    try { await Sync.remove(); } catch { alert('Suppression impossible pour le moment. Déconnectez-vous, reconnectez-vous puis réessayez.'); }
  },
  tab: el => goto(el.dataset.t),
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
  del() { if (confirm('Supprimer cette journée ?')) { J.del[sel] = Date.now(); delete J.days[sel]; edit(); open(sel); } },
  saveday() { const d = draft(); if (!d) return; d.mod = Date.now(); J.days[sel] = d; edit(); dirty = false; redraw(); },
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
    DB.gone[J.id] = Date.now(); DB.jobs = DB.jobs.filter(j => j !== J); useJob(DB.jobs[0] ? DB.jobs[0].id : ''); save();
    if (J) redraw(); else { N = blank(); render(); }
  },
  csv() {
    const n = v => v.toFixed(2).replace('.', ','), plan = sched();
    const rows = [['Date', 'Arrivée', 'Départ', 'Travaillé (h)', 'Base (h)', 'Heures sup (h)', 'Payé (h)', 'Non payé (h)']];
    for (const d of list()) { const s = C.split(d, plan, J.cfg); rows.push([d.date, clockOf(d.s), clockOf(d.e), n(s.worked / 60), n((d.base ?? C.base(d.date, plan, J.cfg)) / 60), n(s.extra / 60), n(s.paid / 60), n(s.unpaid / 60)]); }
    download(`heures-${today()}.csv`, '﻿' + rows.map(r => r.join(';')).join('\r\n'), 'text/csv');
  },
  export: () => download(`mes-heures-${today()}.json`, JSON.stringify(DB), 'application/json'),
  import: () => $('#file').click()
};
document.addEventListener('click', e => { const el = e.target.closest('[data-a]'); if (el) A[el.dataset.a](el); });
document.addEventListener('input', e => {
  if (e.target.dataset.new) N[e.target.dataset.new] = e.target.value;
  else if (e.target.closest('#form')) touched();
});
document.addEventListener('change', async e => {
  const el = e.target, row = el.closest('[data-plan]');
  if (el.dataset.new) N[el.dataset.new] = el.value;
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
    if (typeof v === 'number' ? v >= 0 : el.type !== 'time') { J.cfg[k] = v; edit(); }
    /* Les dates changent le calendrier des semaines types : on le réaffiche. */
    if (el.type === 'date') redraw();
  } else if (el.id === 'file' && el.files[0]) {
    try {
      const next = D.normalize(JSON.parse(await el.files[0].text()));
      if (!next.jobs.length) throw 0;
      if (!DB.jobs.length || confirm('Remplacer toutes les données de cet appareil par cette sauvegarde ?')) { DB = next; useJob(next.current); N = null; open(today()); }
    } catch { alert('Ce fichier n’est pas une sauvegarde de Mes Heures.'); }
    el.value = '';
  }
});

const VIEWS = { now: ['Journée', vNow], days: ['Heures', vDays], plan: ['Planning', vPlan], sum: ['Bilan', vSum], prof: ['Profil', vProf] };
function render() {
  if (!J && !N) N = blank();
  $('#view').innerHTML = N ? vNew() : VIEWS[tab][1]();
  $('#nav').hidden = !!N;
  $('#nav').innerHTML = Object.entries(VIEWS).map(([k, v]) => `<button data-a="tab" data-t="${k}" class="${k === tab ? 'on' : ''}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[k]}</svg>${v[0]}</button>`).join('');
  if (!N) preview();
  if (tab === 'prof' && !N) Sync.button($('#gbtn'));
}
open(today());
if (J) saveLocal();
Sync.init({
  gsi: () => { if (tab === 'prof' && !N) Sync.button($('#gbtn')); },
  error: e => { acctErr = e; redraw(); },
  status: () => { if (tab === 'prof' && !N && !(document.activeElement && document.activeElement.matches('input'))) redraw(); },
  user: () => { if (tab === 'prof' && !N) redraw(); },
  snapshot: () => D.normalize(DB),
  remote(r) {
    const merged = r ? D.merge(D.normalize(DB), r) : D.normalize(DB);
    if (D.stable(D.sync(merged)) !== D.stable(D.sync(DB))) {
      DB = { ...merged, current: merged.jobs.some(j => j.id === DB.current) ? DB.current : merged.current };
      J = DB.jobs.find(j => j.id === DB.current) || null; saveLocal();
      if (!N && !(document.activeElement && document.activeElement.matches('input'))) redraw();
    }
    return merged;
  }
});
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js');

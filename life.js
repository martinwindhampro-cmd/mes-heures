/* Calendrier, jours fériés, congés, historique et idées de congés. Fonctions pures, testées dans test.js.
   Une « date » est une chaîne AAAA-MM-JJ ; un « plan » est le planning produit par C.schedule. */
(function (root) {
  const C = typeof module !== 'undefined' ? require('./calc.js') : root.C;

  /* ---------- Jours fériés (France métropolitaine) ---------- */
  function easter(y) {
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
    const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
    return `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }
  const cache = {};
  function holidays(y) {
    if (cache[y]) return cache[y];
    const p = easter(y), f = (m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    return (cache[y] = {
      [f(1, 1)]: 'Jour de l’An', [C.addDays(p, 1)]: 'Lundi de Pâques', [f(5, 1)]: 'Fête du Travail', [f(5, 8)]: 'Victoire 1945',
      [C.addDays(p, 39)]: 'Ascension', [C.addDays(p, 50)]: 'Lundi de Pentecôte', [f(7, 14)]: 'Fête nationale',
      [f(8, 15)]: 'Assomption', [f(11, 1)]: 'Toussaint', [f(11, 11)]: 'Armistice', [f(12, 25)]: 'Noël'
    });
  }
  const holiday = date => holidays(+date.slice(0, 4))[date] || null;
  const dow = date => (C.parse(date).getDay() + 6) % 7; // lundi = 0
  C.holidayFn = holiday;   // les majorations de calc.js en ont besoin

  /* ---------- Types de jour ---------- */
  /* Absences que l'on peut noter à la main. */
  const ABS = { conge: 'Congé payé', maladie: 'Maladie', absence: 'Absence', recup: 'Récupération' };

  /* Le contrat couvre-t-il cette date ? (la souplesse d'une mission n'est pas comptée) */
  const inContract = (cfg, date) => (!cfg.from || date >= cfg.from) && (!cfg.to || date <= cfg.to);

  /* Un jour est-il normalement travaillé ? Planning d'abord, sinon du lundi au vendredi hors jour férié. */
  function isWorkday(plan, date, manual) {
    if (manual && manual[date]) return !manual[date].off;        // exception saisie à la main : elle prime
    if (holiday(date)) return false;
    const p = plan[date];
    return p ? !p.off : dow(date) < 5;
  }

  /* kind : worked, miss (travail prévu non saisi), plan (travail à venir), rest, holiday, conge, maladie, absence, none */
  function dayKind(job, plan, date, today) {
    const a = job.abs && job.abs[date];
    if (a) return a.k;
    if (job.days[date]) return 'worked';
    if (!inContract(job.cfg, date)) return 'none';
    if (!isWorkday(plan, date, job.plan)) return holiday(date) && !(job.plan && job.plan[date]) ? 'holiday' : 'rest';
    return plan[date] ? (date >= today ? 'plan' : 'miss') : 'rest';
  }

  function monthGrid(job, plan, month, today) {
    const first = month + '-01', start = C.monday(first), cells = [];
    for (let i = 0; i < 42; i++) {
      const date = C.addDays(start, i);
      if (i >= 35 && date.slice(0, 7) !== month) break;
      cells.push({ date, in: date.slice(0, 7) === month, kind: dayKind(job, plan, date, today), holiday: holiday(date) });
    }
    return cells;
  }

  function monthCounts(cells) {
    const n = { worked: 0, miss: 0, plan: 0, rest: 0, holiday: 0, conge: 0, maladie: 0, absence: 0, recup: 0, none: 0 };
    for (const c of cells) if (c.in) n[c.kind]++;
    return n;
  }

  /* ---------- Congés payés ---------- */
  /* Mois écoulés depuis le début du contrat (fraction), jusqu'à la fin ou à la date donnée. */
  function monthsSince(cfg, date) {
    if (!cfg.from) return 0;
    const end = cfg.to && cfg.to < date ? cfg.to : date;
    if (end < cfg.from) return 0;
    return Math.round((C.parse(end) - C.parse(cfg.from)) / 864e5 + 1) / 30.4375;
  }
  /* Jours acquis (par demi-journée entière), pris et restants. Un intérim ou un CDD sans régime de congés reçoit une indemnité en fin de contrat. */
  function leave(job, today) {
    const cfg = job.cfg, rate = cfg.cpRate || 0;
    const taken = [], planned = [];
    for (const d in job.abs || {}) if (job.abs[d].k === 'conge') (d <= today ? taken : planned).push(d);
    const acquired = Math.floor(((cfg.cpOpen || 0) + rate * monthsSince(cfg, today)) * 2) / 2;
    return { rate, acquired, taken: taken.length, planned: planned.length, left: Math.max(0, acquired - taken.length), indemnity: !rate && cfg.iccp > 0, open: cfg.cpOpen || 0 };
  }

  /* ---------- Historique ---------- */
  function history(job, plan) {
    const cfg = job.cfg, months = new Set();
    for (const d in job.days) months.add(d.slice(0, 7));
    for (const d in job.abs || {}) months.add(d.slice(0, 7));
    const all = Object.values(job.days).sort((a, b) => a.date < b.date ? -1 : 1);
    return [...months].sort().reverse().map(m => {
      const inside = d => d.startsWith(m), t = C.totals(all, plan, cfg, inside);
      const count = k => Object.keys(job.abs || {}).filter(d => inside(d) && job.abs[d].k === k).length;
      return {
        month: m, days: all.filter(d => inside(d.date)).length, worked: t.worked, extra: t.extra, unpaid: t.unpaid,
        net: C.netParts(t.basePaid, cfg).total, netAll: C.netParts(t.baseAll, cfg).total,
        conge: count('conge'), maladie: count('maladie'), absence: count('absence'), recup: count('recup')
      };
    });
  }

  /* ---------- Compteur d'heures (annualisation, heures à récupérer) ---------- */
  const nextYear = date => { const d = C.parse(date); d.setFullYear(d.getFullYear() + 1); return C.addDays(C.iso(d), -1); };
  /* Période suivie : un an depuis annualFrom (ou le début du contrat), au plus jusqu'à la fin du contrat.
     Heures à récupérer = heures en plus non payées − journées de récupération prises. */
  function counter(job, plan, today) {
    const cfg = job.cfg, start = cfg.annualFrom || cfg.from;
    if (!start) return null;
    const yearEnd = nextYear(start), end = cfg.to && cfg.to < yearEnd ? cfg.to : yearEnd;
    let worked = 0, extra = 0, taken = 0, planned = 0;
    for (const d in job.days) if (d >= start && d <= end) { const s = C.split(job.days[d], plan, cfg); worked += s.worked; extra += s.unpaid; }
    for (const d in job.abs || {}) if (job.abs[d].k === 'recup' && d >= start && d <= end) {
      const m = plan[d] && !plan[d].off ? C.planMinutes(plan[d], cfg.cut) : cfg.dayBase;
      if (d <= today) taken += m; else planned += m;
    }
    const target = (cfg.annualHours || 0) * 60, from = today > start ? today : start;
    const weeksLeft = end > from ? Math.ceil((C.parse(end) - C.parse(from)) / 864e5 / 7) : 0;
    return { start, end, worked, extra, taken, planned, balance: extra - taken, target, remaining: target - worked, weeksLeft, perWeek: target && weeksLeft ? (target - worked) / weeksLeft : null };
  }
  /* Temps partiel : heures complémentaires de chaque semaine (au-delà du contrat) et limite légale habituelle de 10 %. */
  function complementary(weeks, cfg) {
    const base = cfg.week * 60, limit = Math.round(base * 0.1);
    return weeks.map(w => ({ start: w.start, over: Math.max(0, w.worked - base), limit, high: w.worked - base > limit })).filter(w => w.over > 0);
  }

  /* ---------- Frais et avantages du mois ---------- */
  function fees(job, month) {
    const c = job.cfg, n = Object.keys(job.days).filter(d => d.startsWith(month) && C.worked(job.days[d]) > 0).length;
    const km = (c.kmDay || 0) * n, kmPay = km * (c.kmRate || 0), meals = (c.mealVal || 0) * n, mealEmp = meals * (c.mealShare || 0) / 100, basket = (c.panier || 0) * n;
    return { days: n, km, kmPay, meals, mealEmp, mealOwn: meals - mealEmp, basket, total: kmPay + mealEmp + basket };
  }

  /* ---------- Idées de congés ---------- */
  const DAYS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
  /* Pour chaque suite de 1 à 5 jours de congé, mesure la période de repos obtenue (week-ends et jours fériés compris).
     Ne garde que les plus rentables, sans chevauchement, à venir. */
  function ideas(job, plan, today, opts) {
    opts = opts || {};
    const minTotal = opts.minTotal || 4, maxLeave = opts.maxLeave || 5, horizon = opts.days || 365, minRatio = opts.minRatio || 2, limit = opts.limit || 5;
    const cfg = job.cfg, end = cfg.to && cfg.to < C.addDays(today, horizon) ? cfg.to : C.addDays(today, horizon);
    const wd = d => isWorkday(plan, d, job.plan);
    const work = d => wd(d) && !(job.abs && job.abs[d]);
    const off = d => !wd(d);
    const found = {};
    for (let s = C.addDays(today, 1); s <= end; s = C.addDays(s, 1)) {
      if (!work(s) || !inContract(cfg, s)) continue;
      const leaveDays = [];
      for (let d = s; leaveDays.length < maxLeave && d <= end; d = C.addDays(d, 1)) {
        if (!wd(d)) continue;
        if (!work(d)) break;
        leaveDays.push(d);
        let a = leaveDays[0], b = d;
        while (off(C.addDays(a, -1))) a = C.addDays(a, -1);
        while (off(C.addDays(b, 1))) b = C.addDays(b, 1);
        const total = Math.round((C.parse(b) - C.parse(a)) / 864e5) + 1, k = leaveDays.length;
        if (total >= minTotal && total / k >= minRatio && a > today) {
          const key = a + '|' + b;
          if (!found[key] || found[key].leave.length > k) found[key] = { from: a, to: b, leave: leaveDays.slice(), total, ratio: total / k };
        }
      }
    }
    const sorted = Object.values(found).sort((x, y) => y.ratio - x.ratio || y.total - x.total || (x.from < y.from ? -1 : 1));
    const picked = [];
    for (const c of sorted) {
      if (picked.some(p => !(c.to < p.from || c.from > p.to))) continue;
      picked.push(c);
      if (picked.length >= limit) break;
    }
    picked.sort((x, y) => x.from < y.from ? -1 : 1);
    return picked.map(c => {
      const names = [];
      for (let d = c.from; d <= c.to; d = C.addDays(d, 1)) if (holiday(d)) names.push(holiday(d));
      return { ...c, holidays: names, label: names.length ? 'Autour de : ' + names.join(', ') : 'Week-ends reliés' };
    });
  }

  const L = { easter, holidays, holiday, ABS, DAYS, dow, inContract, isWorkday, dayKind, monthGrid, monthCounts, monthsSince, leave, history, counter, complementary, fees, ideas };
  if (typeof module !== 'undefined') module.exports = L; else root.L = L;
})(this);

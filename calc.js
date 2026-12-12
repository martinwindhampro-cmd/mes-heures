/* Calculs de salaire. Durées en minutes, montants en euros. */
(function (root) {
  const DEFAULTS = {
    kind: 'interim', job: '', client: '', agency: '', from: '', to: '', flex: '',
    rate: 0, ifm: 10, iccp: 10, net: 78,
    week: 35, dayBase: 420, cut: 0, tier: 8, maj1: 25, maj2: 50,
    place: '', convention: '', trial: '', monthly: 0, cpRate: 0, cpOpen: 0,
    entry: 'day', autoSince: '', remind: '', remindDow: 6,
    premOn: 0, nightFrom: '21:00', nightTo: '06:00', nightPct: 25, sunPct: 25, holPct: 100,
    inPct: 0, annual: 0, annualHours: 0, annualFrom: '',
    kmDay: 0, kmRate: 0, mealVal: 0, mealShare: 50, panier: 0, goal: 0
  };
  const KINDS = {
    interim: { label: 'Intérim', bonus: 'Prime de fin de mission', ifm: 10, iccp: 10, cp: 0 },
    cdd: { label: 'CDD', bonus: 'Prime de précarité', ifm: 10, iccp: 10, cp: 0 },
    cdi: { label: 'CDI', bonus: 'Prime', ifm: 0, iccp: 0, cp: 2.5 },
    other: { label: 'Autre', bonus: 'Prime', ifm: 0, iccp: 0, cp: 2.5 }
  };

  const pad = n => String(n).padStart(2, '0');
  const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parse = s => new Date(s + 'T12:00:00');
  const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
  const monday = s => addDays(s, -((parse(s).getDay() + 6) % 7));
  const hm = s => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
  /* La pause non payée n'est déduite que d'une durée plus longue qu'elle. */
  const less = (n, cut) => cut && n > cut ? n - cut : n;

  function worked(day) {
    return less(Math.max(0, Math.floor((day.e - day.s) / 60000)), day.cut);
  }

  function planMinutes(p, cut) {
    if (!p || p.off || !p.s || !p.e) return 0;
    const n = hm(p.e) - hm(p.s);
    return less(n < 0 ? n + 1440 : n, cut);
  }

  function base(date, plan, cfg) {
    return plan[date] ? planMinutes(plan[date], cfg.cut) : cfg.dayBase;
  }

  /* unpaid : null (à classer) ou 'all' = tout le temps en plus ; nombre = minutes non payées. */
  function split(day, plan, cfg) {
    const w = worked(day);
    const due = day.base != null ? day.base : base(day.date, plan, cfg);
    const extra = Math.max(0, w - due);
    const unpaid = day.unpaid == null || day.unpaid === 'all' ? extra : Math.min(extra, Math.max(0, day.unpaid));
    return { worked: w, extra, unpaid, paid: w - unpaid };
  }

  /* Majorations d'une journée (nuit, dimanche, jour férié), en euros bruts. Minute par minute :
     si plusieurs majorations se recoupent, la plus forte s'applique. La pause est répartie au prorata. */
  const TIME = /^\d{1,2}:\d{2}$/;
  function premium(day, cfg) {
    if (!cfg.premOn || !(cfg.rate > 0)) return 0;
    const total = Math.floor((day.e - day.s) / 60000);
    if (total <= 0) return 0;
    const nf = TIME.test(cfg.nightFrom) ? hm(cfg.nightFrom) : 1260, nt = TIME.test(cfg.nightTo) ? hm(cfg.nightTo) : 360;
    const holiday = C.holidayFn || (() => false);
    const d0 = new Date(day.s);
    let mod = d0.getHours() * 60 + d0.getMinutes(), date = iso(d0), dow = (d0.getDay() + 6) % 7, hol = holiday(date), sum = 0;
    for (let i = 0; i < total; i++) {
      let p = 0;
      if (nf > nt ? mod >= nf || mod < nt : mod >= nf && mod < nt) p = cfg.nightPct;
      if (dow === 6 && cfg.sunPct > p) p = cfg.sunPct;
      if (hol && cfg.holPct > p) p = cfg.holPct;
      sum += p;
      if (++mod === 1440) { mod = 0; date = addDays(date, 1); dow = (dow + 1) % 7; hol = holiday(date); }
    }
    return cfg.rate * sum / 6000 * (worked(day) / total);
  }

  /* Salaire de base d'une semaine : maj1 % sur les « tier » premières heures au-delà du contrat, puis maj2 %. */
  function weekPay(minutes, cfg) {
    const h = minutes / 60, t = cfg.week;
    return cfg.rate * (Math.min(h, t)
      + (cfg.inPct || 0) / 100 * Math.max(Math.min(h, t) - 35, 0)
      + (1 + cfg.maj1 / 100) * Math.min(Math.max(h - t, 0), cfg.tier)
      + (1 + cfg.maj2 / 100) * Math.max(h - t - cfg.tier, 0));
  }

  /* Salaire brut d'un mois complet payé au mois (heures majorées prévues au contrat comprises). */
  const monthly = cfg => weekPay(cfg.week * 60, cfg) * 52 / 12;

  /* Compare une fiche payée au mois avec le contrat et les heures saisies. Renvoie null si la fiche paie à l'heure.
     Les heures sup sont comptées par semaine ; une semaine appartient au mois de son dimanche. */
  function checkSlip(slip, days, cfg, month) {
    const h = +slip.h;
    if (cfg.kind === 'interim' || !(h > 0) || !(cfg.rate > 0)) return null;
    if (Math.abs(h - Math.min(cfg.week, 35) * 52 / 12) >= 1 && Math.abs(h - cfg.week * 52 / 12) >= 1) return null;
    const weeks = {};
    let entries = 0;
    for (const d of days) {
      const k = monday(d.date);
      if (!addDays(k, 6).startsWith(month)) continue;
      weeks[k] = (weeks[k] || 0) + worked(d); entries++;
    }
    let over = 0, overPay = 0;
    for (const k in weeks) {
      const extra = Math.max(0, weeks[k] - cfg.week * 60);
      over += extra; overPay += weekPay(cfg.week * 60 + extra, cfg) - weekPay(cfg.week * 60, cfg);
    }
    const slipOver = Math.round((+slip.hs || 0) * 60);
    const base = monthly(cfg), extraPay = over ? overPay * slipOver / over : slipOver / 60 * cfg.rate * (1 + cfg.maj1 / 100);
    const partial = (cfg.from && cfg.from > month + '-01' && cfg.from.startsWith(month)) || (cfg.to && cfg.to.startsWith(month) && cfg.to < addDays(month + '-28', 3));
    const expected = base + extraPay + (+slip.nature || 0);
    const gap = slip.brut === '' || slip.brut === undefined || partial ? null : Math.round((slip.brut - expected) * 100) / 100;
    return { entries, over, overPay, slipOver, base, expected, gap, partial: !!partial };
  }

  function money(basePay, cfg) {
    const ifm = basePay * cfg.ifm / 100;
    const iccp = (basePay + ifm) * cfg.iccp / 100;
    const brut = basePay + ifm + iccp;
    return { base: basePay, ifm, iccp, brut, net: brut * cfg.net / 100 };
  }

  /* Net détaillé : chaque ligne arrondie, le total est leur somme exacte. */
  function netParts(basePay, cfg) {
    const m = money(basePay, cfg), r = v => Math.round(v * cfg.net) / 100;
    const pay = r(m.base), ifm = r(m.ifm), iccp = r(m.iccp);
    return { pay, ifm, iccp, total: Math.round((pay + ifm + iccp) * 100) / 100 };
  }

  /* Totaux des journées retenues par « keep » (toutes par défaut). La majoration d'une semaine
     porte sur les jours qui font dépasser le contrat : les périodes s'additionnent exactement. */
  function totals(days, plan, cfg, keep) {
    const map = {}, run = {};
    for (const d of [...days].sort((a, b) => a.date < b.date ? -1 : 1)) {
      const k = monday(d.date), r = run[k] || (run[k] = { paid: 0, all: 0 });
      const s = split(d, plan, cfg), pr = premium(d, cfg), prPaid = s.worked ? pr * s.paid / s.worked : 0;
      const basePaid = weekPay(r.paid + s.paid, cfg) - weekPay(r.paid, cfg) + prPaid;
      const baseAll = weekPay(r.all + s.worked, cfg) - weekPay(r.all, cfg) + pr;
      r.paid += s.paid; r.all += s.worked;
      if (keep && !keep(d.date)) continue;
      const w = map[k] || (map[k] = { start: k, worked: 0, extra: 0, unpaid: 0, paid: 0, basePaid: 0, baseAll: 0, prem: 0 });
      for (const f of ['worked', 'extra', 'unpaid', 'paid']) w[f] += s[f];
      w.basePaid += basePaid; w.baseAll += baseAll; w.prem += prPaid;
    }
    const weeks = Object.keys(map).sort().map(k => map[k]);
    const t = { weeks, worked: 0, extra: 0, unpaid: 0, paid: 0, basePaid: 0, baseAll: 0, prem: 0 };
    for (const w of weeks) for (const f of ['worked', 'extra', 'unpaid', 'paid', 'basePaid', 'baseAll', 'prem']) t[f] += w[f];
    return t;
  }

  function forecast(plan, cfg, keep) {
    const run = {};
    let minutes = 0, pay = 0;
    for (const date of Object.keys(plan).sort()) {
      const k = monday(date), before = run[k] || 0, n = planMinutes(plan[date], cfg.cut);
      run[k] = before + n;
      if (keep && !keep(date)) continue;
      minutes += n; pay += weekPay(before + n, cfg) - weekPay(before, cfg);
      if (cfg.premOn && n) pay += premium(manual(date, plan[date].s, plan[date].e, cfg.cut), cfg);
    }
    return { minutes, base: pay };
  }

  /* Journée saisie à la main ; un départ avant l'arrivée est le lendemain. */
  function manual(date, start, end, cut) {
    const s = new Date(`${date}T${start}:00`).getTime();
    let e = new Date(`${date}T${end}:00`).getTime();
    if (e < s) e = new Date(`${addDays(date, 1)}T${end}:00`).getTime();
    return { date, s, e, cut: cut || 0, unpaid: null };
  }

  /* Numéro (0, 1, 2…) de la semaine type qui s'applique à une date. */
  function rotaIndex(date, cfg, rota) {
    const weeks = Math.round((parse(monday(date)) - parse(monday(cfg.from))) / 604800000);
    return ((weeks % rota.n) + rota.n) % rota.n;
  }

  /* Planning effectif : horaires habituels du début à la fin du contrat (ou jusqu'à « until »
     s'il n'a pas de fin), puis les exceptions saisies. */
  function schedule(cfg, rota, manual, until) {
    const out = {}, end = cfg.to || until;
    if (rota && rota.on && cfg.from && end) {
      for (let d = cfg.from, i = 0; d <= end && i < 3700; d = addDays(d, 1), i++) {
        const w = rota.weeks[rotaIndex(d, cfg, rota)];
        if (!w.s || !w.e) continue;
        out[d] = w.days[(parse(d).getDay() + 6) % 7] ? { s: w.s, e: w.e } : { off: true };
      }
    }
    return Object.assign(out, manual);
  }

  const C = { DEFAULTS, KINDS, iso, parse, addDays, monday, worked, planMinutes, base, split, weekPay, monthly, checkSlip, money, netParts, totals, forecast, premium, manual, rotaIndex, schedule };
  if (typeof module !== 'undefined') module.exports = C; else root.C = C;
})(this);

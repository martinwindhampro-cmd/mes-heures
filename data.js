/* Données enregistrées : plusieurs contrats, chacun avec ses journées et son planning.
   Tout ce qui vient du stockage ou d'un fichier de sauvegarde passe par normalize. */
(function (root) {
  const C = typeof module !== 'undefined' ? require('./calc.js') : root.C;
  const DATE = /^\d{4}-\d{2}-\d{2}$/, TIME = /^\d{2}:\d{2}$/, ID = /^[a-z0-9]{4,20}$/;

  const newId = () => Math.random().toString(36).slice(2, 10).padEnd(8, '0');
  const newWeek = () => ({ s: '08:00', e: '15:00', days: [true, true, true, true, true, false, false] });

  function job(o) {
    o = o || {};
    const out = { id: typeof o.id === 'string' && ID.test(o.id) ? o.id : newId(), mod: Number.isFinite(o.mod) ? o.mod : 0, cfg: { ...C.DEFAULTS }, days: {}, plan: {}, del: {}, abs: {}, perks: [], slips: {},
      rota: { on: false, n: 1, weeks: [newWeek(), newWeek(), newWeek(), newWeek()] } };
    for (const k in C.DEFAULTS) {
      const v = o.cfg && o.cfg[k], def = C.DEFAULTS[k];
      if (k === 'kind') { if (Object.keys(C.KINDS).includes(v)) out.cfg[k] = v; }
      else if (['from', 'to', 'flex', 'autoSince', 'annualFrom'].includes(k)) { if (typeof v === 'string' && DATE.test(v)) out.cfg[k] = v; }
      else if (typeof def === 'number') { if (Number.isFinite(v) && v >= 0) out.cfg[k] = v; }
      else if (typeof v === 'string') out.cfg[k] = v.slice(0, 80);
    }
    for (const k in o.days || {}) {
      const d = o.days[k];
      if (!DATE.test(k) || !d || !Number.isFinite(d.s) || !Number.isFinite(d.e)) continue;
      out.days[k] = { date: k, s: d.s, e: d.e, mod: Number.isFinite(d.mod) ? d.mod : 0, cut: Number.isFinite(d.cut) ? d.cut : 0,
        base: Number.isFinite(d.base) ? d.base : null,
        unpaid: d.unpaid === 'all' || Number.isFinite(d.unpaid) ? d.unpaid : null };
      if (d.auto === true) out.days[k].auto = true;
    }
    for (const k in o.abs || {}) {
      const a = o.abs[k];
      if (DATE.test(k) && a && ['conge', 'maladie', 'absence', 'recup'].includes(a.k)) out.abs[k] = { k: a.k, mod: Number.isFinite(a.mod) ? a.mod : 0 };
    }
    for (const k in o.slips || {}) {
      const x = o.slips[k], n = v => Number.isFinite(v) && v >= 0 && v < 1e6 ? v : '';
      if (/^\d{4}-\d{2}$/.test(k) && x) {
        out.slips[k] = { h: n(x.h), brut: n(x.brut), net: n(x.net), mod: Number.isFinite(x.mod) ? x.mod : 0 };
        for (const f of ['hs', 'nature', 'cotis', 'rate']) if (Number.isFinite(x[f]) && x[f] >= 0 && x[f] < 1e6) out.slips[k][f] = x[f];
      }
    }
    if (Array.isArray(o.perks)) for (const p of o.perks.slice(0, 12)) if (p && typeof p.l === 'string' && typeof p.v === 'string') out.perks.push({ l: p.l.slice(0, 40), v: p.v.slice(0, 80) });
    for (const k in o.del || {}) if (DATE.test(k) && Number.isFinite(o.del[k])) out.del[k] = o.del[k];
    for (const k in o.plan || {}) {
      const p = o.plan[k];
      if (!DATE.test(k) || !p) continue;
      if (p.off) out.plan[k] = { off: true };
      else if (TIME.test(p.s) && TIME.test(p.e)) out.plan[k] = { s: p.s, e: p.e };
    }
    const r = o.rota;
    if (r) {
      out.rota.on = r.on === true;
      if ([1, 2, 3, 4].includes(r.n)) out.rota.n = r.n;
      out.rota.weeks.forEach((w, i) => {
        const x = r.weeks && r.weeks[i];
        if (!x) return;
        for (const f of ['s', 'e']) if (x[f] === '' || TIME.test(x[f])) w[f] = x[f];
        if (Array.isArray(x.days)) w.days = w.days.map((v, j) => x.days[j] === true);
      });
    }
    return out;
  }

  const bare = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  /* Le contrat auquel appartient une fiche de paie lue, ou null : mêmes dates, même entreprise, même durée. */
  function slipJob(jobs, f, currentId) {
    if (!f.month) return null;
    const fits = j => {
      const c = j.cfg;
      if (c.from && c.from > f.month + '-31') return false;
      if (c.to && c.to < f.month + '-01') return false;
      if (f.client && c.client && bare(f.client) !== bare(c.client)) return false;
      if (f.entry && c.from && Math.abs(Date.parse(f.entry) - Date.parse(c.from)) > 45 * 864e5) return false;
      if (f.week && Math.abs(c.week - f.week) > 1 && Math.abs(Math.min(c.week, 35) - f.week) > 1) return false;
      return true;
    };
    const ok = jobs.filter(fits);
    return ok.find(j => j.id === currentId) || ok[0] || null;
  }

  /* L'ancien format (un seul contrat, à la racine) devient le premier contrat. */
  function normalize(raw) {
    let list = [];
    if (raw && Array.isArray(raw.jobs)) list = raw.jobs.map(job);
    else if (raw && raw.cfg && raw.days) list = [job(raw)];
    const gone = {};
    for (const k in (raw && raw.gone) || {}) if (ID.test(k) && Number.isFinite(raw.gone[k])) gone[k] = raw.gone[k];
    list = list.filter(j => !(j.id in gone));
    const current = list.some(j => j.id === (raw && raw.current)) ? raw.current : list[0] ? list[0].id : '';
    return { v: 2, current, gone, jobs: list };
  }

  /* Écriture stable (clés triées) pour comparer deux états. */
  function stable(x) {
    if (Array.isArray(x)) return '[' + x.map(stable).join(',') + ']';
    if (x && typeof x === 'object') return '{' + Object.keys(x).sort().map(k => JSON.stringify(k) + ':' + stable(x[k])).join(',') + '}';
    return JSON.stringify(x);
  }

  const maxUnion = (a, b) => { const o = { ...a }; for (const k in b) o[k] = Math.max(o[k] || 0, b[k]); return o; };

  /* Fusion de deux copies (appareil, compte en ligne) : chaque journée est gardée, la plus récente gagne,
     les suppressions sont retenues, et le contrat affiché reste celui de l'appareil (a). */
  function merge(a, b) {
    const gone = maxUnion(a.gone, b.gone), byId = {};
    for (const j of [...a.jobs, ...b.jobs]) (byId[j.id] ||= []).push(j);
    const jobs = [];
    for (const id in byId) {
      if (id in gone) continue;
      const [x, y] = byId[id], newest = !y || x.mod >= y.mod ? x : y;
      const del = maxUnion(x.del, y && y.del), days = {};
      for (const date of new Set([...Object.keys(x.days), ...Object.keys((y && y.days) || {})])) {
        const p = x.days[date], q = y && y.days[date];
        const d = !q || (p && p.mod >= q.mod) ? p : q;
        if (!(date in del && del[date] >= d.mod)) days[date] = d;
      }
      const abs = {};
      for (const date of new Set([...Object.keys(x.abs), ...Object.keys((y && y.abs) || {})])) {
        const p = x.abs[date], q = y && y.abs[date];
        const a = !q || (p && p.mod >= q.mod) ? p : q;
        if (!(date in del && del[date] >= a.mod)) abs[date] = a;
      }
      const slips = {};
      for (const m of new Set([...Object.keys(x.slips), ...Object.keys((y && y.slips) || {})])) {
        const p = x.slips[m], q = y && y.slips[m];
        slips[m] = !q || (p && p.mod >= q.mod) ? p : q;
      }
      jobs.push({ id, mod: newest.mod, cfg: newest.cfg, rota: newest.rota, plan: newest.plan, perks: newest.perks, del, days, abs, slips });
    }
    return normalize({ v: 2, current: a.current, gone, jobs });
  }

  /* Le texte enregistré en ligne devient un état propre, ou null s'il est illisible. */
  function fromCloud(text) {
    try { return normalize(JSON.parse(text)); } catch { return null; }
  }

  /* Ce qui est partagé entre appareils : tout sauf le contrat affiché. */
  const sync = st => ({ v: 2, gone: st.gone, jobs: st.jobs });

  const D = { normalize, merge, stable, fromCloud, sync, newJob: cfg => job({ cfg }), slipJob };
  if (typeof module !== 'undefined') module.exports = D; else root.D = D;
})(this);

const assert = require('assert');
const C = require('./calc.js');

const D = require('./data.js');
const cfg = { ...C.DEFAULTS, rate: 12.51 };
const at = (d, t) => new Date(`${d}T${t}:00`).getTime();
const day = (d, s, e, extra) => Object.assign({ date: d, s: at(d, s), e: at(d, e), unpaid: null }, extra);
const near = (a, b) => assert.ok(Math.abs(a - b) < 0.011, `${a} != ${b}`);

// durée travaillée : arrivée à départ, sans pause à saisir
assert.strictEqual(C.worked(day('2026-12-03', '08:00', '14:45')), 405);

// exemple : 8 h à 14 h 45 avec une base de 6 h = 45 min d'heures sup
assert.deepStrictEqual(C.split(day('2026-12-03', '08:00', '14:45', { base: 360 }), {}, cfg), { worked: 405, extra: 45, unpaid: 45, paid: 360 });
// la base saisie sur la journée passe avant le planning et le profil
assert.strictEqual(C.split(day('2026-12-03', '08:00', '14:45', { base: 420 }), { '2026-12-03': { s: '06:00', e: '12:00' } }, cfg).extra, 0);
assert.strictEqual(C.split(day('2026-12-03', '08:00', '14:45'), {}, { ...cfg, dayBase: 360 }).extra, 45);

// base du jour : planning, repos, ou 7 h par défaut
assert.strictEqual(C.base('2026-12-03', {}, cfg), 420);
assert.strictEqual(C.base('2026-12-03', { '2026-12-03': { s: '06:00', e: '12:00' } }, cfg), 360);
assert.strictEqual(C.base('2026-12-03', { '2026-12-03': { off: true } }, cfg), 0);

// heures en plus : à classer = non payées, tout payé, partiel borné
const d = day('2026-12-03', '08:00', '16:00');
assert.deepStrictEqual(C.split(d, {}, cfg), { worked: 480, extra: 60, unpaid: 60, paid: 420 });
assert.strictEqual(C.split({ ...d, unpaid: 0 }, {}, cfg).paid, 480);
assert.strictEqual(C.split({ ...d, unpaid: 'all' }, {}, cfg).paid, 420);
assert.strictEqual(C.split({ ...d, unpaid: 25 }, {}, cfg).paid, 455);
assert.strictEqual(C.split({ ...d, unpaid: 999 }, {}, cfg).paid, 420);
// journée plus courte que prévu : on paie le réel
assert.deepStrictEqual(C.split(day('2026-12-03', '08:00', '13:00'), {}, cfg), { worked: 300, extra: 0, unpaid: 0, paid: 300 });

// salaire d'une semaine : majorations 25 % puis 50 %
near(C.weekPay(35 * 60, cfg), 437.85);
near(C.weekPay(43 * 60, cfg), 437.85 + 8 * 12.51 * 1.25);
near(C.weekPay(45 * 60, cfg), 437.85 + 8 * 12.51 * 1.25 + 2 * 12.51 * 1.5);

// primes : IFM 10 % puis congés 10 % sur (salaire + IFM), net à 78 %
const m = C.money(437.85, cfg);
near(m.brut, 529.80);
near(m.net, 413.24);

// semaine commençant le lundi
assert.strictEqual(C.monday('2026-12-06'), '2026-11-30');
assert.strictEqual(C.monday('2026-12-07'), '2026-12-07');

// les deux scénarios, majorations calculées semaine par semaine
const days = ['07', '08', '09', '10', '11'].map(n => day(`2026-12-${n}`, '08:00', '16:00'));
days.push(day('2026-12-03', '08:00', '15:00'));
const t = C.totals(days, {}, cfg);
assert.strictEqual(t.weeks.length, 2);
assert.strictEqual(t.worked, 40 * 60 + 420);
assert.strictEqual(t.paid, 35 * 60 + 420);
assert.strictEqual(t.unpaid, 300);
near(t.basePaid, 437.85 + 87.57);
near(t.baseAll, 437.85 + 5 * 12.51 * 1.25 + 87.57);

// prévisionnel
const f = C.forecast({ '2026-12-03': { s: '08:00', e: '15:00' }, '2026-12-04': { off: true } }, cfg);
assert.strictEqual(f.minutes, 420);
near(f.base, 87.57);

// horaire saisi à la main, fin après minuit
assert.strictEqual(C.worked(C.manual('2026-12-05', '22:00', '02:00')), 240);

// horaires habituels : semaines qui tournent, à partir de la semaine du début de mission
const wk = (s, e, days) => ({ s, e, days: days.map(Boolean) });
const rota = { on: true, n: 3, weeks: [
  wk('06:00', '13:00', [1, 1, 1, 1, 1, 0, 0]), wk('08:00', '15:00', [1, 1, 1, 1, 0, 1, 0]), wk('12:00', '19:00', [0, 1, 1, 1, 1, 1, 0]), wk('08:00', '15:00', [1, 1, 1, 1, 1, 0, 0])
] };
const long = { ...cfg, from: '2026-12-03', to: '2026-12-27', flex: '2026-12-31' };
const plan = C.schedule(long, rota, {});
assert.strictEqual(plan['2026-12-02'], undefined);                       // avant la mission
assert.deepStrictEqual(plan['2026-12-03'], { s: '06:00', e: '13:00' });  // semaine 1
assert.deepStrictEqual(plan['2026-12-05'], { off: true });
assert.deepStrictEqual(plan['2026-12-07'], { s: '08:00', e: '15:00' });  // semaine 2
assert.deepStrictEqual(plan['2026-12-15'], { s: '12:00', e: '19:00' });  // semaine 3
assert.deepStrictEqual(plan['2026-12-21'], { s: '06:00', e: '13:00' });  // retour semaine 1
assert.strictEqual(plan['2026-12-28'], undefined);                       // souplesse : pas pré-remplie
// une exception remplace le modèle ; sans « mêmes horaires », seul le planning saisi compte
assert.deepStrictEqual(C.schedule(long, rota, { '2026-12-07': { off: true } })['2026-12-07'], { off: true });
assert.deepStrictEqual(C.schedule(long, { ...rota, on: false }, { '2026-12-07': { off: true } }), { '2026-12-07': { off: true } });

// net détaillé : salaire des heures + fin de mission + congés payés = total, au centime
const p = C.netParts(437.85, cfg);
assert.deepStrictEqual(p, { pay: 341.52, ifm: 34.15, iccp: 37.57, total: 413.24 });

// ----- n'importe quel travail -----
assert.strictEqual(C.DEFAULTS.rate, 0);
assert.strictEqual(C.DEFAULTS.job + C.DEFAULTS.client + C.DEFAULTS.from, '');
// pause non payée automatique, seulement si la journée est plus longue que la pause
assert.strictEqual(C.worked(C.manual('2026-12-07', '09:00', '17:00', 60)), 420);
assert.strictEqual(C.worked(C.manual('2026-12-07', '09:00', '09:30', 60)), 30);
assert.strictEqual(C.base('2026-12-07', { '2026-12-07': { s: '09:00', e: '17:00' } }, { ...cfg, cut: 60 }), 420);
// majorations réglables (temps partiel : 24 h, +10 % puis +25 %)
near(C.weekPay(28 * 60, { ...cfg, rate: 10, week: 24, tier: 2, maj1: 10, maj2: 25 }), 240 + 2 * 11 + 2 * 12.5);
// contrat sans date de fin : planning habituel jusqu'à l'horizon demandé
const open = C.schedule({ ...cfg, from: '2026-12-07', to: '' }, rota, {}, '2028-01-31');
assert.ok(open['2028-01-31']);
assert.deepStrictEqual(C.schedule({ ...cfg, from: '', to: '' }, rota, {}, '2027-01-31'), {});
// bilan par mois : la majoration tombe sur les jours qui dépassent, les mois s'additionnent exactement
const across = ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'].map(x => day(x, '08:00', '16:00', { unpaid: 0 }));
const all = C.totals(across, {}, cfg);
const nov = C.totals(across, {}, cfg, x => x.startsWith('2026-11'));
const dec = C.totals(across, {}, cfg, x => x.startsWith('2026-12'));
near(nov.basePaid, 8 * 12.51);
near(nov.basePaid + dec.basePaid, all.basePaid);
assert.strictEqual(nov.worked + dec.worked, all.worked);
const fp = { '2026-11-30': { s: '08:00', e: '16:00' }, '2026-12-01': { s: '08:00', e: '16:00' } };
assert.strictEqual(C.forecast(fp, cfg, x => x.startsWith('2026-12')).minutes, 480);

// ----- données : plusieurs contrats, reprise de l'ancien format -----
assert.deepStrictEqual(D.normalize(null), { v: 2, current: '', gone: {}, jobs: [] });
const old = { cfg: { rate: 12.51, job: 'Vendeur', client: 'Magasin', from: '2026-12-03', to: '2026-12-12' }, days: { '2026-12-03': day('2026-12-03', '08:00', '14:45', { base: 360, unpaid: 'all' }) }, plan: { '2026-12-04': { s: '08:00', e: '14:00' } } };
const st = D.normalize(old);
assert.strictEqual(st.jobs.length, 1);
assert.strictEqual(st.current, st.jobs[0].id);
assert.strictEqual(st.jobs[0].cfg.rate, 12.51);
assert.strictEqual(st.jobs[0].cfg.kind, 'interim');
assert.strictEqual(st.jobs[0].days['2026-12-03'].base, 360);
assert.deepStrictEqual(st.jobs[0].plan['2026-12-04'], { s: '08:00', e: '14:00' });
assert.deepStrictEqual(D.normalize(JSON.parse(JSON.stringify(st))), st);
const two = D.newJob({ kind: 'cdi', rate: 15, ifm: 0, iccp: 0, job: '<b>' });
assert.notStrictEqual(two.id, st.jobs[0].id);
assert.strictEqual(two.cfg.to, '');
assert.strictEqual(D.normalize({ v: 2, current: 'absent', jobs: [two] }).current, two.id);
assert.strictEqual(D.normalize({ v: 2, jobs: [{ ...two, id: '"><x' }] }).jobs[0].id.includes('<'), false);

// ----- fusion entre appareils : rien ne se perd -----
const mk = (id, extra) => ({ id, cfg: { rate: 12 }, days: {}, plan: {}, mod: 0, ...extra });
const dd = (date, mod, hours) => ({ date, s: at(date, '08:00'), e: at(date, hours), base: 420, mod, unpaid: 'all' });
const A = D.normalize({ v: 2, current: 'aaaa1111', gone: {}, jobs: [mk('aaaa1111', { days: { '2026-12-03': dd('2026-12-03', 100, '15:00'), '2026-12-04': dd('2026-12-04', 100, '15:00') } })] });
const B = D.normalize({ v: 2, current: 'bbbb2222', gone: {}, jobs: [mk('aaaa1111', { days: { '2026-12-03': dd('2026-12-03', 200, '16:00'), '2026-12-05': dd('2026-12-05', 150, '15:00') } }), mk('cccc3333')] });
const M = D.merge(A, B);
assert.strictEqual(M.current, 'aaaa1111');                                   // le contrat affiché reste celui de l'appareil
assert.deepStrictEqual(M.jobs.map(j => j.id).sort(), ['aaaa1111', 'cccc3333']);
const mj = M.jobs.find(j => j.id === 'aaaa1111');
assert.deepStrictEqual(Object.keys(mj.days).sort(), ['2026-12-03', '2026-12-04', '2026-12-05']); // les journées des deux côtés
assert.strictEqual(mj.days['2026-12-03'].e, at('2026-12-03', '16:00'));      // la plus récente gagne
assert.strictEqual(D.stable(D.merge(A, B).jobs), D.stable(D.merge(B, A).jobs)); // même résultat dans les deux sens
assert.strictEqual(D.stable(D.merge(M, B).jobs), D.stable(M.jobs));          // fusionner deux fois ne change rien
// suppression d'une journée : elle ne revient pas, sauf si elle est ressaisie après
const del = D.normalize({ v: 2, jobs: [mk('aaaa1111', { del: { '2026-12-04': 300 } })] });
assert.strictEqual(D.merge(A, del).jobs[0].days['2026-12-04'], undefined);
const redo = D.normalize({ v: 2, jobs: [mk('aaaa1111', { days: { '2026-12-04': dd('2026-12-04', 400, '15:00') } })] });
assert.ok(D.merge(redo, del).jobs[0].days['2026-12-04']);
// réglages, planning : la version la plus récente du contrat gagne en entier
const c1 = D.normalize({ v: 2, jobs: [mk('aaaa1111', { cfg: { rate: 12 }, mod: 10 })] }), c2 = D.normalize({ v: 2, jobs: [mk('aaaa1111', { cfg: { rate: 14 }, mod: 20 })] });
assert.strictEqual(D.merge(c1, c2).jobs[0].cfg.rate, 14);
assert.strictEqual(D.merge(c2, c1).jobs[0].cfg.rate, 14);
// contrat supprimé : il ne revient pas
const gone = D.normalize({ v: 2, gone: { cccc3333: 500 }, jobs: [mk('aaaa1111')] });
assert.deepStrictEqual(D.merge(B, gone).jobs.map(j => j.id), ['aaaa1111']);
assert.deepStrictEqual(D.merge(gone, B).jobs.map(j => j.id), ['aaaa1111']);
// ce qui vient du réseau est nettoyé comme le reste
assert.strictEqual(D.fromCloud('pas du json'), null);
assert.strictEqual(D.fromCloud(JSON.stringify({ v: 2, jobs: [{ id: '"><x', cfg: { job: 'ok' } }] })).jobs[0].id.includes('<'), false);

console.log('TOUT EST OK');

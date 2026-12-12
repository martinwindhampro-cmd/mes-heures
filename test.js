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

// ----- calendrier, congés, historique, idées de congés -----
const L = require('./life.js');
assert.strictEqual(L.easter(2026), '2026-04-05');
assert.strictEqual(L.easter(2027), '2027-03-28');
const h26 = L.holidays(2026);
assert.strictEqual(Object.keys(h26).length, 11);
assert.strictEqual(h26['2026-04-06'], 'Lundi de Pâques');
assert.strictEqual(h26['2026-05-14'], 'Ascension');
assert.strictEqual(h26['2026-05-25'], 'Lundi de Pentecôte');
assert.strictEqual(L.holiday('2026-12-25'), 'Noël');
assert.strictEqual(L.holiday('2026-12-24'), null);

const LJ = (extra) => D.normalize({ v: 2, jobs: [{ id: 'life0001', cfg: { kind: 'cdi', rate: 12, from: '2026-01-05', cpRate: 2.5, ...(extra && extra.cfg) }, days: (extra && extra.days) || {}, abs: (extra && extra.abs) || {} }] }).jobs[0];
const job0 = LJ({ days: { '2026-12-03': dd('2026-12-03', 1, '15:00') }, abs: { '2026-12-04': { k: 'maladie', mod: 1 }, '2026-12-08': { k: 'conge', mod: 1 } } });
assert.strictEqual(job0.abs['2026-12-04'].k, 'maladie');
assert.strictEqual(D.normalize({ v: 2, jobs: [{ id: 'abcd1234', abs: { '2026-12-04': { k: 'pirate' }, 'x': { k: 'conge' } } }] }).jobs[0].abs['2026-12-04'], undefined);
const plan0 = C.schedule(job0.cfg, { on: true, n: 1, weeks: [{ s: '08:00', e: '15:00', days: [true, true, true, true, true, false, false] }] }, {}, '2027-01-31');
assert.strictEqual(L.dayKind(job0, plan0, '2026-12-03', '2026-12-09'), 'worked');
assert.strictEqual(L.dayKind(job0, plan0, '2026-12-04', '2026-12-09'), 'maladie');
assert.strictEqual(L.dayKind(job0, plan0, '2026-12-08', '2026-12-09'), 'conge');
assert.strictEqual(L.dayKind(job0, plan0, '2026-12-07', '2026-12-09'), 'miss');       // prévu, passé, pas saisi
assert.strictEqual(L.dayKind(job0, plan0, '2026-12-10', '2026-12-09'), 'plan');       // prévu, à venir
assert.strictEqual(L.dayKind(job0, plan0, '2026-12-12', '2026-12-09'), 'rest');       // samedi
assert.strictEqual(L.dayKind(job0, plan0, '2026-12-25', '2026-12-09'), 'holiday');
assert.strictEqual(L.dayKind(job0, plan0, '2025-12-25', '2026-12-09'), 'none');       // avant le contrat
const grid = L.monthGrid(job0, plan0, '2026-12', '2026-12-09');
assert.strictEqual(grid.length % 7, 0);
assert.strictEqual(grid[0].date, '2026-11-30');                                        // le calendrier commence un lundi
assert.strictEqual(grid.filter(c => c.in).length, 31);
const cnt = L.monthCounts(grid);
assert.strictEqual(cnt.worked, 1); assert.strictEqual(cnt.maladie, 1); assert.strictEqual(cnt.conge, 1); assert.strictEqual(cnt.holiday, 1);
// un jour férié travaillé reste un jour travaillé
const jobH = LJ({ days: { '2026-12-25': dd('2026-12-25', 1, '15:00') } });
assert.strictEqual(L.dayKind(jobH, {}, '2026-12-25', '2026-12-30'), 'worked');

// congés acquis : 2,5 jours par mois travaillé
const lv = L.leave(LJ({ abs: { '2026-03-02': { k: 'conge', mod: 1 }, '2026-12-30': { k: 'conge', mod: 1 } } }), '2026-12-09');
assert.strictEqual(lv.acquired, 27.5);                                                  // 11 mois et 5 jours ≈ 11,2 mois
assert.strictEqual(lv.taken, 1); assert.strictEqual(lv.planned, 1); assert.strictEqual(lv.left, 26.5);
assert.strictEqual(L.leave(LJ({ cfg: { kind: 'interim', cpRate: 0, iccp: 10 } }), '2026-12-09').indemnity, true);
assert.strictEqual(L.leave(LJ({ cfg: { cpOpen: 5 } }), '2026-01-05').acquired, 5);

// historique : un mois par ligne, du plus récent au plus ancien
const jobHist = LJ({ cfg: { kind: 'other', rate: 10, net: 80, ifm: 0, iccp: 0, week: 35 }, days: { '2026-11-02': dd('2026-11-02', 1, '15:00'), '2026-12-03': dd('2026-12-03', 1, '15:00'), '2026-12-04': dd('2026-12-04', 1, '15:00') }, abs: { '2026-11-20': { k: 'absence', mod: 1 } } });
const hist = L.history(jobHist, {});
assert.deepStrictEqual(hist.map(x => x.month), ['2026-12', '2026-11']);
assert.strictEqual(hist[0].days, 2); assert.strictEqual(hist[1].absence, 1);
assert.ok(hist[0].net > hist[1].net);

// idées de congés : l'Ascension 2026 (jeudi 14 mai) donne 4 jours de repos pour 1 jour posé
const jobIdea = LJ({ cfg: { from: '2026-01-05' } });
const planI = C.schedule(jobIdea.cfg, { on: true, n: 1, weeks: [{ s: '08:00', e: '15:00', days: [true, true, true, true, true, false, false] }] }, {}, '2027-06-30');
const ideas = L.ideas(jobIdea, planI, '2026-12-09', { days: 365, limit: 10 });
assert.ok(ideas.length > 0);
for (const i of ideas) { assert.ok(i.total / i.leave.length >= 2); assert.ok(i.from > '2026-12-09'); }
const asc = L.ideas(jobIdea, planI, '2026-04-20', { limit: 10 }).find(i => i.holidays.includes('Ascension'));
assert.deepStrictEqual([asc.from, asc.to, asc.leave], ['2026-05-14', '2026-05-17', ['2026-05-15']]);
assert.strictEqual(L.ideas(jobIdea, planI, '2026-04-20', { limit: 10 }).some(i => i.leave.some(d => d === '2026-05-14')), false); // jamais un jour férié
// pas de chevauchement entre deux idées
const ov = L.ideas(jobIdea, planI, '2026-01-06', { limit: 10 });
for (let i = 1; i < ov.length; i++) assert.ok(ov[i].from > ov[i - 1].to);
// un contrat qui se termine bientôt limite les idées
const short = LJ({ cfg: { from: '2026-04-01', to: '2026-05-10' } });
assert.strictEqual(L.ideas(short, C.schedule(short.cfg, { on: true, n: 1, weeks: [{ s: '08:00', e: '15:00', days: [true, true, true, true, true, false, false] }] }, {}, '2026-05-10'), '2026-04-20', {}).every(i => i.to <= '2026-05-10'), true);
// fusion : une absence notée sur un appareil est gardée
const mAbs = D.merge(D.normalize({ v: 2, jobs: [{ id: 'life0001', abs: { '2026-12-08': { k: 'conge', mod: 5 } } }] }), D.normalize({ v: 2, jobs: [{ id: 'life0001', abs: { '2026-12-09': { k: 'maladie', mod: 6 } } }] }));
assert.deepStrictEqual(Object.keys(mAbs.jobs[0].abs).sort(), ['2026-12-08', '2026-12-09']);

// ----- lecture d'un contrat (textes inventés, dans le style de vrais contrats) -----
const CT = require('./contract.js');
assert.strictEqual(CT.date('03/12/2026'), '2026-12-03');
assert.strictEqual(CT.date('1er juillet 2026'), '2026-07-01');
assert.strictEqual(CT.date('27 juin 2022'), '2022-06-27');
assert.strictEqual(CT.date('31/02/x'), '');
const interimTxt = `Contrat de mission temporaire
AGENCE DE LYON - Tel : 04.00.00.00.00
SARL TEMPOREX LYON au capital de 60.000 € - SIRET N° 111 222 333 00023
| BOULANGERIE DUPONT ©! DURAND Camille |
42 RUE DES LILAS
N° Client DUPO01
| Lieu Mission 42 RUE DES LILAS N° Séc. Soc. 2000000000000/00
69003 LYON Né(e) le 10/07/2000
Qualification VENDEUR BOULANGERIE (Non cadre)
Dates 03/12/2026 au 12/12/2026 inclus
|Souplesse 10/12/2026 au 15/12/2026 à terme précis
Durée hebdo 35,00 Hrs Période d'essai 2 JT
Horaires 08h00-15h00
Taux horaire payé (brut) 12,510 Eur/H
IFM:10% ICCP-10%`;
const ci = CT.parse(interimTxt).found;
assert.deepStrictEqual([ci.kind, ci.from, ci.to, ci.flex, ci.week, ci.rate, ci.ifm, ci.iccp], ['interim', '2026-12-03', '2026-12-12', '2026-12-15', 35, 12.51, 10, 10]);
assert.deepStrictEqual([ci.start, ci.end, ci.trial, ci.job, ci.client, ci.agency], ['08:00', '15:00', '2 JT', 'Vendeur boulangerie', 'Boulangerie Dupont', 'Temporex Lyon']);
assert.ok(/Rue des Lilas/i.test(ci.place) && /Lyon/i.test(ci.place));
const cddTxt = `Entre les soussignés :
SAS LE BISTROT
1 RUE DU PORT
69000 LYON
Représentée par Madame DUPONT agissant en qualité de Directrice Générale
Ci-après dénommé « l'employeur »,
Et: M. DURAND Camille
au titre d'un contrat à durée déterminée, à temps complet
FONCTION ET ATTRIBUTIONS
Le salarié sera embauché en qualité de Vendeur, Niveau 1 Echelon 1 de la Convention Collective Hôtels, cafés, restaurants.
DUREE DU CONTRAT : Le présent contrat prend effet le 15 juin 2026 et prendra fin automatiquement le 31 juillet 2026.
PERIODE D'ESSAI Elle prend effet le 15 juin 2026
LIEU DE TRAVAIL
Le salarié exercera ses fonctions dans les locaux de la société situés à LYON.
HORAIRES DE TRAVAIL actuellement 39 heures hebdomadaires.
REMUNERATION
- un Salaire mensuel fixé à 1850.00 euros bruts pour 169h
Caisse de Prévoyance (et mutuelle) :
EXEMPLE PREVOYANCE rue du Test 69000 LYON
Les salariés bénéficient de titres-restaurant pris en charge à 50 %.`;
const cc = CT.parse(cddTxt);
assert.deepStrictEqual([cc.found.kind, cc.found.from, cc.found.to, cc.found.week, cc.found.monthly, cc.found.rate], ['cdd', '2026-06-15', '2026-07-31', 39, 1850, 10.8356]);
assert.deepStrictEqual([cc.found.job, cc.found.client, cc.found.place, cc.found.convention], ['Vendeur', 'SAS Le Bistrot', 'Lyon', 'Hôtels, cafés, restaurants']);
assert.ok(cc.perks.some(p => p.l === 'Prévoyance / mutuelle' && /Exemple/.test(p.v)));
assert.ok(cc.perks.some(p => p.l === 'Titres-restaurant'));
const cdi = CT.parse('CONTRAT A DUREE INDETERMINEE\nà compter du 01/09/2026\nSalaire brut mensuel : 2 150,00 euros pour 151,67 heures\nDurée hebdo 35').found;
assert.deepStrictEqual([cdi.kind, cdi.from, cdi.to, cdi.monthly, cdi.rate], ['cdi', '2026-09-01', undefined, 2150, 14.18]);
const bad = CT.parse('39 heures hebdomadaires '+String.fromCharCode(10)+'un Salaire mensuel fixé à 1850.00 euros bruts pour 469h').found;   // « 169h » mal lu
assert.strictEqual(bad.rate, 10.95);
const clause = CT.parse('CONTRAT DE MISSION' + String.fromCharCode(10) + 'SECURITE : l entreprise utilisatrice (ci-apres : EU ) est astreinte a respecter le code' + String.fromCharCode(10) + 'Taux horaire de reference 12,510 Eur').found;
assert.ok(!clause.client || !/astreinte|ci-apr/i.test(clause.client));
assert.deepStrictEqual(CT.parse('Bonjour, voici une recette de tarte.').found, {});
assert.deepStrictEqual(CT.parse('').perks, []);

/* ---- Majorations nuit / dimanche / férié ---- */
const pc = { ...C.DEFAULTS, rate: 10, premOn: 1, nightPct: 25, sunPct: 25, holPct: 100 };
const dayOf = (date, s, e) => C.manual(date, s, e, 0);
assert.strictEqual(C.premium(dayOf('2026-12-13', '08:00', '16:00'), { ...pc, premOn: 0 }), 0);
assert.ok(Math.abs(C.premium(dayOf('2026-12-13', '08:00', '16:00'), pc) - 20) < 1e-9);    // dimanche 8 h × 10 × 25 %
assert.ok(Math.abs(C.premium(dayOf('2026-12-07', '20:00', '23:00'), pc) - 5) < 1e-9);     // nuit : 2 h après 21 h
assert.ok(Math.abs(C.premium(dayOf('2026-12-25', '08:00', '12:00'), pc) - 40) < 1e-9);    // Noël 4 h × 100 %
assert.ok(Math.abs(C.premium(dayOf('2026-12-12', '22:00', '02:00'), pc) - 10) < 1e-9);    // samedi soir → dimanche : la plus forte, pas la somme
assert.ok(Math.abs(C.premium(dayOf('2026-12-13', '20:00', '23:00'), pc) - 7.5) < 1e-9);   // dimanche et nuit se recoupent
assert.ok(Math.abs(C.premium(dayOf('2026-12-09', '08:00', '16:00'), pc)) < 1e-9);         // mercredi de jour : rien
const pcut = C.premium(C.manual('2026-12-13', '08:00', '16:00', 60), pc);                 // pause de 1 h : 7 h payées sur 8
assert.ok(Math.abs(pcut - 17.5) < 1e-9);
const d8 = { ...dayOf('2026-12-13', '08:00', '16:00'), base: 480 };
const pt = C.totals([d8], {}, pc);
assert.ok(Math.abs(pt.basePaid - (C.weekPay(480, pc) + 20)) < 1e-9 && Math.abs(pt.prem - 20) < 1e-9);
assert.strictEqual(C.totals([d8], {}, { ...pc, premOn: 0 }).prem, 0);
const pf = C.forecast({ '2026-12-13': { s: '08:00', e: '16:00' } }, pc);
assert.ok(Math.abs(pf.base - (C.weekPay(480, pc) + 20)) < 1e-9);
/* fiche de paie : fusion par date de modification */
const sa = D.normalize({ jobs: [{ id: 'abcd1234', mod: 1, cfg: {}, slips: { '2026-11': { h: 140, brut: 1500, net: 1170, mod: 5 } } }] });
const sb = D.normalize({ jobs: [{ id: 'abcd1234', mod: 1, cfg: {}, slips: { '2026-11': { h: 151, brut: 1600, net: 1250, mod: 9 }, '2026-12': { h: 10, brut: '', net: 'x', mod: 2 } } }] });
const sm = D.merge(sa, sb).jobs[0].slips;
assert.deepStrictEqual([sm['2026-11'].h, sm['2026-12'].net, sm['2026-12'].brut], [151, '', '']);
assert.strictEqual(D.normalize({ jobs: [{ id: 'abcd1234', slips: { 'x': { h: 1 } } }] }).jobs[0].slips.x, undefined);
const au = D.normalize({ jobs: [{ id: 'abcd1234', days: { '2026-12-01': { s: 1, e: 2, auto: true }, '2026-12-02': { s: 1, e: 2 } } }] }).jobs[0].days;
assert.deepStrictEqual([au['2026-12-01'].auto, au['2026-12-02'].auto], [true, undefined]);

/* ---- Compteur d'heures, temps partiel, frais ---- */
const mk2 = (date, s, e, base, unpaid) => ({ ...C.manual(date, s, e, 0), base, unpaid, mod: 1 });
const cj = D.normalize({ jobs: [{ id: 'cnt00001', cfg: { from: '2026-01-05', week: 35, dayBase: 420, annual: 1, annualHours: 1600, kmDay: 20, kmRate: 0.5, mealVal: 9, mealShare: 60, panier: 3 },
  days: { '2026-01-05': mk2('2026-01-05', '08:00', '16:00', 420, 'all'), '2026-01-06': mk2('2026-01-06', '08:00', '15:30', 420, 30), '2026-01-07': mk2('2026-01-07', '08:00', '15:00', 420, 'all') },
  abs: { '2026-01-09': { k: 'recup', mod: 1 }, '2026-02-02': { k: 'recup', mod: 1 } } }] }).jobs[0];
const ct = L.counter(cj, {}, '2026-01-20');
assert.deepStrictEqual([ct.extra, ct.taken, ct.planned, ct.balance, ct.worked], [60 + 30, 420, 420, 90 - 420, 480 + 450 + 420]);   // 1 h + 30 min non payées ; 1 récup prise, 1 à venir
assert.strictEqual(ct.end, '2027-01-04');
assert.ok(ct.weeksLeft > 40 && Math.abs(ct.perWeek - (1600 * 60 - ct.worked) / ct.weeksLeft) < 1e-9);
assert.strictEqual(L.counter(D.normalize({ jobs: [{ id: 'cnt00002', cfg: {} }] }).jobs[0], {}, '2026-01-20'), null);
const co = L.complementary([{ start: '2026-01-05', worked: 20 * 60 }, { start: '2026-01-12', worked: 24 * 60 }, { start: '2026-01-19', worked: 18 * 60 }], { week: 20 });
assert.deepStrictEqual(co.map(x => [x.start, x.over, x.limit, x.high]), [['2026-01-12', 240, 120, true]]);
const fe = L.fees(cj, '2026-01');
assert.deepStrictEqual([fe.days, fe.km, fe.kmPay, fe.meals, fe.mealEmp, fe.basket], [3, 60, 30, 27, 16.2, 9]);
assert.ok(Math.abs(fe.total - (30 + 16.2 + 9)) < 1e-9);
assert.strictEqual(L.fees(cj, '2026-03').days, 0);
assert.strictEqual(L.history(cj, {})[0].recup, 1);

/* ---- Fiche de paie ---- */
const NL = String.fromCharCode(10);
const sp = CT.slip(['BULLETIN DE PAIE', 'Période : du 01/11/2026 au 30/11/2026', 'Salaire de base 151,67 12,51 1 897,36', 'Total brut 1 897,36', 'Cotisations 415,20', 'Net à payer avant impôt 1 482,16', 'Net payé 1 482,16'].join(NL)).found;
assert.deepStrictEqual([sp.month, sp.h, sp.brut, sp.net], ['2026-11', 151.67, 1897.36, 1482.16]);
const sp2 = CT.slip('Bulletin de paie du mois de Décembre 2026' + NL + 'Heures travaillées : 87.50' + NL + 'Salaire brut : 1094.75 €' + NL + 'NET A PAYER : 861.20 €').found;
assert.deepStrictEqual([sp2.month, sp2.h, sp2.brut, sp2.net], ['2026-12', 87.5, 1094.75, 861.2]);
assert.deepStrictEqual(CT.slip('Une recette de tarte aux pommes').found, {});
assert.deepStrictEqual(CT.slip('').found, {});

/* ---- Salaire au mois avec heures majorées, contrat HCR, fiche détaillée (données inventées) ---- */
const hcrTxt = ['E L lanés :', 'SAS EXEMPLE 4', '1 RUE DU TEST', '73000 VILLE', 'Siret : 00000000000000', 'contrat à durée déterminée', 'agissant en qualité de Directeur',
  'embauché en qualité de Serveur, Niveau 1 de la Convention', 'Collective Hôtels, cafés, restaurants.', 'Le présent contrat prend effet le 6 juillet 2026 et prendra fin automatiquement le 31 août 2026.',
  'l’horaire actuellement 39 heures', 'hebdomadaires.', 'un salaire mensuel fixé à 2048.80 euros bruts pour 169h', 'Ce contrat n’ouvre pas droit au bénéfice', 'de l’indemnité de fin de contrat.',
  'Cette indemnité ne peut être inférieure au dixième de la rémunération totale brute.'].join(NL);
const hcr = CT.parse(hcrTxt).found;
assert.deepStrictEqual([hcr.client, hcr.week, hcr.rate, hcr.ifm, hcr.iccp, hcr.inPct, hcr.maj1, hcr.tier, hcr.maj2], ['SAS Exemple 4', 39, 12, 0, 10, 10, 20, 4, 50]);
const hcfg = { ...C.DEFAULTS, kind: 'cdd', rate: 12, week: 39, inPct: 10, maj1: 20, tier: 4, maj2: 50 };
near(C.monthly(hcfg), 2048.80);
near(C.weekPay(40 * 60, hcfg) - C.weekPay(39 * 60, hcfg), 14.4);
const full = CT.slip(['BULLETIN DE SALAIRE', 'Période : Septembre 2026', 'SAS EXEMPLE 4 1 RUE DU TEST', 'Convention collective :', 'Hôtels, cafés, restaurants', '000000000000000', 'Serveur', 'Employé', '14/09/2026', '1 mois',
  'Salaire de base 65.00 12.0000 780.00', 'AeN nourriture (repas pris) 4.00 4.0000 16.00', 'Salaire brut 796.00', 'Total des cotisations et contributions 128.00 70.00', 'AeN nourriture (repas pris) - 4.00 4.0000 16.00',
  'Net payé 652.00', '2.50', '1.00', '1.50', 'Net payé : 652.00 euros'].join(NL)).found;
assert.deepStrictEqual([full.month, full.h, full.rate, full.week, full.brut, full.net, full.cotis, full.nature, full.hs], ['2026-09', 65, 12, 15, 796, 652, 128, 16, 0]);
assert.deepStrictEqual([full.cpAcq, full.cpTaken, full.cpLeft, full.entry, full.client, full.job], [2.5, 1, 1.5, '2026-09-14', 'SAS Exemple 4', 'Serveur']);
assert.ok(CT.isSlip('BULLETIN DE SALAIRE') && !CT.isSlip(hcrTxt));
const pcfg = { ...C.DEFAULTS, kind: 'other', rate: 12, week: 15, maj1: 10, tier: 2, maj2: 25 };
const chk = C.checkSlip(full, [], pcfg, '2026-09');
assert.deepStrictEqual([chk.over, chk.slipOver, chk.gap, chk.entries], [0, 0, 0, 0]);
const busy = ['07', '08'].map(n => day(`2026-09-${n}`, '08:00', '16:30'));           // 17 h pour un contrat de 15 h
assert.deepStrictEqual([C.checkSlip(full, busy, pcfg, '2026-09').over, C.checkSlip({ ...full, h: 37 }, busy, pcfg, '2026-09')], [120, null]);
const two_ = [D.newJob({ client: 'SAS Exemple 4', from: '2026-07-06', to: '2026-08-31', week: 39 }), D.newJob({ client: 'SAS Exemple 4', from: '2026-09-14', week: 15 })];
assert.strictEqual(D.slipJob(two_, full), two_[1]);
assert.strictEqual(D.slipJob(two_.slice(0, 1), full), null);
assert.strictEqual(D.normalize({ jobs: [{ id: 'slip0001', slips: { '2026-09': { h: 65, brut: 1, net: 1, hs: 2, rate: 12 } } }] }).jobs[0].slips['2026-09'].hs, 2);

console.log('TOUT EST OK');

/* Lecture d'un contrat de travail à partir de son texte (PDF ou scan reconnu par OCR).
   Tout se fait sur l'appareil : le texte n'est envoyé nulle part. Les valeurs trouvées sont toujours montrées avant d'être appliquées. */
(function (root) {
  const MONTHS = { janvier: 1, fevrier: 2, février: 2, mars: 3, avril: 4, mai: 5, juin: 6, juillet: 7, aout: 8, août: 8, septembre: 9, octobre: 10, novembre: 11, decembre: 12, décembre: 12 };
  const pad = n => String(n).padStart(2, '0');
  const num = s => { const v = parseFloat(String(s).replace(/[\s ]/g, '').replace(',', '.')); return Number.isFinite(v) ? v : 0; };

  /* « 03/12/2026 », « 3.12.26 », « 27 juin 2022 », « 1er juillet 2022 » → AAAA-MM-JJ, ou '' */
  function date(s) {
    if (!s) return '';
    let m = s.match(/(\d{1,2})\s*[\/.\-]\s*(\d{1,2})\s*[\/.\-]\s*(\d{4}|\d{2})\b/);
    if (m) {
      const y = m[3].length === 2 ? 2000 + +m[3] : +m[3];
      return +m[2] >= 1 && +m[2] <= 12 && +m[1] >= 1 && +m[1] <= 31 ? `${y}-${pad(m[2])}-${pad(m[1])}` : '';
    }
    m = s.match(/(\d{1,2})(?:er)?\s+([a-zéûè]+)\s+(\d{4})/i);
    if (m && MONTHS[m[2].toLowerCase()]) return `${m[3]}-${pad(MONTHS[m[2].toLowerCase()])}-${pad(m[1])}`;
    return '';
  }
  const D_ = '(\\d{1,2}\\s*[\\/.\\-]\\s*\\d{1,2}\\s*[\\/.\\-]\\s*\\d{2,4}|\\d{1,2}(?:er)?\\s+[a-zéûèA-Z]+\\s+\\d{4})';
  const re = (src, flags) => new RegExp(src, flags || 'i');
  const clean = s => s.replace(/[|©!_~«»“”\[\]{}]+/g, ' ').replace(/\s+/g, ' ').trim();
  const LEGAL = new Set(['sas', 'sarl', 'sasu', 'eurl', 'snc', 'sci', 'sa', 'scop', 'ets']);
  const PART = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'd', 'l', 'et', 'en', 'au', 'aux']);
  /* Noms propres : « DUPONT FRERES LYON » devient « Dupont Freres Lyon » ; un texte déjà bien écrit reste tel quel. */
  const title = s => {
    s = clean(s).replace(/[\s,.;:\-]+$/, '').replace(/\s+\d$/, '');
    if (s !== s.toUpperCase()) return s;
    return s.toLowerCase().split(' ').map((w, i) => !w ? w : PART.has(w.replace(/['’]/g, '')) && i > 1 ? w : (w.length <= 2 || LEGAL.has(w)) && !PART.has(w) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  };
  const nice = s => { s = clean(s).replace(/[\s,.;:\-]+$/, ''); return s === s.toUpperCase() ? s.charAt(0) + s.slice(1).toLowerCase() : s; };

  /* Majorations selon la durée du contrat. Hôtels-cafés-restaurants : +10 % de 36 à 39 h, +20 % de 40 à 43 h, +50 % ensuite.
     Ailleurs : +25 % de 36 à 43 h, +50 % ensuite. « inPct » majore les heures au-delà de 35 h déjà prévues au contrat. */
  function majorations(week, hcr) {
    if (week > 35) return { inPct: hcr ? 10 : 25, maj1: hcr ? 20 : 25, tier: Math.max(0, Math.round((43 - week) * 100) / 100), maj2: 50 };
    if (week >= 34.9) return { inPct: 0, maj1: hcr ? 10 : 25, tier: hcr ? 4 : 8, maj2: hcr ? 20 : 50 };
    return { inPct: 0, maj1: 10, tier: Math.round(week / 10), maj2: 25 };
  }
  const HCR = /h[ôo]tels?\s*,?\s*caf[ée]s?\s*,?\s*(?:et\s+)?restaurants?/i;
  /* Nom d'entreprise : un chiffre final fait partie du nom (« SAS Machin 6 »). */
  const company = s => { const n = clean(s).match(/\s(\d)$/); return title(s) + (n ? ' ' + n[1] : ''); };

  function parse(raw) {
    const text = String(raw || '').replace(/\r/g, '').replace(/[ \t]+/g, ' ');
    const flat = text.replace(/\n+/g, ' ').replace(/\s+/g, ' ');
    const out = {}, perks = [], put = (k, v) => { if (v !== '' && v != null && !(k in out)) out[k] = v; };
    const first = (rx, src) => { const m = (src || flat).match(rx); return m || null; };

    /* Type de contrat */
    if (/contrat de mission|travail temporaire|int[ée]rimaire|entreprise de travail temporaire|\bETT\b/i.test(flat)) put('kind', 'interim');
    else if (/dur[ée]e ind[ée]termin[ée]e|\bCDI\b/i.test(flat)) put('kind', 'cdi');
    else if (/dur[ée]e d[ée]termin[ée]e|\bCDD\b/i.test(flat)) put('kind', 'cdd');

    /* Dates */
    let m = first(re(`dates?\\s*:?\\s*${D_}\\s+(?:au|[àa])\\s+${D_}`)) || first(re(`\\bdu\\s+${D_}\\s+au\\s+${D_}`));
    if (m) { put('from', date(m[1])); put('to', date(m[2])); }
    else {
      m = first(re(`(?:prend effet|[àa] compter|commence)\\s*(?:le|du)?\\s*${D_}`)); if (m) put('from', date(m[1]));
      m = first(re(`(?:prendra fin|se terminera|termin[ée]e? le|jusqu'au|au plus tard le)\\s*(?:automatiquement)?\\s*(?:le)?\\s*${D_}`)); if (m) put('to', date(m[1]));
    }
    m = first(re(`souplesse\\s*:?\\s*${D_}\\s+(?:au|[àa])\\s+${D_}`)); if (m) put('flex', date(m[2]));

    /* Heures : hebdomadaires, mensuelles, horaires */
    m = first(re('dur[ée]e hebdo\\w*\\s*:?\\s*(\\d{1,2}(?:[.,]\\d+)?)')) || first(re('(\\d{1,2}(?:[.,]\\d+)?)\\s*(?:heures|hrs|h)\\s*(?:hebdomadaires|par semaine|\\/\\s*semaine)'));
    if (m) put('week', num(m[1]));
    m = first(re('horaires?\\s*:?\\s*(\\d{1,2})\\s*[h:]\\s*(\\d{2})?\\s*[-–à/]+\\s*(\\d{1,2})\\s*[h:]\\s*(\\d{2})?'));
    if (m) { put('start', `${pad(m[1])}:${m[2] || '00'}`); put('end', `${pad(m[3])}:${m[4] || '00'}`); }

    /* Rémunération */
    m = first(re('taux horaire[^0-9]{0,40}?(\\d{1,3}[.,]\\d{1,3})')) || first(re('(\\d{1,3}[.,]\\d{2,3})\\s*(?:eur|euros?|€)\\s*(?:\\/|par)\\s*(?:h|heure)'));
    if (m) put('rate', num(m[1]));
    m = first(re('salaire (?:brut )?(?:mensuel|de base)[^0-9]{0,40}?(\\d[\\d .\\u00a0]*[.,]?\\d*)\\s*(?:euros?|€)[^.]{0,30}?pour\\s*(\\d{2,3}(?:[.,]\\d+)?)\\s*h'));
    if (m && num(m[1]) > 200) { put('monthly', num(m[1])); const hm = num(m[2]); if (hm) {
        /* Un nombre d'heures mensuelles incohérent avec les heures hebdomadaires (erreur de lecture) est écarté. */
        const ok = !out.week || Math.abs(hm - out.week * 52 / 12) < 12;
        /* Plus de 35 h : le salaire du mois contient déjà des heures majorées, à retirer pour retrouver le taux de base. */
        if (ok && hm > 152 && out.week > 35) {
          const p = majorations(out.week, HCR.test(flat)).inPct;
          put('rate', Math.round(num(m[1]) / ((35 + (out.week - 35) * (1 + p / 100)) * 52 / 12) * 10000) / 10000);
          Object.assign(out, majorations(out.week, HCR.test(flat)));
        }
        put('rate', Math.round(num(m[1]) / (ok ? hm : out.week * 52 / 12) * 100) / 100);
        if (!out.week) put('week', Math.round(hm * 12 / 52 * 100) / 100);
      } }
    else {
      m = first(re('(?:salaire|r[ée]mun[ée]ration)[^0-9]{0,40}?(?:mensuel[^0-9]{0,30})?(\\d[\\d .\\u00a0]*[.,]\\d{2})\\s*(?:euros?|€)\\s*(?:bruts?)?\\s*(?:par mois|mensuel|\\/\\s*mois)?'));
      if (m && /mensuel|par mois|\/\s*mois/i.test(m[0] + flat.slice(flat.indexOf(m[0]) - 40, flat.indexOf(m[0])))) put('monthly', num(m[1]));
    }
    if (!out.rate) { m = first(re('salaire de r[ée]f[ée]rence\\s*:?\\s*(\\d{1,3}[.,]\\d{1,3})')); if (m) put('rate', num(m[1])); }
    if (out.monthly && !out.rate) { const wk = out.week || 35; put('rate', Math.round(out.monthly / (wk * 52 / 12) * 100) / 100); }
    m = first(re('IFM\\s*[:\\-]?\\s*(\\d{1,2})\\s*%')) || first(re('indemnit[ée] de (?:fin de (?:contrat|mission)|pr[ée]carit[ée])[^%.]{0,80}?(\\d{1,2})\\s*%'));
    if (m) put('ifm', num(m[1]));
    m = first(re('ICCP\\s*[:\\-]?\\s*(\\d{1,2})\\s*%')) || first(re('cong[ée]s pay[ée]s[^%.]{0,80}?(\\d{1,2})\\s*%'));
    if (m) put('iccp', num(m[1]));
    else if (/dixi[èe]me de la r[ée]mun[ée]ration/i.test(flat)) put('iccp', 10);
    if (out.kind === 'interim') { put('ifm', 10); put('iccp', 10); }
    /* Certains contrats excluent la prime de fin de contrat (job pendant les vacances scolaires, par exemple). */
    if (/(?:n['’]ouvre pas droit|ne (?:donne|b[ée]n[ée]ficie)\w* pas)[^.]{0,80}indemnit[ée] de (?:fin de contrat|pr[ée]carit[ée])/i.test(flat)) out.ifm = 0;
    m = first(re(`p[ée]riode d['’]essai.{0,160}?se terminera le\\s*${D_}`)); if (m) put('trial', 'jusqu’au ' + m[1]);

    /* Poste, entreprise, agence, lieu */
    /* « en qualité de X » : on saute celui du représentant légal (« agissant en qualité de Directeur ») */
    const qualite = () => {
      const g = re('en qualit[ée] de\\s+([^,.\\n]{3,50}?)(?:,|\\.|\\s+niveau|\\s+au |\\s+coefficient|$)', 'gi'); let k;
      while ((k = g.exec(flat))) if (!/agissant\s*$/i.test(flat.slice(Math.max(0, k.index - 14), k.index))) return k;
      return null;
    };
    m = first(re('qualification\\s*:?\\s*([A-ZÉÈÀa-zéèàç\' \\-]{3,50}?)(?:\\s*\\(|\\s+(?:non cadre|cadre)|\\s+(?:Siret|Titre|Pcs|N°)|$)', 'i'))
      || qualite()
      || first(re('(?:poste|fonction|emploi)\\s*:\\s*([^,.\\n]{3,50})'));
    if (m) put('job', nice(m[1]));
    if (out.job && /ci-apr[èe]s|d[ée]nomm/i.test(out.job)) delete out.job;

    m = first(re('convention collective\\s+(?:nationale\\s+)?(?:des?\\s+|du\\s+)?([^.\\n]{4,70})'), text);
    if (m) put('convention', nice(m[1]));
    m = first(re('p[ée]riode d[\'’]essai\\s*:?\\s*(?:de\\s+)?(\\d+\\s*(?:JT|jours?|semaines?|mois))'));
    if (m) put('trial', m[1].replace(/\s+/, ' '));

    m = first(re('situ[ée]s? [àa]\\s+([A-ZÉa-zéèç\' \\-]{3,40}?)(?:\\.|,|$)'));
    if (m) put('place', title(m[1]));
    else {
      m = first(re('lieu (?:de )?mission[ \\t]*:?[ \\t]*([^\\n]{4,60})'), text) || first(re('lieu de travail[ \\t]*:?[ \\t]*([^\\n]{4,60})'), text);
      if (m) put('place', title(m[1].replace(/\s+N°.*$/i, '')));
      if (out.place && !/\d{5}/.test(out.place)) {
        const p = text.match(/lieu (?:de )?mission[^\n]*\n\s*(\d{5}\s+[A-ZÉ][A-ZÉa-zé'\-]{1,25})/i);
        if (p) out.place += ' ' + title(p[1].replace(/^\d{5}\s+/, ''));
      }
    }

    m = first(re('SARL\\s+([A-Z][A-Z0-9 \\-]{3,40}?)\\s+au capital')) || first(re('agence\\s+de\\s+([A-Z][A-Z \\-]{2,30})'), text);
    if (m && out.kind === 'interim') put('agency', title(m[1]));

    /* Entreprise : « Entre les soussignés : SAS X », « Employeur : X », ou nom en majuscules en tête d'un contrat de mission */
    m = first(re('soussign[ée]s?\\s*:?\\s*\\n?\\s*((?:SAS|SARL|SASU|EURL|SA|SNC|SCI|Association)?\\s*[A-ZÉ0-9][A-ZÉ0-9&\' .\\-]{2,50})', 'i'), text);
    if (m && out.kind !== 'interim') put('client', title(m[1]));
    m = first(re('employeur\\s*:\\s*([^\\n,]{3,50})'), text) || first(re('entreprise utilisatrice\\s*:\\s*([^\\n,]{3,50})'), text);
    /* Une phrase de clause (l'entreprise utilisatrice (ci-apres ... est tenue) n'est pas un nom. */
    if (m && !/[(«»]| est | sont |apr[èe]s|doit|tenue/i.test(m[1])) put('client', title(m[1]));
    if (!out.client && out.kind === 'interim') {
      const lines = text.split('\n'), from = lines.findIndex(l => /contrat de mission/i.test(l));
      for (let i = Math.max(0, from); i < lines.length && i < from + 14; i++) {
        for (const seg of lines[i].split(/\s{3,}|[|©!]+/)) {
          const mm = seg.match(/([A-Z][A-Z0-9&'.\-]*(?: [A-Z0-9][A-Z0-9&'.\-]*){1,4})/);
        if (mm && mm[1].length >= 6 && !/AGENCE|FIDERIM|CONTRAT|SARL|SIRET|RCS|AVENUE|RUE |CEDEX|CAPITAL|APE|DPAE|URSSAF|TEL|BOULEVARD/.test(mm[1])) { put('client', title(mm[1])); break; }
        }
        if (out.client) break;
      }
    }

    /* En-tête mal lu : la ligne « SAS Machin » qui précède le numéro Siret. */
    if (!out.client && out.kind !== 'interim') {
      m = text.split(/siret/i)[0].match(/^[ \t]*((?:SAS|SARL|SASU|EURL|SCI|SNC)[ \t]+[A-ZÉ0-9][A-ZÉ0-9&' .\-]{1,40}?)[ \t]*$/m);
      if (m) put('client', company(m[1]));
    }

    /* Avantages et clauses utiles */
    const sentence = rx => { const k = text.match(rx); return k ? clean(k[0]).slice(0, 80) : ''; };
    const addPerk = (l, v) => { if (v && !perks.some(p => p.l === l)) perks.push({ l, v }); };
    const org = v => clean(v).split(/\s+(?:\d+\s*)?(?:rue|avenue|bd|boulevard|place)\b|\s-\s|\s\d{5}/i)[0].trim();
    m = first(new RegExp('(?:caisse de )?pr[ée]voyance(?: \\(et mutuelle\\))?\\s*:?\\s*\\n?\\s*([A-Z0-9]{2,}[^\\n]{2,60})', 'i'), text);
    if (m && /^[A-Z0-9]{2,}/.test(m[1])) addPerk('Prévoyance / mutuelle', title(org(m[1])));
    else if (/mutuelle/i.test(flat)) addPerk('Mutuelle', 'Prévue au contrat');
    m = first(re('caisse (?:de )?retraite\\s*(?:compl[ée]mentaire)?\\s*:?\\s*\\n?\\s*([A-Z0-9]{2,}[^\\n]{2,60})'), text);
    if (m) addPerk('Retraite complémentaire', org(m[1]));
    if (/titres?[- ]restaurant|tickets?[- ]restaurant/i.test(flat)) addPerk('Titres-restaurant', sentence(/titres?[- ]restaurant[^.\n]{0,60}|tickets?[- ]restaurant[^.\n]{0,60}/i) || 'Prévus');
    if (/panier(?:s)?(?: repas)?|indemnit[ée] de repas/i.test(flat)) addPerk('Panier repas', sentence(/(?:indemnit[ée] de repas|panier)[^.\n]{0,60}/i));
    if (/13\s*(?:e|ème|eme)\s*mois|treizi[èe]me mois/i.test(flat)) addPerk('13e mois', 'Prévu');
    if (/navigo|abonnement[^.]{0,30}transport|remboursement[^.]{0,30}transport/i.test(flat)) addPerk('Transport', sentence(/(?:navigo|abonnement[^.]{0,30}transport|remboursement[^.]{0,30}transport)[^.\n]{0,50}/i));
    if (/prime de [a-zéèê ]{3,25}/i.test(flat)) { const k = flat.match(/prime d[ue']\s*(?!fin de mission|pr[ée]carit)[a-zéèê ]{3,25}/i); if (k) addPerk('Prime', clean(k[0]).slice(0, 40)); }
    if (/chaussures|v[êe]tements? de travail|tenue/i.test(flat) && /(?:fournie|fournis|remis|equip)/i.test(flat)) addPerk('Équipement', /chaussures/i.test(flat) ? 'Chaussures de sécurité' : 'Fourni');
    if (/v[ée]hicule/i.test(flat) && /utiliser/i.test(flat)) addPerk('Véhicule', 'Usage professionnel');
    return { found: out, perks, score: Object.keys(out).length };
  }

  /* Lecture d'une fiche de paie : mois, heures payées, brut, net. Les valeurs sont toujours relues par l'utilisateur. */
  const AMOUNT = '((?:\\d{1,3}(?:[\\s\\u00a0]\\d{3})+|\\d{1,6})[.,]\\d{2})(?!\\d)';
  function slip(raw) {
    const flat = String(raw || '').replace(/\r/g, '').replace(/[ \t ]+/g, ' ').replace(/\n+/g, ' ').replace(/\s+/g, ' ');
    const out = {}, put = (k, v) => { if (v && !(k in out)) out[k] = v; };
    const m = flat.match(/p[ée]riode[^0-9]{0,20}(?:du\s*)?\d{1,2}\s*[\/.\-]\s*\d{1,2}\s*[\/.\-]\s*\d{2,4}\s*(?:au|[àa])\s*(\d{1,2}\s*[\/.\-]\s*\d{1,2}\s*[\/.\-]\s*\d{2,4})/i);
    let mo = m && date(m[1]);
    if (!mo) {
      const w = flat.match(/(janvier|f[ée]vrier|mars|avril|mai|juin|juillet|ao[uû]t|septembre|octobre|novembre|d[ée]cembre)\s+(20\d{2})/i);
      if (w) mo = `${w[2]}-${pad(MONTHS[w[1].toLowerCase()] || MONTHS[w[1].toLowerCase().replace('é', 'e').replace('û', 'u')] || 0)}-01`;
    }
    if (mo && /^\d{4}-(0[1-9]|1[0-2])/.test(mo)) put('month', mo.slice(0, 7));
    const amount = rx => { const k = flat.match(new RegExp(rx + '\\s*:?\\s*(?:eur|euros|€)?\\s*' + AMOUNT, 'i')); return k ? num(k[1]) : 0; };
    const base = flat.match(/salaire de base\s*:?\s*(\d{1,3}[.,]\d{2})\s+(\d{1,3}[.,]\d{2,4})\s/i);
    if (base && num(base[1]) < 400) { put('h', num(base[1])); put('rate', num(base[2])); }
    put('net', amount('net [àa] payer avant imp[ôo]t(?: sur le revenu)?') || amount('net pay[ée]') || amount('net [àa] payer'));
    put('brut', amount('(?:salaire|total) brut') || amount('brut'));
    const h = flat.match(/(?:heures? (?:normales?|travaill[ée]es?|pay[ée]es?)|nombre d'heures|salaire de base)\s*:?\s*(\d{1,3}[.,]\d{2})(?!\d)/i);
    if (h && num(h[1]) > 0 && num(h[1]) < 400) put('h', num(h[1]));
    if (!Object.keys(out).length) return { found: out, score: 0 };
    put('cotis', amount('total des cotisations(?: et contributions)?(?: salariales)?'));
    /* Avantage en nature (repas pris) : compté dans le brut, repris ensuite sur le net. */
    const nat = flat.match(/(?:AeN|avantages? en nature)[^\d\-]*\d{1,3}[.,]\d{2}\s+\d{1,3}[.,]\d{2,4}\s+(\d{1,4}[.,]\d{2})/i);
    if (nat) put('nature', num(nat[1]));
    /* Heures sup : lignes « nombre, taux, montant ». Celles déjà prévues au contrat (mensualisées) sont à part. */
    let hs = 0, fixed = 0;
    const rx = /heures? (?:suppl?[a-zé]*\.?|compl[a-zé]*\.?)([^0-9]{0,40}?(?:\d{1,3}\s*%[^0-9]{0,20})?)\s*(\d{1,3}[.,]\d{2})\s+\d{1,3}[.,]\d{2,4}\s+\d{1,4}[.,]\d{2}/gi;
    let l;
    while ((l = rx.exec(flat))) { if (/mensualis|structur/i.test(l[1])) fixed += num(l[2]); else hs += num(l[2]); }
    if (out.rate) out.hs = Math.round(hs * 100) / 100;
    if (out.h) put('week', Math.round((out.h + fixed) * 12 / 52 * 10) / 10);
    /* Congés : acquis, pris, solde — retenus seulement si le calcul tombe juste. */
    const cp = flat.match(/(\d{1,3}[.,]\d{2})\s+(\d{1,3}[.,]\d{2})\s+(-?\s?\d{1,3}[.,]\d{2})\s+net pay[ée]/i);
    if (cp) {
      const [a, b, c] = [num(cp[1]), num(cp[2]), num(cp[3])];
      if (Math.abs(a - b - c) < 0.02) Object.assign(out, { cpAcq: a, cpTaken: b, cpLeft: c });
    }
    const entry = flat.match(/entr[ée]e\s*:?\s*(\d{2}\/\d{2}\/\d{4})/i) || flat.match(/(\d{2}\/\d{2}\/\d{4})\s+\d{1,2}\s*(?:mois|ans?)\b/i);
    if (entry) put('entry', date(entry[1]));
    const who = flat.match(/\b((?:SAS|SARL|SASU|EURL|SCI|SNC) [A-Z0-9][A-Z0-9&' .\-]{1,30}?)\s+\d{1,4},? (?:rue|avenue|bd|boulevard|place|chemin|route|impasse|all[ée]e)\b/i);
    if (who) put('client', company(who[1]));
    const job = flat.match(/emploi\s*:\s*([A-Za-zéèêà' \-]{4,40}?)\s+(?:statut|niveau|echelon|[ée]chelon|coefficient)/i)
      || flat.match(/\b\d{13,15}\s+([A-Za-zéèêà' \-]{4,40}?)\s+(?:Employé|Cadre|Ouvrier|Agent de ma[îi]trise)/);
    if (job && !/:/.test(job[1])) put('job', nice(job[1]));
    if (HCR.test(flat)) put('convention', 'Hôtels, cafés, restaurants');
    return { found: out, score: Object.keys(out).length };
  }
  const isSlip = raw => /bulletin\s+de\s+(?:salaire|paie|paye)|net\s+(?:[àa]\s+payer|pay[ée])/i.test(String(raw || '').replace(/\s+/g, ' '));

  const C_ = { parse, slip, date, isSlip, majorations };
  if (typeof module !== 'undefined') module.exports = C_; else root.CT = C_;
})(this);

'use strict';
/* Lit un contrat PDF sur l'appareil : texte du PDF si présent, sinon reconnaissance des caractères (OCR) du scan.
   Les bibliothèques sont dans vendor/ et ne se chargent qu'au moment de déposer un fichier ; rien ne quitte l'appareil. */
const PDFRead = (() => {
  const MAX_TEXT_PAGES = 8, MAX_OCR_PAGES = 3, MIN_CHARS = 200;
  const loaded = {};
  const load = src => loaded[src] || (loaded[src] = new Promise((ok, fail) => {
    const el = document.createElement('script');
    el.src = src; el.onload = ok; el.onerror = () => { delete loaded[src]; fail(new Error('chargement ' + src)); };
    document.head.appendChild(el);
  }));

  async function open(file) {
    await load('vendor/pdf.min.js');
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js';
    return pdfjsLib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false }).promise;
  }

  async function pageText(page) {
    const content = await page.getTextContent();
    let t = '', y = null;
    for (const it of content.items) {
      if (y !== null && Math.abs(it.transform[5] - y) > 3) t += '\n';
      t += it.str + ' '; y = it.transform[5];
    }
    return t;
  }

  /* Photo ou capture d'un document : lue directement par la reconnaissance des caractères. */
  async function readImage(file, say) {
    say('Préparation de la lecture…', 0.05);
    await load('vendor/tesseract.min.js');
    const bmp = await createImageBitmap(file), k = Math.min(1, 3200 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bmp.width * k); canvas.height = Math.round(bmp.height * k);
    canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const worker = await Tesseract.createWorker('fra', 1, {
      workerPath: 'vendor/worker.min.js', corePath: 'vendor/', langPath: 'vendor/', gzip: false,
      logger: m => { if (m.status === 'recognizing text') say('Lecture de l’image…', 0.1 + 0.85 * m.progress); }
    });
    try { var text = (await worker.recognize(canvas)).data.text; } finally { await worker.terminate(); canvas.width = canvas.height = 0; }
    say('Terminé', 1);
    return { text, ocr: true, pages: 1 };
  }

  /* progress(message, fraction 0..1) ; renvoie { text, ocr, pages } */
  async function read(file, progress) {
    const say = progress || (() => {});
    if (/^image\//.test(file.type)) return readImage(file, say);
    say('Ouverture du PDF…', 0.02);
    const doc = await open(file);
    let text = '';
    for (let i = 1; i <= Math.min(doc.numPages, MAX_TEXT_PAGES); i++) text += (await pageText(await doc.getPage(i))) + '\n';
    if (text.replace(/\s/g, '').length >= MIN_CHARS) return { text, ocr: false, pages: doc.numPages };

    /* Pas de texte : c'est un scan, on le lit comme une image. */
    say('Scan détecté, préparation de la lecture…', 0.05);
    await load('vendor/tesseract.min.js');
    const total = Math.min(doc.numPages, MAX_OCR_PAGES);
    let page = 0;
    const worker = await Tesseract.createWorker('fra', 1, {
      workerPath: 'vendor/worker.min.js', corePath: 'vendor/', langPath: 'vendor/', gzip: false,
      logger: m => { if (m.status === 'recognizing text') say(`Lecture de la page ${page} sur ${total}…`, 0.1 + 0.85 * ((page - 1 + m.progress) / total)); }
    });
    try {
      text = '';
      for (page = 1; page <= total; page++) {
        const p = await doc.getPage(page), viewport = p.getViewport({ scale: 3 });
        const canvas = document.createElement('canvas');
        canvas.width = viewport.width; canvas.height = viewport.height;
        await p.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
        text += (await worker.recognize(canvas)).data.text + '\n';
        canvas.width = canvas.height = 0;
      }
    } finally { await worker.terminate(); }
    say('Terminé', 1);
    return { text, ocr: true, pages: doc.numPages };
  }

  return { read };
})();

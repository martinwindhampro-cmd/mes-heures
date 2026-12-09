'use strict';
/* Coffre à documents : fiches de paie, contrats, autres papiers. Stockés sur l'appareil (IndexedDB), jamais envoyés en ligne. */
const Vault = (() => {
  const NAME = 'mes-heures-docs';
  let dbp = null;
  const db = () => dbp || (dbp = new Promise((ok, fail) => {
    if (!window.indexedDB) return fail(new Error('indisponible'));
    const r = indexedDB.open(NAME, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('meta', { keyPath: 'id' }); r.result.createObjectStore('file', { keyPath: 'id' }); };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => { dbp = null; fail(r.error); };
  }));
  const run = (stores, mode, fn) => db().then(d => new Promise((ok, fail) => {
    const tx = d.transaction(stores, mode), out = fn(tx);
    tx.oncomplete = () => ok(out && out.result !== undefined ? out.result : out);
    tx.onerror = tx.onabort = () => fail(tx.error);
  }));
  const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  /* meta : { jobId, type: 'paie'|'contrat'|'autre', name, month, h, brut, net } */
  async function add(meta, blob) {
    const rec = { ...meta, id: id(), added: Date.now(), size: blob.size, mime: blob.type };
    await run(['meta', 'file'], 'readwrite', tx => { tx.objectStore('meta').put(rec); tx.objectStore('file').put({ id: rec.id, blob }); });
    return rec;
  }
  const list = jobId => run(['meta'], 'readonly', tx => tx.objectStore('meta').getAll()).then(all => all.filter(r => !jobId || r.jobId === jobId).sort((a, b) => (b.month || '').localeCompare(a.month || '') || b.added - a.added));
  const file = i => run(['file'], 'readonly', tx => tx.objectStore('file').get(i)).then(r => r && r.blob);
  const remove = i => run(['meta', 'file'], 'readwrite', tx => { tx.objectStore('meta').delete(i); tx.objectStore('file').delete(i); });
  async function removeJob(jobId) { for (const r of await list(jobId)) await remove(r.id); }
  return { add, list, file, remove, removeJob };
})();

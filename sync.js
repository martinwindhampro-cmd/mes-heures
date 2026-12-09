'use strict';
/* Connexion Google et synchronisation. L'appli reste utilisable sans compte et hors ligne :
   les données vivent d'abord sur l'appareil, puis sont fusionnées avec celles du compte. */
const Sync = (() => {
  const VERSION = '10.8.1';
  const SDK = ['app', 'auth', 'firestore'].map(n => `https://www.gstatic.com/firebasejs/${VERSION}/firebase-${n}-compat.js`);
  let auth = null, ref = null, unsub = null, timer = null, retry = null;
  let user = null, dirty = false, pushing = false, status = 'loading';
  let hooks = {};

  const setStatus = s => { if (s !== status) { status = s; hooks.status && hooks.status(s); } };
  const load = src => new Promise((ok, fail) => {
    const el = document.createElement('script');
    el.src = src; el.onload = ok; el.onerror = () => fail(new Error(src));
    document.head.appendChild(el);
  });

  /* hooks : user(u), remote(état distant ou null) → état fusionné, snapshot() → état local à envoyer, status(s) */
  async function init(h) {
    hooks = h;
    try {
      for (const src of SDK) await load(src);
      firebase.initializeApp(window.FIREBASE_CONFIG);
      auth = firebase.auth();
      /* Prépare la fenêtre de connexion à l'avance : sans ça, la 1re ouverture arrive trop tard après le clic et le navigateur la bloque. */
      auth.getRedirectResult().catch(() => {});
      load('https://accounts.google.com/gsi/client').then(() => hooks.gsi && hooks.gsi()).catch(() => {});
    } catch { setStatus('off'); return; }
    setStatus('out');
    auth.onAuthStateChanged(u => {
      user = u;
      if (u) start(u); else stop();
      hooks.user(u);
    });
    window.addEventListener('online', () => dirty && schedule(300));
  }

  function start(u) {
    stop();
    ref = firebase.firestore().collection('users').doc(u.uid);
    setStatus('syncing');
    unsub = ref.onSnapshot(snap => {
      if (snap.metadata.hasPendingWrites) return;
      const remote = snap.exists ? D.fromCloud(snap.data().data) : null;
      const merged = hooks.remote(remote);
      if (!remote || D.stable(D.sync(merged)) !== D.stable(D.sync(remote))) { dirty = true; schedule(100); }
      else if (!dirty) setStatus('idle');
    }, () => setStatus('wait'));
  }
  function stop() {
    if (unsub) unsub(); unsub = null; ref = null; dirty = false;
    clearTimeout(timer); clearTimeout(retry);
    setStatus(auth ? 'out' : status);
  }

  function schedule(ms) { clearTimeout(timer); timer = setTimeout(push, ms); }
  /* À appeler après chaque modification locale. */
  function changed() { if (!user) return; dirty = true; setStatus('syncing'); schedule(1200); }

  async function push() {
    if (!ref || pushing || !dirty) return;
    pushing = true; dirty = false;
    try {
      const merged = await firebase.firestore().runTransaction(async tx => {
        const snap = await tx.get(ref);
        const remote = snap.exists ? D.fromCloud(snap.data().data) : null;
        const next = remote ? D.merge(hooks.snapshot(), remote) : hooks.snapshot();
        tx.set(ref, { data: D.stable(D.sync(next)), updated: firebase.firestore.FieldValue.serverTimestamp(), v: 2 });
        return next;
      });
      hooks.remote(merged);
      setStatus(dirty ? 'syncing' : 'idle');
    } catch {
      dirty = true; setStatus('wait');
      clearTimeout(retry); retry = setTimeout(() => schedule(0), 20000);
    }
    pushing = false;
    if (dirty && status === 'syncing') schedule(500);
  }

  /* Envoie ce qui reste ; renvoie vrai si tout est parti. */
  async function flush() {
    if (!user) return true;
    if (dirty) { clearTimeout(timer); await push(); }
    return !dirty;
  }

  /* Bouton officiel « Sign in with Google » : pas de fenêtre surgissante ouverte par l'appli, donc pas de blocage. */
  let gisReady = false;
  async function onCredential(r) {
    try { await auth.signInWithCredential(firebase.auth.GoogleAuthProvider.credential(r.credential)); hooks.error(''); }
    catch (e) { hooks.error(e.code || 'erreur'); }
  }
  function button(el) {
    if (!auth || !window.google || !google.accounts || !el) return false;
    if (!gisReady) { google.accounts.id.initialize({ client_id: window.FIREBASE_CONFIG.clientId, callback: onCredential, use_fedcm_for_button: true }); gisReady = true; }
    google.accounts.id.renderButton(el, { theme: 'filled_blue', size: 'large', text: 'signin_with', shape: 'pill', locale: 'fr', width: 260 });
    return true;
  }
  const signOut = () => auth.signOut();

  /* Supprime les données en ligne puis le compte ; une connexion récente est exigée par Google. */
  async function remove() {
    const doc = ref;
    stop();
    await doc.delete();
    await user.delete();
  }

  return { init, changed, flush, button, signOut, remove, status: () => status, user: () => user, pending: () => dirty };
})();

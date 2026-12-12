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
    } catch { back = null; setStatus('off'); return; }
    setStatus('out');
    auth.onAuthStateChanged(u => {
      user = u;
      if (u) start(u); else stop();
      hooks.user(u);
    });
    window.addEventListener('online', () => dirty && schedule(300));
    finish();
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

  /* Connexion en pleine page : on part chez Google puis on revient avec un jeton. Aucune fenêtre surgissante
     ni bouton intégré, que beaucoup de téléphones bloquent sans rien dire. */
  const PENDING = 'mes-heures-oauth';
  const redirectUri = () => location.origin + location.pathname.replace(/index[.]html$/, '');
  const random = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
  function signIn() {
    const state = random(), nonce = random();
    localStorage.setItem(PENDING, JSON.stringify({ state, nonce, at: Date.now() }));
    location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
      client_id: window.FIREBASE_CONFIG.clientId, redirect_uri: redirectUri(), response_type: 'id_token',
      scope: 'openid email profile', state, nonce, prompt: 'select_account'
    }));
  }
  /* Retour de Google : lu dès le chargement puis effacé de l'adresse. N'est accepté que s'il répond
     à une demande faite ici il y a moins d'un quart d'heure (state et nonce). */
  function readReturn() {
    const p = new URLSearchParams(location.hash.slice(1));
    if (!p.get('state') || !(p.get('id_token') || p.get('error'))) return null;
    history.replaceState(null, '', location.pathname + location.search);
    let wait = null;
    try { wait = JSON.parse(localStorage.getItem(PENDING)); } catch {}
    localStorage.removeItem(PENDING);
    if (!wait || wait.state !== p.get('state') || Date.now() - wait.at > 900000) return { error: 'retour non reconnu, réessayez' };
    if (p.get('error')) return p.get('error') === 'access_denied' ? null : { error: p.get('error') };
    const token = p.get('id_token');
    try { if (JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).nonce !== wait.nonce) throw 0; }
    catch { return { error: 'retour non reconnu, réessayez' }; }
    return { token };
  }
  let back = readReturn();
  async function finish() {
    if (!back) return;
    let error = back.error || '';
    if (back.token) {
      try { await auth.signInWithCredential(firebase.auth.GoogleAuthProvider.credential(back.token)); }
      catch (e) { error = e.code || 'erreur'; }
    }
    back = null;
    hooks.error(error);
  }
  const signOut = () => auth.signOut();

  /* Supprime les données en ligne puis le compte ; une connexion récente est exigée par Google. */
  async function remove() {
    const doc = ref;
    stop();
    await doc.delete();
    await user.delete();
  }

  return { init, changed, flush, signIn, returning: () => !!(back && back.token), signOut, remove, status: () => status, user: () => user, pending: () => dirty };
})();

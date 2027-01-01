// Pont avec l'application Mac (mac/SIGMA52.swift). Hors de cette application, ce fichier ne fait rien.
(function () {
  const X = window.__S52, H = window.webkit?.messageHandlers?.sigma; if (!H || !X) return;
  const post = (t, d) => { try { H.postMessage({ t, ...d }); } catch (e) { /* fenêtre en cours de fermeture */ } };
  X.mac = { auto: true };
  const dump = () => { const all = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith('sigma52.')) all[k] = localStorage.getItem(k); } return JSON.stringify({ app: 'SIGMA 52', version: 10, date: new Date().toISOString(), data: all }); };
  // Chaque changement est recopié dans un fichier du Mac : la progression survit à un nettoyage du stockage web.
  let tb = 0; const later = () => { clearTimeout(tb); tb = setTimeout(() => post('backup', { json: dump() }), 2500); }, save0 = X.Store.save; X.Store.save = function (k) { save0.call(this, k); later(); };
  window.print = () => post('print');
  const look = () => { const c = getComputedStyle(document.body).backgroundColor.match(/[\d.]+/g); if (c) post('theme', { r: +c[0], g: +c[1], b: +c[2] }); };
  new MutationObserver(look).observe(document.documentElement, { attributes: true }); new MutationObserver(look).observe(document.body, { attributes: true }); matchMedia('(prefers-color-scheme: dark)').addEventListener('change', look);
  window.S52Mac = {
    dump,
    // Nouvelles mains trouvées dans le dossier de la room. Pendant un exercice, le débrief attend sur l'accueil.
    importText(text) { const during = X.getTab() === 'voie' && X.vx.ses; return X.importHands(text, !!during); },
    act(a, d) { if (a === 'suite') { const n = X.voieNext(); return ACT(n.act); } return ACT(a, d); },
    restore(json) { const j = JSON.parse(json); if (j.app !== 'SIGMA 52' || !j.data) throw new Error('Ce fichier n\'est pas une sauvegarde SIGMA 52.'); for (const [k, v] of Object.entries(j.data)) if (k.startsWith('sigma52.') && typeof v === 'string') localStorage.setItem(k, v); setTimeout(() => location.reload(), 50); return true; },
  };
  window.S52Mac.fuse = (json) => X.fuseFile(json);
  const ACT = (a, d) => { if (typeof X.ACT[a] !== 'function') return false; X.ACT[a]({ dataset: d || {}, textContent: '' }); return true; };
  addEventListener('load', () => setTimeout(() => { look(); post('ready'); }, 100));
})();

// Ton niveau : un joueur simulé se trompe aussi souvent que toi sur les cinq compétences qui coûtent le plus. Combien garde-t-il de ce que la méthode rapporte ?
// 0 : il fait toutes les erreurs. 100 : il n'en fait aucune. Modèle ajusté par tools/build_niveau.js.
(function (root) {
  const D = root.NiveauData || require('./niveau_data.js'), SK = D.sk;
  const pred = (e) => e.reduce((s, x, i) => s + x * D.w[i], 0), LOW = pred(SK.map(() => 1));
  const P0 = 0.2;
  // Fréquence d'erreur estimée sur chaque compétence, d'après la maîtrise mesurée par les exercices et tes vraies mains.
  const rates = (s) => SK.map((id) => { const k = s.k?.[id]; if (!k || !k.n) return k?.m ? 0.05 : s.start === 'bases' ? 0.7 : 1; return Math.max(0, Math.min(1, (1 - k.p) / (1 - P0))); });
  const score = (e) => Math.max(0, Math.min(100, 100 * (1 - pred(e) / LOW))), bb = (e) => pred(e);
  // Ce que chaque compétence rapporterait si elle devenait solide, tout le reste égal.
  function gains(e) { const s0 = score(e); return SK.map((id, i) => { const z = e.slice(); z[i] = Math.min(z[i], 0.05); return { id, e: e[i], g: score(z) - s0 }; }).sort((a, b) => b.g - a.g); }
  const api = { SK, rates, score, bb, gains, LOW, D };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Niveau = api;
})(typeof window !== 'undefined' ? window : globalThis);

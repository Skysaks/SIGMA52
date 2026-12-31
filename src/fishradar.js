// Radar à fish : reconnaître le type d'un joueur à partir de ce qu'on voit vraiment à une table (aucune carte cachée).
// Chaque action visible est un indice ; son poids (rapport de vraisemblance) est mesuré sur des mains simulées par
// tools/build_fishradar.js (src/fishradar_data.js). Classifieur bayésien naïf : probabilités par type après chaque main.
(function (root) {
  const E = root.Engine || require('./engine.js');
  const TS = root.TableSim || require('./table.js');
  const DATA = () => root.FishRadarData || (typeof require !== 'undefined' ? (() => { try { return require('./fishradar_data.js'); } catch (e) { return null; } })() : null);
  const TYPES = ['station', 'maniaque', 'nit', 'reg'];
  const LABEL = { station: 'Fish passif', maniaque: 'Maniaque', nit: 'Très serré', reg: 'Régulier' };
  // Indices : clé → texte lisible. Une main donne une liste d'indices par joueur.
  const SIGN = {
    'pre:limp': 'entre en payant la blinde (limp)', 'pre:call': 'paie une relance', 'pre:open': 'ouvre en relançant', 'pre:3bet': 'sur-relance', 'pre:fold': 'se couche avant le flop', 'pre:check': 'parole en grosse blinde',
    'bet:call': 'paie une mise après le flop', 'bet:fold': 'se couche face à une mise', 'bet:raise': 'relance après le flop',
    'free:check': 'dit parole', 'free:small': 'mise petit (moins de la moitié du pot)', 'free:mid': 'mise moyen', 'free:big': 'mise gros (75 % du pot ou plus)',
    'show:junk': 'montre une main qu\'il n\'aurait pas dû jouer', 'show:ok': 'montre une main normale', 'show:top': 'montre une très grosse main',
  };
  const GROUP = (k) => k.split(':')[0];
  // Indices laissés par le joueur i pendant la main terminée t.
  function signs(t, i) {
    const p = t.players[i], out = []; let raised = 0;
    for (const s of t.seq.filter((x) => x.street === 'pre')) {
      if (s.i === i) out.push(s.final === 'fold' ? 'pre:fold' : s.final === 'check' ? 'pre:check' : s.final === 'call' ? (raised ? 'pre:call' : 'pre:limp') : raised ? 'pre:3bet' : 'pre:open');
      if (s.final === 'raise') raised++;
    }
    for (const a of p.acts.filter((x) => x.street !== 'pre')) {
      if (a.toCall > 1e-9) out.push('bet:' + (a.final === 'raise' ? 'raise' : a.final === 'call' ? 'call' : 'fold'));
      else out.push(a.final === 'raise' ? (a.size < 0.48 ? 'free:small' : a.size < 0.75 ? 'free:mid' : 'free:big') : 'free:check');
    }
    if (t.result && t.result[i].showed) { const x = TS.handPct(p.cards); out.push(x > 0.42 ? 'show:junk' : x < 0.08 ? 'show:top' : 'show:ok'); }
    return out;
  }
  // Une main d'observation. Un humain n'est pas un robot : une main sur cinq, chaque joueur sort de son profil (NOISE), et l'exercice
  // comme la mesure en tiennent compte. real[i] = vrai type du siège i ; le héros (siège 0) joue la méthode ou se couche.
  const NOISE = 0.2;
  function playHand(t, real, r, hero) {
    t.players.forEach((p, i) => { p.stack = t.startStack; if (i) p.profile = r() < NOISE ? TYPES[(r() * 4) | 0] : real[i]; });
    t.newHand(); let g = 0;
    while (!t.done && g++ < 400) { t.runBots(); if (!t.done) { if (hero) hero(t); else t.act(t.legal().canCheck ? 'check' : 'fold'); } }
    t.players.forEach((p, i) => { if (i) p.profile = real[i]; });
    return t.players.map((_, i) => (i ? signs(t, i) : []));
  }
  // Table d'exercice : cinq adversaires, au moins un fish.
  function lineup(r) { const L = ['station', 'reg', 'nit', r() < 0.6 ? 'maniaque' : 'reg', r() < 0.35 ? 'station' : 'reg']; for (let i = 4; i > 0; i--) { const j = (r() * (i + 1)) | 0; [L[i], L[j]] = [L[j], L[i]]; } return L; }
  const PRIOR = { station: 0.4, maniaque: 0.12, nit: 0.18, reg: 0.3 };
  const start = (prior = PRIOR) => Object.fromEntries(TYPES.map((k) => [k, Math.log(prior[k])]));
  function update(st, list, D = DATA()) { for (const s of list) for (const k of TYPES) st[k] += Math.log(D.p[k][s] || 0.003); return st; }
  function post(st) { const m = Math.max(...TYPES.map((k) => st[k])), e = TYPES.map((k) => Math.exp(st[k] - m)), z = e.reduce((a, b) => a + b, 0); return Object.fromEntries(TYPES.map((k, j) => [k, e[j] / z])); }
  // Force d'un indice pour « fish passif » : combien de fois il est plus fréquent chez lui que chez les autres.
  function ratio(s, D = DATA()) { const o = TYPES.filter((k) => k !== 'station'), w = o.reduce((a, k) => a + PRIOR[k], 0); return D.p.station[s] / o.reduce((a, k) => a + (PRIOR[k] / w) * D.p[k][s], 0); }
  const api = { TYPES, LABEL, SIGN, GROUP, PRIOR, NOISE, signs, playHand, lineup, start, update, post, ratio, get data() { return DATA(); } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FishRadar = api;
})(typeof window !== 'undefined' ? window : globalThis);

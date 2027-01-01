// Et si ? La même situation, rejouée des centaines de fois avec chaque choix. Seul contre un adversaire, après le flop.
// Ses cartes sont tirées dans ce qu'il tient d'habitude après ces actions ; il continue selon son type, toi selon la méthode.
// Les mêmes cartes servent à tous les choix : l'écart vient de la décision, pas du tirage.
(function (root) {
  const req = (n, f) => root[n] || require(f);
  const E = req('Engine', './engine.js'), TS = req('TableSim', './table.js'), PB = req('Playbook', './playbook.js'), L = req('Lire', './lire.js');
  const copy = (t, r) => { const o = Object.create(Object.getPrototypeOf(t)); for (const k of Object.keys(t)) if (!['r', 'history', 'lines', 'log', 'acted', 'session', 'busted', 'players', 'aggrPrev'].includes(k)) o[k] = Array.isArray(t[k]) ? t[k].map((x) => (x && typeof x === 'object' ? { ...x } : x)) : t[k] && typeof t[k] === 'object' ? { ...t[k] } : t[k]; o.players = t.players.map((p) => ({ ...p, cards: p.cards.slice(), acts: p.acts.slice() })); o.acted = new Set(t.acted); o.r = r; o.history = []; o.lines = []; o.log = []; o.busted = []; o.session = { hands: 0, net: 0 }; o.rebuy = true; return o; };
  // Prépare une série : rend une fonction qui joue k coups de plus, pour ne jamais bloquer l'écran.
  function series(t, opts, seed = 1) {
    if (t.street === 'pre' || t.toAct !== 0) return null; const opp = t.players.map((_, i) => i).filter((i) => i && t.players[i].inHand); if (opp.length !== 1) return null; const v = opp[0], p = t.players[v], type = TS.kindOf(TS.PROFILES[p.profile], p.profile), line = L.lineOf(t, v), h = t.players[0].cards, R = line && L.range(type, line, t.board, h); if (!R || R.length < 12) return null;
    const S = opts.map(() => []), s0 = t.players[0].stack, W = R.map((x) => x[2] ?? 1), TW = W.reduce((a, b) => a + b, 0), dead = new Set([...h, ...t.board]); let n = 0;
    const one = () => {
      const r = E.rng(seed * 7919 + n * 104729 + 13); for (let k = 0; k < 4; k++) r(); let x = r() * TW, j = 0; while (j < R.length - 1 && (x -= W[j]) > 0) j++; const c = [R[j][0], R[j][1]], D = []; for (let k = 0; k < 52; k++) if (!dead.has(k) && k !== c[0] && k !== c[1]) D.push(k); for (let i = D.length - 1; i > 0; i--) { const q = (r() * (i + 1)) | 0; [D[i], D[q]] = [D[q], D[i]]; } const sd = (r() * 1e9) | 0;
      opts.forEach((o, k) => { const u = copy(t, E.rng(sd)); u.players[v].cards = c.slice(); u.deck = D.slice(); u.act(o.type, o.to || 0); let g = 0; while (!u.done && g++ < 60) { u.runBots(); if (!u.done) PB.play(u, 0, {}); } S[k].push(u.players[0].stack - s0); }); n++;
    };
    return { run(k) { for (let i = 0; i < k; i++) one(); return sum(S, n, t.pot); }, type, range: R.length };
  }
  const mean = (a) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
  function sum(S, n, pot) {
    const m = S.map(mean), b = m.indexOf(Math.max(...m)), row = m.map((ev, k) => { const d = S[b].map((x, i) => x - S[k][i]), md = mean(d), sd = Math.sqrt(mean(d.map((x) => (x - md) ** 2)) / Math.max(1, n)); return { ev, gap: md, se: sd, tie: k === b || md < 2 * sd || md < Math.max(0.25, 0.05 * pot), win: S[k].filter((x) => x > 0.005).length / n, lose: S[k].filter((x) => x < -0.005).length / n, worst: Math.min(...S[k]), top: Math.max(...S[k]) }; }); return { n, best: b, row, S };
  }
  const api = { series };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.EtSi = api;
})(typeof window !== 'undefined' ? window : globalThis);

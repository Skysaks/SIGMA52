// Tapis ou couché à plusieurs joueurs (tournoi, tapis de 4 à 15 bb) : premier à entrer, 1 à 8 joueurs derrière.
// Équilibre calculé par tools/build_pushfold.js (src/pushfold_data.js) sous une hypothèse standard : un seul joueur paie au plus.
// En jetons (chipEV) : près des places payées, paie plus serré (ICM).
(function (root) {
  const E = root.Engine || require('./engine.js');
  const SV = root.Solver || require('./solver.js');
  const N = 169;
  const DATA = () => root.PushFoldData || (typeof require !== 'undefined' ? (() => { try { return require('./pushfold_data.js'); } catch (e) { return null; } })() : null);

  // Un coup : k joueurs derrière (les deux derniers sont SB et BB ; k = 1 : petite blinde contre grosse blinde), tapis S, ante totale A.
  const kindOf = (k, j) => (j === k - 1 ? 'BB' : j === k - 2 ? 'SB' : '-');
  const posted = (kd) => (kd === 'BB' ? 1 : kd === 'SB' ? 0.5 : 0);
  // EV du tapis, par rapport à se coucher, pour la main i.
  function evPush(i, S, k, A, calls) {
    const CNT = SV.CNT, EQ = SV.EQ, sb = k === 1; let reach = 1, ev = 0;
    for (let j = 0; j < k; j++) {
      const kd = kindOf(k, j), C = calls[j]; let den = 0, w1 = 0, e1 = 0;
      for (let h = 0; h < N; h++) { const w = CNT[i * N + h]; den += w; if (C[h]) { w1 += w * C[h]; e1 += w * C[h] * EQ[i * N + h]; } }
      const pc = w1 / den, e = w1 ? e1 / w1 : 0, pot = 2 * S + 1.5 + A - posted(kd) - (sb ? 0.5 : 0);
      ev += reach * pc * (e * pot - S + (sb ? 0.5 : 0)); reach *= 1 - pc;
    }
    return ev + reach * (1.5 + A);
  }
  // EV de payer, par rapport à se coucher, pour la main i du joueur j derrière.
  function evCall(i, S, k, A, j, push) {
    const kd = kindOf(k, j), p = posted(kd);
    return SV.eqVsRange(i, push) * (2 * S + 1.5 + A - p - (k === 1 ? 0.5 : 0)) - (S - p);
  }
  function solve(S, k, A = 1, iters = 80) {
    SV.init();
    let P = new Float64Array(N).fill(0.4); const C = Array.from({ length: k }, () => new Float64Array(N).fill(0.15));
    for (let t = 1; t <= iters; t++) {
      const st = 1 / (1 + t * 0.5);
      for (let j = 0; j < k; j++) for (let i = 0; i < N; i++) C[j][i] += ((evCall(i, S, k, A, j, P) > 0 ? 1 : 0) - C[j][i]) * st;
      for (let i = 0; i < N; i++) P[i] += ((evPush(i, S, k, A, C) > 0 ? 1 : 0) - P[i]) * st;
    }
    return { push: Array.from(P, (x) => (x > 0.5 ? 1 : 0)), call: C.map((c) => Array.from(c, (x) => (x > 0.5 ? 1 : 0))) };
  }
  const hexOf = (v) => { let s = ''; for (let i = 0; i < N; i += 4) s += ((v[i] ? 8 : 0) | (v[i + 1] ? 4 : 0) | (v[i + 2] ? 2 : 0) | (v[i + 3] ? 1 : 0)).toString(16); return s; };
  const ofHex = (s) => { const v = new Array(N).fill(0); for (let i = 0; i < N; i++) v[i] = (parseInt(s[i >> 2], 16) >> (3 - (i & 3))) & 1; return v; };
  const near = (L, x) => L.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a));
  const cache = {};
  function get(S, k, A = 1) {
    const D = DATA(); if (!D) return null;
    const s = near(D.stacks, S), kk = Math.max(1, Math.min(8, k)), key = `${A ? 1 : 0}|${s}|${kk}`;
    return cache[key] || (cache[key] = { S: s, k: kk, A: A ? 1 : 0, push: ofHex(D.t[key][0]), call: D.t[key].slice(1).map(ofHex) });
  }
  const pct = (v) => { SV.init(); return v.reduce((a, x, i) => a + x * SV.W[i], 0) / 1326; };
  // Écriture courte d'un ensemble de mains : « 22+, A2s+, KTs+, AJo+ ».
  function notation(v) {
    const has = (h) => !!v[E.ALL169.indexOf(h)], R = 'AKQJT98765432', out = [];
    const runs = (list, fmt) => { let a = -1; list.forEach((ok, i) => { if (ok && a < 0) a = i; if ((!ok || i === list.length - 1) && a >= 0) { const b = ok ? i : i - 1; out.push(fmt(a, b)); a = -1; } }); };
    runs([...R].map((r) => has(r + r)), (a, b) => (a === b ? R[a] + R[a] : a === 0 ? R[b] + R[b] + '+' : `${R[a]}${R[a]}-${R[b]}${R[b]}`));
    for (const s of ['s', 'o']) for (let i = 0; i < 12; i++) { const low = [...R].slice(i + 1); runs(low.map((r) => has(R[i] + r + s)), (a, b) => (a === b ? R[i] + low[a] + s : a === 0 ? R[i] + low[b] + s + '+' : `${R[i]}${low[a]}${s}-${R[i]}${low[b]}${s}`)); }
    return out.join(', ');
  }
  const api = { solve, evPush, evCall, get, pct, notation, hexOf, ofHex, kindOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.PushFold = api;
})(typeof window !== 'undefined' ? window : globalThis);

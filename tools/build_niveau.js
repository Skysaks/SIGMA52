// Ton niveau : combien gagne (ou perd) un joueur qui se trompe à telle fréquence sur chaque compétence ?
// On tire des joueurs au hasard (une fréquence d'erreur par compétence), on les fait jouer aux mêmes tables de micro-limites, puis on ajuste un modèle simple.
// Usage : node tools/build_niveau.js sim <joueurs> <mains par joueur> <graine> > fichier.jsonl   puis   node tools/build_niveau.js fit fichiers… (écrit src/niveau_data.js)
const fs = require('fs'), path = require('path'), E = require('../src/engine.js'), TS = require('../src/table.js'), PB = require('../src/playbook.js'), { POOL, RAKE } = require('./measure_playbook.js');
const SK = ['valeur', 'payer', 'bluff', 'iso', 'fish']; // « Jouer trop de mains » et « payer trop de relances » sont exclus : ces robots paient tant après le flop que l'erreur y est masquée
const pick = (r, P) => { let x = r(); for (const [k, w] of P) { x -= w; if (x <= 0) return k; } return P[0][0]; };
// Une table de 100 mains : mêmes cartes pour tous les joueurs qui passent par la table b.
function block(e, b) {
  const r = E.rng(7919 + b), L = Array.from({ length: 5 }, () => pick(r, POOL.micro)), t = new TS.Table({ lineup: L, random: r, sb: 0.5, bb: 1, stack: 100 }), q = E.rng(b * 31 + 5), [rk, cap] = RAKE.micro; let net = 0;
  for (let h = 0; h < 100; h++) {
    t.r = E.rng(1e6 + b * 100 + h); t.players.forEach((p) => (p.stack = 100)); t.newHand(); let g = 0;
    while (!t.done && g++ < 400) { t.runBots(); if (!t.done) { const lk = new Set(); SK.forEach((k, i) => { if (q() < e[i]) PB.SKILLS[k].forEach((x) => lk.add(x)); }); PB.play(t, 0, { leaks: lk }); } }
    const p = t.players[0]; let x = p.stack - p.start; const won = x + p.total; if (t.board.length >= 3 && won > 0 && t.street !== 'pre') x -= Math.min(cap, rk * t.pot) * Math.min(1, won / t.pot); net += x;
  }
  return net;
}
const draw = (r) => SK.map(() => { const u = r(); return u < 0.25 ? 0 : u < 0.4 ? 1 : r(); });
const feats = (e) => [1, ...e]; // additif : un modèle avec interactions ne prédit pas mieux hors échantillon (20,5 contre 20,5 bb/100 sur 7 plis)
function solve(A, b) { const n = b.length, M = A.map((r, i) => [...r, b[i]]); for (let i = 0; i < n; i++) { let p = i; for (let k = i + 1; k < n; k++) if (Math.abs(M[k][i]) > Math.abs(M[p][i])) p = k; [M[i], M[p]] = [M[p], M[i]]; for (let k = 0; k < n; k++) if (k !== i) { const f = M[k][i] / M[i][i]; for (let j = i; j <= n; j++) M[k][j] -= f * M[i][j]; } } return M.map((r, i) => r[n] / r[i]); }
if (require.main === module) {
  const [, , cmd, ...a] = process.argv;
  if (cmd === 'sim') { const [n, hands, seed] = a.map(Number), r = E.rng(seed * 104729), B = hands / 100; for (let k = 0; k < n; k++) { const e = draw(r), b0 = (k * B + seed * 1e5) | 0; let net = 0; for (let b = 0; b < B; b++) net += block(e, b0 + b) - block(SK.map(() => 0), b0 + b); console.log(JSON.stringify({ e: e.map((x) => +x.toFixed(3)), d: +(net / (B)).toFixed(3) })); } }
  if (cmd === 'base') { const [n, seed] = a.map(Number); let s = 0, s2 = 0; const z = SK.map(() => 0); for (let b = 0; b < n; b++) { const x = block(z, seed * 1e5 + b); s += x; s2 += x * x; } console.log(JSON.stringify({ base: s / n, se: Math.sqrt((s2 / n - (s / n) ** 2) / n), hands: n * 100 })); }
  if (cmd === 'fit') {
    const D = [], bases = []; for (const f of a) for (const l of fs.readFileSync(f, 'utf8').trim().split('\n')) { const x = JSON.parse(l); x.base !== undefined ? bases.push(x) : D.push(x); } const test = D.filter((_, i) => i % 5 === 0), tr = D.filter((_, i) => i % 5);
    const fit = (S) => { const F = S.map((x) => feats(x.e).slice(1)), n = F[0].length, A = Array.from({ length: n }, () => new Array(n).fill(0)), b = new Array(n).fill(0); F.forEach((f, k) => { for (let i = 0; i < n; i++) { b[i] += f[i] * S[k].d; for (let j = 0; j < n; j++) A[i][j] += f[i] * f[j]; } }); for (let i = 0; i < n; i++) A[i][i] += 0.5; return solve(A, b); };
    const pred = (w, e) => feats(e).slice(1).reduce((s, x, i) => s + x * w[i], 0), err = (w, S) => Math.sqrt(S.reduce((s, x) => s + (pred(w, x.e) - x.d) ** 2, 0) / S.length), w1 = fit(tr), m = test.reduce((s, x) => s + x.d, 0) / test.length, sd = Math.sqrt(test.reduce((s, x) => s + (x.d - m) ** 2, 0) / test.length), w = fit(D), hb = bases.reduce((s, x) => s + x.hands, 0), base = bases.reduce((s, x) => s + x.base * x.hands, 0) / hb;
    const sx = SK.map((_, i) => { const m = D.reduce((s, x) => s + x.e[i], 0) / D.length; return Math.sqrt(D.reduce((s, x) => s + (x.e[i] - m) ** 2, 0)); }), rs = err(w, D); const out = { sk: SK, se: sx.map((x) => +(rs / x).toFixed(1)), base: +base.toFixed(2), w: w.map((x) => +x.toFixed(3)), players: D.length, hands: D.length * (+process.env.HPP || 3000), rmse: +err(w1, test).toFixed(1), sd: +sd.toFixed(1) }; console.error(JSON.stringify(out)); SK.forEach((k, i) => { const e = SK.map(() => 0); e[i] = 1; console.error(k, pred(w, e).toFixed(1)); }); console.error('tout', pred(w, SK.map(() => 1)).toFixed(1));
    fs.writeFileSync(path.join(__dirname, '../src/niveau_data.js'), `// Généré par tools/build_niveau.js : résultat d'un joueur simulé selon ses fréquences d'erreur, aux micro-limites.\n(function (root) {\n  const D = ${JSON.stringify(out)};\n  if (typeof module !== 'undefined' && module.exports) module.exports = D; else root.NiveauData = D;\n})(typeof window !== 'undefined' ? window : globalThis);\n`);
  }
}
module.exports = { SK, block, draw, feats };

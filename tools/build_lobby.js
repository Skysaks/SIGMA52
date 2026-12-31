// Tables de lobby : statistiques visibles (joueurs par flop, pot moyen) et gain mesuré de la méthode SIGMA pour des compositions variées.
// Usage : node tools/build_lobby.js [mains par table] → src/lobby_data.js
const fs = require('fs'), path = require('path'), E = require('../src/engine.js'), TS = require('../src/table.js'), M = require('./measure_playbook.js');
const N = +process.argv[2] || 20000, r = E.rng(52), T = ['station', 'reg', 'nit', 'maniaque', 'amateur_audacieux'], out = [], seen = new Set();
const MIX = [[0.05, 0.6, 0.25, 0.05, 0.05], [0.2, 0.4, 0.2, 0.1, 0.1], [0.35, 0.25, 0.15, 0.1, 0.15], [0.5, 0.2, 0.1, 0.1, 0.1], [0.1, 0.25, 0.55, 0.05, 0.05], [0.15, 0.3, 0.1, 0.35, 0.1]];
const pick = (w) => { let x = r(); for (let i = 0; i < T.length; i++) { x -= w[i]; if (x <= 0) return T[i]; } return 'reg'; };
for (let k = 0; out.length < 48 && k < 400; k++) {
  const L = Array.from({ length: 5 }, () => pick(MIX[k % MIX.length])), id = L.join(); if (seen.has(id)) continue; seen.add(id);
  // Ce qu'affiche un lobby : part de joueurs qui voient le flop, pot moyen (sans le héros : il ne joue pas encore).
  const t = new TS.Table({ lineup: L, random: E.rng(900 + k), sb: 0.5, bb: 1, stack: 100 }); let fl = 0, pot = 0, H = 1500;
  for (let h = 0; h < H; h++) { t.players.forEach((p) => (p.stack = 100)); t.newHand(); let g = 0, saw = 0; while (!t.done && g++ < 300) { t.runBots(); if (!t.done) t.act(t.legal().canCheck ? 'check' : 'fold'); } for (let i = 1; i < 6; i++) if (t.players[i].acts.some((a) => a.street !== 'pre')) saw++; fl += saw / 5; pot += t.pot; }
  const m = M.cash({ mode: 'micro', hands: N, seed: 31, lineup: L });
  out.push({ L: L.map((x) => T.indexOf(x)).join(''), fl: +(fl / H).toFixed(3), pot: +(pot / H).toFixed(1), wr: +m.wr.toFixed(1), se: +m.se.toFixed(1) }); console.log(id, out[out.length - 1]);
}
fs.writeFileSync(path.join(__dirname, '../src/lobby_data.js'), `// Généré par tools/build_lobby.js (${N} mains par table). Ne pas éditer à la main.\n(function (root) { const D = ${JSON.stringify({ types: T, hands: N, tables: out })};\n  if (typeof module !== 'undefined' && module.exports) module.exports = D; else root.LobbyData = D;\n})(typeof window !== 'undefined' ? window : globalThis);\n`);

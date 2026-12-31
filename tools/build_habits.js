// Habitudes des joueurs : pour chaque type et chaque ligne de jeu, ce que le joueur tient vraiment à ce moment (cartes connues du simulateur).
// Usage : node tools/build_habits.js run <mains> <graine> <sortie.json>   puis   node tools/build_habits.js merge a.json b.json …
const fs = require('fs'), path = require('path'), E = require('../src/engine.js'), TS = require('../src/table.js'), PB = require('../src/playbook.js'), L = require('../src/lire.js');
const T = ['station', 'maniaque', 'nit', 'reg'], P = [0.4, 0.2, 0.16, 0.24];
if (process.argv[2] === 'run') {
  const [, , , N, seed, out] = process.argv, H = {}, PRE = {}, SD = {}; let n = 0;
  const pick = (r) => { let x = r(); for (let i = 0; i < 4; i++) { x -= P[i]; if (x <= 0) return T[i]; } return 'reg'; };
  for (let b = 0; n < +N; b++) {
    const r = E.rng(+seed * 1e6 + b), t = new TS.Table({ lineup: Array.from({ length: 5 }, () => pick(r)), random: r, sb: 0.5, bb: 1, stack: 100 });
    for (let h = 0; h < 50; h++, n++) {
      t.players.forEach((p) => (p.stack = 100)); t.newHand(); let g = 0; while (!t.done && g++ < 400) { t.runBots(); if (!t.done) PB.play(t, 0, {}); }
      for (let i = 1; i < 6; i++) {
        const p = t.players[i], role = L.preRole(t.seq, i); if (!role) continue; const ty = p.profile, pk = ty + role; (PRE[pk] = PRE[pk] || new Array(169).fill(0))[E.ALL169.indexOf(E.abstractOf(p.cards[0], p.cards[1]))]++;
        let key = role; for (const [st, len] of [['flop', 3], ['turn', 4], ['river', 5]]) { const a = p.acts.filter((x) => x.street === st); if (!a.length) break; const k = L.streetTok(a); if (k === 'f') break; key += '|' + k; const c = L.catOf(p.cards, t.board.slice(0, len)); for (const kk of [ty + ':' + key, '?:' + key]) { const x = (H[kk] = H[kk] || [0, 0, 0, 0, 0, 0]); x[c]++; } }
      }
    }
  }
  fs.writeFileSync(out, JSON.stringify({ n, H, PRE })); console.log(n, Object.keys(H).length);
} else {
  const all = process.argv.slice(3).map((f) => JSON.parse(fs.readFileSync(f, 'utf8'))), H = {}, PRE = {}; let n = 0;
  for (const a of all) { n += a.n; for (const [k, v] of Object.entries(a.H)) { const x = (H[k] = H[k] || v.map(() => 0)); v.forEach((c, i) => (x[i] += c)); } for (const [k, v] of Object.entries(a.PRE)) { const x = (PRE[k] = PRE[k] || v.map(() => 0)); v.forEach((c, i) => (x[i] += c)); } }
  // Une habitude est gardée à partir de 300 observations ; répartition en ‰.
  const h = {}; for (const [k, v] of Object.entries(H)) { const s = v.reduce((a, b) => a + b, 0); if (s >= 300) h[k] = [...v.map((c) => Math.round((c / s) * 1000)), s]; }
  const pre = {}; for (const [k, v] of Object.entries(PRE)) { const w = v.map((c, i) => c / E.combos(E.ALL169[i]).length), m = Math.max(...w); if (v.reduce((a, b) => a + b, 0) >= 300) pre[k] = w.map((x) => '0123456789abcdefghijklmnopqrstuvwxyz'[Math.round((x / m) * 35)]).join(''); }
  fs.writeFileSync(path.join(__dirname, '../src/habits_data.js'), `// Généré par tools/build_habits.js (${n} mains simulées). Ne pas éditer à la main.\n(function (root) {\n  const D = ${JSON.stringify({ hands: n, h, pre })};\n  if (typeof module !== 'undefined' && module.exports) module.exports = D; else root.HabitsData = D;\n})(typeof window !== 'undefined' ? window : globalThis);\n`);
  console.log(n, 'mains', Object.keys(h).length, 'habitudes', Object.keys(pre).length, 'ranges');
}

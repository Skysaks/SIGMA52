// Mesure les indices visibles par type de joueur, puis la vitesse à laquelle on reconnaît chaque type. Usage : node tools/build_fishradar.js [mains]
const fs = require('fs'), path = require('path');
const E = require('../src/engine.js'), TS = require('../src/table.js'), PB = require('../src/playbook.js'), FR = require('../src/fishradar.js');
const N = +process.argv[2] || 60000, KEYS = Object.keys(FR.SIGN);
const cnt = Object.fromEntries(FR.TYPES.map((k) => [k, Object.fromEntries(KEYS.map((s) => [s, 0]))]));
const hero = (t) => PB.play(t, 0);
for (let b = 0; b < N / 200; b++) { const r = E.rng(31000 + b), L = FR.lineup(r), real = [null, ...L], t = new TS.Table({ lineup: L, random: r, sb: 0.5, bb: 1, stack: 100 }); for (let h = 0; h < 200; h++) FR.playHand(t, real, r, hero).forEach((g, i) => g.forEach((s) => cnt[real[i]][s]++)); }
const p = {};
for (const k of FR.TYPES) { p[k] = {}; const g = {}; for (const s of KEYS) g[FR.GROUP(s)] = (g[FR.GROUP(s)] || 0) + cnt[k][s] + 2; for (const s of KEYS) p[k][s] = +((cnt[k][s] + 2) / g[FR.GROUP(s)]).toFixed(4); }
const D = { p, hands: N };
// Vitesse de reconnaissance : 1 500 tables neuves, probabilité du vrai type et exactitude après n mains.
const marks = [6, 12, 18, 30, 60], acc = Object.fromEntries(marks.map((m) => [m, { ok: 0, n: 0, fishOk: 0, fishN: 0, table: 0, tn: 0 }]));
for (let b = 0; b < 1500; b++) {
  const r = E.rng(977000 + b), L = FR.lineup(r), real = [null, ...L], t = new TS.Table({ lineup: L, random: r, sb: 0.5, bb: 1, stack: 100 }), st = Array.from({ length: 6 }, () => FR.start());
  for (let h = 1; h <= 60; h++) {
    FR.playHand(t, real, r, hero).forEach((g, i) => { if (i) FR.update(st[i], g, D); });
    if (acc[h]) { const a = acc[h]; let best = 1, bp = -1; for (let i = 1; i < 6; i++) { const q = FR.post(st[i]), top = FR.TYPES.reduce((x, y) => (q[y] > q[x] ? y : x)), tr = real[i]; a.n++; if (top === tr) a.ok++; if (tr === 'station') { a.fishN++; if (top === 'station') a.fishOk++; } if (q.station > bp) { bp = q.station; best = i; } } a.tn++; if (real[best] === 'station') a.table++; }
  }
}
D.speed = marks.map((m) => ({ hands: m, all: +(acc[m].ok / acc[m].n).toFixed(3), fish: +(acc[m].fishOk / acc[m].fishN).toFixed(3), table: +(acc[m].table / acc[m].tn).toFixed(3) }));
fs.writeFileSync(path.join(__dirname, '../src/fishradar_data.js'), `// Généré par tools/build_fishradar.js : fréquence de chaque indice visible par type de joueur (mains simulées), vitesse de reconnaissance.
(function (root) {
  const D = ${JSON.stringify(D)};
  if (typeof module !== 'undefined' && module.exports) module.exports = D; else root.FishRadarData = D;
})(typeof window !== 'undefined' ? window : globalThis);
`);
for (const s of KEYS) console.log(s.padEnd(12), FR.TYPES.map((k) => (p[k][s] * 100).toFixed(1).padStart(6)).join(' '), ' ×', (() => { const o = FR.TYPES.slice(1), w = o.reduce((a, k) => a + FR.PRIOR[k], 0); return (p.station[s] / o.reduce((a, k) => a + FR.PRIOR[k] / w * p[k][s], 0)).toFixed(2); })());
console.log(D.speed);

// Ranges à trois joueurs et en tête-à-tête, sans ante (Expresso, Spin & Go) : même solveur préflop que tools/build_preflop.js, arbre réduit.
// En tête-à-tête, la petite blinde est au bouton : elle parle en dernier après le flop. Usage : node tools/build_spin.js [itérations] → src/spin_data.js
const fs = require('fs'), path = require('path'), P = require('./build_preflop.js');
const B = { fmt: 'spin', ante: 0, threeIP: 3, threeOOP: 3.5, four: 2.2, shoveAt: 0.45 };
const CONFIGS = [
  { ...B, id: 'spin25', label: 'À trois, 25 bb', from: 3, stack: 25, open: 2, openSB: 2.5, openShoveMax: 0, threeShoveMax: 25 },
  { ...B, id: 'spin15', label: 'À trois, 15 bb', from: 3, stack: 15, open: 2, openSB: 2.5, openShoveMax: 15, threeShoveMax: 15 },
  { ...B, id: 'hu25', label: 'En tête-à-tête, 25 bb', from: 4, hu: true, stack: 25, open: 2, openSB: 2, iso: 3, openShoveMax: 0, threeShoveMax: 25 },
  { ...B, id: 'hu15', label: 'En tête-à-tête, 15 bb', from: 4, hu: true, stack: 15, open: 2, openSB: 2, iso: 3, openShoveMax: 15, threeShoveMax: 15 },
];
P.setIter(+process.argv[2] || 800); const out = [];
for (const cfg of CONFIGS) {
  const T = P.solve(cfg), nodes = T.nodes.map((n) => { const L = P.lossOf(n); return { key: n.key, label: n.label, p: P.POS[n.p], acts: n.acts.map((a) => ({ k: a.k, l: a.l })), f: P.avgOf(n).map(P.enc), ...(L ? { l: L } : {}) }; });
  const E = require('../src/engine.js'), W = E.ALL169.map((h) => E.combos(h).length);
  for (const n of nodes) console.log(cfg.id, n.key, n.acts.map((a, k) => `${a.l} ${((n.f[k].split('').reduce((s, c, i) => s + (P.ALPH.indexOf(c) / 63) * W[i], 0) / 1326) * 100).toFixed(0)} %`).join(' · '));
  out.push({ id: cfg.id, fmt: cfg.fmt, label: cfg.label, stack: cfg.stack, ante: 0, open: cfg.open, hu: !!cfg.hu, nodes });
}
fs.writeFileSync(path.join(__dirname, '../src/spin_data.js'), `// Généré par tools/build_spin.js. Ne pas éditer à la main.\n(function (root) { const D = ${JSON.stringify({ alph: P.ALPH, lossMax: P.LOSS_MAX, configs: out })};\n  if (typeof module !== 'undefined' && module.exports) module.exports = D; else root.SpinData = D;\n})(typeof window !== 'undefined' ? window : globalThis);\n`);

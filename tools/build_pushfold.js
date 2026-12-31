// Calcule src/pushfold_data.js : tapis ou couché à plusieurs joueurs. Usage : node tools/build_pushfold.js
const fs = require('fs'), path = require('path'), PF = require('../src/pushfold.js');
const stacks = [4, 5, 6, 7, 8, 9, 10, 12, 15], t = {};
for (const A of [1, 0]) for (const S of stacks) for (let k = 1; k <= 8; k++) { const r = PF.solve(S, k, A); t[`${A}|${S}|${k}`] = [PF.hexOf(r.push), ...r.call.map(PF.hexOf)]; if (k % 4 === 1) console.log(A, S, k, (PF.pct(r.push) * 100).toFixed(1) + ' %'); }
fs.writeFileSync(path.join(__dirname, '../src/pushfold_data.js'), `// Généré par tools/build_pushfold.js : ne pas modifier à la main. Clé : ante totale (0 ou 1 bb) | tapis (bb) | joueurs derrière.
(function (root) {
  const D = ${JSON.stringify({ stacks, t })};
  if (typeof module !== 'undefined' && module.exports) module.exports = D; else root.PushFoldData = D;
})(typeof window !== 'undefined' ? window : globalThis);
`);

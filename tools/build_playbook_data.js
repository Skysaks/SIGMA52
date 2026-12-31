// Assemble src/playbook_data.js à partir des sorties de tools/measure_playbook.js (dossier passé en argument).
// Fichiers attendus : greedy_micro.txt, single.txt (erreurs isolées, mains appariées), seat.txt (nombre de fish et place), mtt.txt.
const fs = require('fs'), path = require('path'), PB = require('../src/playbook.js');
const dir = process.argv[2], rd = (f) => { try { return fs.readFileSync(path.join(dir, f), 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)); } catch (e) { return []; } };
const G = rd('greedy_micro.txt'), S = rd('single.txt'), F = rd('seat.txt'), M = rd('mtt.txt'), sg = (x) => (x < 0 ? '−' : '+') + Math.abs(Math.round(x));
const base = S.find((x) => x.x === 'base'), pair = (x) => { const d = x.blocks.map((b, i) => b - base.blocks[i]), m = d.reduce((a, b) => a + b, 0) / d.length, v = d.reduce((a, b) => a + (b - m) ** 2, 0) / d.length; return { d: +m.toFixed(1), se: +Math.sqrt(v / d.length).toFixed(1) }; };
const single = base ? S.filter((x) => x !== base && !x.x.includes('+')).map((x) => ({ k: x.x, l: PB.LEAKS[x.x], ...pair(x) })).filter((x) => x.d < -2 * x.se).sort((a, b) => a.d - b.d) : [];
const steps = G.slice(1), order = [], cost = {};
steps.forEach((x, i) => { const g = x.wr - G[i].wr; if (g > 10) { order.push(x.fix); cost[x.fix] = { g: +g.toFixed(0), short: `Vaut ${Math.round(g)} bb pour 100 mains`, txt: `Mesuré : ${sg(g)} bb pour 100 mains.`, lab: 'C\'est ce que gagne un débutant simulé en corrigeant ce point, dans cet ordre.' }; } });
const fish = F.filter((x) => /^\d|droite|gauche/.test(x.n)).filter((x) => !/en face/.test(x.n)).map((x) => ({ l: { '0 fish': 'Aucun fish', '1 fish à droite': 'Un fish à ta droite', '1 fish à gauche': 'Un fish à ta gauche', '2 fish': 'Deux fish', '3 fish': 'Trois fish' }[x.n], wr: x.wr, se: x.se })).sort((a, b) => a.wr - b.wr);
const mb = M.find((x) => x.x === 'base'), mn = M.find((x) => x.x === 'nopush'), P = (x) => `${sg(x.roi * 100)} %`;
const out = { hands: base ? base.n : 0, start: G[0]?.wr, end: G[G.length - 1]?.wr, path: order, cost, single, fish, mtt: M.map((x) => ({ k: x.x, roi: +x.roi.toFixed(3), se: +x.se.toFixed(3), itm: +x.itm.toFixed(3) })),
  mttTxt: mb && mn ? `Sur ${mb.games.toLocaleString('fr-FR')} tournois simulés de 100 joueurs, la méthode rend ${P(mb)} de la mise. La même, sans pousser son tapis à 15 bb ou moins : ${P(mn)}. Marge d'erreur : environ ${Math.round(mb.se * 200)} points.` : '',
  note: 'Prélèvement compté : 6 %, plafonné à 12,5 bb. Jouer trop de mains et payer trop de relances n\'apparaissent pas : ces robots paient tellement après le flop que l\'erreur est masquée. Face à des humains, ne compte pas dessus.' };
fs.writeFileSync(path.join(__dirname, '../src/playbook_data.js'), `// Généré par tools/build_playbook_data.js à partir de mains simulées (tools/measure_playbook.js). Ne pas modifier à la main.\n(function (root) {\n  const D = ${JSON.stringify(out)};\n  if (typeof module !== 'undefined' && module.exports) module.exports = D; else root.PlaybookData = D;\n})(typeof window !== 'undefined' ? window : globalThis);\n`);
console.log(JSON.stringify(out, null, 1));

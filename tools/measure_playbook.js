// Mesure la méthode SIGMA (src/playbook.js) contre des bots : winrate, coût de chaque erreur, valeur du fish et du siège, tournoi.
// Usage : node tools/measure_playbook.js run <mode> <mains> <graine> [erreurs séparées par des virgules | base]  → une ligne JSON par mesure
const E = require('../src/engine.js'), TS = require('../src/table.js'), PB = require('../src/playbook.js'), MTT = require('../src/mtt.js');
// Compositions de table : micro-limites en ligne et cash game en salle. Tirées au hasard toutes les 100 mains.
const POOL = {
  micro: [['station', 0.34], ['reg', 0.26], ['nit', 0.16], ['maniaque', 0.1], ['amateur_audacieux', 0.14]],
  live: [['station', 0.34], ['action', 0.26], ['nit', 0.14], ['prolive', 0.12], ['amateur_audacieux', 0.14]],
  regs: [['reg', 0.45], ['volume', 0.15], ['equilibre', 0.15], ['nit', 0.15], ['station', 0.1]],
};
const pick = (r, P) => { let x = r(); for (const [k, w] of P) { x -= w; if (x <= 0) return k; } return P[0][0]; };
// Rake : 6 % plafonnés à 12,5 bb en ligne (barème NL10 relevé dans l'onglet Débuter) ; 5 % plafonnés à 5 bb en salle (hypothèse). Pas de rake sans flop.
const RAKE = { micro: [0.06, 12.5], regs: [0.06, 12.5], live: [0.05, 5] };
function cash({ mode = 'micro', hands = 20000, seed = 1, leaks = null, read = true, lineup = null, grid = null, seats = mode === 'live' ? 7 : 5, hero = null }) {
  const [rk, cap] = RAKE[mode]; let net = 0, net2 = 0, rake = 0, n = 0, vpip = 0, pfr = 0; const blocks = [];
  for (let b = 0; n < hands; b++) {
    const r = E.rng(seed * 7919 + b), L = lineup || Array.from({ length: seats }, () => pick(r, POOL[mode]));
    const t = new TS.Table({ lineup: L, random: r, sb: 0.5, bb: 1, stack: 100 });
    const net0 = net;
    for (let h = 0; h < 100; h++, n++) {
      // Graine par main : les mêmes cartes et les mêmes tapis de départ pour toutes les variantes, d'où des écarts beaucoup moins bruités.
      t.r = E.rng(seed * 1e6 + b * 100 + h); t.players.forEach((p) => (p.stack = 100)); t.newHand(); let g = 0;
      while (!t.done && g++ < 400) { t.runBots(); if (!t.done) { if (hero) t.autoHero(hero); else PB.play(t, 0, { leaks: leaks || undefined, read, grid, live: mode === 'live' }); } }
      const p = t.players[0]; let x = p.stack - p.start; const won = x + p.total;
      if (t.board.length >= 3 && won > 0 && t.street !== 'pre') { const k = Math.min(cap, rk * t.pot) * Math.min(1, won / t.pot); x -= k; rake += k; }
      net += x; net2 += x * x;
      if (p.acts.some((a) => a.street === 'pre' && (a.final === 'call' || a.final === 'raise'))) vpip++; if (p.acts.some((a) => a.street === 'pre' && a.final === 'raise')) pfr++;
    }
    blocks.push(+(net - net0).toFixed(2));
  }
  const m = net / n, sd = Math.sqrt(net2 / n - m * m);
  return { wr: m * 100, sd: sd * 10, se: (sd / Math.sqrt(n)) * 100, n, rake: (rake / n) * 100, vpip: vpip / n, pfr: pfr / n, blocks };
}
function mtt({ games = 200, seed = 1, leaks = null, mix = 'standard', auto = null }) {
  let prize = 0, p2 = 0, itm = 0, win = 0, hands = 0;
  for (let g = 0; g < games; g++) {
    const r = E.rng(seed * 100003 + g), G = MTT.createGame(TS, { mix, random: r }), t = G.tb; let k = 0;
    while (!G.over && k++ < 4000) { G.prepare(); t.newHand(); let q = 0; while (!t.done && q++ < 400) { t.runBots(); if (!t.done && !t.players[0].out) { if (auto) t.autoHero(auto); else PB.play(t, 0, { tourney: true, leaks: leaks || undefined }); } } G.after(); }
    prize += G.prize; p2 += G.prize ** 2; if (G.prize > 0) itm++; if (G.place === 1) win++; hands += G.hands;
  }
  const m = prize / games, sd = Math.sqrt(p2 / games - m * m);
  return { roi: m / 10 - 1, se: sd / Math.sqrt(games) / 10, itm: itm / games, win: win / games, games, hands: hands / games };
}
module.exports = { cash, mtt, POOL, RAKE };
if (require.main === module) {
  const [, , cmd, mode, N, seed, list] = process.argv;
  // Chemin le plus court : partir du débutant qui fait toutes les erreurs, retirer à chaque étape la compétence qui rapporte le plus.
  if (cmd === 'greedy') {
    let left = Object.keys(PB.SKILLS); const path = [], run = (sk) => cash({ mode, hands: +N, seed: +seed, leaks: new Set(sk.flatMap((k) => PB.SKILLS[k])) });
    const r0 = run(left); path.push({ fix: null, wr: r0.wr, se: r0.se }); console.log(JSON.stringify(path[0]));
    while (left.length) { const c = left.map((k) => [k, run(left.filter((x) => x !== k))]).sort((a, b) => b[1].wr - a[1].wr); const [k, r] = c[0]; left = left.filter((x) => x !== k); console.log(JSON.stringify({ fix: k, wr: r.wr, se: r.se, all: c.map(([q, z]) => [q, +z.wr.toFixed(1)]) })); }
  }
  if (cmd === 'run') for (const x of (list || 'base').split(',')) {
    // « base » : la méthode ; « a+b » : la méthode avec ces erreurs ; « hero:reg » : un profil de bot à la place du héros.
    const W = { E: '22+, A2s+, K9s+, QTs+, JTs, T9s, 98s, AJo+, KQo', M: require('../src/charts.js').RFI.CO.range, L: require('../src/charts.js').RFI.BTN.range };
    const o = x === 'base' ? {} : x === 'wide' ? { grid: W } : x.startsWith('hero:') ? { hero: x.slice(5) } : { leaks: new Set(x.split('+')) };
    console.log(JSON.stringify({ mode, x, ...(mode === 'mtt' ? mtt({ games: +N, seed: +seed, leaks: o.leaks, auto: o.hero }) : cash({ mode, hands: +N, seed: +seed, ...o })) }));
  }
}

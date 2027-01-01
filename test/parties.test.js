// Tes vraies parties : node test/parties.test.js
const assert = require('assert'), D = '../src/';
const E = require(D + 'engine.js'), TS = require(D + 'table.js'), HH = require(D + 'hh.js'), P = require(D + 'parties.js'), V = require(D + 'voie.js'); require(D + 'voie2.js');
let n = 0; const ok = (t, f) => { f(); n++; console.log('ok ' + t); };
const gen = (seed, N, opt = {}) => { const t = new TS.Table({ lineup: ['station', 'station', 'reg', 'maniaque', 'nit'], random: E.rng(seed), ...opt }); for (let h = 0; h < N; h++) { t.newHand(); let k = 0; while (!t.done && k++ < 300) { t.runBots(); if (!t.done) t.autoHero('station'); } } return t.exportHH(); };
const run = (h) => { const G = P.load(h, () => 'reg'); if (!G) return null; let s; while ((s = P.toHero(G)) === true) if (!P.apply(G)) return false; return s === null ? false : G; };
ok('mains simulées : toutes rejouées, même résultat au centime', () => { const H = HH.split(gen(3, 300)).map(HH.parseHand); for (const h of H) { const G = run(h); assert(G && G.t.done, h.id); const a = HH.analyzeHand(h).net[h.hero] / h.bb, me = G.t.players[0]; assert(Math.abs(a - (me.stack - me.start)) < 0.06, h.id); } });
const PSH = `PokerStars Hand #245000000001: Hold'em No Limit (€0.05/€0.10) - 2026/12/30 21:10:00 CET
Table 'Alpha II' 6-max Seat #3 is the button
Seat 1: Moi (€10 in chips)
Seat 2: Absent (€8 in chips) is sitting out
Seat 3: Gégé31 (€14.20 in chips)
Seat 4: Roc (€9.75 in chips)
Seat 6: Nouveau (€10 in chips)
Roc: posts small blind €0.05
Nouveau: posts big blind €0.10
*** HOLE CARDS ***
Dealt to Moi [Ah Qd]
Moi: raises €0.20 to €0.30
Gégé31: calls €0.30
Roc: folds
Nouveau: folds
*** FLOP *** [Qs 7h 2c]
Moi: checks
Gégé31: bets €0.40
Moi: calls €0.40
*** TURN *** [Qs 7h 2c] [9d]
Moi: checks
Gégé31: bets €1.20
Moi: folds
Uncalled bet (€1.20) returned to Gégé31
Gégé31 collected €1.48 from pot
*** SUMMARY ***
Total pot €1.55 | Rake €0.07
Board [Qs 7h 2c 9d]`;
ok('PokerStars : joueur absent écarté, cartes et décisions à leur place', () => {
  const h = HH.parseHand(PSH), G = P.load(h, () => 'station'); assert(G); assert.strictEqual(G.t.n, 4); const seen = []; while (P.toHero(G) === true) { const q = P.question(G); seen.push([q.street, q.did, q.real, q.same, !!q.R]); assert(P.apply(G)); }
  assert.deepStrictEqual(seen.map((x) => x[0]), ['pre', 'flop', 'flop', 'turn', 'turn']); assert.strictEqual(seen[0][1], 'tu as relancé à 3 bb'); console.log('    ', JSON.stringify(seen)); assert(seen.slice(1).filter((x) => x[4]).length >= 3, 'adversaire lu'); assert.strictEqual(seen[1][3], false, 'top paire non misée : signalée'); assert.deepStrictEqual(G.t.board, h.board.slice(0, 4));
});
ok('mains illisibles : ignorées, jamais devinées', () => { const h = HH.parseHand(PSH); assert.strictEqual(P.load({ ...h, button: 2 }, () => 'reg'), null); assert.strictEqual(P.load({ ...h, hero: null }, () => 'reg'), null); assert.strictEqual(P.load({ ...h, actions: h.actions.concat({ street: 'pre', p: 'Moi', type: 'post', kind: 'straddle', amt: 0.2 }) }, () => 'reg'), null); const c = HH.parseHand(PSH); c.actions.splice(4, 1); assert.strictEqual(run(c), false); });
ok('blinde supplémentaire et antes : le pot reste juste', () => { const x = PSH.replace('*** HOLE CARDS', 'Gégé31: posts big blind €0.10\n*** HOLE CARDS').replace('Gégé31: calls €0.30', 'Gégé31: calls €0.20').replace('Roc: posts small', 'Moi: posts the ante €0.01\nGégé31: posts the ante €0.01\nRoc: posts the ante €0.01\nNouveau: posts the ante €0.01\nRoc: posts small'); const G = P.load(HH.parseHand(x), () => 'reg'); assert(G); while (P.toHero(G) === true) { if (G.t.street === 'flop') { assert(Math.abs(G.t.pot - (3 + 3 + 0.5 + 1 + 0.4)) < 0.011 || G.t.legal().toCall > 0, String(G.t.pot)); } assert(P.apply(G)); } });
ok('type : peu de mains, prudence ; beaucoup, certitude', () => { assert.strictEqual(P.typeOf(null).t, 'reg'); assert(P.typeOf({ hands: 6, vpip: 4, pfr: 0 }).p < 0.97); assert.strictEqual(P.typeOf({ hands: 200, vpip: 96, pfr: 14 }).t, 'station'); assert.strictEqual(P.typeOf({ hands: 200, vpip: 26, pfr: 20 }).t, 'nit'); assert.strictEqual(P.typeOf({ hands: 200, vpip: 100, pfr: 70 }).t, 'maniaque'); assert.strictEqual(P.typeOf({ hands: 200, vpip: 48, pfr: 39 }).t, 'reg'); });
ok('mains à revoir : un joueur qui paie tout est repéré comme tel', () => { const S = P.scan(HH.split(gen(4, 400)).map(HH.parseHand), (x) => ({ 'Gégé31': 'station', Mimi_Lol: 'station', GrindZ: 'reg', AllinKevin: 'maniaque', Roc_Solide: 'nit' })[x] || 'reg'); const K = Object.entries(S.kinds).sort((a, b) => b[1].n - a[1].n); console.log('   ', S.dec, 'décisions,', S.off, 'écarts :', K.slice(0, 4).map(([k, v]) => `${k} ${v.n}`).join(', ')); assert(S.off > 60); assert(['pre:call>fold', 'call>fold'].includes(K[0][0])); assert(S.list[0].w && S.list[0].w.sc >= S.list[1].w.sc); assert(S.list.every((x) => x.raw && x.cards.length === 2)); });
ok('un joueur qui suit la méthode n\'est presque jamais signalé', () => { const PB = require(D + 'playbook.js'), t = new TS.Table({ lineup: ['station', 'station', 'reg', 'maniaque', 'nit'], random: E.rng(9) }); for (let h = 0; h < 300; h++) { t.newHand(); let k = 0; while (!t.done && k++ < 300) { t.runBots(); if (!t.done) PB.play(t, 0, {}); } } const S = P.scan(HH.split(t.exportHH()).map(HH.parseHand), (x) => ({ 'Gégé31': 'station', Mimi_Lol: 'station', GrindZ: 'reg', AllinKevin: 'maniaque', Roc_Solide: 'nit' })[x] || 'reg'); console.log(`    ${S.off} écarts sur ${S.dec} décisions`); assert(S.off / S.dec < 0.02); });
ok('adversaires imités : mains jouées et relancées proches de leurs vrais chiffres', () => {
  const gap = []; for (const [v, p, af] of [[0.62, 0.05, 0.5], [0.42, 0.12, 0.8], [0.3, 0.24, 2.5], [0.24, 0.19, 3], [0.19, 0.16, 3], [0.12, 0.09, 2], [0.5, 0.38, 2.6], [0.38, 0.3, 3], [0.34, 0.08, 0.7]]) {
    const N = 600, c = P.clone('x', { hands: N, vpip: v * N, pfr: p * N, aggr: 200 * af, calls: 200 }), t = new TS.Table({ lineup: [c.key, 'reg', 'station', 'reg', 'nit'], random: E.rng(8), sb: 0.5, bb: 1, stack: 100 }); let a = 0, b = 0; const H = 1500;
    for (let h = 0; h < H; h++) { t.players.forEach((q) => (q.stack = 100)); t.newHand(); let k = 0; while (!t.done && k++ < 300) { t.runBots(); if (!t.done) t.autoHero('reg'); } const z = t.players[1].acts.filter((x) => x.street === 'pre'); if (z.some((x) => x.final === 'call' || x.final === 'raise')) a++; if (z.some((x) => x.final === 'raise')) b++; } gap.push(Math.abs(a / H - v), Math.abs(b / H - p)); }
  const s = gap.slice().sort((x, y) => x - y); console.log(`    écart médian ${(s[s.length >> 1] * 100).toFixed(1)} points, pire ${(s[s.length - 1] * 100).toFixed(1)}`); assert(s[s.length >> 1] < 0.03 && s[s.length - 1] < 0.09);
});
ok('table d\'adversaires : 30 mains au moins, complétée, jouable', () => { const U = P.lineup({ A: { hands: 80, vpip: 40, pfr: 4, aggr: 5, calls: 20 }, B: { hands: 10, vpip: 5, pfr: 1 } }, E.rng(1)); assert.strictEqual(U.C.length, 1); assert.strictEqual(U.keys.length, 5); const s = V.session({ hands: 5, lineup: U.keys, names: U.keys.map((_, i) => U.C[i]?.name || null), random: E.rng(2) }); let q, k = 0; while ((q = V.step(s)) && k++ < 200) V.play(s, q, q.best); assert(s.done); assert.strictEqual(s.t.players[1].name, 'A'); });
ok('import deux fois : compté une fois', () => { const x = gen(5, 20), a = P.fresh(x, []), b = P.fresh(x, a.seen), c = P.fresh(x + '\n\n\n' + PSH, a.seen); assert.strictEqual(a.hands.length, 20); assert.strictEqual(b.hands.length, 0); assert.strictEqual(b.dup, 20); assert.strictEqual(c.hands.length, 1); });
console.log(n + ' tests réussis');

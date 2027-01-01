// Voie rapide : évaluateur, push/fold à N joueurs, méthode, radar à fish, exercices, maîtrise, permis, signaux des vraies mains.
// node test/voie.test.js
const assert = require('assert');
const E = require('../src/engine.js'), TS = require('../src/table.js'), PB = require('../src/playbook.js'), PF = require('../src/pushfold.js'), FR = require('../src/fishradar.js'), V = require('../src/voie.js'), HH = require('../src/hh.js');
require('../src/voie2.js');
let n = 0; const t = (name, f) => { f(); n++; console.log('ok', name); };
const r = E.rng(2026);
// Évaluateur de référence, naïf : les 21 mains de 5 cartes parmi 7.
function naive5(c) {
  const rk = c.map((x) => x >> 2).sort((a, b) => b - a), cnt = {}; rk.forEach((x) => (cnt[x] = (cnt[x] || 0) + 1));
  const g = Object.entries(cnt).map(([a, b]) => [b, +a]).sort((a, b) => b[0] - a[0] || b[1] - a[1]), fl = c.every((x) => (x & 3) === (c[0] & 3));
  let st = -1; if (g.length === 5) { if (rk[0] - rk[4] === 4) st = rk[0]; else if (rk.join() === '12,3,2,1,0') st = 3; }
  const cat = fl && st >= 0 ? 8 : g[0][0] === 4 ? 7 : g[0][0] === 3 && g[1][0] === 2 ? 6 : fl ? 5 : st >= 0 ? 4 : g[0][0] === 3 ? 3 : g[0][0] === 2 && g[1][0] === 2 ? 2 : g[0][0] === 2 ? 1 : 0;
  return [cat, ...(st >= 0 ? [st] : g.map((x) => x[1]))];
}
const cmp = (a, b) => { for (let i = 0; i < Math.max(a.length, b.length); i++) if ((a[i] || 0) !== (b[i] || 0)) return Math.sign((a[i] || 0) - (b[i] || 0)); return 0; };
function naive7(c) { let best = null; for (let i = 0; i < 7; i++) for (let j = i + 1; j < 7; j++) { const x = naive5(c.filter((_, k) => k !== i && k !== j)); if (!best || cmp(x, best) > 0) best = x; } return best; }
const deal = (k) => { const s = new Set(); while (s.size < k) s.add((r() * 52) | 0); return [...s]; };
t('évaluateur : même ordre que l\'évaluateur naïf sur 6 000 duels de 7 cartes', () => {
  for (let i = 0; i < 6000; i++) { const d = deal(9), b = d.slice(4), x = [...d.slice(0, 2), ...b], y = [...d.slice(2, 4), ...b]; assert.strictEqual(Math.sign(E.evaluate(x) - E.evaluate(y)), cmp(naive7(x), naive7(y)), d.map(E.cardStr).join(' ')); }
});
t('push/fold : tête-à-tête à 10 bb proche de l\'équilibre connu, ranges plus larges quand il reste moins de joueurs', () => {
  const g = PF.get(10, 1, 0); assert.ok(Math.abs(PF.pct(g.push) - 0.584) < 0.02 && Math.abs(PF.pct(g.call[0]) - 0.374) < 0.02);
  for (const S of [6, 10, 15]) { const p = [1, 2, 3, 5, 8].map((k) => PF.pct(PF.get(S, k, 1).push)); for (let i = 1; i < 5; i++) assert.ok(p[i] < p[i - 1], S + ' ' + p); }
  assert.ok(PF.get(10, 5, 1).push[E.ALL169.indexOf('AA')] && !PF.get(10, 5, 1).push[E.ALL169.indexOf('72o')]);
});
t('textes push/fold de la leçon exacts à 10 bb', () => {
  const f = (k) => PF.pct(PF.get(10, k, 1).push); assert.ok(f(5) > 0.2 && f(5) < 0.28, 'une sur quatre ' + f(5)); assert.ok(f(2) > 0.4 && f(2) < 0.5, 'deux sur cinq ' + f(2)); assert.ok(f(1) > 0.65 && f(1) < 0.75, 'sept sur dix ' + f(1));
  const g = PF.get(10, 5, 1).push; for (const h of [...E.parseRange('22+, A2s+')]) assert.ok(g[E.ALL169.indexOf(h)], h);
});
t('méthode : toujours légale, grilles emboîtées', () => {
  const S = Object.values(PB.OPEN).map((x) => E.parseRange(x)); for (const h of S[0]) assert.ok(S[1].has(h) && S[2].has(h)); for (const h of S[1]) assert.ok(S[2].has(h));
  for (const live of [false, true]) { const tb = new TS.Table({ lineup: live ? ['station', 'action', 'nit', 'prolive', 'station', 'nit', 'station'] : ['station', 'reg', 'nit', 'maniaque', 'reg'], random: r, sb: 0.5, bb: 1, stack: 100 });
    for (let h = 0; h < 1500; h++) { tb.players.forEach((p) => (p.stack = 100)); tb.newHand(); let g = 0; while (!tb.done && g++ < 300) { tb.runBots(); if (!tb.done) { const L = tb.legal(), d = PB.play(tb, 0, { live }); assert.ok(['fold', 'check', 'call', 'raise'].includes(d.type) && d.why); if (L.canCheck) assert.ok(d.type !== 'fold'); } } assert.ok(tb.done); const z = tb.players.reduce((a, p) => a + p.stack, 0); assert.ok(Math.abs(z - 100 * tb.n) < 1e-6); } }
});
t('radar : le bon fish en tête dans au moins 85 % des tables après 8 mains', () => {
  let ok = 0; const G = 250;
  for (let g = 0; g < G; g++) { const L = FR.lineup(r), tb = new TS.Table({ lineup: L, random: r, sb: 0.5, bb: 1, stack: 100 }), st = L.map(() => FR.start()); assert.ok(L.includes('station'));
    for (let h = 0; h < 8; h++) { const s = FR.playHand(tb, [null, ...L], r); L.forEach((_, i) => FR.update(st[i], s[i + 1])); }
    const p = st.map((x) => FR.post(x).station); if (L[p.indexOf(Math.max(...p))] === 'station') ok++; }
  assert.ok(ok / G >= 0.85, 'trouvé ' + ok / G);
});
t('exercices : chaque compétence produit des questions valides, réponses variées', () => {
  for (const s of V.SKILLS) { if (s.kind === 'radar') continue; const c = {}; let made = 0;
    for (let i = 0; i < 40; i++) { const q = V.make(s.id, { random: r }); if (!q) continue; made++; assert.ok(q.opts.length >= 2 && q.opts.every((o) => o.l) && q.ok.includes(q.best) && q.ok.length < q.opts.length && q.why, s.id); assert.strictEqual(new Set(q.opts.map((o) => o.l)).size, q.opts.length, s.id + ' doublon'); c[q.best] = (c[q.best] || 0) + 1;
      if (q.table) { const all = [...q.table.hero, ...q.table.board]; assert.strictEqual(new Set(all).size, all.length); assert.ok(q.table.seats.length === q.table.n && q.table.pot > 0); assert.ok(!/undefined|NaN/.test(JSON.stringify(q))); } }
    assert.ok(made >= 34, s.id + ' ' + made + ' questions'); assert.ok(Math.max(...Object.values(c)) <= made * 0.85, s.id + ' réponse trop prévisible ' + JSON.stringify(c)); }
});
t('exercices : la bonne réponse suit la méthode, la bulle distingue jetons et argent', () => {
  for (let i = 0; i < 30; i++) { const q = V.make('entrer', { random: r }); const h = E.abstractOf(...q.table.hero), z = PB.ZONE[q.table.pos]; assert.strictEqual(E.parseRange(PB.OPEN[z]).has(h), q.opts[q.best].type === 'raise', h + ' ' + z); }
  for (let i = 0; i < 60; i++) { const q = V.make('valeur', { random: r }); if (q && q.opts[0].type === 'check' && q.best === 0) assert.ok(!q.opts[1].note, 'remarque de taille hors sujet'); }
  let y = 0; for (let i = 0; i < 40; i++) if (V.make('bulle', { random: r }).best === 1) y++; assert.ok(y > 6 && y < 36, 'bulle ' + y);
});
t('maîtrise : monte sur les réussites, baisse sur les échecs, ne valide jamais au hasard', () => {
  let ok = 0; for (let g = 0; g < 400; g++) { const st = V.fresh(); let i = 0; while (!V.done(st, 'valeur') && i++ < 8) V.record(st, 'valeur', { sid: 'a' + i, opts: [0, 0, 0], ok: [0], kind: 'q' }, r() < 1 / 3 ? 0 : 1, '2027-01-01'); if (V.done(st, 'valeur')) ok++; }
  assert.ok(ok / 400 < 0.03, 'au hasard : ' + ok / 400);
  const st = V.fresh(); for (let i = 0; i < 8; i++) V.record(st, 'valeur', { sid: 'b' + i, opts: [0, 0, 0], ok: [0] }, 0, '2027-01-01'); assert.ok(V.done(st, 'valeur')); assert.strictEqual(st.k.valeur.due, '2027-01-02');
});
t('rappels : espacement 1, 3, 8 jours ; deux échecs rouvrent la compétence', () => {
  const st = V.fresh(), q = { sid: 'c', opts: [0, 0, 0], ok: [0], kind: 'q' }; for (let i = 0; i < 9; i++) V.record(st, 'iso', q, 0, '2027-01-01');
  assert.deepStrictEqual(V.dueSkills(st, '2027-01-02'), ['iso']); V.record(st, 'iso', q, 0, '2027-01-02', { recall: true }); V.record(st, 'iso', q, 0, '2027-01-02', { recall: true, last: true }); assert.strictEqual(st.k.iso.due, '2027-01-05');
  V.record(st, 'iso', q, 1, '2027-01-05', { recall: true, last: true }); assert.ok(st.k.iso.m); V.record(st, 'iso', q, 1, '2027-01-06', { recall: true, last: true }); assert.ok(!st.k.iso.m);
});
t('erreurs : entrent dans la file, sortent après trois réussites', () => {
  const st = V.fresh(), q = { sid: 'e1', opts: [0, 0], ok: [0], kind: 'q' }; V.record(st, 'push', q, 1, '2027-01-01'); assert.strictEqual(st.err.length, 1); assert.strictEqual(V.dueErr(st, '2027-01-01').length, 0);
  for (const d of ['2027-01-02', '2027-01-05', '2027-01-13']) { assert.strictEqual(V.dueErr(st, d).length, 1, d); V.record(st, 'push', q, 0, d, { err: true }); } assert.strictEqual(st.err.length, 0);
});
t('permis : composition, seuil, erreur grave, reprise des seuls points faibles', () => {
  for (const g of Object.keys(V.EXAM)) { assert.strictEqual(V.examPlan(g, r).length, V.EXAM[g].n); const st = V.fresh({ goal: g }), res = V.examPlan(g, r).map((id) => ({ id, ok: true, grave: false })); assert.ok(V.examEnd(st, g, res, '2027-01-01').pass); assert.strictEqual(V.nextSkill(st), 'fish'); }
  const st = V.fresh(), P = V.examPlan('cash', r), bad = V.examEnd(st, 'cash', P.map((id) => ({ id, ok: id !== 'valeur', grave: false })), '2027-01-01'); assert.ok(!bad.pass && bad.weak[0] === 'valeur' && !st.permis.cash);
  const two = P.map((id, i) => ({ id, ok: i > 1, grave: i < 2 })); assert.ok(!V.examEnd(V.fresh(), 'cash', two, '2027-01-01').pass, 'deux erreurs graves');
  const T = (o) => ({ kind: 'table', rule: 'payer', ok: [0], best: 0, opts: [{ type: 'fold' }, { type: 'call' }, { type: 'raise' }], cost: 20, lv: 'rien', ...o }); assert.ok(V.grave(T(), 1)); assert.ok(!V.grave(T({ cost: 2 }), 1)); assert.ok(V.grave(T({ best: 2, ok: [2], lv: 'monstre' }), 0)); assert.ok(!V.grave(T(), 0));
});
t('parcours : les règles d\'abord, la session en dernier, tournoi et salle ajoutés au tronc commun', () => {
  const c = V.pathOf('cash'); assert.deepStrictEqual(c.slice(0, 2), ['mains', 'tour']); assert.strictEqual(c[c.length - 1], 'session'); assert.strictEqual(new Set(c).size, 12); assert.strictEqual(V.pathOf('tournoi').length, 17); assert.strictEqual(V.pathOf('live').length, 16); assert.strictEqual(V.pathOf('expert').length, 27);
  assert.deepStrictEqual(V.pathOf('reg', V.fresh({ permis: { cash: '2027-01-01' } })), V.own('reg')); // permis acquis : le tronc commun ne revient pas
  const st = V.fresh(); assert.ok(V.eta(st) > 1800 && V.eta(st) < 7200); const b = V.fresh({ start: 'bases' }); assert.ok(V.eta(b) < V.eta(st));
});
t('vraies mains : un historique de fish rouvre des compétences, celui de la méthode non', () => {
  const run = (f) => { const tb = new TS.Table({ lineup: ['reg', 'station', 'maniaque', 'nit', 'reg'], random: E.rng(9) }); for (let h = 0; h < 400; h++) { tb.newHand(); let k = 0; while (!tb.done && k++ < 300) { tb.runBots(); if (!tb.done) f(tb); } } return V.realSignals(HH.analyze(tb.exportHH())); };
  const a = run((tb) => tb.autoHero('station')), b = run((tb) => PB.play(tb, 0, {})); assert.ok(a.some((x) => x.id === 'entrer') && a.length >= 2, JSON.stringify(a)); assert.strictEqual(b.length, 0, JSON.stringify(b));
  const st = V.fresh(); st.k.entrer = { p: 0.99, n: 9, ok: 9, m: '2027-01-01', due: '2027-02-01' }; V.applySignals(st, a, '2027-01-03'); assert.ok(!V.done(st, 'entrer'));
});
t('solveur : la bonne réponse est la plus jouée ou la moins chère, une mauvaise est vraiment mauvaise', () => {
  const P = require('../src/preflop_data.js'), L = require('../src/flop_library.js');
  for (const s of V.SKILLS) for (let i = 0; i < 25; i++) { const q = V.make(s.id, { random: r }); if (!q || !q.solver) continue;
    q.opts.forEach((_, k) => { if (q.ok.includes(k)) return; if (q.solver === 'flop') assert.ok(q.freq[k] < 0.06, s.id); else assert.ok(q.loss[k] >= 0.04, s.id + ' ' + q.loss[k]); });
    if (q.solver === 'ev') assert.strictEqual(q.loss[q.best], 0); else assert.strictEqual(q.freq[q.best], Math.max(...q.freq));
    const all = [...q.table.hero, ...q.table.board]; assert.strictEqual(new Set(all).size, all.length); assert.strictEqual(q.table.seats[0].pos, q.table.pos); assert.ok(q.table.seats.every((x) => x.stack >= 0)); }
  assert.ok(P.configs.length >= 11 && L.scenarios.length >= 30);
});
t('chiffres des leçons : ouvertures, flop, défense recalculés sur les données du solveur', () => {
  const P = require('../src/preflop_data.js'), S = require('../src/spin_data.js'), L = require('../src/flop_library.js'), W = E.ALL169.map((h) => E.combos(h).length);
  const part = (D, id, key, k) => { const x = D.configs.find((c) => c.id === id).nodes.find((z) => z.key === key), a = x.acts.findIndex((z) => z.k === k); return W.reduce((s, w, i) => s + (w * D.alph.indexOf(x.f[a][i])) / 63, 0) / 13.26; };
  const near = (a, b, m) => assert.ok(Math.abs(a - b) < 1.5, `${m} : ${a.toFixed(1)} au lieu de ${b}`);
  [['UTG', 14], ['HJ', 19], ['CO', 27], ['BTN', 44]].forEach(([p, v]) => near(part(P, 'cash100', 'rfi:' + p, 'r'), v, p)); near(part(P, 'cash100', 'vo:UTG:BB', 'f'), 61, 'BB contre UTG'); near(part(P, 'cash100', 'vo:BTN:BB', 'f'), 23, 'BB contre BTN'); near(part(P, 'cash100', 'vo:BTN:SB', 'c'), 3, 'SB paie'); near(100 - part(P, 'cash100', 'vo:UTG:BTN', 'f'), 18, 'BTN contre UTG'); near(100 - part(P, 'cash100', 'vo:CO:BTN', 'f'), 24, 'BTN contre CO'); near(part(P, 'cash100', 'lp:SB', 'r'), 39, 'limp'); near(part(S, 'spin25', 'rfi:BTN', 'r'), 30, 'BTN à trois');
  const lib = (id, node, f = () => true) => { const sc = L.scenarios.find((x) => x.id === id), o = [0, 0, 0]; let n = 0; for (const x of sc.flops) { if (!f(E.parseCards(x.b))) continue; n++; let T = 0; const a = [0, 0, 0]; W.forEach((w, i) => { if (x[node].s[0][i] === '.') return; T += w; a.forEach((_, k) => (a[k] += (w * L.alph.indexOf(x[node].s[k][i])) / 63)); }); a.forEach((v, k) => (o[k] += v / T)); } return o.map((v) => (100 * v) / n); };
  const pair = (c) => new Set(c.map((x) => x >> 2)).size < 3, mono = (c) => new Set(c.map((x) => x & 3)).size === 1;
  near(lib('srp-BTN-BB', 'n1')[0], 50, 'parole'); near(lib('srp-BTN-BB', 'n1', pair)[1], 44, 'pairé petit'); near(lib('srp-BTN-BB', 'n1', mono)[0], 57, 'mono'); [29, 56, 15].forEach((v, k) => near(lib('srp-BTN-BB', 'n2')[k], v, 'défense')); near(100 - lib('3bp-BTN-BB', 'n1')[0], 82, 'pot 3-bet'); near(lib('4bp-BTN-BB', 'n1')[1], 80, 'pot 4-bet'); near(100 - lib('srp-BTN-BB-t40', 'n1')[0], 70, 'tournoi 40 bb');
});
t('choix de table : la bonne table a le meilleur gain mesuré, le lobby la désigne', () => {
  const D = require('../src/lobby_data.js').tables, m = (a) => a.reduce((x, y) => x + y, 0) / a.length, co = (k) => { const x = D.map((z) => z[k]), y = D.map((z) => z.wr), a = m(x), b = m(y); return x.reduce((s, v, i) => s + (v - a) * (y[i] - b), 0) / Math.sqrt(x.reduce((s, v) => s + (v - a) ** 2, 0) * y.reduce((s, v) => s + (v - b) ** 2, 0)); };
  assert.ok(Math.abs(co('fl') - 0.9) < 0.02 && Math.abs(co('pot') - 0.15) < 0.02);
});
t('session blanche : légale jusqu\'au bout, adversaires sans étiquette, la méthode bat le hasard', () => {
  let a = 0, b = 0; for (let g = 0; g < 40; g++) for (const best of [true, false]) { const s = V.session({ random: E.rng(g + 5), hands: 20 }); let q, k = 0; while ((q = V.step(s)) && k++ < 400) { assert.ok(q.ok.length < q.opts.length && q.ok.includes(q.best)); assert.ok(!/Fish|Maniaque|Régulier|Serré/.test(JSON.stringify(q.table.story)), 'type dévoilé'); assert.ok(q.table.seats.slice(1).every((x) => x.tag)); V.play(s, q, best ? q.best : (r() * q.opts.length) | 0); } assert.ok(s.done && s.curve.length === 21); if (best) a += s.net; else b += s.net; }
  assert.ok(a > b, `méthode ${a}, hasard ${b}`);
});
t('tirage adaptatif : les places mal jouées reviennent plus souvent', () => {
  const st = V.fresh(); st.d = { 'pos:BTN': { n: 20, ok: 4 } }; let w = 0, z = 0; for (let i = 0; i < 1500; i++) { if (V.draw('r_open', st).table.pos === 'BTN') w++; if (V.draw('r_open', V.fresh()).table.pos === 'BTN') z++; } assert.ok(w > z * 1.2, `${w} contre ${z}`);
});
t('suite : après un permis, un terrain nouveau est toujours proposé', () => {
  const st = V.fresh(); let k = 0; while (V.nextGoal({ ...st }) && k++ < 10) { if (!st.permis[st.goal]) st.permis[st.goal] = '2027-01-01'; else { st.goal = V.nextGoal(st); st.permis[st.goal] = '2027-01-01'; } } assert.strictEqual(Object.keys(st.permis).length, 7);
});
console.log(n + ' tests réussis');

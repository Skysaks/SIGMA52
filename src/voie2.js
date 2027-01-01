// Voie rapide, suite : quatre terrains de plus (Expresso, Régulier, Tournoi avancé, Expert), exercices corrigés par les solutions
// déjà calculées du labo (préflop, flops, mains notées), choix de table, séries chronométrées et session blanche.
// Logique pure, testable sans navigateur ; complète l'objet Voie de voie.js.
(function (root) {
  const req = (g, f) => root[g] || (typeof require !== 'undefined' ? (() => { try { return require(f); } catch (e) { return null; } })() : null);
  const E = req('Engine', './engine.js'), TS = req('TableSim', './table.js'), PB = req('Playbook', './playbook.js'), PF = req('PushFold', './pushfold.js'), SP = req('Spots', './spots.js'), B = req('Board', './board.js'), V = req('Voie', './voie.js'), FR = req('FishRadar', './fishradar.js');
  const PRE = () => req('PreflopData', './preflop_data.js'), LIB = () => req('FlopLibrary', './flop_library.js'), HQ = () => req('HandQuiz', './handquiz_data.js'), SPIN = () => req('SpinData', './spin_data.js'), LOB = () => req('LobbyData', './lobby_data.js');
  const fr = (x, d = 0) => Number(x).toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }), bbs = V.bbs, pc = (x) => fr(x * 100) + ' %';
  const W = E.ALL169.map((h) => E.combos(h).length), pick = (a, r) => a[(r() * a.length) | 0], cap = (s) => s[0].toUpperCase() + s.slice(1);
  const POS = ['SB', 'BB', 'UTG', 'HJ', 'CO', 'BTN'], PRE_ORDER = ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB'], ZN = { UTG: 'UTG', HJ: 'HJ', CO: 'CO', BTN: 'Le bouton', SB: 'La petite blinde', BB: 'La grosse blinde' };
  const num = (l) => { const m = String(l).match(/(\d+(?:,\d+)?)\s*bb/); return m ? +m[1].replace(',', '.') : null; };
  const dec = (D, s, i) => D.alph.indexOf(s[i]) / 63;

  // ---------------- Photo de table à partir de positions ----------------
  // P : { pos: { put, in } } ; places absentes (Expresso) non listées.
  function snap(hero, list, stacks, o) {
    const n = list.length, h = list.indexOf(hero), at = Array.from({ length: n }, (_, i) => list[(h + i) % n]), btn = o.hu ? 'SB' : 'BTN';
    return { n, button: Math.max(0, at.indexOf(btn)), board: o.board || [], pot: +o.pot.toFixed(2), hero: o.cards, pos: hero, story: o.story,
      seats: at.map((p, i) => ({ pos: p, type: i ? 'reg' : 'toi', stack: +Math.max(0, stacks[p].stack).toFixed(1), bet: +(stacks[p].bet || 0).toFixed(2), in: stacks[p].in, allin: stacks[p].stack <= 0.01 })) };
  }
  const you = (p, hero) => (p === hero ? 'tu' : p), vb = (p, hero, v) => `${you(p, hero)} ${v}${p === hero ? 's' : ''}`;

  // ---------------- Préflop : nœuds du solveur ----------------
  const node = (cfg, key) => cfg.nodes.find((n) => n.key === key), actOf = (n, k) => n.acts.findIndex((a) => a.k === k);
  // Fréquence avec laquelle la main arrive vraiment à ce nœud (action précédente du héros).
  function reachOf(D, cfg, key, i) {
    const [t, x] = key.split(':'), prev = { v3a: ['rfi:' + x, 'r'], lpr: ['rfi:SB', 'c'], lps: ['rfi:SB', 'c'] }[t]; if (!prev) return 1;
    const n = node(cfg, prev[0]), a = n ? actOf(n, prev[1]) : -1; return a < 0 ? 0 : dec(D, n.f[a], i);
  }
  function preState(cfg, key) {
    const S = cfg.stack, [t, x, y, z] = key.split(':'), list = cfg.hu ? ['SB', 'BB'] : cfg.fmt === 'spin' ? ['SB', 'BB', 'BTN'] : POS, order = PRE_ORDER.filter((p) => list.includes(p)), put = Object.fromEntries(list.map((p) => [p, p === 'SB' ? 0.5 : p === 'BB' ? 1 : 0])), out = new Set(), ln = [];
    const open = (p) => num(node(cfg, 'rfi:' + p)?.acts.find((a) => a.k === 'r')?.l) || cfg.open, before = (p) => order.slice(0, order.indexOf(p)), folds = (L) => { if (!L.length) return; L.forEach((p) => out.add(p)); ln.push(L.length === 1 ? `${L[0]} se couche` : L.length === order.length - 2 && t === 'rfi' ? 'tout le monde se couche' : `${L.length} joueurs se couchent`); }, btw = (a, b) => order.slice(order.indexOf(a) + 1, order.indexOf(b));
    let hero;
    if (t === 'rfi') { hero = x; folds(before(x)); }
    else if (t === 'vo' || t === 'vsh') { hero = y; folds(before(x)); put[x] = t === 'vsh' ? S : open(x); ln.push(t === 'vsh' ? `${x} fait tapis (${bbs(S)})` : `${x} relance à ${bbs(put[x])}`); folds(btw(x, y)); }
    else if (t === 'v3a') { hero = x; folds(before(x)); put[x] = open(x); ln.push(`tu relances à ${bbs(put[x])}`); folds(btw(x, y)); put[y] = S; ln.push(`${y} fait tapis (${bbs(S)})`); folds(order.filter((p) => order.indexOf(p) > order.indexOf(y))); }
    else if (t === 'sq') { hero = z; folds(before(x)); put[x] = open(x); ln.push(`${x} relance à ${bbs(put[x])}`); folds(btw(x, y)); put[y] = put[x]; ln.push(`${y} paie`); folds(btw(y, z)); }
    else if (t === 'lp') { hero = 'BB'; folds(before('SB')); put.SB = 1; ln.push('SB complète (1 bb)'); }
    else if (t === 'lps') { hero = 'SB'; folds(before('SB')); put.SB = 1; put.BB = S; ln.push('tu complètes (1 bb)', `BB fait tapis (${bbs(S)})`); }
    else return null;
    const st = Object.fromEntries(list.map((p) => [p, { stack: S - put[p] - (p === 'BB' ? cfg.ante || 0 : 0), bet: put[p], in: !out.has(p) }]));
    return { hero, list, st, pot: list.reduce((a, p) => a + put[p], 0) + (cfg.ante || 0), story: [['Avant le flop', ln.length ? cap(ln.join(', ')) : 'Tu parles en premier.']] };
  }
  const RULE_PRE = { rfi: 'Moins il reste de joueurs derrière toi, plus tu ouvres.', vo: 'Une bonne main en position paie ou sur-relance ; une main moyenne se couche.', vsh: 'Payer un tapis demande plus que le pousser : tu dois gagner à l\'abattage.', v3a: 'Tu as déjà mis des jetons, mais seule ta cote compte maintenant.', sq: 'Deux adversaires ont montré de l\'intérêt : sur-relance avec le haut de ta range, couche le reste.', lp: 'Il a montré une main moyenne : relance tes bonnes mains, le reste voit le flop gratuitement.', lps: 'Tu as complété : ne paie le tapis qu\'avec le haut de ta range.' };
  // o : { cfg: [ids], key: RegExp, gap: perte minimale d'une mauvaise réponse (bb), spin }
  function preQ(o, r) {
    const D = o.spin ? SPIN() : PRE(); if (!D) return null; const cfgs = D.configs.filter((c) => o.cfg.includes(c.id));
    const cfg = pick(cfgs, r), keys = cfg.nodes.filter((n) => o.key.test(n.key)); if (!keys.length) return null;
    const want = r(); let keep = null;
    for (let q = 0; q < 160; q++) {
      const n = pick(keys, r), i = (r() * 169) | 0; if (reachOf(D, cfg, n.key, i) < 0.3) continue;
      const loss = n.l.map((s) => dec(D, s, i) ** 2 * D.lossMax), f = n.f.map((s) => dec(D, s, i)), ok = loss.map((x, k) => (x <= 0.04 || f[k] >= 0.3 ? k : -1)).filter((k) => k >= 0), bad = loss.filter((_, k) => !ok.includes(k));
      if (!bad.length || Math.min(...bad) < (o.gap || 0.08)) continue; // réponse douteuse : le solveur est simplifié, on ne la pose pas
      const best = f.indexOf(Math.max(...f)); if (!ok.includes(best)) continue; const passive = n.acts[best].k === 'f' || n.acts[best].k === 'x'; if (passive && TS.handPct(comboOf(i, r)) > 0.7 && r() < 0.85) continue;
      if (Math.min(...bad) > 2.5 && r() < 0.7) continue; // trop évident
      const target = Math.min(n.acts.length - 1, (want * n.acts.length) | 0); if (best !== target) { keep = keep || [n, i, loss, f, ok, best]; continue; }
      return mk(n, i, loss, f, ok, best);
    }
    return keep ? mk(...keep) : null;
    function mk(n, i, loss, f, ok, best) {
      const s = preState(cfg, n.key), t = n.key.split(':')[0], h = E.ALL169[i], share = n.acts.map((_, k) => W.reduce((a, w, j) => a + w * dec(D, n.f[k], j), 0) / 1326), play = 1 - share[0];
      const worst = loss.map((x, k) => [x, k]).filter(([, k]) => !ok.includes(k)).sort((a, b) => b[0] - a[0])[0];
      return { kind: 'table', rule: t, solver: 'pre', table: snap(s.hero, s.list, s.st, { hu: cfg.hu, pot: s.pot, story: s.story, cards: comboOf(i, r) }), opts: n.acts.map((a) => ({ l: nicePre(a.l), type: a.k === 'f' ? 'fold' : a.k === 'x' ? 'check' : a.k === 'c' ? 'call' : 'raise', note: null })), ok, best, freq: f.map((x) => +x.toFixed(2)), loss: loss.map((x) => +x.toFixed(2)), lv: null, cost: 0, ctx: cfg.label,
        why: `${t === 'vo' && n.acts.some((a) => a.k === 'a') ? 'Tapis courts : un tapis par-dessus gagne souvent sans abattage.' : RULE_PRE[t] || ''} ${h} : ${nicePre(n.acts[best].l).toLowerCase()}. ${nicePre(n.acts[worst[1]].l)} coûte environ ${bbs(worst[0])}.${t === 'rfi' ? ` À cette place, on joue ${pc(play)} des mains.` : ''}` };
    }
  }
  const nicePre = (l) => String(l).replace(/^(3-bet|4-bet|Squeeze|Sur-relancer) ([\d,]+) bb/, 'Sur-relancer à $2\u00a0bb').replace(/^Relancer ([\d,]+) bb/, 'Relancer à $1\u00a0bb').replace(/^Tapis \(squeeze\)/, 'Tapis').replace(/^Check$/, 'Parole').replace(/^Compléter \(limp\)/, 'Compléter').replace(/^Payer \(pot à trois\)/, 'Payer');
  const comboOf = (i, r) => pick(E.combos(E.ALL169[i]), r).slice().sort((a, b) => b - a);

  // ---------------- Après le flop : bibliothèque de flops résolus ----------------
  const TYPE_FR = { srp: 'pot simple', '3bp': 'pot sur-relancé', '4bp': 'pot sur-relancé deux fois' };
  function catText(cards, board) { const L = PB.level(cards, board), d = L.outs >= 12 ? 'gros tirage' : L.outs === 9 ? 'tirage couleur' : L.outs === 8 ? 'tirage suite par les deux bouts' : L.outs === 4 ? 'tirage suite par le milieu' : ''; return { L, t: L.lv === 'rien' ? d || 'rien' : PB.LV_FR[L.lv] + (d ? ` et ${d}` : '') }; }
  function texture(b) { const s = b.map((c) => c >> 2).sort((x, y) => y - x), n = new Set(b.map((c) => c & 3)).size, hi = s[0] === 12 ? 'as' : s[0] === 11 ? 'roi' : s[0] === 10 ? 'dame' : s[0] === 9 ? 'valet' : null; return [new Set(s).size < 3 ? 'pairé' : s[0] - s[2] <= 4 ? 'connecté' : 'sec', n === 1 ? 'd\'une seule couleur' : n === 2 ? 'à deux couleurs' : 'de trois couleurs', hi ? `hauteur ${hi}` : 'bas']; }
  function libQ(o, r) {
    const Lb = LIB(); if (!Lb) return null; const want = r();
    for (let q = 0, keep = null; q < 220; q++) {
      if (q === 219 && keep) return mk(...keep);
      const sc = Lb.scenarios.find((s) => s.id === pick(o.sc, r)); if (!sc) continue; const f = pick(sc.flops, r), which = pick(o.node, r), n = f[which], board = E.parseCards(f.b), suits = new Set(board.map((c) => c & 3)).size; if (suits === 1 || !n) continue;
      const i = (r() * 169) | 0; if (n.s[0][i] === '.') continue; const h = E.ALL169[i]; if (suits === 2 && h[2] === 's') continue; // la bibliothèque moyenne les couleurs : on écarte les mains où la couleur change la réponse
      const cs = E.combos(h).filter((c) => !board.includes(c[0]) && !board.includes(c[1])); if (!cs.length) continue; const cards = pick(cs, r).slice().sort((a, b) => b - a);
      const fq = n.s.map((s) => dec(Lb, s, i)), ok = fq.map((x, k) => (x >= 0.12 ? k : -1)).filter((k) => k >= 0), bad = fq.filter((x) => x < 0.05); if (!bad.length || ok.length === fq.length || ok.length + bad.length < fq.length) continue;
      const best = fq.indexOf(Math.max(...fq)); if (fq[best] < 0.55) continue; const args = [sc, f, which, n, board, cards, fq, ok, best]; if (best !== Math.min(fq.length - 1, (want * fq.length) | 0)) { if (!keep) keep = args; continue; }
      return mk(...args);
    }
    return null;
    function mk(sc, f, which, n, board, cards, fq, ok, best) {
      const [type, x, y, tag] = sc.id.split('-'), S = !tag ? 100 : +tag.replace('t', ''), mtt = tag && tag[0] === 't', post = ['SB', 'BB', 'UTG', 'HJ', 'CO', 'BTN'], oop = post.indexOf(x) < post.indexOf(y) ? x : y, ip = oop === x ? y : x, act = sc.actor === 'ip' ? ip : oop, hero = which === 'n1' ? act : act === ip ? oop : ip;
      const small = num1(f.n1.act[1]), big = num1(f.n1.act[2] || f.n1.act[1]), pot = Math.round((f.n1.act[2] ? big / 0.75 : small / 0.33) * 2) / 2, eff = +(S - (pot - (mtt ? 2.5 : 1)) / 2).toFixed(1), bet = which === 'n2' ? small : 0;
      const line = { srp: `${x} relance, ${y} paie`, '3bp': `${x} relance, ${y} sur-relance, ${x} paie`, '4bp': `${x} relance, ${y} sur-relance, ${x} relance encore, ${y} paie` }[type].replace(new RegExp(`${hero} (sur-relance|relance encore|relance|paie)`, 'g'), (_, v) => ({ 'sur-relance': 'tu sur-relances', relance: 'tu relances', 'relance encore': 'tu relances encore', paie: 'tu paies' }[v]));
      const fl = []; if (act === ip) fl.push(oop === hero ? 'tu dis parole' : `${oop} dit parole`); if (which === 'n2') fl.push(`${act} mise ${bbs(small)}`);
      const st = Object.fromEntries(POS.map((p) => [p, { stack: p === act && which === 'n2' ? eff - small : p === x || p === y ? eff : S - (p === 'SB' ? 0.5 : p === 'BB' ? 1 : 0), bet: p === act && which === 'n2' ? small : 0, in: p === x || p === y }]));
      const tot = n.act.map(() => 0); let w0 = 0; W.forEach((w, j) => { if (n.s[0][j] === '.') return; w0 += w; tot.forEach((_, k) => (tot[k] += w * dec(Lb, n.s[k], j))); }); const all = tot.map((t) => t / w0), c = catText(cards, board), names = n.act.map(nice);
      const adv = which === 'n1' ? (all[0] < 0.35 ? 'Ce tableau t\'avantage : la plupart de tes mains misent.' : all[0] > 0.58 ? 'Ce tableau aide aussi l\'adversaire : beaucoup de paroles.' : 'Ici, tu mises environ une main sur deux : les bonnes et quelques tirages.') : 'Face à une petite mise, presque toutes les mains avec une paire ou un tirage continuent.';
      return { kind: 'table', rule: which === 'n1' ? 'cbet' : 'defense', solver: 'flop', table: snap(hero, POS, st, { board, cards, pot: pot + bet, story: [['Avant le flop', cap(line)], ['Flop', fl.length ? cap(fl.join(', ')) : 'Tu parles en premier.']] }), opts: names.map((l, k) => ({ l, type: ['x', 'f', 'c'].includes(n.k[k]) ? { x: 'check', f: 'fold', c: 'call' }[n.k[k]] : 'raise', note: null })), ok, best, freq: fq.map((v) => +v.toFixed(2)), all: all.map((v) => +v.toFixed(2)), lv: c.L.lv, cost: bet, ctx: `${cap(TYPE_FR[type])}, ${S} bb${mtt ? ', tournoi' : ''}`,
        why: `Tu as : ${c.t}. Tableau ${texture(board).join(', ')}. ${adv} Avec toutes tes mains : ${names.map((l, k) => `${l.split(' · ')[0].toLowerCase()} ${pc(all[k])}`).join(', ')}.` };
    }
  }
  const num1 = (l) => { const m = String(l).match(/(\d+(?:,\d+)?)/); return m ? +m[1].replace(',', '.') : 0; };
  // Libellés du solveur → français simple (« Miser 1,8 (33 %) » → « Miser 1,8 bb · 33 % du pot »).
  const nice = (l) => String(l).replace(/^Check$/, 'Parole').replace(/^Suivre ([\d,]+)/, 'Payer $1\u00a0bb').replace(/^Relancer à ([\d,]+)/, 'Relancer à $1\u00a0bb').replace(/^Miser ([\d,]+) \((\d+) ?%\)/, 'Miser $1\u00a0bb · $2 % du pot').replace(/^Tapis ([\d,]+).*/, 'Tapis ($1\u00a0bb)');

  // ---------------- Turn et river : mains notées en EV ----------------
  function hqQ(o, r) {
    const L = HQ(); if (!L) return null; if (!hqQ.ix) hqQ.ix = {}; const key = o.len + (o.sc || ''); const ix = hqQ.ix[key] || (hqQ.ix[key] = L.map((x, i) => i).filter((i) => L[i].b.length / 2 === o.len && (!o.sc || o.sc.test(L[i].s))));
    let keep = null; const want = r() < 0.5;
    for (let q = 0; q < 60; q++) { const i = pick(ix, r), x = L[i], mx = Math.max(...x.e), loss = x.e.map((e) => mx - e), tol = Math.max(0.05, x.pot * 0.012), ok = loss.map((l, k) => (l <= tol ? k : -1)).filter((k) => k >= 0), bad = loss.filter((l) => l > tol); if (!bad.length || Math.min(...bad) < x.pot * 0.03) continue; const best = x.e.indexOf(mx), pas = /^(Check|Se coucher)/.test(x.o[best]); if (pas !== want) { keep = keep || [i, x, loss, ok, best]; continue; } return mk(i, x, loss, ok, best); }
    return keep ? mk(...keep) : null;
    function mk(i, x, loss, ok, best) {
      const hero = x.n[x.p], opp = x.n[1 - x.p], board = E.parseCards(x.b), cards = E.parseCards(x.h).sort((a, b) => b - a), pre = x.s.replace(/3-bet/g, 'sur-relance').replace(/ouvre/g, 'relance').replace(new RegExp(`${hero} (sur-relance|relance|paie)`, 'g'), (_, v) => `tu ${v}s`), story = [['Avant le flop', cap(pre)]], put = { [hero]: 0, [opp]: 0 }; let cur = ['Flop', []];
      for (const seg of x.l.split(' · ')) { const m = seg.match(/^(Turn|River) (\S+)/); if (m) { story.push([cur[0], cap(cur[1].join(', ')) || 'Pas encore d\'action.']); cur = [m[1], []]; put[hero] = put[opp] = 0; continue; } if (!seg.includes(' : ')) continue; const [p, a] = seg.split(' : '), me = p === hero, v = num1(a), lw = a.toLowerCase(); if (/^miser|^relancer|^tapis/.test(lw)) put[p] = v; if (/^suivre/.test(lw)) put[p] = put[me ? opp : hero]; cur[1].push(/^check/.test(lw) ? `${vb(p, hero, 'di')}${me ? '' : 't'} parole` : /^miser/.test(lw) ? `${vb(p, hero, 'mise')} ${bbs(v)}` : /^suivre/.test(lw) ? `${vb(p, hero, 'paie')}${v ? ' ' + bbs(v) : ''}` : /^relancer/.test(lw) ? `${vb(p, hero, 'relance')} à ${bbs(v)}` : `${me ? 'tu fais' : p + ' fait'} tapis`); }
      story.push([cur[0], cur[1].length ? cap(cur[1].join(', ')) : 'Tu parles en premier.']);
      const st = Object.fromEntries(POS.map((p) => [p, { stack: p === hero || p === opp ? x.st - (put[p] || 0) : 100, bet: put[p] || 0, in: p === hero || p === opp }])), c = catText(cards, board), names = x.o.map(nice);
      return { kind: 'table', rule: o.len === 4 ? 'turn' : 'river', solver: 'ev', table: snap(hero, POS, st, { board, cards, pot: x.pot, story }), opts: names.map((l) => ({ l, type: /^Parole/.test(l) ? 'check' : /^Se coucher/.test(l) ? 'fold' : /^Payer/.test(l) ? 'call' : 'raise', note: null })), ok, best, freq: x.f.map((v) => +(+v).toFixed(2)), loss: loss.map((v) => +v.toFixed(2)), lv: c.L.lv, cost: put[opp] || 0, qi: i, ctx: `${o.len === 4 ? 'Turn' : 'River'}, ${/3-bet/.test(x.s) ? 'pot sur-relancé' : 'pot simple'}, 100 bb`,
        why: `Tu as : ${c.t}. ${names.map((l, k) => `${l.split(' · ')[0]} : ${x.e[k] >= 0 ? '+' : '−'}${fr(Math.abs(x.e[k]), 2)} bb`).join(', ')}.${/^Miser|^Relancer|^Tapis/.test(names[best]) ? (['monstre', 'forte'].includes(c.L.lv) ? ' Tu mises pour être payé par moins bien.' : ' Tu mises pour faire coucher mieux ou grossir le pot avec tes tirages.') : /^Parole/.test(names[best]) ? ' Miser ferait surtout coucher les mains que tu bats.' : /^Payer/.test(names[best]) ? ' Ta main bat assez de ses mises pour payer.' : ' Trop de ses mises te battent à ce prix.'}` };
    }
  }

  // ---------------- Choisir sa table ----------------
  function lobbyQ(r) {
    const D = LOB(); if (!D || D.tables.length < 6) return null;
    for (let q = 0; q < 200; q++) {
      const T = [pick(D.tables, r), pick(D.tables, r), pick(D.tables, r)], s = T.map((t, i) => [t.wr, i]).sort((a, b) => b[0] - a[0]); if (new Set(T.map((t) => t.L)).size < 3 || s[0][0] - s[1][0] < 25) continue; if (new Set(T.map((t) => Math.round(t.fl * 100))).size < 3) continue;
      const best = s[0][1], row = (t) => `Joueurs par flop : ${pc(t.fl)} · pot moyen ${fr(t.pot, 0)} bb`, nf = T.map((t) => [...t.L].filter((c) => c === '0').length);
      return { kind: 'q', q: 'Trois tables ont une place libre. Laquelle prends-tu ?', opts: T.map((t, i) => `Table ${i + 1} · ${row(t)}`), wide: true, ok: [best], best, why: `La même méthode y gagne ${T.map((t, i) => `${t.wr >= 0 ? '+' : '−'}${fr(Math.abs(t.wr))} à la table ${i + 1} (${nf[i]} fish)`).join(', ')}, en bb pour 100 mains simulées. Le pot moyen trompe : deux maniaques gonflent les pots sans payer tes bonnes mains. Regarde d'abord combien de joueurs voient le flop.` };
    }
    return null;
  }
  const spot = (type, r) => { const x = SP.GEN[type](r), strip = (h) => String(h).replace(/<[^>]+>/g, ''); return { kind: 'q', tag: x.title, q: strip(x.prompt).replace(/checke vers toi/, 'dit parole'), cards: x.cards, board: x.board, opts: x.opts.map((o) => strip(o).replace(/^Checker$/, 'Parole')), ok: [x.ok], best: x.ok, why: strip(x.why).replace(/ Même main contre chaque profil[\s\S]*?(?=Jouer ici comme|Ici, le même choix|$)/, ' ').replace(/Ici, le même choix[^.]*\./, '').replace(/ Profils et pourcentages :[\s\S]*$/, '') + (type === 'profils' ? ' Pourcentages supposés, à ajuster avec ce que tu observes.' : '') }; };
  function duelQ(r) { // tête-à-tête, tapis courts sans ante : tapis ou couché de la petite blinde, et réponse de la grosse
    const yes = r() < 0.5, call = r() < 0.45;
    for (let q = 0; q < 300; q++) { const S = pick([5, 6, 8, 10, 12], r), g = PF.get(S, 1, 0), i = (r() * 169) | 0, ev = call ? PF.evCall(i, S, 1, 0, 0, g.push) : PF.evPush(i, S, 1, 0, g.call); if (Math.abs(ev) < 0.12 || Math.abs(ev) > 1.8 || (ev > 0 !== yes && q < 200)) continue; const h = E.ALL169[i], ok = ev > 0 ? 1 : 0;
      return { kind: 'q', cards: comboOf(i, r), tag: `Tête-à-tête · ${S} bb · sans ante`, q: call ? 'La petite blinde pousse son tapis. Tu es en grosse blinde.' : 'Tu es en petite blinde, premier à parler.', opts: ['Se coucher', call ? 'Payer' : 'Tapis'], ok: [ok], best: ok, ev, why: `${call ? 'Payer' : 'Pousser'} ${h} ${ev > 0 ? 'rapporte' : 'coûte'} ${fr(Math.abs(ev), 2)} bb par rapport à se coucher. À ${S} bb, on ${call ? 'paie' : 'pousse'} ${pc(PF.pct(call ? g.call[0] : g.push))} des mains.` }; }
    return null;
  }

  // ---------------- Compétences ----------------
  const G = V.GEN, Q = (q, opts, ok, why) => ({ q, opts, ok, why }), add = (s) => { V.SKILLS.push(s); V.byId[s.id] = s; };
  add({ id: 'table', route: 'cash', t: 'Choisir sa table', min: 4, kind: 'gen', rule: 'Prends la table où le plus de joueurs voient le flop.', pts: ['Le lobby affiche la part de joueurs par flop et le pot moyen. Le premier chiffre compte le plus.', 'Beaucoup de joueurs par flop : des gens qui paient trop. Sur 48 tables simulées, ce chiffre suit ton gain de très près (corrélation 0,90) ; le pot moyen, presque pas (0,15).', 'Gros pots mais peu de joueurs par flop : souvent des maniaques. Table plus chère à jouer.', 'Le fish s\'en va ? Tu regardes ailleurs.'] });
  // Expresso
  add({ id: 'x_regles', route: 'expresso', t: 'Ce qui change à trois', min: 6, kind: 'quiz', rule: 'Trois joueurs, tapis courts, un seul gagnant : presque tout se décide avant le flop.', pts: ['Tu es dans les blindes deux mains sur trois : attendre coûte cher.', 'Le gagnant prend tout (sauf gros multiplicateurs) : un jeton vaut toujours pareil, pas de bulle.', 'La cagnotte est tirée au sort : la plupart des parties se jouent pour deux ou trois fois la mise.'] });
  add({ id: 'x_trois', route: 'expresso', t: 'Jouer à trois', min: 10, kind: 'gen', rule: 'Au bouton : relance à 2 bb ou couche. En petite blinde face au bouton : tapis ou couché.', pts: ['Au bouton, environ une main sur trois suffit : paires, as, grosses cartes.', 'En petite blinde, si le bouton relance : pas de demi-mesure. Une main sur cinq fait tapis, le reste se couche.', 'En petite blinde contre la grosse seule : tu joues presque tout, souvent en complétant.'] });
  add({ id: 'x_call', route: 'expresso', t: 'Payer un tapis à trois', min: 8, kind: 'gen', rule: 'Regarde d\'où vient le tapis : bouton serré, petite blinde large.', pts: ['Contre le tapis du bouton à 15 bb, tu paies à peu près une main sur six.', 'Contre celui de la petite blinde, presque une sur trois.', 'Tu avais relancé et on te met à tapis : ce que tu as déjà misé compte dans le prix, pas dans la fierté.'] });
  add({ id: 'x_duel', route: 'expresso', t: 'Le tête-à-tête', min: 12, kind: 'gen', rule: 'À deux, sous 12 bb : la petite blinde pousse large, la grosse paie large.', pts: ['La petite blinde est aussi le bouton : elle parle en premier avant le flop, en dernier après.', 'À 10 bb, elle pousse près de six mains sur dix ; la grosse blinde en paie près de quatre sur dix.', 'Plus le tapis est court, plus les deux s\'élargissent.'] });
  add({ id: 'x_plan', route: 'expresso', t: 'Budget et mental Expresso', min: 5, kind: 'quiz', rule: 'Cent entrées devant toi, une limite basse, et des séries fixées d\'avance.', pts: ['Le prélèvement est caché dans les multiplicateurs : la cagnotte moyenne est plus petite que la somme des mises.', 'Perdre dix parties de suite arrive souvent, même en jouant bien.', 'Fixe un nombre de parties avant de commencer. Pas « jusqu\'au gros multiplicateur ».'] });
  // Régulier
  add({ id: 'r_open', route: 'reg', t: 'Ouvrir juste, place par place', min: 10, kind: 'gen', rule: 'Cinq places, cinq grilles : 14 % des mains en UTG, 19 % en HJ, 27 % au cutoff, 44 % au bouton.', pts: ['Ta grille de départ était volontairement serrée au milieu. Tu l\'ouvres maintenant.', 'Ce qui entre en premier : les mains assorties qui se suivent et les as assortis.', 'Ce qui reste dehors : les grosses cartes dépareillées avec une petite (K7, Q8).'] });
  add({ id: 'r_vs', route: 'reg', t: 'Répondre à une ouverture', min: 10, kind: 'gen', rule: 'Plus il ouvre tôt, plus tu te couches. En petite blinde : sur-relance ou couché.', pts: ['Au bouton contre UTG, tu joues 18 % des mains ; contre le cutoff, 24 %.', 'En petite blinde contre le bouton : presque toujours sur-relance ou couché, 3 % de calls seulement.', 'Sur-relance aussi quelques mains assorties moyennes : elles bloquent peu et se jouent bien si on te paie.'] });
  add({ id: 'r_bb', route: 'reg', t: 'Défendre la grosse blinde', min: 8, kind: 'gen', rule: 'Tu as déjà payé 1 bb : défends large contre le bouton, serré contre UTG.', pts: ['Tu te couches bien plus contre UTG que contre le bouton : 61 % contre 23 % dans notre solveur, qui défend un peu trop.', 'Les mains assorties paient presque toujours ; les dépareillées sans as ni lien se couchent.', 'Tu joueras hors de position : pas de gros pot sans une vraie main.'] });
  add({ id: 'r_cbet', route: 'reg', t: 'Miser au flop selon le tableau', min: 12, kind: 'gen', rule: 'Tu as relancé, il dit parole. Tu mises une fois sur deux, et le tableau choisit la taille.', pts: ['Tableau pairé : mise plus souvent, et petit (44 % de petites mises, 17 % de grosses).', 'Hauteur as : parole ou grosse mise. Peu de petites.', 'Une seule couleur : ralentis, parole 57 % du temps.', 'Tes mains moyennes disent parole : elles veulent un abattage pas cher.'] });
  add({ id: 'r_def', route: 'reg', t: 'Défendre contre la mise au flop', min: 10, kind: 'gen', rule: 'Face à un tiers du pot, tu continues avec sept mains sur dix.', pts: ['29 % de couchés, 56 % de calls, 15 % de relances : c\'est la réponse moyenne de la grosse blinde.', 'Toute paire paie. Les tirages aussi, ou relancent.', 'La relance se fait avec tes très bonnes mains et tes tirages, pas avec tes paires moyennes.'] });
  add({ id: 'r_turn', route: 'reg', t: 'Le turn : continuer ou freiner', min: 10, kind: 'gen', rule: 'Au turn, choisis un camp : la main continue pour grossir le pot, ou elle vise l\'abattage.', pts: ['Grosse main : mise encore. Le pot de la river se construit ici.', 'Paire moyenne : parole, puis paie une mise raisonnable.', 'Tirage : mise si l\'adversaire peut se coucher, sinon prends la carte gratuite.'] });
  add({ id: 'r_river', route: 'reg', t: 'La river : valeur, bluff ou abattage', min: 10, kind: 'gen', rule: 'À la river, une seule question : quelles mains moins bonnes paient, quelles meilleures se couchent ?', pts: ['Aucune des deux ? Parole.', 'Bluffe avec les mains qui ne gagnent jamais à l\'abattage, pas avec une petite paire.', 'Face à une mise du pot, ta main doit gagner une fois sur trois pour payer.'] });
  add({ id: 'r_types', route: 'reg', t: 'Même main, autre adversaire', min: 8, kind: 'gen', rule: 'La bonne décision change avec le joueur : bluffe celui qui se couche, paie celui qui bluffe.', pts: ['Fish : mise plus de mains pour la valeur, aucun bluff.', 'Très serré : bluffe-le, et crois ses grosses mises.', 'Maniaque : dis parole et paie.'] });
  // Tournoi avancé
  add({ id: 'm_open', route: 'mttpro', t: 'Ouvrir de 20 à 60 bb', min: 10, kind: 'gen', rule: 'Relance à un peu plus de 2 bb. À 20 bb, certaines mains font directement tapis.', pts: ['L\'ante grossit le pot : voler les blindes rapporte plus qu\'en cash game.', 'À 40 bb, le bouton ouvre plus d\'une main sur deux.', 'À 20 bb au cutoff et au bouton : petites paires et as moyens préfèrent le tapis à la petite relance.'] });
  add({ id: 'm_resteal', route: 'mttpro', t: 'Le tapis par-dessus une ouverture', min: 10, kind: 'gen', rule: 'De 20 à 30 bb, face à une relance tardive : tapis ou couché.', pts: ['Il a ouvert large, il ne paiera qu\'avec sa bonne moitié : tu gagnes souvent sans abattage.', 'En petite blinde contre le bouton : un peu plus d\'une main sur quatre.', 'Paires, as avec une bonne carte, et mains assorties hautes : elles gardent des chances quand on te paie.'] });
  add({ id: 'm_vs', route: 'mttpro', t: 'Ton ouverture se fait pousser', min: 8, kind: 'gen', rule: 'Calcule le prix, pas la fierté : ce qu\'il reste à payer ÷ le pot final.', pts: ['À 20 bb, il te faut un peu plus de 40 % de chances de gagner.', 'Contre un tapis des blindes, paie plus large que contre un joueur en début de parole.'] });
  add({ id: 'm_flop', route: 'mttpro', t: 'Le flop à 40 bb', min: 10, kind: 'gen', rule: 'Tapis plus court, mises plus petites et plus fréquentes.', pts: ['Au bouton contre la grosse blinde, le solveur mise 70 % du temps, le plus souvent un tiers du pot.', 'Hauteur as ou roi : mise presque tout, petit.', 'Une top paire suffit pour jouer tout ton tapis.'] });
  add({ id: 'm_prime', route: 'mttpro', t: 'Les tournois à primes', min: 8, kind: 'gen', rule: 'Une prime que tu peux gagner s\'ajoute au pot : tu paies plus large, seulement si tu couvres l\'adversaire.', pts: ['Convertis la prime en jetons, puis fais le calcul de cote habituel.', 'S\'il a plus de jetons que toi, sa prime n\'est pas en jeu.', 'Tout le monde paie plus large : tes bluffs à tapis valent moins.'] });
  add({ id: 'm_finale', route: 'mttpro', t: 'Table finale et accords', min: 6, kind: 'quiz', rule: 'En finale, le tapis moyen souffre, le gros tapis attaque, le plus petit attend moins longtemps que les autres.', pts: ['Regarde qui est plus court que toi avant de risquer ton tapis.', 'Accord : compare toujours l\'offre à ta part calculée (outil ICM).', 'À deux, plus de palier : retour au jeu normal.'] });
  // Expert
  add({ id: 'e_3bet', route: 'expert', t: 'Le pot sur-relancé : attaquer', min: 10, kind: 'gen', rule: 'Tu as sur-relancé et on t\'a payé : mise très souvent, même en premier de parole.', pts: ['En grosse blinde contre le bouton, le solveur mise 82 % du temps.', 'Ta range contient les plus grosses paires, la sienne presque jamais.', 'Tableaux bas et connectés : ralentis un peu.'] });
  add({ id: 'e_def3', route: 'expert', t: 'Le pot sur-relancé : défendre', min: 10, kind: 'gen', rule: 'Face à une petite mise, garde tes paires et tes tirages, couche les cartes hautes sans rien.', pts: ['Au bouton contre la grosse blinde : 26 % de couchés, 66 % de calls.', 'Au cutoff contre le bouton, hors de position : presque une main sur deux se couche.', 'Peu de relances : le pot est déjà gros.'] });
  add({ id: 'e_4bet', route: 'expert', t: 'Le pot relancé quatre fois', min: 8, kind: 'gen', rule: 'Pot énorme, tapis court derrière : petite mise presque systématique, puis le reste à la river ou au turn.', pts: ['Après avoir relancé le dernier, le solveur mise un tiers du pot 80 % du temps.', 'Le défenseur couche plus d\'une main sur deux.', 'Seule la hauteur as mérite quelques paroles.'] });
  add({ id: 'e_sq', route: 'expert', t: 'Le squeeze', min: 8, kind: 'gen', rule: 'Une relance, un payeur : sur-relance gros avec le haut de ta range.', pts: ['Le payeur a une main moyenne : il se couche presque toujours.', '8 % des mains suffisent, à 10 bb en position et 12,5 bb depuis les blindes.', 'Contre deux fish : seulement pour la valeur.'] });
  add({ id: 'e_prof', route: 'expert', t: 'Jouer 40 ou 150 bb', min: 8, kind: 'gen', rule: 'Le tapis change la mise : plus il est profond, plus les grosses mises et les tirages gagnent en valeur.', pts: ['À 150 bb, le bouton mise deux fois sur trois au flop, une fois sur deux en gros.', 'À 40 bb, surtout de petites mises : le tapis entre facilement en deux mises.', 'Une simple paire vaut un tapis de 40 bb, rarement un tapis de 150.'] });
  add({ id: 'e_bvb', route: 'expert', t: 'Blinde contre blinde', min: 10, kind: 'gen', rule: 'Deux ranges très larges : personne n\'a souvent une vraie main, défends-toi.', pts: ['Face au limp de la petite blinde, relance environ quatre mains sur dix.', 'Au flop, la petite blinde mise une fois sur deux, surtout petit.', 'En grosse blinde, tu couches moins d\'une main sur quatre face à la petite mise, et tu relances une fois sur cinq.'] });
  add({ id: 'e_maths', route: 'expert', t: 'Défense minimale et combos', min: 8, kind: 'gen', rule: 'Défense minimale : pot ÷ (pot + mise). Face à une mise du pot, garde une main sur deux.', pts: ['Une main avec deux cartes différentes : 16 combinaisons. Une paire : 6.', 'Tes cartes et celles du tableau en retirent : c\'est ce qui trie tes bons bluffs.', 'Contre un joueur qui bluffe trop peu, défends moins que ça.'] });

  const SRP = ['srp-BTN-BB', 'srp-CO-BB', 'srp-HJ-BB', 'srp-UTG-BB'], B3 = ['3bp-BTN-BB', '3bp-BTN-SB', '3bp-CO-BTN', '3bp-CO-BB', '3bp-HJ-BTN', '3bp-UTG-BTN'];
  Object.assign(G, {
    table: lobbyQ,
    x_trois: (r) => preQ({ spin: true, cfg: ['spin25', 'spin15'], key: /^(rfi:(BTN|SB)|vo:BTN:SB)$/, gap: 0.12 }, r), x_call: (r) => preQ({ spin: true, cfg: ['spin25', 'spin15', 'hu15'], key: /^(vsh|v3a|lps)/, gap: 0.15 }, r), x_duel: duelQ,
    r_open: (r) => preQ({ cfg: ['cash100'], key: /^rfi:(UTG|HJ|CO|BTN)$/, gap: 0.05 }, r), r_vs: (r) => preQ({ cfg: ['cash100'], key: /^vo:(UTG|HJ|CO|BTN):(HJ|CO|BTN|SB)$/, gap: 0.12 }, r), r_bb: (r) => preQ({ cfg: ['cash100'], key: /^vo:(UTG|HJ|CO|BTN):BB$/, gap: 0.25 }, r),
    r_cbet: (r) => libQ({ sc: SRP, node: ['n1'] }, r), r_def: (r) => libQ({ sc: SRP, node: ['n2'] }, r), r_turn: (r) => hqQ({ len: 4 }, r), r_river: (r) => hqQ({ len: 5 }, r), r_types: (r) => spot('profils', r),
    m_open: (r) => preQ({ cfg: ['mtt20', 'mtt30', 'mtt40', 'mtt60'], key: /^rfi:(UTG|HJ|CO|BTN)$/, gap: 0.08 }, r), m_resteal: (r) => (r() < 0.6 ? preQ({ cfg: ['mtt20', 'mtt25', 'mtt30'], key: /^vo:(HJ|CO|BTN):SB$/, gap: 0.12 }, r) : preQ({ cfg: ['mtt20'], key: /^vo:(UTG|HJ|CO):(CO|BTN)$/, gap: 0.12 }, r)), m_vs: (r) => preQ({ cfg: ['mtt15', 'mtt20', 'mtt25'], key: /^v3a:/, gap: 0.2 }, r), m_flop: (r) => libQ({ sc: ['srp-BTN-BB-t40', 'srp-CO-BB-t40'], node: ['n1'] }, r), m_prime: (r) => spot('bounty', r),
    e_3bet: (r) => libQ({ sc: B3, node: ['n1'] }, r), e_def3: (r) => libQ({ sc: B3, node: ['n2'] }, r), e_4bet: (r) => libQ({ sc: ['4bp-BTN-BB', '4bp-CO-BTN', '4bp-BTN-SB'], node: ['n1', 'n2', 'n2'] }, r), e_sq: (r) => preQ({ cfg: ['cash100'], key: /^sq:/, gap: 0.15 }, r), e_prof: (r) => libQ({ sc: ['srp-BTN-BB-150', 'srp-CO-BB-150', 'srp-BTN-BB-40', 'srp-CO-BB-40'], node: ['n1'] }, r),
    e_bvb: (r) => (r() < 0.35 ? preQ({ cfg: ['cash100'], key: /^lp:SB$/, gap: 0.08 }, r) : libQ({ sc: ['srp-SB-BB'], node: ['n1', 'n2'] }, r)), e_maths: (r) => spot(r() < 0.5 ? 'mdf' : 'combos', r),
  });
  Object.assign(V.QUIZ, {
    x_regles: [
      Q('À trois joueurs, sur trois mains, combien de fois es-tu dans les blindes ?', ['Une', 'Deux', 'Trois'], 1, 'Petite blinde, grosse blinde, bouton : deux mains sur trois te coûtent.'),
      Q('Une seule place payée. Faut-il payer plus serré près de la fin, comme en tournoi ?', ['Oui, l\'argent est proche', 'Non, un jeton vaut toujours pareil'], 1, 'Pas de palier à atteindre : le calcul en jetons suffit.'),
      Q('Tu commences avec 500 jetons, blindes 10/20. Ton tapis ?', ['25 bb', '50 bb', '100 bb'], 0, '500 ÷ 20 = 25 bb, quatre fois moins qu\'en cash game.'),
      Q('Les blindes montent toutes les minutes ou presque. Conséquence ?', ['Je peux attendre les as', 'Je dois jouer plus de mains, plus vite'], 1, 'Ton tapis fond en grosses blindes même quand tu ne perds pas.'),
      Q('Un joueur est éliminé. Ce qui change :', ['Rien', 'Le bouton devient aussi petite blinde'], 1, 'En tête-à-tête, le bouton paie la petite blinde et parle en premier avant le flop.'),
      Q('Le bouton paie juste la blinde et tu as une très bonne main en grosse blinde.', ['Je dis parole pour piéger', 'Je relance ou je fais tapis'], 1, 'Les tapis sont courts : fais entrer l\'argent tant qu\'il a envie de payer.'),
      Q('Tu gagnes le premier gros pot : 38 bb contre 20 et 17. Ton atout ?', ['Attaquer leurs blindes', 'Attendre qu\'ils s\'éliminent'], 0, 'Ils risquent leur tournoi, pas toi. Mets la pression.'),
    ],
    x_plan: [
      Q('Budget de 50 € pour les Expresso. Mise au plus ?', ['0,50 €', '2 €', '5 €'], 0, 'Cent entrées devant toi : 50 ÷ 100.'),
      Q('Tu joues 20 parties, 5 victoires. As-tu bien joué ?', ['Non', 'Impossible à dire'], 1, 'Au hasard, on en gagne une sur trois : 5 sur 20 n\'est pas loin. Il faut des centaines de parties pour juger.'),
      Q('Un gros multiplicateur sort. Tu changes…', ['Rien à ma façon de jouer', 'Je joue plus prudemment'], 0, 'Sauf paiement des places 2 et 3 : regarde les prix, puis joue ton jeu.'),
      Q('Dix défaites de suite. Que fais-tu ?', ['Je double la mise', 'Je m\'arrête au nombre de parties prévu'], 1, 'La règle fixée avant la séance te protège de toi.'),
      Q('Pourquoi faut-il gagner nettement plus d\'une partie sur trois ?', ['À cause du prélèvement dans la cagnotte', 'À cause des bons joueurs'], 0, 'La cagnotte moyenne est inférieure à la somme des trois mises.'),
      Q('Le bon moment pour monter de mise ?', ['Après une grosse victoire', 'Quand j\'ai cent entrées de la mise au-dessus'], 1, 'La règle est la même dans les deux sens.'),
    ],
    m_finale: [
      Q('Table finale, cinq joueurs. Tu as 15 bb, deux autres ont 4 bb. Un gros tapis pousse, tu as A-9.', ['Je paie', 'Je couche'], 1, 'Deux joueurs sont près de sortir : chaque place gagnée paie plus sans risque.'),
      Q('Tu es le gros tapis. Qui attaques-tu en priorité ?', ['Les tapis moyens', 'Le plus petit tapis'], 0, 'Les moyens ont le plus à perdre à sortir avant les petits.'),
      Q('On te propose un partage égal. Tu as deux fois plus de jetons que chacun.', ['J\'accepte, c\'est simple', 'Je demande le calcul ICM'], 1, 'Le partage doit tenir compte des tapis.'),
      Q('Tu es le plus petit tapis avec 3 bb. Les autres ont plus de 20 bb.', ['J\'attends une grande main', 'Je pousse dès une main correcte'], 1, 'Attendre un tour coûte la moitié de ton tapis.'),
      Q('Il reste deux joueurs. L\'ICM…', ['Compte toujours', 'Ne change plus rien aux décisions'], 1, 'La deuxième place est acquise : seul l\'écart entre 1 et 2 se joue, donc les jetons.'),
      Q('Satellite : 10 places identiques, il reste 11 joueurs. Tu as un gros tapis et A-A, un tapis égal pousse.', ['Je paie toujours', 'Je peux coucher'], 1, 'Ta place est presque acquise : doubler ne rapporte rien, perdre coûte tout.'),
    ],
  });

  // ---------------- Terrains, parcours, permis ----------------
  Object.assign(V.ROUTES, {
    expresso: { t: 'Expresso', d: 'Trois joueurs, quelques minutes, tapis courts. Vite appris, très irrégulier.' },
    reg: { t: 'Régulier', d: 'Ouvrir, défendre, miser selon le tableau : le jeu des petites limites, corrigé par le solveur.' },
    mttpro: { t: 'Tournoi avancé', d: 'Tapis de 20 à 60 bb, tapis par-dessus, primes, table finale.' },
    expert: { t: 'Expert', d: 'Pots sur-relancés, autres profondeurs, blindes contre blindes, maths de défense.' },
  });
  const NEEDS = { cash: [], tournoi: ['cash'], live: ['cash'], expresso: ['cash'], reg: ['cash'], mttpro: ['cash', 'tournoi'], expert: ['cash', 'reg'] }, NEXT = { cash: ['reg', 'expresso', 'tournoi', 'live'], tournoi: ['mttpro', 'reg'], live: ['reg', 'tournoi'], expresso: ['tournoi', 'reg'], reg: ['expert', 'tournoi'], mttpro: ['expert', 'reg'], expert: ['mttpro', 'expresso', 'live'] };
  const base = V.pathOf, core = () => { const c = base('cash', 0).filter((id) => id !== 'table'); c.splice(c.length - 1, 0, 'table'); return c; }, own = (g) => V.SKILLS.filter((s) => s.route === g).map((s) => s.id);
  // Un permis déjà obtenu dispense de son tronc : on ne réaffiche que ce qui reste à apprendre.
  function pathOf(goal, st) { const g = goal || 'cash', L = []; for (const n of NEEDS[g] || []) if (!(st && st.permis && st.permis[n])) L.push(...(n === 'cash' ? core() : own(n))); return [...new Set(g === 'cash' ? core() : [...L, ...own(g)])]; }
  V.setPath(pathOf);
  Object.assign(V.EXAM, {
    expresso: { n: 25, need: 21, mix: [['x_trois', 8], ['x_duel', 8], ['x_call', 6], ['x_regles', 2], ['x_plan', 1]] },
    reg: { n: 30, need: 24, mix: [['r_open', 5], ['r_vs', 4], ['r_bb', 3], ['r_cbet', 5], ['r_def', 4], ['r_turn', 4], ['r_river', 4], ['r_types', 1]] },
    mttpro: { n: 25, need: 20, mix: [['m_open', 6], ['m_resteal', 6], ['m_vs', 4], ['m_flop', 5], ['m_prime', 3], ['m_finale', 1]] },
    expert: { n: 30, need: 24, mix: [['e_3bet', 5], ['e_def3', 5], ['e_4bet', 4], ['e_sq', 4], ['e_prof', 4], ['e_bvb', 5], ['e_maths', 3]] },
  });
  const nextGoal = (st) => { const seen = new Set([st.goal]), q = [st.goal]; while (q.length) for (const n of NEXT[q.shift()] || []) if (!seen.has(n)) { if (!st.permis[n]) return n; seen.add(n); q.push(n); } return Object.keys(V.ROUTES).find((g) => !st.permis[g]) || null; };

  // ---------------- Tirage adaptatif ----------------
  // Chaque réponse est comptée par place, par rue et par type d'adversaire ; de deux questions tirées, on garde celle qui touche ton point faible.
  function dims(q) { if (!q || q.kind !== 'table') return []; const T = q.table, st = ['pre', 'pre', 'pre', 'flop', 'turn', 'river'][T.board.length], o = ['pos:' + T.pos, 'rue:' + st], vil = T.seats.slice(1).filter((s) => s.in && s.type !== 'reg' && !q.solver); if (vil.length) o.push('type:' + (vil.find((s) => s.bet > 0 || s.type === 'station') || vil[0]).type); return o; }
  function note(st, q, ok) { st.d = st.d || {}; for (const k of dims(q)) { const x = (st.d[k] = st.d[k] || { n: 0, ok: 0 }); x.n++; if (ok) x.ok++; if (x.n > 80) { x.n /= 2; x.ok /= 2; } } }
  const rate = (st, q) => { const L = dims(q).map((k) => { const x = (st.d || {})[k]; return x ? (x.ok + 4) / (x.n + 5) : 0.8; }); return L.length ? Math.min(...L) : 0.8; };
  function draw(id, st, o = {}) { const a = V.make(id, o); if (!a || a.kind !== 'table' || Math.random() < 0.35) return a; const b = V.make(id, o); return b && rate(st, b) < rate(st, a) ? b : a; }

  // ---------------- Session blanche ----------------
  // Mains entières contre des adversaires sans étiquette : tu vois ce qu'ils font, pas ce qu'ils sont. Correction indulgente : la réponse
  // de la méthode avec ou sans connaissance du type est acceptée.
  function session(o = {}) {
    const r = o.random || Math.random, live = !!o.live, L = o.lineup ? o.lineup.slice() : live ? Array.from({ length: 7 }, () => pick(['station', 'station', 'action', 'nit', 'prolive', 'station'], r)) : FR.lineup(r);
    const t = new TS.Table({ lineup: L, random: r, sb: 0.5, bb: 1, stack: 100 }); if (o.names) o.names.forEach((n, i) => { if (n) t.players[i + 1].name = n; }); return { t, L, names: o.names || null, live, h: 0, N: o.hands || 20, net: 0, curve: [0], cnt: L.map(() => ({ h: 0, play: 0, limp: 0, raise: 0 })), log: [], done: false };
  }
  // Avance jusqu'à ta prochaine décision ; renvoie une question, ou null en fin de session.
  const SKILL_OF = { open: 'entrer', valeur: 'valeur', payer: 'payer', bluff: 'bluff', iso: 'iso', face: 'face', face3: 'face', tirage: 'tirage' };
  function step(s) {
    const t = s.t;
    for (let g = 0; g < 4000; g++) {
      if (!s.run) { if (s.h >= s.N) { s.done = true; return null; } t.players.forEach((p) => (p.stack = Math.max(p.stack, 100) > 250 ? 100 : Math.max(100, p.stack))); t.newHand(); s.run = true; s.h++; s.start = t.players[0].start; }
      t.runBots();
      if (t.done) { close(s); continue; }
      const L = t.legal(), d = PB.decide(t, 0, { live: s.live }), n = PB.decide(t, 0, { live: s.live, read: false });
      // Mains injouables premières à parler : couchées d'office, pour garder le rythme.
      if (t.street === 'pre' && d.type === 'fold' && n.type === 'fold' && TS.handPct(t.players[0].cards) > 0.6) { t.act('fold'); continue; }
      const x = V.options(t, d, s.live), y = V.options(t, n, s.live), ok = new Set(x.ok); if (n.type !== 'raise' && y.opts.length === x.opts.length) y.ok.forEach((k) => ok.add(k));
      if (ok.size >= x.opts.length) { s.raw = x.opts; act(s, x.best); continue; } // toutes les réponses se défendent : rien à apprendre
      const snapT = V.snapshot(t); snapT.story = snapT.story.map(([a, b]) => [a, b.replace(/(?:Fish|Maniaque|Serré|Régulier) \((\w+)\)/g, '$1')]); snapT.seats.forEach((z, i) => { if (i) { const c = s.cnt[i - 1]; z.tag = s.names?.[i - 1] ? s.names[i - 1].slice(0, 9) : c.h ? `joue ${c.play}/${c.h}` : 'nouveau'; } });
      s.raw = x.opts; return { kind: 'table', skill: SKILL_OF[d.rule] || 'valeur', rule: d.rule, live: s.live, table: snapT, opts: x.opts.map((z) => ({ l: z.l, type: z.type, note: z.note || null })), ok: [...ok], best: x.best, why: d.why, cost: +(L.toCall / t.bb).toFixed(1), lv: t.street === 'pre' ? null : PB.level(t.players[0].cards, t.board).lv, sid: `s:${Date.now().toString(36)}${s.log.length}`, sess: true };
    }
    return null;
  }
  function close(s) { const t = s.t, p = t.players[0], x = p.stack - p.start; s.net += x; s.curve.push(+s.net.toFixed(1)); s.run = false; t.players.forEach((q, i) => { if (!i) return; const c = s.cnt[i - 1], a = q.acts.filter((z) => z.street === 'pre'); c.h++; if (a.some((z) => z.final === 'call' || z.final === 'raise')) c.play++; if (a.some((z) => z.final === 'raise')) c.raise++; }); s.last = { x: +x.toFixed(1), cards: p.cards.slice(), board: t.board.slice() }; }
  function play(s, q, k) { s.log.push({ q, k, ok: q.ok.includes(k), grave: V.grave(q, k) }); act(s, k); }
  function act(s, k) { const o = s.raw[k], L = s.t.legal(); s.t.act(o.type === 'fold' && L.canCheck ? 'check' : o.type === 'check' && !L.canCheck ? 'fold' : o.type, o.type === 'raise' ? Math.min(L.maxTo, Math.max(o.to, L.minTo || 0)) : 0); }

  Object.assign(V, { NEEDS, NEXT, nextGoal, preQ, libQ, hqQ, lobbyQ, dims, note, draw, session, step, play, own, texture, nice, rate });
})(typeof window !== 'undefined' ? window : globalThis);

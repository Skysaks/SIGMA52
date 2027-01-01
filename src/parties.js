// Tes vraies parties : une main d'historique rejouée sur la table d'entraînement, tes décisions à revoir, tes adversaires imités.
// Tout se fait après la session, sur des fichiers que la room t'a laissés. Logique pure : aucune interface ici.
(function (root) {
  const req = (n, f) => root[n] || require(f);
  const E = req('Engine', './engine.js'), HH = req('HH', './hh.js'), TS = req('TableSim', './table.js'), PB = req('Playbook', './playbook.js'), V = req('Voie', './voie.js'), L = req('Lire', './lire.js');

  // ================= Type d'un adversaire =================
  // RATE : repères humains des petites limites (mains jouées, mains relancées), choisis comme dans hh.js. BOT : ce que font réellement nos quatre robots,
  // mesuré sur 12 000 mains (mains jouées, relancées, mises ou relances par call après le flop) ; sert à régler les imitations.
  const RATE = { station: [0.46, 0.08], maniaque: [0.5, 0.33], nit: [0.13, 0.1], reg: [0.24, 0.19] }, BOT = { station: [0.56, 0.05, 0.52], maniaque: [0.442, 0.357, 2.6], nit: [0.095, 0.079, 2.8], reg: [0.208, 0.168, 3] }, PRIOR = { station: 0.3, maniaque: 0.1, nit: 0.15, reg: 0.45 };
  // Probabilité de chaque type d'après mains jouées et relancées. Les comptes sont amortis : un humain n'est jamais exactement un de nos types.
  function typeOf(o) {
    const n = o?.hands || 0, k = Math.min(1, 40 / Math.max(1, n)), v = (o?.vpip || 0) * k, p = (o?.pfr || 0) * k, N = n * k, s = {}; let T = 0;
    for (const t in RATE) { const [a, b] = RATE[t]; s[t] = Math.log(PRIOR[t]) + v * Math.log(a) + (N - v) * Math.log(1 - a) + p * Math.log(b) + (N - p) * Math.log(1 - b); }
    const mx = Math.max(...Object.values(s)); for (const t in s) T += s[t] = Math.exp(s[t] - mx); const best = Object.keys(s).sort((a, b) => s[b] - s[a])[0];
    return { t: best, p: s[best] / T, n };
  }

  // ================= Une vraie main sur la table =================
  const ST = ['pre', 'flop', 'turn', 'river'];
  // Renvoie { h, t, acts, k } prêt à avancer, ou null si la main ne se reconstruit pas (bouton mort, straddle, héros absent).
  function load(h, typeFn, r = Math.random) {
    if (!h || !h.hero || !h.heroCards || h.heroCards.length !== 2 || !(h.bb > 0) || h.rit) return null;
    const bb = h.bb, all = h.all || /^Table 'Racontée'/m.test(h.raw || ''), seats = h.seats.filter((s) => all || h.actions.some((a) => a.p === s.name)).sort((a, b) => a.seat - b.seat), n = seats.length, me = seats.findIndex((s) => s.name === h.hero); if (n < 2 || n > 10 || me < 0) return null;
    const P = seats.slice(me).concat(seats.slice(0, me)), idx = Object.fromEntries(P.map((s, i) => [s.name, i])), btn = P.findIndex((s) => s.seat === h.button); if (btn < 0) return null;
    const posts = h.actions.filter((a) => a.type === 'post'), sb = posts.find((a) => a.kind === 'sb'), big = posts.filter((a) => a.kind === 'bb'); if (!sb || !big.length || posts.some((a) => a.kind === 'straddle')) return null;
    const t = new TS.Table({ lineup: P.slice(1).map((s) => typeFn(s.name)), random: r, sb: h.sb / bb, bb: 1, stack: 100 }); t.rebuy = false;
    t.players.forEach((p, i) => { p.stack = P[i].stack / bb; if (i) p.name = P[i].name; }); t.button = (btn - 1 + n) % n; t.newHand();
    if (P[t.sbi].name !== sb.p || !big.some((a) => idx[a.p] === t.bbi)) return null;
    // Cartes : les tiennes, celles montrées à l'abattage ; les autres restent inconnues (tirées au hasard, jamais affichées).
    const used = new Set([...h.heroCards, ...h.board]), known = {}; for (const [p, c] of Object.entries(h.shown)) if (p in idx && p !== h.hero && c?.length === 2) { known[idx[p]] = c; c.forEach((x) => used.add(x)); }
    const deck = Array.from({ length: 52 }, (_, i) => i).filter((c) => !used.has(c)); for (let i = deck.length - 1; i > 0; i--) { const j = (r() * (i + 1)) | 0; [deck[i], deck[j]] = [deck[j], deck[i]]; }
    t.players.forEach((p, i) => { p.cards = i === 0 ? h.heroCards.slice() : known[i] ? known[i].slice() : [deck.pop(), deck.pop()]; }); t.deck = deck.concat(h.board.slice().reverse());
    for (const a of posts) { const i = idx[a.p]; if (i === undefined) return null; if (a.kind === 'ante') t.dead(i, a.amt / bb, 'ante'); else if (a.kind === 'both') { t.dead(i, h.sb / bb, 'small blind'); t.post(i, 1, 'big blind'); } else if (a.kind === 'bb' && i !== t.bbi) t.post(i, a.amt / bb, 'big blind'); }
    return { h, t, idx, known, acts: h.actions.filter((a) => a.type !== 'post' && ST.includes(a.street)), k: 0 };
  }
  // Joue l'action notée dans l'historique. false si l'historique et la table ne racontent pas la même chose.
  function apply(G) {
    const a = G.acts[G.k], t = G.t; if (!a || t.done || G.idx[a.p] !== t.toAct || a.street !== t.street) return false; const bb = G.h.bb, Lg = t.legal(); G.k++;
    if (a.type === 'folds') { if (Lg.canCheck) return false; t.act('fold'); } else if (a.type === 'checks') { if (!Lg.canCheck) return false; t.act('check'); } else if (a.type === 'calls') t.act('call'); else t.act('raise', a.allin ? Lg.maxTo : (a.to || a.amt) / bb);
    return true;
  }
  // Avance jusqu'à ta prochaine décision : true si c'est à toi, false si la main est finie, null si elle ne se lit pas.
  function toHero(G) { for (let g = 0; g < 200; g++) { if (G.t.done) return false; const a = G.acts[G.k]; if (!a) return !!G.ask && G.t.toAct === 0 && G.t.players[0].inHand; if (G.idx[a.p] === 0 && G.t.toAct === 0 && a.street === G.t.street) return true; if (!apply(G)) return null; } return null; }
  // Ton action ce jour-là, parmi les choix proposés.
  function realIdx(opts, a, bb) {
    if (!a) return -1;
    if (a.type === 'folds' || a.type === 'checks') return opts.findIndex((o) => o.type === 'fold' || o.type === 'check'); if (a.type === 'calls') return opts.findIndex((o) => o.type === 'call');
    const to = (a.to || a.amt) / bb; let b = -1, d = Infinity; opts.forEach((o, i) => { if (o.type === 'raise' && Math.abs(o.to - to) < d) { d = Math.abs(o.to - to); b = i; } }); return b;
  }
  const n1 = (x) => (Math.round(x * 10) / 10).toString().replace('.', ',');
  const did = (a, bb) => !a ? 'tu hésitais' : ({ folds: 'tu t\'es couché', checks: 'tu as dit parole', calls: `tu as payé ${n1(a.amt / bb)} bb`, bets: `tu as misé ${n1(a.amt / bb)} bb`, raises: `tu as relancé à ${n1((a.to || a.amt) / bb)} bb` })[a.type] + (a.allin ? ', à tapis' : '');
  // Question posée à ta décision : choix, réponses acceptées, explication, et lecture de l'adversaire si tu es seul contre lui.
  function question(G, r = Math.random) {
    const t = G.t, d = PB.decide(t, 0, {}), o = V.options(t, d, false), R = L.read(t, r), q = { opts: o.opts, ok: o.ok, best: o.best, why: d.why }, J = R ? L.judge(q, R, t.street === 'river') : q, a = G.acts[G.k], k = realIdx(o.opts, a, G.h.bb);
    return { opts: o.opts, ok: J.ok, best: J.best, why: J.why, rule: d.rule, R, real: k, did: did(a, G.h.bb), street: t.street, same: k >= 0 && J.ok.includes(k) };
  }
  // Une décision vaut la peine d'être posée si elle n'est pas évidente : pas de couché d'office avant le flop, pas de question où tout est juste.
  const worth = (G, q) => q.ok.length < q.opts.length && (G.t.street !== 'pre' || !q.same || TS.handPct(G.t.players[0].cards) < 0.3);

  // Une intention par session, vérifiable décision par décision. `n` compte les fois où elle se posait, pas toutes les mains.
  const INTENT = {
    mains: { t: 'Je couche mes mains faibles avant le flop', s: 'Hors de ta liste, tu passes, même si tu t\'ennuies.', sk: ['entrer', 'face'], q: 'mains faibles couchées' },
    relancer: { t: 'Je relance au lieu de payer', s: 'Une main qui mérite d\'entrer mérite une relance, surtout derrière un limpeur.', sk: ['iso', 'entrer'], q: 'bonnes mains relancées' },
    valeur: { t: 'Je mise gros mes bonnes mains', s: 'Top paire ou mieux : les deux tiers du pot, sur chaque rue.', sk: ['valeur'], q: 'bonnes mains misées' },
    coucher: { t: 'Je me couche quand le passif se réveille', s: 'Une grosse mise d\'un joueur calme, c\'est une vraie main.', sk: ['payer'], q: 'mises laissées à raison' },
    calme: { t: 'Je ne bluffe pas ceux qui paient tout', s: 'Sans main ni tirage, parole.', sk: ['bluff'], q: 'bluffs évités' },
  };
  function intents(o, pf, t, a) {
    const only = (ty) => o.ok.every((k) => o.opts[k].type === ty), out = []; if (!o.ok.length || o.ok.length === o.opts.length) return out;
    if (pf) { if (only('fold') && TS.handPct(t.players[0].cards) < 0.75) out.push('mains'); if (only('raise')) out.push('relancer'); } else if (only('raise')) out.push('valeur'); else if (only('fold')) out.push('coucher'); else if (only('check') && o.opts.length > 1) out.push('calme');
    return out;
  }

  // Mains à revoir : d'abord celles où ta décision s'écarte de la méthode, puis les plus gros pots. `perte` : estimation en bb quand le prix suffit à la calculer.
  function scan(hands, typeFn, r = Math.random) {
    const out = [], kinds = {}, int = {}; let read = 0, dec = 0, off = 0;
    for (const h of hands) {
      const G = load(h, typeFn, r); if (!G) continue; let s, w = null, nb = 0, pot = 0, okHand = true;
      while ((s = toHero(G)) === true) {
        const t = G.t, d = PB.decide(t, 0, {}), o = V.options(t, d, false), a = G.acts[G.k], k = realIdx(o.opts, a, h.bb), pf = t.street === 'pre', far = k >= 0 && !o.ok.includes(k); pot = t.pot; dec++; const KI = intents(o, pf, t, a); let good = !far;
        if (!pf || far || TS.handPct(t.players[0].cards) < 0.3) nb++;
        if (far) { const q = question(G, r); if (q.same) good = true; if (!q.same && worth(G, q)) { off++; const b = q.opts[q.best].type, kk = (pf ? 'pre:' : '') + ({ folds: 'fold', checks: 'check', calls: 'call' }[a.type] || 'raise') + '>' + b; const kd = (kinds[kk] = kinds[kk] || { n: 0, bb: 0 }); kd.n++; const c = q.R?.call, bad = c !== null && c !== undefined && ((a.type === 'calls' && c < 0) || (a.type === 'folds' && c > 0)) ? Math.abs(c) : null, sc = (kd.bb += bad || 0, bad ?? 0.12 * t.pot) + (pf ? 0 : 0.5); if (!w || sc > w.sc) w = { sc, street: t.street, did: q.did, best: q.opts[q.best].l.replace(' · ', ', '), why: q.why, perte: bad, pot: +t.pot.toFixed(1) }; } }
        if (k >= 0) for (const z of KI) { const c = (int[z] = int[z] || { n: 0, ok: 0 }); c.n++; if (good) c.ok++; }
        if (!apply(G)) { s = null; break; }
      }
      if (s === null) okHand = false; if (!okHand) continue; read++; if (!nb) continue; const A = HH.analyzeHand(h);
      out.push({ id: h.site + ':' + h.id, raw: h.raw, date: h.date, cards: h.heroCards, board: h.board, net: +((A.net[h.hero] || 0) / h.bb).toFixed(1), pot: +pot.toFixed(1), w });
    }
    out.sort((a, b) => (b.w ? 1000 + b.w.sc : b.pot) - (a.w ? 1000 + a.w.sc : a.pot)); return { list: out, read, dec, off, kinds, int, total: hands.length };
  }

  // ================= Tes adversaires, imités =================
  // Un robot réglé sur les statistiques d'un vrai joueur. Peu de mains : il reste proche de son type ; beaucoup de mains : il joue ses propres chiffres.
  const K = 40, mixr = (x, n, base) => (x + K * base) / (n + K), clip = (x, a, b) => Math.max(a, Math.min(b, x));
  function clone(name, o) {
    const T = typeOf(o), b = TS.PROFILES[T.t], [rv, rp] = RATE[T.t], n = o.hands, v = mixr(o.vpip, n, rv), p = Math.min(v, mixr(o.pfr, n, rp)), [bv, bp, base] = BOT[T.t], af = ((o.aggr || 0) + 8 * base) / ((o.calls || 0) + 8), g = clip(af / base, 0.6, 1.6);
    const key = 'vrai:' + name; TS.PROFILES[key] = { ...b, label: name, like: T.t, vpip: clip(b.vpip * (v / bv), 0.06, 0.9), pfr: clip(b.pfr * (p / bp), 0.02, 0.7), bluff: clip(b.bluff * g, 0.01, 0.5), cbet: clip((b.cbet || 0.4) * Math.sqrt(g), 0.1, 0.95) };
    return { key, type: T.t, p: T.p, v, pf: p, n };
  }
  // Table de cinq : les vrais joueurs les plus vus (30 mains au moins), complétée par des joueurs types.
  function lineup(opp, r = Math.random, min = 30) {
    const L0 = Object.entries(opp || {}).filter(([, o]) => o.hands >= min).sort((a, b) => b[1].hands - a[1].hands).slice(0, 12); for (let i = L0.length - 1; i > 0; i--) { const j = (r() * (i + 1)) | 0; [L0[i], L0[j]] = [L0[j], L0[i]]; }
    const C = L0.slice(0, 5).map(([n, o]) => ({ name: n, ...clone(n, o) })), keys = C.map((c) => c.key), fill = ['station', 'reg', 'station', 'nit']; while (keys.length < 5) keys.push(fill[keys.length % 4]); return { keys, C, known: L0.length };
  }

  // ================= Mains déjà comptées =================
  const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0).toString(36); };
  const idOf = (raw) => hash((raw.split('\n')[0].match(/(?:HandId: #|Hand #)([\w-]+)/) || [, raw.slice(0, 90)])[1]);
  // Sépare les mains jamais vues des autres : un fichier importé deux fois ne compte qu'une fois.
  function fresh(text, seen) { const S = new Set(seen || []), out = []; let dup = 0; for (const raw of HH.split(text)) { const k = idOf(raw); if (S.has(k)) { dup++; continue; } S.add(k); out.push(raw); } return { hands: out, dup, seen: [...S].slice(-30000) }; }

  const api = { RATE, BOT, PRIOR, typeOf, load, apply, toHero, realIdx, question, worth, scan, INTENT, clone, lineup, fresh, idOf, did };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Parties = api;
})(typeof window !== 'undefined' ? window : globalThis);

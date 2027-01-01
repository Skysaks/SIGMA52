// Décliner un coup : la même situation (places, mises, adversaire), avec d'autres cartes. D'un cas, on tire une règle.
// Une variante n'est gardée que si la méthode aurait joué ces cartes de la même façon jusque-là.
(function (root) {
  const req = (n, f) => root[n] || require(f);
  const E = req('Engine', './engine.js'), HH = req('HH', './hh.js'), TS = req('TableSim', './table.js'), PB = req('Playbook', './playbook.js'), V = req('Voie', './voie.js'), L = req('Lire', './lire.js'), P = req('Parties', './parties.js');
  const NB = { pre: 0, flop: 3, turn: 4, river: 5 };
  // Familles de mains, de la plus forte à la plus faible.
  const POST = { tres: 'Double paire ou mieux', forte: 'Top paire solide, overpaire', moyenne: 'Paire moyenne, top paire au petit kicker', faible: 'Petite paire', tirage: 'Tirage', rien: 'Rien' };
  const PREF = { gp: 'Grosse paire (10 et plus)', af: 'As-roi, as-dame', pp: 'Paire de 2 à 9', hh: 'Deux hautes cartes', ax: 'Petit as', sc: 'Cartes assorties qui se suivent', rr: 'Le reste' };
  function family(c, b) {
    if (b.length) return L.CATS[L.catOf(c, b)]; const [x, y] = [c[0] >> 2, c[1] >> 2].sort((a, z) => z - a), su = (c[0] & 3) === (c[1] & 3); if (x === y) return x >= 8 ? 'gp' : 'pp'; if (x === 12 && y >= 10) return 'af'; if (y >= 8) return 'hh'; if (x === 12) return 'ax'; return su && x - y <= 2 && y >= 2 ? 'sc' : 'rr';
  }
  // Main en cours sur la table d'entraînement → historique partiel.
  function fromTable(t) { const h = HH.parseHand(t.lines.join('\n')); h.all = true; return { h, K: h.actions.filter((a) => a.type !== 'post').length }; }
  const at = (h, K, c, b) => { const acts = []; let k = 0; for (const a of h.actions) { if (a.type === 'post') acts.push(a); else if (k < K) { acts.push(a); k++; } } return { ...h, all: true, raw: h.raw, heroCards: c, board: b, shown: {}, actions: acts }; };
  // Rejoue jusqu'à la décision ; `free` : tes décisions d'origine qui s'écartaient déjà de la méthode, qu'on n'exige plus.
  function reach(h, K, typeFn, r, free, upto = K) {
    const G = P.load(h, typeFn, r); if (!G) return null; G.ask = true; let s, seen = 0; while ((s = P.toHero(G)) === true) { if (G.k >= upto) return G.k === K || upto < K ? G : null; if (!free.has(G.k)) { const t = G.t, o = V.options(t, PB.decide(t, 0, {}), false), k = P.realIdx(o.opts, G.acts[G.k], h.bb); if (k >= 0 && !o.ok.includes(k)) return null; } if (!P.apply(G) || seen++ > 20) return null; } return null;
  }
  function make(h, K, typeFn, r = Math.random) {
    const G0 = P.load(at(h, K, h.heroCards, h.board), typeFn, r); if (!G0) return null; G0.ask = true; const free = new Set(); let s, n = 0;
    while ((s = P.toHero(G0)) === true && G0.k < K && n++ < 20) { const t = G0.t, o = V.options(t, PB.decide(t, 0, {}), false), k = P.realIdx(o.opts, G0.acts[G0.k], h.bb); if (k < 0 || !o.ok.includes(k)) free.add(G0.k); if (!P.apply(G0)) return null; }
    if (s !== true || G0.k !== K) return null; const street = G0.t.street, nb = NB[street], R0 = !!L.read(G0.t, r), pool = [], keys = new Set(), okPre = new Map(); let tries = 0;
    const preK = (() => { let k = 0, c = 0; for (const a of h.actions) { if (a.type === 'post') continue; if (a.street === 'pre') c = k + 1; k++; } return Math.min(K, c); })();
    const one = () => {
      tries++; const D = []; while (D.length < 2 + nb) { const c = (r() * 52) | 0; if (!D.includes(c)) D.push(c); } const c = D.slice(0, 2), b = D.slice(2), cl = E.abstractOf(c[0], c[1]);
      if (nb && preK) { if (!okPre.has(cl)) { const g = reach(at(h, K, c, b), K, typeFn, r, free, preK); okPre.set(cl, !!g); } if (!okPre.get(cl)) return; }
      const g = reach(at(h, K, c, b), K, typeFn, r, free); if (!g) return; const q = P.question(g, r); if (R0 && !q.R) return; const key = c.slice().sort().join() + b.join(); if (keys.has(key)) return; keys.add(key); pool.push({ G: g, q, c, b, f: family(c, b), a: q.opts[q.best].type, okT: [...new Set(q.ok.map((k) => q.opts[k].type))], m: b.length ? L.motifMain(c, b) : cl });
    };
    const api = {
      street, tries: () => tries, pool, step(ms) { const t0 = Date.now(); while (Date.now() - t0 < ms && tries < 60000 && pool.length < 260) one(); return pool.length; },
      // Huit variantes : réponses alternées, familles variées, jamais trois fois la même réponse de suite.
      pick(k = 8) { const Q = pool.filter((x) => x.q.ok.length < x.q.opts.length && !x.used), by = {}; for (const x of Q) (by[x.a] = by[x.a] || []).push(x); const T = Object.keys(by), out = [], fam = {}; for (let i = 0; out.length < k && i < 200; i++) { const ty = T[i % T.length], B = by[ty]; if (!B?.length) { if (T.every((z) => !by[z].length)) break; continue; } B.sort((a, b) => (fam[a.f] || 0) - (fam[b.f] || 0)); const x = B.shift(); fam[x.f] = (fam[x.f] || 0) + 1; x.used = true; out.push(x); } for (let i = out.length - 1; i > 0; i--) { const j = (r() * (i + 1)) | 0; [out[i], out[j]] = [out[j], out[i]]; } for (let i = 2; i < out.length; i++) if (out[i].a === out[i - 1].a && out[i].a === out[i - 2].a) { const j = out.findIndex((x, z) => z > i && x.a !== out[i].a); if (j > 0) [out[i], out[j]] = [out[j], out[i]]; } return out; },
      // La règle : pour chaque famille, part des cas où chaque action est juste (plusieurs peuvent l'être).
      card() {
        const F = nb ? POST : PREF, rows = []; for (const f in F) { const X = pool.filter((x) => x.f === f); if (X.length < 6 || X.length / pool.length < 0.03) continue; const sh = {}; for (const x of X) for (const a of x.okT) sh[a] = (sh[a] || 0) + 1 / X.length; const top = {}; for (const x of X) top[x.a] = (top[x.a] || 0) + 1 / X.length; const best = Object.keys(top).sort((a, b) => top[b] - top[a])[0]; rows.push({ f, t: F[f], n: X.length, p: X.length / pool.length, sh, top, best, ok: Object.keys(sh).filter((a) => sh[a] >= 0.5 || a === best), ex: X.find((x) => x.a === best) }); } return rows;
      },
    };
    return api;
  }
  const api = { make, fromTable, family, POST, PREF };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Declin = api;
})(typeof window !== 'undefined' ? window : globalThis);

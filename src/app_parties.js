// Tes vraies parties : import en un geste, débrief de session, tes mains rejouées étape par étape, tes adversaires imités.
// Logique dans parties.js. Uniquement après la partie : rien ici ne lit une table en cours.
(function () {
  const X = window.__S52, P = window.Parties, L = window.Lire, V = window.Voie, HH = window.HH, vx = X.vx;
  const { esc, fr, ACT, render, ONKEY, state, today } = X, { plur } = vx, sg = (x, d = 1) => (x >= 0 ? '+' : '−') + fr(Math.abs(x), d);
  const ls = { get: (k, d) => { try { return JSON.parse(localStorage.getItem('sigma52.' + k)) ?? d; } catch (e) { return d; } }, set: (k, v) => { try { localStorage.setItem('sigma52.' + k, JSON.stringify(v)); } catch (e) { /* stockage plein ou indisponible : on garde en mémoire */ } } };
  let M = ls.get('mains', null) || { list: [], deb: null }, seen = ls.get('vues', null) || [], last = null, busy = false, msg = '';
  const save = () => ls.set('mains', M), typeFn = (name) => P.typeOf(state.notes.opponents[name]).t;
  const todo = () => M.list.filter((x) => x.w && (!x.due || x.due <= today())), TYF = { station: 'Fish', maniaque: 'Maniaque', nit: 'Serré', reg: 'Régulier' };
  const day = (n) => { const d = new Date(today() + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

  // ================= Import =================
  // Appelé par l'analyse : une main déjà importée n'est pas recomptée dans les statistiques des adversaires.
  X.freshOnly = (text) => { const F = P.fresh(text, seen); seen = F.seen; last = { text, n: F.hands.length, dup: F.dup }; ls.set('vues', seen); return F; };
  const LEAK = {
    'call>fold': ['Tu paies trop', 'Tu as payé là où la méthode se couche', 'payer'], 'fold>call': ['Tu te couches trop', 'Tu as abandonné des mains qui avaient le prix', 'payer'], 'check>raise': ['Tu ne mises pas assez tes bonnes mains', 'Tu as dit parole avec une main à miser', 'valeur'], 'call>raise': ['Tu paies au lieu de relancer', 'Ta main était assez forte pour relancer', 'valeur'],
    'raise>check': ['Tu mises quand il faut attendre', 'Tu as misé une main qui préfère le calme', 'bluff'], 'raise>fold': ['Tu relances des mains à coucher', 'Tu as relancé là où la méthode abandonne', 'payer'], 'raise>call': ['Tu relances au lieu de payer', 'Payer suffisait', 'payer'], 'raise>raise': ['Tes tailles de mise sont à revoir', 'La bonne action, mais pas la bonne taille', 'valeur'],
    'pre:call>fold': ['Tu joues trop de mains', 'Tu as payé avant le flop avec une main à coucher', 'face'], 'pre:raise>fold': ['Tu joues trop de mains', 'Tu as relancé avant le flop avec une main à coucher', 'entrer'], 'pre:fold>raise': ['Tu couches des mains à jouer', 'Tu as couché avant le flop une main à relancer', 'entrer'], 'pre:fold>call': ['Tu couches des mains à jouer', 'Tu as couché avant le flop une main à payer', 'face'], 'pre:call>raise': ['Tu paies au lieu de relancer', 'Avant le flop, tu as payé une main à relancer', 'iso'], 'pre:raise>call': ['Tu sur-relances trop', 'Avant le flop, payer suffisait', 'face'], 'pre:check>raise': ['Tu laisses entrer trop facilement', 'En grosse blinde, tu as dit parole avec une main à relancer', 'iso'],
  };
  const MAXH = 1500;
  function build(text) {
    const a = X.getAnRes?.(); if (!a || !a.hands) return; const hands = HH.split(text).slice(-MAXH).map(HH.parseHand).filter((h) => h.seats.length >= 2 && h.bb > 0 && !h.tournament), S = P.scan(hands, typeFn), old = new Map(M.list.map((x) => [x.id, x]));
    const L0 = S.list.slice(0, 60).map((x) => ({ ...x, ...(old.has(x.id) ? { due: old.get(x.id).due, iv: old.get(x.id).iv } : {}) })), ids = new Set(L0.map((x) => x.id)); M.list = L0.concat(M.list.filter((x) => !ids.has(x.id))).slice(0, 90);
    const g = {}; for (const k in S.kinds) { const l = LEAK[k]; if (!l) continue; const z = (g[l[0]] = g[l[0]] || { t: l[0], d: l[1], id: l[2], n: 0, bb: 0 }); z.n += S.kinds[k].n; z.bb += S.kinds[k].bb; }
    const opp = a.opponents.slice(0, 40).map((o) => { const T = P.typeOf(state.notes.opponents[o.name] || o); return { n: o.name, h: o.hands, t: T.t, p: +T.p.toFixed(2), net: +o.net.toFixed(1) }; });
    M.deb = { at: today(), from: a.from, to: a.to, hands: a.hands, net: +a.me.netBB.toFixed(1), luck: +a.me.allins.reduce((s, x) => s + x.luck / x.bb, 0).toFixed(1), allins: a.me.allins.length, read: S.read, all: hands.length, tour: a.hands - hands.length, dec: S.dec, off: S.off, leaks: Object.values(g).sort((x, y) => y.n - x.n).slice(0, 3), top: S.list.filter((x) => x.w).slice(0, 3).map((x) => x.id), opp, dup: last?.text === text ? last.dup : 0 };
    save();
  }
  const base = X.onRealImport;
  X.onRealImport = (text) => { busy = true; if (X.getTab() === 'jour') render(); setTimeout(() => { try { build(text); } catch (e) { msg = 'Ces mains ont été analysées, mais le débrief n\'a pas pu être construit.'; } busy = false; base?.(text); const t = X.getTab(); if (X.partiesOpen) { X.partiesOpen = false; ACT.pdeb(); } else if (t === 'jour' || t === 'analyse') render(); X.onDebrief?.(M.deb); }, 30); };
  // Import depuis l'accueil (ou l'application Mac) : analyse, puis débrief à l'écran.
  X.importHands = (text, quiet) => { msg = ''; X.partiesOpen = !quiet; X.lastAnText = null; X.runAnalysis(text, 'real'); if (!X.lastAnText) { X.partiesOpen = false; msg = X.getAnErr?.() || 'Aucune main reconnue dans ce fichier. Formats lus : Winamax, PokerStars, GGPoker.'; render(); return false; } busy = true; render(); return true; };
  document.addEventListener('change', async (e) => {
    const t = e.target; if (!t.matches?.('[data-pimp]') || !t.files?.length) return; const out = []; let bad = 0;
    for (const f of t.files) { try { if (/\.zip$/i.test(f.name)) for (const x of await HH.unzip(await f.arrayBuffer())) out.push(x.text); else out.push(await f.text()); } catch (er) { bad++; } }
    if (out.length) X.importHands(out.join('\n\n\n')); else if (bad) { msg = 'Ce fichier ne s\'ouvre pas.'; render(); }
  });

  // ================= Accueil =================
  const readBase = vx.read;
  vx.read = (s) => {
    const D = M.deb, n = todo().length, C = Object.values(state.notes.opponents || {}).filter((o) => o.hands >= 30).length, imp = (cls, l) => `<label class="${cls}">${l}<input type="file" accept=".txt,.zip,text/plain,application/zip" multiple data-pimp hidden></label>`;
    const body = busy ? '<p class="note" role="status">Lecture de tes mains…</p>' : !D ? `<div class="pimp"><p>${X.mac ? 'Après une session, cette application lit toute seule tes nouvelles mains à l\'ouverture' : 'Après une session, dépose ici l\'historique de ta room'} : débrief, mains à rejouer, adversaires imités.</p>${imp('btn', 'Importer mes mains')}</div>`
      : `<div class="vtiles l4 p3"><button data-act="pdeb"><b>Débrief</b><span>${D.to ? D.to.split('-').reverse().join('/') : 'Dernier import'}, ${plur(D.hands, 'main')}</span><em>${sg(D.net)} bb</em></button><button data-act="prev"><b>Rejouer mes mains</b><span>Tes propres coups, étape par étape</span><em>${n ? `${n} à revoir` : 'À jour'}</em></button><button data-act="pclones"${C ? '' : ' disabled'}><b>Mes adversaires</b><span>Vingt mains contre des robots réglés sur leurs statistiques</span><em>${C ? plur(C, 'joueur imité', 'joueurs imités') : 'Dès 30 mains vues d\'un joueur'}</em></button>${imp('tile', `<b>Importer</b><span>${X.mac?.auto ? 'Automatique à l\'ouverture, ou un fichier à la main' : 'L\'historique de ta dernière session'}</span>`)}</div>`;
    return `<section class="vmore"><h2>Tes vraies parties</h2>${body}${msg ? `<p class="note" role="alert">${esc(msg)}</p>` : ''}</section>${readBase(s)}`;
  };

  // ================= Débrief =================
  const byId = (id) => M.list.find((x) => x.id === id), cardsOf = (x) => `<div class="cards mini">${x.cards.map((c) => X.cardHTML(c, true)).join('')}</div>`, SF = { pre: 'avant le flop', flop: 'au flop', turn: 'au turn', river: 'à la river' };
  ACT.pdeb = () => { if (M.deb) vx.open({ mode: 'debrief', phase: 'read' }); };
  ACT.pleak = (t) => ACT.vskill({ dataset: { id: t.dataset.id } });
  vx.VIEW.debrief = () => {
    const D = M.deb, T = D.top.map(byId).filter(Boolean), n = todo().length, l0 = D.leaks[0], few = D.hands < 300, adj = D.net - D.luck, fish = D.opp.filter((o) => o.t === 'station' && o.h >= 8).slice(0, 4), big = T.reduce((a, x) => a + (x.w.perte || 0), 0);
    return `${vx.top(1, 'Débrief')}<section class="runbody lesson pdeb"><h1 class="runq" tabindex="-1">${l0 ? esc(l0.t) : 'Rien de flagrant dans cette session'}</h1><p class="vrule">${l0 ? `${esc(l0.d)}, ${plur(l0.n, 'fois', 'fois')} sur ${plur(D.dec, 'décision')}.` : `${plur(D.dec, 'décision')} relues, aucune ne s'écarte nettement de la méthode.`}</p>
      <dl class="vdl"><div><dt>Résultat</dt><dd>${sg(D.net)} bb en ${plur(D.hands, 'main')}</dd></div>${D.allins ? `<div><dt>Sans la chance des tapis</dt><dd>${sg(adj)} bb</dd></div>` : ''}<div><dt>Décisions conformes</dt><dd>${D.dec ? Math.round(((D.dec - D.off) / D.dec) * 100) : 0} %</dd></div></dl>
      ${few ? '<p class="note">Moins de 300 mains : le résultat est surtout du hasard. Regarde tes décisions, pas le total.</p>' : ''}
      ${T.length ? `<h2>Les coups à rejouer en premier</h2><ul class="verr">${T.map((x) => `<li>${cardsOf(x)}<p><s>${esc(x.w.did)} ${SF[x.w.street]}</s> <b>${esc(x.w.best)}</b>${x.w.perte ? ` <span class="pill bad">environ ${fr(x.w.perte, 1)} bb</span>` : ''}</p><p class="note">${esc(x.w.why)}</p></li>`).join('')}</ul>${big ? '<p class="note">Estimations : tes chances contre les mains qu\'un joueur de ce type tient d\'habitude après ces actions, comparées au prix payé.</p>' : ''}` : ''}
      ${D.leaks.length > 1 ? `<h2>Ensuite</h2><ul class="lrev">${D.leaks.slice(1).map((l) => `<li><b>${esc(l.t)}</b><span>${esc(l.d)}, ${l.n} fois.</span></li>`).join('')}</ul>` : ''}
      ${fish.length ? `<h2>Les joueurs à retrouver</h2><p>${fish.map((o) => `<b>${esc(o.n)}</b> (${plur(o.h, 'main')})`).join(', ')} : ils entrent souvent et relancent peu. Assieds-toi à leur gauche la prochaine fois.</p>` : ''}
      <p class="note">${D.read < D.all ? `${D.all - D.read} main${D.all - D.read > 1 ? 's' : ''} non relue${D.all - D.read > 1 ? 's' : ''} (bouton absent, straddle ou historique incomplet). ` : ''}${D.tour ? `${plur(D.tour, 'main')} de tournoi : voir Analyse, Revue EV, pour le tapis ou couché. ` : ''}${D.dup ? `${plur(D.dup, 'main')} déjà importée${D.dup > 1 ? 's' : ''}, non recomptée${D.dup > 1 ? 's' : ''}. ` : ''}La méthode vise les petites limites. La revue au solveur, plus fine, tourne à part dans Analyse.</p></section>
      ${vx.foot(`<div class="row vtwo">${l0 && V.byId[l0.id] ? `<button class="btn xl" data-act="pleak" data-id="${l0.id}">Corriger cette fuite</button>` : '<button class="btn xl" data-act="vclose">Fermer</button>'}${n ? vx.big('prev', `Rejouer ${n > 6 ? 'six mains' : n > 1 ? n + ' mains' : 'cette main'}`) : vx.big('vclose', 'Terminé')}</div>`)}`;
  };

  // ================= Rejouer mes mains =================
  // Même écran que « Dans le coup » : tu décides à nouveau, sans rappel de ton ancien choix, puis la main suit son vrai cours.
  const NH = 6, IV = [3, 10, 30];
  ACT.prev = () => {
    const A = todo(), L0 = (A.length ? A : M.list.slice().sort((a, b) => (a.due || '').localeCompare(b.due || ''))).slice(0, NH); if (!L0.length) return ACT.vclose();
    vx.ses = { mode: 'coup', phase: 'play', src: SRC, queue: L0, N: L0.length, hand: 0, log: [], notes: [], a: null, cmp: [], t: null }; vx.coup.advance(); vx.open(vx.ses);
  };
  const SRC = {
    next(S) {
      for (let g = 0; g < 60; g++) {
        if (!S.G) { const x = S.queue[S.hand]; if (!x) { S.phase = 'end'; S.queue.forEach((y) => { const c = S.cmp.filter((z) => z.id === y.id); if (!c.length) return; const ok = c.every((z) => z.ok); y.iv = ok ? Math.min(2, (y.iv ?? -1) + 1) : -1; y.due = day(ok ? IV[y.iv] : 1); }); save(); vx.save(); return; } S.hand++; S.x = x; S.G = P.load(HH.parseHand(x.raw), typeFn); S.spots = 0; if (!S.G) continue; S.t = S.G.t; }
        const s = P.toHero(S.G);
        if (s !== true) { const had = S.spots; S.fin = S.G; S.G = null; if (had) { S.phase = 'show'; return; } continue; }
        const q = P.question(S.G); if (!P.worth(S.G, q)) { if (!P.apply(S.G)) S.G.acts.length = S.G.k; continue; }
        S.spots++; S.q = q; S.rule = q.rule; S.raw = q.opts; S.R = q.R || { type: 'reg', line: '', words: '' }; S.T = V.snapshot(S.t); S.T.hero.sort((a, b) => b - a); S.T.seats.forEach((z, i) => { if (i) z.tag = S.t.players[i].name.slice(0, 9); });
        const act = { opts: q.opts.map((o) => o.l.replace(' · ', ', ')), ok: q.ok, best: q.best, why: q.why }; S.say = q.R ? `${esc(S.t.players[q.R.i].name)}, ${TYF[q.R.type].toLowerCase()} probable : ${esc(q.R.words.toLowerCase())}.` : `${S.T.story.length ? S.T.story.map(([a, b]) => `${a} : ${esc(b)}`).slice(-2).join('<br>') : 'Personne n\'est entré.'}`;
        S.L = q.R ? L.asked(vx.st(), L.steps(q.R, act)) : [{ k: 'agir', q: 'Que fais-tu ?', ...act }]; S.k = 0; S.done = []; return;
      }
    },
    then(S) { const q = S.q, same = q.real === S.act; return `<p class="pthen">Ce jour-là, ${esc(q.did)}.${same ? '' : q.same ? ' C\'était juste aussi.' : q.ok.includes(S.act) ? ' Cette fois, tu as mieux choisi.' : ''}</p>`; },
    played(S) { S.cmp.push({ id: S.x.id, ok: S.q.ok.includes(S.act), was: S.q.same }); if (!P.apply(S.G)) S.G.acts.length = S.G.k; },
    showHTML(S) {
      const G = S.fin, x = S.x, K = Object.entries(G.known), t = G.t;
      return `${vx.top(S.hand / S.N, `Main ${S.hand} sur ${S.N}`)}<section class="runbody lesson"><h1 class="runq" tabindex="-1">${x.net >= 0 ? 'Tu avais gagné' : 'Tu avais perdu'} ${fr(Math.abs(x.net), 1)} bb</h1><div class="lshow"><div><span class="note">Toi</span>${vx.coup.cards(x.cards)}</div>${K.map(([i, c]) => `<div><span class="note">${esc(t.players[i].name)}</span>${vx.coup.cards(c)}</div>`).join('')}${x.board.length ? `<div><span class="note">Tableau</span>${vx.coup.cards(x.board, true)}</div>` : ''}</div>${K.length ? '' : '<p>Personne n\'a montré ses cartes.</p>'}<p class="note">${x.date ? `Main du ${x.date.split('-').reverse().join('/')}. ` : ''}Juge ta décision, pas ce résultat : une bonne décision perd souvent.</p></section>${vx.foot(vx.big('lnext', S.hand >= S.N ? 'Voir le bilan' : 'Main suivante'))}`;
    },
    endHTML(S) {
      const n = S.cmp.length, ok = S.cmp.filter((z) => z.ok).length, was = S.cmp.filter((z) => z.was).length, back = S.queue.filter((y) => y.iv < 0).length, more = todo().length;
      return `${vx.top(1, 'Bilan')}<section class="runbody lesson"><h1 class="runq" tabindex="-1">${ok} décisions justes sur ${n}</h1><p class="vrule">À la table, tu en avais ${was} sur ${n}.</p><ul class="vbars good"><li><span>À la table</span><i style="--w:${Math.max(2, (was / Math.max(1, n)) * 100)}%"></i><b>${was}/${n}</b></li><li><span>Aujourd'hui</span><i style="--w:${Math.max(2, (ok / Math.max(1, n)) * 100)}%"></i><b>${ok}/${n}</b></li></ul><p class="note">${back ? `${plur(back, 'main revient', 'mains reviennent')} demain. ` : ''}Les autres reviendront dans 3, 10, puis 30 jours. Rejouer au calme est plus facile qu'à la table : l'écart montre ce que tu sais déjà mais n'appliques pas encore.</p>${S.notes.length ? `<h2>Ce que tu retiens</h2><ul class="lrev">${S.notes.map((z) => `<li><b>${esc(L.TY[z.ty])} : ${esc(z.w.toLowerCase())}</b><span>${esc(z.n)}</span></li>`).join('')}</ul>` : ''}</section>${vx.foot(`<div class="row vtwo"><button class="btn xl" data-act="vclose">Terminer</button>${more ? vx.big('prev', `Encore ${Math.min(NH, more)}`) : vx.big('pclones', 'Affronter mes adversaires')}</div>`)}`;
    },
  };

  // ================= Mes adversaires =================
  ACT.pclones = () => vx.open({ mode: 'clones', phase: 'intro', U: P.lineup(state.notes.opponents) });
  ACT.pclonesgo = () => { const U = vx.ses.U; vx.ses = { mode: 'sess', phase: 'q', a: null, S: V.session({ hands: 20, lineup: U.keys, names: U.keys.map((k, i) => U.C[i]?.name || null) }) }; vx.nextQ(); vx.show(); };
  vx.VIEW.clones = (S) => {
    const C = S.U.C, pc = (x) => Math.round(x * 100) + ' %';
    if (!C.length) return `${vx.top(0, 'Mes adversaires')}<section class="runbody lesson"><h1 class="runq" tabindex="-1">Pas encore assez de mains</h1><p>Il faut avoir vu un joueur 30 mains pour l'imiter. Importe tes sessions : les comptes s'additionnent.</p></section>${vx.foot(vx.big('vclose', 'Fermer'))}`;
    return `${vx.top(0, 'Mes adversaires')}<section class="runbody lesson"><h1 class="runq" tabindex="-1">Vingt mains contre eux</h1><p class="vrule">Des robots réglés sur ce que ces joueurs ont fait contre toi.</p><div class="tw" tabindex="0" role="region" aria-label="Joueurs à la table"><table class="t"><thead><tr><th scope="col">Joueur</th><th scope="col">Profil</th><th scope="col" class="n">Joue</th><th scope="col" class="n">Relance</th><th scope="col" class="n">Mains vues</th></tr></thead><tbody>${C.map((c) => `<tr><th scope="row">${esc(c.name)}</th><td>${TYF[c.type]}</td><td class="n">${pc(c.v)}</td><td class="n">${pc(c.pf)}</td><td class="n">${c.n}</td></tr>`).join('')}</tbody></table></div><p class="note">${C.length < 5 ? `${plur(5 - C.length, 'place complétée', 'places complétées')} par des joueurs types. ` : ''}Imitation approchée : les mains jouées, les relances et l'agressivité viennent de leurs chiffres, le reste vient de leur profil. Plus tu as de mains sur un joueur, plus il lui ressemble.</p></section>${vx.foot(vx.big('pclonesgo', 'Distribuer'))}`;
  };
  X.parties = { get M() { return M; }, todo, get msg() { return msg; }, reload() { M = ls.get('mains', null) || M; } };
})();

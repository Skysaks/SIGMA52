// Lire une table : « Dans le coup » (voir, comprendre, comparer, agir, conclure), motifs éclair, habitudes, album.
// Logique dans lire.js ; écran plein cadre partagé avec la Voie rapide (X.vx). Entraînement seulement : rien ici ne se connecte à une vraie table.
(function () {
  const X = window.__S52, V = window.Voie, L = window.Lire, PB = window.Playbook, TS = window.TableSim, HH = window.HH, vx = X.vx;
  const { esc, fr, ACT, render, ONKEY, cardHTML, today } = X, { plur } = vx, pc = (x) => Math.round(x * 100) + '\u00a0%';
  const st = () => vx.st();
  const bars3 = (S, best) => `<ul class="vbars l3">${L.G3.map((l, i) => `<li class="${i === best ? 'on' : ''}"><span>${l}</span><i style="--w:${Math.max(1, S[i] * 100).toFixed(0)}%"></i><b>${pc(S[i])}</b></li>`).join('')}</ul>`;
  const opt = (o, a, best, ok) => { const over = a !== null; return `<div class="vopts lo n${o.length}" role="group" aria-label="Tes choix">${o.map((t, i) => `<button class="vo ${over ? (ok.includes(i) ? 'ok' : i === a ? 'ko' : 'dim') : ''}" data-act="lans" data-i="${i}" ${over ? 'disabled' : ''}><span>${esc(t)}</span></button>`).join('')}</div>`; };
  const cards = (h, sm) => `<div class="cards">${h.map((c) => cardHTML(c, sm)).join('')}</div>`;

  // ================= Accueil =================
  vx.lire = (s) => {
    const T = { cartes: L.tally(s, 'cartes'), habits: L.tally(s, 'habits'), salle: L.tally(s, 'salle') }, due = Object.values(s.motifs || {}).filter((x) => x.m && x.due <= today()).length, line = (t) => (t.seen ? `${t.auto} automatiques sur ${t.all}` : `${t.all} à reconnaître`);
    return `<section class="vmore"><h2>Lire une table</h2><div class="vtiles l4"><button data-act="lcoup" class="big"><b>Dans le coup</b><span>Une main jouée jusqu'au bout, une question à la fois : ce que tu as, ce qu'il a, le prix, l'action, la conclusion.</span>${s.coup ? `<em>${plur(s.coup.n, 'coup lu', 'coups lus')}</em>` : ''}</button>
      <button data-act="lflash" data-p="cartes"><b>Motifs éclair</b><span>Mains, tirages, tableaux, cartes qui tombent</span><em>${line(T.cartes)}</em></button><button data-act="lflash" data-p="habits"><b>Habitudes de jeu</b><span>Une suite d'actions, ce qu'elle cache</span><em>${line(T.habits)}</em></button><button data-act="lflash" data-p="salle"><b>Comportements</b><span>Gestes, rythme, paroles, signes en ligne</span><em>${line(T.salle)}</em></button><button data-act="lalbum"><b>Album</b><span>Tout ce qui se reconnaît, et ce que ça vaut</span>${due ? `<em>${plur(due, 'motif')} à revoir</em>` : ''}</button></div></section>`;
  };

  // ================= Motifs éclair =================
  const N = 20, PT = { cartes: 'Motifs éclair', habits: 'Habitudes de jeu', salle: 'Comportements' };
  let auto = null, t0 = 0;
  ACT.lflash = (t) => vx.open({ mode: 'flash', phase: 'intro', p: t.dataset.p });
  ACT.lflashgo = (n) => { const p = vx.ses.p; vx.ses = { mode: 'flash', phase: 'play', p, N: +n || 0, i: 0, a: null, good: 0, neu: [], miss: [], times: [] }; nextTrial(); vx.show(); };
  function nextTrial() { const S = vx.ses; if (S.i >= (S.N || N)) { S.phase = 'end'; vx.save(); return; } S.i++; S.a = null; S.r = null; let id, q; for (let k = 0; k < 8 && !q; k++) { id = L.nextMotif(st(), S.p, today()); q = L.trial(id); } S.q = q; if (!q) { S.phase = 'end'; return; } t0 = performance.now(); }
  function ansFlash(k) {
    const S = vx.ses; if (S.a !== null) return; const sec = (performance.now() - t0) / 1000, q = S.q, s = st(), first = !((s.motifs || {})[q.id]?.n > 1), ok = k === q.ok; S.a = k; S.sec = sec; S.r = L.score(s, q.id, ok, sec, today()); s.tot = (s.tot || 0) + 1; hist(s, ok); if (ok) { S.good++; S.times.push(sec); } else S.miss.push(q.id); if (S.r.just) S.neu.push(q.id); vx.save();
    // Juste, déjà vu : on enchaîne. Raté ou nouveau : on prend le temps de comprendre.
    const quick = ok && !first; X.vx.announce(ok ? 'Juste.' : `Non. ${q.opts[q.ok]}.`); if (quick) { S.fl = { t: S.r.just ? 'Automatique' : `Juste · ${fr(sec, 1)} s`, at: Date.now() }; nextTrial(); vx.show(); } else { render(); X.$('[data-act=lnext]')?.focus({ preventScroll: true }); }
  }
  function hist(s, ok) { s.hist = s.hist || {}; const d = (s.hist[today()] = s.hist[today()] || { n: 0, ok: 0 }); d.n++; if (ok) d.ok++; }
  const flash = (S) => (S.fl && Date.now() - S.fl.at < 1400 ? `<p class="vflash good">${esc(S.fl.t)}</p>` : '');
  // Frise d'une ligne de jeu : une case par rue.
  const frise = (line) => { const [p, ...s] = line.split('|'); return `<ol class="lline"><li><small>Avant le flop</small><b>${L.PRE[p]}</b></li>${s.map((k, i) => `<li class="${'smbrk'.includes(k) ? 'agg' : k === 'c' ? 'pay' : ''}"><small>${['Flop', 'Turn', 'River'][i]}</small><b>${L.TOK[k]}</b></li>`).join('')}</ol>`; };
  function trialBody(q) {
    if (q.g === 'habit') return `<p class="vtag">${esc(L.TY[q.ty])}</p>${frise(q.line)}<h1 class="runq" tabindex="-1">${q.q}</h1>`;
    if (q.g === 'salle') return `<h1 class="runq" tabindex="-1">${esc(q.q)}</h1><p class="lead">${q.sub}</p>`;
    return `<h1 class="runq" tabindex="-1">${q.q}</h1>${q.h ? `<div class="lmain">${cards(q.h)}</div>` : ''}<div class="vboard"><span class="note">${q.b.length === 3 ? 'Flop' : q.b.length === 4 ? 'Flop et turn' : 'Tableau complet'}</span><div class="cards">${q.b.map((c, i) => (q.last && i === q.b.length - 1 ? `<span class="lnew">${cardHTML(c)}</span>` : cardHTML(c))).join('')}</div></div>`;
  }
  const real = (id) => { const v = (st().vrai || {})[id]; if (!v) return ''; const n = v[0] + v[1] + v[2]; return `<p class="note">Dans tes vraies mains : ${plur(n, 'abattage')} après cette ligne, dont ${v[0]} avec une vraie main, ${v[1]} avec une main moyenne, ${v[2]} avec rien.</p>`; };
  const learn = (q) => (q.g === 'habit' ? `${bars3(q.share, q.ok)}<p><b>${esc(q.conc)}</b></p>${real(q.id)}` : q.g === 'salle' ? `<p>${esc(q.a)}</p><p class="note">${esc(q.v)} Tiré de l'expérience des joueurs, pas de nos mesures.</p>` : `<p>${esc(q.v)} <b>${esc(q.a)}</b></p>`);
  vx.VIEW.flash = (S) => {
    const s = st(), T = L.tally(s, S.p);
    if (S.phase === 'intro') return `${vx.top(T.all ? T.auto / T.all : 0, `${T.auto} sur ${T.all}`)}<section class="runbody lesson"><h1 class="runq" tabindex="-1">${PT[S.p]}</h1><p class="vrule">${{ cartes: 'Reconnais la situation avant de réfléchir. Vise quatre secondes.', habits: 'Tu vois ce qu\'un joueur a fait. Dis ce qu\'il tient le plus souvent.', salle: 'Un geste, un rythme, une phrase : est-ce que ça annonce quelque chose ?' }[S.p]}</p>
      <ul class="vpts"><li>${N} essais, environ deux minutes.</li><li>Ce que tu rates ou reconnais lentement revient vite. Trois réponses justes et rapides de suite : le motif est automatique, et revient un autre jour.</li>${S.p === 'habits' ? `<li>Mesuré sur ${fr((L.data?.hands || 0) / 1e6, 1)} million de mains simulées. À confirmer avec les abattages de tes vrais adversaires : importe tes mains, l'album les compte.</li>` : S.p === 'salle' ? '<li>Ces signes viennent de l\'expérience des joueurs. Un signe ne renverse jamais une décision claire.</li>' : ''}</ul></section>${vx.foot(vx.big('lflashgo', 'Commencer'))}`;
    if (S.phase === 'end') { const avg = S.times.length ? S.times.reduce((a, b) => a + b, 0) / S.times.length : 0, U = [...new Set(S.miss)]; return `${vx.top(T.auto / T.all, `${T.auto} sur ${T.all}`)}<section class="runbody lesson"><h1 class="runq" tabindex="-1">${S.good} justes sur ${S.N || N}</h1><p class="vrule">${avg ? `${fr(avg, 1)} secondes par bonne réponse.` : ''} ${S.neu.length ? `${plur(S.neu.length, 'nouveau motif automatique', 'nouveaux motifs automatiques')}.` : ''}</p>${S.neu.length ? `<ul class="vpts">${S.neu.map((id) => `<li>${esc(nm(id))}</li>`).join('')}</ul>` : ''}${U.length ? `<h2>À revoir</h2><ul class="lrev">${U.map((id) => `<li><b>${esc(nm(id))}</b><span>${esc(why(id))}</span></li>`).join('')}</ul>` : ''}</section>${vx.foot(`<div class="row vtwo"><button class="btn xl" data-act="vclose">Terminer</button>${vx.big('lflashgo', 'Encore 20')}</div>`)}`; }
    const q = S.q, over = S.a !== null, good = S.a === q.ok; return `${vx.top((S.i - 1) / (S.N || N), `${S.i} sur ${S.N || N}`)}<section class="runbody">${flash(S)}<div class="vq1">${trialBody(q)}</div></section>${over ? vx.foot(`${opt(q.opts, S.a, q.ok, [q.ok])}<div class="vfb"><p><b>${good ? `Juste, en ${fr(S.sec, 1)} s.` : `Non : ${esc(q.opts[q.ok]).toLowerCase()}.`}</b></p>${learn(q)}${vx.big('lnext', 'Continuer')}</div>`, good ? 'good' : 'bad') : vx.foot(opt(q.opts, null, q.ok, []))}`;
  };
  const nm = (id) => L.byId(id)?.n || id, why = (id) => { const m = L.byId(id); return !m ? '' : m.g === 'habit' ? L.CONC[m.conc] : m.g === 'salle' ? m.a : `${m.v} ${m.a}`; };

  // ================= Dans le coup =================
  const HANDS = 6;
  ACT.lcoup = () => vx.open({ mode: 'coup', phase: 'intro' });
  ACT.lcoupgo = (n) => { const live = st().goal === 'live', P = live ? ['station', 'station', 'nit', 'maniaque', 'reg'] : ['station', 'station', 'reg', 'nit', 'maniaque']; for (let i = 4; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [P[i], P[j]] = [P[j], P[i]]; } vx.ses = { mode: 'coup', phase: 'play', N: +n || 0, t: new TS.Table({ lineup: P, sb: 0.5, bb: 1, stack: 100 }), hand: 0, log: [], notes: [], a: null }; advance(); vx.show(); };
  // Joue la méthode jusqu'à une décision qui se lit : après le flop, un seul adversaire, une ligne connue.
  function advance() {
    const S = vx.ses, t = S.t; S.L = null; S.a = null; if (S.src) return S.src.next(S);
    for (let g = 0; g < 4000; g++) {
      if (!S.run) { if (S.hand >= (S.N || HANDS)) { S.phase = 'end'; const s = st(); s.coup = { n: (s.coup?.n || 0) + S.hand, at: today() }; vx.save(); return; } t.players.forEach((p) => (p.stack = 100)); t.newHand(); S.run = true; S.spots = 0; }
      t.runBots(); if (t.done) { S.run = false; if (S.spots) { S.phase = 'show'; S.end = finish(t, S); return; } continue; }
      if (t.street !== 'pre') {
        const R = L.read(t); if (R && (S.spots || R.line.includes('|') || t.legal().toCall > 0)) {
          const d = PB.decide(t, 0, {}), o = V.options(t, d, false), q = { opts: o.opts, ok: o.ok, best: o.best, why: d.why }, J = L.judge(q, R, t.street === 'river'); if (J.ok.length < o.opts.length) {
            if (!S.spots) S.hand++; S.spots++; S.R = R; S.raw = o.opts; S.rule = d.rule; S.T = V.snapshot(t); S.T.hero.sort((a, b) => b - a); S.L = L.asked(st(), L.steps(R, { opts: o.opts.map((x) => x.l.replace(' · ', ', ')), ok: J.ok, best: J.best, why: J.why })); S.k = 0; S.done = []; return; } }
      }
      PB.play(t, 0, {});
    }
  }
  function finish(t, S) { const i = S.R.i, p = t.players[i], me = t.players[0], cat = L.catOf(p.cards, t.board.length >= 3 ? t.board : [0, 5, 10]), g = cat < 2 ? 0 : cat < 5 ? 1 : 2; return { cards: p.cards.slice(), board: t.board.slice(), net: me.stack - me.start, g, m: t.board.length >= 3 ? L.motifMain(p.cards, t.board) : null, folded: !p.inHand, meFold: !me.inHand, type: S.R.type, words: L.words(L.lineOf(t, i) || S.R.line) }; }
  ACT.lans = (t) => { const i = +t.dataset.i, S = vx.ses; if (!S) return; if (S.mode === 'flash') return S.phase === 'play' && ansFlash(i); if (S.mode === 'coup' && S.phase === 'play') ansCoup(i); };
  function ansCoup(k) {
    const S = vx.ses, x = S.L[S.k]; if (S.a !== null || !x || k >= x.opts.length) return; const ok = x.ok.includes(k), s = st(); S.a = k; L.noteStep(s, x.k, ok); S.log.push({ k: x.k, ok }); S.done.push(ok); s.tot = (s.tot || 0) + 1; hist(s, ok);
    if (x.k === 'agir') { S.act = k; const id = { open: 'entrer', valeur: 'valeur', payer: 'payer', bluff: 'bluff', tirage: 'tirage' }[S.rule]; if (id) V.update(V.kOf(s, id), ok, x.opts.length, x.ok.length); }
    if (x.k === 'conclure') { const n = L.CONC[S.R.conc]; if (!S.notes.some((z) => z.n === n && z.ty === S.R.type)) S.notes.push({ ty: S.R.type, w: S.R.words, n }); }
    vx.save(); render(); vx.announce(`${ok ? 'Juste.' : 'Non. ' + x.opts[x.best] + '.'} ${x.why}`); X.$('[data-act=lnext]')?.focus({ preventScroll: true });
  }
  ACT.lnext = () => {
    const S = vx.ses; if (!S) return; if (S.mode === 'flash') { nextTrial(); return vx.show(); }
    if (S.phase === 'show') { S.phase = 'play'; advance(); return vx.show(); }
    S.k++; S.a = null; if (S.k >= S.L.length && S.src) { S.src.played(S); advance(); } else if (S.k >= S.L.length) { const o = S.raw[S.act], t = S.t, G = t.legal(); t.act(o.type === 'fold' && G.canCheck ? 'check' : o.type === 'check' && !G.canCheck ? 'fold' : o.type, o.type === 'raise' ? Math.min(G.maxTo, Math.max(o.to, G.minTo)) : 0); advance(); } vx.show();
  };
  const stepper = (S) => S.L.length < 2 ? '' : `<ol class="lstep" aria-label="Étapes">${L.STEPS.filter((k) => S.L.some((x) => x.k === k)).map((k) => { const i = S.L.findIndex((x) => x.k === k), d = i < S.k || (i === S.k && S.a !== null); return `<li class="${d ? (S.done[i] ? 'ok' : 'ko') : i === S.k ? 'cur' : ''}"${i === S.k ? ' aria-current="step"' : ''}>${L.STEP_FR[k]}</li>`; }).join('')}</ol>`;
  vx.VIEW.coup = (S) => {
    if (S.phase === 'intro') { const s = st().steps || {}; return `${vx.top(0, 'Dans le coup')}<section class="runbody lesson"><h1 class="runq" tabindex="-1">Dans le coup</h1><p class="vrule">Six mains. À chaque décision, tu penses dans l'ordre des bons joueurs.</p><ol class="lhow"><li><b>Vois</b> ce que tu as vraiment.</li><li><b>Comprends</b> ce qu'il tient, d'après ce qu'il a fait.</li><li><b>Compare</b> tes chances et le prix.</li><li><b>Agis.</b></li><li><b>Conclus</b> : une phrase à garder sur ce joueur.</li></ol><p class="note">Une étape que tu réussis toujours s'efface peu à peu. À la fin de la main, ses cartes sont montrées.${Object.keys(s).length ? ` Aujourd'hui tu réussis le mieux « ${L.STEP_FR[Object.keys(s).sort((a, b) => rate(s[b]) - rate(s[a]))[0]]} ».` : ''}</p></section>${vx.foot(vx.big('lcoupgo', 'Distribuer'))}`; }
    const HN = S.N || HANDS; if (S.src && S.phase === 'end') return S.src.endHTML(S);
    if (S.phase === 'end') { const by = {}; S.log.forEach((x) => { const b = (by[x.k] = by[x.k] || { n: 0, ok: 0 }); b.n++; if (x.ok) b.ok++; }); const weak = Object.keys(by).sort((a, b) => by[a].ok / by[a].n - by[b].ok / by[b].n)[0], tip = { voir: ['Motifs éclair', 'cartes'], comprendre: ['Habitudes de jeu', 'habits'], conclure: ['Habitudes de jeu', 'habits'] }[weak];
      return `${vx.top(1, 'Bilan')}<section class="runbody lesson"><h1 class="runq" tabindex="-1">${S.log.filter((x) => x.ok).length} bonnes lectures sur ${S.log.length}</h1><ul class="vbars good">${L.STEPS.filter((k) => by[k]).map((k) => `<li><span>${L.STEP_FR[k]}</span><i style="--w:${Math.max(2, (by[k].ok / by[k].n) * 100)}%"></i><b>${by[k].ok}/${by[k].n}</b></li>`).join('')}</ul>${weak && by[weak].ok < by[weak].n ? `<p>Ton point à travailler : <b>${L.STEP_FR[weak]}</b>.${tip ? ` <button class="btn small" data-act="lflash" data-p="${tip[1]}">${tip[0]}</button>` : ''}</p>` : ''}${S.notes.length ? `<h2>Ce que tu retiens</h2><ul class="lrev">${S.notes.map((n) => `<li><b>${esc(L.TY[n.ty])} : ${esc(n.w.toLowerCase())}</b><span>${esc(n.n)}</span></li>`).join('')}</ul>` : ''}</section>${vx.foot(`<div class="row vtwo"><button class="btn xl" data-act="vclose">Terminer</button>${vx.big('lcoupgo', 'Six autres mains')}</div>`)}`; }
    const T = S.T;
    if (S.phase === 'show' && S.src) return S.src.showHTML(S);
    if (S.phase === 'show') { const e = S.end; return `${vx.top(S.hand / HN, `Main ${S.hand} sur ${HN}`)}<section class="runbody lesson"><h1 class="runq" tabindex="-1">${e.folded ? 'Il s\'est couché avec' : 'Il avait'} : ${e.m ? nm(e.m).toLowerCase() : 'cette main'}</h1><div class="lshow"><div><span class="note">${esc(L.TY[e.type])}</span>${cards(e.cards)}</div><div><span class="note">Tableau</span>${cards(e.board, true)}</div></div><p>${esc(e.words)}.</p><p class="vrule">${S.R.share ? (e.g === S.R.share.indexOf(Math.max(...S.R.share.slice(0, 3))) ? 'C\'est bien le cas le plus fréquent.' : 'Cette fois, c\'est un cas plus rare. Une lecture juste perd parfois : ne change pas ta conclusion pour une seule main.') : ''}</p><p class="note">Résultat de la main : ${e.net >= 0 ? '+' : '−'}${fr(Math.abs(e.net), 1)} bb. Dans une vraie partie, tu ne verrais ses cartes qu'à l'abattage.</p></section>${vx.foot(vx.big('lnext', S.hand >= HN ? 'Voir le bilan' : 'Main suivante'))}`; }
    const x = S.L[S.k], over = S.a !== null, ok = over && x.ok.includes(S.a);
    const extra = over && x.k === 'comprendre' ? bars3(x.share, x.best) : over && x.k === 'comparer' && x.need ? `<div class="lprice" role="img" aria-label="Tes chances ${pc(x.eq)}, prix ${pc(x.need)}"><i style="width:${x.eq * 100}%"></i><em style="left:${x.need * 100}%"></em></div><p class="note">Barre : tes chances. Trait : le prix à payer.</p>` : '';
    return `${vx.top((S.hand - 1 + S.k / S.L.length) / HN, `Main ${S.hand} sur ${HN}`)}<section class="runbody">${stepper(S)}<div class="vq">${vx.tableHTML(T)}<div class="vside"><h1 class="runq" tabindex="-1">${esc(x.q)}</h1><div class="lhand">${cards(T.hero)}<p class="note">${S.say || `${esc(L.TY[S.R.type])} ${esc(L.words(S.R.line).toLowerCase())}.`}</p></div>${vx.sr(T)}</div></div></section>${over ? vx.foot(`${opt(x.opts, S.a, x.best, x.ok)}<div class="vfb"><p><b>${ok ? 'Juste.' : 'Non.'}</b> ${esc(x.why)}</p>${over && x.k === 'agir' && S.src ? S.src.then(S) : ''}${over && x.k === 'agir' && vx.etsi ? vx.etsi(S) : ''}${extra}${vx.big('lnext', S.k + 1 < S.L.length ? `Suite : ${L.STEP_FR[S.L[S.k + 1].k].toLowerCase()}` : S.src?.stash ? (S.hand < S.N ? 'Suivante' : 'Voir la règle') : 'Continuer la main')}</div>`, ok ? 'good' : 'bad') : vx.foot(opt(x.opts, null, x.best, []))}`;
  };
  const rate = (s) => s.r.reduce((a, b) => a + b, 0) / Math.max(1, s.r.length);

  vx.coup = { advance, bars3, cards, frise, hist };

  // ================= Album =================
  let af = 'cartes', aty = 'station';
  ACT.lalbum = () => vx.open({ mode: 'album', phase: 'read' });
  ACT.lalb = (t) => { af = t.dataset.v; render(); }; ACT.lalbt = (t) => { aty = t.dataset.v; render(); };
  ACT.lone = (t) => { vx.ses = { mode: 'flash', phase: 'play', p: t.dataset.p, N: 0, i: N, a: null, good: 0, neu: [], miss: [], times: [], q: L.trial(t.dataset.id) }; t0 = performance.now(); vx.show(); };
  const state = (id) => { const x = (st().motifs || {})[id]; return !x ? ['new', 'À découvrir'] : x.m ? ['auto', `Automatique, ${fr(x.rt, 1)} s`] : ['cur', `${x.ok}/${x.n} justes, ${fr(x.rt, 1)} s`]; };
  vx.VIEW.album = () => {
    const T = L.tally(st(), af), seg = (a, cur, O, l) => `<div class="seg" role="group" aria-label="${l}">${O.map(([v, n]) => `<button data-act="${a}" data-v="${v}" aria-pressed="${v === cur}">${n}</button>`).join('')}</div>`;
    const card = (m, body, p) => { const [c, l] = state(m.id); return `<details class="lcard ${c}"><summary><b>${esc(m.n)}</b><span>${l}</span></summary>${body}<button class="btn small" data-act="lone" data-id="${m.id}" data-p="${p}">Un exemple</button></details>`; };
    let list; if (af === 'cartes') list = Object.keys(L.GROUPS).filter((g) => !['habit', 'salle'].includes(g)).map((g) => `<h2>${L.GROUPS[g]}</h2><div class="lcards">${Object.values(L.M).filter((m) => m.g === g).map((m) => card(m, `<p>${esc(m.v)} <b>${esc(m.a)}</b></p>`, 'cartes')).join('')}</div>`).join('');
    else if (af === 'salle') list = `<div class="lcards">${Object.values(L.SALLE).map((m) => card(m, `<p><b>${L.SG[m.ok]}.</b> ${esc(m.a)}</p><p class="note">${L.SF[m.f]}.</p>`, 'salle')).join('')}</div>`;
    else { const H = L.habits().filter((h) => h.ty === aty); list = `${seg('lalbt', aty, Object.entries({ station: 'Fish', maniaque: 'Maniaque', nit: 'Serré', reg: 'Régulier' }), 'Type de joueur')}<p class="note">${plur(H.length, 'habitude nette', 'habitudes nettes')} pour ce joueur, des plus fréquentes aux plus rares.</p><div class="lcards one">${H.map((h) => card({ id: h.id, n: L.words(h.line) }, `${bars3(h.share, h.best)}<p><b>${esc(L.CONC[h.conc])}</b></p>${real(h.id)}`, 'habits')).join('')}</div>`; }
    return `${vx.top(T.all ? T.auto / T.all : 0, `${T.auto} automatiques sur ${T.all}`)}<section class="runbody lalbum"><h1 class="runq" tabindex="-1">Album</h1>${seg('lalb', af, [['cartes', 'Cartes'], ['habits', 'Habitudes'], ['salle', 'Comportements']], 'Partie')}${list}</section>${vx.foot(`<div class="row vtwo"><button class="btn xl" data-act="vclose">Fermer</button><button class="btn primary xl" data-act="lflash" data-p="${af}">S'entraîner</button></div>`)}`;
  };

  // ================= Vraies mains importées =================
  const base = X.onRealImport, KEY = { station: 'station', maniaque: 'maniaque', nit: 'nit', reg: 'reg' };
  X.onRealImport = (text) => { base?.(text); try { const a = X.getAnRes?.(); if (!a) return; const P = Object.fromEntries(a.opponents.map((o) => [o.name, KEY[o.profile.key]])), n = L.confirm(st(), L.fromHistory(HH.split(text).map(HH.parseHand), (p) => P[p])); if (n) vx.save(); } catch (e) { /* historique sans abattage exploitable */ } };

  ONKEY.unshift((e, tab) => { const S = vx.ses; if (tab !== 'voie' || !S || !['flash', 'coup'].includes(S.mode) || S.phase !== 'play' || e.ctrlKey || e.metaKey || e.altKey) return; if (/^[1-9]$/.test(e.key)) { ACT.lans({ dataset: { i: +e.key - 1 } }); return true; } });
})();

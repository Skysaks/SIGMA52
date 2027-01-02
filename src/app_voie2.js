// Voie rapide, modes d'entraînement : session blanche, série chronométrée, écoute, fiches, mon jeu, « explique autrement ».
// S'appuie sur app_voie.js (X.vx) pour l'écran plein cadre et sur voie2.js pour la logique.
(function () {
  const X = window.__S52, V = window.Voie, FR = window.FishRadar, PD = window.PlaybookData, vx = X.vx;
  const { $, esc, fr, ACT, render, ONKEY, cardHTML } = X, { plur } = vx;
  const sg = (x, d = 0) => (x >= 0 ? '+' : '−') + fr(Math.abs(x), d);
  const errList = (L) => (L.length ? `<details class="vdet" open><summary>${plur(L.length, 'décision à revoir', 'décisions à revoir')}</summary><ul class="verr">${L.map((x) => `<li><div class="cards mini">${vx.lineOf(x.q)}</div><p><s>${esc(x.q.opts[x.k].l)}</s> <b>${esc(x.q.opts[x.q.best].l)}</b></p><p class="note">${esc(x.q.why)}</p></li>`).join('')}</ul></details><p class="note">Elles reviennent demain dans tes rappels.</p>` : '');

  // ================= Accueil : s'entraîner autrement =================
  vx.tiles = (s) => {
    const T = [['cashquick', 'Table libre', 'Cinq adversaires, corrigé quand tu te trompes', s.coup || X.state.progress.tableHands ? `${plur(X.state.progress.tableHands || 0, 'main')}` : ''], ['vsess', 'Session blanche', '20 mains entières, adversaires sans étiquette, chaque décision notée', s.sess ? `Dernière : ${s.sess.ok} % justes` : ''], ['vblitz', 'Trois minutes', 'Le plus de décisions justes, trois erreurs et c\'est fini', s.blitz ? `Record : ${s.blitz}` : ''], ['vfish', 'Trouver le fish', 'Une table, cinq joueurs, un seul paie tout', s.radar ? `Record : ${plur(s.radar, 'main')}` : ''], ['vaudio', 'Écouter', 'Les règles et des questions à voix haute, mains libres', ''], ['vcards', 'Fiches', 'Toutes les règles sur une page', ''], ['vme', 'Mon jeu', 'Tes points faibles par place, par rue, par adversaire', s.tot ? `${plur(s.tot, 'réponse')}` : ''], ['vproof', 'Ce que coûte chaque erreur', 'Mesuré sur des mains simulées', '']];
    return `<section class="vmore"><h2>S'entraîner autrement</h2><div class="vtiles">${T.map(([a, t, d, r]) => `<button data-act="${a}"><b>${t}</b><span>${d}</span>${r ? `<em>${r}</em>` : ''}</button>`).join('')}</div></section>`;
  };
  ACT.vfish = () => ACT.vskill({ dataset: { id: 'fish' } });

  // ================= Session blanche =================
  ACT.vsess = () => vx.open({ mode: 'sess', phase: 'intro', live: vx.st().goal === 'live' });
  ACT.vsesslive = (t) => { vx.ses.live = t.dataset.v === '1'; render(); };
  ACT.vsessgo = () => { vx.ses = { mode: 'sess', phase: 'q', a: null, S: V.session({ hands: 20, live: vx.ses.live }) }; vx.nextQ(); vx.show(); };
  ACT.vwho = (t) => { const S = vx.ses, i = +t.dataset.i; if (S.who !== undefined) return; S.who = i; const ok = S.S.L[i] === 'station'; const s = vx.st(), L = S.S.log, good = L.filter((x) => x.ok).length; s.sess = { at: X.today(), ok: Math.round((good / Math.max(1, L.length)) * 100), n: L.length, net: +S.S.net.toFixed(1) }; s.sessH = (s.sessH || []).concat(s.sess).slice(-30); S.phase = 'end'; S.whoOk = ok; vx.save(); vx.show(); };
  function spark(c) { const mn = Math.min(0, ...c), mx = Math.max(1, ...c), w = 600, h = 120, x = (i) => (i / Math.max(1, c.length - 1)) * w, y = (v) => h - ((v - mn) / (mx - mn)) * (h - 8) - 4; return `<svg class="vspark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" role="img" aria-label="Résultat cumulé : ${sg(c[c.length - 1], 1)} bb en ${c.length - 1} mains"><line x1="0" x2="${w}" y1="${y(0)}" y2="${y(0)}"/><polyline points="${c.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')}"/></svg>`; }
  const PLACE = (i, n) => (i === 0 ? 'Juste à ta gauche' : i === n - 1 ? 'Juste à ta droite' : `${i + 1}e à ta gauche`);
  vx.VIEW.sess = (S) => {
    if (S.phase === 'intro') return `${vx.top(0, 'Session blanche')}<section class="runbody lesson"><h1 class="runq" tabindex="-1">Session blanche</h1><p class="vrule">20 mains contre des joueurs que tu ne connais pas. Regarde qui entre dans tous les coups.</p><ul class="vpts"><li>Juste : la partie continue. Faux : l'explication s'affiche.</li><li>Les mains injouables se couchent toutes seules, pour garder le rythme.</li><li>À la fin, tu désignes le fish.</li></ul><div class="seg" role="group" aria-label="Table"><button data-act="vsesslive" data-v="0" aria-pressed="${!S.live}">Table de 6 en ligne</button><button data-act="vsesslive" data-v="1" aria-pressed="${!!S.live}">Table de 8 au casino</button></div></section>${vx.foot(vx.big('vsessgo', 'Distribuer'))}`;
    const s = S.S;
    if (S.phase === 'who') return `${vx.top(1, 'Dernière question')}<section class="runbody"><h1 class="runq" tabindex="-1">Qui est le fish ?</h1><p class="lead">Un seul joueur suffit, s'il y en a plusieurs.</p><div class="vradar">${s.cnt.map((c, i) => `<button class="vr" data-act="vwho" data-i="${i}"><b class="vra">${i + 1}</b><span class="vrt"><strong>${PLACE(i, s.cnt.length)}</strong><span class="vrc"><i>joue <b>${c.play}/${c.h}</b></i><i>relance <b>${c.raise}</b></i></span></span></button>`).join('')}</div></section>`;
    const L = s.log, good = L.filter((x) => x.ok).length, bad = L.filter((x) => !x.ok), g = L.filter((x) => x.grave).length, by = {}; L.forEach((x) => { const b = (by[x.q.skill] = by[x.q.skill] || { n: 0, ok: 0 }); b.n++; if (x.ok) b.ok++; });
    const T = { station: 'Fish', action: 'Joueur d\'action', maniaque: 'Maniaque', nit: 'Serré', reg: 'Régulier', prolive: 'Régulier' };
    return `${vx.top(1, 'Bilan')}<section class="runbody lesson"><h1 class="runq" tabindex="-1">${good} décisions justes sur ${L.length}</h1><p class="vrule">${s.names ? 'Contre tes vrais adversaires, imités.' : S.whoOk ? 'Tu as trouvé le fish.' : `Le fish était ailleurs : ${s.L.map((x, i) => (x === 'station' ? PLACE(i, s.L.length).toLowerCase() : '')).filter(Boolean).join(', ') || 'il n\'y en avait pas'}.`}${g ? ` ${plur(g, 'erreur grave', 'erreurs graves')}.` : ''}</p>
      ${spark(s.curve)}<p class="note">Résultat : ${sg(s.net, 1)} bb en ${s.N} mains. Sur si peu de mains, c'est surtout du hasard : regarde tes décisions.</p>
      <ul class="vbars good">${Object.entries(by).sort((a, b) => a[1].ok / a[1].n - b[1].ok / b[1].n).map(([id, b]) => `<li><span>${esc(V.byId[id]?.t || id)}</span><i style="--w:${Math.max(2, (b.ok / b.n) * 100)}%"></i><b>${b.ok}/${b.n}</b></li>`).join('')}</ul>
      <p class="note">À la table : ${s.L.map((x, i) => `${PLACE(i, s.L.length).toLowerCase()}, ${s.names?.[i] ? esc(s.names[i]) : T[x].toLowerCase()}`).join(' ; ')}.</p>${errList(bad)}</section>${vx.foot(`<div class="row vtwo"><button class="btn xl" data-act="vclose">Terminer</button>${vx.big(s.names ? 'pclones' : 'vsessgo', 'Encore 20 mains')}</div>`)}`;
  };

  // ================= Trois minutes =================
  ACT.vblitz = () => { const s = vx.st(); let pool = Object.keys(s.k).filter((id) => s.k[id].n >= 3 && ['table', 'gen'].includes(V.byId[id]?.kind)); if (pool.length < 3) pool = ['entrer', 'valeur', 'payer', 'iso']; vx.open({ mode: 'blitz', phase: 'intro', pool }); };
  ACT.vblitzgo = () => { const pool = vx.ses.pool; vx.ses = { mode: 'blitz', phase: 'q', a: null, pool, t1: Date.now() + 180000, res: [], bad3: 0, good: 0 }; vx.ses.iv = setInterval(tick, 500); vx.nextQ(); vx.show(); };
  function tick() { const S = vx.ses; if (!S || S.mode !== 'blitz' || S.phase !== 'q') return; const left = S.t1 - Date.now(), b = $('.runbar i'); if (b) b.style.width = Math.max(0, left / 1800) + '%'; if (left <= 0) { vx.nextQ(); vx.show(); } }
  vx.VIEW.blitz = (S) => {
    if (S.phase === 'intro') return `${vx.top(1, 'Trois minutes')}<section class="runbody lesson"><h1 class="runq" tabindex="-1">Trois minutes</h1><p class="vrule">Le plus de décisions justes possible. Trois erreurs et c'est fini.</p><p>À une vraie table, tu as une quinzaine de secondes. Ce mode rend les bonnes réponses automatiques.</p><p class="note">Questions tirées de : ${S.pool.map((id) => esc(V.byId[id].t)).join(', ')}.</p></section>${vx.foot(vx.big('vblitzgo', 'C\'est parti'))}`;
    return `${vx.top(1, 'Terminé')}<section class="runbody lesson"><h1 class="runq" tabindex="-1">${plur(S.good || 0, 'décision juste', 'décisions justes')}</h1><p class="vrule">${S.rec ? 'Nouveau record.' : `Ton record : ${vx.st().blitz || 0}.`}</p>${errList(S.res)}</section>${vx.foot(`<div class="row vtwo"><button class="btn xl" data-act="vclose">Terminer</button>${vx.big('vblitzgo', 'Rejouer')}</div>`)}`;
  };

  // ================= Écoute =================
  // Lecture par la voix du navigateur : règles, points, puis deux questions avec un silence pour répondre.
  const SY = () => window.speechSynthesis, SU = { '♠': ' de pique', '♥': ' de cœur', '♦': ' de carreau', '♣': ' de trèfle' };
  const sayable = (t) => String(t).replace(/([AKQJT]|10|[2-9])([♠♥♦♣])/g, (_, r, s) => ({ A: 'as', K: 'roi', Q: 'dame', J: 'valet', T: 'dix' }[r] || r) + SU[s]).replace(/(\d)\s*bb\b/g, '$1 grosses blindes').replace(/\bbb\b/g, 'grosses blindes').replace(/\bUTG\b/g, 'début de parole').replace(/\bCO\b/g, 'cutoff').replace(/\bBTN\b/g, 'bouton').replace(/\bSB\b/g, 'petite blinde').replace(/\bBB\b/g, 'grosse blinde').replace(/\bHJ\b/g, 'hijack').replace(/(\d)\/(\d)/g, '$1 sur $2').replace(/÷/g, 'divisé par').replace(/[«»]/g, '');
  function playlist(ids) {
    const L = []; for (const id of ids) { const s = V.byId[id], z = V.QUIZ[id] ? V.QUIZ[id].slice().sort(() => Math.random() - 0.5).slice(0, 2) : []; L.push({ id, k: 'Règle', t: s.t + '.' }, { id, k: 'Règle', t: s.rule }); s.pts.forEach((p) => L.push({ id, k: 'À retenir', t: p })); if (s.ex) L.push({ id, k: 'Exemple', t: s.ex.txt });
      for (const q of z) L.push({ id, k: 'Question', t: `${q.q} ${q.opts.join(', ou ')} ?`, wait: 5000 }, { id, k: 'Réponse', t: `${q.opts[q.ok]}. ${q.why}` }); L[L.length - 1].wait = Math.max(L[L.length - 1].wait || 0, 1200); }
    return L;
  }
  let au = null; // { L, i, on, rate, t }
  const voice = () => (SY()?.getVoices?.() || []).find((v) => /^fr/i.test(v.lang)) || null;
  function halt() { if (!au) return; au.on = false; clearTimeout(au.t); au.tok = (au.tok || 0) + 1; try { SY()?.cancel(); } catch (e) { /* synthèse absente */ } }
  vx.stop = () => { halt(); au = null; };
  function run() {
    if (!au || !au.on) return; const x = au.L[au.i]; if (!x) { au.on = false; au.i = 0; return render(); } const tok = (au.tok = (au.tok || 0) + 1), next = () => { if (!au || au.tok !== tok || !au.on) return; au.t = setTimeout(() => { if (au && au.tok === tok && au.on) { au.i++; render(); run(); } }, (x.wait || 350) / au.rate); };
    const read = () => { au.t = setTimeout(next, (1200 + x.t.length * 62) / au.rate); }; // sans voix : le texte défile au rythme de la lecture
    try { const sy = SY(); if (!sy || au.mute) return read(); sy.cancel(); const u = new SpeechSynthesisUtterance(sayable(x.t)); u.lang = 'fr-FR'; const v = voice(); if (v) u.voice = v; u.rate = au.rate; let went = false; u.onstart = () => (went = true); u.onend = next; u.onerror = (e) => { if (e.error !== 'interrupted' && e.error !== 'canceled') read(); }; sy.speak(u); setTimeout(() => { if (au && au.tok === tok && au.on && !went) { au.mute = true; sy.cancel(); read(); render(); } }, 2500); } catch (e) { read(); }
  }
  ACT.vaudio = () => { const s = vx.st(), ids = V.pathOf(s.goal, s); halt(); au = { L: playlist(ids), i: 0, on: false, rate: 1 }; vx.open({ mode: 'audio', phase: 'play' }); };
  ACT.vauplay = () => { if (!au) return; if (au.on) halt(); else { au.on = true; run(); } render(); };
  ACT.vaumove = (t) => { if (!au) return; const d = +t.dataset.d, on = au.on; halt(); const id = au.L[au.i].id; if (d > 0) { const n = au.L.findIndex((x, i) => i > au.i && x.id !== id); au.i = n < 0 ? au.i : n; } else { let f = au.L.findIndex((x) => x.id === id); if (f === au.i || au.i - f < 2) { const p = au.L[f - 1]?.id; f = p ? au.L.findIndex((x) => x.id === p) : 0; } au.i = f; } au.on = on; render(); if (on) run(); };
  ACT.vaurate = () => { if (!au) return; const on = au.on; halt(); au.rate = { 1: 1.2, 1.2: 1.4, 1.4: 0.85, 0.85: 1 }[au.rate]; au.on = on; render(); if (on) run(); };
  vx.VIEW.audio = () => {
    if (!au) return ''; const x = au.L[au.i], ids = [...new Set(au.L.map((y) => y.id))];
    return `${vx.top((au.i + 1) / au.L.length, `${ids.indexOf(x.id) + 1} sur ${ids.length}`)}<section class="runbody lesson vaud"><p class="vtag">${esc(V.byId[x.id].t)} · ${x.k}</p><h1 class="runq" tabindex="-1">${esc(x.t)}</h1>${x.wait > 2000 && au.on ? '<p class="note">Réponds à voix haute…</p>' : ''}${au.mute ? '<p class="note">Pas de voix française disponible ici : le texte défile seul.</p>' : ''}</section>${vx.foot(`<div class="vauc"><button class="btn xl" data-act="vaumove" data-d="-1" aria-label="Leçon précédente">◀◀</button>${vx.big('vauplay', au.on ? 'Pause' : au.i ? 'Reprendre' : 'Écouter')}<button class="btn xl" data-act="vaumove" data-d="1" aria-label="Leçon suivante">▶▶</button><button class="btn xl" data-act="vaurate" aria-label="Vitesse : ${fr(au.rate, 2)}">×${fr(au.rate, au.rate === 0.85 ? 2 : au.rate === 1 ? 0 : 1)}</button></div>`)}`;
  };

  // ================= Fiches =================
  ACT.vcards = () => vx.open({ mode: 'cards', phase: 'read' });
  const GR = () => Object.keys(V.ROUTES).map((g) => [V.ROUTES[g].t, V.SKILLS.filter((s) => s.route === g)]);
  ACT.vcopy = async (t) => { const tx = GR().map(([n, L]) => `${n.toUpperCase()}\n${L.map((s) => `${s.t} : ${s.rule}\n${s.pts.map((p) => '  - ' + p).join('\n')}`).join('\n')}`).join('\n\n'); try { await navigator.clipboard.writeText(tx); t.textContent = 'Copié'; } catch (e) { t.textContent = 'Copie refusée par le navigateur'; } };
  ACT.vprint = () => { document.querySelectorAll('.vfiche details').forEach((d) => (d.open = true)); try { window.print(); } catch (e) { /* impression bloquée dans ce cadre */ } };
  vx.VIEW.cards = () => { const s = vx.st(); return `${vx.top(1, 'Fiches')}<section class="runbody lesson vfiche"><h1 class="runq" tabindex="-1">Toutes les règles</h1><p class="note">À relire avant et après une session, jamais pendant.</p>${GR().map(([n, L]) => `<h2>${esc(n)}</h2>${L.map((k) => `<details><summary><b>${esc(k.t)}</b><span>${esc(k.rule)}</span></summary><ul class="vpts">${k.pts.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>${k.grid ? vx.openGrid() : k.push ? vx.pushGrid() : ''}<button class="btn small" data-act="vskill" data-id="${k.id}">${s.k[k.id]?.m ? 'Réviser' : 'S\'entraîner'}</button></details>`).join('')}`).join('')}</section>${vx.foot(`<div class="row vtwo"><button class="btn xl" data-act="vcopy">Tout copier</button>${window.claude?.use ? '' : '<button class="btn xl" data-act="vprint">Imprimer</button>'}${vx.big('vclose', 'Fermer')}</div>`)}`; };

  // ================= Mon jeu =================
  ACT.vme = () => vx.open({ mode: 'me', phase: 'read' });
  const DIM = { pos: ['Par place', { UTG: 'Début de parole', HJ: 'Début de parole (HJ)', MP: 'Milieu de parole', CO: 'Cutoff', BTN: 'Bouton', SB: 'Petite blinde', BB: 'Grosse blinde' }], rue: ['Par rue', { pre: 'Avant le flop', flop: 'Flop', turn: 'Turn', river: 'River' }], type: ['Par adversaire', { station: 'Contre le fish', maniaque: 'Contre le maniaque', nit: 'Contre le joueur serré', reg: 'Contre le régulier' }] };
  vx.VIEW.me = () => {
    const s = vx.st(), D = s.d || {}, days = Array.from({ length: 14 }, (_, i) => V.day(X.today(), i - 13)), H = days.map((d) => (s.hist || {})[d] || { n: 0, ok: 0 }), mx = Math.max(10, ...H.map((h) => h.n)), N = H.reduce((a, h) => a + h.n, 0), O = H.reduce((a, h) => a + h.ok, 0);
    const left = PD ? Object.entries(PD.cost).map(([id, c]) => ({ id, v: c.g * (1 - Math.min(1, s.k[id]?.p ?? V.P0[s.start])) })).sort((a, b) => b.v - a.v) : [], tl = left.reduce((a, x) => a + x.v, 0);
    const weak = Object.entries(s.k).filter(([id, k]) => V.byId[id] && k.n >= 3).sort((a, b) => a[1].p - b[1].p).slice(0, 5);
    if (!s.tot) return `${vx.top(1, 'Mon jeu')}<section class="runbody lesson"><h1 class="runq" tabindex="-1">Rien à montrer encore</h1><p class="vrule">Réponds à une dizaine de questions : tes points faibles apparaîtront ici, et les exercices les viseront.</p></section>${vx.foot(vx.big('vgo', 'Commencer'))}`;
    const dim = (k) => { const [t, M] = DIM[k], R = Object.keys(M).map((v) => [M[v], D[k + ':' + v]]).filter((x) => x[1] && x[1].n >= 3).sort((a, b) => a[1].ok / a[1].n - b[1].ok / b[1].n); return R.length ? `<h2>${t}</h2><ul class="vbars good">${R.map(([l, x]) => `<li><span>${l}</span><i style="--w:${Math.max(2, (x.ok / x.n) * 100).toFixed(0)}%"></i><b>${Math.round((x.ok / x.n) * 100)}\u00a0%</b></li>`).join('')}</ul>` : ''; };
    return `${vx.top(1, 'Mon jeu')}<section class="runbody lesson"><h1 class="runq" tabindex="-1">${N ? `${Math.round((O / N) * 100)} % de décisions justes` : 'Mon jeu'}</h1><p class="vrule">${plur(N, 'réponse')} en deux semaines, ${plur(s.tot, 'réponse')} au total.</p>
      <div class="vdays" role="img" aria-label="Réponses par jour sur quatorze jours, ${N} au total">${H.map((h, i) => `<span><i style="height:${(h.n / mx) * 100}%"></i><small>${+days[i].slice(8)}</small></span>`).join('')}</div>
      ${tl > 1 ? `<h2>Ce qu'il te reste à gagner</h2><p>D'après nos mesures sur des robots, tes compétences pas encore sûres valent environ <b>${fr(tl, 0)} bb pour 100 mains</b>. La première : ${esc(V.byId[left[0].id].t)}.</p>` : ''}
      ${dim('pos')}${dim('rue')}${dim('type')}
      ${weak.length ? `<h2>Tes compétences les plus fragiles</h2><ul class="vlist">${weak.map(([id, k]) => `<li><span>${esc(V.byId[id].t)}<small>${k.ok}/${k.n} justes${k.m ? `, rappel le ${k.due.slice(8)}/${k.due.slice(5, 7)}` : ''}</small></span><button class="btn small" data-act="vskill" data-id="${id}">Travailler</button></li>`).join('')}</ul>` : ''}
      ${(s.sessH || []).length > 1 ? `<h2>Tes sessions blanches</h2><p>${s.sessH.slice(-8).map((x) => `${x.ok} %`).join(' → ')} de décisions justes.</p>` : ''}</section>${vx.foot(vx.big('vclose', 'Fermer'))}`;
  };

  // ================= Explique autrement =================
  ACT.vexplain = async (t) => {
    const S = vx.ses, q = S?.q; if (!q || S.xp) return; t.disabled = true; t.textContent = 'Un instant…'; let out = '';
    try {
      const sample = await window.claude.use('sample'); if (!sample) throw new Error('absent'); const T = q.table, c = (L) => L.map(X.cardName).join(', ');
      const p = `Tu es professeur de poker, en français, pour un débutant. Il s'est trompé. Réexplique la bonne réponse autrement, en 3 phrases courtes, avec une image concrète. Ne change jamais la bonne réponse et n'invente aucun chiffre.\nSituation : ${T ? `position ${T.pos}, main ${c(T.hero)}${T.board.length ? `, tableau ${c(T.board)}` : ''}, pot ${T.pot} bb. ${T.story.map((x) => x.join(' : ')).join('. ')}` : q.q + (q.cards ? ' Main : ' + c(q.cards) : '')}\nChoix proposés : ${q.opts.map((o) => o.l).join(' / ')}\nSa réponse : ${q.opts[S.a].l}\nBonne réponse : ${q.opts[q.best].l}\nExplication donnée : ${q.why}\nRéponds en JSON : {"texte":"…"}`;
      const r = await sample.json(p, { modelTier: 'quick' }); out = String(r?.texte || '').slice(0, 600);
    } catch (e) { out = 'Indisponible pour le moment. Relis la règle de la leçon : ' + V.byId[S.qid]?.rule; }
    if (vx.ses?.q === q) { vx.ses.xp = out; render(); vx.announce(out); }
  };
  ONKEY.unshift((e, tab) => { if (tab !== 'voie' || !au || vx.ses?.mode !== 'audio' || e.target.closest('button')) return; if (e.key === ' ') { e.preventDefault(); ACT.vauplay(); return true; } if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { ACT.vaumove({ dataset: { d: e.key === 'ArrowRight' ? 1 : -1 } }); return true; } });
})();

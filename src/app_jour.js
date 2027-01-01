// Séance du jour (tout s'enchaîne, mélangé), « Décliner ce coup », onglets de l'accueil, appareils réunis.
(function () {
  const X = window.__S52, V = window.Voie, L = window.Lire, D = window.Declin, F = window.Fusion, vx = X.vx, PA = X.parties;
  const { esc, fr, ACT, render, today, state, Store } = X, { plur } = vx, st = vx.st;

  // ================= Séance du jour =================
  // Temps moyen par question, en secondes ; corrigé par ton propre rythme (s.jour.r).
  const T = { rappels: 11, skill: 16, flash: 5, habits: 7, main: 70 };
  const PLAN = { 5: [['rappels', 5], ['skill', 8], ['flash', 8], ['main', 1]], 10: [['rappels', 8], ['skill', 12], ['flash', 12], ['main', 2]], 20: [['rappels', 12], ['skill', 14], ['flash', 12], ['main', 2], ['skill', 14], ['habits', 10], ['main', 3]] };
  const NAME = { rappels: 'Rappels', skill: 'Ta compétence', flash: 'Motifs éclair', habits: 'Habitudes de jeu', main: 'Dans le coup' };
  const J = () => { const s = st(); return (s.jour = s.jour || { d: '', min: 10, r: 1, n: 0 }); };
  const dues = (s, t = today()) => Math.min(6, V.dueErr(s, t).length) + Math.min(5, V.dueSkills(s, t).length) * 2;
  const ready = (s) => s.permis[s.goal] || (V.done(s, 'valeur') && V.done(s, 'payer')); // avant, une main entière demande trop d'un coup
  const nm = (k) => { const s = st(), id = V.nextSkill(s); return k === 'skill' ? (id ? V.byId[id].t : '') : k === 'main' && PA.todo().length ? 'Tes mains à rejouer' : NAME[k]; };
  function plan(min) {
    const s = st(), f = Math.max(0.5, Math.min(1.8, 1 / (J().r || 1))), out = []; let due = dues(s);
    for (const [k, n0] of PLAN[min]) { let n = Math.max(1, Math.round(n0 * (k === 'main' ? 1 : f))); if (k === 'rappels') { if (!due) continue; n = Math.min(n, due); } if (k === 'skill' && !V.nextSkill(s)) { out.push({ k: 'habits', n: 8 }); continue; } if (k === 'main' && !ready(s) && !PA.todo().length) continue; if (k === 'skill' && V.byId[V.nextSkill(s)].kind === 'radar') n = 2; if (['flash', 'habits'].includes(k) && !V.done(s, 'mains') && s.start === 'zero') continue; out.push({ k, n }); }
    return out.filter((x, i) => !i || x.k !== out[i - 1].k);
  }
  const tally = () => { const h = (st().hist || {})[today()] || { n: 0, ok: 0 }; return { n: h.n, ok: h.ok }; };
  const OPEN = {
    rappels: (n) => { ACT.vrecall(); vx.ses.list = vx.ses.list.slice(0, n); },
    skill: (n) => { ACT.vgo(); vx.ses.cap = n; vx.ses.c = 0; },
    flash: (n) => { vx.ses = { mode: 'flash', p: 'cartes' }; ACT.lflashgo(n); }, habits: (n) => { vx.ses = { mode: 'flash', p: 'habits' }; ACT.lflashgo(n); },
    main: (n) => { const q = PA.todo().slice(0, n); if (q.length) return ACT.prev(null, q); ACT.lcoupgo(n); },
  };
  let on = false; // séance à l'écran : en mémoire seulement, un rechargement la met en pause
  const solved = () => { const s = st(); return [...Object.entries(s.k).filter(([, k]) => k.m).map(([id]) => 'k' + id), ...Object.entries(s.motifs || {}).filter(([, k]) => k.m).map(([id]) => 'm' + id)]; };
  ACT.jgo = () => { const j = J(); if (j.cur?.d === today() && j.cur.i < j.cur.S.length) { j.cur.at = Date.now(); return step(); } j.cur = { d: today(), S: plan(j.min), i: 0, at: Date.now(), sec: 0, t0: tally(), had: solved() }; vx.save(); step(); };
  function step() {
    const C = J().cur; for (; C.i < C.S.length; C.i++) { const x = C.S[C.i]; if (x.k === 'rappels' && !dues(st())) continue; if (x.k === 'skill' && !V.nextSkill(st())) continue; vx.save(); OPEN[x.k](x.n); on = true; if (X.getTab() !== 'voie') X.go('voie'); vx.show(); return; }
    finish();
  }
  const clockIn = (C) => { C.sec += Math.min(1500, (Date.now() - C.at) / 1000); C.at = Date.now(); };
  function finish() {
    const j = J(), C = j.cur, a = tally(), n = a.n - C.t0.n, ok = a.ok - C.t0.ok; clockIn(C); const exp = C.S.reduce((z, x) => z + x.n * T[x.k], 0), r = C.sec / Math.max(30, exp); if (n >= 10 && r > 0.15 && r < 5) j.r = +(0.6 * (j.r || 1) + 0.4 * r).toFixed(2);
    const was = new Set(C.had), neu = solved().filter((x) => !was.has(x)); j.d = today(); j.n++; j.last = { n, ok, sec: Math.round(C.sec), neu }; j.cur = null; on = false; vx.save(); vx.ses = { mode: 'jour', phase: 'end', out: j.last }; if (X.getTab() !== 'voie') X.go('voie'); vx.show();
  }
  ACT.jnext = () => { const C = J().cur; if (!C) return ACT.vclose(); clockIn(C); C.i++; step(); };
  ACT.jmin = (t) => { const j = J(); j.min = +t.dataset.v; vx.save(); render(); document.querySelector(`[data-act=jmin][data-v="${t.dataset.v}"]`)?.focus({ preventScroll: true }); };
  ACT.jmore = () => { const j = J(); j.cur = null; vx.save(); ACT.jgo(); };
  const close0 = ACT.vclose; ACT.vclose = (t) => { const C = J().cur; if (on && C) { clockIn(C); vx.save(); } on = false; return close0(t); };
  const running = () => { const C = J().cur; return on && C?.d === today() ? C : null; };
  // Chaque écran de la séance : une barre par étape, et une seule sortie à la fin de chacune.
  vx.wrap = (h, S) => {
    const C = running(); if (!C || S.mode === 'jour' || S.src?.stash) return h; const x = C.S[C.i]; if (!x) return h; const nx = C.S[C.i + 1], bar = `<div class="jbar"><ol aria-label="Séance du jour">${C.S.map((y, i) => `<li class="${i < C.i ? 'ok' : i === C.i ? 'cur' : ''}"${i === C.i ? ' aria-current="step"' : ''}><span>${esc(y.k === 'skill' ? NAME.skill : NAME[y.k])}</span></li>`).join('')}</ol><button class="btn ghost small" data-act="jnext">Passer</button></div>`;
    if (S.phase === 'end') { const k = h.lastIndexOf('<div class="runact'); if (k > 0) h = h.slice(0, k) + vx.foot(vx.big('jnext', nx ? `Suite : ${esc(nm(nx.k) || NAME[nx.k])}` : 'Voir le bilan')); return bar.replace(/<button.*<\/button>/, '') + h; } return bar + h;
  };
  vx.VIEW.jour = (S) => {
    const o = S.out, s = st(), m = Math.max(1, Math.round(o.sec / 60)), dem = dues(s, V.day(today(), 1)), K = o.neu.filter((x) => x[0] === 'k').map((x) => V.byId[x.slice(1)]?.t), M = o.neu.filter((x) => x[0] === 'm').map((x) => L.byId(x.slice(1))?.n).filter(Boolean);
    return `${vx.top(1, 'Séance faite')}<section class="runbody lesson"><h1 class="runq" tabindex="-1">${o.n ? `${plur(o.ok, 'réponse juste', 'réponses justes')} sur ${o.n}` : 'Séance faite'}</h1><p class="vrule">${m} minute${m > 1 ? 's' : ''}.${o.n ? ` ${Math.round((o.ok / o.n) * 100)} % de réussite${o.ok / o.n > 0.92 ? ' : la prochaine séance peut être plus dure, avance sur le chemin.' : o.ok / o.n < 0.6 ? ' : c\'est difficile, et c\'est là qu\'on apprend le plus.' : '.'}` : ''}</p>${K.length || M.length ? `<h2>Acquis aujourd'hui</h2><ul class="vpts">${[...K, ...M].slice(0, 8).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}<h2>Demain</h2><p>${dem ? `${plur(dem, 'rappel')} environ, puis la suite. Revenir demain compte plus que continuer ce soir.` : 'La suite du chemin. Revenir demain compte plus que continuer ce soir.'}</p></section>${vx.foot(`<div class="row vtwo"><button class="btn xl" data-act="jmore">Encore ${J().min} minutes</button>${vx.big('vclose', 'Terminer')}</div>`)}`;
  };

  // ================= Accueil =================
  const list = (A) => (A.length < 2 ? A.join('') : A.slice(0, -1).join(', ') + ' et ' + A[A.length - 1]);
  vx.hero = (s, N) => {
    on = false;
    if (['vexam', 'vsheet', 'vgoalgo'].includes(N.act)) return null; const j = J(), C = j.cur?.d === today() ? j.cur : null, done = j.d === today() && !C, P = C ? C.S.slice(C.i) : plan(j.min); if (!P.length) return null;
    const say = (x) => (x.k === 'rappels' ? plur(x.n, 'rappel') : x.k === 'skill' ? `« ${esc(nm('skill'))} »` : x.k === 'flash' ? 'motifs éclair' : x.k === 'habits' ? 'habitudes de jeu' : PA.todo().length ? plur(Math.min(x.n, PA.todo().length), 'main à toi à rejouer', 'mains à toi à rejouer') : plur(x.n, 'main à lire', 'mains à lire')), W = [...new Set(P.map(say))], eta = /minutes?\b|min|h\b/.test(N.t) && N.act === 'vgo' ? N.t : '', re = s.real?.sig?.find((x) => x.id === V.nextSkill(s));
    return `<h1>${C ? 'Ta séance t\'attend' : done ? 'Séance faite' : 'Ta séance du jour'}</h1><p class="lead">${done ? `${j.last ? `${j.last.ok} justes sur ${j.last.n}. ` : ''}Reviens demain : ce qui repose s'ancre mieux. Encore envie\u00a0? Une autre est prête.` : `${C ? 'Il reste : ' : 'Dans l\'ordre : '}${list(W)}.${re ? ' Tes vraies mains montrent une fuite, on commence par elle.' : ''}`}</p>
      ${C ? '' : `<div class="vsegm jmin" role="group" aria-label="Durée">${[5, 10, 20].map((m) => `<button data-act="jmin" data-v="${m}" aria-pressed="${j.min === m}">${m} min</button>`).join('')}</div>`}
      <div class="row vcta">${vx.big('jgo', C ? 'Reprendre' : done ? 'Une autre séance' : 'Commencer', 'id="vmain"')}${done ? '<button class="btn xl ghost" data-act="sgo">Je vais jouer</button>' : !s.permis[s.goal] && V.nextSkill(s) ? '<button class="btn xl ghost" data-act="vexam">Passer le permis directement</button>' : s.permis[s.goal] ? '<button class="btn xl ghost" data-act="vsheet">Fiche de session</button>' : ''}</div>${eta ? `<p class="note">${esc(eta)}.</p>` : ''}`;
  };
  vx.panels = (s) => s.pan || 'chemin';
  ACT.vpan = (t) => { st().pan = t.dataset.v; vx.save(); render(); document.querySelector(`[data-act=vpan][data-v="${t.dataset.v}"]`)?.focus({ preventScroll: true }); };

  // ================= Décliner ce coup =================
  const AC = { fold: 'Coucher', check: 'Parole', call: 'Payer', raise: 'Relancer' }, ORD = ['fold', 'check', 'call', 'raise'], SN = { pre: 'avant le flop', flop: 'au flop', turn: 'au turn', river: 'à la river' };
  const et0 = vx.etsi; vx.etsi = (S) => { if (S.src?.stash) return ''; const e = et0(S); return `<div class="dduo">${e}<p class="ddec"><button class="btn small" data-act="dgo">Décliner : huit autres mains dans ce coup</button></p></div>`; };
  ACT.dgo = () => {
    const S = vx.ses; if (!S || S.mode !== 'coup') return; const z = S.src ? { h: S.G.h, K: S.G.k, f: PA.typeFn } : (() => { const t = D.fromTable(S.t), by = Object.fromEntries(S.t.players.slice(1).map((p) => [p.name, p.profile])); return { ...t, f: (n) => by[n] || 'reg' }; })(); let m = null; try { m = D.make(z.h, z.K, z.f); } catch (e) { /* situation non reconstruite */ }
    const no = (x) => { const b = document.querySelector('.ddec'); if (b) b.textContent = x; vx.announce(x); }; if (!m) return no('Ce coup ne se décline pas : sa situation est trop particulière.'); const b = document.querySelector('[data-act=dgo]'); if (b) { b.disabled = true; b.textContent = 'Je cherche huit mains…'; }
    let g = 0; const look = () => { if (vx.ses !== S) return; m.step(20); if (m.pool.length < 40 && ++g < 150) return setTimeout(look, 4); const Q = m.pick(8); if (Q.length < 4) return no('Trop peu de mains arrivent à ce moment avec cette méthode : rien à décliner ici.'); start(S, m, Q); }; setTimeout(look, 16);
  };
  function start(S0, m, Q) {
    const S = { mode: 'coup', phase: 'play', src: DS, m, Q, N: Q.length, hand: 0, log: [], notes: [], a: null, res: [], fill: {}, from: { cards: (S0.T.hero || []).slice(), street: m.street }, back: S0 }; vx.ses = S; vx.coup.advance(); vx.show();
    const more = () => { if (vx.ses !== S || m.pool.length >= 260 || (S.g = (S.g || 0) + 1) > 400) { S.full = true; return; } m.step(7); setTimeout(more, 24); }; setTimeout(more, 300); // le reste des cas se calcule pendant que tu réponds
  }
  const DS = {
    stash: true,
    next(S) { const x = S.Q[S.hand]; if (!x) { if (!S.full) S.m.step(250); S.rows = S.m.card().filter((r) => r.n >= 6); S.phase = 'end'; return; } S.hand++; S.x = x; S.G = x.G; S.t = x.G.t; S.q = x.q; S.raw = x.q.opts; S.rule = x.q.rule; S.R = x.q.R || { type: 'reg', line: '', words: '' }; S.T = V.snapshot(S.t); S.T.hero.sort((a, b) => b - a); S.say = 'Même coup, mêmes mises : seules tes cartes et le tableau changent.'; S.L = [{ k: 'agir', q: 'Et avec ça ?', opts: x.q.opts.map((o) => o.l.replace(' · ', ', ')), ok: x.q.ok, best: x.q.best, why: x.q.why }]; S.k = 0; S.done = []; },
    then(S) { return `<p class="pthen">${esc((D.POST[S.x.f] || D.PREF[S.x.f] || '').replace(/^./, (c) => c.toUpperCase()))}.</p>`; },
    played(S) { S.res.push(S.q.ok.includes(S.act)); },
    endHTML(S) {
      const R = S.rows, n = S.res.filter(Boolean).length, acts = ORD.filter((a) => R.some((r) => r.ok.includes(a) || S.m.pool.some((x) => x.q.opts.some((o) => o.type === a)))), lab = (a) => (a === 'raise' && S.m.pool[0].G.t.street !== 'pre' && !S.m.pool[0].G.t.legal().toCall ? 'Miser' : AC[a]), ck = S.ck, full = R.every((r) => S.fill[r.f]), right = R.filter((r) => r.ok.includes(S.fill[r.f])).length, back = `<button class="btn xl" data-act="vclose">Terminer</button>${vx.big('dback', 'Reprendre')}`;
      if (R.length < 2) return `${vx.top(1, 'Bilan')}<section class="runbody lesson"><h1 class="runq" tabindex="-1">${n} justes sur ${S.N}</h1><p>Dans ce coup, presque toutes tes mains appartiennent à la même famille : la règle tient en une ligne, celle que tu viens de jouer.</p></section>${vx.foot(`<div class="row vtwo">${back}</div>`)}`;
      return `${vx.top(1, 'La règle')}<section class="runbody lesson"><h1 class="runq" tabindex="-1">${ck ? `${right} familles justes sur ${R.length}` : `${n} justes sur ${S.N}. Et la règle ?`}</h1><p class="vrule">${ck ? 'Cette ligne vaut pour tout le coup, pas seulement pour ta main.' : `Ce coup, ${SN[S.m.street]} : que fais-tu avec chaque famille de mains ?`}</p>
        <ul class="dmap">${R.map((r) => { const f = S.fill[r.f]; return `<li><div class="dfam"><b>${esc(r.t)}</b><span class="cards mini">${r.ex.c.slice().sort((a, b) => b - a).map((c) => X.cardHTML(c, true)).join('')}${r.ex.b.length ? `<i aria-hidden="true">sur</i><span class="sr">, tableau : </span>${r.ex.b.map((c) => X.cardHTML(c, true)).join('')}` : ''}</span></div><div class="dact" role="group" aria-label="${esc(r.t)}">${acts.map((a) => `<button data-act="dfill" data-f="${r.f}" data-v="${a}" aria-pressed="${f === a}" ${ck ? 'disabled' : ''} class="${ck ? (r.ok.includes(a) ? 'ok' : f === a ? 'ko' : 'dim') : ''}">${lab(a)}${ck ? `<small>${Math.round((r.sh[a] || 0) * 100)} %</small>` : ''}</button>`).join('')}</div></li>`; }).join('')}</ul>
        ${ck ? `<p class="note">Pourcentage : part des mains de la famille où ce choix est juste, sur ${S.m.pool.length} mains tirées qui arrivent à ce moment avec la méthode. Plusieurs choix peuvent être justes. Le tableau change d'une main à l'autre : c'est une règle de départ, pas une certitude.</p>` : ''}</section>${vx.foot(ck ? `<div class="row vtwo">${back}</div>` : vx.big('dcheck', full ? 'Vérifier' : 'Montrer la règle'))}`;
    },
  };
  ACT.dfill = (t) => { const S = vx.ses; if (!S?.fill || S.ck) return; S.fill[t.dataset.f] = t.dataset.v; render(); document.querySelector(`[data-act=dfill][data-f="${t.dataset.f}"][data-v="${t.dataset.v}"]`)?.focus({ preventScroll: true }); };
  ACT.dcheck = () => { const S = vx.ses; if (!S?.fill) return; S.ck = true; vx.show(); };
  ACT.dback = () => { const B = vx.ses?.back; if (!B) return ACT.vclose(); vx.ses = B; vx.show(); };

  // ================= Appareils réunis =================
  let fmsg = '', devO = false; document.addEventListener('toggle', (e) => { if (e.target.id === 'vdev') devO = e.target.open; }, true); try { fmsg = sessionStorage.getItem('s52fus') || ''; sessionStorage.removeItem('s52fus'); } catch (e) { /* stockage indisponible */ }
  X.dumpAll = () => { const all = {}; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith('sigma52.')) all[k] = localStorage.getItem(k); } } catch (e) { /* stockage indisponible */ } for (const k of Object.keys(state)) all['sigma52.' + k] = JSON.stringify(state[k]); return { app: 'SIGMA 52', version: 10, date: new Date().toISOString(), data: all }; };
  // Réunit la sauvegarde d'un autre appareil avec celle-ci. Renvoie ce qui a été ajouté.
  X.fuse = (json) => {
    const me = X.dumpAll(), out = F.dumps(me, typeof json === 'string' ? JSON.parse(json) : json), g = F.gain(me, out); for (const [k, v] of Object.entries(out.data)) { try { localStorage.setItem(k, v); } catch (e) { throw new Error('Plus de place sur cet appareil : la fusion n\'est pas complète.'); } }
    for (const k of Object.keys(state)) { const v = out.data['sigma52.' + k]; if (!v) continue; Object.keys(state[k]).forEach((x) => delete state[k][x]); Object.assign(state[k], JSON.parse(v)); Store.save(k); }
    PA.reload(); X.seance.reload(); return g;
  };
  const said = (g) => (g.length ? `Réunis. En plus ici : ${list(g)}.` : 'Réunis : cet appareil avait déjà tout.');
  X.fuseFile = (txt) => { let m; try { m = said(X.fuse(txt)); try { sessionStorage.setItem('s52fus', m); } catch (e) { /* ignoré */ } setTimeout(() => location.reload(), Store.mode === 'db' ? 2200 : 900); } catch (e) { m = e instanceof SyntaxError ? 'Ce fichier n\'est pas une sauvegarde SIGMA 52.' : e.message; } fmsg = m; if (X.getTab() === 'jour') render(); vx.announce(m); return m; };
  ACT.fsend = async () => {
    const d = JSON.stringify(X.dumpAll()), name = `sigma52-sauvegarde-${today()}.json`; if (/Mobi|iPhone|iPad|Android/.test(navigator.userAgent) && navigator.canShare) { try { const f = new File([d], name, { type: 'application/json' }); if (navigator.canShare({ files: [f] })) { await navigator.share({ files: [f] }); return; } } catch (e) { if (e.name === 'AbortError') return; } } return ACT.dataexp();
  };
  vx.dev = () => `<details class="vterr" id="vdev"${devO || fmsg ? ' open' : ''}><summary>Tes appareils</summary><div class="fdev"><p>${Store.mode === 'db' ? 'La version en ligne suit ton compte, sauf tes mains rejouées, qui restent sur chaque appareil.' : 'Ta progression est sur cet appareil.'} Pour tout réunir : envoie le fichier depuis l'un, ouvre-le sur l'autre. Rien n'est écrasé, rien n'est compté deux fois.</p><div class="row"><button class="btn" data-act="fsend">Envoyer vers un autre appareil</button><label class="btn">Réunir avec un fichier reçu<input type="file" accept=".json,application/json" data-fus hidden></label></div>${fmsg ? `<p role="status"><b>${esc(fmsg)}</b></p>` : ''}</div></details>`;
  // Un fichier déposé n'importe où : mains ou sauvegarde, l'application reconnaît.
  X.openFiles = async (L0) => { const H = [], B = []; for (const f of L0) { if (/\.json$/i.test(f.name)) B.push(f); else if (/\.(txt|zip)$/i.test(f.name)) H.push(f); } if (B.length) return X.fuseFile(await B[0].text()); if (H.length) return X.readHands(H); const m = 'Dépose un historique (.txt ou .zip) ou une sauvegarde SIGMA 52 (.json).'; fmsg = m; if (X.getTab() === 'jour') render(); vx.announce(m); };
  document.addEventListener('change', async (e) => { const t = e.target; if (t.matches?.('[data-fus]') && t.files?.[0]) X.fuseFile(await t.files[0].text()); });
  const files = (e) => [...(e.dataTransfer?.types || [])].includes('Files'); let depth = 0; const zone = (on) => document.body.classList.toggle('fdrop', on);
  addEventListener('dragenter', (e) => { if (files(e)) { depth++; zone(true); } }); addEventListener('dragleave', (e) => { if (files(e) && --depth <= 0) { depth = 0; zone(false); } });
  addEventListener('dragover', (e) => { if (files(e)) e.preventDefault(); }); addEventListener('drop', (e) => { if (!files(e)) return; e.preventDefault(); depth = 0; zone(false); if (e.dataTransfer.files.length) X.openFiles([...e.dataTransfer.files]); });
})();

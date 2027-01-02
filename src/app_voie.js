// Voie rapide : l'accueil à une seule action, et l'écran d'entraînement plein cadre (leçon d'une minute → décisions → rappels → permis de jouer).
// La logique (compétences, exercices, maîtrise, permis) est dans voie.js ; ici, uniquement l'interface.
(function () {
  const X = window.__S52, V = window.Voie, PB = window.Playbook, PF = window.PushFold, FR = window.FishRadar, PD = window.PlaybookData, E = window.Engine;
  const { $, esc, fr, eur, state, Store, render, go, cardHTML, VIEWS, AFTER, ACT, ONKEY, ONINPUT, today, TABS } = X;
  TABS.push(['voie', 'Voie rapide']);
  const DEFV = V.fresh(); const st = () => { const s = state.voie; for (const k in DEFV) if (s[k] === undefined) s[k] = JSON.parse(JSON.stringify(DEFV[k])); return s; };
  const save = () => Store.save('voie');
  const plur = (n, a, b) => `${n} ${n > 1 ? b || a + 's' : a}`;
  const dur = (s) => { const m = Math.max(5, Math.round(s / 60 / 5) * 5); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ' ' + String(m % 60).padStart(2, '0') : ''}`; };
  const cost = (id) => PD?.cost?.[id];
  const rank = (id) => { const L = (PD?.path || []).filter((k) => cost(k)).sort((a, b) => cost(b).g - cost(a).g), i = L.indexOf(id); return i < 0 ? '' : i === 0 ? 'L\'erreur la plus chère' : `${i + 1}e erreur la plus chère`; };
  const ICO = { x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>', ok: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>', go: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>' };

  // ================= Table =================
  // Table ovale vue de ta place : tu es en bas, la parole tourne dans le sens des aiguilles d'une montre.
  function tableHTML(T) {
    const n = T.seats.length, at = (i, rx, ry) => { const a = Math.PI / 2 + (i * 2 * Math.PI) / n; return `left:${(50 + rx * Math.cos(a)).toFixed(1)}%;top:${(50 + ry * Math.sin(a)).toFixed(1)}%`; };
    const seats = T.seats.map((s, i) => `<div class="vs ${s.in ? '' : 'out'} ${i ? (s.tag ? 'anon' : s.type) : 'me'}" style="${at(i, n > 6 ? 41 : 39, 40)}">${i ? `<b>${esc(s.pos)}</b><span>${!s.in ? 'couché' : s.tag ? esc(s.tag) : esc(V.SHORT[s.type])}</span>` : `<b>Toi</b><span>${esc(s.pos)}</span>`}<small>${fr(s.stack, s.stack % 1 ? 1 : 0)}</small>${s.bet > 0 ? `<i class="vb">${fr(s.bet, s.bet % 1 ? 1 : 0)}</i>` : ''}${i === T.button ? '<i class="vd">D</i>' : ''}</div>`).join('');
    return `<div class="vt" aria-hidden="true"><div class="vfelt"></div>${seats}
      <div class="vmid">${T.board.length ? `<div class="cards">${T.board.map((c) => cardHTML(c, true)).join('')}</div>` : ''}<span class="vpot">Pot ${esc(V.bbs(T.pot))}</span></div></div>`;
  }
  const say = (cs) => cs.map(X.cardName).join(', ');
  function tableSR(T) { return `<p class="sr">Tu es ${T.pos}, avec ${say(T.hero)}. ${T.board.length ? `Tableau : ${say(T.board)}. ` : ''}Pot de ${V.bbs(T.pot)}. ${T.seats.slice(1).filter((s) => s.in).map((s) => `${s.pos}, ${s.tag || V.SHORT[s.type]}, ${V.bbs(s.stack)}`).join(' ; ')}.</p>`; }
  const storyHTML = (S) => (S.length ? `<ol class="vh">${S.map(([a, b], i) => `<li class="${i === S.length - 1 ? 'now' : ''}"><b>${a}</b> ${esc(b)}</li>`).join('')}</ol>` : '<ol class="vh"><li class="now"><b>Avant le flop</b> Tu parles en premier.</li></ol>');

  // ================= Grilles =================
  const mem = {};
  function openGrid() {
    if (mem.g) return mem.g; const S = Object.fromEntries(Object.entries(PB.OPEN).map(([k, v]) => [k, E.parseRange(v)])), c = [];
    for (let i = 0; i < 13; i++) for (let j = 0; j < 13; j++) { const h = E.handName(i, j), z = S.E.has(h) ? 'E' : S.M.has(h) ? 'M' : S.L.has(h) ? 'L' : ''; c.push(`<span class="${z ? 'z' + z : ''}">${h}</span>`); }
    return (mem.g = `<figure class="vgrid"><div role="img" aria-label="Grille de départ. Partout : ${esc(PB.OPEN.E)}. En plus au cutoff : jusqu'à ${esc(PB.OPEN.M)}. Bouton et petite blinde : ${esc(PB.OPEN.L)}.">${c.join('')}</div><figcaption><i class="zE"></i>Partout <i class="zM"></i>+ cutoff <i class="zL"></i>+ bouton et petite blinde</figcaption></figure><p class="note">« s » : même couleur. « o » : couleurs différentes. Tout le reste se couche.</p>`);
  }
  function pushGrid() {
    const K = [[5, '1re parole (6 joueurs)'], [3, 'Cutoff'], [2, 'Bouton'], [1, 'Petite blinde']], S = [15, 10, 6];
    return `<div class="tw" tabindex="0" role="region" aria-label="Part des mains à pousser"><table class="t vpush"><thead><tr><th scope="col">Ta place</th>${S.map((s) => `<th scope="col" class="n">${s} bb</th>`).join('')}</tr></thead><tbody>${K.map(([k, l]) => `<tr><th scope="row">${l}</th>${S.map((s) => { const p = PF.pct(PF.get(s, k, 1).push); return `<td class="n" style="--p:${Math.round(p * 100)}%">${Math.round(p * 100)} %</td>`; }).join('')}</tr>`).join('')}</tbody></table></div><p class="note">Part des mains à pousser, avec un ante de 1 bb.</p>`;
  }

  // ================= Séance =================
  // ses : { mode: path | skill | recall | exam | radar | proof | sheet, id, phase: lesson | q | end, q, a, … }
  let ses = null, tq = 0, ready = null; // ready : question suivante préparée pendant que tu lis la correction
  const announce = (t) => { const e = $('#sr'); if (e) { e.textContent = ''; setTimeout(() => (e.textContent = t), 30); } };
  const focusQ = () => { const e = $('.runq'); if (e) e.focus({ preventScroll: true }); };
  function open(s) { ses = s; ready = null; go('voie'); focusQ(); }
  function show() { render(); window.scrollTo(0, 0); focusQ(); }
  function startSkill(id, banner) { const k = st().k[id]; ses = { mode: ses?.mode === 'skill' ? 'skill' : 'path', id, phase: 'lesson', banner, bad: 0 }; if (k && k.n && !k.m) ses.again = true; }
  function draw(id) {
    if (V.byId[id].kind === 'radar') return radarNew();
    if (ready && ready.id === id && ready.q) { const q = ready.q; ready = null; return q; }
    const s = st(), seen = s.seen[id] || []; let q = null; for (let i = 0; i < 6 && !q; i++) q = V.draw(id, s, { seen });
    if (q && q.qi !== undefined && V.QUIZ[id]) { s.seen[id] = seen.concat(q.qi).slice(-(V.QUIZ[id].length - 2)); } return q;
  }
  const prep = (id) => { ready = null; if (['table', 'gen'].includes(V.byId[id]?.kind)) setTimeout(() => { if (ses && !ready) { try { ready = { id, q: V.draw(id, st()) }; } catch (e) { /* on générera à la demande */ } } }, 60); };
  function ask(id, extra) { ses = { ...ses, xp: '', phase: 'q', a: null, qid: id, q: null, ...extra }; ses.q = extra?.q || draw(id); tq = Date.now(); }
  // Question suivante : une fois sur cinq, une compétence déjà validée revient (l'alternance ancre mieux que le bloc).
  function nextQ() {
    const s = st();
    if (ses.mode === 'sess') { const q = V.step(ses.S); if (!q) { ses.phase = ses.S.names ? 'end' : 'who'; return; } return ask(q.skill, { q }); }
    if (ses.mode === 'blitz') { if (Date.now() >= ses.t1 || ses.bad3 >= 3) return endBlitz(); return ask(ses.pool[(Math.random() * ses.pool.length) | 0], { q: null }); }
    if (ses.mode === 'exam') { if (ses.i >= ses.plan.length) return endExam(); return ask(ses.plan[ses.i], { q: null }); }
    if (ses.mode === 'recall') { if (ses.i >= ses.list.length) { ses.phase = 'end'; return; } const it = ses.list[ses.i]; return ask(it.id, { q: it.q || null, err: !!it.q, last: it.last }); }
    if (V.done(s, ses.id)) return advance();
    if (ses.cap && (ses.c || 0) >= ses.cap) { ses.phase = 'end'; ses.part = true; return; } // séance du jour : on s'arrête à l'heure, la suite demain
    if (ses.bad >= 3) { ses.bad = 0; ses.phase = 'lesson'; ses.again = true; return; }
    const old = Object.keys(s.k).filter((id) => s.k[id].m && id !== ses.id && ['table', 'gen'].includes(V.byId[id]?.kind));
    ses.c = (ses.c || 0) + 1; if (old.length && ses.c % 5 === 0) return ask(old[(Math.random() * old.length) | 0], { mix: true });
    ask(ses.id, { mix: false });
  }
  function advance() {
    const s = st(), was = V.byId[ses.id].t; if (ses.mode === 'skill' || ses.cap) { ses.phase = 'end'; return; }
    const id = V.nextSkill(s); if (id) startSkill(id, was); else { ses = { mode: 'exam', phase: 'intro', goal: s.goal, banner: was }; }
  }
  function endExam() { const s = st(); s.tries[ses.goal] = (s.tries[ses.goal] || 0) + 1; ses.out = V.examEnd(s, ses.goal, ses.res, today()); ses.phase = 'end'; save(); if (ses.out.pass) X.award?.('module', null, true); }
  function answer(k) {
    if (!ses || ses.phase !== 'q' || ses.a !== null || !ses.q) return; const q = ses.q, s = st(), id = ses.qid; ses.a = k;
    s.t.n++; s.t.s += Math.min(90, (Date.now() - tq) / 1000); if (s.t.n > 60) { s.t.s *= 40 / s.t.n; s.t.n = 40; }
    if (ses.mode === 'exam') {
      ses.res.push({ id, ok: q.ok.includes(k), grave: V.grave(q, k), q, k }); ses.i++; if (!q.ok.includes(k)) { s.err.push({ q, id, iv: 0, due: V.day(today(), 1) }); if (s.err.length > 60) s.err.shift(); }
      save(); nextQ(); show(); if (ses.phase === 'q') prep(ses.plan[ses.i + 1]); return;
    }
    const hit = q.ok.includes(k); s.tot = (s.tot || 0) + 1; s.hist = s.hist || {}; const hd = (s.hist[today()] = s.hist[today()] || { n: 0, ok: 0 }); hd.n++; if (hit) hd.ok++; for (const d of Object.keys(s.hist).sort().slice(0, -60)) delete s.hist[d]; V.note(s, q, hit);
    if (ses.mode === 'blitz') { ses.n = (ses.n || 0) + 1; if (hit) ses.good = (ses.good || 0) + 1; else { ses.bad3 = (ses.bad3 || 0) + 1; ses.res.push({ q, k }); } V.record(s, id, q, k, today()); flash(hit, q); save(); nextQ(); show(); if (ses?.phase === 'q') tq = Date.now(); return; }
    if (ses.mode === 'sess') { V.play(ses.S, q, k); if (V.byId[id]) V.record(s, id, q, k, today()); save(); if (hit) { flash(true, q); nextQ(); show(); return; } ses.r = { ok: false }; render(); announce('Non. ' + q.opts[q.best].l + '. ' + q.why); $('[data-act=vnext]')?.focus({ preventScroll: true }); return; }
    const r = V.record(s, id, q, k, today(), { recall: ses.mode === 'recall' && !ses.err, last: ses.last, err: ses.err }); ses.r = r; if (ses.mode === 'recall') { ses.i++; ses.good = (ses.good || 0) + (r.ok ? 1 : 0); }
    ses.bad = r.ok || ses.mix ? 0 : (ses.bad || 0) + 1; X.logDay?.('spot', { ok: r.ok }); save(); render();
    announce(`${r.ok ? 'Juste.' : 'Non. La bonne réponse : ' + q.opts[q.best].l + '.'} ${q.why}`); $('[data-act=vnext]')?.focus({ preventScroll: true });
    if (ses.mode !== 'recall') prep(ses.id);
  }

  let flashT = null; function flash(ok, q) { flashT = { ok, t: ok ? 'Juste' : `Non : ${q.opts[q.best].l}`, at: Date.now() }; announce(flashT.t); }
  const flashHTML = () => (flashT && Date.now() - flashT.at < 1500 ? `<p class="vflash ${flashT.ok ? 'good' : 'bad'}">${esc(flashT.t)}</p>` : '');
  X.vx = { get ses() { return ses; }, set ses(v) { ses = v; }, open, show, nextQ, st, save, announce, tableHTML: (T) => tableHTML(T), sr: (T) => tableSR(T), top: (p, l) => top(p, l), foot: (h, c) => foot(h, c), big: (a, l, e) => big(a, l, e), openGrid: () => openGrid(), pushGrid: () => pushGrid(), lineOf: (q) => lineOf(q), plur, dur, VIEW: {} };
  function endBlitz() { const s = st(); clearInterval(ses.iv); ses.phase = 'end'; const g = ses.good || 0; ses.rec = g > (s.blitz || 0); if (ses.rec) s.blitz = g; save(); }

  // ================= Radar à fish =================
  function radarNew() { const r = Math.random, L = FR.lineup(r); return { kind: 'radar', sid: 'radar', L, t: new window.TableSim.Table({ lineup: L, random: r, sb: 0.5, bb: 1, stack: 100 }), st: L.map(() => FR.start()), log: L.map(() => []), h: 0, cnt: L.map(() => ({ play: 0, limp: 0, raise: 0, pay: 0, junk: 0 })), opts: L.map((_, i) => ({ l: 'Joueur ' + 'ABCDE'[i] })), ok: L.map((x, i) => (x === 'station' ? i : -1)).filter((i) => i >= 0), why: '', step: 0 }; }
  function radarHand(q) {
    const S = FR.playHand(q.t, ['regf', ...q.L].map((x, i) => (i ? x : null)), Math.random); q.h++;
    q.L.forEach((_, i) => { const s = S[i + 1], c = q.cnt[i]; q.log[i] = s; FR.update(q.st[i], s); if (s.some((x) => ['pre:limp', 'pre:call', 'pre:open', 'pre:3bet'].includes(x))) c.play++; if (s.includes('pre:limp')) c.limp++; if (s.includes('pre:open') || s.includes('pre:3bet')) c.raise++; c.pay += s.filter((x) => x === 'bet:call').length; if (s.includes('show:junk')) c.junk++; });
  }
  const pf = (q) => q.st.map((s) => FR.post(s).station);
  function radarHTML(q) {
    const over = ses.a !== null, P = over ? pf(q) : null;
    const rows = q.L.map((ty, i) => { const c = q.cnt[i], s = q.log[i].filter((x) => x !== 'free:check' && x !== 'pre:check'), hit = over && q.ok.includes(i);
      return `<button class="vr ${over ? (hit ? 'ok' : ses.a === i ? 'ko' : 'dim') : ''}" data-act="vradar" data-i="${i}" ${over || !q.h ? 'disabled' : ''}><b class="vra">${'ABCDE'[i]}</b><span class="vrt">${over ? `<strong>${FR.LABEL[ty]}</strong><span class="note">Fish à ${Math.round(P[i] * 100)} % d'après ses actions</span>` : `<strong>${s.length ? esc(s.map((x) => FR.SIGN[x]).join(', ')) : 'En attente'}</strong>`}<span class="vrc"><i>joue <b>${c.play}/${q.h}</b></i><i>limpe <b>${c.limp}</b></i><i>relance <b>${c.raise}</b></i><i>paie après le flop <b>${c.pay}</b></i>${c.junk ? `<i>mains bizarres <b>${c.junk}</b></i>` : ''}</span></span></button>`; }).join('');
    return `<h1 class="runq" tabindex="-1">${over ? (ses.r?.ok ? `Trouvé en ${plur(q.h, 'main')}` : 'Ce n\'était pas lui') : 'Qui est le fish ?'}</h1>${over ? '' : `<p class="lead">${q.h ? `Main ${q.h}. Désigne-le dès que tu es sûr : plus tôt, mieux c'est.` : 'Tu observes la table. Fais défiler les mains, puis touche le joueur.'}</p>`}<div class="vradar">${rows}</div>`;
  }
  function radarWhy(q) { const f = q.ok[0], c = q.cnt[f]; return `Le joueur ${'ABCDE'[f]} a joué ${c.play} main${c.play > 1 ? 's' : ''} sur ${q.h}${c.limp ? `, limpé ${c.limp} fois` : ''} et payé ${c.pay} fois après le flop. Assieds-toi à sa gauche, isole ses limps, mise gros avec tes bonnes mains, ne le bluffe jamais.`; }
  ACT.vhand = () => { if (ses?.q?.kind !== 'radar' || ses.a !== null) return; radarHand(ses.q); render(); announce(ses.q.L.map((_, i) => 'Joueur ' + 'ABCDE'[i] + ' : ' + (ses.q.log[i].map((x) => FR.SIGN[x]).join(', '))).join('. ')); };
  ACT.vradar = (t) => { const q = ses?.q; if (!q || q.kind !== 'radar' || !q.h) return; q.best = q.ok[0]; q.why = radarWhy(q); const s = st(); if (q.ok.includes(+t.dataset.i) && (!s.radar || q.h < s.radar)) s.radar = q.h; answer(+t.dataset.i); };

  // ================= Écrans =================
  const top = (p, label) => `<div class="runtop"><button class="icb" data-act="vclose" aria-label="Fermer et revenir à l'accueil">${ICO.x}</button><div class="runbar" role="progressbar" aria-label="${esc(label)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(p * 100)}"><i style="width:${Math.round(p * 100)}%"></i></div><span class="runt">${esc(label)}</span></div>`;
  const foot = (h, c = '') => `<div class="runact ${c}"><div>${h}</div></div>`;
  const big = (act, l, extra = '') => `<button class="btn primary xl" data-act="${act}" ${extra}>${l}</button>`;
  function progress() { const s = st(), P = V.pathOf(s.goal, s), d = P.filter((id) => V.done(s, id)).length; return { P, d, f: d / P.length }; }
  function skillBar(id) { const s = st(), k = s.k[id], g = progress(); if (ses.mode === 'skill' || ses.mode === 'recall') return top(k ? (k.m ? 1 : Math.min(0.96, k.p)) : 0, V.byId[id].t); const inside = k && !k.m ? Math.min(0.95, Math.max(0, (k.p - 0.2) / 0.75) * 0.6 + Math.min(1, k.n / V.minOf(V.byId[id], s.start)) * 0.35) : 0; return top((g.d + inside) / g.P.length, `${Math.min(g.d + 1, g.P.length)} sur ${g.P.length}`); }
  function lessonHTML() {
    const s = V.byId[ses.id], c = cost(ses.id), why = st().real?.sig?.find((x) => x.id === ses.id);
    return `${skillBar(ses.id)}<section class="runbody lesson">${ses.banner ? `<p class="vok">${ICO.ok} Validé : ${esc(ses.banner)}</p>` : ''}
      <h1 class="runq" tabindex="-1">${esc(s.t)}</h1><p class="vrule">${esc(s.rule)}</p>
      ${why ? `<p class="vwhy">Rouvert d'après tes vraies mains : ${esc(why.why)}.</p>` : ''}
      ${s.ex ? `<div class="vex"><div class="row"><div class="cards">${E.parseCards(s.ex.cards).map((x) => cardHTML(x)).join('')}</div><div class="cards">${E.parseCards(s.ex.board).map((x) => cardHTML(x, true)).join('')}</div></div><p>${esc(s.ex.txt)}</p></div>` : ''}
      ${s.grid ? openGrid() : s.push ? pushGrid() : ''}<ul class="vpts">${s.pts.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>
      ${c ? `<p class="vcost"><b>${c.txt}</b> ${esc(c.lab)}</p>` : ''}</section>${foot(big('vdrill', ses.again ? 'Reprendre' : 'À toi de jouer'))}`;
  }
  const optHTML = (q) => { const over = ses.a !== null && ses.mode !== 'exam'; return `<div class="vopts n${q.opts.length}${q.wide ? ' wide' : ''}" role="group" aria-label="Tes choix">${q.opts.map((o, i) => { const [a, ...z] = o.l.split(' · '), b = z.join(' · '); return `<button class="vo ${over ? (q.ok.includes(i) ? 'ok' : i === ses.a ? 'ko' : 'dim') : ''}" data-act="vans" data-i="${i}" ${over ? 'disabled' : ''}><span>${esc(a)}</span>${b ? `<small>${esc(b)}</small>` : ''}${over && q.freq ? `<small class="vf" style="--f:${Math.round(q.freq[i] * 100)}%">${Math.round(q.freq[i] * 100)} %</small>` : ''}</button>`; }).join('')}</div>`; };
  function qHTML() {
    const q = ses.q, id = ses.qid, s = V.byId[id], over = ses.a !== null && ses.mode !== 'exam';
    const bar = ses.mode === 'blitz' ? `${top(Math.max(0, (ses.t1 - Date.now()) / 180000), `${ses.good || 0} justes · ${3 - (ses.bad3 || 0)} vies`)}` : ses.mode === 'sess' ? top(ses.S.h / ses.S.N, `Main ${ses.S.h} sur ${ses.S.N} · ${ses.S.net >= 0 ? '+' : '−'}${fr(Math.abs(ses.S.net), 0)} bb`) : ses.mode === 'exam' ? top(ses.i / ses.plan.length, `${ses.i + 1} sur ${ses.plan.length}`) : ses.mode === 'recall' ? top(Math.min(1, ses.i / ses.list.length), `${Math.min(ses.i + (over ? 0 : 1), ses.list.length)} sur ${ses.list.length}`) : skillBar(ses.id);
    if (!q) return `${bar}<section class="runbody"><h1 class="runq" tabindex="-1">Exercice indisponible</h1><p>Le tirage n'a rien donné.</p></section>${foot(big('vnext', 'Un autre'))}`;
    let body;
    if (q.kind === 'radar') body = radarHTML(q);
    else if (q.kind === 'table') { const T = q.table, z = { UTG: 'début de parole', MP: 'milieu de parole', HJ: 'début de parole', CO: 'cutoff', BTN: 'bouton', SB: 'petite blinde', BB: 'grosse blinde' }[T.pos];
      body = `<div class="vq">${tableHTML(T)}<div class="vside"><h1 class="runq" tabindex="-1">À toi, ${z}</h1><div class="cards vhero">${T.hero.map((c) => cardHTML(c)).join('')}</div>${tableSR(T)}${storyHTML(T.story)}</div></div>`; }
    else body = `<div class="vq1">${q.tag ? `<p class="vtag">${esc(q.tag)}</p>` : ''}<h1 class="runq" tabindex="-1">${esc(q.q)}</h1>${q.cards ? `<div class="cards vhero">${q.cards.map((c) => cardHTML(c)).join('')}</div>` : ''}${q.board ? `<div class="vboard"><span class="note">Tableau</span><div class="cards">${q.board.map((c) => cardHTML(c)).join('')}</div></div>` : ''}${q.hands ? `<div class="vhands">${q.hands.map((h, i) => `<div><span class="note">Joueur ${i + 1}</span><div class="cards">${h.map((c) => cardHTML(c)).join('')}</div></div>`).join('')}</div>` : ''}</div>`;
    const c = ses.r && !ses.r.ok ? q.opts[ses.a]?.note : null;
    const lead = ses.mix ? 'Rappel' : ses.err ? 'Ton erreur, à rejouer' : '';
    const ctx = q.ctx ? `<p class="vtag">${esc(q.ctx)}</p>` : '';
    const act = q.kind === 'radar' && !over ? foot(`<button class="btn primary xl" data-act="vhand">${q.h ? 'Main suivante' : 'Voir la première main'}</button>`)
      : over ? foot(`${q.kind === 'radar' ? '' : optHTML(q)}<div class="vfb"><p><b>${ses.r.ok ? 'Juste.' : 'Non.'}</b> ${c ? esc(c) + ' ' : ''}${esc(q.why)}</p>${q.freq ? '<p class="note">Sous chaque choix : la part du temps où le solveur le joue avec cette main.</p>' : ''}${!ses.r.ok && window.claude?.use ? (ses.xp ? `<p class="vxp">${esc(ses.xp)}</p>` : '<button class="btn ghost vxb" data-act="vexplain">Explique autrement</button>') : ''}${big('vnext', ses.r.just && !ses.mix ? 'Validé, suite' : 'Continuer')}</div>`, ses.r.ok ? 'good' : 'bad') : foot(optHTML(q));
    return `${bar}<section class="runbody">${flashHTML()}${lead ? `<p class="vtag">${lead} · ${esc(s.t)}</p>` : ctx}${body}</section>${act}`;
  }
  const GOAL_T = { cash: 'Permis cash game', tournoi: 'Permis tournoi', live: 'Permis casino et club', expresso: 'Permis Expresso', reg: 'Niveau Régulier', mttpro: 'Niveau Tournoi avancé', expert: 'Niveau Expert' };
  function examIntro() { const x = V.EXAM[ses.goal]; return `${top(1, 'Permis')}<section class="runbody lesson">${ses.banner ? `<p class="vok">${ICO.ok} Validé : ${esc(ses.banner)}</p>` : ''}<h1 class="runq" tabindex="-1">${GOAL_T[ses.goal]}</h1><p class="vrule">${x.n} décisions, sans correction entre les questions.</p><ul class="vpts"><li>${x.need} justes pour réussir.</li><li>Une seule erreur grave permise : beaucoup de jetons avec une main faible, ou une très grosse main couchée.</li><li>Raté ? Tu reprends seulement ce qui a coincé, puis tu repasses.</li></ul></section>${foot(big('vexgo', 'Commencer'))}`; }
  const lineOf = (q) => (q.kind === 'table' ? `${q.table.hero.map((c) => cardHTML(c, true)).join('')} <span class="note">${esc(q.table.pos)}${q.table.board.length ? ' · ' : ''}</span>${q.table.board.map((c) => cardHTML(c, true)).join('')}` : `${(q.cards || []).map((c) => cardHTML(c, true)).join('')} <span class="note">${esc(q.tag || q.q)}</span>`);
  function examEndHTML() {
    const o = ses.out, bad = ses.res.filter((x) => !x.ok);
    return `${top(1, 'Résultat')}<section class="runbody lesson"><h1 class="runq" tabindex="-1">${o.pass ? 'Permis obtenu' : 'Pas encore'}</h1><p class="vrule">${o.good} justes sur ${o.n}${o.gr ? `, ${plur(o.gr, 'erreur grave', 'erreurs graves')}` : ''}.${o.pass ? '' : ` Il en faut ${o.need}, avec une erreur grave au plus.`}</p>
      ${o.pass ? '' : `<p>À reprendre : ${o.weak.slice(0, 3).map((id) => `<b>${esc(V.byId[id].t)}</b>`).join(', ')}.</p>`}
      ${bad.length ? `<details class="vdet"${o.pass ? '' : ' open'}><summary>${plur(bad.length, 'erreur corrigée', 'erreurs corrigées')}</summary><ul class="verr">${bad.map((x) => `<li><div class="cards mini">${lineOf(x.q)}</div><p><s>${esc(x.q.opts[x.k].l)}</s> <b>${esc(x.q.opts[x.q.best].l)}</b>${x.grave ? ' <span class="pill bad">grave</span>' : ''}</p><p class="note">${esc(x.q.why)}</p></li>`).join('')}</ul></details>` : ''}</section>${foot(o.pass ? big('vsheet', 'Préparer ma première session') : big('vgo', 'Reprendre ces points'))}`;
  }
  function endHTML() { const r = ses.mode === 'recall'; if (ses.warm) return `${top(1, 'Échauffement fini')}<section class="runbody lesson"><h1 class="runq" tabindex="-1">${(ses.good || 0) >= 6 ? 'Tu es prêt' : 'Joue petit aujourd\'hui'}</h1><p class="vrule">${ses.good || 0} justes sur ${ses.list.length}.</p>${(ses.good || 0) >= 6 ? '' : '<p>Plusieurs réponses étaient à côté : joue la limite la plus basse, ou repose-toi.</p>'}</section>${foot(big('sready', 'Voir mon plan de session'))}`; if (ses.part) { const k = st().k[ses.id]; return `${top(k?.p || 0, 'À suivre')}<section class="runbody lesson"><h1 class="runq" tabindex="-1">${esc(V.byId[ses.id].t)}</h1><p class="vrule">Encore ${plur(V.left(V.byId[ses.id], k, st().start), 'réponse')} environ avant de la valider. On s'arrête là pour aujourd'hui : ce qui repose s'ancre mieux.</p></section>${foot(big('vafter', 'Continuer'))}`; } return `${top(1, 'Terminé')}<section class="runbody lesson"><h1 class="runq" tabindex="-1">${r ? 'Rappels faits' : 'Compétence solide'}</h1><p class="vrule">${r ? `${ses.good || 0} justes sur ${ses.list.length}.` : esc(V.byId[ses.id].t)}</p><p>${r ? 'Ce que tu réussis revient de plus en plus tard, ce que tu rates revient demain.' : 'Elle reviendra en rappel demain, puis de plus en plus espacée.'}</p></section>${foot(big('vafter', 'Continuer'))}`; }
  // ----- Fiche de session -----
  const NL = [2, 5, 10, 25, 50, 100];
  function sheetHTML() {
    const s = st(), g = ses.goal || s.goal, b = s.bud || 0; let head, rows;
    if (g === 'expresso') { const bi = [0.25, 0.5, 1, 2, 5, 10].filter((x) => x * 100 <= b).pop(); head = b ? (bi ? `Expresso à ${eur(bi)}` : 'Freerolls pour l\'instant') : 'Ton budget Expresso ?'; rows = [['Budget', b ? eur(b) : '—'], ['Mise', bi ? eur(bi) : '—'], ['Séance', '10 parties, une à la fois, puis stop'], ['À savoir', 'Dix défaites de suite arrivent même à un bon joueur']]; }
    else if (g === 'tournoi' || g === 'mttpro') { const bi = Math.floor((b / 100) * 100) / 100; head = b ? (bi >= 0.25 ? `Entrée de ${eur(bi)} au plus` : 'Freerolls pour l\'instant') : 'Ton budget tournois ?'; rows = [['Budget', b ? eur(b) : '—'], ['Entrée maximum', b ? eur(bi) : '—'], ['Par session', '2 ou 3 tournois, pas plus'], ['Format', '6 à 9 joueurs par table, niveaux de 8 minutes ou plus']]; }
    else if (g === 'live') { head = b ? (b >= 200 ? 'Table 1/2, cave de 100 à 200 €' : 'Attends d\'avoir au moins une cave') : 'Combien poses-tu ce soir ?'; rows = [['Tu poses', b ? eur(Math.min(b, 200)) : '—'], ['Arrêt', 'Cette somme perdue : tu rentres'], ['Durée', '3 à 4 heures, heure de départ fixée avant'], ['Réserve conseillée', '20 à 40 caves à côté, soit 4 000 à 8 000 €. Moins que ça : c\'est une sortie, pas un revenu']]; }
    else { const l = NL.filter((x) => x * 40 <= b).pop(); head = b ? (l ? `NL${l}, cave de ${l} €` : 'NL2, avec un arrêt strict') : 'Ton budget poker ?'; const c = l || 2; rows = [['Limite', b ? 'NL' + c : '—'], ['Cave', b ? c + ' € (100 bb)' : '—'], ['Arrêt', b ? `${Math.min(3 * c, b)} € perdus${3 * c <= b ? ' (3 caves)' : ''}` : '3 caves perdues'], ['Durée', '45 minutes, une seule table']]; }
    const WH = g === 'live' ? ['Pièce d\'identité, liste d\'attente, prélèvement demandé avant de t\'asseoir', 'Place à la gauche du joueur qui limpe et paie tout', 'Annonce chaque action à voix haute'] : g === 'expresso' ? ['Bouton : relance à 2 bb ou couche', 'Petite blinde face au bouton : tapis ou couché', 'À deux sous 12 bb : pousse large, paie large'] : g === 'tournoi' || g === 'mttpro' ? ['Tapis divisé par la grosse blinde, à chaque niveau', '15 bb ou moins : tapis ou couché', 'Près de l\'argent : paie plus serré'] : ['Choisis la table où le plus de joueurs voient le flop', 'Trouve le fish en 10 mains, mets-toi à sa gauche', 'Grosse main : 2/3 du pot. Rien : parole ou couché'];
    return `${top(1, 'Fiche')}<section class="runbody lesson"><h1 class="runq" tabindex="-1">${esc(head)}</h1>
      <label class="f vbud">${g === 'live' ? 'Somme prévue pour la soirée' : 'Budget que tu peux perdre en entier'} (€)<input id="vbud" inputmode="decimal" value="${b || ''}" placeholder="80"></label>
      <dl class="vdl">${rows.map(([a, c]) => `<div><dt>${a}</dt><dd>${esc(c)}</dd></div>`).join('')}</dl><h2>À la table</h2><ul class="vpts">${WH.map((x) => `<li>${x}</li>`).join('')}</ul>
      <p class="note">SIGMA 52 reste fermé pendant le jeu : une aide consultée en cours de main fait fermer le compte. Le permis couvre les erreurs les plus chères, il ne garantit pas de gagner. Si le jeu prend trop de place : Joueurs Info Service, 09 74 75 13 13.</p></section>${foot(`<div class="row vtwo"><button class="btn xl" data-act="vplayed">J'ai joué, noter</button>${big('vclose', 'C\'est noté')}</div>`)}`;
  }
  // ----- Preuve -----
  function proofHTML() {
    const D = PD; if (!D) return ''; const mx = Math.max(...D.single.map((x) => -x.d)), mf = Math.max(...D.fish.map((x) => x.wr));
    const bar = (l, v, w, t) => `<li><span>${esc(l)}</span><i style="--w:${Math.max(1, w * 100).toFixed(1)}%"></i><b>${t}</b></li>`;
    return `${top(1, 'Mesures')}<section class="runbody lesson"><h1 class="runq" tabindex="-1">Ce que coûte chaque erreur</h1><p>Le même joueur, les mêmes cartes, ${fr(D.hands, 0)} mains simulées à chaque fois. On ajoute une seule erreur et on regarde combien il perd, en grosses blindes pour 100 mains.</p>
      <ul class="vbars">${D.single.map((x) => bar(x.l, x.d, Math.max(0, -x.d / mx), `${x.d < 0 ? '−' : '+'}${fr(Math.abs(x.d), 0)}`)).join('')}</ul>
      <h2>Combien vaut un fish</h2><p>Même joueur, même méthode. Seule la table change.</p><ul class="vbars good">${D.fish.map((x) => bar(x.l, x.wr, Math.max(0, x.wr / mf), `${x.wr >= 0 ? '+' : '−'}${fr(Math.abs(x.wr), 0)}`)).join('')}</ul>
      <h2>En tournoi</h2><p>${esc(D.mttTxt)}</p>
      <p class="note">Ces chiffres viennent de robots, pas d'humains. Ils classent les erreurs entre elles ; ils ne prédisent pas tes gains, qui seront bien plus bas. ${esc(D.note)}</p></section>${foot(big('vclose', 'Fermer'))}`;
  }
  VIEWS.voie = () => {
    if (!ses) { const s = st(), id = V.nextSkill(s); ses = id ? { mode: 'path', id, phase: 'lesson', bad: 0 } : { mode: 'sheet', goal: s.goal }; }
    const h = X.vx.VIEW[ses.mode] && (ses.phase !== 'q') ? X.vx.VIEW[ses.mode](ses) : ses.mode === 'proof' ? proofHTML() : ses.mode === 'sheet' ? sheetHTML() : ses.phase === 'intro' ? examIntro() : ses.phase === 'lesson' ? lessonHTML() : ses.phase === 'q' ? qHTML() : ses.mode === 'exam' ? examEndHTML() : endHTML();
    return `<div class="run">${X.vx.wrap ? X.vx.wrap(h, ses) : h}</div>`;
  };

  // ================= Actions =================
  function recallList() {
    const s = st(), t = today(), L = V.dueErr(s, t).slice(0, 6).map((e) => ({ id: e.id, q: e.q })), due = V.dueSkills(s, t).slice(0, 5);
    for (const id of due) { L.push({ id }); if (V.byId[id].kind !== 'radar') L.push({ id }); L[L.length - 1].last = true; } return L;
  }
  const startRecall = () => open({ mode: 'recall', phase: 'q', list: recallList(), i: 0, a: null });
  ACT.vgo = () => { const s = st(), id = V.nextSkill(s); if (!id) return s.permis[s.goal] ? ACT.vsheet() : open({ mode: 'exam', phase: 'intro', goal: s.goal }); const k = s.k[id]; open({ mode: 'path', id, phase: k && k.n && !k.m ? 'q' : 'lesson', bad: 0 }); if (ses.phase === 'q') { nextQ(); show(); } };
  ACT.vrecall = () => { startRecall(); nextQ(); show(); };
  ACT.vskill = (t) => open({ mode: V.done(st(), t.dataset.id) ? 'skill' : 'path', id: t.dataset.id, phase: 'lesson', bad: 0, free: true });
  ACT.vdrill = () => { if (ses.mode === 'skill' || V.done(st(), ses.id)) { ses = { mode: 'recall', phase: 'q', list: Array.from({ length: V.byId[ses.id].kind === 'radar' ? 1 : 5 }, () => ({ id: ses.id })), i: 0, a: null, free: true }; } nextQ(); show(); };
  ACT.vans = (t) => answer(+t.dataset.i);
  ACT.vnext = () => { nextQ(); show(); };
  ACT.vafter = () => { const n = nextStep(); if (n.act === 'vrecall' || ses?.free) return ACT.vclose(); ACT[n.act] ? ACT[n.act]({ dataset: {} }) : ACT.vclose(); };
  ACT.vexam = () => open({ mode: 'exam', phase: 'intro', goal: st().goal });
  ACT.vexgo = () => { ses = { mode: 'exam', goal: ses.goal, phase: 'q', plan: V.examPlan(ses.goal), i: 0, res: [], a: null }; nextQ(); show(); prep(ses.plan[1]); };
  ACT.vsheet = () => open({ mode: 'sheet', goal: st().goal });
  ACT.vproof = () => open({ mode: 'proof' });
  ACT.vclose = () => { if (ses?.iv) clearInterval(ses.iv); X.vx.stop?.(); ses = null; go('jour'); };
  ACT.vplayed = () => { ses = null; go('journal'); };
  ACT.vgoal = (t) => { st().goal = t.dataset.v; save(); render(); };
  ACT.vstart = (t) => { const s = st(); s.start = t.dataset.v; for (const id in s.k) if (!s.k[id].n) delete s.k[id]; save(); render(); };
  ACT.vlab = () => { const s = st(); s.lab = !s.lab; save(); render(); };
  ONINPUT.push((t) => { if (t.id !== 'vbud') return; const s = st(); s.bud = Math.max(0, +String(t.value).replace(/\s/g, '').replace(',', '.') || 0); save(); const p = t.selectionStart; render(); const e = $('#vbud'); e.focus(); try { e.setSelectionRange(p, p); } catch (x) { /* ignoré */ } return true; });
  ONKEY.push((e, tab) => {
    if (tab !== 'voie' || e.ctrlKey || e.metaKey || e.altKey) return; if (e.key === 'Escape') { ACT.vclose(); return true; }
    if (/^[1-9]$/.test(e.key) && ses?.phase === 'q') { const i = +e.key - 1; if (ses.q?.kind === 'radar') { if (i < 5) ACT.vradar({ dataset: { i } }); } else if (ses.q && i < ses.q.opts.length) answer(i); return true; }
    if (e.key === 'Enter' && !e.target.closest('button,a,summary')) { $('.runact .btn.primary')?.click(); return true; }
  });

  // ================= Accueil =================
  const baseReal = X.onRealImport; X.onRealImport = (t) => { baseReal?.(t); const a = X.getAnRes?.(); if (a) { V.applySignals(st(), V.realSignals(a), today()); save(); if (X.getTab() === 'jour') render(); } };
  function nextStep() {
    const s = st(), t = today(), due = V.dueSkills(s, t).length, er = V.dueErr(s, t).length, id = V.nextSkill(s), per = s.permis[s.goal], G = { cash: 'Ta première table', tournoi: 'Ton premier tournoi', live: 'Ta première soirée', expresso: 'Ton premier Expresso', reg: 'Le niveau Régulier', mttpro: 'Le niveau Tournoi avancé', expert: 'Le niveau Expert' }[s.goal];
    if (due + er >= 1 && (per || Object.keys(s.k).length)) return { t: 'D\'abord, ce que tu risques d\'oublier', d: `${plur(Math.min(6, er) + Math.min(5, due), 'rappel')} pour garder ce que tu as appris. Deux minutes.`, act: 'vrecall', btn: 'Commencer les rappels' };
    if (id && (!per || s.k[id])) { const re = s.real?.sig?.find((x) => x.id === id); if (re) return { t: 'Tes vraies mains montrent une fuite', d: `D'après ton dernier import, ${re.why}. On reprend « ${V.byId[id].t} ».`, act: 'vgo', btn: 'Corriger' }; }
    if (!per) return id ? { t: `${G} dans environ ${dur(V.eta(s)).replace(/ /g, '\u00a0')} d'entraînement`, d: Object.values(s.k).some((k) => k.n) ? `Suite : ${V.byId[id].t.toLowerCase()}.` : 'Les erreurs les plus chères d\'abord, une par une, sur de vraies situations.', act: 'vgo', btn: Object.values(s.k).some((k) => k.n) ? 'Continuer' : 'Commencer' } : { t: 'Tu es prêt pour le permis', d: `${V.EXAM[s.goal].n} décisions, sans correction. Réussi : tu peux t'asseoir.`, act: 'vexam', btn: 'Passer le permis' };
    const L = X.loopState?.(), N = L && X.loopNext?.(L);
    if (L && !L.lastPlay) return { t: 'Va jouer', d: 'Ton permis est validé. La suite s\'apprend sur de vraies mains : prépare ta session, joue, puis reviens avec l\'historique.', act: 'vsheet', btn: 'Préparer ma session' };
    const o = V.nextGoal(s); if (N && N.act === 'loopplan' && o) return { t: `Étape suivante : ${V.ROUTES[o].t}`, d: V.ROUTES[o].d, act: 'vgoalgo', btn: 'Commencer', o };
    return N ? { t: N.t, d: N.why, act: N.act, btn: N.btn } : { t: 'Va jouer', d: '', act: 'vsheet', btn: 'Préparer ma session' };
  }
  ACT.vgoalgo = () => { const s = st(); s.goal = V.nextGoal(s) || s.goal; save(); ACT.vgo(); };
  X.voieNext = nextStep; let allSteps = false, terrO = false; ACT.vall = () => { allSteps = !allSteps; render(); };
  const seg = (act, cur, L, lab) => `<div class="seg" role="group" aria-label="${lab}">${L.map(([v, l]) => `<button data-act="${act}" data-v="${v}" aria-pressed="${cur === v}">${l}</button>`).join('')}</div>`;
  function homeHTML(old) {
    const s = st(), N = nextStep(), g = progress(), per = s.permis[s.goal], begun = Object.values(s.k).some((k) => k.n), nx = V.nextSkill(s), loop = per && X.loopCard ? X.loopCard() : '';
    const from = Math.max(0, Math.min(g.P.length - 4, (nx ? g.P.indexOf(nx) : g.P.length) - 1)); // le chemin replié : l'étape en cours et ses voisines
    const step = (id, i) => { const k = V.byId[id], ok = V.done(s, id), cur = id === nx, c = cost(id); return `<li class="${i >= from && i < from + 4 ? (i === from + 3 ? 'near n4' : 'near') : ''}"><button class="vstep ${ok ? 'ok' : cur ? 'cur' : ''}" data-act="vskill" data-id="${id}"><span class="vn">${ok ? ICO.ok : i + 1}</span><span class="vl"><b>${esc(k.t)}</b><span>${ok ? 'Validé' : s.k[id]?.n ? `Encore ${plur(V.left(k, s.k[id], s.start), 'réponse')} environ` : c ? rank(id) : k.kind === 'quiz' ? 'Questions courtes' : ['reg', 'mttpro', 'expert'].includes(k.route) && k.kind === 'gen' ? 'Corrigé au solveur' : 'Exercices'}</span></span>${ICO.go}</button></li>`; };
    const seg3 = X.vx.panels ? X.vx.panels(s) : 'chemin', H = begun && X.vx.hero ? X.vx.hero(s, N) : null;
    const terr = `<div><h2>Où veux-tu jouer ?</h2>${seg('vgoal', s.goal, [['cash', 'Cash en ligne'], ['tournoi', 'Tournois'], ['expresso', 'Expresso'], ['live', 'Casino']], 'Terrain')}${seg('vgoal', s.goal, [['reg', 'Régulier'], ['mttpro', 'Tournoi avancé'], ['expert', 'Expert']], 'Aller plus loin')}<p class="note">${esc(V.ROUTES[s.goal].d)}</p></div>`;
    const path = `<section class="vpath${allSteps ? ' all' : ''}"><h2 class="vh">Le chemin</h2><ol>${g.P.map(step).join('')}<li class="${nx ? '' : 'near'}"><button class="vstep ${per ? 'ok' : !nx ? 'cur' : ''}" data-act="${per ? 'vsheet' : 'vexam'}"><span class="vn">${per ? ICO.ok : '★'}</span><span class="vl"><b>${GOAL_T[s.goal]}</b><span>${per ? 'Obtenu, voir la fiche de session' : `${V.EXAM[s.goal].n} décisions, ${V.EXAM[s.goal].need} justes`}</span></span>${ICO.go}</button></li></ol><button class="btn ghost vall" data-act="vall" aria-expanded="${allSteps}">${allSteps ? 'Réduire' : `Voir les ${g.P.length} étapes`}</button></section>`;
    return `<section class="vhome">${X.vx.now ? X.vx.now(s) : ''}${H || `<h1>${esc(N.t)}</h1><p class="lead">${esc(N.d)}</p>
      <div class="row vcta">${big(N.act, N.btn, 'id="vmain"')}${!per && nx ? `<button class="btn xl ghost" data-act="vexam">Passer le permis directement</button>` : per && N.act !== 'vsheet' ? '<button class="btn xl ghost" data-act="vsheet">Fiche de session</button>' : ''}</div>`}
      ${!per || !g.d || g.d < g.P.length ? `<div class="vseg" role="img" aria-label="${g.d} compétences validées sur ${g.P.length}">${g.P.map((id) => `<i class="${V.done(s, id) ? 'on' : id === nx ? 'cur' : ''}"></i>`).join('')}</div>` : ''}${begun && X.vx.niv ? X.vx.niv(s) : ''}</section>
      ${begun ? '' : `<section class="vset">${terr}<div><h2>Tu pars de</h2>${seg('vstart', s.start, [['zero', 'Zéro'], ['bases', 'Je connais les bases']], 'Niveau de départ')}<p class="note">${s.start === 'zero' ? 'On commence par les règles.' : 'Trois bonnes réponses suffisent pour passer ce que tu sais déjà.'}</p></div></section>`}
      ${loop}${X.vx.read ? X.vx.read(s) : ''}
      <section class="vpanel"><div class="vsegm" role="group" aria-label="Choisir soi-même">${[['chemin', 'Le chemin'], ['lire', 'Lire une table'], ['plus', 'S\'entraîner']].map(([k, l]) => `<button data-act="vpan" data-v="${k}" aria-pressed="${seg3 === k}">${l}</button>`).join('')}</div>${seg3 === 'lire' ? X.vx.lire(s) : seg3 === 'plus' ? X.vx.tiles(s) : path}</section>
      ${begun ? `<details class="vterr" id="vterr"${terrO ? ' open' : ''}><summary>Terrain : ${esc(V.ROUTES[s.goal].t)}</summary><section class="vset">${terr}</section></details>` : ''}${begun && X.vx.dev ? X.vx.dev() : ''}
      <details class="vlab"${s.lab ? ' open' : ''} id="vlab"><summary>Tableau de bord complet : plan du jour, révisions, programme, bankroll</summary><div class="vlabin">${s.lab ? old() : ''}</div></details>`;
  }
  const baseJour = VIEWS.jour;
  VIEWS.jour = () => homeHTML(() => { let h = baseJour(); const s = st(); if (s.permis[s.goal] && X.loopCard) h = h.replace(X.loopCard(), ''); return h.replace(/<h1>/g, '<h2 class="h1">').replace(/<\/h1>/g, '</h2>'); });
  document.addEventListener('toggle', (e) => { if (e.target.id === 'vterr') terrO = e.target.open; if (e.target.id !== 'vlab') return; const s = st(); if (!!s.lab !== e.target.open) { s.lab = e.target.open; save(); render(); } }, true);
  X.voie = { get ses() { return ses; }, st };
})();

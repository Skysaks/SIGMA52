// La table plein écran : mêmes règles et même coach que le simulateur (app_sim.js), mais chaque action se voit, une par une.
// Un enregistreur photographie la table après chaque action ; l'écran rejoue ces photos, puis te rend la main.
(function () {
  const X = window.__S52, TS = window.TableSim, E = window.Engine, sx = X.simx, vx = X.vx, { esc, fr, ACT, ONKEY, cardHTML, backHTML, state, Store, render } = X;
  const n1 = (x) => fr(x, Math.abs(x % 1) > 0.049 && Math.abs(x % 1) < 0.951 ? 1 : 0), reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches, sg = (x) => (x >= 0 ? '+' : '−') + n1(Math.abs(x));
  const O = () => (state.settings.felt = state.settings.felt || { v: 1, son: 1, auto: 0 }), saveO = () => Store.save('settings');

  // ================= Enregistreur =================
  const snap = (t, k, x = {}) => ({ k, ...x, no: t.handNo, bb: t.bb, pot: t.pot, street: t.street, done: t.done, btn: t.button, board: t.board.slice(), S: t.players.map((p) => ({ st: p.stack, put: p.put, in: p.inHand, all: p.allin, out: !!p.out, c: p.cards.slice() })) });
  X.rec = (t) => {
    if (t.fr) return t; t.fr = []; let pend = null, nb = 0; const act = t.act, ns = t.nextStreet, fin = t.finish, nh = t.newHand;
    const flush = () => { if (pend) { const s = t.seq[t.seq.length - 1]; t.fr.push(snap(t, 'act', { i: pend.i, a: s?.final, raise: pend.cur > 1e-9, was: pend.put })); pend = null; } if (t.board.length !== nb) { nb = t.board.length; t.fr.push(snap(t, 'street')); } };
    t.newHand = function () { t.fr.length = 0; nb = 0; pend = null; t.dealing = true; const r = nh.apply(t, arguments); t.dealing = false; if (!t.fr.some((f) => f.k === 'deal')) t.fr.unshift(snap(t, 'deal')); return r; };
    t.act = function () { pend = { i: t.toAct, cur: t.cur, put: t.players[t.toAct].put }; const r = act.apply(t, arguments); flush(); return r; };
    t.nextStreet = function () { if (t.dealing && !t.fr.length) t.fr.push(snap(t, 'deal')); flush(); const r = ns.apply(t, arguments); flush(); return r; };
    t.finish = function () { flush(); const pot = t.pot, b4 = t.players.map((p) => p.stack), r = fin.apply(t, arguments); if (t.board.length !== nb) { nb = t.board.length; } t.fr.push(snap(t, 'end', { pot, win: t.players.map((p, i) => p.stack - b4[i]), show: t.players.filter((p) => p.inHand).length > 1 })); return r; };
    return t;
  };

  // ================= Son : quelques bruits de table, fabriqués à la volée =================
  let ac = null; const audio = () => { if (!O().son) return null; try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); return ac; } catch (e) { return null; } };
  function noise(at, dur, f, q, g, type = 'bandpass') { const c = audio(); if (!c) return; const t = c.currentTime + at, n = Math.max(1, (c.sampleRate * dur) | 0), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2; const s = c.createBufferSource(), fl = c.createBiquadFilter(), v = c.createGain(); s.buffer = b; fl.type = type; fl.frequency.value = f; fl.Q.value = q; v.gain.value = g; s.connect(fl).connect(v).connect(c.destination); s.start(t); }
  function tone(at, f, dur, g) { const c = audio(); if (!c) return; const t = c.currentTime + at, o = c.createOscillator(), v = c.createGain(); o.type = 'sine'; o.frequency.value = f; v.gain.setValueAtTime(g, t); v.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(v).connect(c.destination); o.start(t); o.stop(t + dur); }
  const SND = { card: (k = 0) => noise(k * 0.05, 0.07, 2600, 0.8, 0.16), chip: (n = 2) => { for (let k = 0; k < n; k++) noise(k * 0.045, 0.035, 4200 + k * 500, 9, 0.5); }, check: () => { tone(0, 150, 0.07, 0.22); tone(0.09, 140, 0.07, 0.18); }, fold: () => noise(0, 0.12, 900, 0.7, 0.1), win: () => { SND.chip(5); tone(0.05, 660, 0.25, 0.05); tone(0.17, 880, 0.35, 0.05); }, turn: () => tone(0, 720, 0.12, 0.035) };

  // ================= Écran =================
  let el = null, G = null, shown = null, Q = [], busy = 0, sheet = null, token = 0, handKey = '', bet = null, autoT = 0, toast = null, seenDec = 0;
  const $f = (s) => el?.querySelector(s), tall = () => innerWidth < 720 || innerHeight > innerWidth;
  const spot = (i, n, k = 1) => { const a = Math.PI / 2 + (i * 2 * Math.PI) / n, T = tall(), rx = T ? 39 : 42, ry = T ? 41 : 38, cy = T ? 47 : 46; return [50 + rx * k * Math.cos(a), cy + ry * k * Math.sin(a)]; };
  const I = { x: '<path d="M6 6l12 12M18 6 6 18"/>', son: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>', mute: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5"/>', v: '<path d="M4 6l7 6-7 6zM13 6l7 6-7 6z"/>', eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>' }, svg = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true">${I[k]}</svg>`;
  const SPD = ['Posé', 'Normal', 'Rapide', 'Immédiat'], MUL = [1.6, 1, 0.45, 0], mul = () => (reduce() ? 0 : MUL[O().v] ?? 1);

  function build(t) {
    el = document.createElement('div'); el.id = 'felt'; el.tabIndex = -1; el.setAttribute('role', 'main'); el.setAttribute('aria-label', 'Table de poker');
    el.innerHTML = `<div class="ftop"></div><div class="fstage" data-act="fskip"><div class="foval"></div><div class="fcenter"><div class="fboard"></div><div class="fpot"></div></div>${t.players.map((p, i) => `<div class="fseat${i ? '' : ' me'}" data-i="${i}"><div class="fcards"></div><div class="fplate"><b></b><span></span></div><div class="fsay"></div>${i ? '' : '<div class="ftoast" aria-hidden="true"></div>'}</div>`).join('')}${t.players.map((_, i) => `<div class="fbet" data-i="${i}"></div>`).join('')}<div class="fdeal">D</div></div><div class="fdock"></div><div class="fsheet" hidden></div>`;
    document.body.appendChild(el); document.body.classList.add('felt-on'); place(t.n); el.focus({ preventScroll: true });
  }
  function place(n) { el.querySelectorAll('.fseat').forEach((s) => { const [x, y] = spot(+s.dataset.i, n); s.style.left = x + '%'; s.style.top = y + '%'; s.classList.toggle('hi', y < 22); }); el.querySelectorAll('.fbet').forEach((s) => { const i = +s.dataset.i, [x, y] = spot(i, n, i ? 0.6 : 0.5); s.style.left = x + '%'; s.style.top = y + '%'; }); }
  addEventListener('resize', () => { if (el && G) { place(G.tb.n); if (shown) dealer(shown); } });
  const chips = (x) => { const k = x >= 50 ? 5 : x >= 20 ? 4 : x >= 8 ? 3 : x >= 2 ? 2 : 1; return `<i class="fch">${'<u></u>'.repeat(k)}</i><b>${n1(x)}</b>`; };
  const faces = (c, big) => c.map((x) => cardHTML(x, !big)).join('');
  // Bouton : collé au siège, du côté du centre, pour ne jamais toucher le tableau ni les mises.
  function dealer(f) { const d = $f('.fdeal'), n = f.S.length, [x, y] = spot(f.btn, n), w = f.btn ? (tall() ? 92 : 126) : tall() ? 140 : 168; d.style.left = `calc(${x}% + ${(x > 52 ? -1 : 1) * (w / 2 + 13)}px)`; d.style.top = `calc(${y}% + ${f.btn ? 2 : 24}px)`; }
  const say = (f) => { const s = f.S[f.i], v = n1(s.put / f.bb); return f.a === 'fold' ? 'Se couche' : f.a === 'check' ? 'Parole' : s.all ? `Tapis ${v}` : f.a === 'call' ? `Paie ${v}` : f.raise ? `Relance à ${v}` : `Mise ${v}`; };
  const go = (e, k, d, w = 0) => (e && d > 0 ? e.animate(k, { duration: d, delay: w, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' }) : null);
  const delta = (a, b) => { const p = a.getBoundingClientRect(), q = b.getBoundingClientRect(); return [q.left + q.width / 2 - p.left - p.width / 2, q.top + q.height / 2 - p.top - p.height / 2]; };
  // Dessine une photo ; `m` : vitesse (0 = sans mouvement). Renvoie la durée avant la suivante.
  function paint(f, m) {
    const t = G.tb, st = $f('.fstage'), seats = [...el.querySelectorAll('.fseat')], bets = [...el.querySelectorAll('.fbet')], deal = f.k === 'deal', end = f.k === 'end', prof = sx.prof() && !G.champ?.hidden;
    const fly = f.k === 'street' || end ? bets.filter((b) => b.innerHTML).map((b) => b.cloneNode(true)) : [];
    seats.forEach((s, i) => {
      const p = f.S[i], face = i === 0 || (end && f.show && p.in), cs = $q(s, '.fcards'), key = p.out ? 'x' : !p.in && !deal ? (i ? 'gone' : 'mine') : face ? 'f' + p.c.join() : 'b';
      if (cs.dataset.k !== key + f.no) { const turn = cs.dataset.k?.startsWith('b') && face; cs.dataset.k = key + f.no; if (key === 'gone' && m && cs.innerHTML) { const [dx, dy] = delta(cs, $f('.fcenter')); go(cs, [{ transform: 'none', opacity: 1 }, { transform: `translate(${dx * 0.5}px,${dy * 0.5}px) rotate(14deg)`, opacity: 0 }], 240 * m); setTimeout(() => { if (cs.dataset.k === key + f.no) cs.innerHTML = ''; }, 230 * m); } else cs.innerHTML = key === 'x' || key === 'gone' ? '' : face ? faces(p.c, i === 0) : backHTML(true) + backHTML(true); if (turn && m) [...cs.children].forEach((c, k) => go(c, [{ transform: 'rotateY(90deg)' }, { transform: 'none' }], 260 * m, k * 70 * m)); }
      s.classList.toggle('off', !p.in && !p.out); s.classList.toggle('out', p.out); s.classList.toggle('show', !!i && face && !p.out); s.classList.toggle('win', end && f.win[i] > 1e-9); s.classList.remove('turn');
      const nm = t.players[i].name, lab = prof && t.players[i].profile ? TS.PROFILES[t.players[i].profile].label : TS.posName(t, i); $q(s, '.fplate b').textContent = i || f.board.length < 3 || !p.in ? nm : E.categoryName(E.evaluate([...p.c, ...f.board])); $q(s, '.fplate span').innerHTML = p.out ? 'Éliminé' : `<i>${esc(lab)}</i> ${p.all && !end ? 'Tapis' : n1(p.st / f.bb)}`;
      const sy = $q(s, '.fsay'); if (deal || f.k === 'street' || end) { if (!end || f.win[i] > 1e-9 || p.in) sy.textContent = ''; if (!p.in && !deal) sy.textContent = ''; }
      const b = bets[i], v = end ? 0 : p.put / f.bb; b.innerHTML = v > 0.001 ? chips(v) : '';
    });
    if (f.k === 'act') { const s = seats[f.i], sy = $q(s, '.fsay'); sy.textContent = say(f); sy.className = 'fsay ' + f.a; go(sy, [{ opacity: 0, transform: 'translate(-50%,6px) scale(.9)' }, { opacity: 1, transform: 'translate(-50%,0)' }], 180 * m); if ((f.a === 'call' || f.a === 'raise') && m) { const [dx, dy] = delta(bets[f.i], s); go(bets[f.i], [{ transform: `translate(-50%,-50%) translate(${dx}px,${dy}px) scale(.7)`, opacity: 0.2 }, { transform: 'translate(-50%,-50%)', opacity: 1 }], 300 * m); } if (m) ({ fold: SND.fold, check: SND.check, call: () => SND.chip(2), raise: () => SND.chip(f.S[f.i].all ? 5 : 3) })[f.a]?.(); }
    dealer(f); const B = $f('.fboard'), had = B.children.length; if (deal) B.innerHTML = ''; for (let k = B.children.length; k < f.board.length; k++) { B.insertAdjacentHTML('beforeend', cardHTML(f.board[k])); const c = B.lastElementChild; go(c, [{ opacity: 0, transform: 'translateY(-16px) rotateY(80deg)' }, { opacity: 1, transform: 'none' }], 300 * m, (k - had) * 90 * m); if (m) SND.card(k - had + 2); }
    const P = $f('.fpot'); P.innerHTML = `<span>Pot</span> <b>${n1(f.pot / f.bb)}</b>`; P.classList.toggle('on', f.pot > 0);
    if (m) { fly.forEach((b) => { st.appendChild(b); const [dx, dy] = delta(b, $f('.fpot')); const a = go(b, [{ transform: 'translate(-50%,-50%)', opacity: 1 }, { transform: `translate(-50%,-50%) translate(${dx}px,${dy}px) scale(.6)`, opacity: 0 }], 280 * m); a ? (a.onfinish = () => b.remove()) : b.remove(); setTimeout(() => b.remove(), 700); });
      if (deal) { let k = 0; seats.forEach((s, i) => { if (!f.S[i].in) return; [...$q(s, '.fcards').children].forEach((c, j) => { const [dx, dy] = delta(c, $f('.fcenter')); go(c, [{ transform: `translate(${dx}px,${dy}px) rotate(-20deg) scale(.6)`, opacity: 0 }, { transform: 'none', opacity: 1 }], 300 * m, (k + j * f.S.length) * 32 * m); }); SND.card(k++); }); }
      if (end) { f.win.forEach((w, i) => { if (w <= 1e-9) return; const c = document.createElement('div'); c.className = 'fbet'; c.innerHTML = chips(w / f.bb); c.style.left = '50%'; c.style.top = '50%'; st.appendChild(c); const [dx, dy] = delta(c, seats[i]), a = go(c, [{ transform: 'translate(-50%,-50%)', opacity: 1 }, { transform: `translate(-50%,-50%) translate(${dx}px,${dy}px) scale(.8)`, opacity: 0 }], 520 * m, 260 * m); a ? (a.onfinish = () => c.remove()) : c.remove(); }); if (f.win[0] > 1e-9) SND.win(); else SND.chip(3); } }
    if (end) f.win.forEach((w, i) => { if (w > 1e-9) { const sy = $q(seats[i], '.fsay'); sy.textContent = `+${n1(w / f.bb)}`; sy.className = 'fsay gain'; } });
    shown = f; return (deal ? 620 : f.k === 'street' ? 620 : end ? 900 : f.i === 0 ? 260 : { fold: 230, check: 380, call: 480, raise: 640 }[f.a] || 300) * m;
  }
  const $q = (e, s) => e.querySelector(s);
  // File d'attente : joue les photos l'une après l'autre, puis rend la main.
  function pump() { if (!el || busy || sheet === 'stop') return; const f = Q.shift(); if (!f) return settle(); const d = paint(f, mul()); if (d <= 0) return pump(); busy = setTimeout(() => { busy = 0; pump(); }, d); dock(); }
  ACT.fskip = () => { if (!Q.length && !busy) return; clearTimeout(busy); busy = 0; while (Q.length > 1) Q.shift(); const f = Q.shift(); if (f) paint(f, 0); el.querySelectorAll('.fbet:not([data-i])').forEach((b) => b.remove()); settle(); };
  const heroTurn = () => { const t = G.tb; return !t.done && t.toAct === 0 && !t.players[0].out; };
  function settle() {
    const t = G.tb; el.querySelectorAll('.fseat').forEach((s, i) => s.classList.toggle('turn', !t.done && t.toAct === i)); if (heroTurn()) { bet = null; SND.turn(); sx.arm(G); tell(); } else if (t.done) { tell(); if (O().auto && !over() && !handBad()) { clearTimeout(autoT); const k = ++token; autoT = setTimeout(() => { if (k === token && el && G.tb === t && t.done && !sheet) ACT[sx.next(G)]?.(); }, 1700); } } dock();
  }
  function tell() { const t = G.tb, L = t.seq.slice(-6).filter((s) => s.i).map((s) => `${t.players[s.i].name} ${{ fold: 'se couche', check: 'dit parole', call: 'paie', raise: 'relance' }[s.final]}`), b = t.board.length ? `Tableau : ${t.board.map(X.cardName).join(', ')}. ` : ''; vx.announce(t.done ? `Main terminée, ${net() >= 0 ? 'plus' : 'moins'} ${n1(Math.abs(net()))} grosses blindes.` : `${L.join(', ')}${L.length ? '. ' : ''}${b}À toi, avec ${t.players[0].cards.map(X.cardName).join(' et ')}.`); }
  const net = () => { const p = G.tb.players[0]; return (p.stack - p.start) / G.tb.bb; }, over = () => sx.over(G), dec = () => G.decisions.filter((d) => d.hand === G.tb.handNo), handBad = () => dec().some((d) => !d.ok);

  // ================= Commandes =================
  const presets = (t, L) => { const pot = L.pot, B = t.street === 'pre' ? (t.cur > t.bb * 1.01 ? [['×2,5', t.cur * 2.5], ['×3', t.cur * 3], ['×4', t.cur * 4]] : t.limpers() ? [['Isoler', t.bb * (3.5 + t.limpers())], ['Gros', t.bb * (5 + t.limpers())]] : [['2,2', t.bb * 2.2], ['2,5', t.bb * 2.5], ['3', t.bb * 3]]) : [['⅓', pot / 3], ['½', pot / 2], ['⅔', (pot * 2) / 3], ['Pot', pot]].map(([l, v]) => [l, t.cur + Math.max(v, t.minRaise)]); return B.filter(([, v]) => v >= L.minTo - 1e-9 && v < L.maxTo - 1e-9).concat([['Tapis', L.maxTo]]); };
  const clampB = (v, L, bb) => Math.max(L.minTo, Math.min(L.maxTo, Math.round(v / (bb / 10)) * (bb / 10)));
  function dockActs() {
    const t = G.tb, L = t.legal(), can = L.maxTo > t.cur + 1e-9, P = can ? presets(t, L) : [], dflt = P.length > 1 ? P[Math.min(P.length - 2, t.street !== 'pre' ? 2 : P[0][0] === 'Isoler' ? 0 : 1)][1] : L.maxTo; if (bet === null) bet = clampB(dflt, L, t.bb); const all = bet >= L.maxTo - 1e-9, word = t.cur > 1e-9 ? 'Relancer à' : 'Miser';
    return `${coach()}${can ? `<div class="fsize"><div class="fpre" role="group" aria-label="Tailles">${P.map(([l, v], i) => `<button data-act="fbet" data-v="${v}" aria-pressed="${Math.abs(clampB(v, L, t.bb) - bet) < 1e-6}" title="Touche ${i + 1}">${l}</button>`).join('')}</div><div class="fsl"><button data-act="fstep" data-v="-1" aria-label="Moins">−</button><input type="range" id="fbetr" aria-label="Montant en grosses blindes" min="0" max="100" step="1" value="${pos(bet, L)}" aria-valuetext="${n1(bet / t.bb)} grosses blindes"><button data-act="fstep" data-v="1" aria-label="Plus">+</button></div></div>` : ''}
      <div class="facts">${L.canCheck ? '' : '<button class="ff" data-act="hfold"><b>Coucher</b><kbd>F</kbd></button>'}<button class="fc" data-act="hcall"><b>${L.canCheck ? 'Parole' : `Payer <em>${n1(L.toCall / t.bb)}</em>`}</b><kbd>C</kbd></button>${can ? `<button class="fr" data-act="hraise" data-to="${bet}"><b>${all ? 'Tapis' : word} <em>${n1(bet / t.bb)}</em></b><kbd>R</kbd></button>` : ''}</div>`;
  }
  // Curseur à échelle douce : précis sur les petites mises, rapide vers le tapis.
  const pos = (v, L) => Math.round(Math.sqrt(Math.max(0, (v - L.minTo) / Math.max(1e-9, L.maxTo - L.minTo))) * 100), unpos = (x, L) => L.minTo + (x / 100) ** 2 * (L.maxTo - L.minTo);
  const coach = () => { if (!['live', 'errors'].includes(G.mode)) return ''; if (G.mode === 'live') { const a = sx.advice(G); return a ? `<button class="fcoach" data-act="fsheet" data-v="coach"><span>Conseil</span><b>${esc(sx.rec(a, G.tb))}</b><small>${esc(a.why[0] || '')}</small></button>` : ''; } return ''; };
  function dockEnd() {
    const D = dec(), n = net(), bad = D.filter((d) => !d.ok), fin = over(), t = G.tb, rev = t.notes?.reveal?.length; return `<div class="fend"><div><h2 class="${n >= 0 ? 'pos' : 'neg'}">${sg(n)} bb</h2><p>${G.mode === 'free' || !D.length ? (rev ? 'Cartes montrées.' : 'Main terminée.') : bad.length ? `${esc(SFR[bad[0].street])}, mieux : ${esc(bad[0].recTxt.toLowerCase())}.` : `${D.length > 1 ? `${D.length} décisions justes` : 'Décision juste'}.`}</p></div><div class="fdots" role="img" aria-label="${D.length - bad.length} décisions justes sur ${D.length}">${D.map((d) => `<i class="${d.ok ? 'ok' : 'ko'}"></i>`).join('')}</div></div><div class="facts"><button class="ff" data-act="fsheet" data-v="main"><b>Revoir</b><kbd>V</kbd></button><button class="fr" data-act="${fin ? 'fbilan' : sx.next(G)}"><b>${fin ? 'Voir le bilan' : 'Main suivante'}</b><kbd>↩</kbd></button></div>`;
  }
  const SFR = { pre: 'Avant le flop', flop: 'Au flop', turn: 'Au turn', river: 'À la river' };
  function dock() {
    const d = $f('.fdock'); if (!d) return; const t = G.tb, play = busy || Q.length, k = focusOf(); d.className = 'fdock ' + (play ? 'wait' : t.done ? 'end' : 'go'); d.innerHTML = play ? (t.done || heroTurn() ? '<p class="fwait">Touche la table pour accélérer</p>' : '') : t.done ? dockEnd() : heroTurn() ? dockActs() : ''; topbar(); if (k) el.querySelector(k)?.focus({ preventScroll: true }); else if (document.activeElement === document.body) el.focus({ preventScroll: true });
  }
  const focusOf = () => { const a = document.activeElement; if (!a || !el?.contains(a) || a === el) return null; return a.id ? '#' + a.id : a.dataset.act ? `[data-act="${a.dataset.act}"]${a.dataset.v ? `[data-v="${a.dataset.v}"]` : ''}` : null; };
  function topbar() {
    const t = G.tb, o = O(), h = sx.head(G), D = G.decisions, r = D.length ? Math.round((D.filter((d) => d.ok).length / D.length) * 100) : null, ib = (act, ic, lab, on) => `<button class="icb" data-act="${act}" aria-label="${lab}" ${on === undefined ? '' : `aria-pressed="${on}"`}>${svg(ic)}</button>`;
    const h0 = `${ib('fclose', 'x', 'Mettre en pause')}<${h.info ? 'button data-act="fsheet" data-v="infos"' : 'div'} class="finfo"><b>${h.t}</b><span>${h.s}${r !== null && G.mode !== 'free' ? `${h.s ? ' · ' : ''}${r} % justes` : ''}</span></${h.info ? 'button' : 'div'}>${G.clock && heroTurn() && !busy ? `<span class="fclock" id="simclock">${Math.max(0, Math.ceil((G.clockEnd - Date.now()) / 1000))} s</span>` : ''}<div class="ftools">${['live', 'errors'].includes(G.mode) && heroTurn() && !busy && G.mode === 'errors' ? '<button class="btn small" data-act="fsheet" data-v="coach">Indice</button>' : ''}${ib('fprof', 'eye', 'Montrer les profils des joueurs', sx.prof())}${ib('fson', o.son ? 'son' : 'mute', 'Son', !!o.son)}<button class="fspeed" data-act="fspeed" aria-label="Vitesse : ${SPD[o.v]}">${SPD[o.v]}</button></div>`; const T = $f('.ftop'); if (T.dataset.h !== h0) { T.dataset.h = h0; T.innerHTML = h0; }
  }
  function openSheet(k) {
    sheet = k; const S = $f('.fsheet'); if (!k) { S.hidden = true; S.innerHTML = ''; return; } const B = (l, a) => `<div class="fsfoot"><button class="btn primary xl" data-act="${a}">${l}</button></div>`;
    S.innerHTML = `<div class="fsbox" role="dialog" aria-modal="true" aria-label="${{ coach: 'Conseil', main: 'La main', infos: 'Infos', stop: 'Erreur' }[k]}" tabindex="-1">${k === 'stop' ? `<div class="fsin">${sx.stop(G)}</div>${B('Compris', 'fstopok')}` : `<div class="fsin">${k === 'coach' ? sx.coach(G) : k === 'main' ? sx.hand(G) : sx.info(G)}</div>${B('Fermer', 'fsheet')}`}</div>`; S.hidden = false; $q(S, '.fsbox').focus({ preventScroll: true }); go($q(S, '.fsbox'), [{ transform: 'translateY(24px)', opacity: 0 }, { transform: 'none', opacity: 1 }], reduce() ? 0 : 220);
  }
  function flash() { const D = G.decisions; if (D.length > seenDec && !['exam', 'free'].includes(G.mode)) { const d = D[D.length - 1], T = $f('.ftoast'); T.className = 'ftoast ' + (d.ok ? 'ok' : 'ko'); T.textContent = d.ok ? 'Juste' : `Mieux : ${d.recTxt.toLowerCase()}`; go(T, [{ opacity: 0, transform: 'translate(-50%,8px)' }, { opacity: 1, transform: 'translate(-50%,0)' }], reduce() ? 0 : 200); clearTimeout(toast); toast = setTimeout(() => { if (T.isConnected) T.className = 'ftoast'; }, d.ok ? 1100 : 2600); vx.announce(T.textContent + '.'); } seenDec = D.length; }

  // Appelé après chaque rendu du simulateur.
  function sync() {
    const g = X.getTab() === 'sim' ? sx.cur() : null; if (!g?.tb?.fr || g.shut) return close(); if (G !== g || !el) { close(); G = g; build(g.tb); seenDec = g.decisions.length; handKey = ''; shown = null; }
    const t = g.tb; clearTimeout(autoT); token++; if (t.fr.length) { const k = t.fr.map((f) => f.k).lastIndexOf('deal'); if (k >= 0 && handKey !== t.handNo) { handKey = t.handNo; clearTimeout(busy); busy = 0; Q = t.fr.slice(k); } else Q.push(...t.fr); t.fr.length = 0; } else if (!shown) { paint(snap(t, t.done ? 'street' : 'street'), 0); handKey = t.handNo; }
    flash(); if (g.stopErr) openSheet('stop'); else if (sheet === 'stop') openSheet(null); else if (sheet === 'coach') (heroTurn() && !Q.length ? openSheet('coach') : openSheet(null)); else if (sheet === 'main' && !t.done) openSheet(null); else if (sheet === 'infos') openSheet('infos'); if (!busy) pump(); else dock();
  }
  function close() { if (!el) return; clearTimeout(busy); clearTimeout(autoT); busy = 0; Q = []; sheet = null; el.remove(); el = null; G = null; shown = null; document.body.classList.remove('felt-on'); }
  const A0 = X.AFTER.sim; X.AFTER.sim = () => { A0?.(); sync(); };
  // Quitter l'onglet ferme la table ; la partie reste en mémoire.
  new MutationObserver(() => { if (el && document.body.dataset.view !== 'sim') close(); }).observe(document.body, { attributes: true, attributeFilter: ['data-view'] });
  ACT.fclose = () => { if (sheet) return openSheet(null); if (G) { G.shut = true; render(); document.querySelector('#view [data-act=fopen]')?.focus(); } };
  ACT.fopen = () => { const g = sx.cur(); if (g) { g.shut = false; render(); } };
  ACT.fbilan = () => { G.shut = true; render(); window.scrollTo(0, 0); document.querySelector('#view h2')?.scrollIntoView?.({ block: 'nearest' }); };
  ACT.fsheet = (t) => { const v = t.dataset.v; if (v === 'coach' && G.mode === 'errors') G.hinted = sx.key(G); openSheet(v && v !== sheet ? v : null); if (!sheet) { dock(); el.focus({ preventScroll: true }); } };
  ACT.fstopok = () => { G.stopErr = null; openSheet(null); el.focus({ preventScroll: true }); pump(); };
  ACT.fprof = () => { sx.prof(!sx.prof()); if (shown) paint({ ...shown, k: shown.k === 'end' ? 'end' : 'street' }, 0); if (!busy && !Q.length) settleMarks(); topbar(); };
  const settleMarks = () => { const t = G.tb; el.querySelectorAll('.fseat').forEach((s, i) => s.classList.toggle('turn', !t.done && t.toAct === i)); };
  ACT.fson = () => { const o = O(); o.son = o.son ? 0 : 1; saveO(); if (o.son) SND.chip(3); topbar(); };
  ACT.fspeed = () => { const o = O(); o.v = (o.v + 1) % SPD.length; saveO(); topbar(); vx.announce('Vitesse : ' + SPD[o.v]); };
  const setBet = (v) => { const t = G.tb, L = t.legal(); bet = clampB(v, L, t.bb); dock(); };
  ACT.fbet = (t) => setBet(+t.dataset.v); ACT.fstep = (t) => setBet(bet + +t.dataset.v * G.tb.bb * (bet / G.tb.bb >= 20 ? 1 : 0.5));
  document.addEventListener('input', (e) => { if (e.target.id !== 'fbetr' || !G) return; const t = G.tb, L = t.legal(); bet = clampB(unpos(+e.target.value, L), L, t.bb); const b = $f('.fr'); b.dataset.to = bet; b.querySelector('b').innerHTML = `${bet >= L.maxTo - 1e-9 ? 'Tapis' : t.cur > 1e-9 ? 'Relancer à' : 'Miser'} <em>${n1(bet / t.bb)}</em>`; e.target.setAttribute('aria-valuetext', `${n1(bet / t.bb)} grosses blindes`); el.querySelectorAll('.fpre button').forEach((x) => x.setAttribute('aria-pressed', Math.abs(clampB(+x.dataset.v, L, t.bb) - bet) < 1e-6)); });
  document.addEventListener('keydown', (e) => {
    if (!el || e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key.toLowerCase(), stop = () => { e.preventDefault(); e.stopImmediatePropagation(); }, rng = e.target.id === 'fbetr'; if (k === 'escape') { stop(); return ACT.fclose(); }
    if (sheet) { if (k === 'enter' && !e.target.closest('button,a,summary')) { stop(); sheet === 'stop' ? ACT.fstopok() : ACT.fsheet({ dataset: {} }); } if (k === 'tab') { const F = [...$f('.fsbox').querySelectorAll('button,a,summary,input')], a = document.activeElement; if (e.shiftKey ? a === F[0] || a === $f('.fsbox') : a === F[F.length - 1]) { stop(); F[e.shiftKey ? F.length - 1 : 0]?.focus(); } } return; }
    if (busy || Q.length) { if (k === ' ' || k === 'enter') { stop(); ACT.fskip(); } else if (/^[fcr1-5]$/.test(k)) stop(); return; }
    if (heroTurn()) { const L = G.tb.legal(), can = L.maxTo > G.tb.cur + 1e-9; if (k === 'f') { stop(); if (!L.canCheck) ACT.hfold(); } else if (k === 'c' || (k === ' ' && !e.target.closest('button'))) { stop(); ACT.hcall(); } else if (k === 'r' && can) { stop(); ACT.hraise({ dataset: { to: bet } }); } else if (/^[1-5]$/.test(k) && can) { stop(); const b = el.querySelectorAll('.fpre button')[+k - 1]; if (b) setBet(+b.dataset.v); } else if (!rng && can && (k === 'arrowup' || k === 'arrowdown')) { stop(); ACT.fstep({ dataset: { v: k === 'arrowup' ? 1 : -1 } }); } else if (k === 'i' && $f('[data-v=coach]')) { stop(); ACT.fsheet({ dataset: { v: 'coach' } }); } }
    else if (G.tb.done) { if (k === 'v') { stop(); ACT.fsheet({ dataset: { v: 'main' } }); } else if ((k === 'enter' || k === ' ') && !e.target.closest('button:not([data-act$=next]),summary')) { stop(); over() ? ACT.fbilan() : ACT[sx.next(G)](); } }
  }, true);
  X.felt = { get el() { return el; }, get busy() { return sheet !== 'stop' && !!(busy || Q.length); }, sync, close, skip: () => ACT.fskip() };
})();

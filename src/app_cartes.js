// Choisir des cartes au doigt : tout champ qui attend des cartes (main ou tableau) ouvre les 52 cartes. Le clavier marche toujours.
(function () {
  const X = window.__S52, E = window.Engine, { cardName } = X, RE = /^([2-9TJQKA][shdc])+$/i, KNOWN = '#eqb, #bdb, [id^="eqp"], [data-svf="board"], [data-svf="hero"], [data-thf="hero"], [data-thf="board"], [data-cards]';
  const is = (e) => e?.tagName === 'INPUT' && (e.matches(KNOWN) || RE.test((e.placeholder || '').replace(/\s/g, ''))), isB = (e) => /board|eqb|bdb/i.test(`${e.id} ${Object.values(e.dataset).join(' ')}`) || (e.placeholder || '').replace(/\s/g, '').length > 4, max = (e) => (isB(e) ? 5 : 2);
  const read = (v) => { const t = String(v || '').replace(/\s/g, ''); return RE.test(t) ? t.match(/../g).map((x) => x[0].toUpperCase().replace('1', 'T') + x[1].toLowerCase()) : []; }, key = (e) => (e.id ? '#' + CSS.escape(e.id) : 'input' + Object.entries(e.dataset).map(([k, v]) => `[data-${k}="${CSS.escape(v)}"]`).join(''));
  let box = null, cur = '', kb = false, at = 0; const inp = () => (cur ? document.querySelector(cur) : null), SU = { s: '♠', h: '♥', d: '♦', c: '♣' }, CL = { s: 's', h: 'h', d: 'd', c: 'c' };
  const others = (e) => { const S = new Set(); document.querySelectorAll('#view input').forEach((x) => { if (x !== e && is(x)) read(x.value).forEach((c) => S.add(c)); }); return S; };
  function draw() {
    const e = inp(); if (!e) return hide(); const V = read(e.value), O = others(e), full = V.length >= max(e);
    box.innerHTML = `<div class="ckh"><b>${isB(e) ? 'Le tableau' : 'Deux cartes'}</b><span>${V.length} sur ${max(e)}</span><button data-ck="x">Effacer</button><button data-ck="k">Clavier</button><button data-ck="ok" class="on">OK</button></div><div class="ckg">${['s', 'h', 'd', 'c'].map((s) => [...'AKQJT98765432'].map((r) => { const c = r + s, on = V.includes(c); return `<button class="${CL[s]}" data-ck="c" data-c="${c}" aria-pressed="${on}" aria-label="${cardName(E.parseCards(c)[0])}" data-t="${r === 'T' ? '10' : r}" data-s="${SU[s]}" ${O.has(c) || (full && !on) ? 'disabled' : ''}></button>`; }).join('')).join('')}</div>`; place(e);
  }
  function place(e) { if (innerWidth < 720) { box.style.cssText = ''; return; } const r = e.getBoundingClientRect(), w = 560, up = r.bottom + 260 > innerHeight; box.style.left = Math.max(12, Math.min(innerWidth - w - 12, r.left)) + 'px'; box.style.top = up ? 'auto' : r.bottom + 8 + 'px'; box.style.bottom = up ? innerHeight - r.top + 8 + 'px' : 'auto'; }
  function show(e) { cur = key(e); at = Date.now(); if (!box) { box = document.createElement('div'); box.id = 'ck'; box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'Choisir des cartes'); document.body.appendChild(box); box.addEventListener('pointerdown', (x) => x.preventDefault()); box.addEventListener('click', press); } box.hidden = false; draw(); }
  function hide() { if (box) box.hidden = true; cur = ''; kb = false; }
  const touch = () => matchMedia('(pointer: coarse)').matches;
  function put(e, v) { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }
  function press(x) {
    x.stopPropagation(); const b = x.target.closest('[data-ck]'), e = inp(); if (!b || !e) return; const k = b.dataset.ck; if (k === 'ok') { e.blur(); return hide(); } if (k === 'x') put(e, ''); if (k === 'k') { kb = true; e.inputMode = 'text'; e.blur(); e.focus(); box.hidden = true; return; }
    if (k === 'c') { const V = read(e.value), c = b.dataset.c, i = V.indexOf(c); i >= 0 ? V.splice(i, 1) : V.push(c); put(e, V.join('')); if (V.length === max(e) && !isB(e) && i < 0) { inp()?.blur(); return hide(); } } if (inp()) { const in0 = box.contains(document.activeElement) || document.activeElement === document.body, c = b.dataset.c; draw(); if (in0 && c) box.querySelector(`[data-c="${c}"]`)?.focus(); }
  }
  // Au pointeur, les cartes s'ouvrent ; au clavier, flèche bas les demande : rien ne surgit quand on passe d'un champ à l'autre.
  let ptr = null; document.addEventListener('pointerdown', (x) => { ptr = x.target.closest?.('label, input') || null; }, true); document.addEventListener('keydown', () => { ptr = null; }, true);
  document.addEventListener('focusin', (x) => { const e = x.target; if (is(e)) { if (touch() && !kb) e.inputMode = 'none'; if (!kb && (ptr?.contains(e) || cur === key(e))) show(e); else if (box && cur !== key(e)) hide(); } else if (box && !box.contains(e)) hide(); });
  document.addEventListener('click', (x) => { const e = x.target; if (is(e) && !kb && (!box || box.hidden)) show(e); else if (box && !box.hidden && Date.now() - at > 350 && !box.contains(e) && !is(e) && !e.closest('label')) hide(); });
  document.addEventListener('input', (x) => { if (box && !box.hidden && x.isTrusted && x.target === inp()) hide(); }); // qui tape n'a pas besoin des cartes
  document.addEventListener('keydown', (x) => { if (x.key === 'ArrowDown' && is(x.target) && (!box || box.hidden)) { x.preventDefault(); show(x.target); box.querySelector('[data-c]:not(:disabled)')?.focus(); return; } if (x.key === 'Escape' && box && !box.hidden) { hide(); x.stopPropagation(); } }, true);
  addEventListener('resize', () => { const e = inp(); if (e && box && !box.hidden) place(e); });
})();

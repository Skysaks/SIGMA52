// Test navigateur de la vague 12 : NODE_PATH=$(npm root -g) node test/ui_wave12.test.js — 1280 px clair et 390 px sombre.
// Lire une table : Dans le coup (cinq étapes, abattage, bilan), motifs éclair, habitudes, comportements, album, abattages importés ; axe-core.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
let AXE = null; try { AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8'); } catch (e) { console.log('axe-core absent : audit d\'accessibilité sauté'); }
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1194/chrome-linux/chrome' }).catch(() => chromium.launch());
  const errs = [];
  for (const [name, vp, scheme] of [['desk', { width: 1280, height: 900 }, 'light'], ['mob', { width: 390, height: 844 }, 'dark']]) {
    const p = await b.newPage({ viewport: vp, colorScheme: scheme, reducedMotion: 'reduce' }); p.on('pageerror', (e) => errs.push(name + ' ' + e.message));
    await p.goto('file://' + path.resolve(__dirname, '../sigma52.html')); await p.waitForTimeout(400); if (AXE) await p.evaluate(AXE);
    const need = async (s, m) => { if (!(await p.locator(s).count())) errs.push(`${name} ${m}`); }, act = (a, d = {}) => p.evaluate(([x, y]) => window.__S52.ACT[x]({ dataset: y }), [a, d]);
    const check = async (t) => {
      const [sw, iw] = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); if (sw > iw + 1) errs.push(`${name} ${t} débordement ${sw}>${iw}`);
      const cut = await p.evaluate(() => [...document.querySelectorAll('.run > *, .vo, .lline li')].filter((e) => e.scrollWidth > e.clientWidth + 2).length); if (cut) errs.push(`${name} ${t} : contenu coupé`);
      const cta = await p.evaluate(() => { const e = document.querySelector('.runact .btn.primary'); if (!e) return true; const r = e.getBoundingClientRect(); return r.bottom <= innerHeight + 1 && r.top >= 0; }); if (!cta) errs.push(`${name} ${t} : bouton principal hors de l'écran`);
      if (AXE) (await p.evaluate(async () => (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] })).violations.map((x) => `${x.id} × ${x.nodes.length} ${x.nodes[0].html.slice(0, 120)}`))).forEach((x) => errs.push(`${name} ${t} axe : ${x}`));
    };
    await check('accueil'); await need('text=Lire une table', 'section absente');
    // Dans le coup, au clavier : une étape sur six fausse.
    await p.click('[data-act=vpan][data-v=lire]'); await p.click('[data-act=lcoup]'); await check('coup, intro'); await p.keyboard.press('Enter'); const seen = {}; let i = 0, tot = 0;
    for (; i < 400; i++) {
      const z = await p.evaluate(() => { const x = window.__S52.voie.ses, l = x.L?.[x.k]; return { ph: x.phase, a: x.a, k: l?.k, ok: l?.ok, n: l?.opts.length }; }); if (z.ph === 'end') break;
      if (z.ph === 'show') { if (!seen.show) { seen.show = 1; await check('coup, cartes montrées'); await need('text=/Il (avait|s.est couché avec) :/', 'cartes non montrées'); } await p.keyboard.press('Enter'); continue; }
      if (z.a !== null) { await p.keyboard.press('Enter'); continue; }
      if (!seen[z.k]) { seen[z.k] = 1; await check('coup, ' + z.k); } const bad = [...Array(z.n).keys()].find((k) => !z.ok.includes(k)), wrong = ++tot % 6 === 0 && bad !== undefined; await p.keyboard.press(String((wrong ? bad : z.ok[0]) + 1)); const key = z.k + wrong; if (!seen[key]) { seen[key] = 1; await check(`coup, ${z.k} ${wrong ? 'faux' : 'juste'}`); }
    }
    for (const k of ['voir', 'comprendre', 'comparer', 'agir', 'conclure', 'show']) if (!seen[k]) errs.push(`${name} étape jamais posée : ${k}`);
    await need('text=/bonnes lectures sur/', 'bilan absent après ' + i); await check('coup, bilan'); await p.keyboard.press('Escape');
    // Séries éclair : 20 essais, correction à la première rencontre, enchaînement ensuite.
    for (const pk of ['cartes', 'habits', 'salle']) {
      await act('lflash', { p: pk }); await check(pk + ', intro'); await p.keyboard.press('Enter'); await check(pk + ', question'); let c = 0;
      for (let j = 0; j < 80; j++) { const z = await p.evaluate(() => { const x = window.__S52.voie.ses; return { ph: x.phase, a: x.a, ok: x.q?.ok, n: x.q?.opts.length }; }); if (z.ph === 'end') break; if (z.a !== null) { await p.keyboard.press('Enter'); continue; } const w = c++ % 7 === 0; await p.keyboard.press(String((w ? (z.ok + 1) % z.n : z.ok) + 1)); if (c <= 2) await check(`${pk}, correction ${w ? 'fausse' : 'juste'}`); }
      if (c !== 20) errs.push(`${name} ${pk} : ${c} essais`); await need('text=/justes sur 20/', pk + ' : bilan'); await check(pk + ', bilan'); await p.keyboard.press('Escape');
    }
    // Album, exemple isolé, abattages importés.
    await act('lalbum'); await check('album'); await p.click('.lcard summary >> nth=2'); await check('album ouvert'); await p.click('[data-act=lalb][data-v=salle]'); await check('album comportements'); await p.click('[data-act=lalb][data-v=habits]'); await check('album habitudes'); await p.click('[data-act=lalbt][data-v=maniaque]'); await need('.lcard', 'habitudes du maniaque');
    await p.click('.lcard summary >> nth=0'); await p.click('.lcard[open] [data-act=lone]'); await need('.lline', 'exemple isolé'); await p.keyboard.press('Escape');
    await p.evaluate(() => { const T = window.TableSim, tb = new T.Table({ lineup: ['station', 'station', 'reg', 'maniaque', 'nit'], random: window.Engine.rng(12) }); for (let h = 0; h < 320; h++) { tb.newHand(); let k = 0; while (!tb.done && k++ < 300) { tb.runBots(); if (!tb.done) tb.autoHero('station'); } } window.__S52.runAnalysis(tb.exportHH(), 'real'); }); await p.waitForTimeout(600);
    const v = await p.evaluate(() => { window.__S52.ACT.rvstop?.(); return Object.values(window.__S52.state.voie.vrai || {}).flat().reduce((a, x) => a + x, 0); }); if (v < 15) errs.push(`${name} abattages importés non comptés : ${v}`);
    await p.close();
  }
  await b.close(); if (errs.length) { console.error([...new Set(errs)].join('\n')); process.exit(1); }
  console.log('ui vague 12 ok (1280 clair, 390 sombre)');
})();

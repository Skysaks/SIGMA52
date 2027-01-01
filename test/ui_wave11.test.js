// Test navigateur de la vague 11 : NODE_PATH=$(npm root -g) node test/ui_wave11.test.js — 1280 px clair et 390 px sombre.
// Terrains ajoutés (Expresso, Régulier, Tournoi avancé, Expert), session blanche, trois minutes, écoute, fiches, mon jeu ; axe-core sur chaque écran.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
let AXE = null; try { AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8'); } catch (e) { console.log('axe-core absent : audit d\'accessibilité sauté'); }
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1194/chrome-linux/chrome' }).catch(() => chromium.launch());
  const errs = [];
  for (const [name, vp, scheme] of [['desk', { width: 1280, height: 900 }, 'light'], ['mob', { width: 390, height: 844 }, 'dark']]) {
    const p = await b.newPage({ viewport: vp, colorScheme: scheme, reducedMotion: 'reduce' }); p.on('pageerror', (e) => errs.push(name + ' ' + e.message));
    await p.goto('file://' + path.resolve(__dirname, '../sigma52.html')); await p.waitForTimeout(400); if (AXE) await p.evaluate(AXE);
    const need = async (s, m) => { if (!(await p.locator(s).count())) errs.push(`${name} ${m}`); }, act = (a, d = {}) => p.evaluate(([x, y]) => window.__S52.ACT[x]({ dataset: y }), [a, d]), S = () => p.evaluate(() => { const x = window.__S52.voie.ses; return x && { mode: x.mode, phase: x.phase, a: x.a, best: x.q?.best, ok: x.q?.ok, n: x.q?.opts?.length }; });
    const check = async (t) => {
      const [sw, iw] = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); if (sw > iw + 1) errs.push(`${name} ${t} débordement ${sw}>${iw}`);
      const cut = await p.evaluate(() => [...document.querySelectorAll('.run > *')].filter((e) => e.scrollWidth > innerWidth + 1).length); if (cut) errs.push(`${name} ${t} : contenu plus large que l'écran`);
      if (AXE) (await p.evaluate(async () => (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] })).violations.map((x) => `${x.id} × ${x.nodes.length} ${x.nodes[0].html.slice(0, 120)}`))).forEach((x) => errs.push(`${name} ${t} axe : ${x}`));
    };
    // Une leçon, une question et une correction pour chaque nouvelle compétence.
    const ids = await p.evaluate(() => window.Voie.SKILLS.filter((s) => ['expresso', 'reg', 'mttpro', 'expert'].includes(s.route) || s.id === 'table').map((s) => s.id));
    for (const id of ids) { await act('vskill', { id }); await need('.vrule', 'leçon ' + id); await p.click('[data-act=vdrill]'); await need('.vo', 'question ' + id); const s = await S(); const bad = [...Array(s.n).keys()].find((k) => !s.ok.includes(k)); await p.keyboard.press(String(bad + 1)); await need('.runact.bad', 'correction ' + id); await check(id); }
    // Les sept terrains : chemin et temps affichés.
    await act('vclose'); await p.evaluate(() => { const d = document.querySelector('#vterr'); if (d) d.open = true; }); for (const g of ['expresso', 'reg', 'mttpro', 'expert', 'tournoi', 'live', 'cash']) { await p.click(`[data-act=vgoal][data-v=${g}]`); await need('.vstep.cur', 'chemin ' + g); await need('text=/dans environ/', 'temps ' + g); } await check('accueil');
    // Session blanche entière, une erreur sur cinq.
    await act('vsess'); await check('session, intro'); await p.click('[data-act=vsessgo]');
    for (let i = 0; i < 250; i++) { const s = await S(); if (s.phase !== 'q') break; if (s.a !== null) { if (i < 20) await check('session, correction'); await p.keyboard.press('Enter'); } else { if (i === 0) await check('session, question'); const bad = [...Array(s.n).keys()].find((k) => !s.ok.includes(k)); await p.keyboard.press(String((i % 5 === 4 ? bad : s.best) + 1)); } }
    await need('text=Qui est le fish ?', 'fin de session'); await check('fish de session'); await p.click('[data-act=vwho] >> nth=2'); await need('text=/décisions justes sur/', 'bilan'); await need('.vspark', 'courbe'); await check('bilan'); if (!(await p.evaluate(() => window.__S52.state.voie.sess?.n > 5))) errs.push(name + ' session non enregistrée');
    // Trois minutes : trois erreurs terminent la série.
    await act('vblitz'); await check('trois minutes, intro'); await p.click('[data-act=vblitzgo]'); for (let i = 0; i < 5; i++) { const s = await S(); await p.keyboard.press(String(s.best + 1)); }
    await check('trois minutes'); for (let i = 0; i < 3; i++) { const s = await S(); if (s.phase !== 'q') break; await p.keyboard.press(String([...Array(s.n).keys()].find((k) => !s.ok.includes(k)) + 1)); } await need('text=5 décisions justes', 'score des trois minutes'); await check('trois minutes, fin');
    // Écoute (sans voix dans ce navigateur : le texte défile), fiches, mon jeu.
    await act('vaudio'); await p.keyboard.press('ArrowRight'); await need('text=/Le déroulé d\'une main/', 'leçon suivante à l\'écoute'); await p.click('[data-act=vauplay]'); await p.waitForTimeout(3200); await check('écoute'); await p.click('[data-act=vauplay]'); await p.keyboard.press('Escape');
    await act('vcards'); await check('fiches'); if ((await p.locator('.vfiche details').count()) !== (await p.evaluate(() => window.Voie.SKILLS.length))) errs.push(name + ' fiches incomplètes'); await p.click('.vfiche summary >> nth=3'); await check('fiche ouverte');
    await act('vme'); await need('text=Par rue', 'détail par rue'); await check('mon jeu');
    // Passage au terrain suivant une fois le permis obtenu.
    await p.evaluate(() => { const s = window.__S52.state.voie, V = window.Voie; s.goal = 'cash'; V.examEnd(s, 'cash', V.examPlan('cash').map((id) => ({ id, ok: true, grave: false })), window.__S52.today()); s.err = []; for (const k in s.k) { s.k[k].m = window.__S52.today(); s.k[k].due = '2100-01-01'; } s.goal = 'reg'; window.__S52.go('jour'); });
    if ((await p.locator('.vstep').count()) !== 9) errs.push(name + ' chemin Régulier : tronc commun encore affiché');
    await p.close();
  }
  await b.close(); if (errs.length) { console.error([...new Set(errs)].join('\n')); process.exit(1); }
  console.log('ui vague 11 ok (1280 clair, 390 sombre)');
})();

// Test navigateur de la vague 13 : NODE_PATH=$(npm root -g) node test/ui_wave13.test.js — 1280 px clair et 390 px sombre.
// Tes vraies parties : import depuis l'accueil, débrief, mains rejouées, adversaires imités, double import, rechargement ; axe-core.
const { chromium } = require('playwright'); const path = require('path'), fs = require('fs'), SHOT = process.env.SHOT;
let AXE = null; try { AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8'); } catch (e) { console.log('axe-core absent : audit sauté'); }
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1194/chrome-linux/chrome' }).catch(() => chromium.launch()), errs = [];
  for (const [name, vp, scheme] of [['desk', { width: 1280, height: 900 }, 'light'], ['mob', { width: 390, height: 844 }, 'dark']]) {
    const c = await b.newContext({ viewport: vp, colorScheme: scheme, reducedMotion: 'reduce' }), p = await c.newPage(); p.on('pageerror', (e) => errs.push(name + ' ' + e.message)); const url = 'file://' + path.resolve(__dirname, '../sigma52.html');
    await p.goto(url); await p.waitForTimeout(400); if (AXE) await p.evaluate(AXE);
    const need = async (s, m) => { if (!(await p.locator(s).count())) errs.push(`${name} ${m}`); }, act = (a, d = {}) => p.evaluate(([x, y]) => window.__S52.ACT[x]({ dataset: y }), [a, d]); let shot = 0;
    const check = async (t) => {
      const [sw, iw] = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); if (sw > iw + 1) errs.push(`${name} ${t} débordement ${sw}>${iw}`);
      const cta = await p.evaluate(() => { const e = document.querySelector('.runact .btn.primary'); if (!e) return true; const r = e.getBoundingClientRect(); return r.bottom <= innerHeight + 1 && r.top >= 0; }); if (!cta) errs.push(`${name} ${t} : bouton principal hors de l'écran`);
      if (AXE) (await p.evaluate(async () => (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] })).violations.map((x) => `${x.id} × ${x.nodes.length} ${x.nodes[0].html.slice(0, 140)}`))).forEach((x) => errs.push(`${name} ${t} axe : ${x}`));
      if (SHOT) await p.screenshot({ path: `${SHOT}/${name[0]}-P${++shot}-${t.replace(/[^a-z]/gi, '')}.png`, fullPage: t.startsWith('accueil') || t === 'debrief' });
    };
    await need('text=Tes vraies parties', 'section absente'); await need('[data-pimp]', 'import absent');
    await p.setInputFiles('[data-pimp]', { name: 'x.txt', mimeType: 'text/plain', buffer: Buffer.from('rien ici') }); await p.waitForTimeout(300); await need('[role=alert]', 'fichier illisible : pas de message');
    const txt = await p.evaluate(() => { const T = window.TableSim, t = new T.Table({ lineup: ['station', 'station', 'reg', 'maniaque', 'nit'], random: window.Engine.rng(12) }); for (let h = 0; h < 320; h++) { t.newHand(); let k = 0; while (!t.done && k++ < 300) { t.runBots(); if (!t.done) t.autoHero('station'); } } return t.exportHH(); });
    await p.setInputFiles('[data-pimp]', { name: 'session.txt', mimeType: 'text/plain', buffer: Buffer.from(txt) }); await p.waitForFunction(() => window.__S52.voie.ses?.mode === 'debrief', null, { timeout: 20000 }).catch(() => errs.push(name + ' débrief non ouvert')); await p.waitForTimeout(200);
    await p.evaluate(() => window.__S52.ACT.rvstop?.()); await need('.pdeb .vrule', 'débrief vide'); await need('text=Les coups à rejouer en premier', 'coups absents'); await check('debrief');
    const opp = await p.evaluate(() => Object.values(window.__S52.state.notes.opponents).map((o) => o.hands));
    // Mains rejouées au clavier, une réponse sur cinq fausse.
    await p.click('.runact .btn.primary'); let tot = 0, seen = {}; for (let i = 0; i < 400; i++) {
      const z = await p.evaluate(() => { const x = window.__S52.voie.ses, l = x.L?.[x.k]; return { m: x.mode, ph: x.phase, a: x.a, k: l?.k, ok: l?.ok, n: l?.opts.length }; }); if (z.ph === 'end') break; if (z.ph === 'show') { if (!seen.show) { seen.show = 1; await need('text=/Tu avais (gagné|perdu)/', 'résultat réel'); await check('main finie'); } await p.keyboard.press('Enter'); continue; }
      if (z.a !== null) { if (z.k === 'agir' && !seen.then) { seen.then = 1; await need('.pthen', 'choix du jour non montré'); await check('correction'); } await p.keyboard.press('Enter'); continue; } if (!seen[z.k]) { seen[z.k] = 1; await check('rejouer ' + z.k); }
      const bad = [...Array(z.n).keys()].find((k) => !z.ok.includes(k)), w = ++tot % 5 === 0 && bad !== undefined; await p.keyboard.press(String((w ? bad : z.ok[0]) + 1)); }
    for (const k of ['agir', 'show', 'then', 'comprendre']) if (!seen[k]) errs.push(`${name} jamais vu : ${k}`); await need('text=/À la table, tu en avais/', 'bilan'); await check('bilan'); await p.keyboard.press('Escape');
    await p.waitForTimeout(150); await check('accueil avec mains');
    await act('pclones'); await need('.runbody table', 'adversaires'); await check('adversaires'); await p.keyboard.press('Enter'); for (let i = 0; i < 300; i++) { const z = await p.evaluate(() => { const x = window.__S52.voie.ses; return { ph: x.phase, a: x.a, ok: x.q?.ok?.[0] }; }); if (z.ph === 'end') break; if (i === 0) { await check('session imitée'); } await p.keyboard.press(z.a !== null ? 'Enter' : String(z.ok + 1)); } await need('text=/vrais adversaires, imités/', 'fin de session'); await check('session imitée fin'); await p.keyboard.press('Escape');
    // Même fichier une deuxième fois : les adversaires ne doublent pas ; tout est encore là après rechargement.
    await p.setInputFiles('[data-pimp]', { name: 'session.txt', mimeType: 'text/plain', buffer: Buffer.from(txt) }); await p.waitForFunction(() => window.__S52.voie.ses?.mode === 'debrief', null, { timeout: 20000 }).catch(() => {}); await p.evaluate(() => window.__S52.ACT.rvstop?.()); const opp2 = await p.evaluate(() => Object.values(window.__S52.state.notes.opponents).map((o) => o.hands)); if (JSON.stringify(opp) !== JSON.stringify(opp2)) errs.push(`${name} adversaires comptés deux fois`);
    await need('text=/déjà importée/', 'doublons non signalés'); await p.reload(); await p.waitForTimeout(500); await need('[data-act=pdeb]', 'débrief perdu au rechargement'); await c.close();
  }
  await b.close(); if (errs.length) { console.error([...new Set(errs)].join('\n')); process.exit(1); } console.log('ui vague 13 ok (1280 clair, 390 sombre)');
})();

// Test navigateur de la vague 10 : NODE_PATH=$(npm root -g) node test/ui_wave10.test.js — 1280 px clair et 390 px sombre.
// Voie rapide de bout en bout : accueil à une action, leçons, exercices, radar, permis, fiche de session, rappels, vraies mains ;
// clavier seul, focus conservé, taille du texte, contrôle axe-core (si le paquet est installé) sur tous les onglets et chaque écran de la séance.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
let AXE = null; try { AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8'); } catch (e) { console.log('axe-core absent : audit d\'accessibilité sauté'); }
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1194/chrome-linux/chrome' }).catch(() => chromium.launch());
  const errs = [];
  for (const [name, vp, scheme] of [['desk', { width: 1280, height: 900 }, 'light'], ['mob', { width: 390, height: 844 }, 'dark']]) {
    const p = await b.newPage({ viewport: vp, colorScheme: scheme, reducedMotion: 'reduce' });
    p.on('pageerror', (e) => errs.push(name + ' ' + e.message));
    await p.goto('file://' + path.resolve(__dirname, '../sigma52.html')); await p.waitForTimeout(400); if (AXE) await p.evaluate(AXE);
    const has = async (s) => (await p.locator(s).count()) > 0, need = async (s, m) => { if (!(await has(s))) errs.push(`${name} ${m}`); };
    const check = async (t) => {
      const [sw, iw] = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); if (sw > iw + 1) errs.push(`${name} ${t} débordement ${sw}>${iw}`);
      if (!AXE) return; const v = await p.evaluate(async () => (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] })).violations.map((x) => `${x.id} × ${x.nodes.length} ${x.nodes[0].html.slice(0, 120)}`));
      v.forEach((x) => errs.push(`${name} ${t} axe : ${x}`));
    };
    // Accueil : une seule action principale, tout tient dans moins de deux écrans de bureau.
    await check('accueil'); if ((await p.locator('.vhome .btn.primary').count()) !== 1) errs.push(name + ' accueil : une action principale attendue');
    const h = await p.evaluate(() => document.body.scrollHeight); if (h > (name === 'desk' ? 2000 : 2600)) errs.push(`${name} accueil trop long : ${h}`);
    await need('text=/Ta première table dans environ/', 'temps estimé absent');
    // Permis complet en jouant la réponse attendue, au clavier uniquement.
    await p.click('#vmain'); await need('.lesson', 'leçon absente'); await check('leçon');
    if (await p.locator('header.top').isVisible()) errs.push(name + ' en-tête visible pendant la séance');
    const seen = new Set(); let steps = 0;
    while (steps++ < 260) {
      const s = await p.evaluate(() => { const x = window.__S52.voie.ses; return x && { mode: x.mode, phase: x.phase, id: x.qid || x.id, a: x.a, best: x.q?.best, ok: x.q?.ok, kind: x.q?.kind, h: x.q?.h }; });
      if (!s) { errs.push(name + ' séance fermée trop tôt'); break; }
      if (s.mode === 'exam' && s.phase === 'end') break;
      if (s.phase === 'q' && s.a === null) {
        if (s.kind === 'radar') { if (s.h < 3) { await p.keyboard.press('Enter'); continue; } if (!seen.has('radar')) { seen.add('radar'); await check('radar'); } await p.keyboard.press(String(s.ok[0] + 1)); if (!seen.has('radar2')) { seen.add('radar2'); await p.waitForTimeout(60); await check('radar corrigé'); } continue; }
        if (!seen.has(s.id)) { seen.add(s.id); await check('question ' + s.id); await p.keyboard.press(String(s.best + 1)); if (s.mode !== 'exam') { await p.waitForTimeout(40); await check('correction ' + s.id); } } else await p.keyboard.press(String(s.best + 1));
      } else await p.keyboard.press('Enter');
    }
    await need('text=Permis obtenu', 'permis non obtenu après ' + steps + ' étapes'); await check('permis');
    console.log(`${name} : permis au clavier en ${steps} touches`);
    await p.click('[data-act=vsheet]'); await p.fill('#vbud', '100'); await need('text=NL2, cave de 2', 'limite calculée'); await check('fiche');
    await p.fill('#vbud', '450'); await need('text=NL10, cave de 10', 'limite NL10 pour 450 €'); if ((await p.evaluate(() => document.activeElement.id)) !== 'vbud') errs.push(name + ' focus perdu dans la fiche');
    await p.evaluate(() => window.__S52.ACT.vproof()); await check('mesures'); await need('.vbars li', 'mesures absentes');
    await p.keyboard.press('Escape'); await need('.vhome', 'Échap ne ferme pas la séance'); await need('.panel.loop', 'boucle absente après le permis'); await check('accueil après permis');
    // Progression gardée, puis rappels le lendemain.
    await p.evaluate(() => { const s = window.__S52.state.voie; for (const k in s.k) if (s.k[k].due) s.k[k].due = '2000-01-01'; window.__S52.go('jour'); }); await need('.vhome .lead:has-text("rappels")', 'rappels non proposés');
    await p.evaluate(() => window.__S52.ACT.vrecall()); for (let i = 0; i < 80 && (await p.evaluate(() => window.__S52.voie.ses?.phase)) === 'q'; i++) { const s = await p.evaluate(() => { const x = window.__S52.voie.ses; return { a: x.a, best: x.q.best, kind: x.q.kind, h: x.q.h, ok: x.q.ok }; }); await p.keyboard.press(s.a !== null || (s.kind === 'radar' && s.h < 2) ? 'Enter' : String((s.kind === 'radar' ? s.ok[0] : s.best) + 1)); }
    await need('text=Rappels faits', 'fin des rappels'); await p.keyboard.press('Enter'); await need('.vhome', 'retour après rappels');
    // Vraies mains d'un joueur qui limpe et paie tout : la compétence se rouvre.
    await p.evaluate(() => { const T = window.TableSim, tb = new T.Table({ lineup: ['reg', 'station', 'maniaque', 'nit', 'reg'], random: window.Engine.rng(4) }); for (let h = 0; h < 220; h++) { tb.newHand(); let k = 0; while (!tb.done && k++ < 300) { tb.runBots(); if (!tb.done) tb.autoHero('station'); } } window.__S52.state.voie.err = []; for (const k in window.__S52.state.voie.k) window.__S52.state.voie.k[k].due = '2100-01-01'; window.__S52.runAnalysis(tb.exportHH(), 'real'); });
    await p.waitForTimeout(400); await p.evaluate(() => { if (window.__S52.rvState?.()?.running) window.__S52.ACT.rvstop?.(); window.__S52.go('jour'); }); await need('text=Tes vraies mains montrent une fuite', 'fuite réelle non détectée');
    // Focus conservé après un redessin, taille du texte.
    await p.evaluate(() => { const d = document.querySelector('#vterr'); if (d) d.open = true; }); await p.focus('[data-act=vgoal][data-v=live]'); await p.keyboard.press('Enter'); await p.waitForTimeout(60); if ((await p.evaluate(() => document.activeElement.dataset.v)) !== 'live') errs.push(name + ' focus perdu après un choix');
    await p.click('#zoomBtn'); await p.click('#zoomBtn'); await check('texte à 130 %'); await p.click('#zoomBtn');
    // Autres terrains : les leçons de tournoi et de salle s'ouvrent.
    for (const id of ['push', 'calljam', 'bulle', 'procedure', 'livejeu']) { await p.evaluate((i) => window.__S52.ACT.vskill({ dataset: { id: i } }), id); await check('leçon ' + id); await p.click('[data-act=vdrill]'); await check('exercice ' + id); await p.keyboard.press('2'); await p.waitForTimeout(40); await check('correction ' + id); }
    await p.reload(); await p.waitForTimeout(400); if (AXE) await p.evaluate(AXE); if (!(await p.evaluate(() => window.__S52.state.voie.permis.cash))) errs.push(name + ' permis non sauvegardé');
    // Tous les onglets.
    const tabs = await p.evaluate(() => window.__S52.TABS.map((t) => t[0])); for (const t of tabs) { await p.evaluate((x) => window.__S52.go(x), t); await p.waitForTimeout(150); await check('onglet ' + t); }
    await p.close();
  }
  await b.close();
  if (errs.length) { console.error([...new Set(errs)].join('\n')); process.exit(1); }
  console.log('ui vague 10 ok (1280 clair, 390 sombre)');
})();

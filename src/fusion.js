// Réunir deux appareils : fusionner deux sauvegardes sans rien perdre ni compter deux fois. Logique pure.
// Règle : un compteur (exercice, adversaire) vient en entier du côté qui a le plus d'essais ; les listes s'additionnent sans doublon ;
// pour le reste, la sauvegarde la plus récente l'emporte.
(function (root) {
  const isO = (x) => x && typeof x === 'object' && !Array.isArray(x), num = (x) => typeof x === 'number';
  const keyOf = (x) => (!isO(x) ? JSON.stringify(x) : x.q && x.id ? JSON.stringify([x.id, x.q.sid || '', x.q.q || '', x.q.table ? x.q.table.hero : x.q.cards, x.q.table?.board]) : x.id !== undefined ? 'i' + x.id : JSON.stringify(x));
  const weight = (x) => { if (!isO(x)) return null; for (const k of ['hands', 'n', 'games']) if (num(x[k])) return x[k]; return null; };
  const LAST = new Set(['bud', 'streak', 'done', 'ok']), LOW = new Set(['radar']); // dernier en date ; le plus bas est le meilleur
  function merge(a, b, k = '') { // a : le plus récent
    if (b === undefined || b === null) return a; if (a === undefined || a === null) return b;
    if (num(a) && num(b)) return LAST.has(k) ? a : LOW.has(k) ? Math.min(a, b) : Math.max(a, b);
    if (Array.isArray(a) && Array.isArray(b)) {
      if ([...a, ...b].every(num)) return b.length > a.length ? b : a; // suites de notes : la plus longue, jamais un mélange
      const out = b.slice(), at = new Map(out.map((x, i) => [keyOf(x), i])); for (const x of a) { const q = keyOf(x); if (at.has(q)) out[at.get(q)] = isO(x) ? merge(x, out[at.get(q)]) : x; else { at.set(q, out.length); out.push(x); } } return out;
    }
    if (isO(a) && isO(b)) {
      const wa = weight(a), wb = weight(b); if (wa !== null && wb !== null) { if (!!a.m !== !!b.m && ('p' in a || 'rt' in a)) return a.m ? a : b; return wb > wa ? b : a; }
      const o = { ...b }; for (const q of Object.keys(a)) o[q] = merge(a[q], b[q], q); return o;
    }
    return a;
  }
  const J = (s) => { try { return JSON.parse(s); } catch (e) { return undefined; } };
  // Deux sauvegardes complètes { app, date, data: { 'sigma52.xxx': texte } } → une seule.
  function dumps(mine, other) {
    if (other?.app !== 'SIGMA 52' || !other.data) throw new Error('Ce fichier n\'est pas une sauvegarde SIGMA 52.');
    const newer = String(other.date || '') > String(mine.date || ''), out = {}; for (const k of new Set([...Object.keys(mine.data), ...Object.keys(other.data)])) {
      if (!k.startsWith('sigma52.')) continue; const a = J(mine.data[k]), b = J(other.data[k]); if (a === undefined || b === undefined) { out[k] = mine.data[k] ?? other.data[k]; continue; }
      if (k === 'sigma52.settings') { out[k] = mine.data[k]; continue; } // réglages : chaque appareil garde les siens
      let m = newer ? merge(b, a) : merge(a, b);
      if (k === 'sigma52.vues') m = m.slice(-30000);
      if (k === 'sigma52.mains') { m.deb = !a.deb ? b.deb : !b.deb ? a.deb : String(b.deb.at || '') > String(a.deb.at || '') ? b.deb : a.deb; const dead = new Set([...(a.sup || []), ...(b.sup || [])]); m.sup = [...dead].slice(-300); m.list = m.list.filter((x) => !dead.has(x.id)).sort((x, y) => String(y.date || y.at || '').localeCompare(String(x.date || x.at || ''))).slice(0, 160); }
      if (k === 'sigma52.seance') { m.cur = a.cur; m.draft = a.draft || b.draft || ''; m.log = m.log.sort((x, y) => String(x.at).localeCompare(String(y.at))).slice(-120); }
      if (k === 'sigma52.voie') { m.goal = a.goal; m.err = (m.err || []).slice(-60); }
      if (k === 'sigma52.journal' && m.sessions) m.sessions.sort((x, y) => String(x.date).localeCompare(String(y.date)));
      out[k] = JSON.stringify(m);
    }
    return { app: 'SIGMA 52', version: 10, date: new Date().toISOString(), data: out };
  }
  // Ce que la fusion a apporté, en mots simples.
  function gain(before, after) { const g = (d, k, f) => { const x = J(d.data['sigma52.' + k] ?? 'null'); try { return x ? f(x) : 0; } catch (e) { return 0; } }, L = [['mains', (x) => (x.list || []).length, 'main à rejouer', 'mains à rejouer'], ['journal', (x) => (x.sessions || []).length, 'session', 'sessions'], ['voie', (x) => Object.values(x.k || {}).filter((k) => k.m).length, 'compétence validée', 'compétences validées'], ['voie', (x) => Object.values(x.motifs || {}).filter((m) => m.m).length, 'motif automatique', 'motifs automatiques'], ['notes', (x) => Object.keys(x.opponents || {}).length, 'adversaire', 'adversaires']]; return L.map(([k, f, s, p]) => { const n = g(after, k, f) - g(before, k, f); return n > 0 ? `${n} ${n > 1 ? p : s}` : null; }).filter(Boolean); }
  const api = { merge, dumps, gain };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Fusion = api;
})(typeof window !== 'undefined' ? window : globalThis);

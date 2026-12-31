// Lire une table : reconnaître une main, un tableau, l'habitude d'un joueur, puis en tirer une conclusion et agir.
// Logique pure. Les habitudes sont mesurées sur des mains simulées (tools/build_habits.js → habits_data.js) ; l'ordre des essais suit
// la justesse et la vitesse de réponse (séquençage adaptatif de Mettler et Kellman), jusqu'à ce que la reconnaissance soit rapide.
(function (root) {
  const req = (g, f) => root[g] || (typeof require !== 'undefined' ? (() => { try { return require(f); } catch (e) { return null; } })() : null);
  const E = req('Engine', './engine.js'), B = req('Board', './board.js'), TS = req('TableSim', './table.js'), PB = req('Playbook', './playbook.js');
  const DATA = () => req('HabitsData', './habits_data.js');

  // ================= Lignes de jeu =================
  // Rôle avant le flop : L limpe, C paie une relance, O ouvre, T sur-relance, X parole en grosse blinde.
  // Rue : x parole, c paie, s petite mise (< 48 % du pot), m moyenne, b grosse (≥ 75 %), r relance, k parole puis relance.
  const PRE = { L: 'entre en payant la blinde', C: 'paie une relance', O: 'ouvre en relançant', T: 'sur-relance', X: 'dit parole en grosse blinde' };
  const TOK = { x: 'dit parole', c: 'paie', s: 'mise petit', m: 'mise la moitié ou les deux tiers du pot', b: 'mise gros', r: 'relance', k: 'dit parole puis relance' };
  const ST = ['au flop', 'au turn', 'à la river'], CATS = ['tres', 'forte', 'moyenne', 'faible', 'tirage', 'rien'];
  const CAT_FR = { tres: 'double paire ou mieux', forte: 'top paire solide ou overpaire', moyenne: 'une paire moyenne', faible: 'une petite paire', tirage: 'un tirage', rien: 'rien' };
  function catOf(cards, board) { const L = PB.level(cards, board); return L.lv === 'monstre' ? 0 : L.lv === 'forte' ? 1 : L.outs >= 8 && L.lv !== 'moyenne' ? 4 : L.lv === 'moyenne' ? 2 : L.lv === 'faible' ? 3 : 5; }
  // seq : [{ i, street, final }] ; acts du joueur dans le même ordre, avec size (part du pot) et toCall.
  function preRole(seq, i) { let raised = 0, role = null; for (const s of seq) { if (s.street !== 'pre') break; if (s.i === i) { if (s.final === 'raise') role = raised ? 'T' : 'O'; else if (s.final === 'call') { if (!role || role === 'L') role = raised ? 'C' : 'L'; } else if (s.final === 'check' && !role) role = 'X'; else if (s.final === 'fold') return null; } if (s.final === 'raise') raised++; } return role; }
  function streetTok(acts) { let t = null; for (const a of acts) { if (a.final === 'fold') return 'f'; const k = a.final === 'check' ? 'x' : a.final === 'call' ? 'c' : a.toCall > 1e-9 ? (t === 'x' ? 'k' : 'r') : a.size < 0.48 ? 's' : a.size < 0.75 ? 'm' : 'b'; if (t === null || t === 'x' || k === 'r' || k === 'k') t = k; } return t; }
  // Ligne du joueur i jusqu'à maintenant : « L|c|c|b ». null s'il n'a pas encore agi sur la dernière rue jouée.
  function lineOf(t, i) { const role = preRole(t.seq, i); if (!role) return null; const out = [role]; for (const st of ['flop', 'turn', 'river']) { const a = t.players[i].acts.filter((x) => x.street === st); if (!a.length) break; const k = streetTok(a); if (k === 'f') return null; out.push(k); } return out.join('|'); }
  const words = (line) => { const [p, ...s] = line.split('|'); return [cap(PRE[p])].concat(s.map((k, i) => `${TOK[k]} ${ST[i]}`)).join(', '); };
  const cap = (s) => s[0].toUpperCase() + s.slice(1);

  // ================= Motifs : mains, tableaux, cartes qui tombent =================
  // n : nom ; v : ce que ça vaut ; a : ce que tu fais ; c : motifs que l'on confond avec lui.
  const M = {}, add = (g, id, n, v, a, c) => { M[id] = { id, g, n, v, a, c: c.split(' ') }; };
  // -- Ta main
  add('main', 'qf', 'Quinte flush', 'Cinq cartes qui se suivent, même couleur. Presque imbattable.', 'Fais grossir le pot à chaque rue.', 'couleur_max suite_max couleur full');
  add('main', 'carre', 'Carré', 'Quatre cartes identiques.', 'Mise normalement : il ne peut pas te croire.', 'full brelan_vu brelan_cache');
  add('main', 'full', 'Full', 'Un brelan et une paire. Bat couleurs et suites.', 'Mise gros. Attention seulement au full plus haut sur deux paires au tableau.', 'brelan_vu double_tableau carre double_2');
  add('main', 'couleur_max', 'Couleur max', 'Tu tiens la plus haute carte possible de la couleur.', 'Mise gros, relance : les couleurs plus basses paient.', 'couleur couleur_4 tc_max');
  add('main', 'couleur', 'Couleur, pas la plus haute', 'Très forte, mais une couleur plus haute existe.', 'Mise. Si un joueur passif relance à la river, contente-toi de payer.', 'couleur_max couleur_4 tc');
  add('main', 'couleur_4', 'Couleur avec quatre au tableau', 'Une seule de tes cartes sert. Toute carte plus haute de la couleur te bat.', 'Petite carte : paie peu. Grosse carte : mise.', 'couleur couleur_max tc_1');
  add('main', 'suite_max', 'Suite max', 'La plus haute suite possible sur ce tableau.', 'Mise gros tant que le tableau n\'est ni pairé ni d\'une seule couleur.', 'suite_basse suite_1 oesd');
  add('main', 'suite_basse', 'Suite par le bas', 'Une suite, mais une plus haute est possible.', 'Mise, puis ralentis si on te relance gros.', 'suite_max suite_1 oesd');
  add('main', 'suite_1', 'Suite avec une seule carte', 'Quatre cartes se suivent au tableau : beaucoup de joueurs ont la même.', 'Souvent un partage. Mise moyen, pas de gros pot.', 'suite_max suite_basse ventrale');
  add('main', 'brelan_cache', 'Brelan caché', 'Ta paire servie a trouvé sa troisième carte. Personne ne le voit.', 'Mise dès maintenant, gros. C\'est la main qui gagne les tapis.', 'brelan_vu overpaire double_2');
  add('main', 'brelan_vu', 'Brelan visible', 'La paire est au tableau, tu as la troisième.', 'Mise, en surveillant ta carte à côté : il peut avoir le même brelan.', 'brelan_cache double_tableau full');
  add('main', 'double_2', 'Double paire avec tes deux cartes', 'Tes deux cartes ont touché.', 'Mise gros tout de suite : une carte peut la gâcher.', 'double_tableau top_bon brelan_cache');
  add('main', 'double_annulee', 'Double paire annulée', 'Une paire plus haute est tombée au tableau : ta petite paire ne compte plus.', 'Ta main vaut maintenant une paire. Parole.', 'double_2 double_tableau full');
  add('main', 'double_tableau', 'Ta paire plus celle du tableau', 'Affiché « double paire », mais la paire du tableau est à tout le monde.', 'Compte-la comme une seule paire.', 'double_2 brelan_vu overpaire top_bon');
  add('main', 'overpaire', 'Overpaire', 'Paire servie plus haute que tout le tableau.', 'Mise trois rues contre un fish. Couche si un passif relance au turn ou à la river.', 'top_bon brelan_cache paire_entre');
  add('main', 'top_bon', 'Top paire, bonne carte à côté', 'La main qui rapporte le plus souvent.', 'Mise deux tiers du pot, plusieurs rues.', 'top_faible overpaire deuxieme');
  add('main', 'top_faible', 'Top paire, petite carte à côté', 'Bonne, mais une autre top paire te bat souvent.', 'Une ou deux mises, puis parole.', 'top_bon deuxieme petite');
  add('main', 'deuxieme', 'Deuxième paire', 'Bat les bluffs et les petites paires.', 'Paie une fois, vise l\'abattage.', 'top_faible petite paire_entre');
  add('main', 'paire_entre', 'Paire servie, une carte au-dessus', 'Une seule carte du tableau te dépasse.', 'Petite mise ou parole. Ne paie pas trois fois.', 'overpaire sous_paire deuxieme');
  add('main', 'sous_paire', 'Paire servie sous le tableau', 'Presque rien : deux cartes seulement t\'améliorent.', 'Parole, puis couche.', 'paire_entre petite rien');
  add('main', 'petite', 'Petite paire', 'La plus basse carte du tableau a touché.', 'Une petite mise au flop se paie, pas plus.', 'deuxieme sous_paire top_faible');
  // -- Tirages
  add('tirage', 'combo', 'Tirage couleur et suite', 'Jusqu\'à 15 cartes utiles : souvent favori même contre une paire.', 'Mise ou relance : tu gagnes de deux façons.', 'tc oesd tc_max');
  add('tirage', 'paire_couleur', 'Paire et tirage couleur', 'Une main qui gagne déjà parfois, plus 9 cartes.', 'Joue-la fort au flop.', 'tc combo deuxieme');
  add('tirage', 'paire_suite', 'Paire et tirage suite', 'Une paire, plus 8 cartes pour la suite.', 'Paie sans hésiter, relance parfois.', 'oesd combo deuxieme');
  add('tirage', 'tc_max', 'Tirage couleur max', '9 cartes utiles, et la meilleure couleur si elle vient.', 'Paie un bon prix, relance un joueur qui se couche.', 'tc combo tc_1');
  add('tirage', 'tc', 'Tirage couleur', '9 cartes utiles, environ 18 % par carte.', 'Paie jusqu\'à un tiers du pot environ, un peu plus contre un fish.', 'tc_max tc_1 combo backdoor');
  add('tirage', 'tc_1', 'Tirage couleur avec une carte', 'Trois cartes de la couleur au tableau, une chez toi.', 'Avec l\'as : ça se paie. Avec une petite : couche.', 'tc couleur backdoor');
  add('tirage', 'oesd', 'Suite par les deux bouts', '8 cartes utiles, environ 16 % par carte.', 'Paie un bon prix.', 'ventrale double_ventrale combo');
  add('tirage', 'double_ventrale', 'Double ventrale', 'Deux trous différents à remplir : 8 cartes, comme par les deux bouts, mais bien cachée.', 'Joue-la comme un tirage par les deux bouts.', 'oesd ventrale combo');
  add('tirage', 'ventrale', 'Suite par le milieu', '4 cartes utiles, environ 8 % par carte.', 'Couche face à une mise normale.', 'oesd double_ventrale deux_hautes');
  add('tirage', 'backdoor', 'Couleur en deux cartes', 'Il en faut deux de suite : environ 4 %.', 'Un petit plus, jamais une raison de payer.', 'tc tc_1 deux_hautes');
  add('tirage', 'deux_hautes', 'Deux cartes hautes', 'Rien pour l\'instant, 6 cartes pour faire top paire.', 'Mise une fois si tu as relancé, sinon couche.', 'hauteur_as rien ventrale');
  add('tirage', 'hauteur_as', 'Hauteur as', 'Bat seulement les tirages et les bluffs.', 'Abattage gratuit si possible, pas plus.', 'deux_hautes rien top_faible');
  add('tirage', 'rien', 'Rien du tout', 'Pas de paire, pas de tirage.', 'Abandonne.', 'deux_hautes hauteur_as backdoor');
  add('tirage', 'tableau_joue', 'Le tableau joue', 'Tes deux cartes ne servent pas : au mieux, partage.', 'Ne mets plus rien, sauf si lui peut se coucher.', 'rien hauteur_as suite_1 double_tableau');
  // -- Tableaux de flop
  add('tableau', 'f_brelan', 'Brelan au tableau', 'Tout le monde l\'a. Les paires servies deviennent des fulls.', 'Petite mise souvent, elle fait coucher les cartes hautes.', 'f_paire_h f_paire_b');
  add('tableau', 'f_paire_h', 'Tableau pairé, haut', 'Peu de mains touchent. Celles qui touchent sont énormes.', 'Si tu as relancé : petite mise.', 'f_paire_b f_trois_hautes f_brelan');
  add('tableau', 'f_paire_b', 'Tableau pairé, bas', 'Presque personne n\'a touché.', 'Si tu as relancé : petite mise, très souvent.', 'f_paire_h f_sec f_brelan');
  add('tableau', 'f_mono', 'Une seule couleur', 'Une couleur est déjà possible.', 'Ralentis sans carte haute de la couleur.', 'f_as_tirage f_connecte_h f_connecte_b');
  add('tableau', 'f_trois_hautes', 'Trois grosses cartes', 'Touche les ranges de ceux qui paient et de ceux qui relancent. Suites possibles.', 'Mise gros avec double paire ou mieux, prudence avec une paire.', 'f_connecte_h f_paire_h f_as_sec');
  add('tableau', 'f_as_sec', 'As haut et sec', 'Celui qui a relancé a plus souvent l\'as.', 'Une mise gagne souvent le pot.', 'f_as_tirage f_roi_sec f_sec');
  add('tableau', 'f_as_tirage', 'As haut avec tirage couleur', 'L\'as t\'avantage, mais les tirages paient.', 'Mise plus gros avec tes as.', 'f_as_sec f_mono f_connecte_h');
  add('tableau', 'f_roi_sec', 'Roi ou dame haut et sec', 'Une top paire y est solide : peu de tirages.', 'Mise ta top paire tranquillement.', 'f_as_sec f_sec f_trois_hautes');
  add('tableau', 'f_connecte_h', 'Cartes qui se suivent, hautes', 'Suites, doubles paires et gros tirages partout.', 'Mise gros tes vraies mains, abandonne le reste.', 'f_trois_hautes f_connecte_b f_as_tirage');
  add('tableau', 'f_connecte_b', 'Cartes qui se suivent, basses', 'Avantage à celui qui a payé dans les blindes.', 'Parole plus souvent, même avec une grosse paire à plusieurs.', 'f_connecte_h f_sec f_paire_b');
  add('tableau', 'f_sec', 'Bas et sec', 'Personne n\'a grand-chose.', 'Tes paires servies sont en tête : mise.', 'f_roi_sec f_paire_b f_connecte_b');
  // -- Carte qui tombe au turn ou à la river
  add('carte', 'c_couleur', 'La couleur rentre', 'Une troisième carte de la même couleur.', 'Un passif qui se met à miser l\'a. Ralentis.', 'c_couleur4 c_suite c_brique');
  add('carte', 'c_couleur4', 'Quatrième carte de la couleur', 'Une seule carte suffit pour la couleur.', 'Sans carte haute de la couleur, ton brelan ne vaut plus une grosse mise.', 'c_couleur c_suite c_paire_h');
  add('carte', 'c_suite', 'Une suite devient possible', 'Deux cartes précises font maintenant une suite.', 'Demande-toi s\'il jouait ces cartes-là.', 'c_couleur c_haute c_brique');
  add('carte', 'c_paire_h', 'La plus haute carte se double', 'Celui qui avait top paire a un brelan.', 'S\'il payait et se met à miser : crois-le.', 'c_paire_b c_haute c_brique');
  add('carte', 'c_paire_b', 'Une petite carte se double', 'Change peu de choses, sauf pour les doubles paires.', 'Continue ton plan.', 'c_paire_h c_brique c_suite');
  add('carte', 'c_haute', 'Une carte plus haute que tout', 'Ta top paire devient deuxième paire.', 'Bonne carte pour miser si tu as relancé avant le flop.', 'c_paire_h c_suite c_brique');
  add('carte', 'c_brique', 'Une carte sans effet', 'Aucun tirage n\'arrive, rien ne change.', 'Celui qui était devant l\'est toujours : mise encore.', 'c_paire_b c_haute c_suite');
  // -- La meilleure main possible
  const NUT = { n_brelan: ['Un brelan', 'Ni suite, ni couleur, ni paire au tableau.'], n_suite: ['Une suite', 'Trois cartes assez proches, pas trois de la même couleur, pas de paire.'], n_couleur: ['Une couleur', 'Trois cartes de la même couleur, trop éloignées pour une quinte flush.'], n_carre: ['Un carré', 'Le tableau est pairé : carré et fulls existent.'], n_qf: ['Une quinte flush', 'Trois cartes proches et de la même couleur.'] };
  for (const k in NUT) add('max', k, NUT[k][0], NUT[k][1], 'Compare toujours ta main à ce maximum avant de mettre ton tapis.', Object.keys(NUT).filter((x) => x !== k).join(' '));
  const GROUPS = { main: 'Ta main', tirage: 'Tirages et mains sans paire', tableau: 'Le flop', carte: 'La carte qui tombe', max: 'La meilleure main possible', habit: 'Habitudes des joueurs' };
  const ASK = { main: 'Qu\'as-tu ?', tirage: 'Qu\'as-tu ?', tableau: 'Quel genre de flop ?', carte: 'Que change la dernière carte ?', max: 'Quelle est la meilleure main possible ici ?' };

  const rk = (c) => c >> 2, su = (c) => c & 3, uniq = (a) => [...new Set(a)];
  const mask = (L) => L.reduce((m, c) => m | (1 << rk(c)), 0), WIN = Array.from({ length: 10 }, (_, k) => (k === 0 ? 0b1000000001111 : 31 << (k - 1)));
  const pop = (x) => { let n = 0; while (x) { x &= x - 1; n++; } return n; };
  const topStraight = (m) => { for (let k = 9; k >= 0; k--) if ((m & WIN[k]) === WIN[k]) return k; return -1; };
  const suitN = (L) => { const n = [0, 0, 0, 0]; L.forEach((c) => n[su(c)]++); return n; };
  // Plus haute suite atteignable avec deux cartes privées quelconques.
  const maxStraight = (b) => { const m = mask(b); for (let k = 9; k >= 0; k--) if (pop(m & WIN[k]) >= 3) return k; return -1; };
  function motifMain(h, b) {
    const k = B.classify(h, b), all = [...h, ...b], n = suitN(b), pocket = rk(h[0]) === rk(h[1]), br = b.map(rk), top = Math.max(...br), paired = uniq(br).length < br.length;
    if (b.length === 5 && E.evaluate(all) === E.evaluate(b)) return 'tableau_joue';
    if (k.made === 0) return 'qf'; if (k.made === 1) return 'carre'; if (k.made === 2) return 'full';
    if (k.made === 3) { const s = n.findIndex((x) => x >= 3), mine = h.filter((c) => su(c) === s).map(rk), hi = Math.max(...mine); let best = 12; while (b.some((c) => su(c) === s && rk(c) === best)) best--; return hi === best ? 'couleur_max' : n[s] >= 4 ? 'couleur_4' : 'couleur'; }
    if (k.made === 4) { const t = topStraight(mask(all)), used = WIN[t] & ~mask(b); return pop(used) < 2 ? 'suite_1' : t === maxStraight(b) ? 'suite_max' : 'suite_basse'; }
    if (k.made === 5) return 'brelan_cache'; if (k.made === 6) return 'brelan_vu'; if (k.made === 7) { if (!paired) return 'double_2'; const bp = Math.max(...br.filter((x, i) => br.indexOf(x) !== i)), lo = Math.min(...h.map(rk)); return bp < lo ? 'double_2' : bp > lo && b.length > 3 && uniq(b.slice(0, 3).map(rk)).length === 3 ? 'double_annulee' : null; }
    const fd = k.draws.includes(0), oe = k.draws.includes(1), gut = k.draws.includes(2);
    if (k.made < 12) {
      if (fd && b.length < 5 && n.some((x) => x === 2) && su(h[0]) === su(h[1])) return 'paire_couleur'; if (oe && !fd) return 'paire_suite';
      if (fd || (oe && fd)) return null; if (paired) return 'double_tableau';
      if (k.made === 8) return 'overpaire'; if (k.made === 9) { const x = Math.max(...h.map(rk).filter((r) => r !== top), -1); return x >= 9 ? 'top_bon' : x <= 7 ? 'top_faible' : null; }
      if (pocket) { const over = uniq(br).filter((r) => r > rk(h[0])).length; return over === 1 ? 'paire_entre' : over >= 2 ? 'sous_paire' : null; }
      const s = uniq(br).sort((x, y) => y - x), hit = h.map(rk).find((r) => br.includes(r)); return hit === s[1] ? 'deuxieme' : hit === s[s.length - 1] ? 'petite' : null;
    }
    if (paired && b.length < 5 && (fd || oe || gut)) return null;
    if (fd) { const s = suitN(all).findIndex((x) => x === 4), mine = h.filter((c) => su(c) === s); if (oe || gut) return mine.length === 2 ? 'combo' : null; if (mine.length === 1) return 'tc_1'; let best = 12; while (b.some((c) => su(c) === s && rk(c) === best)) best--; return Math.max(...mine.map(rk)) === best ? 'tc_max' : 'tc'; }
    if (oe) { const m = mask(all); let run = false; for (let i = 1; i <= 8; i++) if (((m >> i) & 15) === 15) run = true; return run ? 'oesd' : 'double_ventrale'; }
    if (gut) return h.every((c) => rk(c) > top) ? null : 'ventrale';
    if (b.length === 3 && su(h[0]) === su(h[1]) && n[su(h[0])] === 1) return h.every((c) => rk(c) > top) ? null : 'backdoor';
    if (b.length === 5 && !h.some((c) => rk(c) === 12)) return 'rien'; if (h.every((c) => rk(c) > top)) return 'deux_hautes'; if (h.some((c) => rk(c) === 12) && top < 12) return 'hauteur_as'; return 'rien';
  }
  function motifFlop(b) {
    const r = b.map(rk).sort((x, y) => y - x), n = Math.max(...suitN(b)), u = uniq(r); if (u.length === 1) return 'f_brelan'; if (u.length === 2) return n === 3 ? null : (r[0] === r[1] ? r[0] : r[1]) >= 8 ? 'f_paire_h' : 'f_paire_b';
    if (n === 3) return 'f_mono'; if (r[2] >= 8) return 'f_trois_hautes'; const span = r[0] - r[2]; if (span <= 3) return r[0] >= 8 ? 'f_connecte_h' : 'f_connecte_b'; if (span === 4) return null;
    if (r[0] === 12) return r[1] <= 8 ? (n === 1 ? 'f_as_sec' : 'f_as_tirage') : null; if (n > 1) return null; if (r[0] >= 10) return r[1] <= 7 && r[1] - r[2] >= 2 ? 'f_roi_sec' : null; return r[0] <= 7 && r[0] - r[1] >= 2 && r[1] - r[2] >= 2 ? 'f_sec' : null;
  }
  function motifCarte(b) {
    const p = b.slice(0, -1), c = b[b.length - 1], n0 = suitN(p), n1 = suitN(b), r = p.map(rk), hi = Math.max(...r); if (uniq(r).length < r.length) return null;
    const fl = n1[su(c)] >= 3 && n0[su(c)] < n1[su(c)], pair = r.includes(rk(c)), s0 = maxStraight(p), s1 = maxStraight(b), st = s1 >= 0 && s0 < 0; if ((fl ? 1 : 0) + (pair ? 1 : 0) + (st ? 1 : 0) > 1) return null;
    if (fl) return n1[su(c)] === 4 ? 'c_couleur4' : n1[su(c)] === 3 ? 'c_couleur' : null; if (pair) return rk(c) === hi ? 'c_paire_h' : 'c_paire_b'; if (st) return 'c_suite'; if (s1 > s0) return null; return rk(c) > hi ? 'c_haute' : rk(c) < hi - 1 && s1 < 0 ? 'c_brique' : null;
  }
  function motifMax(b) {
    const n = suitN(b), s = n.findIndex((x) => x >= 3); if (s >= 0 && maxStraight(b.filter((c) => su(c) === s)) >= 0) return 'n_qf'; if (uniq(b.map(rk)).length < b.length) return 'n_carre'; if (s >= 0) return 'n_couleur'; return maxStraight(b) >= 0 ? 'n_suite' : 'n_brelan';
  }
  const DECK = Array.from({ length: 52 }, (_, i) => i);
  function deal(n, r) { const d = DECK.slice(); for (let i = 0; i < n; i++) { const j = i + ((r() * (52 - i)) | 0); [d[i], d[j]] = [d[j], d[i]]; } return d.slice(0, n); }
  // Une situation qui montre le motif demandé. Les mains rares demandent plus de tirages ; on en garde en réserve au passage.
  const stock = {};
  function show(id, r = Math.random) {
    const m = M[id], g = m.g; if (stock[id]?.length > 3 && r() < 0.7) return stock[id].splice((r() * stock[id].length) | 0, 1)[0];
    for (let q = 0; q < 60000; q++) {
      let x, k; if (g === 'main' || g === 'tirage') { const len = id === 'tableau_joue' ? 5 : id === 'backdoor' ? 3 : 3 + ((r() * (g === 'tirage' && !['rien', 'hauteur_as', 'deux_hautes'].includes(id) ? 2 : 3)) | 0), d = deal(2 + len, r); x = { h: d.slice(0, 2).sort((a, b) => b - a), b: d.slice(2) }; k = motifMain(x.h, x.b); if (['suite_1', 'couleur_4'].includes(k) && len < 4) k = null; }
      else if (g === 'tableau') { x = { b: deal(3, r) }; k = motifFlop(x.b); } else if (g === 'carte') { x = { b: deal(r() < 0.6 ? 4 : 5, r), last: true }; k = motifCarte(x.b); } else { x = { b: deal(3 + ((r() * 3) | 0), r) }; k = motifMax(x.b); }
      if (k === id) return x; if (k && M[k].g === g && (stock[k] = stock[k] || []).length < 12) stock[k].push(x);
    }
    return null;
  }
  const mix = (a, r) => { for (let i = a.length - 1; i > 0; i--) { const j = (r() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };

  // ================= Habitudes des joueurs =================
  const TY = { station: 'Fish passif', maniaque: 'Maniaque', nit: 'Joueur serré', reg: 'Régulier' }, G3 = ['Une vraie main : top paire solide ou mieux', 'Une paire moyenne, petite, ou un tirage', 'Rien'];
  const dist = (type, line) => { const h = DATA()?.h; return h ? h[type + ':' + line] || null : null; };
  const three = (d) => [(d[0] + d[1]) / 1000, (d[2] + d[3] + d[4]) / 1000, d[5] / 1000];
  // La conclusion à tirer d'une ligne : elle dépend de ce qu'il tient et de sa dernière action.
  const CONC = {
    enorme: 'Il a double paire ou mieux : couche une seule paire.', vraie: 'Il a une vraie main : paie seulement avec une bonne top paire ou mieux.', bluff: 'Il mise souvent sans grand-chose : paie avec tes paires.', melange: 'Il peut tout avoir : paie avec top paire, couche les petites paires.',
    paierien: 'Il paie avec presque rien : mise encore, dès que tu as une bonne paire.', paiemoyen: 'Il a une paire moyenne ou un tirage : fais-le payer avec top paire ou mieux.', paiefort: 'Il a déjà une bonne main : ralentis avec une seule paire.',
    abandon: 'Il n\'a le plus souvent rien : mise tes paires, elles sont devant.', calme: 'Il a une main moyenne qu\'il veut montrer : mise pour la valeur avec mieux qu\'une deuxième paire.', piege: 'Il garde parfois une grosse main : ne te crois pas gagnant trop vite.',
  };
  function conclusion(d, line) {
    const [F, Mi, R] = three(d), t = line.split('|').pop(), T = d[0] / 1000;
    if ('smbrk'.includes(t)) return T >= 0.5 ? 'enorme' : F >= 0.55 ? 'vraie' : R + d[4] / 1000 >= 0.45 ? 'bluff' : 'melange';
    if (t === 'c') return F >= 0.45 ? 'paiefort' : R >= 0.45 ? 'paierien' : 'paiemoyen';
    return F >= 0.3 ? 'piege' : R >= 0.45 ? 'abandon' : 'calme';
  }
  // Habitudes nettes : assez d'observations, une réponse dominante. Triées des plus fréquentes aux plus rares.
  let HAB = null;
  function habits() {
    if (HAB) return HAB; const D = DATA(); if (!D) return []; HAB = [];
    for (const [k, v] of Object.entries(D.h)) { const [ty, line] = k.split(':'); if (ty === '?' || !line.includes('|') || v[6] < 1000) continue; const g = three(v), o = g.slice().sort((a, b) => b - a); if (o[0] < 0.5 || o[0] - o[1] < 0.15) continue; HAB.push({ id: 'p:' + k, g: 'habit', ty, line, d: v, n: `${TY[ty]} : ${words(line).toLowerCase()}`, share: g, best: g.indexOf(o[0]), conc: conclusion(v, line), N: v[6] }); }
    HAB.sort((a, b) => b.N - a.N); return HAB;
  }
  // Comportements vus en salle ou en ligne. Ils viennent de l'expérience partagée des joueurs, pas de nos mesures : sûreté indiquée pour chacun.
  const SG = ['Une très bonne main', 'Une main moyenne ou un tirage', 'Pas grand-chose', 'Rien de fiable'], SALLE = {}, SF = { 3: 'Signe solide', 2: 'Signe utile, à confirmer', 1: 'Signe faible' };
  [['s_limp', 'Il paie juste la blinde, main après main', 1, 3, 'Il veut voir des flops avec des mains moyennes. Relance tes bonnes mains pour jouer seul contre lui.'],
    ['s_limprr', 'Il paie la blinde, puis sur-relance quand on relance', 0, 3, 'Le piège classique avec as ou rois. Couche presque tout.'],
    ['s_reveil', 'Il n\'a rien relancé depuis une heure et relance la river', 0, 3, 'Un joueur passif qui se réveille ne bluffe presque jamais. Couche une paire.'],
    ['s_enorme', 'Avant le flop, il relance trois fois plus que d\'habitude', 0, 2, 'Souvent une paire qu\'il a peur de jouer, comme valets ou dix. Joue contre une main forte mais pas la meilleure.'],
    ['s_mini', 'Il mise une toute petite somme en premier au flop', 1, 2, 'Il achète une carte pas chère. Relance avec top paire ou mieux.'],
    ['s_escalier', 'Ses mises grossissent à chaque rue, sans hésiter', 0, 2, 'Il construit un pot. Une seule paire ne suffit plus à la river.'],
    ['s_paievite', 'Il paie instantanément', 1, 2, 'Il n\'a pas pensé à relancer : paire moyenne ou tirage. Mise encore si la carte suivante ne l\'aide pas.'],
    ['s_longr', 'Il réfléchit longtemps, puis relance', 0, 2, 'Il se demandait combien te prendre. Prudence avec une paire.'],
    ['s_paroleinst', 'Il dit parole à la seconde où c\'est son tour', 2, 2, 'Il a déjà renoncé. Une mise prend souvent le pot.'],
    ['s_tremble', 'Ses mains tremblent en posant une grosse mise', 0, 2, 'C\'est plus souvent l\'excitation d\'une grosse main que la peur d\'un bluff.'],
    ['s_jetons', 'Le flop tombe, il regarde aussitôt ses jetons', 0, 2, 'Il a touché et pense déjà à miser. Méfie-toi s\'il dit ensuite parole.'],
    ['s_recarte', 'Trois cartes de la même couleur tombent, il vérifie ses cartes', 1, 2, 'Avec une couleur faite, il s\'en souviendrait. Il cherche s\'il a une carte de la couleur.'],
    ['s_plainte', 'Il soupire « allez, je paie pour voir » et il relance', 0, 3, 'Joue la faiblesse, montre la force. Crois l\'action, pas les mots.'],
    ['s_silence', 'Il parlait beaucoup, il se tait et mise gros', 0, 2, 'Son attention s\'est fixée sur un gros pot. Prudence.'],
    ['s_prepare', 'Il attrape ses jetons bien avant son tour, en te regardant', 1, 1, 'Il essaie souvent de te décourager de miser. Ta bonne main mise quand même.'],
    ['s_bras', 'Il pose sa mise d\'un geste fluide, sûr de lui', 3, 1, 'Une étude de 2013 trouve un lien entre geste fluide et bonne main, mais sa méthode est contestée. N\'en fais pas un argument.'],
    ['s_visage', 'Il a l\'air inquiet', 3, 1, 'Dans la même étude, juger d\'après le visage seul faisait moins bien que le hasard. Regarde les mises.'],
    ['s_montre', 'Il montre ses bluffs à la table', 0, 1, 'Il prépare le terrain pour être payé plus tard. Sa prochaine grosse mise sera souvent vraie.'],
    ['s_tapis', 'En ligne, il est assis avec 37 bb et ne recharge pas', 2, 2, 'Ce n\'est pas une main, c\'est un joueur : souvent un occasionnel. Bonne cible.'],
    ['s_tilt', 'Il vient de perdre un gros pot et joue toutes les mains', 2, 3, 'Il joue trop large pour se refaire. Attends une vraie main et paie-le.'],
    ['s_cible', 'Il ne mise gros qu\'avec ses grosses mains, tu l\'as vu deux fois', 0, 3, 'Une taille qui trahit la main vaut de l\'or. Couche contre la grosse, attaque la petite.'],
    ['s_blinde', 'En grosse blinde, il défend tout et abandonne au flop', 2, 2, 'Relance petit avant le flop, mise petit au flop : il se couche.'],
    ['s_3max', 'Le relanceur habituel dit parole sur un flop avec un as', 2, 1, 'Il n\'a souvent pas l\'as, mais il peut piéger. Une petite mise pose la question.'],
    ['s_chrono', 'En ligne, il laisse filer tout son temps puis se couche', 3, 1, 'Il joue peut-être quatre tables. Le temps de réponse en ligne ment souvent.']].forEach(([id, n, ok, f, a]) => (SALLE[id] = { id, g: 'salle', n, ok, f, a }));
  GROUPS.salle = 'Comportements en salle et en ligne';
  const byId = (id) => (SALLE[id] ? SALLE[id] : id.startsWith('p:') ? habits().find((x) => x.id === id) : M[id]);

  // ================= Essais rapides =================
  function trial(id, r = Math.random) {
    const m = byId(id); if (!m) return null;
    if (m.g === 'salle') return { id, g: 'salle', q: m.n, sub: 'Qu\'est-ce que ça annonce ?', opts: SG.slice(), ok: m.ok, v: SF[m.f] + '.', a: m.a };
    if (m.g === 'habit') return { id, g: 'habit', ty: m.ty, line: m.line, q: 'Que tient-il le plus souvent ?', opts: G3.slice(), ok: m.best, d: m.d, share: m.share, conc: CONC[m.conc] };
    const x = show(id, r); if (!x) return null; const sure = (k) => M[k] && k !== id, near = mix(m.c.filter(sure), r).slice(0, 3), pool = Object.values(M).filter((z) => z.g === m.g && z.id !== id && !near.includes(z.id)).map((z) => z.id); while (near.length < 3 && pool.length) near.push(pool.splice((r() * pool.length) | 0, 1)[0]);
    const o = m.g === 'max' ? ['n_brelan', 'n_suite', 'n_couleur', 'n_carre', 'n_qf'] : mix([id, ...near], r); return { id, g: m.g, ...x, q: ASK[m.g], opts: o.map((k) => M[k].n), ok: o.indexOf(id), v: m.v, a: m.a };
  }

  // ================= Séquençage par justesse et vitesse =================
  // Un motif en retard, raté ou lent passe devant ; trois réussites rapides de suite le rendent « automatique », puis il revient à 1, 4, 10, 30 jours.
  const FAST = { main: 4, tirage: 5, tableau: 4, carte: 5, max: 6, habit: 7, salle: 6 }, IV = [1, 4, 10, 30], ACTIVE = 8;
  const packs = { cartes: () => Object.keys(M), habits: () => habits().map((h) => h.id), salle: () => Object.keys(SALLE) };
  const auto = (x) => !!(x && x.m);
  function nextMotif(st, pack, today, r = Math.random) {
    const ids = packs[pack](), S = (st.motifs = st.motifs || {}), T = (st.mt = st.mt || 0), live = ids.filter((id) => S[id] && !S[id].m), due = ids.filter((id) => auto(S[id]) && S[id].due <= today), fresh = ids.filter((id) => !S[id]), last = st.mlast;
    const score = (id) => { const x = S[id], N = T - x.t; if (N < 2) return -1; const err = x.run === 0 ? 1 : 0; return 0.1 * (N - 1) * (1.1 * Math.log(Math.max(1.1, x.rt / 1.7)) * (1 - err) + 20 * err) + r() * 0.2; };
    const cand = live.filter((id) => id !== last).map((id) => [score(id), id]).sort((a, b) => b[0] - a[0]), best = cand[0]; if (best && best[0] > 1.5) return best[1];
    if (due.length && r() < 0.4) return due[(r() * due.length) | 0];
    if (live.length < ACTIVE && fresh.length) { const first = pack === 'cartes' ? mixGroups(fresh, r) : fresh[0]; return first; }
    if (best) return best[1]; if (due.length) return due[0]; if (fresh.length) return fresh[0]; return ids.filter((id) => id !== last)[(r() * (ids.length - 1)) | 0];
  }
  // Les groupes s'alternent dès le début : comparer des cas différents apprend plus vite que répéter le même.
  const ORDER = { main: ['top_bon', 'deuxieme', 'overpaire', 'brelan_cache', 'double_2', 'petite', 'top_faible', 'paire_entre'], tirage: ['tc', 'oesd', 'ventrale', 'deux_hautes', 'rien'], tableau: ['f_as_sec', 'f_paire_b', 'f_mono', 'f_connecte_h'], carte: ['c_couleur', 'c_brique', 'c_haute'], max: ['n_brelan', 'n_suite'] };
  function mixGroups(fresh, r) { const g = Object.keys(ORDER)[(r() * 5) | 0], L = fresh.filter((id) => M[id].g === g); if (!L.length) return fresh[(r() * fresh.length) | 0]; return ORDER[g].find((id) => L.includes(id)) || L[(r() * L.length) | 0]; }
  function addDay(d, n) { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }
  function score(st, id, ok, sec, today) {
    const S = (st.motifs = st.motifs || {}), x = (S[id] = S[id] || { n: 0, ok: 0, run: 0, rt: 8, t: 0 }), fast = sec <= FAST[byId(id)?.g || 'main']; st.mt = (st.mt || 0) + 1; st.mlast = id; x.n++; x.t = st.mt; if (ok) { x.ok++; x.run++; x.rt = +(x.n === 1 ? sec : x.rt * 0.6 + Math.min(30, sec) * 0.4).toFixed(2); x.f = fast ? (x.f || 0) + 1 : 0; } else { x.run = 0; x.f = 0; }
    let just = false; if (x.m) { if (ok) { x.iv = Math.min(IV.length - 1, (x.iv || 0) + 1); x.due = addDay(today, IV[x.iv]); } else { delete x.m; delete x.due; } } else if (x.f >= 3) { x.m = today; x.iv = 0; x.due = addDay(today, IV[0]); just = true; }
    return { ok, fast, just };
  }
  const tally = (st, pack) => { const ids = packs[pack](), S = st.motifs || {}; return { all: ids.length, seen: ids.filter((id) => S[id]).length, auto: ids.filter((id) => auto(S[id])).length }; };

  // ================= Sa range, d'après son type et sa ligne =================
  const B36 = '0123456789abcdefghijklmnopqrstuvwxyz', CIX = new Int16Array(52 * 52); for (let a = 0; a < 52; a++) for (let b = 0; b < 52; b++) if (a !== b) CIX[a * 52 + b] = E.ALL169.indexOf(E.abstractOf(a, b));
  function range(type, line, board, dead = []) {
    const D = DATA(); if (!D) return null; let ty = type, d = null; const seg = line.split('|'), pre = D.pre[type + seg[0]]; if (!pre) return null;
    if (seg.length > 1) { d = dist(ty, line) || dist('?', line); if (!d) return null; } const bd = board.slice(0, seg.length > 1 ? seg.length + 1 : 3), no = new Set([...board, ...dead]), L = [], P0 = [0, 0, 0, 0, 0, 0]; let W0 = 0;
    for (let a = 0; a < 52; a++) { if (no.has(a)) continue; for (let b = a + 1; b < 52; b++) { if (no.has(b)) continue; const w = B36.indexOf(pre[CIX[a * 52 + b]]) / 35; if (w <= 0) continue; const c = d ? catOf([a, b], bd) : 0; L.push([a, b, w, c]); P0[c] += w; W0 += w; } }
    if (d) for (const x of L) x[2] *= d[x[3]] / 1000 / (P0[x[3]] / W0); let T = 0; for (const x of L) T += x[2]; if (!(T > 0)) return null; for (const x of L) x[2] /= T; return L;
  }
  const split = (R, board) => { const o = [0, 0, 0, 0, 0, 0]; for (const x of R) o[catOf([x[0], x[1]], board)] += x[2]; return [o[0] + o[1], o[2] + o[3] + o[4], o[5], o[0]]; };
  function equity(h, R, board, r = Math.random, N = 1600) {
    const cum = []; let s = 0; for (const x of R) { s += x[2]; cum.push(s); } let win = 0; const me = [h[0], h[1], 0, 0, 0, 0, 0], op = [0, 0, 0, 0, 0, 0, 0], need = 5 - board.length;
    if (!need) { let w = 0; board.forEach((c, i) => (me[2 + i] = op[2 + i] = c)); const v = E.evaluate(me); for (const x of R) { op[0] = x[0]; op[1] = x[1]; const o = E.evaluate(op); w += x[2] * (v > o ? 1 : v === o ? 0.5 : 0); } return w / s; }
    for (let i = 0; i < N; i++) { const u = r() * s; let lo = 0, hi = cum.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < u) lo = m + 1; else hi = m; } const x = R[lo], used = new Set([h[0], h[1], x[0], x[1], ...board]), bd = board.slice(); while (bd.length < 5) { const c = (r() * 52) | 0; if (!used.has(c)) { used.add(c); bd.push(c); } } op[0] = x[0]; op[1] = x[1]; bd.forEach((c, k) => (me[2 + k] = op[2 + k] = c)); const a = E.evaluate(me), b = E.evaluate(op); win += a > b ? 1 : a === b ? 0.5 : 0; }
    return win / N;
  }

  // ================= Dans le coup : voir, comprendre, comparer, agir, conclure =================
  const STEPS = ['voir', 'comprendre', 'comparer', 'agir', 'conclure'], STEP_FR = { voir: 'Vois', comprendre: 'Comprends', comparer: 'Compare', agir: 'Agis', conclure: 'Conclus' };
  const EQB = ['Moins de 25 %', 'Entre 25 et 45 %', 'Entre 45 et 65 %', 'Plus de 65 %'], EQL = [0, 0.25, 0.45, 0.65, 1.001];
  // Lecture complète du coup à ta décision : null si le coup ne s'y prête pas (plusieurs adversaires, ligne jamais mesurée).
  function read(t, r = Math.random) {
    if (t.street === 'pre') return null; const opp = t.players.map((_, i) => i).filter((i) => i && t.players[i].inHand); if (opp.length !== 1) return null; const i = opp[0], p = t.players[i], type = TS.kindOf(TS.PROFILES[p.profile], p.profile), line = lineOf(t, i); if (!line) return null;
    const h = t.players[0].cards, R = range(type, line, t.board, h); if (!R || R.length < 12) return null; const now = split(R, t.board), eq = equity(h, R, t.board, r), L = t.legal(), need = L.toCall > 0 ? L.toCall / (L.pot + L.toCall) : 0, d = line.includes('|') ? dist(type, line) || dist('?', line) : null;
    const id = motifMain(h, t.board); const RC = t.street === 'river' ? R.filter((x) => catOf([x[0], x[1]], t.board) <= 3) : null; return { eqCall: RC && RC.length > 5 ? equity(h, RC, t.board, r) : null, i, type, line, words: words(line), share: now, eq, need, id, conc: d ? conclusion(d, line) : null, call: L.toCall > 0 ? eq * (L.pot + L.toCall) - L.toCall : null };
  }
  function steps(R, act, r = Math.random) {
    const out = [], id = R.id;
    if (id) { const m = M[id], near = mix(m.c.filter((k) => M[k] && k !== id), r).slice(0, 2), o = mix([id, ...near], r); out.push({ k: 'voir', q: 'Qu\'as-tu ?', opts: o.map((k) => M[k].n), ok: [o.indexOf(id)], best: o.indexOf(id), why: `${m.n}. ${m.v}` }); }
    const g = R.share.slice(0, 3), b = g.indexOf(Math.max(...g)); out.push({ k: 'comprendre', q: 'Et lui, que tient-il le plus souvent ?', opts: G3.slice(), ok: g.map((x, i) => (g[b] - x < 0.07 ? i : -1)).filter((i) => i >= 0), best: b, share: g, why: `${TY[R.type]} qui ${lower(R.words)}.` });
    const e = EQL.findIndex((x, i) => R.eq >= x && R.eq < EQL[i + 1]), ok = [e]; if (e > 0 && R.eq - EQL[e] < 0.04) ok.push(e - 1); if (e < 3 && EQL[e + 1] - R.eq < 0.04) ok.push(e + 1); out.push({ k: 'comparer', q: 'Tu gagnes combien de fois contre ces mains-là ?', opts: EQB.slice(), ok, best: e, why: `Environ ${pc(R.eq)}.${R.need ? ` Pour payer, il te faut ${pc(R.need)}.` : ''}`, eq: R.eq, need: R.need });
    out.push({ k: 'agir', q: 'Que fais-tu ?', opts: act.opts, ok: act.ok, best: act.best, why: act.why });
    if (R.conc) { const F = { enorme: ['bluff', 'melange'], vraie: ['bluff', 'melange'], bluff: ['enorme', 'vraie'], melange: ['enorme', 'bluff'], paierien: ['paiefort', 'paiemoyen'], paiemoyen: ['paiefort', 'paierien'], paiefort: ['paierien', 'paiemoyen'], abandon: ['piege', 'calme'], calme: ['abandon', 'piege'], piege: ['abandon', 'calme'] }, o = mix([R.conc, ...F[R.conc]], r); out.push({ k: 'conclure', q: 'Que retiens-tu de cette ligne, chez ce joueur ?', opts: o.map((x) => CONC[x]), ok: [o.indexOf(R.conc)], best: o.indexOf(R.conc), why: CONC[R.conc] }); }
    return out;
  }
  const lower = (s) => s[0].toLowerCase() + s.slice(1), pc = (x) => Math.round(x * 100) + ' %';
  // À la river, payer se juge au prix : l'équité contre sa range tranche. Avant, la méthode décide, et un call nettement gagnant est accepté.
  function judge(q, R, river) {
    // River, à toi de miser : ce qui compte, c'est de battre les mains qui paient (une paire ou mieux).
    if (river && q.opts[0].type === 'check' && q.opts.length === 3) { if (R.eqCall > 0.56) { const big = R.eqCall > 0.66 ? 2 : 1; return { ok: [...new Set([...q.ok.filter((k) => k), 1, 2])], best: q.best || big, why: `Contre les mains qui paient, une paire ou mieux, tu gagnes environ ${pc(R.eqCall)} : mise pour la valeur.` }; } if (R.eqCall < 0.45 && R.eq > 0.35) return { ok: [0], best: 0, why: `Les mains qui paient te battent trop souvent (tu en gagnes ${pc(R.eqCall)}) et les autres se couchent : parole.` }; }
    const f = q.opts.findIndex((o) => o.type === 'fold'), c = q.opts.findIndex((o) => o.type === 'call'); if (f < 0 || c < 0 || R.call === null) return { ok: q.ok, best: q.best, why: q.why }; const ok = new Set(q.ok); let best = q.best; if (river) { if (R.call > 0.4) { ok.add(c); ok.delete(f); if (best === f) best = c; } else if (R.call < -0.4) { ok.delete(c); ok.add(f); if (best === c) best = f; } else { ok.add(c); ok.add(f); } } else if (R.call > 1) ok.add(c); return { ok: [...ok], best, why: `${best === q.best ? q.why + ' ' : ''}Payer ${R.call >= 0 ? 'rapporte' : 'coûte'} environ ${(Math.round(Math.abs(R.call) * 10) / 10).toString().replace('.', ',')} bb contre ces mains-là.` }; }
  // Étayage : une étape réussie et rapide s'efface peu à peu, une étape ratée revient à chaque coup.
  function asked(st, L, r = Math.random) { const S = st.steps || {}; return L.filter((x) => { if (x.k === 'agir') return true; const s = S[x.k]; if (!s || s.n < 4) return true; const a = s.r.reduce((p, q) => p + q, 0) / s.r.length; return a < 0.75 || r() < (a > 0.92 ? 0.35 : 0.65); }); }
  function noteStep(st, k, ok) { const S = (st.steps = st.steps || {}), s = (S[k] = S[k] || { n: 0, r: [] }); s.n++; s.r.push(ok ? 1 : 0); if (s.r.length > 12) s.r.shift(); }

  // ================= Vrais joueurs : ce que leurs abattages confirment =================
  // Historique importé : ligne de chaque adversaire qui montre ses cartes, comparée à l'habitude mesurée.
  function fromHistory(hands, profile) {
    const out = [];
    for (const h of hands) {
      if (h.board.length < 5 || !h.shown) continue; const acts = [], put = {}; let cur = 'pre', top = 0, pot = 0;
      for (const a of h.actions) {
        if (a.street !== cur && a.type !== 'post') { cur = a.street; for (const k in put) put[k] = 0; top = 0; } const mine = put[a.p] || 0, call = Math.max(0, top - mine); let add = 0, fin = null;
        if (a.type === 'post') add = a.amt; else if (a.type === 'folds') fin = 'fold'; else if (a.type === 'checks') fin = 'check'; else if (a.type === 'calls') { fin = 'call'; add = a.amt; } else if (a.type === 'bets') { fin = 'raise'; add = a.amt; } else if (a.type === 'raises') { fin = 'raise'; add = (a.to || a.amt) - mine; } else continue;
        if (fin) acts.push({ i: a.p, street: cur, final: fin, toCall: call, size: pot > 0 ? add / pot : 0 }); if (a.type !== 'post' || a.kind !== 'ante') { put[a.p] = mine + add; top = Math.max(top, put[a.p]); } pot += add;
      }
      for (const [p, c] of Object.entries(h.shown)) { if (p === h.hero || !c || c.length !== 2) continue; const ty = profile(p); if (!ty) continue; const line = lineOf({ seq: acts, players: { [p]: { acts: acts.filter((x) => x.i === p) } } }, p); if (!line || line.split('|').length !== 4) continue; out.push({ hid: h.id, ty, line, cat: catOf(c, h.board) }); }
    }
    return out;
  }
  function confirm(st, obs) { const V = (st.vrai = st.vrai || {}), seen = new Set(st.vraiIds || []); let n = 0; for (const o of obs) { const k = String(o.hid).slice(-14) + o.ty[0]; if (seen.has(k)) continue; seen.add(k); n++; const id = `p:${o.ty}:${o.line}`, x = (V[id] = V[id] || [0, 0, 0]); x[o.cat < 2 ? 0 : o.cat < 5 ? 1 : 2]++; } st.vraiIds = [...seen].slice(-1500); return n; }

  const api = { SALLE, SG, SF, PRE, TOK, ST, CATS, CAT_FR, catOf, preRole, streetTok, lineOf, words, cap, M, GROUPS, ASK, motifMain, motifFlop, motifCarte, motifMax, show, trial, TY, G3, CONC, dist, three, conclusion, habits, byId, packs, nextMotif, score, tally, auto, FAST, range, split, equity, STEPS, STEP_FR, read, steps, judge, asked, noteStep, fromHistory, confirm, get data() { return DATA(); } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Lire = api;
})(typeof window !== 'undefined' ? window : globalThis);

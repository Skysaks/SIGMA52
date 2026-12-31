// La méthode SIGMA : une stratégie volontairement simple, faite de règles qu'un débutant peut retenir, appliquée au moteur de table.
// Elle sert à trois choses : corriger les exercices de la Voie rapide, noter le permis de jouer, et mesurer ce que coûte chaque erreur
// (tools/measure_playbook.js rejoue la même stratégie en y ajoutant une seule erreur à la fois).
// Ce n'est pas un équilibre : c'est un plan solide contre des joueurs qui paient trop, là où joue un débutant.
(function (root) {
  const E = root.Engine || require('./engine.js');
  const TS = root.TableSim || require('./table.js');
  const B = root.Board || require('./board.js');
  const PF = root.PushFold || require('./pushfold.js');
  const R = (s) => E.parseRange(s);

  // Trois grilles de départ au lieu de cinq : début de parole, avant-bouton, bouton et petite blinde. Chacune contient la précédente.
  const OPEN = {
    E: '22+, A2s+, KTs+, QTs+, JTs, AJo+, KQo',
    M: '22+, A2s+, K9s+, Q9s+, J9s+, T9s, 98s, 87s, 76s, ATo+, KJo+, QJo',
    L: '22+, A2s+, K6s+, Q8s+, J8s+, T8s+, 97s+, 86s+, 75s+, 65s, 54s, A7o+, K9o+, Q9o+, J9o+, T9o',
  };
  const ZONE = { UTG: 'E', HJ: 'E', CO: 'M', BTN: 'L', SB: 'L' };
  const ZONE_FR = { E: 'en début de parole', M: 'au cutoff', L: 'au bouton ou en petite blinde' };
  const ISO = '77+, A9s+, KTs+, QTs+, JTs, ATo+, KJo+, QJo';
  const V3 = { '?': 'QQ+, AK', reg: 'QQ+, AK', nit: 'KK+', station: 'TT+, AQ+, AJs', maniaque: 'TT+, AQ+, AJs, KQs' };
  const CALL_IP = '22-JJ, ATs-AQs, KJs+, QJs, JTs, AQo';
  const CALL_BB = '22-JJ, A2s-AQs, K9s+, Q9s+, J9s+, T8s+, 97s+, 87s, 76s, 65s, ATo-AQo, KJo+, QJo';
  const sets = {}; const inS = (h, s) => (sets[s] || (sets[s] = R(s))).has(h);

  const read = (t, i, useRead) => { if (!useRead) return '?'; const p = t.players[i]; return p.profile ? TS.kindOf(TS.PROFILES[p.profile], p.profile) : '?'; };
  const TYPE_FR = { station: 'fish passif', maniaque: 'maniaque', nit: 'joueur très serré', reg: 'régulier', '?': 'inconnu' };

  // Force d'une main après le flop, en cinq niveaux faciles à nommer.
  function level(cards, board) {
    const k = B.classify(cards, board), br = board.map((c) => c >> 2), cnt = [0, 0, 0, 0]; board.forEach((c) => cnt[c & 3]++);
    const four = Math.max(...cnt) >= 4, top = Math.max(...br), kick = Math.max(...cards.map((c) => c >> 2).filter((r) => r !== top), -1);
    const flush = k.draws.includes(0), oesd = k.draws.includes(1), gut = k.draws.includes(2);
    let lv;
    if (k.made <= 4) lv = 'monstre';
    else if (k.made <= 7) lv = four ? 'moyenne' : 'monstre';
    else if (k.made === 8) lv = four ? 'moyenne' : 'forte';
    else if (k.made === 9) lv = !four && kick >= 9 ? 'forte' : 'moyenne';
    else if (k.made === 10) lv = 'moyenne';
    else lv = k.made === 11 ? 'faible' : 'rien';
    const outs = board.length < 5 && k.made > 4 ? (flush && (oesd || gut) ? (oesd ? 15 : 12) : flush ? 9 : oesd ? 8 : gut ? 4 : 0) : 0;
    return { lv, outs, made: k.made, draws: k.draws };
  }
  const LV_FR = { monstre: 'double paire ou mieux', forte: 'top paire avec bon kicker ou overpair', moyenne: 'paire moyenne', faible: 'petite paire', rien: 'rien' };
  const pc = (x) => Math.round(x * 100) + ' %';
  const n1 = (x) => (Math.round(x * 10) / 10).toString().replace('.', ',');

  // Décision de la méthode pour le joueur i (à lui de parler). o : { read (connaît le type des adversaires), leaks (Set d'erreurs volontaires, pour les mesures), live, tourney }.
  // Retour : { type, to, rule, why, alt (autres actions acceptables) }.
  const NONE = new Set();
  // Une erreur réaliste n'est pas faite à chaque main : fréquence de k sur 10, fixée par les cartes (mêmes mains, mêmes erreurs).
  const often = (c, b, k) => (c[0] * 7 + c[1] * 13 + (b[0] || 0) * 5 + (b[b.length - 1] || 0) * 3) % 10 < k;
  function decide(t, i, o = {}) {
    const lk = o.leaks || NONE, is = (x) => lk.has(x), useRead = o.read !== false && !is('noread'), p = t.players[i], L = t.legal(), bb = t.bb, pos = TS.posName(t, i), hand = E.abstractOf(p.cards[0], p.cards[1]);
    const seq = t.seq, eff = t.effStack(i) / bb, opp = t.players.map((_, k) => k).filter((k) => k !== i && t.players[k].inHand);
    const pass = () => ({ type: L.canCheck ? 'check' : 'fold', to: 0 }), A = (type, to, rule, why, alt) => ({ type, to: to || 0, rule, why, alt: alt || [], pos, hand });
    if (t.street === 'pre') {
      const pre = seq.filter((s) => s.street === 'pre'), raises = pre.filter((s) => s.final === 'raise'), limp = raises.length ? [] : pre.filter((s) => s.final === 'call');
      if (o.tourney && eff <= 15 && !is('nopush')) {
        const behind = t.seatOrder(i).filter((k) => k !== i && t.players[k].inHand && (raises.length === 0));
        if (!raises.length && !limp.length && pos !== 'BB') {
          const k = Math.max(1, behind.length), g = PF.get(eff, k, t.anteBB > 0 ? 1 : 0), ok = g && g.push[E.ALL169.indexOf(hand)];
          return ok ? A('raise', L.maxTo, 'push', `${n1(eff)} bb, ${k} joueur${k > 1 ? 's' : ''} derrière : ${hand} fait partie des mains à tapis.`) : A('fold', 0, 'push', `${n1(eff)} bb, ${k} joueur${k > 1 ? 's' : ''} derrière : ${hand} est trop faible pour le tapis.`);
        }
        if (raises.length) {
          const vi = raises[raises.length - 1].i, zone = ZONE[TS.posName(t, vi)] || 'E', wide = read(t, vi, useRead) === 'maniaque' || zone === 'L';
          const rg = is('callwide') ? '22+, A2+, K8s+, KTo+, QTs+, QJo, JTs' : wide ? (eff <= 8 ? '44+, A7+, A5s, KTs+, KJo+, QJs' : '66+, A9s+, ATo+, KQs') : (eff <= 8 ? '77+, A9s+, ATo+, KQs' : '88+, AJs+, AQo+');
          return inS(hand, rg) ? A('raise', L.maxTo, 'calljam', `Contre une relance ${wide ? 'large' : 'serrée'} à ${n1(eff)} bb, ${hand} va au bout.`, ['call']) : A(pass().type, 0, 'calljam', `Payer un tapis demande une main plus forte que pousser : ${hand} se couche.`);
        }
      }
      if (!raises.length) {
        if (!limp.length && pos !== 'BB') {
          const z = is('nopos') ? 'M' : ZONE[pos] || 'E';
          let ok = inS(hand, (o.grid || OPEN)[z]);
          if (is('loose') && !ok && TS.handPct(p.cards) < 0.5) return A('call', 0, 'open', 'Limp large');
          if (is('tight')) ok = inS(hand, 'TT+, AQ+, AJs, KQs');
          const size = o.live ? 5 : o.tourney ? 2.2 : pos === 'SB' ? 3 : 2.5;
          if (!ok) return A('fold', 0, 'open', `Premier à entrer ${ZONE_FR[z]} : ${hand} n'est pas dans la grille.`);
          if (is('limp')) return A('call', 0, 'open', 'Limp');
          return A('raise', bb * size, 'open', `Premier à entrer ${ZONE_FR[z]} : ${hand} est dans la grille, relance à ${n1(size)} bb.`);
        }
        if (limp.length) {
          const fish = limp.some((s) => read(t, s.i, useRead) === 'station'), r2 = inS(hand, ISO) || (fish && !['SB', 'BB'].includes(pos) && inS(hand, '55+, A5s+, K9s+, Q9s+, J9s+, T9s, A9o+, KTo+, QJo'));
          const size = (o.live ? 6 : 4) + limp.length;
          if (r2 && !is('noiso')) return A('raise', bb * size, 'iso', `${limp.length} limpeur${limp.length > 1 ? 's' : ''} : relance ${hand} à ${n1(size)} bb pour jouer seul contre lui.`);
          if ((is('noiso') && (r2 || TS.handPct(p.cards) < 0.4)) || (is('loose') && TS.handPct(p.cards) < 0.5)) return A(L.canCheck ? 'check' : 'call', 0, 'iso', 'Limp derrière');
          return A(pass().type, 0, 'iso', `${hand} n'est pas assez fort pour isoler : ${L.canCheck ? 'parole' : 'couche'}.`);
        }
        return A('check', 0, 'open', 'Personne n\'a relancé : flop gratuit en grosse blinde.');
      }
      const vi = raises[raises.length - 1].i, ty = read(t, vi, useRead), mine = raises.some((s) => s.i === i), cost = L.toCall / bb, ip = pos === 'BTN' || pos === 'CO';
      if (raises.length === 1 && !mine) {
        const callers = pre.slice(pre.indexOf(raises[0]) + 1).filter((s) => s.final === 'call').length, v = V3[ty];
        if (inS(hand, v)) return A('raise', t.cur * (ip ? 3 : 4) + t.cur * callers, 'face', `${hand} contre ${ty === '?' ? 'une relance' : 'la relance d\'un ' + TYPE_FR[ty]} : 3-bet pour la valeur.`, inS(hand, 'QQ+, AK') ? [] : ['call']);
        if (is('coldcall') && TS.handPct(p.cards) < 0.35 && cost <= 12) return A('call', 0, 'face', 'Call large');
        const small = hand[0] === hand[1], price = cost <= eff / 15;
        const okBB = pos === 'BB' && cost <= (o.live ? 4.5 : 2.2) && inS(hand, CALL_BB) && ty !== 'nit', okIP = (ip || pos === 'HJ') && inS(hand, CALL_IP) && (!small || price || inS(hand, '99+'));
        if (okBB || okIP) return A('call', 0, 'face', small && !inS(hand, 'TT+') ? `Petite paire, prix sous 1/15 du tapis : paie pour toucher un brelan.` : `${hand} se défend ${pos === 'BB' ? 'en grosse blinde, déjà 1 bb investie' : 'en position'} : paie.`, ['fold']);
        return A('fold', 0, 'face', pos === 'SB' ? `Petite blinde face à une relance : 3-bet ou couché, jamais de call. ${hand} se couche.` : `${hand} est trop faible pour payer une relance ici.`);
      }
      // Sur-relancé (3-bet ou plus).
      const top = ty === 'nit' ? 'KK+' : ty === 'maniaque' ? 'TT+, AQ+' : 'QQ+, AK', big = raises.length >= 3 || cost > eff * 0.3;
      if (inS(hand, top)) return A('raise', big ? L.maxTo : t.cur * 2.3, 'face3', `Sur-relancé par ${ty === '?' ? 'un inconnu' : 'un ' + TYPE_FR[ty]} : ${hand} continue, relance.`, ['call']);
      if (is('coldcall') && TS.handPct(p.cards) < 0.2 && !big) return A('call', 0, 'face3', 'Call large');
      if (!big && ty !== 'nit' && inS(hand, 'TT-JJ, AQs, AJs, KQs') && cost <= eff / 8 && (ip || ty === 'maniaque')) return A('call', 0, 'face3', `${hand} : bon prix et position, paie une fois.`, ['fold']);
      return A('fold', 0, 'face3', `Face à une sur-relance, ${hand} se couche : presque toujours une très grosse main en face.`);
    }

    // ---------------- Après le flop ----------------
    const H = level(p.cards, t.board), n = opp.length, types = opp.map((k) => read(t, k, useRead)), fish = types.includes('station'), river = t.street === 'river', flop = t.street === 'flop';
    const lastR = seq.filter((s) => s.street === 'pre' && s.final === 'raise').pop(), aggr = lastR && lastR.i === i;
    const pot = L.pot, frac = L.toCall > 0 ? L.toCall / Math.max(1e-9, pot - L.toCall) : 0, need = L.toCall > 0 ? L.toCall / (pot + L.toCall) : 0;
    const bet = (f) => t.cur + Math.max(t.minRaise, pot * f), desc = LV_FR[H.lv];
    if (L.canCheck) {
      const vf = is('smallbet') ? 0.25 : fish ? 0.85 : 0.66;
      if (H.lv === 'monstre') { if (is('slowplay') && !river && often(p.cards, t.board, 6)) return A('check', 0, 'valeur', 'Piège'); return A('raise', bet(vf), 'valeur', `${cap(desc)} : mise ${pc(vf)} du pot, les moins bonnes mains paient.`); }
      if (H.lv === 'forte') {
        if (is('timid')) return A('check', 0, 'valeur', 'Trop prudent');
        if (river && n > 1 && !fish) return A('check', 0, 'valeur', `${cap(desc)} à la river contre plusieurs joueurs : parole.`, ['raise']);
        return A('raise', bet(vf), 'valeur', `${cap(desc)} : mise ${pc(vf)} du pot pour la valeur${fish ? ', le fish paie même gros' : ''}.`);
      }
      if (H.lv === 'moyenne' && fish && n === 1 && !river && !is('timid')) return A('raise', bet(is('smallbet') ? 0.25 : 0.5), 'valeur', 'Paire moyenne contre un fish seul : petite mise de valeur, il paie avec pire.', ['check']);
      if (is('bluff') && often(p.cards, t.board, 4) && (H.lv === 'rien' || H.lv === 'faible')) return A('raise', bet(0.66), 'bluff', 'Bluff');
      const dry = B.texture(t.board).some((x) => x === 'arc-en-ciel' || x === 'sec' || x === 'pairé');
      if (flop && aggr && n === 1 && !fish && (H.lv === 'rien' || H.lv === 'faible') && !is('nocbet')) return A('raise', bet(0.33), 'bluff', `Tu as relancé avant le flop, un seul adversaire${types[0] === '?' ? '' : ' qui sait se coucher'} : petite mise d'un tiers du pot.`, ['check']);
      if (H.outs >= 8 && flop && aggr && n === 1 && !fish && !is('nocbet')) return A('raise', bet(0.5), 'bluff', 'Gros tirage avec l\'initiative : mise, tu gagnes tout de suite ou en touchant.', ['check']);
      return A('check', 0, 'bluff', H.lv === 'rien' || H.lv === 'faible' ? (fish ? 'Rien, et un fish dans le coup : pas de bluff, il paie.' : n > 1 ? 'Rien contre plusieurs joueurs : abandonne.' : 'Rien : une seule tentative au flop, puis tu abandonnes.') : 'Main moyenne : garde le pot petit, parole.', H.lv === 'moyenne' ? ['raise'] : []);
    }
    // Face à une mise ou une relance.
    const bi = [...seq].reverse().find((s) => s.street === t.street && s.final === 'raise').i, bt = read(t, bi, useRead), rr = seq.filter((s) => s.street === t.street && s.final === 'raise').length > 1;
    const passive = bt === 'station' || bt === 'nit', wild = bt === 'maniaque';
    const vol = H.outs ? Math.min(0.6, H.outs * 0.02 + 0.01) * (flop && L.toCall >= Math.min(p.stack, 1e9) - 1e-9 ? 2 : 1) : 0;
    if (is('payoff') && H.lv !== 'rien' && H.lv !== 'monstre') return A('call', 0, 'payer', 'Paie par curiosité');
    if (H.lv === 'monstre') {
      if (rr && passive && river) return A('call', 0, 'payer', 'Un joueur passif relance à la river : paie, ne sur-relance pas.', ['raise']);
      if (is('slowplay') && !river) return A('call', 0, 'valeur', 'Piège');
      return A('raise', t.cur + Math.max(t.minRaise, pot * 0.8), 'valeur', `${cap(desc)} : relance, fais grossir le pot.`, ['call']);
    }
    if (H.lv === 'forte') {
      if ((passive && (rr || (river && frac > 0.55))) || (rr && !wild && !flop)) return is('payriver') ? A('call', 0, 'payer', 'Paie') : A('fold', 0, 'payer', `${bt === '?' ? 'Un joueur relance' : `Un ${TYPE_FR[bt]} mise gros ou relance`} ${flop ? 'au flop' : 'au turn ou à la river'} : une seule paire ne suffit plus.`, bt === '?' ? ['call'] : []);
      if (river && frac > 0.8 && !wild) return A('fold', 0, 'payer', 'Très grosse mise à la river contre une seule paire : couche.', ['call']);
      return A('call', 0, 'payer', `${cap(desc)} contre une mise de ${pc(frac)} du pot : paie, il te faut ${pc(need)}.`, wild ? ['raise'] : []);
    }
    if (H.outs) {
      const implied = river ? 0 : bt === 'station' ? 0.1 : 0.05;
      if (is('chase')) return A('call', 0, 'tirage', 'Paie toujours');
      if (H.outs && vol + implied >= need) return A('call', 0, 'tirage', `${H.outs} cartes t'améliorent : environ ${pc(vol)} de chances, il faut ${pc(need)}${vol < need ? ', et tu gagneras encore si tu touches' : ''} : paie.`, H.outs >= 12 ? ['raise'] : []);
      if (H.outs && H.lv === 'rien') return A('fold', 0, 'tirage', `${H.outs} cartes t'améliorent : environ ${pc(vol)}, il faut ${pc(need)} : trop cher.`);
    }
    if (H.lv === 'moyenne') {
      if (is('scared')) return A('fold', 0, 'payer', 'Peur');
      if (!rr && flop && frac <= 0.7 && n === 1) return A('call', 0, 'payer', `Paire moyenne au flop, mise raisonnable (${pc(frac)} du pot) : paie une fois.`, ['fold']);
      if (!rr && wild && frac <= 0.9 && n === 1) return A('call', 0, 'payer', 'Un maniaque mise : ta paire moyenne bat ses bluffs, paie.');
      if (!rr && !river && frac <= 0.35 && !passive) return A('call', 0, 'payer', 'Petite mise : ta paire moyenne a le prix.', ['fold']);
      return A('fold', 0, 'payer', `Paire moyenne face à ${rr ? 'une relance' : frac > 0.7 ? 'une grosse mise' : river ? 'une mise à la river' : 'une mise au turn'}${passive ? ' d\'un joueur passif' : ''}${n > 1 ? ', à plusieurs dans le coup' : ''} : couche.`, !rr && n === 1 && frac <= 0.5 ? ['call'] : []); // serré à petit prix : payer se défend, l'exercice l'accepte
    }
    if (H.lv === 'faible' && !rr && flop && frac <= 0.4 && n === 1 && !is('scared')) return A('call', 0, 'payer', 'Petite paire, petite mise au flop, seul contre lui : paie une fois.', ['fold']);
    return A('fold', 0, 'payer', `${cap(desc)} face à une mise : couche.`);
  }
  const cap = (s) => s[0].toUpperCase() + s.slice(1);
  function play(t, i, o) { const d = decide(t, i, o); t.act(d.type === 'fold' && t.legal().canCheck ? 'check' : d.type, d.to); return d; }

  // Erreurs mesurées, regroupées par compétence. Le « débutant complet » les cumule toutes ; la Voie rapide les retire dans l'ordre
  // qui fait remonter le résultat le plus vite (tools/measure_playbook.js greedy → src/playbook_data.js).
  const LEAKS = {
    loose: 'Entrer avec une main sur deux', limp: 'Limper au lieu de relancer', nopos: 'Jouer pareil à toutes les positions', tight: 'N\'attendre que les très grosses mains',
    noiso: 'Limper derrière les limpeurs', coldcall: 'Payer trop de relances', smallbet: 'Miser petit avec les bonnes mains', timid: 'Checker une top paire', slowplay: 'Piéger avec les très grosses mains',
    bluff: 'Bluffer souvent, sur toutes les rues', nocbet: 'Ne jamais tenter la petite mise au flop', payoff: 'Payer avec n\'importe quelle paire', payriver: 'Payer le passif qui se réveille',
    chase: 'Payer tous les tirages', scared: 'Coucher toutes ses paires moyennes', noread: 'Ne pas repérer qui est le fish', nopush: 'Attendre au lieu de pousser son tapis court', callwide: 'Payer les tapis trop large',
  };
  const SKILLS = {
    valeur: ['smallbet', 'timid', 'slowplay'], payer: ['payoff'], bluff: ['bluff'], entrer: ['loose', 'limp', 'nopos'], iso: ['noiso'], face: ['coldcall'], tirage: ['chase'], fish: ['noread'],
  };
  const api = { decide, play, level, OPEN, ZONE, ZONE_FR, ISO, V3, CALL_IP, CALL_BB, LEAKS, SKILLS, LV_FR, TYPE_FR, read };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Playbook = api;
})(typeof window !== 'undefined' ? window : globalThis);

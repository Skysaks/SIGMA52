// Raconter une main : une phrase tapée ou dictée (« CO ouvre 3, je paie au bouton avec as dame de pique, flop dame 7 2, il mise demi pot… »)
// devient une main complète, rejouable. Aucune IA, aucun réseau : un lexique, puis la vraie table remet tout dans l'ordre.
// Ce que la phrase ne dit pas est complété par l'action la plus banale et toujours signalé (`sup`).
(function (root) {
  const req = (n, f) => root[n] || require(f);
  const E = req('Engine', './engine.js'), TS = req('TableSim', './table.js');
  const RK = '23456789TJQKA', SU = { pique: 's', piques: 's', coeur: 'h', coeurs: 'h', carreau: 'd', carreaux: 'd', trefle: 'c', trefles: 'c', spades: 's', hearts: 'h', diamonds: 'd', clubs: 'c' }, SYM = { '♠': 's', '♥': 'h', '♦': 'd', '♣': 'c' };
  const WORD = { as: 'A', roi: 'K', dame: 'Q', valet: 'J', dix: 'T', neuf: '9', huit: '8', sept: '7', six: '6', cinq: '5', quatre: '4', trois: '3', deux: '2', rois: 'K', dames: 'Q', valets: 'J' }, NUMW = { un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12, quinze: 15, vingt: 20, trente: 30, quarante: 40, cinquante: 50, soixante: 60, cent: 100, cents: 100 };
  const norm = (s) => s.toLowerCase().replace(/œ/g, 'oe').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’'`]/g, ' ').replace(/(\d),(\d)/g, '$1.$2').replace(/€/g, ' € ').replace(/\b(as|rois?|dames?|valets?|dix|neuf|huit|sept|six|cinq|quatre|trois|deux)-(?=(?:as|roi|dame|valet|dix|neuf|huit|sept|six|cinq|quatre|trois|deux)\b)/g, '$1 ');

  // ================= Mots =================
  const B = '(?![a-z0-9])';
  const LEX = [
    ['sep', /(?:[,;:.!\n]|->|=>|→)+|(?:puis|ensuite|alors|apres|et|mais|donc)(?![a-z0-9])/],
    ['ask', /\?|(?:que faire|quoi faire|je fais quoi|qu est ce que je fais|qu aurais tu fait|tu fais quoi)/],
    ['blinds', new RegExp('(?:(?:blindes?|blinds?|cash|en)\\s+)?(\\d+(?:\\.\\d+)?)\\s*[/-]\\s*(\\d+(?:\\.\\d+)?)(?!\\s*(?:de |du )?pot)(?![\\d/%])(?:\\s*(?:€|euros?))?')],
    ['nl', new RegExp('nl\\s?(\\d+)' + B)],
    ['n', new RegExp('(?:table (?:de|a) )?(\\d+|deux|trois|quatre|cinq|six|sept|huit|neuf|dix)[ -]?(?:joueurs|max|handed|personnes)' + B)],
    ['callers', new RegExp('(\\d|un|une|deux|trois|quatre|cinq) (?:callers?|payeurs?|suiveurs?|calls|clients?)' + B)],
    ['vs', new RegExp('(?:vs|versus|contre|face (?:a|au))(?= (?:(?:la|le|un|une|l|du|de) )?(?:utg|lj|hj|hijack|lojack|co|cut|btn|bouton|button|bu|sb|bb|petite|grosse|small|big))')],
    ['hu', new RegExp('(?:heads? ?up|hu|tete a tete)' + B)],
    ['street', new RegExp('(?:au |a la |le |la |sur (?:le |la )?)?(pre ?flop|flop|turn|tournant|river|riviere)' + B)],
    ['frac', new RegExp('(?:(demi|moitie|1/2|un demi|half)|(tiers|1/3|un tiers|third)|(2/3|deux tiers)|(3/4|trois quarts)|(1/4|un quart|quart)|(overbet))(?:[ -]?(?:de |du )?pot)?' + B)],
    ['pct', /(\d+(?:\.\d+)?)\s*(?:%|pour ?cents?)(?:\s*(?:du |de )?pot)?/],
    ['pot', new RegExp('(?:(?:a |de )?(?:la )?(?:taille|hauteur)(?: du)? pot|(?:le |du )?pot)' + B)],
    ['x', new RegExp('(?:x\\s?(\\d+(?:\\.\\d+)?)|(\\d+(?:\\.\\d+)?)\\s?x|(\\d+(?:\\.\\d+)?) fois)' + B)],
    ['nbet', new RegExp('(?:[345]|trois|quatre|cinq)[ -]?bet(?:s|te|tes|tent)?' + B)],
    ['pos', new RegExp('(?:(utg ?\\+ ?1|utg1|ep2)|(utg ?\\+ ?2|utg2|mp1)|(utg|under the gun|premier de parole|premier a parler|ep)|(lj|lojack)|(hj|hijack|mp2|mp|milieu(?: de parole)?)|(co|cut ?off|cutoff)|(btn|bouton|button|bu|dealer|bt)|(sb|petite blinde?|small blind|petite blind|pb)|(bb|grosse blinde?|big blind|grosse blind|gb))' + B)],
    ['type', new RegExp('(?:(fish(?:e)?|station|calling station|touriste|amateur|recreatif|passif|payeur)|(maniaque|maniac|agressif|agressive|fou|lag)|(nit|serre|serree|tight|rock|prudent)|(reg|regulier|reguliere|pro|tag|bon joueur))' + B)],
    ['hero', new RegExp('(?:je me|je|j|moi|hero|heros|h|on)' + B)],
    ['all', new RegExp('(?:tout le monde|tous|les autres|toute la table|le reste)' + B)],
    ['vil', new RegExp('(?:il se|il|elle se|elle|lui|ils|villain|villains|vilain|mechant|adversaire|l adversaire|v|le joueur|un joueur|mec|gars|type)' + B)],
    ['allin', new RegExp('(?:(?:a |son |le |mon )?tapis|all[ -]?in|allin|shove[sd]?|push(?:e|es)?|boite|la boite|mes jetons)' + B)],
    ['noun', new RegExp('(?:sa|la|ma|leur|cette|son|le) (?:mise|relance|open|call|check|bet|raise|3bet|cbet|ouverture)' + B)],
    ['res', new RegExp('(?:(gagne|gagnes|remporte|prends? le pot|prends? le coup|win|wins|ramasse|gagne le pot)|(perds?|perdu|lose|loses))' + B)],
    ['show', new RegExp('(?:montre[s]?|retourne[s]?|shows?|abat|avait|avais|showdown|abattage)' + B)],
    ['have', new RegExp('(?:ai|a|avec|as en main|ont|tiens|tient|touche|recois|main|cartes)' + B + '(?! (?:la |ma |sa )?(?:mise|relance))')],
    ['fold', new RegExp('(?:couche(?:s|nt|r)?|fold(?:s|e|es|ent)?|passe(?:s|nt)?|jette(?:s)?|abandonne(?:s)?|muck)' + B)],
    ['xr', new RegExp('(?:check|x)[ -]?(?:raise|relance|r)(?:s|e|es)?' + B)],
    ['check', new RegExp('(?:check(?:s|e|es|ent)?|dit parole|dis parole|parole|x|tape)' + B)],
    ['be', new RegExp('suis (?=(?:au|en|sur|a la|a|de|petite|grosse|bouton|btn|bb|sb|co|utg|hj|lj|mp|assis|hero|dealer|premier|cut)(?![a-z]))')],
    ['call', new RegExp('(?:call(?:s|e|es|ent)?|paie(?:s|nt)?|paye(?:s|nt)?|suis|suit|suivent|complete(?:s)?|limp(?:s|e|es|ent)?|flat(?:s|te|tes)?|colle)' + B)],
    ['raise', new RegExp('(?:ouvre(?:s|nt)?|open(?:s)?|relance(?:s|nt)?|sur[ -]?relance(?:s)?|re ?raise(?:s)?|raise(?:s|e)?|monte(?:s)?|isole?(?:s)?|squeeze(?:s)?|steal|vole)' + B)],
    ['bet', new RegExp('(?:mise(?:s|nt)?|bet(?:s)?|c ?-?bet(?:s)?|(?:double |triple )?barrel(?:s)?|donk(?: ?bet)?(?:s)?|value ?bet(?:s)?|envoie(?:s)?)' + B)],
    ['cards', /(?:(?:10|[2-9tjqka])[shdc♠♥♦♣]\s*[-/]?\s*){2,5}(?![a-z])/],
    ['card1', /(?:10|[2-9tjqk])(?:[shdc](?![a-z0-9])|[♠♥♦♣])|a[hdc♠♥♦♣](?![a-z0-9])|as(?=♠)/],
    ['tex', new RegExp('(?:(rainbow|arc en ciel|sans tirage|depareille|trois couleurs)|(?:avec |dont |et )?(?:deux|2) (piques?|coeurs?|carreaux?|trefles?)|(monotone|trois pareils|(?:trois|3) (?:piques?|coeurs?|carreaux?|trefles?)))' + B)],
    ['stack', new RegExp('(\\d+)\\s?(bb|blindes?|€|euros?)?\\s?(?:de profondeur|effectif[s]?|deep|de tapis|de stack|chacun|profond|devant)' + B + '|(?:tapis|stacks?|profondeur)(?: effectifs?| de| a| :)*\\s*(\\d+)\\s?(bb|blindes?|€|euros?)?')],
    ['cls', new RegExp('(10|[2-9tjqka])[ ]?(10|[2-9tjqka])(s|o)?(?:\\s?(suited|assorti(?:e|es|s)?|offsuit|off|depareille(?:s|es)?))?' + B)],
    ['tri', new RegExp('(10|[2-9tjqka])[ -]?(10|[2-9tjqka])[ -]?(10|[2-9tjqka])(r|tt|m)?' + B)],
    ['su', new RegExp('(?:(assorti(?:e|es|s)?|suited|meme couleur)|(offsuit|depareille(?:s|es)?|off))' + B)],
    ['brick', new RegExp('(?:brique|blank|brick|rien|carte blanche|petite carte)' + B)],
    ['pair', new RegExp('(?:paire (?:de |d )|pocket |les |deux (?=(?:as|rois?|dames?|valets?)(?![a-z])))(as|rois?|dames?|valets?|dix|neuf|huit|sept|six|cinq|quatre|trois|deux|10|[2-9tjqka])s?' + B)],
    ['num', /(\d+(?:\.\d+)?)\s*(bb|blindes?|€|euros?|e(?![a-z]))?/],
    ['rank', new RegExp('(as|rois?|dames?|valets?|[tjqk]|a(?= ?(?:(?:de )?(?:pique|coeur|carreau|trefle)|[2-9tjqk1])))' + B)],
    ['word', new RegExp('(un|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|quinze|vingt|trente|quarante|cinquante|soixante|cent)(?:\\s(bb|blindes?|euros?))?' + B)],
    ['suit', new RegExp('(?:de |d |a )?(piques?|coeurs?|carreaux?|trefles?|spades|hearts|diamonds|clubs|[♠♥♦♣])')],
  ].map(([k, r]) => [k, new RegExp(r.source, 'y')]);
  const SILENT = new Set('au aux a la le les l d de du des en sur un une ma mon mes sa son ses qui que qu se me m s y avec contre face vs vient viens est arrive tombe gratuit car jusqu tournoi devant recois ouvert ligne cash game partie blindes coup premier c est ca cest encore aussi simplement juste encore fait fais main mains poker partie holdem no limit live casino ligne tres assez gros grosse petit petite blinde position ici tour seul toujours encore position preflop bb joueur table pour dans par plus tapis effectif etait etais avait to me and the with then'.split(' '));
  const POSN = ['UTG+1', 'UTG+2', 'UTG', 'LJ', 'HJ', 'CO', 'BTN', 'SB', 'BB'], TYN = ['station', 'maniaque', 'nit', 'reg'], TYL = { station: 'Fish', maniaque: 'Maniaque', nit: 'Serré', reg: 'Régulier' };
  const r1 = (x) => (x === '10' ? 'T' : x.length === 1 ? x.toUpperCase() : WORD[x] || WORD[x.replace(/s$/, '')]);

  function lex(text) {
    const s = norm(text), out = [], unk = []; let i = 0, ctx = null;
    while (i < s.length) {
      if (/\s|[()"«»*_]/.test(s[i])) { i++; continue; }
      let hit = null; if (i && /[a-z0-9]/.test(s[i]) && /[a-z]/.test(s[i - 1]) && /[a-z]/.test(s[i])) { /* milieu de mot : jamais lu seul */ }
      for (const [k, re] of LEX) {
        re.lastIndex = i; const m = re.exec(s); if (!m || !m[0].length) continue;
        // Mêmes signes, sens différent selon la place : une mise attend un montant, un flop attend des cartes.
        if (k === 'blinds' && (ctx === 'amt' || ctx === 'board' || (!/^[a-z]/.test(m[0]) && out.some((t) => t.k === 'call' || t.k === 'raise' || t.k === 'bet')) || out.some((t) => t.k === 'street') || +m[2] < +m[1])) continue;
        if (k === 'frac' && ctx !== 'amt' && !/pot/.test(m[0]) && !['pos', 'hero', 'vil'].includes(out[out.length - 1]?.k)) continue; if (k === 'blinds' && ['pos', 'hero', 'vil'].includes(out[out.length - 1]?.k) && out.some((t) => t.k === 'street')) continue;
        if (['cls', 'tri', 'pair'].includes(k) && ctx === 'amt' && (k !== 'cls' || /^[\d ]+$| /.test(m[0]))) continue; if ((k === 'have' || k === 'hero') && ctx === 'board' && /^[aj] (?:[2-9tjqka](?![a-z])|10)/.test(s.slice(i))) continue; if (k === 'tri' && ctx !== 'board') continue; if (k === 'cls' && (ctx === 'board' || (RK.indexOf(r1(m[1])) < RK.indexOf(r1(m[2])) && !/^(?:10|[2-9])\s?(?:10|[2-9])/.test(m[0]) && !m[3] && !m[4]))) continue;
        if (k === 'cls' && / /.test(m[0].trim()) && !/^(?:10|[tjqka2-9]) (?:10|[tjqka2-9])$/.test(m[0].trim())) continue;
        if (k === 'cls' && /^a \d/.test(m[0]) && ctx !== 'show') continue; // « à 3 bb », pas « as-trois »
        if (k === 'stack' && ctx === 'amt') continue; if (k === 'rank' && ((ctx === 'amt' && m[0] !== 'as') || (m[0] === 'a' && ctx !== 'board' && /^a ?\d/.test(s.slice(i))))) continue; if (k === 'pair' && ctx === 'board') continue;
        if (/[♠♥♦♣]/.test(s[i + 1] || '') && !['cards', 'card1'].includes(k)) continue; if (k === 'hero' && m[0] === 'h' && !/^h\s/.test(s.slice(i, i + 2))) continue; if (k === 'have' && m[0] === 'a' && /^a (?:\d|la|l |deux|trois|quatre|cinq|six|sept|huit|neuf|dix|quinze|vingt|trente)/.test(s.slice(i))) { if (ctx !== 'show') continue; }
        if (k === 'check' && m[0] === 'x' && /^x\s?\d/.test(s.slice(i))) continue;
        hit = { k, m, s: m[0] }; break;
      }
      if (!hit) { const w = /[^\s,;:.!?()]+/y; w.lastIndex = i; const m = w.exec(s), x = m ? m[0] : s[i]; i += x.length; if (!SILENT.has(x) && x.length > 1) unk.push(x); continue; }
      i += hit.s.length; out.push(hit); const k = hit.k;
      if (['bet', 'raise', 'nbet', 'xr', 'call'].includes(k)) ctx = 'amt'; else if (k === 'street') ctx = /pre/.test(hit.s) ? null : 'board'; else if (['sep', 'hero', 'vil', 'pos', 'fold', 'check', 'have', 'show', 'type', 'all'].includes(k)) { if (!(ctx === 'board' && k === 'sep')) ctx = k === 'have' || k === 'show' ? 'show' : null; } else if (k === 'num' || k === 'pct' || k === 'x' || k === 'frac' || k === 'allin') { if (ctx === 'amt') ctx = null; }
    }
    const nota = out.some((t) => t.k === 'cards' || t.k === 'card1'); if (nota) out.forEach((t, j) => { if (t.k === 'rank' && t.s === 'as' && out[j + 1]?.k !== 'suit') { t.k = 'card1'; } });
    return { T: out, unk };
  }

  // ================= Phrases =================
  function read(text) {
    const { T, unk } = lex(text), H = { n: 0, bb: 0, sb: 0, pos: null, cards: null, stack: 0, types: {}, ask: false }, ev = [], board = { flop: [], turn: [], river: [] }, tex = {}; let street = 'pre', who = null, acted = false, lastPos = null, pend = null, hero = false, cur = [], needPos = [];
    const take = (c) => { cur.push(c); };
    const flushCards = (dst) => { const c = cur; cur = []; return c; };
    // Regroupe les cartes écrites de toutes les façons, à partir du jeton i ; rend [cartes, jeton suivant].
    const cardsAt = (i, max) => {
      const C = []; let j = i;
      for (; j < T.length && C.length < max; j++) {
        const t = T[j], m = t.m;
        if (t.k === 'cards' || t.k === 'card1') { for (const x of t.s.matchAll(/(10|[2-9tjqka])([shdc♠♥♦♣])/g)) C.push({ r: r1(x[1]), s: SYM[x[2]] || x[2] }); continue; }
        if (t.k === 'tri') { [m[1], m[2], m[3]].forEach((x) => C.push({ r: r1(x) })); if (m[4]) tex[street] = { r: 'r', tt: 't', m: 'm' }[m[4]]; continue; }
        if (t.k === 'cls') { const a = { r: r1(m[1]) }, b = { r: r1(m[2]) }, su = m[3] || (m[4] ? (/^(suited|assorti)/.test(m[4]) ? 's' : 'o') : null); if (su && a.r !== b.r) a.su = b.su = su; C.push(a, b); continue; }
        if (t.k === 'pair') { C.push({ r: r1(m[1]) }, { r: r1(m[1]) }); continue; }
        if (t.k === 'rank') { C.push({ r: r1(m[1]) }); continue; }
        if (t.k === 'word' && WORD[m[1]] && !m[2]) { C.push({ r: WORD[m[1]] }); continue; }
        if (t.k === 'word' && /^une?$/.test(m[1])) continue;
        if (t.k === 'num' && !m[2] && /^(?:10|[2-9])$/.test(m[1])) { C.push({ r: r1(m[1]) }); continue; }
        if (t.k === 'num' && !m[2] && /^[2-9]{2,3}$/.test(m[1])) { [...m[1]].forEach((x) => C.push({ r: x })); continue; }
        if (t.k === 'suit' && C.length) { const z = C[C.length - 1], x = m[1]; z.s = SYM[x] || SU[x]; continue; }
        if (t.k === 'sep' && /^[,]$/.test(t.s.trim()) && C.length && max >= 3 && ['rank', 'word', 'num', 'card1', 'cards'].includes(T[j + 1]?.k)) continue;
        break;
      }
      if (T[j]?.k === 'su' && C.length === 2) { if (C[0].r !== C[1].r) C[0].su = C[1].su = T[j].m[1] ? 's' : 'o'; j++; }
      // Couleur qui suit la dernière carte.
      if (T[j]?.k === 'suit' && C.length) { C[C.length - 1].s = SYM[T[j].m[1]] || SU[T[j].m[1]]; j++; }
      return [C, j];
    };
    const skipUn = (j) => (T[j]?.k === 'word' && /^une?$/.test(T[j].m[1]) && !T[j].m[2] ? j + 1 : j);
    const isCard = (t) => t && (['cards', 'card1', 'tri', 'cls', 'pair', 'rank'].includes(t.k) || (t.k === 'word' && WORD[t.m[1]] && !t.m[2]) || (t.k === 'num' && !t.m[2] && /^(?:10|[2-9]{1,3})$/.test(t.m[1])));
    const amtAt = (i) => {
      for (let j = i; j < T.length; j++) {
        const t = T[j], m = t.m; if (t.k === 'num') return [{ v: +m[1], u: m[2] && /^b/.test(m[2]) ? 'bb' : m[2] ? '€' : null }, j + 1]; if (t.k === 'word' && NUMW[m[1]]) return [{ v: NUMW[m[1]], u: m[2] && /^b/.test(m[2]) ? 'bb' : null }, j + 1];
        if (t.k === 'pct') return [{ f: +m[1] / 100 }, j + 1]; if (t.k === 'frac') return [{ f: m[1] ? 0.5 : m[2] ? 1 / 3 : m[3] ? 2 / 3 : m[4] ? 0.75 : m[5] ? 0.25 : 1.25 }, j + 1]; if (t.k === 'pot') return [{ f: 1 }, j + 1]; if (t.k === 'x') return [{ x: +(m[1] || m[2] || m[3]) }, j + 1]; if (t.k === 'allin') return [{ all: true }, j + 1];
        if (t.k === 'pos' && !acted && lastPos === null) { /* « j'ouvre au bouton à 3 » : la place d'abord, le montant ensuite */ if (hero && !H.pos) { H.pos = POSN[t.m.slice(1).findIndex(Boolean)]; lastPos = null; } continue; }
        if (t.k === 'pos' && !hero && /^(?:ty:|vil)/.test(who || '') && T[j + 1]?.k !== 'sep') { const p = POSN[t.m.slice(1).findIndex(Boolean)]; if (who.startsWith('ty:')) H.types[p] = who.slice(3); who = p; continue; }
        if (t.k === 'pos' && hero && !H.pos) { H.pos = POSN[t.m.slice(1).findIndex(Boolean)]; continue; }
        if (['have', 'noun'].includes(t.k)) continue;
        if (hero && !H.cards && isCard(t) && t.k !== 'num' && t.k !== 'word') { const [C, z] = cardsAt(j, 2); if (C.length === 2) { H.cards = C; j = z - 1; continue; } }
        break;
      }
      return [null, i];
    };
    let carry = null, verb = false; const push = (v, a) => { if (v === 'raise' && !a && !hero && !who && !carry && !acted) return; const w = hero ? 'hero' : who || (v === 'raise' || v === 'call' ? carry : null); ev.push({ k: 'act', v, a, who: w, street }); acted = true; verb = true; carry = null; };
    for (let i = 0; i < T.length;) {
      const t = T[i], m = t.m; let j = i + 1;
      switch (t.k) {
        case 'sep': if (hero || who || verb) carry = verb ? null : hero ? 'hero' : who; verb = false; hero = false; who = null; lastPos = null; break;
        case 'ask': H.ask = true; break;
        case 'blinds': if (!H.bb) { H.sb = +m[1]; H.bb = +m[2]; } break;
        case 'nl': H.bb = +m[1] / 100; H.sb = H.bb / 2; break;
        case 'n': { const v = NUMW[m[1]] || +m[1]; if (['call', 'fold'].includes(T[j]?.k)) { hero = false; who = 'n:' + v; } else if (!acted) H.n = v; break; }
        case 'hu': H.n = 2; break;
        case 'callers': { const v = NUMW[m[1]] || +m[1]; hero = false; who = 'n:' + v; push('call'); who = null; break; }
        case 'vs': if (T[j]?.k === 'pos') { const p = POSN[T[j].m.slice(1).findIndex(Boolean)]; H.vil = p; j++; if (T[j]?.k === 'type') { H.types[p] = TYN[T[j].m.slice(1).findIndex(Boolean)]; j++; } } break;
        case 'stack': H.stack = +(m[1] || m[3]); H.su = m[2] || m[4] || ''; break;
        case 'hero': hero = true; who = null; break;
        case 'vil': hero = false; who = 'vil'; break;
        case 'all': hero = false; who = 'all'; break;
        case 'pos': { const p = POSN[m.slice(1).findIndex(Boolean)], prev = T[i - 1]; if (hero && H.soft && p !== H.pos && !acted) { H.pos = p; H.soft = false; break; } { const L = ev[ev.length - 1]; if (L && !hero && prev?.k !== 'sep' && /^(?:ty:|vil)/.test(L.who || '') && p !== H.pos && !['fold', 'check', 'call', 'raise', 'bet', 'nbet', 'xr', 'allin', 'type'].includes(T[i + 1]?.k)) { if (L.who.startsWith('ty:')) H.types[p] = L.who.slice(3); L.who = p; break; } } if ((hero || (prev && isCard(prev) && H.cards && !acted && who === null)) && !H.pos) { H.pos = p; hero = true; break; } if (hero && p === H.pos) break; const nx = T[i + 1]; if (hero && ev.length && ev[ev.length - 1].who === 'hero' && prev?.k !== 'sep' && !['fold', 'check', 'call', 'raise', 'bet', 'nbet', 'xr', 'allin', 'type'].includes(nx?.k)) break;
          if (!H.pos && !acted && prev?.k !== 'pos' && nx?.k !== 'pos' && (!nx || nx.k === 'sep' || nx.k === 'have' || nx.k === 'stack' || (nx.k === 'num' && +nx.m[1] >= 30) || (isCard(nx) && nx.k !== 'num'))) { H.pos = p; H.soft = true; hero = true; break; } hero = p === H.pos; who = hero ? null : p; lastPos = p; if (pend) { H.types[p] = pend; pend = null; } break; }
        case 'type': { const ty = TYN[m.slice(1).findIndex(Boolean)]; const L = ev[ev.length - 1]; if (lastPos && lastPos !== H.pos) H.types[lastPos] = ty; else if (T[i + 1]?.k === 'pos') pend = ty; else { const k = Object.keys(H.types).find((p) => H.types[p] === ty); if (k) who = k; else if (who === 'vil' || !L || hero) { who = hero ? who : 'ty:' + ty; needPos.push(ty); if (hero) H.vt = ty; } else who = 'ty:' + ty; } if (!hero && !who) who = 'ty:' + ty; break; }
        case 'street': { street = /pre/.test(m[1]) ? 'pre' : /flop/.test(m[1]) ? 'flop' : /turn|tourn/.test(m[1]) ? 'turn' : 'river'; hero = false; who = null; carry = null; if (street === 'pre') break; if (!ev.some((e) => e.k === 'street' && e.street === street)) ev.push({ k: 'street', street });
          const max = street === 'flop' ? 3 : 1; while (T[j] && (['have', 'vil'].includes(T[j].k) && isCard(T[j + 1]))) j++; if (T[j]?.k === 'sep' && isCard(T[skipUn(j + 1)])) j++; j = skipUn(j); if (T[j]?.k === 'brick') { board[street] = [{ brick: 1 }]; j++; break; } if (isCard(T[j])) { const [C, k] = cardsAt(j, max); if (C.length && !board[street].length) { board[street] = C.slice(0, max); j = k; } } break; }
        case 'tex': tex.flop = m[1] ? 'r' : m[2] ? 't' + SU[m[2]] : 'm'; break;
        case 'res': H.win = (!!m[1]) === (hero || (!who)) ? 1 : 0; if (who === 'vil' && m[1]) H.win = 0; break;
        case 'noun': case 'be': break;
        case 'fold': push('fold'); break; case 'check': push('check'); break;
        case 'call': { const [a, k] = amtAt(j); push('call', a); j = k; if (T[k]?.k === 'allin') j++; break; }
        case 'nbet': case 'xr': case 'raise': case 'bet': { const [a, k] = amtAt(j); push('raise', a); j = k; if (a && !a.all && T[k]?.k === 'allin') { ev[ev.length - 1].a = { all: true }; j++; } break; }
        case 'allin': if (!acted && !hero && who === null && T[j]?.k === 'num') { H.stack = +T[j].m[1]; H.su = T[j].m[2] || ''; j++; } else push('raise', { all: true }); break;
        case 'have': case 'show': { let k = j; while (T[k] && ['have'].includes(T[k].k)) k++; if (isCard(T[k]) && !(T[k].k === 'num' && T[k].m[2])) { const [C, z] = cardsAt(k, 2); if (C.length === 2) { if (!H.cards && (hero || (who === null && !acted))) H.cards = C; else if (!hero && (who !== null || acted)) ev.push({ k: 'show', who: who ?? 'vil', c: C }); else if (!H.cards) H.cards = C; j = z; } } else if (T[k]?.k === 'num' && hero && !acted) { H.stack = +T[k].m[1]; H.su = T[k].m[2] || ''; j = k + 1; } break; }
        default: if (isCard(t) && !(t.k === 'num' || t.k === 'word') ) { const [C, z] = cardsAt(i, 2); if (C.length === 2) { if (!H.cards && !(who && who !== 'vil')) H.cards = C; else if (who) ev.push({ k: 'show', who, c: C }); j = Math.max(z, i + 1); } }
          else if (['x', 'frac', 'pct', 'pot'].includes(t.k) && (hero || who)) { const [a, k] = amtAt(i); push('raise', a); j = k; }
          else if (t.k === 'num' || (t.k === 'word' && m[2])) { const v = t.k === 'num' ? +m[1] : NUMW[m[1]], u = m[2] && /^b/.test(m[2]) ? 'bb' : null; if (isCard(t) && !acted && !H.cards && isCard(T[i + 1]) && street === 'pre' && !u) { const [C, z] = cardsAt(i, 2); if (C.length === 2) { H.cards = C; j = z; break; } } const L = ev[ev.length - 1]; if (!acted && v >= 30 && !who) { if (!H.stack) { H.stack = v; H.su = m[2] || ''; } } else if ((hero || who) && !(L && L.who === (hero ? 'hero' : who) && T[i - 1]?.k !== 'sep' && L.a)) push('raise', { v, u }); }
      }
      i = j;
    }
    return { H, ev, board, tex, unk };
  }

  // ================= Table =================
  const ORDER = { 2: ['BTN', 'BB'], 3: ['BTN', 'SB', 'BB'], 4: ['CO', 'BTN', 'SB', 'BB'], 5: ['UTG', 'CO', 'BTN', 'SB', 'BB'], 6: ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB'], 7: ['UTG', 'LJ', 'HJ', 'CO', 'BTN', 'SB', 'BB'], 8: ['UTG', 'UTG+1', 'LJ', 'HJ', 'CO', 'BTN', 'SB', 'BB'], 9: ['UTG', 'UTG+1', 'UTG+2', 'LJ', 'HJ', 'CO', 'BTN', 'SB', 'BB'] };
  const STN = { pre: 'avant le flop', flop: 'au flop', turn: 'au turn', river: 'à la river' }, IX = { pre: 0, flop: 1, turn: 2, river: 3 }, f1 = (x) => (Math.round(x * 100) / 100).toString().replace('.', ',');
  const MISS = (k, t) => ({ ok: false, need: k, msg: t });

  function parse(text, o = {}) {
    const D = read(text || ''), { H, ev, board, tex } = D, sup = [], no = [];
    const out = { H, sup, no, unk: D.unk, steps: [], ok: false };
    if (!H.cards && !H.pos && !ev.length) return { ...out, need: 'vide', msg: 'Raconte la main comme à un ami : ta place, tes cartes, puis ce que chacun fait.' };
    if (!H.pos) return { ...out, need: 'pos', msg: 'Où es-tu assis ? Écris « au bouton », « BB », « UTG »…' };
    if (!H.cards) return { ...out, need: 'cartes', msg: 'Quelles sont tes deux cartes ? Écris « AhKd », « AKs » ou « as roi de pique ».' };
    const said = [H.pos, ...Object.keys(H.types), ...ev.map((e) => e.who).filter((w) => POSN.includes(w))]; let n = H.n || 6; if (!H.n && said.some((p) => ['UTG+1', 'UTG+2', 'LJ'].includes(p))) { n = 9; sup.push('Table de 9'); } n = Math.max(2, Math.min(9, n)); if (said.some((p) => !ORDER[n].includes(p))) { const k = [2, 3, 4, 5, 6, 7, 8, 9].find((z) => z >= n && said.every((p) => ORDER[z].includes(p))) || 9; if (H.n) sup.push(`Table de ${k} : il faut ce nombre pour toutes les places citées`); n = k; }
    out.n = n; const O = ORDER[n], me = O.indexOf(H.pos), P = O.slice(me).concat(O.slice(0, me)), ix = (p) => P.indexOf(p); // siège 0 : toi
    const unit = H.bb || 1, big = ev.find((e) => e.k === 'act' && e.a?.v && e.a.u !== 'bb'); let bbU = unit; if (!H.bb && big && big.street === 'pre' && big.a.v >= 12) no.push(`Montants comptés en blindes. S'ils sont en euros, commence par « 1/2 » ou « 2/5 ».`); const val = (a) => (a.u === 'bb' ? a.v : a.v / bbU);
    if (H.stack && H.bb && !/^b/.test(H.su || '')) H.stack = Math.round((H.stack / H.bb) * 10) / 10; H.stack = Math.max(0, Math.min(1000, H.stack)); if (H.stack && H.stack < 2) H.stack = 2;
    // Cartes : on attribue les couleurs non dites sans créer de tirage.
    const used = new Set(), bad = []; const put = (r, s) => { const c = RK.indexOf(r) * 4 + 'cdhs'.indexOf(s); const id = E.parseCards(r + s)[0]; if (used.has(id)) return false; used.add(id); return id; };
    const given = (c) => c.r && c.s; const all = [...H.cards, ...board.flop, ...board.turn, ...board.river], fixed = []; for (const c of all.concat(ev.filter((e) => e.k === 'show').flatMap((e) => e.c))) if (given(c)) { const id = put(c.r, c.s); if (id === false) return { ...out, need: 'double', msg: `La carte ${c.r}${{ s: '♠', h: '♥', d: '♦', c: '♣' }[c.s]} apparaît deux fois.` }; c.id = id; fixed.push(c); }
    const assign = (c, pref) => { for (const s of pref) { const id = put(c.r, s); if (id !== false) { c.s = s; c.id = id; return true; } } return false; };
    { const [a, b] = H.cards, miss = [a, b].filter((c) => !c.s); if (miss.length) { if (miss.length === 1) { const k = a.s ? a : b, z = a.s ? b : a; if (b.s && !a.s && !a.su && a.r !== b.r) { assign(z, [k.s, ...'shdc']); } else assign(z, a.su === 's' ? [k.s] : 'shdc'.split('').filter((s) => s !== k.s)); } else if (a.su === 's') { const s = 'shdc'.split('').find((x) => ![...used].some((id) => E.cardStr(id)[1] === x)) || 's'; assign(a, [s]); assign(b, [s]); } else { assign(a, [...'shdc']); assign(b, 'hdcs'.split('').filter((s) => s !== a.s)); if (!a.su && a.r !== b.r) sup.push('Cartes de couleurs différentes'); } } if (a.id === undefined || b.id === undefined) return { ...out, need: 'double', msg: 'Ces cartes ne peuvent pas aller ensemble : vérifie les couleurs.' }; }
    const hs = H.cards.map((c) => c.s), suited = hs[0] === hs[1] ? hs[0] : null; let supS = false;
    const colour = (L, tx) => { const free = L.filter((c) => !c.s); if (!free.length) return true; const have = () => L.filter((c) => c.s).map((c) => c.s); for (let k = 0; k < free.length; k++) { const c = free[k]; let pref; if (tx && tx[0] === 't' && tx.length === 2 && have().filter((s) => s === tx[1]).length < 2) pref = [tx[1], ...'shdc']; else if (tx === 'm') pref = [have()[0] || 'h', ...'shdc']; else if (tx === 't' && k === 1) pref = [have()[0], ...'shdc']; else { const on = have(); pref = 'dchs'.split('').sort((x, y) => (on.includes(x) || x === suited) - (on.includes(y) || y === suited)); } if (!assign(c, pref)) return false; } if (!tx) supS = true; return true; };
    if (!colour(board.flop.filter((c) => c.r), tex.flop)) return { ...out, need: 'double', msg: 'Trop de cartes identiques sur le flop.' };
    for (const st of ['turn', 'river']) for (const c of board[st]) { if (c.brick) { const on = new Set(all.filter((x) => x.r).map((x) => x.r)); c.r = '2345678'.split('').find((r) => !on.has(r)) || '2'; } if (c.s) continue; const on = [...board.flop, ...board.turn].filter((x) => x.s).map((x) => x.s); const cnt = (s) => on.filter((x) => x === s).length + (s === suited ? 1 : 0); if (!assign(c, 'dchs'.split('').sort((a, b) => cnt(a) - cnt(b)))) return { ...out, need: 'double', msg: 'Cette carte est déjà sortie quatre fois.' }; supS = true; }
    if (supS) sup.push('Couleurs du tableau non précisées : pas de tirage couleur ajouté');
    const B5 = [...board.flop, ...board.turn, ...board.river].map((c) => c.id);

    // Joueurs : types nommés sans place (« un fish limpe ») → première place libre avant toi.
    const names = {}, seatOf = {};
    for (const e of ev) if (typeof e.who === 'string' && e.who.startsWith('ty:')) { const ty = e.who.slice(3); let p = Object.keys(H.types).find((x) => H.types[x] === ty); if (!p) { const taken = new Set([H.pos, ...Object.keys(H.types), ...ev.map((x) => x.who)]), pre = O.slice(0, me).concat(O.slice(me + 1)); p = pre.slice().reverse().filter((x) => O.indexOf(x) < me && !['SB', 'BB'].includes(x)).concat(['BB', 'SB'], pre).find((x) => !taken.has(x)); H.types[p] = ty; sup.push(`${TYL[ty]} placé ${p === 'BB' || p === 'SB' ? 'en ' : 'au '}${p}`); } e.who = p; }
    const lineup = P.slice(1).map((p) => H.types[p] || 'reg'), t = new TS.Table({ lineup, random: E.rng(7), sb: H.bb ? Math.max(0.1, Math.round((H.sb / H.bb) * 100) / 100) : 0.5, bb: 1, stack: H.stack || 100 }); t.rebuy = false;
    t.players.forEach((p, i) => { p.name = i ? `${H.types[P[i]] ? TYL[H.types[P[i]]] + ' ' : ''}${P[i]}` : 'Toi'; p.stack = H.stack || 100; }); const bt = ix('BTN'); t.button = (bt - 1 + n) % n; t.newHand();
    const known = {}; t.players[0].cards = H.cards.map((c) => c.id); const deck = Array.from({ length: 52 }, (_, i) => i).filter((c) => !used.has(c)), rr = E.rng(11); for (let i = deck.length - 1; i > 0; i--) { const j = (rr() * (i + 1)) | 0; [deck[i], deck[j]] = [deck[j], deck[i]]; } t.players.forEach((p, i) => { if (i) p.cards = [deck.pop(), deck.pop()]; }); t.deck = deck.concat(B5.slice().reverse());
    // Blindes et antes : lignes déjà écrites avec d'anciens noms → on reconstruit l'en-tête à la fin à partir de l'état.
    let lastV = null, stop = null; const steps = out.steps, need = (st) => ({ flop: 3, turn: 4, river: 5 })[st] || 0;
    const play = (type, to, auto) => { const i = t.toAct, p = t.players[i], Lg = t.legal(), st = t.street, pot = t.pot, was = t.cur; if (type === 'raise' && to > Lg.maxTo + 1e-9) to = Lg.maxTo; t.act(type, to); const a = p.acts[p.acts.length - 1]; steps.push({ i, pos: P[i], st, type: a.final === 'fold' ? 'fold' : a.type === 'fold' ? 'check' : a.final, to: p.put || to, add: a.final === 'raise' ? a.to : Lg.toCall, bet: a.final === 'raise' && was <= 1e-9, all: p.allin, auto: !!auto, pot }); if (i) { if (a.final === 'raise' || a.final === 'call') lastV = i; } };
    const say = (i) => (i ? P[i] : 'Toi');
    // Fait parler ceux qui n'ont pas été cités : coucher avant le flop ou face à une mise, parole sinon.
    const quiet = () => { const Lg = t.legal(); play(Lg.canCheck ? 'check' : 'fold', 0, true); };
    const resolve = (w) => { if (w === 'hero') return 0; if (POSN.includes(w)) return ix(w); const live = t.players.map((_, i) => i).filter((i) => i && t.players[i].inHand); if (w === 'vil') { if (lastV && t.players[lastV].inHand) return lastV; if (live.length === 1) return live[0]; const nm = live.filter((i) => H.types[P[i]]); if (nm.length === 1) return nm[0]; return t.toAct || live[0]; } return t.toAct; };
    const act1 = (i, e) => {
      const Lg = t.legal(), a = e.a; if (e.v === 'fold') { play('fold'); return; } if (e.v === 'check') { if (!Lg.canCheck) { no.push(`${say(i)} ne peut pas dire parole face à une mise : compté comme payer.`); play('call'); } else play('check'); return; }
      if (e.v === 'call') { if (Lg.canCheck) play('check'); else play('call'); return; }
      let to, pf = t.street === 'pre'; const fac = Lg.toCall > 1e-9 || pf; if (!a) { to = pf ? (t.raises > 1 ? t.cur * 3 : 2.5 + t.players.filter((p) => p.acts.some((x) => x.final === 'call')).length) : Lg.toCall > 0 ? t.cur * 3 : t.pot * 0.6; sup.push(`${say(i)} : taille non dite, ${f1(Math.min(to, Lg.maxTo))} bb`); } else if (a.all) to = Lg.maxTo; else if (a.x) to = a.x * (t.cur || t.pot); else if (a.f) to = fac ? t.cur + a.f * (t.pot + Lg.toCall) : a.f * t.pot; else to = val(a);
      if (a?.v && to < t.cur + 1e-9 && Lg.toCall > 0) { play('call'); no.push(`${say(i)} : ${f1(to)} bb ne dépasse pas la mise, compté comme payer.`); } else play('raise', to);
      t.aggrPrev = i;
    };
    for (let q = 0; q < ev.length && !stop; q++) {
      const e = ev[q]; if (e.used) continue;
      if (e.k === 'show') { const i = resolve(e.who === 'hero' ? 'vil' : e.who); if (i && e.c) { const C = e.c; for (const c of C) if (!c.s) { const fs = C[0].su === 's' && C[0].s ? [C[0].s] : [...'hdcs'].filter((s) => C[0].su === 's' || s !== C[0].s); if (!assign(c, fs)) assign(c, [...'shdc']); } if (C.every((c) => c.id !== undefined)) known[i] = C.map((c) => c.id); } continue; }
      const st = e.street;
      if (e.k === 'street') {
        for (let g = 0; g < 40 && !t.done && IX[t.street] < IX[st]; g++) {
          if (t.alive().length < 2) break; const i = t.toAct, Lg = t.legal(), others = t.players.filter((p, k) => p.inHand && k !== i && (p.acts.some((a) => a.street === t.street && a.final !== 'check') || p.allin)).length;
          // Le coup continue : il faut au moins un adversaire. Le dernier cité, sinon la grosse blinde, paie.
          const more = (() => { if (Lg.canCheck) return 'check'; if (i === 0) return 'call'; const rest = t.players.map((_, k) => k).filter((k) => k && k !== i && t.players[k].inHand && t.canAct(k) && !t.acted.has(k)), inn = t.players.filter((p, k) => k && p.inHand && t.acted.has(k) && p.put >= t.cur - 1e-9).length; if (inn) return 'fold'; const next = ev.slice(q).find((x) => x.k === 'act' && POSN.includes(x.who) && x.who !== H.pos && t.players[ix(x.who)].inHand), want = next ? ix(next.who) : lastV && t.players[lastV].inHand ? lastV : null; if (want !== null) return want === i ? 'call' : 'fold'; return rest.length ? 'fold' : 'call'; })();
          play(more, 0, true);
        }
        if (t.done && IX[t.street] < IX[st] && t.alive().length < 2) { stop = `Le coup est déjà fini ${STN[t.street]} : tout le monde s'est couché.`; break; } if (B5.length < need(st)) { stop = { flop: 'Il manque les trois cartes du flop.', turn: 'Il manque la carte du turn.', river: 'Il manque la carte de la river.' }[st]; out.need = 'board:' + st; break; }
        continue;
      }
      if (t.done) { no.push('La fin du récit dépasse la fin du coup : ignorée.'); break; }
      if (IX[t.street] > IX[st] || B5.length < need(t.street)) { if (B5.length < need(t.street)) { stop = `Il manque ${{ flop: 'le flop', turn: 'le turn', river: 'la river' }[t.street]}.`; out.need = 'board:' + t.street; break; } no.push(`${e.who === 'hero' ? 'Ton' : 'Une'} action ${STN[st]} arrive trop tard : ignorée.`); continue; }
      if (e.who?.startsWith?.('n:')) { let c = +e.who.slice(2); const nm = new Set(ev.slice(q + 1).filter((x) => x.k === 'act' && POSN.includes(x.who)).map((x) => ix(x.who))); for (let g = 0; g < 12 && c > 0 && !t.done && t.street === st && t.toAct !== 0; g++) { const k = t.toAct, left = [...nm].filter((z) => z !== k && z > 0 && t.canAct(z) && !t.acted.has(z)).length; if (e.v !== 'call') { play('fold'); c--; } else if (nm.has(k) || c > left) { play('call'); c--; } else quiet(); } continue; }
      if (e.who === 'all') { const later = new Set(ev.slice(q + 1).filter((x) => x.k === 'act' && x.street === st && x.who && x.who !== 'all').map((x) => resolve(x.who))); for (let g = 0; g < 12 && !t.done && t.street === st && t.toAct !== 0 && !(e.v === 'fold' && later.has(t.toAct)); g++) { const Lg = t.legal(); play(e.v === 'fold' ? (Lg.canCheck ? 'check' : 'fold') : e.v === 'call' && !Lg.canCheck ? 'call' : Lg.canCheck ? 'check' : 'fold'); } continue; }
      let i = e.who === null || e.who === undefined ? null : resolve(e.who);
      if (i === null) { // Sans sujet : une mise vient du dernier relanceur, une réponse de celui qui doit parler.
        i = e.v === 'raise' && t.cur <= 1e-9 && t.players[t.aggrPrev ?? 0]?.inHand ? (t.aggrPrev ?? t.toAct) : t.toAct; const z = H.vil ? ix(H.vil) : -1; if (e.v !== 'fold' && z > 0 && i && t.canAct(z) && !t.acted.has(z)) i = z; }
      if (!t.players[i].inHand) { no.push(`${say(i)} était déjà couché : action ignorée.`); continue; } if (!t.canAct(i)) { no.push(`${say(i)} est déjà à tapis : action ignorée.`); continue; }
      let g = 0; const s0 = t.street; while (!t.done && t.toAct !== i && t.street === s0 && g++ < 12) { const k = t.toAct, Lg = t.legal(), lt = t.street === 'pre' && k && !t.acted.has(k) ? ev.slice(q + 1).find((x) => !x.used && x.k === 'act' && x.street === 'pre' && x.who === P[k] && x.v !== 'fold') : null; if (lt && t.cur <= 1 + 1e-9) { lt.used = true; act1(k, lt); } else if (k === 0 && !Lg.canCheck) { const later = ev.slice(q + 1).some((x) => x.k === 'act' && x.who === 'hero'); play(later ? 'call' : 'fold', 0, true); } else quiet(); }
      if (t.done || t.street !== s0) { no.push(`${say(i)} ne peut pas parler à ce moment : action ignorée.`); continue; }
      act1(i, e);
    }
    // Fin du récit : main gagnée, perdue, ou question en suspens.
    if (!stop && !t.done && (H.ask || t.toAct === 0 || !ev.length)) { let g = 0; const s0 = t.street; while (!t.done && t.toAct !== 0 && t.street === s0 && g++ < 12) quiet(); if (!t.done && t.toAct === 0 && B5.length >= need(t.street)) out.ask = true; else if (!t.done && B5.length < need(t.street)) { out.need = 'board:' + t.street; out.wait = { flop: 'Le flop ?', turn: 'Le turn ?', river: 'La river ?' }[t.street]; } }
    else if (!stop && !t.done && B5.length < need(t.street)) { out.need = 'board:' + t.street; out.wait = { flop: 'Le flop ?', turn: 'Le turn ?', river: 'La river ?' }[t.street]; }
    const heroActs = steps.filter((s) => s.i === 0 && !s.auto).length;
    Object.assign(out, { t, P, known, board: B5, msg: stop, ok: !stop && (heroActs > 0 || !!out.ask), hero: H.cards.map((c) => c.id) });
    for (const s of steps) if (s.auto && s.type !== 'fold' && s.type !== 'check') sup.push(`${s.i ? say(s.i) + ' paie' : 'Tu paies'} ${STN[s.st]}`);
    if (!t.done && t.players[t.toAct]?.inHand && !out.need) { const Lg = t.legal(); out.next = { i: t.toAct, pos: P[t.toAct], hero: t.toAct === 0, check: Lg.canCheck, call: Lg.toCall, pot: t.pot, st: t.street, max: Lg.maxTo }; }
    out.raw = toHH(out, o); return out;
  }

  // Historique au format lu par le reste de l'application. Les cartes non montrées n'y figurent jamais.
  function toHH(R, o = {}) {
    const { t, P, steps, known } = R, c = (x) => E.cardStr(x), z = (x) => x.toFixed(2), id = o.id || Date.now(), L = [`PokerStars Hand #${id}:  Hold'em No Limit (${z(t.sb)}/${z(t.bb)}) - ${(o.date || new Date().toISOString().slice(0, 10)).replace(/-/g, '/')} 12:00:00`, `Table 'Racontée' ${t.n}-max Seat #${t.button + 1} is the button`];
    t.players.forEach((p, i) => L.push(`Seat ${i + 1}: ${p.name} (${z(p.start)} in chips)`)); L.push(`${t.players[t.sbi].name}: posts small blind ${z(t.sb)}`, `${t.players[t.bbi].name}: posts big blind ${z(t.bb)}`, '*** HOLE CARDS ***', `Dealt to Toi [${R.hero ? R.hero.map(c).join(' ') : t.players[0].cards.map(c).join(' ')}]`);
    let st = 'pre'; const B = R.board || [], hd = { flop: () => `*** FLOP *** [${B.slice(0, 3).map(c).join(' ')}]`, turn: () => `*** TURN *** [${B.slice(0, 3).map(c).join(' ')}] [${c(B[3])}]`, river: () => `*** RIVER *** [${B.slice(0, 4).map(c).join(' ')}] [${c(B[4])}]` }, go = (s) => { while (IX[st] < IX[s]) { st = ['pre', 'flop', 'turn', 'river'][IX[st] + 1]; if (B.length >= { flop: 3, turn: 4, river: 5 }[st]) L.push(hd[st]()); } };
    let cur = t.bb; for (const s of steps) { if (s.st !== st) { go(s.st); cur = 0; } const nm = t.players[s.i].name, al = s.all ? ' and is all-in' : ''; if (s.type === 'fold') L.push(`${nm}: folds`); else if (s.type === 'check') L.push(`${nm}: checks`); else if (s.type === 'call') L.push(`${nm}: calls ${z(s.add)}${al}`); else if (s.bet) { L.push(`${nm}: bets ${z(s.add)}${al}`); cur = s.add; } else { L.push(`${nm}: raises ${z(s.add - cur)} to ${z(s.add)}${al}`); cur = s.add; } }
    if (!R.ask && B.length > { pre: 0, flop: 3, turn: 4, river: 5 }[st]) go(B.length === 5 ? 'river' : B.length === 4 ? 'turn' : 'flop');
    const sh = Object.entries(known || {}); if (sh.length) { L.push('*** SHOW DOWN ***'); sh.forEach(([i, x]) => L.push(`${t.players[i].name}: shows [${x.map(c).join(' ')}]`)); }
    L.push('*** SUMMARY ***', `Total pot ${z(t.pot)} | Rake 0`); return L.join('\n');
  }
  // Résultat net en bb quand il est connu : dit dans le récit, ou déduit des cartes montrées et des couchers.
  function net(R) {
    const { t, H, known } = R, me = t.players[0], put = me.total, live = t.alive(); if (!me.inHand) return -put; if (live.length === 1) return t.pot - put; if (H.win === 1) return t.pot - put; if (H.win === 0) return -put;
    const op = t.players.map((_, i) => i).filter((i) => i && t.players[i].inHand); if (R.board.length === 5 && t.done && op.every((i) => known[i])) { const v = (x) => E.evaluate([...x, ...R.board]), a = v(R.hero), m = Math.max(...op.map((i) => v(known[i]))); return a > m ? t.pot - put : a < m ? -put : t.pot / (1 + op.filter((i) => v(known[i]) === a).length) - put; } return null;
  }
  // Le récit inverse : une main déjà connue, en une phrase à partager.
  function tell(R) {
    const c = (x) => E.cardStr(x), out = [`${R.t.n} joueurs, ${f1(R.t.players[0].start)}bb effectif, hero ${R.P[0]} avec ${R.hero.map(c).join('')}`]; let st = 'pre', S = []; const V = { fold: 'fold', check: 'check', call: 'call' }, B = R.board;
    for (const s of R.steps) { if (s.st !== st) { out.push(S.join(', ')); S = []; st = s.st; S.push(st === 'flop' ? 'flop ' + B.slice(0, 3).map(c).join('') : st === 'turn' ? 'turn ' + c(B[3]) : 'river ' + c(B[4])); } S.push(`${s.i ? s.pos : 'hero'} ${s.type === 'raise' ? (s.bet ? 'bet ' : 'raise ') + String(Math.round(s.add * 100) / 100) : V[s.type]}`); } out.push(S.join(', ')); return out.filter(Boolean).join('. ');
  }
  const api = { parse, read, lex, net, tell, toHH, ORDER, TYL };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Recit = api;
})(typeof window !== 'undefined' ? window : globalThis);

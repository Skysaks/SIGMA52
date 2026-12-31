// Voie rapide : de zéro à la table par le chemin le plus court. Logique pure (testable sans navigateur) :
// compétences, leçons d'une minute, exercices tirés du moteur de table, modèle de maîtrise (Bayesian Knowledge Tracing), permis de jouer.
(function (root) {
  const req = (g, f) => root[g] || (typeof require !== 'undefined' ? (() => { try { return require(f); } catch (e) { return null; } })() : null);
  const E = req('Engine', './engine.js'), TS = req('TableSim', './table.js'), PB = req('Playbook', './playbook.js'), PF = req('PushFold', './pushfold.js'), SV = req('Solver', './solver.js'), SP = req('Spots', './spots.js'), B = req('Board', './board.js');
  const fr = (x, d = 0) => Number(x).toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
  const bbs = (x) => fr(x, Math.abs(x - Math.round(x)) < 0.05 ? 0 : 1) + '\u00a0bb';

  // ---------------- Compétences ----------------
  // route : cash (tronc commun), tournoi, live. min : réponses minimales avant de valider. err : erreurs mesurées liées (playbook.js).
  const SKILLS = [
    { id: 'mains', route: 'cash', t: 'Quelle main gagne', min: 5, kind: 'spot',
      rule: 'Ta main, ce sont les 5 meilleures cartes parmi 7 : tes 2 cartes et les 5 du milieu.',
      pts: ['Du plus faible au plus fort : hauteur, paire, double paire, brelan, suite, couleur, full, carré, quinte flush.', 'À main égale, la carte la plus haute à côté départage : c\'est le « kicker ».', 'Regarde toujours si le tableau seul fait déjà la main : dans ce cas, on partage.'], ex: { cards: 'AhKd', board: 'As9c5d2hJs', txt: 'Paire d\'as, kicker roi. Tu bats A♣ Q♣ : même paire, mais roi contre dame.' } },
    { id: 'tour', route: 'cash', t: 'Le déroulé d\'une main', min: 6, kind: 'quiz',
      rule: 'Plus tu parles tard, plus tu en sais. Le bouton parle en dernier sur toutes les rues après le flop : c\'est la meilleure place.',
      pts: ['Deux joueurs misent avant de voir leurs cartes : petite blinde (SB) et grosse blinde (BB).', 'Les places, dans l\'ordre de parole avant le flop : UTG et HJ (début de parole), CO (cutoff), BTN (bouton), puis SB et BB.', 'Quatre tours de mise : avant le flop, flop (3 cartes), turn (1), river (1).', 'À ton tour : te coucher, dire parole (si personne n\'a misé), payer, ou relancer.'] },
    { id: 'entrer', route: 'cash', t: 'Entrer dans le coup', min: 8, kind: 'table', rules: ['open'], err: ['loose', 'limp', 'nopos'],
      rule: 'Si personne n\'a relancé avant toi : relance ou couche-toi. Ne paie jamais juste la blinde.',
      pts: ['Début de parole : paires, as assortis, deux grosses cartes assorties, AJ et KQ.', 'Cutoff : ajoute les suites assorties qui se touchent (T9s, 98s…), AT, KJ, QJ.', 'Bouton et petite blinde : ajoute les rois assortis, les as à partir de A7, K9, Q9, J9.', 'Toujours la même taille, 2,5 bb (3 bb en petite blinde) : ta mise ne dit rien de ta main.'], grid: true },
    { id: 'valeur', route: 'cash', t: 'Miser gros quand tu as une main', min: 8, kind: 'table', rules: ['valeur', 'valeur', 'valeur', 'bluff'], err: ['smallbet', 'timid', 'slowplay'],
      rule: 'Top paire avec un bon kicker, ou mieux : mise deux tiers du pot, à chaque rue.',
      pts: ['Contre un joueur qui paie tout, monte à 85 % du pot : il paie pareil.', 'Pas de piège : checker une très grosse main fait perdre des mises que tu ne récupères pas.', 'Une paire moyenne n\'est pas une main de valeur : garde le pot petit.'], ex: { cards: 'AsQd', board: 'Qh7c3s', txt: 'Top paire, kicker as : mise 2/3 du pot au flop, au turn et à la river.' } },
    { id: 'payer', route: 'cash', t: 'Payer ou coucher', min: 8, kind: 'table', rules: ['payer'], err: ['payoff', 'payriver'],
      rule: 'Une paire moyenne paie une fois, au flop. Pas trois.',
      pts: ['Top paire ou mieux : paie les mises normales.', 'Un joueur passif qui relance a presque toujours double paire ou mieux : une seule paire se couche.', 'Un maniaque mise avec n\'importe quoi : là, tes paires paient.'], ex: { cards: '9h8h', board: 'Kc9d4s', txt: 'Paire moyenne. Une mise de la moitié du pot : paie. Une deuxième mise au turn : couche.' } },
    { id: 'fish', route: 'cash', t: 'Repérer le fish', min: 3, kind: 'radar', err: ['noread'],
      rule: 'Le fish se voit à trois choses : il entre sans relancer, il paie tout, il montre des mains bizarres.',
      pts: ['Signal n° 1, le limp : payer la blinde au lieu de relancer.', 'Il voit le flop une main sur deux, et va souvent jusqu\'à l\'abattage.', 'Assieds-toi à sa gauche : tu parles après lui, tu sais ce qu\'il fait avant de décider.', 'Contre lui : grosses mises avec tes bonnes mains, aucun bluff.'] },
    { id: 'bluff', route: 'cash', t: 'Bluffer peu, au bon moment', min: 8, kind: 'table', rules: ['bluff'], err: ['bluff'],
      rule: 'Une seule tentative : un tiers du pot, au flop, si tu as relancé avant le flop et qu\'il reste un seul adversaire.',
      pts: ['Contre un fish : zéro bluff. Il ne se couche pas.', 'Contre plusieurs joueurs : zéro bluff.', 'Il a payé ? Tu abandonnes, sauf si ta main s\'est améliorée.'] },
    { id: 'iso', route: 'cash', t: 'Attaquer les limpeurs', min: 6, kind: 'table', rules: ['iso'], err: ['noiso'],
      rule: 'Quelqu\'un a juste payé la blinde ? Relance à 4 bb, plus 1 bb par limpeur, avec une bonne main.',
      pts: ['But : jouer seul contre lui, avec une meilleure main et l\'initiative.', 'Mains : 77 et plus, A9s et plus, deux figures, AT et plus. Un peu plus large si c\'est un fish et que tu es en position.', 'Sinon couche-toi : payer derrière lui, c\'est jouer son jeu.'] },
    { id: 'face', route: 'cash', t: 'Face à une relance', min: 8, kind: 'table', rules: ['face', 'face', 'face3'], err: ['coldcall'],
      rule: 'Dames ou mieux, ou AK : sur-relance. Bonne main en position : paie. Le reste : couche.',
      pts: ['Sur-relance à 3 fois la mise, 4 fois si tu es dans les blindes.', 'Petite paire : paie seulement si ça coûte moins de 1/15 du tapis, pour toucher un brelan.', 'Petite blinde : sur-relance ou couché, jamais payer.', 'Si on te sur-relance, garde seulement QQ+, AK. Contre un joueur très serré : rois et as.'] },
    { id: 'tirage', route: 'cash', t: 'Payer un tirage au juste prix', min: 7, kind: 'table', rules: ['tirage'], err: ['chase'],
      rule: 'Compte tes cartes utiles, multiplie par 2 : c\'est ta chance en %. Compare au prix.',
      pts: ['Tirage couleur : 9 cartes, environ 18 %. Suite par les deux bouts : 8 cartes, 16 %. Suite par le milieu : 4 cartes, 8 %.', 'Prix à battre : mise d\'un tiers du pot 20 %, demi-pot 25 %, pot 33 %.', 'Un fish te paiera si tu touches : tu peux accepter un prix un peu trop cher, jamais au double.'], ex: { cards: 'Ah5h', board: 'Kh8h2c', txt: '9 cœurs restants : 18 %. Mise d\'un tiers du pot : il faut 20 %. Tu gagneras encore si tu touches : paie.' } },
    { id: 'session', route: 'cash', t: 'La session : limite, table, arrêt', min: 7, kind: 'quiz',
      rule: 'Avant de jouer, trois nombres : ta limite (40 caves), ton arrêt (3 caves perdues), ta durée.',
      pts: ['Une cave = 100 bb. En NL2, c\'est 2 €.', 'Une seule table pour commencer.', 'Tu notes tes décisions, pas tes gains : sur une session, le résultat est surtout du hasard.'] },
    // Tournoi
    { id: 'zones', route: 'tournoi', t: 'Ton tapis en grosses blindes', min: 6, kind: 'gen',
      rule: 'Tapis divisé par la grosse blinde. Au-dessus de 40 bb : jeu normal. De 16 à 40 : relances à 2,2 bb, pas de petits coups spéculatifs. 15 et moins : tapis ou couché.',
      pts: ['Refais le calcul à chaque niveau : ton tapis fond même sans jouer.', 'En dessous de 10 bb, chaque tour d\'attente coûte cher : attaque avant d\'y être.'] },
    { id: 'push', route: 'tournoi', t: 'Tapis ou couché', min: 10, kind: 'gen', err: ['nopush'],
      rule: 'À 15 bb ou moins et premier à entrer : tapis ou couché. Moins il reste de joueurs derrière, plus tu pousses large.',
      pts: ['Avec 5 joueurs ou moins derrière toi, toutes les paires et tous les as assortis poussent à 10 bb.', 'À 10 bb : une main sur quatre en début de parole (table de 6), plus de deux sur cinq au bouton, sept sur dix en petite blinde.', 'Tu gagnes surtout quand tout le monde se couche : les blindes et antes valent un quart de ton tapis à 10 bb.'], push: true },
    { id: 'calljam', route: 'tournoi', t: 'Payer un tapis', min: 8, kind: 'gen', err: ['callwide'],
      rule: 'Payer demande une main plus forte que pousser : tu ne peux plus gagner sans abattage.',
      pts: ['Regarde qui pousse : en début de parole, range serrée ; au bouton ou en petite blinde, range large.', 'Calcule le prix : ce que tu paies ÷ le pot final.', 'Plus son tapis est court, plus tu paies large.'] },
    { id: 'bulle', route: 'tournoi', t: 'La bulle et les paliers', min: 6, kind: 'gen',
      rule: 'Près de l\'argent, perdre ton tapis coûte plus que le doubler ne rapporte. Paie plus serré, attaque ceux qui ont peur.',
      pts: ['Le même call peut être bon en jetons et mauvais en argent.', 'Gros tapis : mets la pression sur les tapis moyens.', 'Très petit tapis : tu as moins à perdre, pousse avant d\'être ruiné par les blindes.'] },
    { id: 'planmtt', route: 'tournoi', t: 'Le plan d\'un tournoi', min: 6, kind: 'quiz',
      rule: 'La plupart du temps, tu ne toucheras rien. Budget : au moins 100 entrées devant toi.',
      pts: ['Début : jeu solide, grosses mains, gros pots contre les fish.', 'Milieu : vole les blindes, surveille ton tapis en bb.', 'Fin : tapis ou couché, puis les paliers.'] },
    // Casino et club
    { id: 'procedure', route: 'live', t: 'Les gestes qui engagent', min: 8, kind: 'quiz',
      rule: 'Annonce toujours ton action à voix haute, avant de toucher tes jetons.',
      pts: ['Un seul gros jeton posé sans rien dire = tu paies, tu ne relances pas.', 'Jetons en un seul geste. En deux fois, seul le premier compte.', 'Garde tes cartes protégées et ne les rends jamais avant d\'avoir reçu le pot.', 'Un doute, un litige : « Floor, s\'il vous plaît ».'] },
    { id: 'livejeu', route: 'live', t: 'Jouer une table physique', min: 10, kind: 'table', live: true, rules: ['open', 'iso', 'face', 'valeur', 'payer', 'bluff'],
      rule: 'Même méthode, mises plus grosses : ouvre à 5 bb, isole à 6 bb plus 1 par limpeur.',
      pts: ['Les pots se jouent à trois ou quatre : une paire vaut moins, le bluff ne marche presque jamais.', 'Environ 30 mains par heure : l\'ennui est ton premier adversaire. Ne joue pas une main pour t\'occuper.', 'Pendant les mains où tu es couché, observe : c\'est là que tu repères le fish.'] },
    { id: 'signes', route: 'live', t: 'Le fish en vrai', min: 6, kind: 'quiz',
      rule: 'En salle, regarde les actions et les jetons, pas les visages.',
      pts: ['Limps à répétition, tailles sans logique, cartes montrées fièrement : bonne table.', 'Les gestes trompent : ne change pas une décision claire pour un « tell ».', 'Demande une place à sa gauche dès qu\'elle se libère.'] },
    { id: 'soiree', route: 'live', t: 'Ta première soirée', min: 6, kind: 'quiz',
      rule: 'Décide avant d\'entrer : combien tu poses, à quelle heure tu pars.',
      pts: ['Pièce d\'identité, établissement autorisé, liste d\'attente auprès du floor.', 'Demande le prélèvement (rake) avant de t\'asseoir.', 'Téléphone rangé pendant les mains, aucune aide à la table.'] },
  ];
  const byId = Object.fromEntries(SKILLS.map((s) => [s.id, s]));
  const ROUTES = { cash: { t: 'Cash game en ligne', d: 'Le meilleur départ : tu joues la limite que tu veux, tu pars quand tu veux.' }, tournoi: { t: 'Tournois', d: 'Petite mise, gros prix, longues séries sans gain. Le tronc commun, puis les tapis courts.' }, live: { t: 'Casino ou club', d: 'Adversaires plus faibles, blindes plus chères. Le tronc commun, puis les règles de la salle.' } };

  // ---------------- Quiz ----------------
  const Q = (q, opts, ok, why) => ({ q, opts, ok, why });
  const QUIZ = {
    tour: [
      Q('« BTN » sur la table, c\'est…', ['Le premier à parler', 'Le bouton, la meilleure place', 'La grosse blinde'], 1, 'BTN = bouton. Juste avant lui, CO (cutoff). UTG parle en premier avant le flop.'),
      Q('Avant le flop, qui parle en premier ?', ['Le bouton', 'Le joueur à gauche de la grosse blinde', 'La petite blinde'], 1, 'Les blindes ont déjà misé : la parole commence juste après elles.'),
      Q('Après le flop, qui parle en dernier ?', ['Le bouton, s\'il est encore en jeu', 'La grosse blinde', 'Celui qui a relancé'], 0, 'C\'est ce qui fait du bouton la meilleure place.'),
      Q('Combien de cartes communes en tout ?', ['3', '4', '5'], 2, 'Flop 3, turn 1, river 1.'),
      Q('Blindes 0,05/0,10 €. Quelqu\'un relance à 0,30 €. Sur-relance minimum ?', ['0,40 €', '0,50 €', '0,60 €'], 1, 'Il a ajouté 0,20 € à la grosse blinde : il faut ajouter au moins autant. 0,30 + 0,20 = 0,50.'),
      Q('Tableau : A K Q J 10 de couleurs différentes. Tu as 2-2, lui 9-9. Qui gagne ?', ['Lui, sa paire est plus haute', 'Partage : la suite est au tableau', 'Toi'], 1, 'La meilleure main de 5 cartes est la suite du tableau, pour vous deux.'),
      Q('Tu es à tapis pour 5 €. Deux autres joueurs continuent de miser entre eux. Que peux-tu gagner ?', ['Tout', 'Le pot principal : 5 € par joueur au plus', 'Rien'], 1, 'Ce qu\'ils ajoutent va dans un pot annexe, que tu ne peux pas gagner.'),
      Q('Personne n\'a relancé, tu es en grosse blinde. Tu peux…', ['Dire parole et voir le flop gratuitement', 'Seulement te coucher', 'Payer 1 bb de plus'], 0, 'Ta mise est déjà au milieu. Tu peux aussi relancer.'),
      Q('« 100 bb » veut dire…', ['100 €', '100 fois la grosse blinde', '100 mains'], 1, 'On compte tout en grosses blindes : ça marche à toutes les limites.'),
      Q('Tu as A♠ 8♠, lui A♦ K♣. Tableau : A♥ Q♣ 7♦ 5♠ 2♣. Qui gagne ?', ['Partage : paire d\'as tous les deux', 'Lui : roi en kicker', 'Toi'], 1, 'Même paire : son roi bat ta meilleure carte à côté, la dame du tableau.'),
    ],
    session: [
      Q('Tu as 80 € pour jouer. Avec la règle des 40 caves, quelle limite ?', ['NL2 (cave de 2 €)', 'NL5 (cave de 5 €)', 'NL10 (cave de 10 €)'], 0, '80 ÷ 40 = 2 € par cave.'),
      Q('Tu viens de perdre 3 caves. Que fais-tu ?', ['Je double la limite pour me refaire', 'J\'arrête pour aujourd\'hui', 'Je joue plus serré'], 1, 'L\'arrêt se décide avant, pas pendant : après trois caves perdues, tes décisions se dégradent sans que tu le sentes.'),
      Q('Deux tables à la même limite. Laquelle ?', ['Beaucoup de joueurs voient le flop, gros pots', 'Peu de joueurs voient le flop, petits pots'], 0, 'Ton gain vient des joueurs qui paient trop, pas de ton talent.'),
      Q('Le fish est assis. Quelle place prends-tu ?', ['Juste à sa gauche', 'Juste à sa droite', 'En face'], 0, 'À sa gauche, tu parles après lui : tu sais ce qu\'il fait avant de décider.'),
      Q('Pendant la session, SIGMA 52 est…', ['Ouvert pour vérifier une main', 'Fermé'], 1, 'Les aides en cours de jeu font fermer le compte. On étudie avant et après.'),
      Q('Tu perds une cave avec une paire d\'as contre un tirage qui touche. Que notes-tu ?', ['Que j\'ai joué malchanceux', 'La main, pour vérifier plus tard si ma décision était bonne', 'Que ce joueur triche'], 1, 'Une bonne décision peut perdre. Ce qui compte, c\'est de savoir si elle était bonne.'),
      Q('Combien de tables pour ta première session ?', ['Une', 'Quatre', 'Autant que possible'], 0, 'Tu dois avoir le temps de regarder qui limpe et qui paie.'),
      Q('Après 200 mains, tu as gagné 4 caves. Qu\'as-tu prouvé ?', ['Que je bats la limite', 'Rien encore'], 1, 'Sur quelques centaines de mains, le hasard écrase tout. Il en faut des dizaines de milliers.'),
      Q('Session finie. La première chose utile ?', ['Importer les mains et revoir les plus gros pots', 'Rejouer tout de suite', 'Changer de room'], 0, 'C\'est là que tu trouves tes vraies erreurs, et elles deviennent tes prochains exercices.'),
    ],
    planmtt: [
      Q('100 € de budget tournois. Quel droit d\'entrée au plus ?', ['1 €', '5 €', '10 €'], 0, '100 entrées d\'avance au moins : les longues séries sans gain sont normales.'),
      Q('Tu termines hors de l\'argent 8 fois sur 10. C\'est…', ['La preuve que je joue mal', 'Normal, même pour un bon joueur'], 1, 'En général, 10 à 15 % des places sont payées. Presque tout le gain vient de quelques bons résultats.'),
      Q('Début de tournoi, 150 bb. Un fish limpe, tu as K-K. Que fais-tu ?', ['Je limpe pour piéger', 'Je relance gros', 'Tapis'], 1, 'Même méthode qu\'en cash game : fais payer les mains moins bonnes.'),
      Q('Il te reste 12 bb, tu es premier à parler au bouton avec A-5 assortis.', ['Je relance à 2,2 bb', 'Tapis', 'J\'attends mieux'], 1, 'À 12 bb, une petite relance engage déjà une grosse part du tapis : pousse ou couche.'),
      Q('Tu gagnes ta place pour l\'argent dans deux éliminations. Tapis moyen. Un gros tapis pousse, tu as A-J.', ['Je paie toujours', 'Je couche souvent', 'Je regarde l\'horloge'], 1, 'Sortir maintenant te coûte une place payée presque acquise.'),
      Q('Deux tables finales de suite, 300 € gagnés. Ta limite ?', ['Je passe aux tournois à 50 €', 'Je garde la règle des 100 entrées'], 1, 'La règle vaut aussi quand ça va bien : 300 € couvrent des entrées à 3 €.'),
      Q('« Late registration » : s\'inscrire en retard avec 20 bb…', ['Est interdit', 'Te fait commencer directement en tapis court'], 1, 'C\'est permis, mais tu perds les niveaux profonds où les fish donnent leurs jetons.'),
    ],
    procedure: [
      Q('Face à une mise de 15 €, tu poses un jeton de 100 € sans rien dire.', ['Je relance à 100 €', 'Je paie 15 €'], 1, 'Règle du jeton unique : sans annonce, c\'est un call.'),
      Q('Tu veux relancer à 40 €. La façon sûre ?', ['Dire « relance à 40 », puis poser les jetons', 'Poser 15, puis ajouter 25', 'Pousser les jetons et voir'], 0, 'L\'annonce engage le montant. Deux gestes = seul le premier compte.'),
      Q('Tu dis « Je paie » à ton tour, puis tu vois ton erreur.', ['Je peux changer d\'avis', 'Je dois payer'], 1, 'Une annonce faite à ton tour t\'engage.'),
      Q('Abattage. Tu as gagné. Quand rends-tu tes cartes ?', ['Dès que je vois que je gagne', 'Une fois le pot poussé vers moi'], 1, 'Une main jetée dans les cartes mortes est perdue.'),
      Q('Pour gagner à l\'abattage, tu montres…', ['La carte qui compte', 'Mes deux cartes'], 1, 'Les deux, face visible.'),
      Q('Mise de 20, relance à 50. Prochaine relance minimum ?', ['70', '80', '100'], 1, 'La relance ajoutait 30 : 50 + 30 = 80.'),
      Q('Un désaccord avec un joueur sur une mise.', ['Je discute avec lui', '« Floor, s\'il vous plaît »'], 1, 'Le responsable de salle tranche, calmement.'),
      Q('Ce n\'est pas ton tour, mais tu sais déjà que tu te couches.', ['Je jette mes cartes tout de suite', 'J\'attends mon tour'], 1, 'Agir hors tour donne une information aux autres et peut être pénalisé.'),
      Q('Ton téléphone sonne pendant une main.', ['Je réponds vite à table', 'Je l\'ignore ou je sors de la main'], 1, 'Aucun appareil pendant une main.'),
      Q('Tes cartes pendant que tu réfléchis ?', ['Dans la main, sous la table', 'Sur la table, protégées par un jeton'], 1, 'Elles restent visibles et le croupier ne peut pas les ramasser par erreur.'),
    ],
    signes: [
      Q('Quel joueur veux-tu à ta droite ?', ['Celui qui limpe six mains de suite', 'Celui qui n\'a rien joué depuis une heure', 'Celui qui sur-relance tout le monde'], 0, 'Tu parleras après lui : tu pourras isoler ses limps.'),
      Q('Un joueur silencieux et passif relance soudain à la river. Tu as top paire.', ['Il bluffe, je paie', 'Je couche'], 1, 'Un passif qui se réveille a presque toujours une très grosse main.'),
      Q('Un joueur mise 5 € dans un pot de 60 €, puis montre une double paire.', ['Un professionnel', 'Un joueur qui mise sans logique : bonne cible'], 1, 'Des tailles sans rapport avec la main : il ne maximise rien, et il paiera tes grosses mises.'),
      Q('Ses mains tremblent en misant. Tu as une décision claire : coucher.', ['Je paie, il a peur', 'Je couche comme prévu'], 1, 'Un signe physique ne renverse pas une décision claire. Les tremblements accompagnent souvent… une grosse main.'),
      Q('Trois joueurs limpent, tu as A♠ Q♠ au bouton (blindes 1/2 €).', ['Je paie 2 €', 'Je relance à 18 €', 'Je relance à 6 €'], 1, '6 bb plus 1 par limpeur : 9 bb, soit 18 €. À 6 €, tout le monde paie.'),
      Q('Quand observes-tu le mieux la table ?', ['Quand je joue', 'Quand je suis couché'], 1, 'Tu es couché quatre mains sur cinq : c\'est du temps d\'observation gratuit.'),
      Q('Le fish quitte la table, il reste des habitués sérieux.', ['Je reste, je suis lancé', 'Je demande un changement de table ou je pars'], 1, 'Sans joueur faible, le prélèvement de la salle mange l\'écart.'),
    ],
    soiree: [
      Q('Où peux-tu jouer au poker pour de l\'argent, en salle, en France ?', ['Casinos et clubs autorisés', 'N\'importe quel bar', 'Une partie privée payante'], 0, 'Les parties d\'argent privées sont hors cadre légal.'),
      Q('Avant de t\'asseoir, tu demandes…', ['Qui est le plus mauvais', 'Comment la salle se rémunère', 'Le nom des joueurs'], 1, 'Prélèvement par pot ou à l\'heure : cela change ton résultat réel.'),
      Q('Tu as prévu 200 € pour la soirée. Ils sont perdus à 22 h.', ['Je retire 200 € de plus', 'Je rentre'], 1, 'Le montant se décide avant d\'entrer, et ne bouge plus.'),
      Q('Tu vois environ combien de mains par heure ?', ['30', '100', '300'], 0, '25 à 35 mains par heure.'),
      Q('Tu ne connais pas une règle de la salle.', ['Je fais comme si', 'Je demande au croupier'], 1, 'C\'est normal, et le croupier est là pour ça.'),
      Q('La main est finie, tu veux la retenir.', ['Je la note au téléphone, hors de la main', 'Je demande son avis à la table'], 0, 'Position, tapis, tailles : une ligne suffit. Tu la rejoues chez toi.'),
      Q('Ton budget « poker » vient de…', ['De l\'argent que je peux perdre en entier', 'Du loyer, je le remettrai'], 0, 'Si perdre cette somme change ton mois, elle n\'est pas pour le poker.'),
    ],
  };

  // ---------------- Exercices sur table ----------------
  const POOL = { micro: [['station', 0.36], ['reg', 0.28], ['nit', 0.18], ['maniaque', 0.18]], live: [['station', 0.46], ['action', 0.2], ['nit', 0.18], ['prolive', 0.16]] };
  const pick = (r, P) => { let x = r(); for (const [k, w] of P) { x -= w; if (x <= 0) return k; } return P[0][0]; };
  const SHORT = { station: 'Fish', maniaque: 'Maniaque', nit: 'Serré', reg: 'Régulier' };
  const kind = (p) => TS.kindOf(TS.PROFILES[p.profile], p.profile);
  const seatName = (t, i) => (i === 0 ? 'Toi' : `${SHORT[kind(t.players[i])]} (${posOf(t, i)})`);
  // À plus de 6 joueurs, les places entre UTG et HJ sont regroupées sous « milieu » (MP).
  function posOf(t, i) { const o = t.seatOrder(t.button), n = o.length, p = TS.posName(t, i); return n > 6 && p === 'UTG' && o.indexOf(i) > 2 ? 'MP' : p; }
  function story(t) {
    let raised = false; const out = [], bb = t.bb, cnt = {}, ST = { pre: 'Avant le flop', flop: 'Flop', turn: 'Turn', river: 'River' };
    for (const st of ['pre', 'flop', 'turn', 'river']) {
      const parts = []; let folds = 0; const flush = () => { if (folds) { parts.push(folds === 1 ? 'un joueur se couche' : `${folds} joueurs se couchent`); folds = 0; } };
      for (const s of t.seq.filter((x) => x.street === st)) {
        const k = (cnt[s.i + st] = (cnt[s.i + st] || 0) + 1), a = t.players[s.i].acts.filter((x) => x.street === st)[k - 1];
        if (s.final === 'fold') { folds++; continue; } flush();
        const who = s.i === 0 ? 'Tu' : seatName(t, s.i), me = s.i === 0, lp = st === 'pre' && !raised, v = (x) => x + (me ? 's' : '');
        if (s.final === 'check') parts.push(`${who} ${me ? 'dis' : 'dit'} parole`);
        else if (s.final === 'call') parts.push(lp ? `${who} ${v('limpe')} (${bbs(a.toCall / bb)})` : `${who} ${v('paie')} ${bbs(a.toCall / bb)}`);
        else { parts.push(st === 'pre' || a.toCall > 1e-9 ? `${who} ${v('relance')} à ${bbs(a.to / bb)}` : `${who} ${v('mise')} ${bbs(a.to / bb)}`); if (st === 'pre') raised = true; }
      }
      flush(); if (parts.length) out.push([ST[st], parts.join(', ').replace(/, Tu /g, ', tu ')]);
    }
    return out;
  }
  // Photo de la table au moment de la décision : tout ce qu'il faut pour l'afficher et la rejouer plus tard.
  function snapshot(t) {
    return { n: t.n, button: t.button, board: t.board.slice(), pot: +(t.pot / t.bb).toFixed(2), hero: t.players[0].cards.slice(), pos: posOf(t, 0), story: story(t),
      seats: t.players.map((p, i) => ({ pos: posOf(t, i), type: i ? kind(p) : 'toi', stack: +(p.stack / t.bb).toFixed(1), bet: +(p.put / t.bb).toFixed(2), in: p.inHand, allin: p.allin })) };
  }
  // Boutons proposés et réponses acceptées, à partir de la décision de la méthode.
  function options(t, d, live) {
    const L = t.legal(), bb = t.bb, pot = L.pot, pre = t.street === 'pre', opts = [], add = (l, type, to, note) => opts.push({ l, type, to, note });
    const raised = t.seq.some((s) => s.street === 'pre' && s.final === 'raise');
    if (pre) {
      const lim = !raised, sz = d.type === 'raise' ? d.to : raised ? t.cur * 3 : bb * (t.limpers() ? (live ? 6 : 4) + t.limpers() : live ? 5 : 2.5), jam = sz >= L.maxTo - 1e-9;
      add(L.canCheck ? 'Parole' : 'Se coucher', L.canCheck ? 'check' : 'fold', 0);
      if (!L.canCheck) add(lim ? `Payer ${bbs(L.toCall / bb)}${t.limpers() ? '' : ' (limp)'}` : `Payer ${bbs(L.toCall / bb)}`, 'call', 0, lim ? 'Payer juste la blinde te laisse sans initiative, contre plusieurs joueurs : jamais.' : null);
      add(jam ? `Tapis (${bbs(L.maxTo / bb)})` : `Relancer à ${bbs(Math.min(sz, L.maxTo) / bb)}`, 'raise', Math.min(sz, L.maxTo));
    } else if (L.canCheck) {
      const f = d.type === 'raise' ? (d.to - t.cur) / pot : 0.66, big = f > 0.5 ? f : 0.66;
      add('Parole', 'check', 0);
      add(`Miser ${bbs((pot * 0.33) / bb)} · 1/3 du pot`, 'raise', pot * 0.33, 'Trop petit : avec une bonne main, la taille de ta mise est ton gain.');
      add(`Miser ${bbs((pot * big) / bb)} · ${big > 0.8 ? '85 %' : '2/3'} du pot`, 'raise', pot * big, 'Trop cher pour un bluff : un tiers du pot obtient presque les mêmes folds.');
    } else {
      add('Se coucher', 'fold', 0); add(`Payer ${bbs(L.toCall / bb)}`, 'call', 0);
      const to = d.type === 'raise' ? d.to : t.cur + Math.max(t.minRaise, pot * 0.8), full = Math.min(to, L.maxTo); add(full >= L.maxTo - 1e-9 ? 'Tapis' : `Relancer à ${bbs(full / bb)}`, 'raise', full);
    }
    let best;
    if (d.type === 'raise' && !pre && L.canCheck) { const f = (d.to - t.cur) / pot; best = f < 0.45 ? 1 : f < 0.6 ? 2 : 2; }
    else best = opts.findIndex((o) => o.type === d.type || (d.type === 'fold' && o.type === 'check'));
    if (best < 0) best = 0;
    const ok = new Set([best]);
    for (const a of d.alt) opts.forEach((o, k) => { if (o.type === a) { if (a === 'raise' && !pre && L.canCheck && d.rule === 'bluff' && k === 2) return; ok.add(k); } });
    if (d.type === 'raise' && !pre && L.canCheck && Math.abs((d.to - t.cur) / pot - 0.5) < 0.06) { ok.add(1); ok.add(2); }
    // Une remarque de taille n'a de sens que si miser était la bonne idée.
    if (!pre && L.canCheck) { if (best !== 2) opts[1].note = null; if (best !== 1 && !ok.has(1)) opts[2].note = null; }
    return { opts, best, ok: [...ok] };
  }
  // Réponses à équilibrer par thème : sans cela, « se coucher » serait presque toujours juste et l'exercice n'apprendrait rien.
  const WANT = { open: ['pass', 'raise'], iso: ['pass', 'raise', 'raise'], face: ['pass', 'call', 'raise'], face3: ['pass', 'call', 'raise'], valeur: ['raise', 'raise', 'pass'], payer: ['pass', 'call'], tirage: ['pass', 'call'], bluff: ['pass', 'raise'] };
  let seedN = 1;
  // Cherche une décision du thème demandé en faisant jouer la table ; équilibre les bonnes réponses (coucher, payer, relancer).
  function tableSpot(skill, o = {}) {
    const r = o.random || Math.random, live = !!skill.live, rules = skill.rules, rule = rules[(r() * rules.length) | 0], W = WANT[rule] || ['pass', 'raise'], want = W[(r() * W.length) | 0];
    const seats = live ? 7 : 5; let keep = null;
    for (let tries = 0; tries < 60; tries++) {
      const L = Array.from({ length: seats }, () => pick(r, POOL[live ? 'live' : 'micro']));
      if (rule === 'iso' && !L.includes('station')) L[0] = 'station';
      const t = new TS.Table({ lineup: L, random: r, sb: 0.5, bb: 1, stack: 100 });
      for (let h = 0; h < 6; h++) {
        t.players.forEach((p) => (p.stack = 100)); t.newHand(); let g = 0;
        while (!t.done && g++ < 60) {
          t.runBots(); if (t.done) break;
          const d = PB.decide(t, 0, { live }), sc = [0, 0, 0, 0]; t.board.forEach((c) => sc[c & 3]++);
          // Tableaux à quatre cartes de la même couleur : trop particuliers pour une règle simple, on ne les pose pas.
          if (d.rule === rule && Math.max(...sc) < 4 && !(t.street === 'pre' && TS.posName(t, 0) === 'BB' && d.type === 'check')) {
            const w = d.type === 'raise' ? 'raise' : d.type === 'call' ? 'call' : 'pass', trivial = w === 'pass' && (t.street === 'pre' ? TS.handPct(t.players[0].cards) > 0.72 : rule === 'payer' && r() < 0.8 && PB.level(t.players[0].cards, t.board).lv === 'rien');
            if (!trivial) { const x = options(t, d, live), s = x.ok.length >= x.opts.length || (x.ok.length > 1 && rule !== 'bluff' && r() < 0.6) ? null : { kind: 'table', skill: skill.id, rule: d.rule, live, table: snapshot(t), opts: x.opts.map((z) => ({ l: z.l, type: z.type, note: z.note || null })), ok: x.ok, best: x.best, why: d.why, cost: +(t.legal().toCall / t.bb).toFixed(1), lv: t.street === 'pre' ? null : PB.level(t.players[0].cards, t.board).lv, sid: `v:${skill.id}:${Date.now().toString(36)}${seedN++}` };
              if (!s) { PB.play(t, 0, { live }); continue; }
              if (w === want) return s; if (!keep || r() < 0.25) keep = s; }
          }
          PB.play(t, 0, { live });
        }
      }
      if (keep && tries > 40) return keep;
    }
    return keep;
  }

  // ---------------- Exercices de tournoi ----------------
  const POS_K = [[8, 'Premier à parler, table de 9'], [6, 'Début de parole'], [5, 'Milieu de parole'], [4, 'Deux places avant le bouton'], [3, 'Cutoff, juste avant le bouton'], [2, 'Bouton'], [1, 'Petite blinde']];
  const handOf = (h, r) => { const c = E.combos(h); return c[(r() * c.length) | 0].slice().sort((a, b) => b - a); };
  const GEN = {
    zones(r) {
      const BL = [[50, 100], [100, 200], [150, 300], [200, 400], [300, 600], [400, 800], [600, 1200], [1000, 2000]], [sb, bb] = BL[(r() * BL.length) | 0], z = (r() * 3) | 0, m = z === 0 ? 45 + r() * 60 : z === 1 ? 18 + r() * 18 : 5 + r() * 9, st = Math.round((m * bb) / 100) * 100, x = st / bb;
      const ok = x > 40 ? 0 : x > 15 ? 1 : 2;
      return { kind: 'q', q: `Blindes ${fr(sb)}/${fr(bb)}. Il te reste ${fr(st)} jetons. Comment joues-tu ?`, opts: ['Jeu normal', 'Petites relances, rien de spéculatif', 'Tapis ou couché'], ok: [ok], best: ok, why: `${fr(st)} ÷ ${fr(bb)} = ${fr(x, x < 20 ? 1 : 0)} bb. ${['Plus de 40 bb : tu as la place de jouer.', 'Entre 16 et 40 bb : relance à 2,2 bb, évite de payer avec des petites paires.', '15 bb ou moins : une relance normale t\'engage déjà, donc tapis ou couché.'][ok]}` };
    },
    push(r) {
      const yes = r() < 0.5; for (let q = 0; q < 200; q++) {
        const S = [5, 6, 8, 10, 12, 15][(r() * 6) | 0], [k, pos] = POS_K[(r() * POS_K.length) | 0], g = PF.get(S, k, 1), i = (r() * 169) | 0, ev = PF.evPush(i, S, k, 1, g.call);
        if (Math.abs(ev) < 0.12 || Math.abs(ev) > 1.6 || (ev > 0 !== yes && q < 150)) continue; // ni trop serré pour trancher, ni évident
        const ok = ev > 0 ? 1 : 0, h = E.ALL169[i];
        return { kind: 'q', cards: handOf(h, r), tag: `${S} bb · ${pos} · ante de 1 bb`, q: `Personne n'est entré. Il reste ${k} joueur${k > 1 ? 's' : ''} derrière toi.`, opts: ['Se coucher', 'Tapis'], ok: [ok], best: ok, why: `Pousser ${h} ${ev > 0 ? 'rapporte' : 'coûte'} ${fr(Math.abs(ev), 2)} bb par rapport à se coucher. Ici, on pousse ${fr(PF.pct(g.push) * 100)} % des mains.`, range: PF.notation(g.push), ev };
      }
    },
    calljam(r) {
      const yes = r() < 0.5; for (let q = 0; q < 200; q++) {
        const S = [5, 6, 8, 10, 12, 15][(r() * 6) | 0], [k, pos] = POS_K[(r() * POS_K.length) | 0], g = PF.get(S, k, 1), i = (r() * 169) | 0, ev = PF.evCall(i, S, k, 1, k - 1, g.push);
        if (Math.abs(ev) < 0.2 || Math.abs(ev) > 2.6 || (ev > 0 !== yes && q < 150)) continue;
        const ok = ev > 0 ? 1 : 0, h = E.ALL169[i], need = (S - 1) / (2 * S + 1.5 - (k === 1 ? 0.5 : 0)), eq = SV.eqVsRange(i, g.push);
        return { kind: 'q', cards: handOf(h, r), tag: `${S} bb · grosse blinde`, q: `${pos} pousse son tapis de ${S} bb, tout le monde se couche. Tu es en grosse blinde, tapis identique.`, opts: ['Se coucher', 'Payer'], ok: [ok], best: ok, why: `Il pousse environ ${fr(PF.pct(g.push) * 100)} % des mains. ${h} gagne ${fr(eq * 100)} % du temps contre elles, il te faut ${fr(need * 100)} %.`, range: PF.notation(g.call[k - 1]), ev };
      }
    },
    bulle(r) {
      const pay = [50, 30, 20], want = r() < 0.6;
      for (let q = 0; q < 400; q++) {
        const S = 6 + Math.round(r() * 8), st = [S + Math.round(r() * 14), S, 3 + Math.round(r() * 18), 3 + Math.round(r() * 18)]; // [petite blinde qui pousse, toi en BB, autres]
        const o = SV.icmOutcomes(st, 0, 1, pay, 0), V = o.V.bb, needI = (V.fold - V.lose) / (V.win - V.lose), T = Math.min(st[0], st[1]), needC = (T - 1) / (2 * T);
        const sol = SV.solveOutcomes(o.V, 60), i = (r() * 169) | 0, eq = SV.eqVsRange(i, sol.push); if (needI < needC + 0.04) continue;
        const trap = eq > needC + 0.015 && eq < needI - 0.02, clear = eq > needI + 0.03; if (!((q < 300 ? want : !want) ? trap : clear)) continue;
        const ok = clear ? 1 : 0, h = E.ALL169[i];
        return { kind: 'q', cards: handOf(h, r), tag: 'Bulle · 4 joueurs, 3 payés', q: `Prix : 50 %, 30 %, 20 %. La petite blinde (${st[0]} bb) pousse. Tu es en grosse blinde avec ${st[1]} bb. Les deux autres ont ${st[2]} et ${st[3]} bb.`, opts: ['Se coucher', 'Payer'], ok: [ok], best: ok, why: `En jetons, il faudrait ${fr(needC * 100)} %. En argent, avec la place payée si proche, il faut ${fr(needI * 100)} %. ${h} a ${fr(eq * 100)} % : ${ok ? 'c\'est assez même en argent.' : 'bon en jetons, mauvais en argent.'}` };
      }
      return GEN.calljam(r);
    },
  };
  function quizSpot(id, r, seen = []) { const L = QUIZ[id], free = L.map((_, k) => k).filter((k) => !seen.includes(k)), k = free.length ? free[(r() * free.length) | 0] : (r() * L.length) | 0, q = L[k];
    const o = q.opts.map((_, i) => i); for (let i = o.length - 1; i > 0; i--) { const j = (r() * (i + 1)) | 0; [o[i], o[j]] = [o[j], o[i]]; } // ordre mélangé : la place ne donne pas la réponse
    const best = o.indexOf(q.ok); return { kind: 'q', q: q.q, opts: o.map((i) => q.opts[i]), ok: [best], best, why: q.why, qi: k }; }
  // Une question de la compétence demandée.
  function make(id, o = {}) {
    const s = byId[id], r = o.random || Math.random; let x;
    if (s.kind === 'table') x = tableSpot(s, o);
    else if (s.kind === 'quiz') x = quizSpot(id, r, o.seen);
    else if (s.kind === 'gen') x = GEN[id](r);
    else if (s.kind === 'spot') { const m = SP.GEN.meilleure(r); x = { kind: 'q', hands: m.hands, board: m.board, q: 'Qui gagne ?', opts: m.opts.slice(), ok: [m.ok], best: m.ok, why: m.why }; }
    else return null;
    if (x) { x.skill = id; x.sid = x.sid || `v:${id}:${Date.now().toString(36)}${seedN++}`; if (x.opts[0].l === undefined) x.opts = x.opts.map((l) => ({ l })); }
    return x;
  }

  // ---------------- Maîtrise (Bayesian Knowledge Tracing) ----------------
  const LEARN = 0.15, SLIP = 0.08, GOAL = 0.95, P0 = { zero: 0.2, bases: 0.55 };
  function update(k, ok, nOpt = 3, nOk = 1) { const g = Math.min(0.6, nOk / nOpt), p = k.p, q = ok ? (p * (1 - SLIP)) / (p * (1 - SLIP) + (1 - p) * g) : (p * SLIP) / (p * SLIP + (1 - p) * (1 - g)); k.p = q + (1 - q) * LEARN; k.n = (k.n || 0) + 1; if (ok) k.ok = (k.ok || 0) + 1; return k; }
  const minOf = (s, start) => (start === 'bases' ? Math.min(3, s.min) : s.min);
  const mastered = (s, k, start) => !!k && (!!k.m || (k.p >= GOAL && k.n >= minOf(s, start)));
  // Réponses encore attendues avant de valider (réussite moyenne de 80 %).
  function left(s, k, start) { if (mastered(s, k, start)) return 0; const p = k ? k.p : P0[start] || P0.zero, od = (x) => Math.log(x / (1 - x)); return Math.max(minOf(s, start) - (k?.n || 0), Math.ceil(((od(0.96) - od(Math.min(0.94, Math.max(0.03, p)))) / 1.05) * 1.35), 1); }

  // Espacement des rappels une fois la compétence validée : 1, 3, 8, 21, 60 jours ; un échec revient à 1 jour.
  const IV = [1, 3, 8, 21, 60];

  // ---------------- Conduite : quoi faire maintenant ----------------
  // Ordre du tronc commun : les règles d'abord, puis les compétences dans l'ordre mesuré (PlaybookData.path), la session en dernier.
  const PD = () => root.PlaybookData || (typeof require !== 'undefined' ? (() => { try { return require('./playbook_data.js'); } catch (e) { return null; } })() : null);
  const FALLBACK = ['entrer', 'valeur', 'payer', 'fish', 'bluff', 'iso', 'face', 'tirage'];
  let PATH = null; const setPath = (f) => { PATH = f; };
  function pathOf(goal, st) {
    if (PATH && st !== 0) return PATH(goal, st);
    const mid = (PD()?.path || FALLBACK).filter((k) => byId[k]), core = ['mains', 'tour', ...mid, ...FALLBACK.filter((k) => !mid.includes(k)), 'session'];
    return goal === 'cash' || !goal ? core : core.concat(SKILLS.filter((s) => s.route === goal).map((s) => s.id));
  }
  const fresh = (o = {}) => ({ goal: 'cash', start: 'zero', k: {}, err: [], seen: {}, t: { n: 0, s: 0 }, permis: {}, tries: {}, real: null, ...o });
  const kOf = (st, id) => st.k[id] || (st.k[id] = { p: P0[st.start] || P0.zero, n: 0, ok: 0 });
  const done = (st, id) => mastered(byId[id], st.k[id], st.start);
  const nextSkill = (st, goal = st.goal) => pathOf(goal, st).find((id) => !done(st, id)) || null;
  const day = (d, n) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  const dueSkills = (st, today) => Object.keys(st.k).filter((id) => byId[id] && st.k[id].m && st.k[id].due <= today);
  const dueErr = (st, today) => st.err.filter((e) => e.due <= today);
  // Question à rappeler sans ses données superflues (la photo de table suffit à la réafficher).
  function record(st, id, q, k, today, o = {}) {
    const s = byId[id], x = kOf(st, id), ok = q.ok.includes(k), was = !!x.m;
    update(x, ok, q.opts.length, q.ok.length || 1);
    if (o.recall) { if (ok) { x.iv = Math.min(IV.length - 1, (x.iv || 0) + (o.last ? 1 : 0)); if (o.last) x.due = day(today, IV[x.iv]); } else { x.iv = 0; x.due = day(today, 1); x.p = Math.min(x.p, 0.8); if (x.miss) { delete x.m; delete x.miss; } else x.miss = 1; } if (ok && o.last) delete x.miss; }
    else if (!was && x.p >= GOAL && x.n >= minOf(s, st.start)) { x.m = today; x.iv = 0; x.due = day(today, IV[0]); }
    if (o.err) { const e = st.err.find((z) => z.q.sid === q.sid); if (e) { if (ok) { e.iv++; if (e.iv > 2) st.err.splice(st.err.indexOf(e), 1); else e.due = day(today, IV[e.iv]); } else { e.iv = 0; e.due = day(today, 1); } } }
    else if (!ok && q.kind !== 'radar') { st.err.push({ q, id, iv: 0, due: day(today, 1) }); if (st.err.length > 60) st.err.shift(); }
    return { ok, just: !was && !!x.m };
  }
  // Erreur grave : mettre beaucoup de jetons avec une main faible, ou coucher une main qui paie largement.
  function grave(q, k) {
    if (q.solver) return !q.ok.includes(k) && (q.loss ? q.loss[k] > Math.max(2, 0.2 * q.table.pot) : (q.lv === 'monstre' && q.opts[k].type === 'fold'));
    if (q.ok.includes(k) || q.kind !== 'table') return q.kind === 'q' && !q.ok.includes(k) && Math.abs(q.ev || 0) > 1;
    const c = q.opts[k].type, b = q.opts[q.best].type, weak = !q.lv || q.lv === 'rien' || q.lv === 'faible';
    if ((c === 'call' || c === 'raise') && (b === 'fold' || b === 'check')) return q.cost >= 8 && (q.lv === null || weak || c === 'raise');
    return c === 'fold' && b !== 'fold' && (q.lv === 'monstre' || (q.lv === null && q.rule === 'face' && b === 'raise'));
  }
  const EXAM = {
    cash: { n: 30, need: 26, mix: [['entrer', 6], ['valeur', 6], ['payer', 5], ['face', 4], ['iso', 3], ['tirage', 3], ['bluff', 2], ['session', 1]] },
    tournoi: { n: 25, need: 21, mix: [['push', 10], ['calljam', 7], ['bulle', 4], ['zones', 2], ['planmtt', 2]] },
    live: { n: 25, need: 21, mix: [['livejeu', 13], ['procedure', 8], ['signes', 3], ['soiree', 1]] },
  };
  function examPlan(goal, r = Math.random) { const L = EXAM[goal].mix.flatMap(([id, n]) => Array(n).fill(id)); for (let i = L.length - 1; i > 0; i--) { const j = (r() * (i + 1)) | 0; [L[i], L[j]] = [L[j], L[i]]; } return L; }
  // Fin d'examen : réussi = compétences du parcours validées (sauf le radar, qui se passe à part) ; sinon les plus faibles repassent à l'entraînement.
  function examEnd(st, goal, res, today) {
    const X = EXAM[goal], good = res.filter((x) => x.ok).length, gr = res.filter((x) => x.grave).length, pass = good >= X.need && gr <= 1, by = {};
    res.forEach((x) => { const b = (by[x.id] = by[x.id] || { n: 0, ok: 0 }); b.n++; if (x.ok) b.ok++; });
    const weak = Object.keys(by).filter((id) => by[id].ok < by[id].n).sort((a, b) => by[a].ok / by[a].n - by[b].ok / by[b].n);
    if (pass) { st.permis[goal] = today; for (const id of pathOf(goal, st)) if (id !== 'fish') { const x = kOf(st, id); if (!x.m) { x.m = today; x.iv = 1; x.due = day(today, IV[1]); x.p = Math.max(x.p, 0.96); } } }
    else for (const id of weak.filter((id) => by[id].ok / by[id].n < 0.8).slice(0, 3)) { const x = kOf(st, id); delete x.m; x.p = Math.min(x.p, 0.6); x.n = Math.max(0, Math.min(x.n, minOf(byId[id], st.start) - 4)); }
    return { good, gr, pass, weak, need: X.need, n: X.n };
  }
  // Temps restant en secondes : rythme mesuré de l'utilisateur (22 s par réponse au départ, correction lue comprise) + une minute par leçon + l'examen.
  function eta(st, goal = st.goal) { const per = st.t.n >= 12 ? st.t.s / st.t.n : 22, ids = pathOf(goal, st).filter((id) => !done(st, id)); return ids.reduce((a, id) => a + left(byId[id], st.k[id], st.start) * per * (byId[id].kind === 'radar' ? 3 : 1) + 50, 0) + (st.permis[goal] ? 0 : EXAM[goal].n * per); }
  // Signaux tirés des vraies mains importées : quelle compétence rouvrir, et pourquoi. Seuils larges, au moins 150 mains.
  function realSignals(a) {
    const m = a && a.me; if (!m || m.hands < 150) return []; const out = [], L = a.leaks || {}, af = m.calls ? m.aggr / m.calls : 9, sd = m.sawFlop ? m.sd / m.sawFlop : 0, v = m.vpip / m.hands, p = m.pfr / m.hands, P = (x) => Math.round(x * 100) + ' %';
    if (L.limps.length / m.hands > 0.02) out.push({ id: 'entrer', why: `tu as limpé ${L.limps.length} fois en ${m.hands} mains` });
    else if (v > 0.32) out.push({ id: 'entrer', why: `tu joues ${P(v)} des mains, un jeu solide en joue 15 à 25 %` });
    if (v - p > 0.12) out.push({ id: 'face', why: `tu paies trop avant le flop : ${P(v)} de mains jouées pour ${P(p)} de relances` });
    if (m.sawFlop >= 30 && af < 1) out.push({ id: 'valeur', why: `après le flop tu paies plus souvent (${m.calls} fois) que tu ne mises (${m.aggr} fois)` });
    if (m.sawFlop >= 30 && sd > 0.36 && m.wsd / Math.max(1, m.sd) < 0.5) out.push({ id: 'payer', why: `tu vas à l'abattage ${P(sd)} du temps et tu y gagnes moins d'une fois sur deux` });
    return out;
  }
  function applySignals(st, sig, at) { for (const x of sig) { const k = kOf(st, x.id); delete k.m; k.p = Math.min(k.p, 0.6); k.n = 0; } st.real = { at, sig }; }

  const api = { setPath, SKILLS, byId, ROUTES, QUIZ, GEN, POOL, SHORT, make, tableSpot, options, snapshot, story, update, mastered, left, minOf, GOAL, P0, IV, bbs, POS_K, pathOf, fresh, kOf, done, nextSkill, dueSkills, dueErr, record, grave, EXAM, examPlan, examEnd, eta, realSignals, applySignals, day };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Voie = api;
})(typeof window !== 'undefined' ? window : globalThis);

#!/bin/sh
# Assemble la page autonome sigma52.html à partir de src/.
set -e
cd "$(dirname "$0")"
python3 - <<'PY'
import subprocess
t = open('src/template.html', encoding='utf-8').read().replace('/*__CSS29__*/', open('src/voie.css', encoding='utf-8').read())
# Données volumineuses : compressées (DEFLATE + base64) et décodées au premier accès (src/inflate.js), pour tenir sous la limite de 16 Mo.
PACKED = {'flop_library', 'aggregate_data', 'preflop_data', 'bj_data', 'live_model', 'plo_preflop_data', 'variants_data', 'handquiz_data'}
for key, f in [('ENGINE', 'engine'), ('OMAHA', 'omaha'), ('VARIANTS', 'variants'), ('MATRIX', 'matrix'), ('SOLVER', 'solver'), ('CHARTS', 'charts'), ('COURSE', 'course'), ('COURSE1', 'course_l1'), ('COURSE2', 'course_l2'), ('COURSE3', 'course_l3'), ('COURSE4', 'course_l4'), ('COURSEE', 'course_elite'), ('COURSEC', 'course_champions'), ('COURSEL', 'course_live'), ('COURSEX', 'course_extra'), ('COURSEU', 'course_ultimate'), ('COURSEP', 'course_paths'), ('COURSEM', 'course_more'), ('COURSED', 'course_deep'), ('COURSED2', 'course_deep2'), ('COURSED3', 'course_deep3'), ('COURSE360', 'course_360'), ('COURSE22', 'course_v22'), ('RUNOUT', 'runout'), ('EXAMS', 'exams'), ('SPOTS', 'spots'), ('BOARD', 'board'), ('HH', 'hh'), ('TABLE', 'table'), ('MTT', 'mtt'), ('COACH', 'coach'), ('GUIDED', 'guided'), ('PLAN', 'plan'), ('PRO', 'pro'), ('TRACKS', 'tracks'), ('PUSHFOLDDATA', 'pushfold_data'), ('PUSHFOLD', 'pushfold'), ('PLAYBOOK', 'playbook'), ('PLAYBOOKDATA', 'playbook_data'), ('FISHDATA', 'fishradar_data'), ('FISHRADAR', 'fishradar'), ('VOIE', 'voie'), ('SPINDATA', 'spin_data'), ('LOBBYDATA', 'lobby_data'), ('VOIE2', 'voie2'), ('HABITS', 'habits_data'), ('LIRE', 'lire'), ('PARTIES', 'parties'), ('RECIT', 'recit'), ('ETSI', 'etsi'), ('DECLIN', 'declin'), ('FUSION', 'fusion'), ('FSRS', 'fsrs'), ('APP', 'app'), ('APPSIM', 'app_sim'), ('POSTFLOP', 'postflop'), ('PLOPREDATA', 'plo_preflop_data'), ('PLOSOLVER', 'plo_solver'), ('SOLVER3', 'solver3'), ('APPMULTI', 'app_multi'), ('PFCORE', 'pf_worker'), ('PFPOOL', 'pfpool'), ('AGGDATA', 'aggregate_data'), ('FLOPLIB', 'flop_library'), ('PREFLOPDATA', 'preflop_data'), ('SCENEXT', 'scen_ext'), ('APPSOLVER', 'app_solver'), ('APPTOOLS', 'app_tools'), ('APPTOOLS2', 'app_tools2'), ('TRSPOTS', 'trainer_spots'), ('APPTRAIN', 'app_trainer'), ('CHAMPSTATS', 'champ_stats'), ('CHAMPIONS', 'champions'), ('APPCHAMP', 'app_champions'), ('LIVEMODEL', 'live_model'), ('LIVEMULTI', 'live_multi'), ('VARIANTSDATA', 'variants_data'), ('VARIANTSQ', 'variants_q'), ('OMAHACALIB', 'omaha_calib'), ('LIVE', 'live'), ('APPLIVE', 'app_live'), ('APPTRACKS', 'app_tracks'), ('APPSTUDIO', 'app_studio'), ('APPPRO', 'app_pro'), ('HANDQUIZ', 'handquiz_data'), ('APPPRACTICE', 'app_practice'), ('REVIEW', 'review'), ('LEGENDS', 'legends'), ('APPLEGENDS', 'app_legends'), ('APPREVIEW', 'app_review'), ('NETGAME', 'netgame'), ('APPFRIENDS', 'app_friends'), ('APPWAVE3', 'app_wave3'), ('APPLEARN', 'app_learn'), ('APPDEBUTER', 'app_debuter'), ('APP360', 'app_360'), ('APPTOOLS3', 'app_tools3'), ('APPLOOP', 'app_loop'), ('APPVOIE', 'app_voie'), ('APPVOIE2', 'app_voie2'), ('APPLIRE', 'app_lire'), ('APPPARTIES', 'app_parties'), ('APPSEANCE', 'app_seance'), ('APPJOUR', 'app_jour'), ('APPTABLE', 'app_table'), ('APPCARTES', 'app_cartes'), ('NIVDATA', 'niveau_data'), ('NIVEAU', 'niveau'), ('APPNIV', 'app_niveau'), ('APPMAC', 'app_mac'), ('APPUI', 'app_ui'), ('BJENGINE', 'bj_engine'), ('BJCOUNTS', 'bj_counts'), ('BJSHUFFLE', 'bj_shuffle'), ('BJDATA', 'bj_data'), ('BJCOURSE', 'bj_course'), ('APPBJ', 'app_bj')]:
    js = subprocess.run(['node', 'tools/pack_data.js', f'src/{f}.js'], check=True, capture_output=True, text=True).stdout if f in PACKED else open(f'src/{f}.js', encoding='utf-8').read()
    if f == 'engine': js = open('src/inflate.js', encoding='utf-8').read() + '\n' + js
    assert '</script' not in js, f
    t = t.replace(f'/*__{key}__*/', js)
wsrc = ''.join(open(f'src/{f}.js', encoding='utf-8').read() + '\n' for f in ['engine', 'board', 'postflop', 'pf_worker'])
assert '</script' not in wsrc
t = t.replace('/*__PFSRC__*/', wsrc)
# Source du moteur blackjack pour les Web Workers du simulateur (moteur, systèmes, données).
bsrc = ''.join(open(f'src/{f}.js', encoding='utf-8').read() + '\n' for f in ['bj_engine', 'bj_counts', 'bj_data'])
assert '</script' not in bsrc
t = t.replace('/*__BJSRC__*/', bsrc)
open('sigma52.html', 'w', encoding='utf-8').write(t)
print('sigma52.html', len(t.encode()), 'octets')
PY
node tools/build_offline.js

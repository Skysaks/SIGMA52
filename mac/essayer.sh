#!/bin/sh
# Essaie l'application construite : parcours complet, puis refus et fermeture quand un logiciel de poker est ouvert.
set -eu
cd "$(dirname "$0")"
B="$PWD/_sortie/SIGMA 52.app/Contents/MacOS/SIGMA 52"; T="$PWD/_essai"; rm -rf "$T"; mkdir -p "$T/a" "$T/b" "$T/c" "$T/d"
borne() { # borne <secondes> <commande…> : macOS n'a pas « timeout »
  s=$1; shift; "$@" & p=$!; ( sleep "$s"; kill "$p" 2>/dev/null ) & w=$!; c=0; wait "$p" || c=$?; kill "$w" 2>/dev/null || true; return $c; }
echo "— Parcours"; borne 240 "$B" --test "$T/a" || echo "sortie $?"
cat "$T/a/resultat.json"
echo "— Reprise après effacement du stockage"; borne 60 "$B" --test "$T/a" --reprise || true; grep -q 300 "$T/a/reprise.txt" && echo "progression retrouvée" || { echo "ÉCHEC : progression perdue"; cat "$T/a/reprise.txt"; exit 1; }
# Faux logiciel de poker : une application vide nommée Winamax.
F="$T/Winamax.app"; mkdir -p "$F/Contents/MacOS"
printf 'import Cocoa\nlet a = NSApplication.shared\na.setActivationPolicy(.regular)\na.run()\n' > "$T/faux.swift"; swiftc -o "$F/Contents/MacOS/Winamax" "$T/faux.swift"
printf '<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>CFBundleName</key><string>Winamax</string><key>CFBundleIdentifier</key><string>test.faux.winamax</string><key>CFBundleExecutable</key><string>Winamax</string><key>CFBundlePackageType</key><string>APPL</string></dict></plist>' > "$F/Contents/Info.plist"
codesign --force --sign - "$F"
echo "— Fermeture quand la room s'ouvre"; "$B" --test "$T/b" --rester & P=$!; sleep 25; kill -0 $P; open "$F"; n=0; while kill -0 $P 2>/dev/null; do n=$((n + 1)); [ $n -gt 20 ] && { echo "ÉCHEC : SIGMA 52 est resté ouvert"; exit 1; }; sleep 0.5; done; echo "fermé en moins de $((n / 2 + 1)) s" | tee "$T/fermeture.txt"
echo "— Refus quand la room est déjà ouverte"; c=0; borne 20 "$B" --test "$T/c" || c=$?; [ "$c" = 3 ] && cat "$T/c/refus.txt" || { echo "ÉCHEC : ouverture acceptée ($c)"; exit 1; }
pkill -f "$F" || true
python3 - "$T/a/resultat.json" <<'PY'
import json, sys
r = json.load(open(sys.argv[1])); bad = []
def v(k, f):
    if not f(r.get(k, '')): bad.append(f"{k} = {r.get(k)}")
v('pret', lambda x: x in ('1', 'true')); v('accueil', lambda x: 'table' in x.lower()); v('reseau', lambda x: 'ferm' in x); v('debrief', lambda x: len(x) > 5 and 'nil' not in x and 'ERREUR' not in x)
v('mains', lambda x: '300' in x); v('relecture', lambda x: x in ('1', 'true')); v('rejouer', lambda x: '?' in x); v('coup', lambda x: '?' in x); v('adversaires', lambda x: '5' in x)
v('recit', lambda x: 'true' in x and '?' in x); v('seance', lambda x: 'true' in x); v('table', lambda x: x == '6 true'); v('fusion', lambda x: x == 'ajouts 0'); v('solveur', lambda x: 'act' in x); v('telechargement', lambda x: x in ('1', 'true')); v('sauvegarde', lambda x: x in ('1', 'true')); v('erreurs', lambda x: len(x.replace('\n', '').replace(' ', '')) < 20)
print('OK : parcours complet' if not bad else 'ÉCHEC : ' + ' ; '.join(bad)); sys.exit(bool(bad))
PY

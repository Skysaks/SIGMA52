#!/bin/sh
# Construit mac/_sortie/SIGMA 52.app et SIGMA52-Mac.dmg. Sur un Mac, avec les outils de ligne de commande Xcode : sh mac/construire.sh
set -eu
cd "$(dirname "$0")/.."
S=mac/_sortie; A="$S/SIGMA 52.app"; V=$(sed -n 's/^## v\([0-9.]*\).*/\1/p' CHANGELOG.md | head -1)
rm -rf "$S"; mkdir -p "$A/Contents/MacOS" "$A/Contents/Resources"
for a in arm64 x86_64; do swiftc -O -swift-version 5 -target $a-apple-macos12.0 -o "$S/$a" mac/SIGMA52.swift; done
lipo -create -output "$A/Contents/MacOS/SIGMA 52" "$S/arm64" "$S/x86_64"; rm "$S/arm64" "$S/x86_64"
cp SIGMA52-hors-ligne.html "$A/Contents/Resources/index.html"
I="$S/icone.iconset"; mkdir "$I"
for t in 16 32 128 256 512; do sips -z $t $t mac/icone.png --out "$I/icon_${t}x$t.png" >/dev/null; d=$((t * 2)); sips -z $d $d mac/icone.png --out "$I/icon_${t}x$t@2x.png" >/dev/null; done
iconutil -c icns -o "$A/Contents/Resources/icone.icns" "$I"; rm -r "$I"
cat > "$A/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleName</key><string>SIGMA 52</string>
<key>CFBundleDisplayName</key><string>SIGMA 52</string>
<key>CFBundleIdentifier</key><string>com.florianiglesias.sigma52</string>
<key>CFBundleExecutable</key><string>SIGMA 52</string>
<key>CFBundleIconFile</key><string>icone</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleShortVersionString</key><string>$V</string>
<key>CFBundleVersion</key><string>$V</string>
<key>CFBundleDevelopmentRegion</key><string>fr</string>
<key>LSMinimumSystemVersion</key><string>12.0</string>
<key>LSApplicationCategoryType</key><string>public.app-category.education</string>
<key>NSHighResolutionCapable</key><true/>
<key>NSDocumentsFolderUsageDescription</key><string>Pour lire les historiques de mains que ta room y enregistre.</string>
<key>CFBundleDocumentTypes</key><array><dict><key>CFBundleTypeName</key><string>Historique de mains</string><key>CFBundleTypeRole</key><string>Viewer</string><key>LSHandlerRank</key><string>None</string><key>LSItemContentTypes</key><array><string>public.plain-text</string></array></dict></array>
</dict></plist>
PLIST
codesign --force --sign - "$A"
codesign --verify --strict "$A"
mkdir "$S/image"; cp -R "$A" "$S/image/"; ln -s /Applications "$S/image/Applications"
hdiutil create -quiet -volname "SIGMA 52" -srcfolder "$S/image" -format UDZO -ov "$S/SIGMA52-Mac.dmg"; rm -r "$S/image"
ls -l "$S"; lipo -archs "$A/Contents/MacOS/SIGMA 52"

#!/bin/bash
# Android-csomag (APK) készítése a kész, egyfájlos oldalból, Gradle és hálózat nélkül, az Android SDK parancssori eszközeivel.
# Használat: bash android/build-apk.sh <index.html> <kimenet.apk> <verziónév> <kulcstár.jks>
#   A kulcstár, ha még nem létezik, ezzel a paranccsal jön létre (saját aláírású, csak közvetlen telepítésre való kulcs; jelszava: android).
#   Ugyanazzal a kulcstárral készült újabb csomag a régit frissíti; más kulccsal aláírt csomag csak a régi eltávolítása után telepíthető.
# Kell hozzá: Android SDK (ANDROID_SDK_ROOT, alapból /opt/android-sdk) egy build-tools és egy platforms mappával, valamint JDK 11 vagy újabb.
set -euo pipefail
[ $# -eq 4 ] || { echo "használat: $0 <index.html> <kimenet.apk> <verziónév> <kulcstár.jks>" >&2; exit 2; }
HTML=$1; OUT=$2; VN=$3; KS=$4
HERE=$(cd "$(dirname "$0")" && pwd)
SDK=${ANDROID_SDK_ROOT:-/opt/android-sdk}
BT=$(ls -d "$SDK"/build-tools/* | sort -V | tail -1)
PLAT=$(ls -d "$SDK"/platforms/android-* | sort -V | tail -1)/android.jar
MIN=26; TARGET=35
VC=$(date -u +%y%j%H)   # verziókód: év (2 jegy), az év napja, óra – minden újabb build nagyobb számot kap
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
mkdir -p "$W/assets" "$W/gen" "$W/classes" "$W/dex"
cp "$HTML" "$W/assets/index.html"
"$BT/aapt2" compile --dir "$HERE/res" -o "$W/res.zip"
"$BT/aapt2" link -o "$W/base.apk" -I "$PLAT" --manifest "$HERE/AndroidManifest.xml" --java "$W/gen" -A "$W/assets" --min-sdk-version $MIN --target-sdk-version $TARGET --version-code "$VC" --version-name "$VN" "$W/res.zip"
javac -nowarn --release 11 -cp "$PLAT" -d "$W/classes" $(find "$HERE/src" "$W/gen" -name '*.java')
"$BT/d8" --release --lib "$PLAT" --min-api $MIN --output "$W/dex" $(find "$W/classes" -name '*.class')
(cd "$W/dex" && zip -q -j "$W/base.apk" classes.dex)
"$BT/zipalign" -f -p 4 "$W/base.apk" "$W/aligned.apk"
[ -f "$KS" ] || keytool -genkeypair -keystore "$KS" -storepass android -keypass android -alias gps -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=GPS 2.0 sideload build" >/dev/null 2>&1
"$BT/apksigner" sign --ks "$KS" --ks-pass pass:android --key-pass pass:android --ks-key-alias gps --out "$OUT" "$W/aligned.apk"
"$BT/apksigner" verify --min-sdk-version $MIN "$OUT"
"$BT/aapt2" dump badging "$OUT" | grep -E "^package|^sdkVersion|^targetSdkVersion|^application-label:|^launchable-activity|^uses-permission" || true
echo "kész: $OUT ($(stat -c %s "$OUT") bájt, verziókód $VC)"

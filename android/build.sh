#!/bin/bash
set -eu
cd "$(dirname "$0")"
sdk="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
tools="$sdk/build-tools/36.0.0"
lib="$sdk/platforms/android-36/android.jar"
out="$(mktemp -d)"
trap 'rm -rf "$out"' EXIT
base="$PWD"
mkdir -p "$out/classes"
"$tools/aapt2" compile --dir res -o "$out/res.zip"
"$tools/aapt2" link -I "$lib" --manifest AndroidManifest.xml -o "$out/app.apk" "$out/res.zip"
javac --release 8 -classpath "$lib" -d "$out/classes" Player.java
(cd "$out/classes"; jar cf "$out/classes.jar" .)
"$tools/d8" --min-api 24 --lib "$lib" --output "$out" "$out/classes.jar"
(cd "$out"; zip -q app.apk classes.dex)
"$tools/zipalign" -f -p 4 "$out/app.apk" "$out/aligned.apk"
: "${KS_PATH:=$out/test.p12}"
if [ ! -f "$KS_PATH" ]; then
 export KS_PASS="$(openssl rand -hex 24)"
 keytool -genkeypair -keystore "$KS_PATH" -storepass:env KS_PASS -alias pilot -keyalg RSA -keysize 2048 -validity 3650 -dname "CN=Mundo Comida TV Pilot"
fi
"$tools/apksigner" sign --ks "$KS_PATH" --ks-pass env:KS_PASS --out "$base/MundoComidaTV.apk" "$out/aligned.apk"
"$tools/apksigner" verify --verbose "$base/MundoComidaTV.apk"
"$tools/aapt" dump badging "$base/MundoComidaTV.apk" | head -22

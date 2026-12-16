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
javac --release 8 -classpath "$lib" -d "$out/classes" Player.java Boot.java
(cd "$out/classes"; jar cf "$out/classes.jar" .)
"$tools/d8" --min-api 24 --lib "$lib" --output "$out" "$out/classes.jar"
(cd "$out"; zip -q app.apk classes.dex)
"$tools/zipalign" -f -p 4 "$out/app.apk" "$out/aligned.apk"
# Never create an ephemeral signer. Native upgrades must preserve identity.
: "${KS_PATH:?Set KS_PATH to the protected release keystore}"
if [ -n "${KS_PASS_FILE:-}" ]; then
 passarg="file:$KS_PASS_FILE"
else
 : "${KS_PASS:?Set KS_PASS_FILE or KS_PASS}"
 passarg="env:KS_PASS"
fi
"$tools/apksigner" sign --ks "$KS_PATH" --ks-pass "$passarg" --v4-signing-enabled false --out "$out/signed.apk" "$out/aligned.apk"
"$tools/apksigner" verify --verbose --print-certs "$out/signed.apk" > "$out/cert"
grep -Fqx "Signer #1 certificate SHA-256 digest: $(cat certificate.sha256)" "$out/cert" || { echo "Firma no reconocida"; exit 1; }
cat "$out/cert" | head -10
"$tools/aapt" dump badging "$out/signed.apk" | head -22
cp "$out/signed.apk" "$base/MundoComidaTV.apk"
cp "$out/signed.apk" "$base/../downloads/MundoComidaTV.apk"

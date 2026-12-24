#!/bin/bash
# Builds T10-World.apk from the game folder.
# usage: build.sh <build-tools folder> <android.jar> <work folder> <keystore file (made if missing)> <package from tools/pack> [output.apk]
set -euo pipefail
BT=$1 JAR=$2 WORK=$3 KEY=$4 PACK=$5 OUT=${6:-$3/T10-World.apk}; HERE=$(cd "$(dirname "$0")" && pwd); GAME=$(dirname "$HERE") PASS=${KEY_PASS:-android}
rm -rf "$WORK/www-root" "$WORK/gen" "$WORK/cls" "$WORK/dex"; mkdir -p "$WORK/www-root/www" "$WORK/gen" "$WORK/cls" "$WORK/dex"
mkdir -p "$WORK/www-root/www/assets/fonts"; cp "$GAME/index.html" "$WORK/www-root/www/"; cp "$GAME"/assets/fonts/*.woff2 "$WORK/www-root/www/assets/fonts/"; cp "$PACK" "$WORK/www-root/t10.pack"
"$BT/aapt2" compile --dir "$HERE/res" -o "$WORK/res.zip"
"$BT/aapt2" link -o "$WORK/base.apk" -I "$JAR" --manifest "$HERE/AndroidManifest.xml" --java "$WORK/gen" -A "$WORK/www-root" --min-sdk-version 24 --target-sdk-version 34 --version-code "${VERSION_CODE:-1}" --version-name "${VERSION_NAME:-1.0}" -0 pack -0 woff2 --auto-add-overlay "$WORK/res.zip"
javac -nowarn -parameters -source 8 -target 8 -bootclasspath "$JAR:$BT/core-lambda-stubs.jar" -classpath "$JAR" -d "$WORK/cls" $(find "$HERE/java" "$WORK/gen" -name '*.java')
"$BT/d8" --release --lib "$JAR" --min-api 24 --output "$WORK/dex" $(find "$WORK/cls" -name '*.class')
(cd "$WORK/dex" && zip -q -X "$WORK/base.apk" classes.dex)
"$BT/zipalign" -f -p 4 "$WORK/base.apk" "$WORK/aligned.apk"
[ -f "$KEY" ] || keytool -genkeypair -keystore "$KEY" -storepass "$PASS" -keypass "$PASS" -alias t10 -keyalg RSA -keysize 2048 -validity 12000 -dname "CN=T10-World"
"$BT/apksigner" sign --ks "$KEY" --ks-pass "pass:$PASS" --key-pass "pass:$PASS" --min-sdk-version 24 --out "$OUT" "$WORK/aligned.apk"
"$BT/apksigner" verify --verbose --min-sdk-version 24 "$OUT" | head -6; ls -la "$OUT"

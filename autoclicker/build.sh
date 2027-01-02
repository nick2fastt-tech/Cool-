#!/bin/bash
# Builds the APK with the Android SDK tools only (no Gradle).  ANDROID_HOME=/path/to/sdk KEYSTORE=/path/key.jks KEYPASS=... ./build.sh
set -euo pipefail
cd "$(dirname "$0")"
BT=$ANDROID_HOME/build-tools/35.0.0; JAR=$ANDROID_HOME/platforms/android-35/android.jar; OUT=build
: "${KEYSTORE:?set KEYSTORE to your signing key}" "${KEYPASS:?set KEYPASS}"
rm -rf $OUT; mkdir -p $OUT/classes $OUT/dex
[ -f "$KEYSTORE" ] || keytool -genkeypair -keystore "$KEYSTORE" -storepass "$KEYPASS" -alias clicker -keyalg RSA -keysize 2048 -validity 20000 -dname "CN=Auto Clicker Pro" 2>/dev/null
$BT/aapt2 compile --dir res -o $OUT/res.zip
$BT/aapt2 link -o $OUT/base.apk -I "$JAR" --manifest AndroidManifest.xml $OUT/res.zip
javac -nowarn -source 11 -target 11 -classpath "$JAR" -d $OUT/classes $(find src -name "*.java") 2>$OUT/javac.log || { cat $OUT/javac.log; exit 1; }
$BT/d8 --release --min-api 24 --lib "$JAR" --output $OUT/dex $(find $OUT/classes -name '*.class')
(cd $OUT/dex && zip -q ../base.apk classes.dex)
$BT/zipalign -f -p 4 $OUT/base.apk $OUT/aligned.apk
$BT/apksigner sign --v4-signing-enabled false --ks "$KEYSTORE" --ks-pass env:KEYPASS --out AutoClickerPro.apk $OUT/aligned.apk
$BT/apksigner verify --min-sdk-version 24 AutoClickerPro.apk && ls -la AutoClickerPro.apk

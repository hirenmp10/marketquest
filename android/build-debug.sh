#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
sdk=${ANDROID_HOME:?Set ANDROID_HOME to the Android SDK}
tools="$sdk/build-tools/${ANDROID_BUILD_TOOLS:-35.0.1}"
platform="$sdk/platforms/android-35/android.jar"
out=build
mkdir -p "$out"/{res/drawable-nodpi,classes,dex}
cp ../public/icon-192.png "$out/res/drawable-nodpi/marketquest.png"
"$tools/aapt2" compile --dir "$out/res" -o "$out/resources.zip"
"$tools/aapt2" link -I "$platform" --manifest AndroidManifest.xml -o "$out/base.apk" "$out/resources.zip"
java -m jdk.compiler/com.sun.tools.javac.Main -source 8 -target 8 -classpath "$platform" -d "$out/classes" src/in/marketquest/mobile/MarketQuestActivity.java
"$tools/d8" --lib "$platform" --min-api 24 --output "$out/dex" "$out/classes/in/marketquest/mobile/MarketQuestActivity.class"
(cd "$out/dex" && zip -q -u ../base.apk classes.dex)
"$tools/zipalign" -f 4 "$out/base.apk" "$out/aligned.apk"
if [[ ! -f "$out/debug.keystore" ]]; then
  keytool -genkeypair -keystore "$out/debug.keystore" -storepass android -keypass android -alias androiddebugkey -keyalg RSA -keysize 2048 -validity 3650 -dname "CN=MarketQuest Debug"
fi
"$tools/apksigner" sign --ks "$out/debug.keystore" --ks-pass pass:android --out "$out/MarketQuest-debug.apk" "$out/aligned.apk"
"$tools/apksigner" verify --verbose "$out/MarketQuest-debug.apk"

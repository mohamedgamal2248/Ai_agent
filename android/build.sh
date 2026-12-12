#!/usr/bin/env bash
# Builds AiWay.apk without Gradle, using the Ubuntu-packaged Android tools:
#   apt-get install -y android-sdk-platform-23 aapt dalvik-exchange zipalign apksigner
# Signing: KEYSTORE (default android/aiway.keystore, not in git) and KS_PASS env vars.
set -euo pipefail
cd "$(dirname "$0")"
JAR=${ANDROID_JAR:-/usr/lib/android-sdk/platforms/android-23/android.jar}
KEYSTORE=${KEYSTORE:-aiway.keystore}
: "${KS_PASS:?set KS_PASS to the keystore password}"
OUT=build; rm -rf "$OUT"; mkdir -p "$OUT"/gen "$OUT"/classes
aapt package -f -m -J "$OUT/gen" -M AndroidManifest.xml -S res -I "$JAR" --min-sdk-version 24 --target-sdk-version 34
javac -nowarn -source 8 -target 8 -Xlint:-options -encoding UTF-8 -bootclasspath "$JAR" -classpath "$JAR" -d "$OUT/classes" \
  $(find src "$OUT/gen" -name '*.java')
dalvik-exchange --dex --min-sdk-version=24 --output="$OUT/classes.dex" "$OUT/classes"
aapt package -f -M AndroidManifest.xml -S res -I "$JAR" -0 arsc --min-sdk-version 24 --target-sdk-version 34 -F "$OUT/unsigned.apk"
(cd "$OUT" && aapt add unsigned.apk classes.dex)
zipalign -f -p 4 "$OUT/unsigned.apk" "$OUT/aligned.apk"
apksigner sign --ks "$KEYSTORE" --ks-pass env:KS_PASS --ks-key-alias aiway --out "$OUT/AiWay.apk" "$OUT/aligned.apk"
apksigner verify --print-certs "$OUT/AiWay.apk" | head -3
mkdir -p ../downloads && cp "$OUT/AiWay.apk" ../downloads/AiWay.apk
ls -l ../downloads/AiWay.apk

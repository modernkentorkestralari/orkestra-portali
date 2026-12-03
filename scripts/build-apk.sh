#!/usr/bin/env bash
set -euo pipefail

# Modern Kent Orkestrası — Android APK Hazırlama Betiği
# Yöntem 1 (Önerilen - Canlı TWA APK): npx @bubblewrap/cli build
# Yöntem 2 (Capacitor Yerel APK): ./scripts/build-apk.sh capacitor

MODE="${1:-capacitor}"

if [ "$MODE" = "twa" ]; then
  echo ">>> Bubblewrap TWA ile canlı URL üzerinden Android APK derleniyor..."
  npx --yes @bubblewrap/cli update
  npx --yes @bubblewrap/cli build
  echo ">>> APK hazır: app-release-signed.apk / app-debug.apk"
  exit 0
fi

echo ">>> Web uygulaması derleniyor (dist/)..."
npm run build

if [ ! -d "android" ]; then
  echo ">>> Capacitor Android platformu ekleniyor..."
  npm install --no-save @capacitor/core @capacitor/cli @capacitor/android
  npx cap add android
fi

echo ">>> Dosyalar Android projesine senkronize ediliyor..."
npx cap sync android

echo ">>> Android Debug APK oluşturuluyor..."
(
  cd android
  chmod +x ./gradlew
  ./gradlew assembleDebug
)

echo ">>> APK dosyası hazır: android/app/build/outputs/apk/debug/app-debug.apk"

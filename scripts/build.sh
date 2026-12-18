#!/usr/bin/env bash
# Builds an APK into apk/.
# Usage: bash scripts/build.sh [debug|release] [--install]
#
# Optional environment:
#   SCORELINE_MIRROR=/path               build in a copy of the repo there (for checkouts on noexec filesystems)
#   SCORELINE_SIGNING_PROPERTIES=/path   keystore .properties for release signing (see README)
#   ARCHS=arm64-v8a,x86_64               ABIs to build
set -euo pipefail
SRC="$(cd "$(dirname "$0")/.." && pwd)"
VARIANT="${1:-release}"
ARCHS="${ARCHS:-arm64-v8a,x86_64}"
WORK="$SRC"
if [ -n "${SCORELINE_MIRROR:-}" ]; then
  WORK="$SCORELINE_MIRROR"
  mkdir -p "$WORK"
  rsync -a --delete \
    --exclude node_modules --exclude /android --exclude .expo --exclude .git --exclude /apk \
    "$SRC/" "$WORK/"
fi
cd "$WORK"
npm install --no-audit --no-fund
[ "$WORK" != "$SRC" ] && cp package-lock.json "$SRC/package-lock.json"
npx expo prebuild --platform android --no-install
cd android
echo "sdk.dir=${ANDROID_HOME:-$HOME/Android/Sdk}" > local.properties
if [ "$VARIANT" = debug ]; then
  ./gradlew :app:assembleDebug -PreactNativeArchitectures="$ARCHS"
  APK=app/build/outputs/apk/debug/app-debug.apk
else
  ./gradlew :app:assembleRelease -PreactNativeArchitectures="$ARCHS"
  APK=app/build/outputs/apk/release/app-release.apk
fi
mkdir -p "$SRC/apk"
cp "$APK" "$SRC/apk/scoreline-$VARIANT.apk"
echo "APK: $SRC/apk/scoreline-$VARIANT.apk"
if [ "${2:-}" = --install ]; then adb install -r "$APK"; fi

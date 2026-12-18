#!/usr/bin/env bash
# Builds a signed release APK for GitHub and prints the commands to publish it. Publishes nothing itself.
# Usage: SCORELINE_SIGNING_PROPERTIES=/path/to/scoreline.properties bash scripts/release.sh
set -euo pipefail
SRC="$(cd "$(dirname "$0")/.." && pwd)"
cd "$SRC"
: "${SCORELINE_SIGNING_PROPERTIES:?set it to the keystore .properties file}"
[ -f "$SCORELINE_SIGNING_PROPERTIES" ] || { echo "missing $SCORELINE_SIGNING_PROPERTIES" >&2; exit 1; }

VERSION=$(node -p "require('./app.json').expo.version")
CODE=$(node -p "require('./app.json').expo.android.versionCode")
[ -f "fastlane/metadata/android/en-US/changelogs/$CODE.txt" ] || { echo "add fastlane/metadata/android/en-US/changelogs/$CODE.txt first" >&2; exit 1; }

ARCHS="${ARCHS:-arm64-v8a,armeabi-v7a}" bash scripts/build.sh release
OUT="apk/scoreline-v$VERSION.apk"
mv apk/scoreline-release.apk "$OUT"

BT=$(ls -d "${ANDROID_HOME:-$HOME/Android/Sdk}"/build-tools/* | sort -V | tail -1)
"$BT/apksigner" verify --print-certs "$OUT" | grep -E "SHA-256|DN"
"$BT/aapt2" dump badging "$OUT" | awk "NR==1"

echo
echo "APK:     $OUT ($(du -h "$OUT" | cut -f1))"
echo "SHA-256: $(sha256sum "$OUT" | cut -d' ' -f1)"
echo
echo "When the release commit is pushed:"
echo "  git tag v$VERSION && git push origin v$VERSION"
echo "  gh release create v$VERSION \"$OUT\" --title \"Scoreline $VERSION\" --notes-file fastlane/metadata/android/en-US/changelogs/$CODE.txt"

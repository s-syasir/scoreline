# Releasing

## Cutting a version

1. Bump `expo.version` and `expo.android.versionCode` in `app.json` (versionCode always goes up by one).
2. Add `fastlane/metadata/android/en-US/changelogs/<versionCode>.txt` (under 500 characters).
3. Build the signed APK:

   ```sh
   SCORELINE_SIGNING_PROPERTIES=/path/to/scoreline.properties bash scripts/release.sh
   ```

   It builds arm64-v8a and armeabi-v7a (every real phone) into `apk/scoreline-v<version>.apk`, checks the signature and prints the SHA-256 and a `gh release create` command.
4. Commit, tag `v<version>`, push the tag, then run the printed command.

The signing key is the app's identity. Losing it means existing installs can never update, so keep an offline backup.

## Signing certificate

```
SHA-256: 22:D3:E3:FE:B0:81:1C:C2:C0:AF:32:D6:B3:7B:DC:00:53:4E:81:3D:BC:26:EC:62:E9:74:7E:4E:D8:80:44:07
```

## Stores

| Where | How | Notes |
|---|---|---|
| GitHub Releases | `gh release create` from `scripts/release.sh` | Source of truth for APKs. |
| IzzyOnDroid | Open a request at gitlab.com/IzzyOnDroid/repo with the repo link | Picks up new GitHub releases and the fastlane metadata automatically. |
| F-Droid | Merge request to gitlab.com/fdroid/fdroiddata with `docs/fdroid/io.github.s_syasir.scoreline.yml` | F-Droid builds from source and signs with its own key, so its APK can't update over a GitHub install. Expect review rounds about prebuilt binaries in `node_modules` (Hermes compiler) and the NonFreeNet anti-feature. |
| Google Play | Not yet | Needs a policy declaration for `USE_EXACT_ALARM`, a `specialUse` foreground service justification, and 12 testers for 14 days on a new personal account. |

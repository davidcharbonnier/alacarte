# Mobile (Expo) Documentation

`apps/mobile` is the Expo (Android) replacement for `legacy/client-flutter`. This PR (7.1) ships the skeleton; features follow in 7.x against the [Flutter feature inventory](/docs/architecture/flutter-feature-inventory.md).

## Stack

| Concern | Choice |
|---|---|
| Routing | Expo Router (file-based, `src/app/`), `Stack.Protected` guards on the stored token |
| API | `@alacarte/api-client` (`createApiClient(EXPO_PUBLIC_API_BASE_URL)`), Bearer JWT added by a client middleware |
| Data / startup cache | TanStack Query v5 persisted to MMKV (`src/lib/storage.ts`), 24 h `maxAge`; wiped on sign-out; speeds up startup only, the app is blocked offline (D-03) |
| Auth | `@react-native-google-signin/google-signin` (ID token + access token) → `POST /auth/google` → JWT in `expo-secure-store` |
| i18n | `@alacarte/i18n` + `react-i18next`; device language when `fr`/`en`, else `en` |
| Theme | `src/theme.ts` only (mirrors the M3 tokens of `packages/ui/src/styles.css`). `packages/ui` is DOM-only (Radix, `react-dom`) and is not used on React Native |
| Build | `expo prebuild` + Gradle in GitHub Actions. No EAS, no OTA |
| Tests | Jest (`jest-expo`) + React Native Testing Library for auth and sign-in logic |

## Configuration

Build-time variables (inlined by Metro; the app throws at start when one is missing, APP-01):

| Variable | Value |
|---|---|
| `EXPO_PUBLIC_API_BASE_URL` | API base URL (CI: `CLIENT_API_BASE_URL`) |
| `EXPO_PUBLIC_GOOGLE_CLIENT_ID` | Google **web** client ID, used as the server client ID (CI: `CLIENT_GOOGLE_CLIENT_ID`) |

## Android identity

- `applicationId` `com.alacarte.alc_client`, same as the Flutter release build, so the APK installs as an update
- `versionCode` = `major * 10000 + minor * 100 + patch` of `apps/mobile/package.json` (Flutter builds ship `versionCode` 1)
- `minSdk` 24; release builds are minified and resource-shrunk (as Flutter)
- Signing: the Flutter release keystore from the `CLIENT_KEYSTORE_BASE64`, `CLIENT_KEYSTORE_PASSWORD`, `CLIENT_KEY_ALIAS`, `CLIENT_KEY_PASSWORD` secrets. `plugins/with-release-signing.js` patches the generated `build.gradle` to read `ANDROID_KEYSTORE_PATH`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`; unset → debug keystore. The same SHA-1 keeps the existing Android OAuth client working

## Build an APK locally

Needs JDK 17 (or 21) and the Android SDK (`ANDROID_HOME`).

```bash
pnpm install
cd apps/mobile
export EXPO_PUBLIC_API_BASE_URL=https://api.example.com EXPO_PUBLIC_GOOGLE_CLIENT_ID=<web-client-id>
pnpm exec expo prebuild --platform android --no-install
cd android && ./gradlew assembleRelease   # app/build/outputs/apk/release/app-release.apk
```

`apps/mobile/android/` is generated and git-ignored: never edit it, change `app.config.ts` or a config plugin instead.

## CI

The PR snapshot flow builds the APK only when the mobile app or a package it depends on changes (`@alacarte/mobile` in `turbo run build --affected`), and lists it in the sticky comment. See [ci-cd-setup.md](/docs/operations/ci-cd-setup.md#1-pr-snapshot-pr-snapshotyml). `ci.yml` job `js` runs lint, typecheck, Jest and `expo export` (JS bundle check) for the app.

## Manual checks before the first release (cannot run in CI)

1. Download the APK from the PR comment and install it over a Flutter build from the `client-v*` release: it must update in place (same `applicationId`, same signature, higher `versionCode`).
2. Sign in with Google against the staging API (`CLIENT_API_BASE_URL` of the `dev` environment). Requires the Android OAuth client for `com.alacarte.alc_client` with the release keystore SHA-1, and the web client ID in `CLIENT_GOOGLE_CLIENT_ID`. Check: user shown on the home screen, sign out returns to the sign-in screen.
3. Kill and reopen the app: still signed in. Airplane mode, reopen: still signed in, user still shown (persisted cache).
4. Check the SHA-1 of the signed APK: `apksigner verify --print-certs app-release.apk` must match the Flutter release certificate.
5. Hermes `Intl.PluralRules`: switch the device to French and check a plural message once the screens that use plurals exist (7.x).

## Related

- [Flutter feature inventory](/docs/architecture/flutter-feature-inventory.md) (acceptance checklist)
- [Authentication](/docs/features/authentication.md), [Internationalization](/docs/features/internationalization.md), [Offline handling](/docs/features/offline-handling.md)
- [Android OAuth setup](/docs/client/setup/android-oauth-setup.md) (SHA-1 and OAuth client)

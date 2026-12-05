# Google OAuth Setup

Google Cloud Console setup for sign-in on web, admin and Android (Expo app). The backend validates every token against the **web client ID**; Android signs in with its own Android client and uses the web client ID as `serverClientId`, so tokens carry the web audience.

## OAuth clients

1. [Google Cloud Console](https://console.cloud.google.com/apis/credentials) → configure the OAuth consent screen (External; scopes `userinfo.email` and `userinfo.profile` only; add test users while in testing mode).
2. **Web application client**: authorized JavaScript origins for the admin and web SPAs (the dev server origin, the Pages domains). Its client ID is `GOOGLE_CLIENT_ID` on the API, `VITE_GOOGLE_CLIENT_ID` on admin/web and `EXPO_PUBLIC_GOOGLE_CLIENT_ID` on mobile (`CLIENT_GOOGLE_CLIENT_ID` in CI).
3. **Android clients** (Google matches on package name **and** SHA-1, so one client per pair):

| Variant | Package name | SHA-1 |
|---|---|---|
| release | `com.alacarte.alc_client` | release keystore |
| debug | `com.alacarte.alc_client.debug` | template debug keystore, `apps/mobile/android/app/debug.keystore` after prebuild |

```bash
# debug SHA-1, run in apps/mobile after `expo prebuild`
keytool -list -v -alias androiddebugkey -keystore android/app/debug.keystore -storepass android -keypass android
# release SHA-1
keytool -list -v -alias <alias> -keystore <release.keystore>
```

The template debug key is public: keep the `.debug` client in a dev/test Google project or the consent screen in testing mode. Variants and APK commands: [docs/mobile/README.md](/docs/mobile/README.md#debug-and-release-variants).

## Release keystore setup

The release keystore is the one that signed the last Flutter release (`client-v2.2.1`), so the Expo APK installs as an update. To create a new one (only for a new app identity):

```bash
keytool -genkey -v -keystore ~/alacarte-release.keystore -alias alacarte -keyalg RSA -keysize 2048 -validity 10000
```

Store it base64-encoded in the `CLIENT_KEYSTORE_BASE64` secret, with `CLIENT_KEYSTORE_PASSWORD`, `CLIENT_KEY_ALIAS` and `CLIENT_KEY_PASSWORD` ([github-secrets](/docs/operations/github-secrets.md)).

## Troubleshooting

- `DEVELOPER_ERROR` / `ApiException: 10`: no Android client for this package + SHA-1. Check both match exactly.
- `ApiException: 12`: the user cancelled; handle quietly.
- `ApiException: 7`: no network.
- API `token audience mismatch`: the web client ID differs between the app build and the API environment.
- Web: `OAuth Error` usually means the origin is missing from the authorized JavaScript origins.

## Security

Safe to embed: the web client ID, package names, scopes. Never in an app or repo: the Google client secret, the JWT signing key, database credentials, the keystore.

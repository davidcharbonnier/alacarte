import type { ExpoConfig } from 'expo/config';
import pkg from './package.json';

// versionCode = major*10000 + minor*100 + patch of package.json (release-please bumps it): 3.0.0 -> 30000, above Flutter's 1 (every client-v* build ships 1).
const [major = 0, minor = 0, patch = 0] = pkg.version.split('.').map(Number);
// shortcut: two digits per part, so a minor or patch of 100 would collide with the next one; move to a wider formula before that.
if (minor > 99 || patch > 99) throw new Error(`versionCode formula overflows for ${pkg.version}`);

// APP_VARIANT=debug mirrors the Flutter debug build: `.debug` applicationId suffix and a distinct label,
// so it installs beside the release app. Unset (or anything else) is the release identity.
const debug = process.env.APP_VARIANT === 'debug';

const figtree = (w: string) => `node_modules/@expo-google-fonts/figtree/${w}/Figtree_${w}.ttf`;
const fraunces = (w: string) => `node_modules/@expo-google-fonts/fraunces/${w}/Fraunces_${w}.ttf`;

const FIGTREE_WEIGHTS = ['400Regular', '500Medium', '600SemiBold', '700Bold'];
const FRAUNCES_WEIGHTS = ['600SemiBold', '700Bold'];

const config: ExpoConfig = {
  name: debug ? 'À la carte (Debug)' : 'À la carte',
  slug: 'alacarte',
  version: pkg.version,
  scheme: 'alacarte',
  orientation: 'portrait',
  userInterfaceStyle: 'automatic',
  icon: './assets/icon.png',
  android: {
    // Same applicationId as the Flutter client so the APK installs as an update.
    package: debug ? 'com.alacarte.alc_client.debug' : 'com.alacarte.alc_client',
    versionCode: major * 10000 + minor * 100 + patch,
    // Flutter's permissions plus CAMERA for the item photo (#131); Expo adds storage, vibrate and
    // overlay by default, expo-secure-store adds biometric ones.
    permissions: ['INTERNET', 'ACCESS_NETWORK_STATE', 'CAMERA'],
    blockedPermissions: [
      'READ_EXTERNAL_STORAGE',
      'WRITE_EXTERNAL_STORAGE',
      'SYSTEM_ALERT_WINDOW',
      'VIBRATE',
      'USE_BIOMETRIC',
      'USE_FINGERPRINT',
    ],
    adaptiveIcon: { foregroundImage: './assets/adaptive-icon.png', backgroundColor: '#3E6B4B' }, // = --primary (light) in packages/tokens/theme.css, behind the cream "à": Node reads this at build time and cannot import the CSS, keep in sync by hand
  },
  plugins: [
    'expo-router',
    'expo-secure-store',
    'expo-localization',
    [
      'expo-image-picker',
      {
        cameraPermission: 'Allow $(PRODUCT_NAME) to use the camera to take a photo of an item',
        photosPermission:
          'Allow $(PRODUCT_NAME) to access your photos to choose a picture of an item',
        microphonePermission: false, // photos only: the plugin would otherwise add RECORD_AUDIO
      },
    ],
    [
      'expo-build-properties',
      {
        android: {
          minSdkVersion: 24,
          enableMinifyInReleaseBuilds: true,
          enableShrinkResourcesInReleaseBuilds: true,
        },
      },
    ],
    // Family names match `--font-sans` and `--font-serif` in packages/tokens/theme.css. Android XML families, so the
    // weight classes (font-medium, font-semibold, font-bold) pick the real file. iOS embeds the same files and takes the family name from each file ("Figtree", "Fraunces"), not the Android alias above, so iOS uses the system font until mapped (unverified, see docs/mobile/README.md).
    [
      'expo-font',
      {
        ios: { fonts: [...FIGTREE_WEIGHTS.map(figtree), ...FRAUNCES_WEIGHTS.map(fraunces)] },
        android: {
          fonts: [
            {
              fontFamily: 'Figtree Variable',
              fontDefinitions: [
                { path: figtree('400Regular'), weight: 400 },
                { path: figtree('500Medium'), weight: 500 },
                { path: figtree('600SemiBold'), weight: 600 },
                { path: figtree('700Bold'), weight: 700 },
              ],
            },
            {
              fontFamily: 'Fraunces Variable',
              fontDefinitions: [
                { path: fraunces('600SemiBold'), weight: 600 },
                { path: fraunces('700Bold'), weight: 700 },
              ],
            },
          ],
        },
      },
    ],
    './plugins/with-release-signing',
  ],
  experiments: { typedRoutes: true },
};

export default config;

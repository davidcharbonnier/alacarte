import type { ExpoConfig } from 'expo/config';
import pkg from './package.json';

// versionCode = major*10000 + minor*100 + patch of package.json (release-please bumps it): 3.0.0 -> 30000, above Flutter's 1 (every client-v* build ships 1).
const [major = 0, minor = 0, patch = 0] = pkg.version.split('.').map(Number);
// shortcut: two digits per part, so a minor or patch of 100 would collide with the next one; move to a wider formula before that.
if (minor > 99 || patch > 99) throw new Error(`versionCode formula overflows for ${pkg.version}`);

// APP_VARIANT=debug mirrors the Flutter debug build: `.debug` applicationId suffix and a distinct label,
// so it installs beside the release app. Unset (or anything else) is the release identity.
const debug = process.env.APP_VARIANT === 'debug';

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
    adaptiveIcon: { foregroundImage: './assets/adaptive-icon.png', backgroundColor: '#fef7ff' }, // = light.background in src/theme.ts (not importable from Node)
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
    './plugins/with-release-signing',
  ],
  experiments: { typedRoutes: true },
};

export default config;

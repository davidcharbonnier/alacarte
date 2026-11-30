const { withAppBuildGradle } = require('expo/config-plugins');

// Signs the release APK with the Flutter keystore when ANDROID_KEYSTORE_PATH is set at Gradle time
// (CI writes it from the CLIENT_KEYSTORE_* secrets); otherwise the template's debug signing stays,
// so builds without secrets still work.
const SIGNING = `
    signingConfigs {
        release {
            if (System.getenv("ANDROID_KEYSTORE_PATH")) {
                storeFile file(System.getenv("ANDROID_KEYSTORE_PATH"))
                storePassword System.getenv("ANDROID_KEYSTORE_PASSWORD")
                keyAlias System.getenv("ANDROID_KEY_ALIAS")
                keyPassword System.getenv("ANDROID_KEY_PASSWORD")
            }
        }
`;

module.exports = (config) =>
  withAppBuildGradle(config, (mod) => {
    const contents = mod.modResults.contents
      .replace('signingConfigs {', SIGNING.trimEnd())
      .replace(
        /(release \{[^}]*?)signingConfig signingConfigs\.debug/,
        '$1signingConfig System.getenv("ANDROID_KEYSTORE_PATH") ? signingConfigs.release : signingConfigs.debug',
      );
    // A changed Expo template must fail the build, not ship a debug-signed APK labeled as release.
    if (!contents.includes('? signingConfigs.release :'))
      throw new Error('with-release-signing: build.gradle template changed');
    mod.modResults.contents = contents;
    return mod;
  });

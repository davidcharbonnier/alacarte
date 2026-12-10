module.exports = {
  preset: 'jest-expo',
  // The first test of a file pays the cold module load (expo-router, RN), slow on CI runners, and
  // slower still while turbo builds the Storybooks in parallel.
  testTimeout: 60000,
  // @rn-primitives ships untranspiled JSX; pnpm paths contain `.pnpm`, so the allowlist matches the package name after it.
  transformIgnorePatterns: [
    '/node_modules/(?!(.pnpm|react-native|@react-native|@react-native-community|expo|@expo|@expo-google-fonts|react-navigation|@react-navigation|@sentry/react-native|native-base|standard-navigation|@rn-primitives|uniwind))',
    '/node_modules/react-native-reanimated/plugin/',
    '/node_modules/@react-native/babel-preset/',
  ],
  // global.css is compiled by Metro (Uniwind), not Jest.
  // lucide's per-icon entry resolves to an .mjs under the `react-native` condition, which Jest cannot transform: take the CommonJS build.
  moduleNameMapper: {
    '\\.css$': '<rootDir>/jest.style-stub.js',
    '^lucide-react-native/icons/(.*)$':
      '<rootDir>/node_modules/lucide-react-native/dist/cjs/icons/$1.js',
  },
  setupFiles: ['<rootDir>/jest.setup.js'],
};

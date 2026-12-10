module.exports = {
  preset: 'jest-expo',
  testTimeout: 30000,
  // @rn-primitives ships untranspiled JSX; pnpm paths contain `.pnpm`, so the allowlist matches the package name after it.
  transformIgnorePatterns: [
    '/node_modules/(?!(.pnpm|react-native|@react-native|@react-native-community|expo|@expo|@rn-primitives|uniwind))',
    '/node_modules/react-native-reanimated/plugin/',
    '/node_modules/@react-native/babel-preset/',
  ],
  // lucide's per-icon entry resolves to an .mjs under the `react-native` condition, which Jest cannot transform: take the CommonJS build.
  moduleNameMapper: {
    '^lucide-react-native/icons/(.*)$':
      '<rootDir>/node_modules/lucide-react-native/dist/cjs/icons/$1.js',
  },
};

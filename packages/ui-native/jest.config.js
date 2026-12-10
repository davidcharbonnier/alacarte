module.exports = {
  preset: 'jest-expo',
  testTimeout: 30000,
  // @rn-primitives ships untranspiled JSX; pnpm paths contain `.pnpm`, so the allowlist matches the package name after it.
  transformIgnorePatterns: [
    '/node_modules/(?!(.pnpm|react-native|@react-native|@react-native-community|expo|@expo|@rn-primitives))',
    '/node_modules/react-native-reanimated/plugin/',
    '/node_modules/@react-native/babel-preset/',
  ],
};

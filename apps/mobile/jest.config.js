module.exports = {
  preset: 'jest-expo',
  // The first test of a file pays the cold module load (expo-router, RN), slow on CI runners.
  testTimeout: 30000,
  setupFiles: ['<rootDir>/jest.setup.js'],
};

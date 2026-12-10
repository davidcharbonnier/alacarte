// Native modules have no JS fallback under Jest.
jest.mock('react-native-mmkv', () => ({
  createMMKV: () => {
    const data = new Map();
    return {
      getString: (k) => data.get(k),
      set: (k, v) => data.set(k, v),
      remove: (k) => data.delete(k),
    };
  },
}));
jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: {
    configure: jest.fn(),
    signIn: jest.fn(),
    getTokens: jest.fn(),
    signOut: jest.fn(),
  },
  isErrorWithCode: jest.fn(),
  isSuccessResponse: jest.fn(),
  statusCodes: { SIGN_IN_CANCELLED: 'SIGN_IN_CANCELLED' },
}));
require('react-native-gesture-handler/jestSetup');
jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);
jest.mock('@react-native-community/netinfo', () =>
  require('@react-native-community/netinfo/jest/netinfo-mock'),
);
jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
// Dialogs and sheets render through a portal host that the app root mounts: render them inline.
jest.mock('@rn-primitives/portal', () => ({
  ...jest.requireActual('@rn-primitives/portal'),
  Portal: ({ children }) => children,
  PortalHost: () => null,
}));

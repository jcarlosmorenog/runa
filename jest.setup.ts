// The worklet runtime is native; tests use the official mocks (layout animations are no-ops).
jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
// Reanimated 4.7's native initializer registers a CSS event handler the Jest (JS) module rejects.
jest.mock('react-native-reanimated/src/initializers', () => ({
  initializeReanimatedModule: () => {},
}));

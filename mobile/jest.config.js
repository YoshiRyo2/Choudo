/** @type {import('jest').Config} */
const expo = require('jest-expo/ios/jest-preset');

module.exports = {
  // jest-expo's own transformIgnorePatterns are kept. @choudo/core is a workspace link,
  // so Jest sees it at packages/core (outside node_modules) and transforms it anyway.
  preset: 'jest-expo/ios',
  setupFiles: ['<rootDir>/jest.setup.ts'],
  // A route test's first renderRouter transforms and loads the whole app on a cold cache (CI
  // always starts cold): ~6 s locally and more on CI's 2-core runner with suites running side by
  // side, over Jest's 5 s default. Later tests take under 1 s. A real hang still fails, at 30 s.
  testTimeout: 30_000,
  // Reanimated and Worklets load their web (JS) builds under Jest instead of the native module.
  resolver: 'react-native-reanimated/jest/resolver',
  transform: {
    // Listed first, so it wins over the preset's image stub (jest/garment-photo-transformer.js).
    '/app/public/garments/.+\\.png$': '<rootDir>/jest/garment-photo-transformer.js',
    ...expo.transform,
  },
};

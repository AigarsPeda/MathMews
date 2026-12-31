/**
 * RevenueCat Test Store API key — development only.
 * @see https://www.revenuecat.com/docs/test-and-launch/sandbox/test-store
 */
export const REVENUECAT_TEST_STORE_API_KEY = __DEV__
  ? process.env.EXPO_PUBLIC_REVENUECAT_TEST_STORE_API_KEY?.trim() ||
    "test_qlCIIKDslDOOujWHCMlwcsKHdlk"
  : "";

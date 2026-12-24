// Load Metro's require.context types even before Expo generates expo-env.d.ts.
/// <reference types="expo/types" />

declare module '*.glb' {
  const source: number;
  export default source;
}

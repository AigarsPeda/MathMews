module.exports = function (api) {
  api.cache(true);
  return {
    presets: [['babel-preset-expo', {
      worklets: false, reanimated: false,
      // PetStage writes to native shared values. Compiler analysis takes ~11s
      // before bailing out, even with "use no memo". Revisit after splitting the stage.
      'react-compiler': {
        sources: file => !file.includes('node_modules') && !/(^|[\\/])components[\\/]pet[\\/]PetStage\.tsx$/.test(file),
      },
    }]],
    // Reanimated 4 and Filament share the compatible worklet format. Nested
    // callbacks also need transformation for Filament's separate runtime.
    plugins: [['react-native-worklets/plugin', { processNestedWorklets: true }]],
  };
};

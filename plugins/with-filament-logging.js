const { withPodfile, withProjectBuildGradle } = require("expo/config-plugins");

// Native allocation traces run every frame. Keep them opt-in for profiling.
module.exports = function withFilamentLogging(config) {
  config = withPodfile(config, (config) => {
    const setting = "$RNFEnableLogs = ENV['FILAMENT_DEBUG_LOGS'] == '1'";
    const contents = config.modResults.contents;
    config.modResults.contents = contents.includes(setting) ? contents : `${setting}\n${contents}`;
    const anchor = "  post_install do |installer|";
    const optimizations = `    # Optimize the drawing-thread bindings while leaving app code debuggable.
    unless $RNFEnableLogs
      installer.pods_project.targets.each do |target|
        next unless %w[react-native-filament react-native-worklets-core].include?(target.name)
        target.build_configurations.each do |config|
          config.build_settings['GCC_OPTIMIZATION_LEVEL'] = '2' if config.name == 'Debug'
        end
      end
    end
`;
    const current = config.modResults.contents;
    if (!current.includes(optimizations)) {
      if (!current.includes(anchor)) throw new Error("Cannot configure the iOS renderer without post_install.");
      config.modResults.contents = current.replace(anchor, `${anchor}\n${optimizations}`);
    }
    return config;
  });
  return withProjectBuildGradle(config, (config) => {
    if (config.modResults.language !== "groovy") {
      throw new Error("Review Filament logging configuration for the new Gradle format.");
    }
    const setting = 'ext.RNF_enableLogs = System.getenv("FILAMENT_DEBUG_LOGS") == "1"';
    const contents = config.modResults.contents;
    config.modResults.contents = contents.includes(setting) ? contents : `${contents}\n${setting}\n`;
    return config;
  });
};

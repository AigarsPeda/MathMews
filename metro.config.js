const { getDefaultConfig } = require("expo/metro-config");
const { createHash } = require("node:crypto");
const config = getDefaultConfig(__dirname);
// Expo inlines these values in release code. A TEST archive and an App Store
// archive can otherwise reuse the same compiled wallet and auth modules.
const publicSettings = Object.keys(process.env)
  .filter(key => key.startsWith("EXPO_PUBLIC_"))
  .sort()
  .map(key => [key, process.env[key]]);
config.cacheVersion += "-" + createHash("sha256").update(JSON.stringify(publicSettings)).digest("hex");
// Editable source scenes and individual render frames are not runtime assets.
config.resolver.blockList = [/assets\/3d\/frames\/.*/, /assets\/3d\/blender\/.*/, /\.blend\d?$/];
config.resolver.assetExts = [...new Set([...config.resolver.assetExts, "glb"])];
module.exports = config;

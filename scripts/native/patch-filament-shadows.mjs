// DPCF shadows on devices and the Metal simulator. Migrate earlier patched installs too.
import { readFileSync, writeFileSync } from 'node:fs';
const root = new URL('../../node_modules/react-native-filament/', import.meta.url);
if (JSON.parse(readFileSync(new URL('package.json', root))).version !== '1.11.0')
  throw new Error('Review the shadow bindings before upgrading Filament.');
function patch(path, marker, before, after) {
  const url = new URL(path, root), source = readFileSync(url, 'utf8');
  if (source.includes(marker)) return;
  if (!source.includes(before)) throw new Error('Filament shadow patch context changed: ' + path);
  writeFileSync(url, source.replace(before, after));
}
patch('cpp/core/RNFLightManagerWrapper.h', 'bool getShadowMapsSupported()',
  'private: // JS API:', 'private: // JS API:\n  bool getShadowMapsSupported();');
patch('cpp/core/RNFLightManagerWrapper.cpp', 'registerHybridGetter("shadowMapsSupported"',
  'void LightManagerWrapper::loadHybridMethods() {',
  'void LightManagerWrapper::loadHybridMethods() {\n  registerHybridGetter("shadowMapsSupported", &LightManagerWrapper::getShadowMapsSupported, this);');
patch('cpp/core/RNFLightManagerWrapper.cpp', 'bool LightManagerWrapper::getShadowMapsSupported()',
  'void LightManagerWrapper::destroy(', `bool LightManagerWrapper::getShadowMapsSupported() {
  return true;
}

void LightManagerWrapper::destroy(`);
patch('cpp/core/RNFLightManagerWrapper.cpp', 'getShadowMapsSupported() {\n  return true;',
  '#if defined(__APPLE__) && TARGET_OS_SIMULATOR\n  return false;\n#else\n  return true;\n#endif',
  '  return true;');
patch('cpp/core/RNFLightManagerWrapper.cpp', 'builder.shadowOptions(shadowOptions);',
  '    builder.castShadows(castShadows.value());', `    const bool enabled = castShadows.value() && getShadowMapsSupported();
    builder.castShadows(enabled);
    if (enabled) {
      LightManager::ShadowOptions shadowOptions;
      shadowOptions.mapSize = 1024;
      shadowOptions.stable = true;
      builder.shadowOptions(shadowOptions);
    }`);
// Six 512x512 aperture maps cover fewer texels than two 1024x1024 maps.
patch('cpp/core/RNFLightManagerWrapper.cpp', 'shadowOptions.shadowBulbRadius',
  'shadowOptions.mapSize = 1024;', `const bool spot = lightType == LightManager::Type::SPOT || lightType == LightManager::Type::FOCUSED_SPOT;
      shadowOptions.mapSize = spot ? 512 : 1024;
      shadowOptions.shadowBulbRadius = spot ? 0.085f : 0.02f;`);
for (const path of ['src/types/LightManager.ts', 'lib/typescript/types/LightManager.d.ts'])
  patch(path, 'readonly shadowMapsSupported:', 'export interface LightManager extends PointerHolder {',
    'export interface LightManager extends PointerHolder {\n  readonly shadowMapsSupported: boolean;');
patch('cpp/core/RNFViewWrapper.cpp', 'ShadowType::DPCF',
  '  pointee()->setShadowingEnabled(enabled);',
  '  pointee()->setShadowType(View::ShadowType::DPCF);\n  pointee()->setShadowingEnabled(enabled);');
// Stop drawing an offscreen aperture's map without recreating the light,
// changing its intensity, or touching the other lights in the apartment.
patch('cpp/core/RNFLightManagerWrapper.h', 'void setShadowCaster(',
  '  void setFalloff(', '  void setShadowCaster(std::shared_ptr<EntityWrapper> entityWrapper, bool enabled);\n  void setFalloff(');
patch('cpp/core/RNFLightManagerWrapper.cpp', 'registerHybridMethod("setShadowCaster"',
  '  registerHybridMethod("setFalloff"', '  registerHybridMethod("setShadowCaster", &LightManagerWrapper::setShadowCaster, this);\n  registerHybridMethod("setFalloff"');
patch('cpp/core/RNFLightManagerWrapper.cpp', 'void LightManagerWrapper::setShadowCaster(',
  'void LightManagerWrapper::setFalloff(', `void LightManagerWrapper::setShadowCaster(std::shared_ptr<EntityWrapper> light, bool enabled) {
  std::unique_lock lock(_mutex);
  _lightManager.setShadowCaster(getLightInstance(light), enabled);
}
void LightManagerWrapper::setFalloff(`);
for (const path of ['src/types/LightManager.ts', 'lib/typescript/types/LightManager.d.ts'])
  patch(path, 'setShadowCaster?(', 'readonly shadowMapsSupported: boolean;',
    'readonly shadowMapsSupported: boolean;\n  setShadowCaster?(light: Entity, enabled: boolean): void;');
// Glass and unlit sky/lens/decal meshes must not become opaque shadow blockers.
patch('cpp/core/RNFRenderableManagerImpl.cpp', '#include <filament/Material.h>',
  '#include <filament/MaterialInstance.h>', '#include <filament/Material.h>\n#include <filament/MaterialInstance.h>');
patch('cpp/core/RNFRenderableManagerImpl.cpp', 'material->getShading() == Shading::UNLIT',
  '  renderableManager.setCastShadows(renderable, castShadow);', `  if (castShadow) {
    for (size_t i = 0; i < renderableManager.getPrimitiveCount(renderable); ++i) {
      const Material* material = renderableManager.getMaterialInstanceAt(renderable, i)->getMaterial();
      const BlendingMode blending = material->getBlendingMode();
      if (material->getShading() == Shading::UNLIT ||
          (blending != BlendingMode::OPAQUE && blending != BlendingMode::MASKED)) {
        castShadow = false;
        break;
      }
    }
  }
  renderableManager.setCastShadows(renderable, castShadow);`);

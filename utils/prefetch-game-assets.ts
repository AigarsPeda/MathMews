import { CAT_SKIN_PREVIEWS } from "@/constants/cat-skins";
import nativeCatSource from "@/assets/3d/native/cat-orange.glb";
import { Asset } from "expo-asset";
import { Image as ExpoImage } from "expo-image";
import { Image as NativeImage, Platform } from "react-native";

const PREFETCH_BATCH_SIZE = Platform.OS === "android" ? 8 : 12;
// Budget decoded thumbnails, rather than retaining every room/model in memory.
const MEMORY_PIXEL_BUDGET = 12_000_000;
const MAX_MEMORY_IMAGE_PIXELS = 512 * 512;

// Only runtime directories belong here. Metro supplies exactly the same module
// IDs used by the game, including newly added rooms and result animations.
export function collectGameAssetModules(): number[] {
  const modules = new Set<number>([nativeCatSource, ...Object.values(CAT_SKIN_PREVIEWS)]);
  const catalogs = [
    require.context("../assets/icons", false, /\.png$/),
    require.context("../assets/3d", true, /\.(glb|png|webp)$/),
    require.context("../assets/video", false, /\.mp4$/),
    require.context("../components/puzzle/result-scenes/media", false, /\.webp$/),
  ];
  for (const catalog of catalogs) {
    for (const name of catalog.keys()) {
      const source = catalog(name);
      if (typeof source === "number") modules.add(source);
    }
  }
  return [...modules];
}

// Metro serves models and clips over HTTP. Skia and Filament ask React Native
// for a URI directly, so point those requests at the file we already fetched.
// Bundled files and Expo's own asset resolver keep their normal behaviour.
const localMedia = new Map<string, string>();
type Resolver = { asset: { hash: string }; fromSource: (uri: string) => unknown };
const resolve = NativeImage.resolveAssetSource as typeof NativeImage.resolveAssetSource & {
  addCustomSourceTransformer?: (transform: (resolver: Resolver) => unknown) => void;
};
resolve.addCustomSourceTransformer?.(resolver => {
  const local = localMedia.get(resolver.asset.hash);
  return local ? resolver.fromSource(local) : undefined;
});

async function prefetchAssetModule(moduleId: number, memory: boolean): Promise<boolean> {
  try {
    const asset = Asset.fromModule(moduleId);
    const source = NativeImage.resolveAssetSource(moduleId)?.uri ?? asset.uri;
    if (!source) return false;
    const remote = /^https?:\/\//i.test(source);
    const binary = asset.type === "glb" || asset.type === "mp4" || asset.type === "webp";
    // Packaged binary files can be opened in place. Copying them to a second
    // cache or decoding every animation would exhaust smaller devices.
    if (binary) {
      if (!remote) return true;
      if (!asset.downloaded) await asset.downloadAsync();
      if (asset.hash && asset.localUri) localMedia.set(asset.hash, asset.localUri);
      return !!asset.localUri;
    }
    const policy = memory ? "memory-disk" : "disk";
    if (remote) return await ExpoImage.prefetch(source, policy);
    if (!asset.downloaded) await asset.downloadAsync();
    if (Platform.OS === "android") return asset.downloaded;
    return await ExpoImage.prefetch(asset.localUri ?? source, policy);
  } catch {
    // Best-effort — one missing asset should not block the app.
  }
  return false;
}

export type AssetPrefetchProgress = { completed: number; total: number; failed: number };

/** Resolve all playable files and warm a bounded set of small images. */
export async function prefetchGameAssets(onProgress?: (progress: AssetPrefetchProgress) => void): Promise<void> {
  const moduleIds = collectGameAssetModules();
  let remainingPixels = MEMORY_PIXEL_BUDGET;
  const memoryModules = new Set(moduleIds.filter(id => {
    if (remainingPixels <= 0) return false;
    try {
      const asset = Asset.fromModule(id);
      const pixels = (asset.width ?? 0) * (asset.height ?? 0);
      if (asset.type !== "png") return false;
      if (!pixels || pixels > MAX_MEMORY_IMAGE_PIXELS || pixels > remainingPixels) return false;
      remainingPixels -= pixels;
      return true;
    } catch { return false; }
  }));
  let completed = 0;
  let failed = 0;
  onProgress?.({ completed, failed, total: moduleIds.length });

  for (let index = 0; index < moduleIds.length; index += PREFETCH_BATCH_SIZE) {
    const batch = moduleIds.slice(index, index + PREFETCH_BATCH_SIZE);
    await Promise.all(batch.map(async moduleId => {
      if (!await prefetchAssetModule(moduleId, memoryModules.has(moduleId))) failed++;
      completed++;
      onProgress?.({ completed, failed, total: moduleIds.length });
    }));
  }
}

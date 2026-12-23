import { prefetchGameAssets, type AssetPrefetchProgress } from "@/utils/prefetch-game-assets";
import { reportAppError } from "@/lib/app-diagnostics";

const PREFETCH_STALL_MS = 12_000;

type AssetLoadingSnapshot = AssetPrefetchProgress & { finished: boolean; mayContinue: boolean };
let snapshot: AssetLoadingSnapshot = { completed: 0, total: 0, failed: 0, finished: false, mayContinue: false };
const listeners = new Set<() => void>();

function publish(update: Partial<AssetLoadingSnapshot>) {
  snapshot = { ...snapshot, ...update };
  listeners.forEach(listener => listener());
}
export const getGameAssetLoadingSnapshot = () => snapshot;
export function subscribeGameAssetLoading(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

// Keep waiting while work is advancing, even for a slow first installation.
// Only a complete lack of progress can release the cover before the last file.
function waitForProgress() {
  return setTimeout(() => publish({ mayContinue: true }), PREFETCH_STALL_MS);
}
let deadline = waitForProgress();
export const gameAssetsPrefetchPromise = prefetchGameAssets(progress => {
  if (progress.completed > snapshot.completed) {
    clearTimeout(deadline);
    deadline = waitForProgress();
  }
  publish({ ...progress, mayContinue: false });
})
  .catch(error => {
    reportAppError("startup-asset-prefetch", error);
    publish({ failed: snapshot.failed + 1 });
  })
  .finally(() => {
    clearTimeout(deadline);
    publish({ finished: true, mayContinue: true });
  });

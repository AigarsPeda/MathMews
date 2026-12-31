import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const packageRoot = new URL('../../node_modules/react-native-filament/', import.meta.url);
const version = JSON.parse(readFileSync(new URL('package.json', packageRoot), 'utf8')).version;
if (version !== '1.11.0') throw new Error(`Review Filament recovery patches before upgrading ${version}`);
// Keep the exact sources in the repo so reinstalling dependencies preserves recovery.
for (const file of ['hooks/useDisposableResource.ts', 'hooks/useBuffer.ts', 'hooks/useModel.ts', 'hooks/useWorkletEffect.ts', 'react/FilamentView.tsx', 'react/RenderCallbackContext.tsx', 'utilities/withCleanupScope.ts', 'ErrorUtils.ts']) {
  const source = readFileSync(new URL(`filament-recovery/${file.split('/').at(-1)}.txt`, import.meta.url), 'utf8');
  writeFileSync(fileURLToPath(new URL(`src/${file}`, packageRoot)), source);
}
// Worklets Core holds the shared array mutex for the entire forEach.
// Snapshot only the invokers under that lock. The calls themselves can
// take the whole frame and must never block React adding a new listener.
const view = new URL('src/react/FilamentViewWithRenderCallbacks.tsx', packageRoot);
const source = readFileSync(view, 'utf8');
const locked = `renderCallbacks.value.forEach(({ callback }) => {
        callback(frameInfo)
      })`;
const snapshot = `const callbacks = renderCallbacks.value.map(({ callback }) => callback)
      for (let i = 0; i < callbacks.length; i++) callbacks[i](frameInfo)`;
if (source.includes(locked)) writeFileSync(view, source.replace(locked, snapshot));
else if (!source.includes(snapshot)) throw new Error('Review Filament render callback dispatch');

const declaration = new URL('lib/typescript/react/RenderCallbackContext.d.ts', packageRoot);
const original = readFileSync(declaration, 'utf8');
const updated = original.replaceAll('callback: RenderCallback, deps: DependencyList)', 'callback: RenderCallback, deps: DependencyList, enabled?: boolean)');
if (!updated.includes('deps: DependencyList, enabled?: boolean)')) throw new Error('Review Filament callback declarations');
if (updated !== original) writeFileSync(declaration, updated);
console.log('Filament resource cancellation and scene error recovery ready.');

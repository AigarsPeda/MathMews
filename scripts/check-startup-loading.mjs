/** Loading must recover from failed assets without reporting fake completion. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
function execute(file, require, extra = {}) {
  const module = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  vm.runInNewContext(code, { module, exports: module.exports, require, Set, ...extra }, { filename: file });
  return module.exports;
}
const cachePolicies = [];
const assetMocks = {
  '@/constants/cat-skins': { CAT_SKIN_PREVIEWS: {} },
  '@/assets/3d/native/cat-orange.glb': 1,
  'react-native': { Platform: { OS: 'ios' }, Image: {resolveAssetSource:id=>({uri:String(id)})} },
  'expo-asset': { Asset: { fromModule: id => ({ type: 'png', downloaded: false, uri: String(id), width: id === 1 ? 256 : 2048, height: id === 1 ? 256 : 2048, downloadAsync: async () => { if (id === 2) throw Error('offline'); } }) } },
  'expo-image': { Image: { prefetch: async (uri, policy) => { cachePolicies.push([uri, policy]); return uri !== '3'; } } },
};
let ids = [1,2,3,1];
const mockRequire = id => { assert.ok(id in assetMocks, id); return assetMocks[id]; };
const paths = new Set();
mockRequire.context = (path, recursive, filter) => {
  paths.add(path);
  const items = path === '../assets/3d' ? ids : [];
  const catalog = name => items[name];
  catalog.keys = () => Object.keys(items);
  return catalog;
};
let transform;
assetMocks['react-native'].Image.resolveAssetSource.addCustomSourceTransformer = fn => { transform = fn; };
const assets = execute('utils/prefetch-game-assets.ts', mockRequire);
const reports = [];
await assets.prefetchGameAssets(progress => reports.push(progress));
const final = reports.at(-1);
assert.equal(paths.size,4);
assert.ok(paths.has('../assets/video') && paths.has('../assets/icons') && paths.has('../components/puzzle/result-scenes/media'));
assert.equal(final.total, 3, 'Duplicate asset modules must not inflate progress');
assert.equal(final.completed, 3, 'Failed downloads must settle rather than hang startup');
assert.equal(final.failed, 2, 'Only successful assets count as ready');
assert.equal(final.completed - final.failed, 1);
assert.deepEqual(cachePolicies, [["1", "memory-disk"], ["3", "disk"]], "Small thumbnails warm memory while large images stay on disk");

const coats = assetMocks['@/constants/cat-skins'];
coats.CAT_SKIN_PREVIEWS = { orange: 4, grey: 5, white: 6 };
assert.deepEqual([...assets.collectGameAssetModules()].slice(0,4), [1,4,5,6],
  'The model and the three onboarding portraits must precede store items');
coats.CAT_SKIN_PREVIEWS = {};

// A growing catalog must not turn startup into an unbounded decoded-image cache.
ids = Array.from({length:250},(_,i)=>i+10);
assetMocks['expo-asset'].Asset.fromModule = id => ({type:'png',downloaded:true,uri:String(id),width:256,height:256});
let inFlight=0,maxInFlight=0;
cachePolicies.length=0;
assetMocks['expo-image'].Image.prefetch = async (uri,policy) => {
  inFlight++;maxInFlight=Math.max(maxInFlight,inFlight);
  await Promise.resolve();cachePolicies.push([uri,policy]);inFlight--;return true;
};
await assets.prefetchGameAssets();
const memoryCount=cachePolicies.filter(([,policy])=>policy==='memory-disk').length;
assert.ok(memoryCount*256*256<=12_000_000,'Catalog growth cannot exceed the decoded startup pixel budget');
assert.ok(cachePolicies.some(([,policy])=>policy==='disk'),'Remaining assets still prefetch on disk');
assert.ok(maxInFlight<=12,'Startup image work stays in bounded batches');

// Exercise the URL paths used in Metro and in a bundled Android build.
assetMocks['react-native'].Platform.OS = 'android';
ids = [1,2,3,4,5];
assetMocks['react-native'].Image.resolveAssetSource = id => ({uri:id===2 ? 'http://localhost/preview.png' : id>=4 ? 'http://localhost/'+id : 'drawable_name'});
const downloads=[];
assetMocks['expo-asset'].Asset.fromModule = id => ({
  type:id===1?'glb':id===4?'webp':id===5?'mp4':'png',hash:'asset'+id,width:128,height:128,downloaded:false,
  async downloadAsync(){ downloads.push(id); this.downloaded=true; this.localUri='file://cache/'+id; },
});
cachePolicies.length=0;
await assets.prefetchGameAssets(progress => reports.push(progress));
assert.deepEqual(downloads,[3,4,5],'Open packaged models in place, download remote media once, and skip duplicate image transfers');
assert.equal(transform({asset:{hash:'asset4'},fromSource:uri=>uri}),'file://cache/4');
assert.equal(transform({asset:{hash:'unknown'}}),undefined);
assert.deepEqual(cachePolicies,[['http://localhost/preview.png','memory-disk']]);
assert.equal(reports.at(-1).failed,0,'Local resources need no network URL');

let report, finish, timeout, cleared = false;
const gate = execute('lib/init-game-asset-prefetch.ts', () => ({ prefetchGameAssets: callback => {
  report = callback;
  callback({ completed: 0, total: 3, failed: 0 });
  return new Promise(resolve => { finish = resolve; });
} }), { setTimeout: callback => { timeout = callback; return 1; }, clearTimeout: () => { cleared = true; } });
let events = 0;
const unsubscribe = gate.subscribeGameAssetLoading(() => events++);
const firstDeadline = timeout;
report({ completed: 1, total: 3, failed: 0 });
assert.notEqual(firstDeadline,timeout,'A completed file renews the stall deadline');
assert.equal(gate.getGameAssetLoadingSnapshot().mayContinue,false);
timeout();
const partial = gate.getGameAssetLoadingSnapshot();
assert.equal(partial.mayContinue, true, 'Slow downloads must not block gameplay forever');
assert.equal(partial.finished, false, 'Deadline must not claim downloads finished');
assert.equal(partial.completed, 1, 'Deadline must not advance actual progress');
report({ completed: 3, total: 3, failed: 1 });
finish();
await gate.gameAssetsPrefetchPromise;
assert.equal(gate.getGameAssetLoadingSnapshot().finished, true);
assert.equal(gate.getGameAssetLoadingSnapshot().failed, 1);
assert.equal(partial.completed, 1, 'Published snapshots must remain immutable for React');
assert.equal(cleared, true);
const priorEvents = events;
unsubscribe();
report({ completed: 3, total: 3, failed: 1 });
assert.equal(events, priorEvents, 'Unmounted listeners must be released');
console.log('Verified real loading counts, failed downloads, bounded waits, continued background work and subscription cleanup.');

let unexpectedReported=0;
const failedGate = execute('lib/init-game-asset-prefetch.ts', id => id === '@/lib/app-diagnostics'
  ? {reportAppError:()=>unexpectedReported++}
  : {prefetchGameAssets:()=>Promise.reject(Error('catalog unavailable'))},
  {setTimeout:()=>1,clearTimeout:()=>{}});
await failedGate.gameAssetsPrefetchPromise;
assert.equal(unexpectedReported,1,'Unexpected prefetch failures are saved to diagnostics');
assert.equal(failedGate.getGameAssetLoadingSnapshot().mayContinue,true,'An unexpected preload failure must release startup');

let heldVisuals = 0, releaseVisual;
const visual = execute('contexts/StartupVisualContext.ts', id => {
  assert.equal(id, 'react');
  return {
    createContext: value => ({ value }),
    useContext: context => context.value,
    useLayoutEffect: callback => { releaseVisual?.(); releaseVisual = callback(); },
  };
});
visual.StartupVisualContext.value = () => { heldVisuals++; return () => { heldVisuals--; }; };
visual.useStartupVisualReady(false);
assert.equal(heldVisuals, 1, 'A mounted undecoded visual must hold the loading cover');
visual.useStartupVisualReady(true);
assert.equal(heldVisuals, 0, 'A decoded first frame must release the loading cover');
visual.useStartupVisualReady(false);
releaseVisual();
assert.equal(heldVisuals, 0, 'Unmounting a pending visual must release its loading hold');
console.log('Verified first-frame visual readiness and unmount cleanup.');

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';

// Each check has an isolated module cache and in-memory save.
export function createGameLoader() {
  const root = process.cwd(), cache = new Map(), stored = new Map();
  const storage = {
    setItem: async (key, value) => stored.set(key, value),
    getItem: async key => stored.get(key) ?? null,
    multiSet: async entries => { for (const [key, value] of entries) stored.set(key, value); },
    multiRemove: async keys => { keys.forEach(key => stored.delete(key)); },
  };
  function load(id) {
    if (id === '@/hooks/use-world-clock-now') return { useWorldClockNow: () => Date.now() };
    if (id === 'react') return {};
    if (id === 'react-native') return { Dimensions: { get: () => ({ width: 390, height: 844 }) }, PixelRatio: { roundToNearestPixel: n => n } };
    if (id === '@react-native-async-storage/async-storage') return storage;
    const file = id.startsWith('@/') ? path.join(root, id.slice(2)) : id;
    if (/\.(png|webp|mp4)$/.test(file)) return file;
    const resolved = fs.existsSync(file) ? file : ['.ts', '.tsx', '.json'].map(ext => file + ext).find(fs.existsSync);
    assert.ok(resolved, id);
    if (cache.has(resolved)) return cache.get(resolved).exports;
    const module = { exports: {} }; cache.set(resolved, module);
    if (resolved.endsWith('.json')) { module.exports = JSON.parse(fs.readFileSync(resolved, 'utf8')); return module.exports; }
    const source = ts.transpileModule(fs.readFileSync(resolved, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }).outputText;
    vm.runInNewContext(source, { module, exports: module.exports, require: load, Date, Math, Set, Map });
    return module.exports;
  }
  return load;
}

/** Run a puzzle animation with persistent hook values and manually sampled frames. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const jsx = (type, props) => ({ type, props });
export function mountMotion(name, { reduced = false } = {}) {
  const slots = [], requests = [];
  let cursor, sampling = false;
  const useRef = current => slots[cursor++] ??= { current };
  const mocks = {
    './kit/PawMark': { PawMark: 'PawMark' },
    'react/jsx-runtime': { jsx, jsxs: jsx },
    react: {
      createContext: () => ({ Provider: 'Provider' }), useRef, useEffect: run => run(),
      useState(initial) {
        const ref = useRef(initial);
        return [ref.current, next => { ref.current = next; }];
      },
    },
    'react-native': { View: 'View', StyleSheet: { create: styles => styles } },
    '@/constants/puzzle-theme': { PuzzleColors: {} },
    '@/utils/scale': { moderateScale: n => { assert.ok(!sampling, 'Scale outside the animation callback'); return n; } },
    'react-native-reanimated': {
      __esModule: true, default: { View: 'AnimatedView' }, ReduceMotion: { System: 'system' },
      Easing: { cubic: 'cubic', out: curve => 'out-' + curve }, useReducedMotion: () => reduced,
      useAnimatedStyle: fn => () => {
        sampling = true;
        try { return fn(); } finally { sampling = false; }
      },
      useSharedValue: initial => useRef({
        value: initial, get() { return this.value; },
        set(next) {
          if (typeof next === 'number') { this.value = next; return; }
          requests.push({ ...next, from: this.value, shared: this });
          this.value = next.to;
        },
      }).current,
      withTiming: (to, options) => ({ to, ...options }),
      withSequence: (...values) => values.at(-1),
    },
  };
  const source = fs.readFileSync(`components/puzzle/${name}.tsx`, 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true,
  } });
  const exports = {};
  vm.runInNewContext(outputText, { exports, require: id => { assert.ok(id in mocks, id); return mocks[id]; } });
  return {
    requests,
    render(props) { cursor = 0; requests.length = 0; return exports[name](props); },
  };
}

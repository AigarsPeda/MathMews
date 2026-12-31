import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';
import { frameTimes } from '../components/puzzle/result-scenes/timing.js';

function load(file, dependencies) {
  const exports = {};
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX,
  } }).outputText;
  vm.runInNewContext(code, { exports, require: dependencies, __DEV__: false });
  return exports;
}

const dir = 'components/puzzle/result-scenes';
const media = [];
const catalog = load(path.join(dir, 'catalog.ts'), name => {
  const file = path.join(dir, name);
  assert.ok(fs.statSync(file).size > 0, file);
  media.push(name);
  return name;
});
const { selectScene, scenes, scenesIn } = catalog;
assert.equal(new Set(scenes.map(scene => scene.id)).size, scenes.length);
assert.ok(media.every(name => name.endsWith('-still.webp')), 'The gallery should only load posters');
const groups = ['fullBody', 'everyday'];
for (const group of groups) assert.ok(scenesIn(group).length > 0);
for (const scene of scenes) {
  const isLevel = scene.moment === 'level';
  assert.equal(scenesIn('level').includes(scene), isLevel, scene.id);
  const isChallenge = scene.moment === 'challenge';
  assert.equal(scenesIn('challenge').includes(scene), isChallenge, scene.id);
  const outcomes = ['puzzle', 'level', 'challenge', 'streak', 'encouragement', 'outOfLives'];
  assert.equal(outcomes.filter(key => scenesIn(key).includes(scene)).length, 1, scene.id);
  for (const key of ['streak', 'encouragement', 'outOfLives']) {
    assert.equal(scenesIn(key).includes(scene), scene.moment === key, scene.id);
  }
  for (const group of groups) assert.equal(scenesIn(group).includes(scene), !!scene[group], scene.id);
  if (scene.speechFrame !== undefined) {
    assert.ok(Number.isInteger(scene.speechFrame) && scene.speechFrame > 0 && scene.speechFrame <= scene.frames, scene.id);
  }
  if (scene.speechFadeMs !== undefined) {
    assert.ok(scene.speechFrame && Number.isInteger(scene.speechFadeMs) && scene.speechFadeMs > 0, scene.id);
  }
  if (scene.replyFrame !== undefined) {
    assert.equal(scene.speaker, 'exchange', scene.id);
    assert.ok(Number.isInteger(scene.replyFrame) && scene.replyFrame > (scene.speechFrame ?? 1)
      && scene.replyFrame <= scene.frames, scene.id);
  }
  if (scene.followUpFrame !== undefined) {
    assert.ok(Number.isInteger(scene.followUpFrame) && scene.followUpFrame > (scene.speechFrame ?? 1)
      && scene.followUpFrame <= scene.frames, scene.id);
  }
  assert.equal(scene.poster, './media/' + scene.id + '-still.webp');
  const poster = fs.readFileSync(path.join(dir, scene.poster));
  assert.equal(poster.toString('ascii', 8, 16), 'WEBPVP8X', scene.poster);
  assert.equal(poster[20] & 0x12, 0x10, 'Expected one transparent poster for ' + scene.id);
  const clip = scene.animation();
  assert.equal(clip, './media/' + scene.id + '.webp');
  // Inspect the WebP container to catch opaque exports, looping clips and mistimed replay controls.
  const file = fs.readFileSync(path.join(dir, clip));
  const times = frameTimes(scene.id, scene.frames);
  const delays = new Set();
  assert.equal(file.toString('ascii', 8, 12), 'WEBP');
  let frames = 0, milliseconds = 0, loops, features;
  for (let offset = 12; offset + 8 <= file.length;) {
    const tag = file.toString('ascii', offset, offset + 4);
    const length = file.readUInt32LE(offset + 4);
    const data = offset + 8;
    if (tag === 'VP8X') {
      features = file[data];
      const width = file.readUIntLE(data + 4, 3) + 1;
      const height = file.readUIntLE(data + 7, 3) + 1;
      const posterRatio = (poster.readUIntLE(24, 3) + 1) / (poster.readUIntLE(27, 3) + 1);
      assert.equal(posterRatio, width / height, scene.poster + ' aspect ratio');
      assert.equal(width / height, scene.aspectRatio ?? 16 / 9, clip + ' aspect ratio');
    }
    if (tag === 'ANIM') loops = file.readUInt16LE(data + 4);
    if (tag === 'ANMF') {
      const delay = file.readUIntLE(data + 12, 3);
      assert.equal(milliseconds, times[frames], clip + ' start of frame ' + (frames + 1));
      assert.ok(delay >= 20, clip + ' exposure too short for playback');
      delays.add(delay);
      frames++;
      milliseconds += delay;
    }
    offset = data + length + (length % 2);
  }
  assert.equal(features & 0x12, 0x12, 'Expected animated WebP with alpha in ' + clip);
  assert.equal(loops, 1, clip);
  assert.equal(frames, scene.frames, clip);
  assert.equal(milliseconds, times[frames], clip + ' replay time');
  assert.ok(Math.max(...delays) - Math.min(...delays) > 1, clip + ' constant playback rate');
}

assert.deepEqual(fs.readdirSync(path.join(dir, 'media')).filter(name => name.endsWith('.webp')).sort(),
  media.map(name => path.basename(name)).sort(), 'Remove unused WebPs or register their scenes');

// Check the direction of the timing change at the action, not just the range.
function exposure(id, frame) {
  const scene = scenes.find(item => item.id === id);
  const times = frameTimes(id, scene.frames);
  return times[frame] - times[frame - 1];
}
assert.ok(exposure('bumba', 1) > exposure('bumba', 16), 'Speed up on the way down');
assert.ok(exposure('bumba', 26) > exposure('bumba', 18), 'Slow near the top of the bounce');
assert.ok(exposure('dod-pieci', 40) < exposure('dod-pieci', 24), 'Accelerate into the high five');
assert.ok(exposure('dod-pieci', 43) > exposure('dod-pieci', 40), 'Hold the contact');
assert.ok(exposure('glasts', 23) > exposure('glasts', 14), 'Ease into the stroke');

// Run the native player's frame callback with a deterministic refresh clock.
// A single-play decoder can return -1 while delivering the last valid frame.
function runPlayback(scene, hz, stall) {
  const times = frameTimes(scene.id, scene.frames);
  const cue = scene.followUpFrame ?? scene.replyFrame ?? scene.speechFrame ?? 40;
  let frame = 1, elapsed = 0, wall = 0, ended = 0, replies = 0, blocked = false, tick;
  const shared = value => ({ get: () => value, set: next => { value = next; } });
  const decoder = {
    getFrameCount: () => scene.frames,
    decodeNextFrame: () => ++frame === scene.frames ? -1 : 32,
    getCurrentFrame: () => ({ frame, dispose() {} }),
  };
  const render = (component, props) => typeof component === 'function' && component(props);
  const mocks = {
    react: { useMemo: fn => fn(), useEffect: () => {}, useState: initial => [initial === null ? decoder : { width: 320, height: 200 }] },
    'react/jsx-runtime': { jsx: render, jsxs: render },
    'react-native': { StyleSheet: {} },
    'react-native-reanimated': { useSharedValue: shared, useFrameCallback: fn => { tick = fn; } },
    'react-native-worklets': { scheduleOnRN: fn => fn() },
    '@shopify/react-native-skia': { Skia: { AnimatedImage: { MakeAnimatedImageFromEncoded: data => data } } },
    './playback': playback,
  };
  const { FramePlayer } = load(path.join(dir, 'FramePlayer.tsx'), name => mocks[name]);
  FramePlayer({
    playing: true, times, followUp: scene.followUpFrame,
    clock: { get: () => elapsed, set: next => { elapsed = next; } },
    onFollowUp: () => {
      replies++;
      assert.equal(frame, scene.followUpFrame);
    },
    onEnd: () => { ended++; }, onError: () => assert.fail(scene.id + ' restarted on the last frame'),
  });
  tick({ timeSincePreviousFrame: null });
  while (!ended) {
    const pause = stall && !blocked && frame === cue - 2;
    const delta = pause ? stall : 1000 / hz;
    blocked ||= !!pause;
    wall += delta;
    tick({ timeSincePreviousFrame: delta });
    if (pause) assert.ok(elapsed < times[cue - 1], scene.id + ' dialogue ran ahead during a stall');
    if (!ended) assert.ok(elapsed >= times[frame - 1] && elapsed < times[frame], scene.id + ' skipped a frame');
    assert.ok(wall < times.at(-1) + stall + 100, scene.id + ' drifted');
  }
  assert.equal(frame, scene.frames);
  assert.equal(elapsed, times.at(-1));
  // The stall swallows what was left of the frame on screen.
  const shown = Math.max(50, times[cue - 2] - times[cue - 3]);
  assert.ok(wall >= times.at(-1) + stall - shown - 1000 / hz, scene.id + ' replay too early');
  tick({ timeSincePreviousFrame: 1000 });
  assert.equal(ended, 1);
  assert.equal(replies, scene.followUpFrame ? 1 : 0, scene.id);
}
const playback = load(path.join(dir, 'playback.ts'));
for (const id of ['bumba', 'robots', 'marite', 'teniss', 'sacikstes', 'simts']) {
  const scene = scenes.find(item => item.id === id);
  assert.equal(playback.usesFramePlayer(scene, 'ios'), true, id);
}
for (const scene of scenes) {
  assert.equal(playback.usesFramePlayer(scene, 'android'), true, scene.id);
  assert.equal(playback.usesFramePlayer(scene, 'web'), false, scene.id);
  for (const hz of [60, 120]) for (const stall of [0, 1500]) runPlayback(scene, hz, stall);
}
const sneeze = scenes.find(scene => scene.id === 'marite');
const sneezeTimes = frameTimes(sneeze.id, sneeze.frames);
const onNose = sneezeTimes[sneeze.speechFrame - 1];
assert.ok(onNose >= sneezeTimes[67] && onNose + sneeze.speechFadeMs <= sneezeTimes[70],
  'Apčī! should fade in between the closed eyes and the ladybird clearing the nose');

for (const locale of ['lv', 'en', 'ru']) {
  const translations = JSON.parse(fs.readFileSync('locales/' + locale + '.json', 'utf8'));
  const gallery = translations.developer.resultScenes;
  const copy = translations.resultScenes;
  assert.ok(copy.play && copy.replay, locale);
  assert.deepEqual(Object.keys(gallery.names).sort(), Array.from(scenes, scene => scene.id).sort(), locale + ' gallery');
  for (const group of [...groups, 'challenge', 'level', 'puzzle', 'encouragement', 'outOfLives', 'streak', 'tryStreak']) assert.ok(gallery[group], locale + ' ' + group);
  const plurals = new Intl.PluralRules(locale);
  for (const days of [3, 5, 7, 10, 14, 21, 30, 40, 50, 100]) {
    const label = copy['inARow_' + plurals.select(days)];
    assert.ok(label?.includes('{{count}}'), locale + ' day ' + days);
  }
  for (const { id, moment, speaker, speechFrame, replyFrame, followUpFrame } of scenes) {
    assert.ok(gallery.names[id] && gallery.moments[moment] && gallery.details[moment], locale + ' ' + id);
    if (speaker === 'silent') {
      assert.ok(copy.descriptions[id]?.trim(), locale + ' ' + id);
      assert.ok(!speechFrame && !replyFrame && !followUpFrame, id + ' is silent');
      continue;
    }
    assert.ok(copy.speech[id], locale + ' ' + id);
    if (speaker === 'exchange') assert.ok(copy.speech[id + '-reply'], locale);
    if (followUpFrame) assert.ok(copy.speech[id + '-follow-up'], locale + ' ' + id);
  }
}

const first = { correct: true, levelComplete: false, retries: 0, position: 1, lessonId: 'trial' };
const third = { ...first, position: 3 };
const last = { ...third, levelComplete: true, retries: 1 };
assert.equal(selectScene(first).moment, 'solved');
assert.equal(selectScene({ ...first }), selectScene(first), 'Renders keep the same clip');
assert.notEqual(selectScene({ ...first, position: 2 }), selectScene(first));
assert.equal(selectScene(third).moment, 'milestone');
assert.equal(selectScene({ ...third, retries: 1 }).moment, 'recovered');
assert.equal(selectScene(last).moment, 'level');
assert.equal(selectScene({ ...last, correct: false }).moment, 'retry');
const challenge = { ...last, challengeComplete: true };
assert.equal(selectScene(challenge).moment, 'challenge');
assert.equal(selectScene({ ...challenge, correct: false }).moment, 'retry');

const specialDays = new Map([[2, 'spogulis'], [3, 'kamoli'], [5, 'pankukas'], [7, 'margrietinas'], [10, 'cipari'],
  [14, 'lidzsvars'], [20, 'domino'], [21, 'lidojums'], [25, 'mozaika'], [30, 'torte'], [40, 'lade'], [50, 'sacikstes'], [100, 'simts']]);
assert.equal(scenesIn('streak').length, specialDays.size);
for (let streakDays = 1; streakDays <= 365; streakDays++) {
  const special = specialDays.has(streakDays) || (streakDays > 30 && streakDays % 10 === 0);
  for (const result of [first, third, last, challenge, { ...first, retries: 1 }]) {
    const scene = selectScene({ ...result, streakDays });
    if (special) assert.equal(scene.moment, 'streak');
    else assert.equal(scene, selectScene(result), 'Preserve the usual result on other days');
    if (scene.exactDayOnly) assert.equal(scene.streakDay, streakDays, 'The number in the artwork must match');
    if (specialDays.has(streakDays)) {
      assert.equal(scene.id, specialDays.get(streakDays));
      assert.equal(scene.streakDay, streakDays);
    }
    assert.equal(selectScene({ ...result, streakDays, correct: false }).moment, 'retry');
  }
}
// The regular sequence resumes after both one-off scenes, including after a restart.
const regularDays = [60, 70, 80, 90, 110, 120, 130];
const later = regularDays.map(streakDays => selectScene({ ...first, streakDays }));
assert.deepEqual(later.map(scene => scene.id), ['kamoli', 'pankukas', 'margrietinas', 'lidzsvars', 'lidojums', 'torte', 'lade']);
for (const [index, scene] of later.entries()) {
  assert.equal(selectScene({ ...first, streakDays: 140 + index * 10 }), scene);
}
for (const streakDays of [50, 100]) {
  const result = { ...challenge, streakDays, submissionId: 'streak-' + streakDays };
  const rotation = catalog.createSceneRotation();
  const scene = rotation.choose(result);
  assert.ok(scene.exactDayOnly);
  rotation.shown(scene, result.submissionId);
  assert.equal(rotation.choose({ ...result, streakDays: undefined }), scene);
  assert.equal(rotation.choose({ ...first, submissionId: 'next' }).moment, 'solved');
}

// Two full paths without mistakes, including a timed run ending with the level.
for (const timed of [true, false]) {
  const rotation = catalog.createSceneRotation();
  const shown = new Set();
  for (let i = 0; i < 20; i++) {
    const position = i % 10 + 1;
    const result = { ...first, lessonId: 'path' + Math.floor(i / 10), position, submissionId: String(i),
      challengeComplete: position === (timed ? 10 : 8), levelComplete: position === 10 };
    const scene = rotation.choose(result);
    assert.ok(!shown.has(scene.id), 'Premature repeat at ' + i + ': ' + scene.id);
    assert.equal(rotation.choose(result), scene);
    rotation.shown(scene, result.submissionId);
    assert.equal(rotation.choose({ ...result }), scene, 'Reopening the same attempt keeps its clip');
    shown.add(scene.id);
  }
}
const supportResults = ['encouragement', 'outOfLives'].map(support => {
  const result = { ...challenge, correct: false, support };
  assert.equal(selectScene(result).moment, support);
  assert.ok(scenesIn(support).length >= 4, 'At least four variations per support moment');
  return result;
});
const reachable = new Set(scenesIn('streak').map(scene => selectScene({ ...first, streakDays: scene.streakDay }).id));
const samples = [first, third, last, challenge, ...supportResults, { ...first, retries: 1 }, { ...first, correct: false }];
for (const result of samples) {
  const variants = scenes.filter(scene => scene.moment === selectScene(result).moment);
  const selected = variants.map((_, i) => selectScene({ ...result, lessonId: String.fromCharCode(65 + i) }));
  assert.equal(new Set(selected).size, variants.length, 'Every variant should be reachable');
  const rotation = catalog.createSceneRotation();
  const seen = new Set();
  for (let i = 0; i < variants.length; i++) {
    const scene = rotation.choose(result);
    assert.ok(variants.includes(scene) && !seen.has(scene));
    rotation.shown(scene);
    seen.add(scene);
    reachable.add(scene.id);
  }
  assert.equal(rotation.choose(result), seen.values().next().value, 'Oldest clip returns first');
}

assert.equal(reachable.size, scenes.length, 'Every scene needs a reachable gameplay event');
const practice = { lessonId: 'trial', position: 1, attempt: 'a', hasLives: true, canEncourage: true, retries: 2 };
const feedback = changes => catalog.practiceResult({ ...practice, ...changes });
assert.equal(feedback({ retries: 0 }), null);
assert.equal(feedback({ retries: 1 }), null);
assert.equal(feedback({ retries: 2 }).support, 'encouragement');
assert.equal(feedback({ retries: 3 }), null);
assert.equal(feedback({ retries: 4 }).support, 'encouragement');
assert.equal(feedback({ canEncourage: false }), null, 'No repeat on edit or after a refill');
assert.equal(feedback({ retries: 1, hasLives: false }).support, 'outOfLives');
assert.equal(feedback({ retries: 2, hasLives: false }).support, 'outOfLives', 'A break takes priority');
assert.equal(feedback({ retries: 0, canEncourage: false, hasLives: false }).support, 'outOfLives');
assert.equal(selectScene(feedback({ timeoutId: 'expired', retries: 0 })).moment, 'retry');
assert.equal(selectScene(feedback({ timeoutId: 'expired', hasLives: false })).moment, 'outOfLives');
const rotation = catalog.createSceneRotation();
const seen = new Set();
for (let n = 0; n < 4; n++) {
  for (const hasLives of [true, false]) {
    const input = feedback({ attempt: String(n), hasLives });
    const scene = rotation.choose(input);
    assert.equal(scene.moment, hasLives ? 'encouragement' : 'outOfLives');
    assert.ok(!seen.has(scene), 'Alternating outcomes must rotate independently');
    rotation.shown(scene, input.submissionId);
    assert.equal(rotation.choose({ ...input }), scene, 'Regeneration clock ticks do not advance rotation');
    seen.add(scene);
  }
}
// The next launch continues where the last one stopped.
let stored;
const before = catalog.createSceneRotation(ids => { stored = JSON.stringify(ids); });
const daily = scenesIn('puzzle').filter(scene => scene.moment === 'solved');
const met = new Set();
for (let i = 0; i < daily.length; i++) {
  const launch = i ? catalog.createSceneRotation(ids => { stored = JSON.stringify(ids); }) : before;
  if (i) launch.restore([...JSON.parse(stored), 'removed-clip', 7]);
  const scene = launch.choose(first);
  assert.ok(!met.has(scene), 'A new launch must not repeat ' + scene.id);
  launch.shown(scene, 'launch-' + i);
  met.add(scene);
}
const late = catalog.createSceneRotation();
const early = late.choose(first);
late.shown(early, 'early');
late.restore(daily.map(scene => scene.id));
assert.equal(late.choose({ ...first, submissionId: 'early' }), early, 'A clip shown during loading stays the newest');
assert.notEqual(late.choose({ ...first, submissionId: 'later' }), early);
for (const broken of [null, {}, 'text', [null, {}]]) late.restore(broken);
assert.equal(late.choose({ ...first, submissionId: 'early' }), early);
console.log('Verified ' + reachable.size + ' playable scenes, transparent posters, translations, timing and selection priorities.');

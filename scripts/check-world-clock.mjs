import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';

const root = process.cwd(), cache = new Map();
let now = 1_790_000_000_000;
const react = {
  useMemo: fn => fn(),
  useCallback: fn => fn,
  useEffect: () => {},
};
const mocks = {
  react,
  '@/hooks/use-animation-activity': { useAnimationActivity: () => ({ active: true }) },
  '@react-native-async-storage/async-storage': {},
  '@/hooks/use-world-clock-now': { useWorldClockNow: () => now },
};
function load(id) {
  if (id in mocks) return mocks[id];
  const file = id.startsWith('@/') ? path.join(root, id.slice(2)) : id;
  if (/\.(png|glb|webp)$/.test(file)) return file;
  const resolved = fs.existsSync(file) ? file : ['.ts', '.tsx', '.json'].map(ext => file + ext).find(fs.existsSync);
  assert.ok(resolved, id);
  if (cache.has(resolved)) return cache.get(resolved).exports;
  const module = { exports: {} }; cache.set(resolved, module);
  if (resolved.endsWith('.json')) { module.exports = JSON.parse(fs.readFileSync(resolved, 'utf8')); return module.exports; }
  const code = ts.transpileModule(fs.readFileSync(resolved, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React, esModuleInterop: true },
  }).outputText;
  vm.runInNewContext(code, { module, exports: module.exports, require: load, React: react, Date: class extends Date { static now() { return now; } }, Math });
  return module.exports;
}
const clock = load('@/utils/world-clock');
const start = clock.createWorldClock(now);
assert.equal(clock.worldClockReading(start, now).time, '09:00');
assert.equal(clock.worldClockReading(start, now + 60_000).time, '10:00');
assert.equal(clock.worldClockReading(start, now + 24 * 60_000).day, 2);
assert.equal(clock.worldClockReading(start, now + 24 * 60_000).time, '09:00');
assert.equal(clock.worldTime(start, now - 1000), start.worldMs, 'A reversed device clock cannot reverse the world');
const faster = clock.changeWorldClock(start, 300, undefined, now + 60_000);
assert.equal(faster.worldMs, clock.worldTime(start, now + 60_000), 'Speed changes preserve current time');
assert.equal(clock.worldClockReading(faster, now + 120_000).time, '15:00');
assert.equal(clock.changeWorldClock(faster, Infinity, undefined, now).speed, 300);
assert.equal(clock.changeWorldClock(start, 60, NaN, now).worldMs, start.worldMs);
for (const bad of [null, {}, { ...start, speed: -1 }, { ...start, realMs: NaN }, { ...start, worldMs: Infinity }]) {
  assert.deepEqual(JSON.parse(JSON.stringify(clock.normalizeWorldClock(bad, now))), JSON.parse(JSON.stringify(start)));
}
const at = hour => clock.changeWorldClock(start, 60, hour * 60, now);
assert.equal(clock.worldClockReading(at(23), now).period, 'night');
assert.equal(clock.worldDaylight(at(13), now), 1);
assert.equal(clock.worldDaylight(at(23), now), 0);
assert.ok(Math.abs(clock.worldDaylight(at(6), now) - clock.worldDaylight(at(20), now)) < 1e-8);
for (let minute = 0; minute < 1440; minute++) {
  const value = clock.worldDaylight(clock.changeWorldClock(start, 60, minute, now), now);
  assert.ok(Number.isFinite(value) && value >= 0 && value <= 1);
}
console.log('Verified world time, midnight rollover, speed changes, daylight and malformed clocks.');

const storage = load('@/utils/game-storage');
const save = storage.createDefaultGameSave();
assert.equal(save.worldClock.speed, 60);
const oldSave = { ...save, worldClock: undefined };
assert.equal(storage.parseGameSaveFromValue(oldSave).save.worldClock.speed, 60);
const saved = { ...save, worldClock: faster };
now += 3_600_000;
const restored = storage.parseGameSaveFromValue(JSON.parse(JSON.stringify(saved))).save;
assert.equal(clock.worldTime(restored.worldClock, now), clock.worldTime(faster, now));
const slowSave = storage.parseGameSaveFromValue({ ...saved, worldClock: { ...faster, speed: 1 } }).save;
assert.deepEqual(JSON.parse(JSON.stringify(restored.pet.stats)), JSON.parse(JSON.stringify(slowSave.pet.stats)), 'Accelerated time must not accelerate care decay');
console.log('Verified legacy save migration, save/reload continuity and independent real-time care decay.');

const mood = load('@/pet-display/engine/derive-mood');
const moodHooks = load('@/pet-display/hooks/use-pet-base-mood');
const pet = { ...save.pet, type: 'cat', stats: { hunger: 90, happiness: 90, cleanliness: 90, level: 1 }, lastInteractionAt: now - 45_000, isAsleep: false };
assert.equal(mood.derivePetMood(pet, now, false), 'idle');
assert.equal(mood.derivePetMood(pet, now, true), 'resting');
assert.equal(mood.derivePetVideoMood(pet, false, now, false, true), 'lyingDown');
assert.equal(mood.derivePetVideoMood(pet, false, now, true, true), 'resting');
assert.equal(mood.derivePetVideoMood({ ...pet, lastInteractionAt: now }, false, now, false, true), 'idle', 'Interacting wakes the cat from night rest');
assert.equal(mood.derivePetMood({ ...pet, stats: { ...pet.stats, hunger: 10 } }, now, true), 'sad');
assert.equal(mood.derivePetVideoMood({ ...pet, isAsleep: true }, true, now, true, true), 'sleeping');
console.log('Verified night rest, completed lying transitions, interaction priority, hunger priority and preserved sleep.');

const undisturbed = { ...pet, lastInteractionAt: now - 35 * 60_000 };
assert.equal(mood.derivePetMood(undisturbed, now, false), 'idle', 'Daytime does not fall back to permanent inactivity sleep');
assert.equal(mood.derivePetVideoMood({ ...undisturbed, isAsleep: true }, true, now, true, false), 'idle', 'Dawn wakes a previously saved sleeping cat');
assert.equal(mood.derivePetVideoMood(undisturbed, false, now, false, true), 'lyingDown');
assert.equal(mood.derivePetVideoMood(undisturbed, false, now, true, true), 'fallingAsleep');
assert.equal(mood.derivePetVideoMood(undisturbed, true, now, true, true), 'sleeping');
assert.equal(mood.derivePetVideoMood({ ...undisturbed, lastInteractionAt: now }, true, now, true, true), 'idle', 'An interaction interrupts clock-driven sleep');
assert.equal(mood.derivePetVideoMood({ ...undisturbed, isAsleep: true, stats: { ...pet.stats, hunger: 10 } }, true, now, true, true), 'sad', 'Hunger takes priority over night sleep');
for (const speed of [1, 60, 300]) {
  const eveningStart = clock.changeWorldClock(start, speed, 21 * 60, now);
  const fresh = { ...pet, lastInteractionAt: now };
  assert.equal(mood.derivePetMood(fresh, now + 60_000, clock.worldClockReading(eveningStart, now + 60_000).period === 'night'), 'sleeping', 'A cat without furniture can fall asleep within a night, even at 300×');
  const beforeDawn = clock.changeWorldClock(start, speed, 5 * 60 + 59, now);
  const later = now + 60_000 / speed;
  assert.equal(mood.derivePetMood(undisturbed, now, clock.worldClockReading(beforeDawn, now).period === 'night'), 'sleeping');
  assert.equal(mood.derivePetMood(undisturbed, later, clock.worldClockReading(beforeDawn, later).period === 'night'), 'idle');
}
console.log('Verified night sleep transitions, daytime wakefulness, saved sleep at dawn, interaction/hunger priority and dawn at every clock speed.');

// Exercise the actual display hook's completion callbacks and phase resets.
const moodSlots = [];
let moodCursor = 0;
react.useState = initial => {
  const index = moodCursor++;
  if (!(index in moodSlots)) moodSlots[index] = typeof initial === 'function' ? initial() : initial;
  return [moodSlots[index], value => { moodSlots[index] = typeof value === 'function' ? value(moodSlots[index]) : value; }];
};
function renderMood(pet, worldClock) {
  moodCursor = 0;
  // The VM executes the real hook with a state dispatcher and controlled clock.
  return moodHooks.usePetBaseMood(pet, worldClock);
}
const nightRoutine = at(23), dayRoutine = at(13);
let routine = renderMood(undisturbed, nightRoutine);
assert.equal(routine.mood, 'lyingDown');
routine.onLieDownComplete(); routine = renderMood(undisturbed, nightRoutine);
assert.equal(routine.mood, 'fallingAsleep');
routine.onFallAsleepComplete(); routine = renderMood(undisturbed, nightRoutine);
assert.equal(routine.mood, 'sleeping', 'Night-only sleep completes without a saved asleep flag');
assert.equal(undisturbed.isAsleep, false);
renderMood(undisturbed, dayRoutine);
assert.equal(renderMood(undisturbed, dayRoutine).mood, 'idle');
renderMood(undisturbed, nightRoutine);
assert.equal(renderMood(undisturbed, nightRoutine).mood, 'lyingDown', 'The next night replays the lying/sleep transitions');
const newlyTouched = { ...undisturbed, lastInteractionAt: now };
renderMood(newlyTouched, nightRoutine);
assert.equal(renderMood(newlyTouched, nightRoutine).mood, 'idle');
routine.onFallAsleepComplete();
assert.equal(renderMood(newlyTouched, nightRoutine).mood, 'idle', 'A stale completion cannot put a newly touched cat back to sleep');
console.log('Verified actual night lying/sleep completion, temporary sleep, dawn wake, next-night phase reset and stale completion guards.');

const { worldWeather } = load('@/utils/world-weather');
for (const weather of ['auto', 'clear', 'rain', 'snow', 'leaves']) {
  const selected = { ...start, weather };
  const reloaded = storage.parseGameSaveFromValue(JSON.parse(JSON.stringify({ ...save, worldClock: selected }))).save;
  assert.equal(reloaded.worldClock.weather, weather);
  const changed = clock.changeWorldClock(selected, 300, 23 * 60, now);
  assert.equal(changed.weather, weather);
  if (weather !== 'auto') assert.equal(worldWeather(changed, now + 7 * 86_400_000), weather);
}
assert.equal(clock.normalizeWorldClock({ ...start, weather: 'bad' }, now).weather, 'auto');
assert.equal(worldWeather(start, now), worldWeather(clock.changeWorldClock(start, 300, undefined, now), now));
console.log('Verified weather selection, persistence, clock changes and invalid settings.');

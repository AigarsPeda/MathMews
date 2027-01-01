import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import sharp from 'sharp';
import ts from 'typescript';
import { Transform } from './check-cat-turning.mjs';

const root = process.cwd(), cache = new Map(), flags = [], lights = [];
let supported, renderCallbacks = 0, enumerations = 0, boundsReads = 0;
const lampPositions = [];
const manager = {
  get shadowMapsSupported() { return supported; },
  setPosition(_light, position) { lampPositions.push([...position]); },
  setDirection() {},
};
const mocks = {
  react: { memo: component => component, useMemo: fn => fn(), useEffect() {} },
  '@/hooks/use-world-clock-now': { useWorldClockNow: () => 1_790_000_000_000 },
  'react/jsx-runtime': { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }), Fragment: 'Fragment' },
  'react-native-worklets-core': { useSharedValue: value => ({ value }) },
  'react-native-filament': {
    useFilamentContext: () => ({
      lightManager: manager, scene: {},
      transformManager: { getTransform: entity => ({ scale: entity.scale ?? [1, 1, 1] }) },
      renderableManager: {
        getAxisAlignedBoundingBox: entity => { boundsReads++; return { halfExtent: entity.halfExtent }; },
        setCastShadow: (entity, value) => flags.push([entity.id, 'cast', value]),
        setReceiveShadow: (entity, value) => flags.push([entity.id, 'receive', value]),
      },
    }),
    useWorkletEffect: fn => fn(),
    useLightEntity: (_manager, config) => { lights.push(config); return config; },
    useEntityInScene() {}, EnvironmentalLight: 'Environment',
    RenderCallbackContext: { useRenderCallback(_fn, _deps, enabled = true) { if (enabled) renderCallbacks++; } },
  },
};
function load(id, parent = root) {
  if (id in mocks) return mocks[id];
  if (id.endsWith('.glb')) return id;
  const file = id.startsWith('@/') ? path.join(root, id.slice(2)) : path.resolve(parent, id);
  const resolved = fs.existsSync(file) ? file : ['.ts', '.tsx', '.json'].map(ext => file + ext).find(fs.existsSync);
  assert.ok(resolved, id);
  if (cache.has(resolved)) return cache.get(resolved).exports;
  const module = { exports: {} }; cache.set(resolved, module);
  if (resolved.endsWith('.json')) module.exports = JSON.parse(fs.readFileSync(resolved, 'utf8'));
  else {
    const code = ts.transpileModule(fs.readFileSync(resolved, 'utf8'), { compilerOptions: {
      target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true,
    } }).outputText;
    vm.runInNewContext(code, { module, exports: module.exports, require: id => load(id, path.dirname(resolved)), Math, Map, Set });
  }
  return module.exports;
}
const { useModelShadows: renderShadowHook } = load('@/components/pet/native/use-model-shadows');
const asset = { isValid: true, getRenderableEntities() { enumerations++; return [{ id: 1 }, { id: 2 }]; } };
for (supported of [false, undefined]) {
  renderShadowHook(asset);
  assert.equal(enumerations, 0, 'Unsupported and older native binaries retain the shadow fallback');
}
supported = true;
renderShadowHook(undefined);
assert.equal(flags.length, 0, 'A loading model is safe');
renderShadowHook(asset);
assert.deepEqual(flags, [[1, 'cast', true], [1, 'receive', true], [2, 'cast', true], [2, 'receive', true]]);
flags.length = 0;
renderShadowHook(asset, 'furniture');
assert.equal(boundsReads, 0, 'Simple objects and unlimited actors need no bounding box reads');
assert.deepEqual(flags, [[1, 'cast', true], [1, 'receive', true], [2, 'cast', true], [2, 'receive', true]]);
const parts = [
  { id: 'soil grain', halfExtent: [1, 1, 1], scale: [.012, .006, .009] },
  { id: 'knob', halfExtent: [.03, .03, .03] },
  { id: 'top', halfExtent: [.75, .01, .4] },
  { id: 'trim', halfExtent: [.75, .005, .005] },
  { id: 'base', halfExtent: [.18, .32, .18] },
  ...Array.from({ length: 6 }, (_, id) => ({ id, halfExtent: [.1, .2, .15] })),
];
flags.length = 0;
renderShadowHook({ isValid: true, getRenderableEntities: () => parts }, 'furniture');
assert.equal(boundsReads, parts.length, 'Ranking reads each native bound only once');
const casters = () => flags.filter(([, action, value]) => action === 'cast' && value).map(([id]) => id);
assert.deepEqual(casters(), ['top', 'base', 0, 1]);
assert.equal(flags.filter(([, action, value]) => action === 'cast' && !value).length, parts.length - 4);
assert.equal(flags.filter(([, action, value]) => action === 'receive' && value).length, parts.length,
  'Even the smallest pieces receive shadows');
flags.length = 0;
renderShadowHook({ ...asset, getFirstEntityByName: name => name === 'Game cat skin' ? { id: 2 } : undefined }, 'cat');
assert.deepEqual(casters(), [2], 'The animated cat body casts a single silhouette');
flags.length = 0;
renderShadowHook({ ...asset, getFirstEntityByName: () => undefined }, 'cat');
assert.deepEqual(casters(), [1, 2], 'Keep the full shadow if the rig changes');
assert.equal(renderCallbacks, 0, 'Shadow flags do not add per-frame JS/native work');

const { shadowCastingLocalLightIds } = load('@/utils/native-shadows');
const lamp = (modelId, instanceId, poweredOn = true) => ({ modelId, instanceId, poweredOn,
  position: [0, .068, 0], heading: 0, scale: 1 });
const objects = [lamp('sofaA', 'sofa'), lamp('lavaLampAni', 'lava'), lamp('halloweenGhostLantern', 'ghost'), lamp('bedroomFloorLamp', 'off', false),
  lamp('wallSpotBarChrome', 'spot'), lamp('lampFloorTripod', 'floor'), lamp('bedroomFloorLamp', 'third')];
const chosen = shadowCastingLocalLightIds(objects);
assert.deepEqual([...chosen], ['spot', 'floor'], 'Off/point lights do not consume the two spotlight maps');
assert.deepEqual([...shadowCastingLocalLightIds(objects.slice(0, 3))], []);
const withFire = [...objects, lamp('livingFireplaceCream', 'hearth'), lamp('livingFireplaceCream', 'cold', false)];
assert.deepEqual([...shadowCastingLocalLightIds(withFire)], ['hearth', 'spot'], 'A lit hearth shares the two-map budget with lamps');
const { NativeWorldLighting } = load('@/components/pet/native/NativeWorldLighting');
const { NativeLampLight } = load('@/components/pet/native/NativeLampLight');
const clock = { realMs: 1_790_000_000_000, worldMs: 13 * 3_600_000, speed: 60, weather: 'clear' };
for (supported of [false, true, undefined]) {
  lights.length = 0;
  NativeWorldLighting({ clock, active: true });
  assert.equal(lights[0].castShadows, supported === true);
  assert.equal(lights[1].castShadows, false, 'Ambient fill stays inexpensive');
  for (const object of objects.slice(1)) {
    const node = NativeLampLight({ object, active: true, castShadows: chosen.has(object.instanceId) });
    if (!object.poweredOn) { assert.equal(node, null); continue; }
    const callbacksBefore = renderCallbacks;
    node.type(node.props);
    assert.deepEqual(lampPositions.at(-1), [...node.props.config.position]);
    assert.equal(renderCallbacks, callbacksBefore, 'A saved lamp pose needs no frame listener');
    assert.equal(lights.at(-1).castShadows, supported === true && chosen.has(object.instanceId));
  }
}
console.log('Verified model cast/receive flags, loading safety, old-binary fallback, sun/lamps, bounded local maps and no per-frame shadow setup.');

supported = false;
const { PLAN_ROOMS } = load('@/constants/apartment-layout');
const { DINING_SKYLIGHT } = load('@/utils/apartment-lighting');
const dining = PLAN_ROOMS.find(room => room.id === 'diningRoom');
function skylights(origin, time = clock) {
  const scene = NativeWorldLighting({ clock: time, active: true, origin });
  return scene.props.children.flat().filter(node => node?.props.bay?.id === DINING_SKYLIGHT.id);
}
assert.equal(skylights(undefined).length, 0, 'Standalone room previews have no apartment lights');
for (const origin of PLAN_ROOMS) {
  const roofs = skylights(origin);
  assert.equal(roofs.length, 1, 'One roof light shared by all rooms');
  const [x, y, z] = roofs[0].props.bay.position;
  assert.ok(Math.abs(x + origin.x - dining.x) < .001 && Math.abs(z + origin.z - dining.z) < .001 && y > 2.8);
}
let drawLight, power;
mocks['react-native-filament'].RenderCallbackContext.useRenderCallback = callback => { drawLight = callback; };
Object.assign(manager, {
  setPosition() {}, setDirection() {}, setColor() {},
  setIntensity(_light, value) { power = value; },
});
function skylightPower(hour, weather) {
  const [roof] = skylights(dining, { ...clock, worldMs: hour * 3_600_000, weather });
  roof.type(roof.props);
  const config = lights.at(-1);
  assert.equal(config.castShadows, false);
  assert.deepEqual(config.spotLightCone, DINING_SKYLIGHT.spotLightCone);
  drawLight();
  return power;
}
const sunny = skylightPower(13, 'clear'), wet = skylightPower(13, 'rain'), moonlit = skylightPower(23, 'rain');
assert.ok(sunny > wet && wet > moonlit && moonlit > 0);
const trailLight = hour => {
  const viewport = { value: { roomWeight: 1 } };
  NativeWorldLighting({ clock: { ...clock, worldMs: hour * 3_600_000 }, active: true, origin: dining, viewport });
  return [1,.5,0,1].map(roomWeight => {
    viewport.value.roomWeight = roomWeight;
    drawLight({ timeSinceLastFrame: 1/60 });
    return power;
  });
};
const [roomLight, halfway, chase, restored] = trailLight(23);
const midday = trailLight(12);
assert.ok(roomLight < halfway && halfway < chase && chase < midday[0]*.1);
assert.equal(roomLight, restored);
assert.ok(midday.every(value => value === midday[0]));
console.log('Verified the fixed dining skylight across all camera origins, standalone previews, rain and moonlight.');

for (supported of [true, false, undefined]) {
  const view = NativeWorldLighting({ origin: dining, active: true, clock });
  const openings = view.props.children.flat().filter(n => n?.props.bay);
  const mapped = [];
  for (const n of openings) {
    n.type(n.props);
    if (lights.at(-1).castShadows) mapped.push(n.props.bay.id);
  }
  assert.deepEqual(mapped.sort(), supported
    ? ['bathroom-E', 'diningRoom-skylight', 'kitchen-S', 'livingRoom-E', 'livingRoom-S', 'office-S'] : [],
  'Each aperture uses real scene geometry, without a double shadow from the corner fill');
}

supported = true;
const mapUpdates = [];
manager.setShadowCaster = (_light, enabled) => mapUpdates.push(enabled);
const first = lights.length;
const [sky] = skylights(dining);
assert.equal(lights[first].castShadows, false, 'The apartment already has directional shadows from its windows');
const shadowViewport = { value: { x: 2000, y: 0, width: 390, height: 390, scale: 1 } };
sky.type({ ...sky.props, viewport: shadowViewport });
drawLight(); drawLight();
const initialPower = power;
shadowViewport.value.x = 0;
drawLight(); drawLight();
assert.deepEqual(mapUpdates, [false, true], 'Only change a window shadow map when its lit region crosses the viewport');
assert.equal(power, initialPower, 'Panning does not switch off the light');
delete manager.setShadowCaster;
supported = undefined;

const native = mocks['react-native-filament'];
const context = native.useFilamentContext();
const glb = fs.readFileSync('assets/3d/native/floor-weather.glb');
const data = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)));
// Inspect the shipped rain texture across the whole loop. The sill and
// outermost panes must stay dim, even when both corner windows are lit.
const rain = data.nodes.find(node => node.name === 'rain');
const surface = data.materials[data.meshes[rain.mesh].primitives[0].material];
const texture = data.textures[surface.pbrMetallicRoughness.baseColorTexture.index];
const png = data.bufferViews[data.images[texture.source].bufferView];
const start = 28 + glb.readUInt32LE(12) + png.byteOffset;
const { data: pixels, info } = await sharp(glb.subarray(start, start + png.byteLength))
  .extractChannel('alpha').raw().toBuffer({ resolveWithObject: true });
const w = info.width / 8, tileHeight = info.height / 8, h = tileHeight / 2;
let edge = 0, center = 0;
for (let i = 0; i < pixels.length; i++) {
  const u = (i % w) / w, v = (Math.floor(i / info.width) % tileHeight) / h;
  if (v >= 1) continue;
  if (u < .08 || u > .92 || v < .08) edge = Math.max(edge, pixels[i]);
  if (u > .2 && u < .8 && v > .25 && v < .7) center = Math.max(center, pixels[i]);
}
assert.ok(center > 100 && edge < center * .4, 'Rain glints fade toward the corner and sill');
const { windowGlass, windowFloorPose, glassRegion, GLASS_PROFILES } = load('@/utils/native-window-light');
// Average alpha over the loop bounds the area of the glints independently
// of the projected window size. A missing or stretched rain crop fails here.
for (const id of GLASS_PROFILES) {
  const { u, v, du, dv } = glassRegion(id);
  let total = 0, count = 0;
  for (let frame = 0; frame < 64; frame++) {
    const offset = (frame % 8) * w + Math.floor(frame / 8) * tileHeight * info.width;
    for (let y = Math.round(v * tileHeight); y < Math.round((v + dv) * tileHeight); y++) {
      for (let x = Math.round(u * w); x < Math.round((u + du) * w); x++) {
        total += pixels[offset + y * info.width + x];
        count++;
      }
    }
  }
  const coverage = total / (255 * count);
  assert.ok(coverage > .001 && coverage < .03, `Expected sparse rain on ${id}, got ${coverage}`);
}
const { FLOOR_Y } = load('@/utils/native-room-geometry');
const maskView = data.bufferViews[data.images[0].bufferView];
const maskStart = 28 + glb.readUInt32LE(12) + maskView.byteOffset;
const mask = await sharp(glb.subarray(maskStart, maskStart + maskView.byteLength))
  .extractChannel('alpha').raw().toBuffer({ resolveWithObject: true });
function opacity(id, x, y) {
  const { u, v, du, dv } = glassRegion(id);
  const { width, height } = mask.info;
  return mask.data[Math.floor((v + y * dv) * height) * width + Math.floor((u + x * du) * width)];
}
const round = 'windowRoundPorthole', wide = 'windowOakWide';
for (const x of [.15, .85]) for (const y of [.15, .85])
  assert.ok(opacity(round, x, y) < 10 && opacity(wide, x, y) > 100, 'Only the round window clips the corners');
for (const t of [.2, .5, .8])
  assert.ok(opacity(round, .5, t) > 140 && opacity(round, t, .5) > 140, 'No frame cross on the porthole');
assert.ok(opacity(wide, .5, .5) < 75 && opacity(wide, .25, .25) > 150);
assert.ok(opacity('windowArched', .15, .85) < 50 && opacity('windowArched', .15, .15) > 150);
const { WINDOW_DECORATION_IDS } = load('@/constants/window-decorations');
for (const id of [...WINDOW_DECORATION_IDS, 'bathroomBathWindow']) {
  const glass = windowGlass(id);
  assert.ok(glass.width > 0 && glass.top > glass.bottom && glass.region.v >= .5);
  const normal = { position: [1, .6, -2.3], scale: 1, heading: 0 };
  const small = windowFloorPose(normal, glass, []);
  const big = windowFloorPose({ ...normal, scale: 1.4 }, glass, []);
  assert.ok(small.position[2] > -2.3 && small.position[1] > FLOOR_Y);
  for (const axis of [0, 2]) assert.ok(Math.abs(big.scale[axis] / small.scale[axis] - 1.4) < 1e-6);
  const high = windowFloorPose({ ...normal, position: [1, 1, -2.3] }, glass, []);
  assert.ok(high.position[2] > small.position[2]);
  const side = windowFloorPose({ ...normal, heading: Math.PI / 2 }, glass, []);
  assert.ok(side.position[0] > 1 && Math.abs(side.position[2] + 2.3) < 1e-5);
}
console.log('Verified placed window silhouettes, glass size, mounting height and both wall directions.');
const entities = data.nodes.map(({ name, mesh }, id) => {
  const { material } = data.meshes[mesh].primitives[0];
  const info = data.materials[material];
  assert.ok(info.pbrMetallicRoughness.baseColorTexture.extensions.KHR_texture_transform);
  assert.equal(info.alphaMode, 'BLEND');
  return { name, id };
});
const visible = [], colors = [], offsets = [];
let translation;
native.useModel = (_, { instanceCount }) => ({ state:'loaded', asset: {
  getAssetInstances: () => Array.from({ length: instanceCount }, (_, id) => ({
    getRoot: () => ({id}), getEntities: () => entities,
  })),
} });
context.nameComponentManager = { getEntityName: e => e.name };
native.useEntityInScene = (_, e) => { if (e?.name) visible.push(e.name); };
native.useFilamentContext = () => context;
context.transformManager = {
  createIdentityMatrix: () => ({ scaling() { return this; }, rotate() { return this; }, translate: v => v }),
  setTransform: (_, position) => { translation = [...position]; },
};
context.renderableManager.getMaterialInstanceAt = () => ({
  setFloat4Parameter(_, color) { colors.push([...color]); },
  setMat3fParameter(_, matrix) { offsets.push([...matrix]); },
});
const floor = (weather, origin, reduceMotion = false, active = true, extra = {}) => NativeWorldLighting({
  clock: { ...clock, weather }, origin, active, reduceMotion, ...extra,
}).props.children.flat().find(n => n?.props.weather);
function renderProjection(node, index = 0) {
  const layer = node.type(node.props).props.children[index];
  layer.type(layer.props);
}
assert.equal(floor('rain', undefined), undefined, 'No apartment projection in shop previews');
for (const weather of ['clear','rain','snow','leaves']) {
  for (const reduce of [false,true]) {
    const n = floor(weather, dining, reduce);
    visible.length = flags.length = offsets.length = colors.length = 0;
    renderProjection(n);
    assert.deepEqual(translation, [-dining.x,0,-dining.z]);
    assert.deepEqual(visible, weather === 'clear' ? ['frame'] : ['frame',weather]);
    assert.ok(flags.every(([, , enabled]) => !enabled));
    for (let i=0;i<60;i++) drawLight({ timeSinceLastFrame: 1/60 });
    assert.equal(colors.length, visible.length, 'Constant daylight does not rewrite material colors every frame');
    assert.equal(offsets.length > 1, !reduce && weather !== 'clear');
    if (weather === 'rain' && !reduce) {
      assert.ok(offsets.length >= 14 && offsets.length <= 16);
      assert.notDeepEqual(offsets[0], offsets.at(-1));
      const noon = colors.at(-1);
      assert.ok(noon[3] > .2 && noon[3] < .4, 'Rain glints stay translucent at midday');
      n.props.daylight.value.daylight = 0;
      drawLight({ timeSinceLastFrame: 1/60 });
      assert.ok(colors.at(-1)[0] < noon[0] * .1 && colors.at(-1)[3] < noon[3] * .6);
    }
  }
}
const paused = floor('rain', dining, false, false);
renderProjection(paused);
const writes = offsets.length + colors.length;
drawLight({ timeSinceLastFrame: 1/60 });
assert.equal(offsets.length + colors.length, writes);
console.log('Verified fixed shadow sources, weather layers, motion limits, paused rendering and nighttime attenuation.');

const pane = { ...lamp(wide, 'window'), position: [0, .6, -2.3] };
const drape = { ...lamp('curtainBlueDrape','fabric'), scale: 1.35, position: [0, .4, -2.1] };
const rug = { position: [0, FLOOR_Y, 0], cos: 1, sin: 0, centerX: 0, centerZ: 0, halfX: 1, halfZ: 1, height: .14 };
const curtainProgress = { value: { fabric: 1 } }, editingObject = { value: undefined };
const withWindow = floor('rain', dining, false, true, { objects: [pane, drape], curtainProgress, editingObject, rugs: [rug] });
visible.length = colors.length = offsets.length = 0;
renderProjection(withWindow, 1);
drawLight({ timeSinceLastFrame: 1/60 });
assert.deepEqual(visible, ['glass frame', 'glass rain']);
assert.ok(translation[1] > rug.height, 'Projection reaches the top of the bedroom rug');
const [still, drops] = offsets;
assert.equal(still[2], glassRegion(wide).u);
assert.equal(still[5], glassRegion(wide).v);
assert.equal(drops[0] * 8, still[0]);
assert.equal(drops[4] * 8, still[4]);
const openRain = colors.at(-1)[3];
curtainProgress.value.fabric = 0;
drawLight({ timeSinceLastFrame: 1/60 });
assert.ok(colors.at(-1)[3] < openRain * .15);
const saved = translation;
editingObject.value = { ...pane, position: [.55, .8, -2.3], scale: 1.1 };
drawLight({ timeSinceLastFrame: 1/60 });
assert.ok(translation[0] > saved[0] && translation[2] > saved[2]);
editingObject.value = undefined;
drawLight({ timeSinceLastFrame: 1/60 });
assert.deepEqual(translation, saved);
console.log('Verified placed weather UVs, rug height, curtain dimming, live drag and cancellation.');

// Move the camera across a working pane. The window stays resident and the
// first visible frame must match a window that was on screen the whole time.
const { NativeWindowWeather } = load('@/components/pet/native/NativeWindowWeather');
const { WEATHER_PARTICLES } = load('@/utils/world-weather');
const viewport = { value: { x: 0, y: 0, width: 390, height: 420, scale: 1.4 } };
const windowObject = { ...pane, min: [-1, .6, -2.35], max: [1, 2.4, -2.2] };
const transforms = new Map();
let batches = 0;
native.useModel = () => ({ state: 'loaded', rootEntity: 'root', asset: {
  getFirstEntityByName: name => ({ name }),
} });
const particlesInScene = new Set();
const particleBatch = batch => batch.filter(e => /^(rain|snow|leaves) /.test(e.name));
let particleChanges = 0;
context.scene = {
  addEntities(batch) {
    for (const entity of particleBatch(batch)) { particlesInScene.add(entity.name); particleChanges++; }
  },
  removeEntities(batch) {
    for (const entity of particleBatch(batch)) { particlesInScene.delete(entity.name); particleChanges++; }
  },
};
context.transformManager = {
  createIdentityMatrix: () => ({ scaling() { return this; }, rotate() { return this; }, translate: v => v }),
  openLocalTransformTransaction() { batches++; }, commitLocalTransformTransaction() {},
  setTransform(entity, point) { transforms.set(entity.name, [...point]); },
};
for (const weather of ['rain', 'snow', 'leaves']) {
  const mountWindow = extra => {
    NativeWindowWeather({ object: windowObject, active: true, clock: { ...clock, weather }, ...extra });
    return drawLight;
  };
  particlesInScene.clear();
  const draw = mountWindow({ viewport }), reference = mountWindow({});
  const tick = { timeSinceLastFrame: 1 / 60 };
  viewport.value.x = 0;
  draw(tick);
  assert.equal(particlesInScene.size, WEATHER_PARTICLES[weather]);
  assert.ok([...particlesInScene].every(e => e.startsWith(weather + ' ')));
  particleChanges = 0;
  viewport.value.x = -1000;
  transforms.clear();
  batches = 0;
  for (let i = 0; i < 60; i++) draw(tick);
  assert.equal(particlesInScene.size, 0, 'Detach the pool outside the padded view');
  assert.equal(particleChanges, WEATHER_PARTICLES[weather], 'Only one departure per particle');
  assert.equal(batches, 0, 'No native particle transactions outside the camera');
  assert.equal(transforms.size, 0);
  viewport.value.x = 0;
  draw(tick);
  assert.equal(particlesInScene.size, WEATHER_PARTICLES[weather], 'Reattach in the first returning frame');
  assert.equal(transforms.size, WEATHER_PARTICLES[weather], 'Only the current weather moves');
  const returned = [...transforms];
  for (let i = 0; i < 61; i++) reference(tick);
  transforms.clear();
  reference(tick);
  assert.deepEqual(returned, [...transforms], 'Panning back preserves the particle clock');
  viewport.value.x = 1000;
  const watched = mountWindow({ viewport, watchTarget: { value: undefined } });
  watched(tick);
  transforms.clear();
  watched(tick);
  assert.ok(transforms.has('leaves 0'), 'A watched leaf keeps moving for the cat off screen');
}
// Keep the mounted pool and shared values across a weather change.
{
  const shared = [], original = mocks['react-native-worklets-core'].useSharedValue;
  let index;
  mocks['react-native-worklets-core'].useSharedValue = value => shared[index++] ??= { value };
  const weatherFrame = (weather, reduceMotion = false) => {
    index = 0;
    NativeWindowWeather({ object: windowObject, active: true, viewport, reduceMotion, clock: { ...clock, weather } });
    drawLight({ timeSinceLastFrame: 1 / 60 });
  };
  particlesInScene.clear();
  viewport.value.x = 0;
  weatherFrame('clear');
  assert.equal(particlesInScene.size, 0);
  weatherFrame('snow', true);
  assert.equal(particlesInScene.size, 12);
  weatherFrame('rain');
  assert.equal(particlesInScene.size, 36, 'Both layers remain during a crossfade');
  for (let i = 0; i < 300; i++) drawLight({ timeSinceLastFrame: 1 / 60 });
  assert.equal(particlesInScene.size, 24);
  viewport.value.x = 1000;
  weatherFrame('leaves', true);
  assert.equal(particlesInScene.size, 8, 'Reduced motion keeps the one-time pose available across pans');
  weatherFrame('clear', true);
  assert.equal(particlesInScene.size, 0);
  mocks['react-native-worklets-core'].useSharedValue = original;
}
console.log('Verified offscreen rain, leaf and snow work, camera re-entry, crossfades and cat tracking.');

// Check the shipped asset as well as the mocked Filament callback.
// Each stroke must fade separately. A flat cloud with a crisp rim looks
// like a wet spot on the floor, especially beside the white hind toes.
let dustAlpha;
{
  const file=fs.readFileSync('assets/3d/native/cat-skid-dust.glb');
  const length=file.readUInt32LE(12);
  const model=JSON.parse(file.subarray(20,20+length));
  const materials=new Set();
  for (const [layer,prefix] of ['Dust ','Scuff '].entries()) {
    for (let i=0;i<8;i++) {
      const node=model.nodes.find(n=>n.name===prefix+i);
      const id=model.meshes[node.mesh].primitives[0].material;
      assert.equal(model.materials[id].pbrMetallicRoughness.baseColorTexture.index,layer);
      materials.add(id);
    }
    const view=model.bufferViews[model.images[model.textures[layer].source].bufferView];
    const start=28+length+view.byteOffset;
    const {data,info}=await sharp(file.subarray(start,start+view.byteLength))
      .extractChannel('alpha').raw().toBuffer({resolveWithObject:true});
    const sample=x=>data[Math.floor(info.height/2)*info.width+Math.floor((1+x)*info.width/2)];
    if (layer===0) {
      dustAlpha=(u,v)=>Math.abs(u)>=1 || Math.abs(v)>=1 ? 0
        : data[Math.floor((1+v)*info.height/2)*info.width+Math.floor((1+u)*info.width/2)]/255;
      const spread=v=>{
        let width=0;
        for (let x=0;x<info.width;x++) if (dustAlpha((x+.5)/info.width*2-1,v)>.15) width++;
        return width/info.width;
      };
      let step=0;
      for (let y=0;y<info.height;y++) for (let x=1;x<info.width;x++)
        step=Math.max(step,Math.abs(data[y*info.width+x]-data[y*info.width+x-1]));
      assert.ok(step<30,'crisp rim around the smoke, alpha step '+step);
      assert.ok(spread(.45)>.1 && spread(-.4)>2*spread(.45),'smoke does not widen behind the toes');
    }
    else assert.ok(!sample(0) && sample(-.43)>200 && sample(.43)>200,'missing pair of scuffs');
  }
  assert.equal(materials.size,16);
}
// Filament shared arrays can be indexed but have no Array methods.
// Exercise the actual effect callback across overlapping contacts.
{
  const { NativeSkidDust } = load('@/components/pet/native/NativeSkidDust');
  const { clearSkidPads } = load('@/utils/native-cat-skid');
  const still = { x: 0, y: .1, z: 0, radius: .12 };
  assert.equal(clearSkidPads(still,[,,[0,.1,0]],0,0,.4,.7,.7,.7,.7),0);
  assert.deepEqual(still,{ x: 0, y: .1, z: 0, radius: .12 });
  const shared = mocks['react-native-worklets-core'], original = shared.useSharedValue;
  const previous = context.scene, attached = new Set();
  context.scene = {
    addEntities(items) { for (const e of items) attached.add(e.name); },
    removeEntities(items) { for (const e of items) attached.delete(e.name); },
  };
  shared.useSharedValue = value => ({
    get value() { return { ...value, length: value.length }; },
    set value(next) { value=next; },
  });
  const contact = { value: undefined };
  const originalManager = context.transformManager;
  const { ROOM_CAMERA_EYE, ROOM_CAMERA_TARGET, FOLLOW_PITCH, roomPitch } = load('@/utils/native-room-camera');
  const viewport={value:{chaseLift:0}};
  let wakeAxis, wakeAcross;
  const side = ROOM_CAMERA_EYE.map((v,i)=>v-ROOM_CAMERA_TARGET[i]);
  const follow = [Math.cos(FOLLOW_PITCH)*Math.SQRT1_2,Math.sin(FOLLOW_PITCH),Math.cos(FOLLOW_PITCH)*Math.SQRT1_2];
  context.transformManager = {
    createIdentityMatrix: () => new Transform(),
    setTransform(entity, transform) {
      transforms.set(entity.name, transform.translation);
      if (entity.name.startsWith('Scuff ')) {
        assert.ok(Math.abs(transform.data[1])+Math.abs(transform.data[9])<1e-6,'tilted a floor mark');
        return;
      }
      if (entity.name==='Dust 1') {
        wakeAxis=transform.data.slice(8,11);
        wakeAcross=transform.data.slice(0,3);
      }
      // The dense part of the cloud occupies the inner 80% of the
      // texture. Check its lowest edge after both stretch and spin.
      const verticalRadius = Math.hypot(transform.data[1], transform.data[9]);
      assert.ok(transform.translation[1] - .8*verticalRadius >= .08, 'floor cut through skid cloud');
      // The dust mesh is in XZ. Its transformed Y axis must face the
      // viewer through the whole spin, even at the lowest camera pitch.
      for (const eye of [side,follow]) {
        const yaw = viewport.value.sideYaw ?? 0;
        const x = eye[0]*Math.cos(yaw)+eye[2]*Math.sin(yaw);
        const z = eye[2]*Math.cos(yaw)-eye[0]*Math.sin(yaw);
        const area = (x*transform.data[4]+eye[1]*transform.data[5]+z*transform.data[6])/Math.hypot(...eye);
        assert.ok(area > .88, 'edge-on skid dust, projected fraction ' + area);
      }
    },
  };
  const catPosition={value:[0,.08,0]};
  NativeSkidDust({contact,pads:{value:[]},catPosition,viewport});
  const step = () => drawLight({ timeSinceLastFrame: 1/60 });
  step();
  assert.equal(attached.size,0);
  for (let i=0;i<4;i++) {
    contact.value = {x:i,y:.08,z:1,dx:.7,dz:-.7,power:.9,forwardX:1,forwardZ:0};
    step();
    assert.equal(contact.value,undefined);
    assert.equal(attached.size,2*Math.max(0,i-1),'no flash on the release frame');
  }
  step();
  step();
  for (let i=0;i<4;i++) {
    assert.ok(Math.abs(transforms.get('Dust '+(2*i))[0]-i)<.14);
    assert.ok(transforms.get('Dust '+(2*i+1))[0]>i+.02);
  }
  // The long axis of the wake for a +X sprint should follow its screen
  // direction all the way from side to overhead, even as the lens tilts.
  for (let i=0;i<17;i++) {
    viewport.value.chaseLift=i/16;
    step();
    const pitch=roomPitch(i/16), [x,y,z]=wakeAxis;
    const right=(x-z)*Math.SQRT1_2;
    const up=y*Math.cos(pitch)-(x+z)*Math.SQRT1_2*Math.sin(pitch);
    assert.ok(right>0 && Math.abs(up/right+Math.sin(pitch))<1e-6,'wake drifted across the paw track');
  }
  viewport.value.chaseLift=0;
  assert.equal(attached.size,8);
  for (let i=0;i<20;i++) step();
  assert.equal(attached.size,0);
  // Look back along the slide. The lowest cloud must remain translucent
  // over the hind pads, with a continuous wisp until the cat moves clear.
  catPosition.value=[0,.08,0];
  contact.value={x:0,y:.08,z:0,dx:.7,dz:.7,power:1,forwardX:.707,forwardZ:.707};
  for (let i=0;i<12;i++) step();
  const [kick,wake]=colors.slice(-2).map(c=>c[3]);
  assert.ok(kick<.08 && wake>.08 && wake<.12,'lost the wake or obscured the paws');
  catPosition.value=[2,.08,0];
  step();
  assert.ok(colors.slice(-2).every(c=>c[3]>.4),'faint smoke after clearing the cat');
  // The next contact may arrive after the previous plume started
  // dispersing. It must not brighten that cloud a second time.
  for (let i=0;i<5;i++) step();
  const fading = colors.slice(-2).map(c=>c[3]);
  assert.ok(fading.every(alpha=>alpha>0 && alpha<.07),'detached plume stayed bright after 300 ms');
  contact.value={x:2,y:.08,z:0,dx:.7,dz:-.7,power:1,forwardX:1,forwardZ:0};
  step();
  assert.ok(colors.slice(-2).every((c,i)=>c[3]<fading[i]),'new kick revived previous plume');
  // Compare identical contacts against the same floor at night and noon.
  const plumeAt = (hour, tracked = false, release = 0) => {
    const clock={worldMs:hour*3600000,realMs:Date.now(),speed:1};
    const pads={value:tracked ? [[0,0,0],[0,0,0],[0,.08,0]] : []};
    NativeSkidDust({contact,pads,catPosition,viewport,clock});
    contact.value={x:0,y:.08,z:0,paw:2,dx:.7,dz:.7,power:1,forwardX:.707,forwardZ:.707,release};
    for (let i=0;i<12;i++) step();
    return colors.at(-1);
  };
  const night=plumeAt(2), day=plumeAt(12);
  assert.ok(night[0]>.30 && night[0]<day[0]*.4 && day[0]>.9,'unlit dust glows at night');
  assert.equal(night[3],day[3],'daylight changed dust timing');
  const cool = plumeAt(2,true);
  assert.ok(cool[2] > cool[0] && cool[2] < 1.3*cool[0] && cool[2] <= .52 && cool[3] > .2,'night skid glows or reads as a blue puddle');
  const sunlit = plumeAt(12,true);
  assert.ok(cool[2]<sunlit[2]*.30 && cool[3]<sunlit[3],
    'overlapping wakes stay too bright on a dark floor');
  const underside = colors.at(-2);
  assert.ok(underside[0]>.2 && sunlit[0]-underside[0]>.45,
    'skid plume lost its grey underside on sunlit parquet');
  assert.ok(sunlit[2]>sunlit[0]+.08 && sunlit[2]<1.3*sunlit[0] && sunlit[3]>.2,'daytime smoke lost its cool edge or turned blue');
  assert.ok(plumeAt(12,true,1)[3]<.25*sunlit[3],'dense plume lingered after regaining grip');
  // At the apex the hind foot can slide back past the release
  // point. Keep the wake behind that pad, with depth in projection.
  for (const lift of [0,.5,1]) {
    viewport.value.chaseLift=lift;
    const pads={value:[[0,0,0],[0,0,0],[0,.08,0]]};
    NativeSkidDust({contact,pads,catPosition,viewport});
    const dir=Math.SQRT1_2;
    contact.value={x:0,y:.08,z:0,paw:2,dx:0,dz:1,power:1,forwardX:dir,forwardZ:-dir};
    for (let frame=0;frame<10;frame++) step();
    const [x,,z]=transforms.get('Dust 1');
    assert.ok((x-z)*dir < -.075 && colors.at(-1)[3]>.15,'puff drifted under the belly');
    const pitch=roomPitch(lift);
    const height=wakeAcross[1]*Math.cos(pitch)-(wakeAcross[0]+wakeAcross[2])*dir*Math.sin(pitch);
    const width=(wakeAxis[0]-wakeAxis[2])*dir;
    assert.ok(Math.abs(height/width)>.40,'flattened the tracked wake at the apex');
  }
  viewport.value.chaseLift=0;
  // During a tight reversal the outside pad travels across the old
  // heading. Neither the grey base nor the white wake may break away.
  for (const yaw of [-.32,0,.32]) for (const fps of [24,30,60,120]) for (const side of [-1,1]) {
    viewport.value.sideYaw=yaw;
    const pads={value:[]};
    NativeSkidDust({contact,pads,catPosition,viewport});
    const paw=side===1 ? 2 : 3;
    contact.value={x:0,y:.08,z:0,paw,dx:.7,dz:-.7,power:1,forwardX:1,forwardZ:0};
    for (let frame=1;frame<=fps*.5;frame++) {
      const t=frame/fps;
      pads.value[paw]=[.45*t,.08,side*t*1.35];
      pads.value[5-paw]=[.2,.08,-side*.22];
      drawLight({timeSinceLastFrame:1/fps});
      if (frame === Math.ceil(.08*fps))
        assert.ok(colors.at(-1)[3]>.3,'tracked wake appeared after the slipping stride');
      if (t<.12 || t>.2) continue;
      for (let i=0;i<2;i++) {
        const [x,y,z]=transforms.get('Dust '+i);
        if (i===1 && t>=.15) {
          assert.ok(.45*t-x>.115, 'wake covered white toes at reversal');
          assert.ok(Math.abs(z-side*t*1.35)<.028, 'wake swept sideways across the pads');
        }
        assert.ok(Math.hypot(x-.45*t,z-side*t*1.35)<.18,'cloud separated from sliding paw');
        assert.ok(y-.08<.06, 'side-view smoke rose above the lower leg');
        assert.ok(colors.at(i-2)[3]>.1,'missing smoke at the pad');
      }
    }
  }
  viewport.value.sideYaw=0;
  // A fast exit carries the loaded paw clear of the previous puff.
  // Neither layer may remain visible as an isolated spot on the floor.
  const leaving = {value:[]};
  NativeSkidDust({contact,pads:leaving,catPosition,viewport});
  contact.value={x:0,y:.08,z:0,paw:2,dx:0,dz:1,power:1,forwardX:1,forwardZ:0};
  for (let frame=1; frame<=12; frame++) {
    leaving.value[2]=[0,.08,-2.35*frame/60];
    step();
  }
  assert.ok(colors.slice(-2).every(c=>c[3]===0),'detached kick stayed visible');
  // The foot can also leave in the opposite direction on a retrace.
  // Correcting the wake direction must not pull a spent kick along.
  const reverse = {value:[]};
  NativeSkidDust({contact,pads:reverse,catPosition,viewport});
  contact.value={x:0,y:.08,z:0,paw:2,dx:0,dz:1,power:1,forwardX:1,forwardZ:0};
  for (let frame=1; frame<=12; frame++) {
    reverse.value[2]=[-2*frame/60,.08,0];
    step();
  }
  assert.ok(colors.slice(-2).every(c=>c[3]===0),'reversal carried a detached plume');
  // Looking across a tight turn, a plume following a raised hind foot
  // can show up above the back. Keep the emission on the floor.
  const lifted = { value: [[0,0,0],[0,0,0],[0,.08,0]] };
  catPosition.value=[0,.08,0];
  NativeSkidDust({contact,pads:lifted,catPosition,viewport});
  contact.value={x:0,y:.08,z:0,paw:2,dx:0,dz:1,power:1,forwardX:1,forwardZ:0};
  step();
  assert.ok(colors.slice(-2).every(c=>c[3]===0),'flash on first tracked contact');
  for (let frame=1;frame<9;frame++) step();
  assert.ok(colors.at(-2)[3]>.25 && colors.at(-2)[3]<.5,'missing or opaque rim over the rear pad');
  assert.ok(colors.at(-1)[3]>.1);
  lifted.value[2][1]+=.12;
  step();
  assert.ok(colors.slice(-2).every(c=>c[3]===0),'kick followed the airborne foot');
  // The handoff to the render callback is one-shot. Deposited streaks
  // stay in apartment space even as the lens and the cat move away.
  for (const fps of [20,30,60,120]) {
    const track={value:undefined};
    attached.clear();
    viewport.value.sideYaw=0;
    catPosition.value=[0,.068,0];
    NativeSkidDust({contact,track,pads:lifted,catPosition,viewport});
    const tick = () => drawLight({timeSinceLastFrame:1/fps});
    for (let frame=0;frame<fps;frame++) {
      const t=frame/fps;
      track.value=[Math.cos(3*t),.068,Math.sin(3*t)];
      tick();
      assert.equal(track.value,undefined);
      assert.ok(attached.size<=8);
    }
    assert.ok(attached.size>=4,'lost the arc at '+fps+' Hz');
    const before=new Map([...attached].map(n=>[n,transforms.get(n)]));
    const opacity=colors.at(-1)[3];
    catPosition.value=[4,.068,3];
    viewport.value.sideYaw=.32;
    tick();
    for (const [name,point] of before) {
      assert.equal(transforms.get(name),point,'camera moved a deposited scuff');
      assert.ok(Math.abs(point[1]-.074)<1e-6 && Math.abs(Math.hypot(point[0],point[2])-1)<.01);
    }
    assert.ok(colors.at(-1)[3]<=opacity);
    for(let i=0;i<fps*.36;i++) tick();
    assert.equal(attached.size,0,'mark outlived its fade');
    for (const x of [0,0,2,2]) {
      track.value=[x,.068,0];
      tick();
    }
    assert.equal(attached.size,0,'bridged a pause or a discontinuity');
    if (fps===30) {
      track.value=[2.15,.068,0];
      tick();
      tick();
      track.value=[2.36,.068,0];
      tick();
      assert.equal(attached.size,2,'a single extended stride broke the arc');
      for (let i=0;i<3;i++) tick();
      track.value=[2.5,.068,0];
      tick();
      assert.equal(attached.size,2,'joined separate skids after a pause');
      for (let i=0;i<12;i++) tick();
      // The centre of each straight scuff is halfway between its ends.
      // Reconstruct the turn from those centres without inspecting state.
      for (const [x,z] of [[0,0],[.20,0],[.36,.10]]) {
        track.value=[x,.068,z];
        tick();
      }
      assert.equal(attached.size,3,'left a sharp corner between two paw samples');
      let x=0, z=0, angle=0;
      for (const id of attached) {
        const [cx,,cz]=transforms.get(id);
        const heading=Math.atan2(cz-z,cx-x);
        assert.ok(Math.abs(heading-angle)<.36,'visible kink in the scuff');
        angle=heading;
        x=2*cx-x;
        z=2*cz-z;
      }
      assert.ok(Math.abs(Math.hypot(x-.36,z-.10)-.04)<1e-6 && x>.32,'lost the toe contact');
    }
  }
  // Repeat the hind stride of the posed cat in a held turn, measured in
  // check-apartment-trail-traffic eight at 60 Hz: side, fore and height
  // from the root. Look up the shipped smoke under both rear toes.
  {
    const outside=[[.22,-.07,.10],[.25,-.15,.10],[.26,-.22,.10],[.30,-.21,.12],[.28,-.23,.12],[.26,-.29,.13],
      [.25,-.33,.14],[.26,-.29,.14],[.28,-.17,.13],[.28,-.02,.12],[.22,-.01,.12]];
    const inside=[[.04,-.15,.11],[.03,-.21,.10],[.02,-.25,.11],[.03,-.32,.12],[.02,-.32,.13],[.03,-.25,.12],
      [.04,-.15,.12],[.05,-.07,.12],[.04,-.02,.12],[.04,-.02,.11],[.04,-.07,.11]];
    const materials=context.renderableManager.getMaterialInstanceAt, tints=new Map(), matrices=new Map();
    context.renderableManager.getMaterialInstanceAt=entity=>({setFloat4Parameter(_,color){tints.set(entity.name,[...color]);}});
    context.transformManager={createIdentityMatrix:()=>new Transform(),
      setTransform(entity,transform){matrices.set(entity.name,transform.data);}};
    const toes=[[0,0]];
    for (const radius of [.028,.055]) for (let k=0;k<8;k++)
      toes.push([radius*Math.cos(k*Math.PI/4),radius*Math.sin(k*Math.PI/4)]);
    let worst=0, visibleArea=0, frames=0;
    for (const hour of [12,2]) for (const lift of [0,.35,1]) for (const turn of [-1,1]) for (const fps of [30,60,120]) {
      const view={value:{chaseLift:lift}}, pads={value:[]}, hit={value:undefined}, cat={value:[0,.068,0]};
      const clock={worldMs:hour*3600000,realMs:Date.now(),speed:1};
      attached.clear();
      NativeSkidDust({contact:hit,pads,catPosition:cat,viewport:view,clock});
      const pitch=roomPitch(lift), sin=Math.sin(pitch), cos=Math.cos(pitch);
      const show=p=>[(p[0]-p[2])*Math.SQRT1_2,p[1]*cos-(p[0]+p[2])*Math.SQRT1_2*sin];
      const smokeAt=(x,y)=>{
        let clear=1;
        for (const name of attached) {
          const m=matrices.get(name), c=show(m.slice(12,15)), a=show(m.slice(0,3)), b=show(m.slice(8,11));
          const det=a[0]*b[1]-a[1]*b[0], dx=x-c[0], dy=y-c[1];
          if (Math.abs(det)<1e-9) continue;
          clear*=1-Math.min(1,tints.get(name)[3]*dustAlpha((dx*b[1]-dy*b[0])/det,(a[0]*dy-a[1]*dx)/det));
        }
        return 1-clear;
      };
      const cycle=11/60;
      let kicks=0, peak=0, readable=0;
      for (let frame=0;frame<=5*cycle*fps;frame++) {
        const t=frame/fps, heading=turn*3.1*t, s=Math.sin(heading), c=Math.cos(heading);
        cat.value=[turn*2.5/3.1*(1-c),.068,2.5/3.1*s];
        const at=(t/cycle%1)*11, i=Math.min(10,Math.floor(at)), f=at-i;
        // The outside hip is on the side facing away from the turn.
        const paw=poses=>{
          const [x,z,y]=poses[i].map((v,k)=>v+f*(poses[(i+1)%11][k]-v));
          return [cat.value[0]-turn*x*c+z*s,y,cat.value[2]+turn*x*s+z*c];
        };
        const lead=turn>0 ? 3 : 2;
        pads.value=[,,];
        pads.value[lead]=paw(outside);
        pads.value[5-lead]=paw(inside);
        if (t>=kicks*cycle-1e-9) {
          const [x,y,z]=pads.value[lead], side=.72*turn;
          hit.value={x,y,z,paw:lead,power:.9,release:0,dx:side*c-.7*s,dz:-side*s-.7*c,forwardX:s,forwardZ:c};
          kicks++;
        }
        drawLight({timeSinceLastFrame:1/fps});
        for (const pad of pads.value.slice(2)) {
          const [x,y]=show(pad);
          peak=Math.max(peak,toes.reduce((sum,[dx,dy])=>sum+smokeAt(x+dx,y+dy),0)/toes.length);
        }
        // Count the visible smoke in the half metre behind the loaded pad.
        let area=0;
        for (let back=.06;back<.56;back+=.03) for (let over=-.18;over<=.18;over+=.03) {
          const [x,y,z]=pads.value[lead];
          if (smokeAt(...show([x-back*s+over*c,y,z-back*c-over*s]))>.15) area+=.0009;
        }
        visibleArea+=area;
        frames++;
        if (area>.012) readable++;
      }
      worst=Math.max(worst,peak);
      const label=[hour+':00','lift',lift,'turn',turn,fps,'Hz'].join(' ');
      assert.ok(peak<.10,'smoke covered a hind paw in a held turn, '+label+': '+peak.toFixed(3));
      assert.ok(readable>.25*5*cycle*fps,'no readable plume behind the paw, '+label+': '+readable);
      if (hour===2) {
        const wake=tints.get('Dust 1');
        assert.ok(wake[2]>wake[0] && wake[2]<1.3*wake[0],'night smoke turned into a blue puddle');
      }
    }
    // A small dense core passes the peak-opacity check but disappears
    // beside the skid marks. Measure the footprint across the full turn.
    assert.ok(visibleArea/frames>.027,'thin plume behind the loaded paw');
    console.log('Held turn, peak smoke over a hind paw / mean visible area (m²)',worst.toFixed(3),(visibleArea/frames).toFixed(4));
    context.renderableManager.getMaterialInstanceAt=materials;
  }
  shared.useSharedValue=original;
  context.transformManager=originalManager;
  context.scene=previous;
  console.log('Verified the skid clouds clear the floor and face both cameras through the full spin.');
}

// Opening a cabinet while it is off camera must not put its contents back
// in the scene until the whole model re-enters. A wide shot also hides trim.
{
  const { drawInterior, drawDetail, fridgeContents, storageContents, fineDetail } = load('@/utils/native-furniture-detail');
  const live = new Set([1, 2, 3]);
  const changes = [];
  const scene = {
    addEntities(items) { for (const id of items) { changes.push(id); live.add(id); } },
    removeEntities(items) { for (const id of items) { changes.push(-id); live.delete(id); } },
  };
  const detail = { visible: { value: true }, inside: [2], fine: [3], open: { value: false }, hidden: { value: 0 } };
  drawDetail(scene, detail, false, false);
  drawDetail(scene, detail, false, false);
  drawInterior(scene, detail, true);
  drawDetail(scene, detail, true, false);
  drawInterior(scene, detail, false);
  assert.deepEqual(changes, [-2, 2, -3, -2]);
  assert.deepEqual([...live], [1]);
  detail.visible.value = false;
  live.clear();
  drawInterior(scene, detail, true);
  assert.equal(live.size, 0);
  detail.visible.value = true;
  for (const id of [1, 2, 3]) live.add(id);
  drawDetail(scene, detail, true, true);
  assert.deepEqual([...live], [1, 2]);
  drawDetail(scene, detail, false, false);
  assert.deepEqual([...live], [1, 2, 3]);
  assert.ok(fridgeContents('Fridge door rack') && !fridgeContents('Fridge door handle'));
  assert.ok(storageContents('Drawer tray floor.001') && !storageContents('Storage inner side'));
  assert.ok(fineDetail('Leaf vein 3-1-1') && !fineDetail('Leaf blade 3'));
}

{
  const { actorInView, windowShadowBounds, effectInView, effectBounds } = load('@/utils/native-room-camera');
  const view = { x: 0, y: 0, width: 390, height: 390, scale: 1.08 };
  const sky = windowShadowBounds(0, 3.8, 0, .11, -.988, .11);
  const oldBox = effectBounds({ min: [-2.7, 0, -2.7], max: [2.7, 3.8, 2.7] });
  assert.ok(sky.left > oldBox.left && sky.right < oldBox.right);
  assert.ok(effectInView(sky, view));
  assert.ok(actorInView([0, .068, 0], 2.1, view));
  assert.ok(actorInView([0, .068, 0], 2.1, { ...view, y: 310 }), 'Keep a partially visible head');
  assert.ok(!actorInView([0, .068, 0], 2.1, { ...view, x: 490 }));
  assert.ok(actorInView([0, .068, 0], 2.1, { ...view, x: 490, width: 0 }), 'Wait for layout');
}

{
  const { zoomApartmentFrame, zoomApartmentPoint } = load('@/utils/native-room-camera');
  const base = { x: -94, y: 38, scale: 1.08 };
  assert.equal(zoomApartmentFrame(base), base);
  for (const scale of [1, 1.5, 2, 3]) {
    const manual = { x: 41, y: -67, scale };
    const camera = zoomApartmentFrame(base, manual);
    assert.equal(camera.scale, base.scale * scale);
    // The projected detail and the UI hit target must land on the same pixel.
    for (const [x, y] of [[37, -23], [84, 11], [90, -44]]) {
      const touch = zoomApartmentPoint(180 + base.x + base.scale * x, 203 + base.y + base.scale * y, 360, 406, manual);
      assert.ok(Math.abs(180 + camera.x + camera.scale * x - touch.x) < 1e-6);
      assert.ok(Math.abs(203 + camera.y + camera.scale * y - touch.y) < 1e-6);
    }
  }
}

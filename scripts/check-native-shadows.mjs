import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import sharp from 'sharp';
import ts from 'typescript';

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

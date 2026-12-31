/** Check the real stage tree and camera styles without mounting native views. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const states = [];
const sharedValues = [];
let stateIndex = 0, sharedIndex = 0, stageZoom = 1, camera;
const React = {
  createElement: (type, props, ...children) => ({ type, props: { ...props, children } }),
  memo: component => component,
  useMemo: fn => fn(), useCallback: fn => fn, useEffect: () => {},
  useLayoutEffect: fn => fn(),
  useRef: current => ({ current }),
  useState: initial => {
    const index = stateIndex++;
    if (!(index in states)) states[index] = initial?.width === 0 && initial?.height === 0 ? { width: 320, height: 320 } : initial;
    return [states[index], next => { states[index] = typeof next === 'function' ? next(states[index]) : next; }];
  },
};
const shared = () => ({ get: () => 0, set() {} });
const mocks = {
  '@/constants/cat-skins': { resolveCatSkinId: () => 'orange', CAT_FACES: { orange: 1 } },
  '@/hooks/use-world-period': { useWorldPeriod: () => undefined },
  'react-native-worklets-core': { useSharedValue: value => ({ value }) },
  '@/utils/room-item-placement': { createRoomPlacementResolver: () => ({}), createRoomPlacementResolverCache: () => () => ({}) },
  '@/utils/room-support': { roomSupportGroup: () => [] },
  "@/constants/room-commands": { ROOM_COMMANDS: [], getRoomCommands: () => [] },
  "@/lib/graphics-mode": { useGraphicsMode: () => "3d" },
  '@/utils/native-room-world': { buildNativeRoomWorld: () => ({ width: 320, height: 320, objects: [], home: [0,0,0] }) },
  '@/utils/apartment-world': { apartmentOffset: () => [0,0,0], translated: p => p },
  '@/utils/room-activities': { buildRoomActivity: () => null },
  '@/hooks/use-room-activity': { useRoomActivity: () => ({ activity: null, blockedActivity: null, clearBlockedActivity() {}, scale: shared(), facing: shared(), objectX: shared(), objectY: shared(), objectRotation: shared(), returnHome() {}, startActivity() {} }) },
  react: React,
  'react-i18next': { useTranslation: () => ({ t: key => key }) },
  'react-native': {
    View: 'View', Image: 'Image', Text: 'Text', Pressable: 'Pressable',
    StyleSheet: { create: styles => styles, absoluteFill: {} },
    PanResponder: { create: handlers => ({ panHandlers: handlers }) },
  },
  'react-native-reanimated': {
    default: { View: 'AnimatedView' },
    useReducedMotion: () => false,
    withTiming: target => target, Easing: { linear: t => t },
    useAnimatedStyle: read => ({ read }),
    useDerivedValue: read => ({ get: read }),
    useSharedValue: initial => {
      const index = sharedIndex++;
      if (!sharedValues[index]) {
        let value = initial;
        sharedValues[index] = { get: () => value, set: next => { value = next; } };
      }
      return sharedValues[index];
    },
  },
  '@/utils/scale': { moderateScale: value => value },
  '@/utils/pet-care': { clampStat: value => value, canFeedForEffect: () => false },
  '@/utils/room-layer-order': { normalizeRoomLayerOrder: () => [], ROOM_PET_LAYER_Z_INDEX: 1 },
  '@/utils/room-depth': { getRoomDepthZIndex: y => y, getRoomObjectDepthAnchor: () => .38, isRoomBackgroundDecoration: () => false },
  '@/constants/game': { GameColors: {} },
  '@/constants/cat-toys': { getToyDisplaySize: () => 30 },
  '@/constants/cat-beds': { getEquippedBedScale: () => 1, getBedDisplaySize: () => 120, getCatBedSource: () => undefined },
};
mocks['@/hooks/use-room-camera'] = { useRoomCamera: () => (camera = {
  x: mocks['react-native-reanimated'].useSharedValue(0),
  y: mocks['react-native-reanimated'].useSharedValue(0),
  scale: mocks['react-native-reanimated'].useSharedValue(stageZoom),
  zoom: stageZoom, reset() {}, gesture: 'room-gesture',
}) };
mocks['react-native-gesture-handler'] = { GestureDetector: 'GestureDetector' };
const roomScale = { exports: {} };
vm.runInNewContext(ts.transpileModule(fs.readFileSync('constants/room-scale.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText, { module: roomScale, exports: roomScale.exports });
mocks['@/constants/room-scale'] = roomScale.exports;
function loadStage(file) {
  const module = { exports: {} };
  const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.React },
  }).outputText;
  vm.runInNewContext(source, {
    module, exports: module.exports, React,
    require: id => mocks[id] ?? new Proxy({}, { get: (_, name) => name }),
  });
  return module.exports;
}
for (const part of ['room.ts', 'editor.ts', 'cat.tsx']) {
  mocks['@/hooks/use-stage-' + part.split('.')[0]] = loadStage('hooks/use-stage-' + part);
}
const { PetStage } = loadStage('components/pet/PetStage.tsx');
const flatten = (node, ancestors = []) => !node?.props ? [] : [
  { node, ancestors },
  ...node.props.children.flat().flatMap(child => flatten(child, [...ancestors, node])),
];
const style = input => Object.assign({}, ...[input].flat(Infinity).filter(Boolean).map(value => value.read ? value.read() : value));
const offset = { x: -.4, y: .6 };
function render(zoom, speechMessage = 'Hello!', options = {}) {
  stateIndex = 0; sharedIndex = 0; stageZoom = zoom;
  return flatten(PetStage({
    name: 'Cat', petType: 'cat', compact: true, roomPetOffset: offset,
    stats: { level: 1, hunger: 90, happiness: 90 }, wisdom: 90, playback: {}, speechMessage, ...options,
  }));
}

for (const zoom of [1, 1.73, 2.36, 3]) {
  const nodes = render(zoom);
  const bubbles = nodes.filter(({ node }) => node.type === 'PetSpeechBubble');
  assert.equal(bubbles.length, 1, 'Every zoom must use one speech bubble');
  const { ancestors } = bubbles[0];
  const petEntry = nodes.find(({ node }) => node.type === 'DraggableRoomPet');
  const pet = petEntry.node;
  assert.equal(pet.props.initialOffset, offset, 'Cat must retain its saved placement');
  const bubble = ancestors.at(-1);
  bubble.props.onLayout({ nativeEvent: { layout: { height: 40 } } });
  assert.equal(style(bubble.props.style).opacity, 1);
  assert.equal(bubble.props.pointerEvents, 'none', 'Speech must not intercept scene pans');
  assert.ok(!ancestors.some(node => node.props.onPanResponderMove),
    'Speech text must render outside the scaled scene to stay sharp');
  const artwork = petEntry.ancestors.find(node => style(node.props.style).transform?.some(transform => 'scale' in transform));
  assert.ok(artwork && !ancestors.includes(artwork), 'Speech is outside the scaled artwork');
  pet.props.onPositionChange({ x: -40, y: 60 });
  for (const scale of [1, 1.25, 1.75, 2, 2.5, 3]) {
    camera.x.set(0); camera.y.set(0); camera.scale.set(scale);
    const initial = style(bubble.props.style).transform;
    assert.ok(initial.every(transform => !('scale' in transform)),
      'Bubble text must stay at native screen size throughout animated zoom');
    assert.ok(initial.every(transform => Number.isFinite(Object.values(transform)[0])));
    pet.props.onPositionChange({ x: -15, y: 50 });
    const dragged = style(bubble.props.style).transform;
    assert.equal(dragged[0].translateX - initial[0].translateX, 25 * scale,
      'The tail must follow live cat movement through the current camera scale');
    assert.equal(dragged[1].translateY - initial[1].translateY, -10 * scale);
    pet.props.onPositionChange({ x: -40, y: 60 });
  }
  if (zoom > 1) {
    const beforePan = style(bubble.props.style).transform;
    camera.x.set(camera.x.get() + 45);
    camera.y.set(camera.y.get() - 60);
    const afterPan = style(bubble.props.style).transform;
    assert.equal(afterPan[0].translateX - beforePan[0].translateX, 45,
      'Speech and cat must move by the same screen distance during panning');
    assert.equal(afterPan[1].translateY - beforePan[1].translateY, -60);
  }
}
assert.equal(render(3, null).filter(({ node }) => node.type === 'PetSpeechBubble').length, 0);
// Both lines have their own measured height and follow the camera. A cat
// crossing the exchange should not cut off the second speaker.
mocks['@/utils/native-room-world'].projectWorld = ([x,,y]) => ({x,y});
const sendLine = render(1).find(({node}) => node.type === 'NativeRoomScene').node.props.onHouseholdLine;
sendLine({key:'morningA.mia',point:[0,1.8,0]});
const talking = render(1);
const dialogue = talking.find(({node}) => node.type === 'PetSpeechBubble' && node.props.centered);
const message = talking.find(({node}) => node.type === 'PetSpeechBubble' && !node.props.centered);
const reply = dialogue.ancestors.at(-1), catBubble = message.ancestors.at(-1);
const moveCat = talking.find(({node}) => node.type === 'DraggableRoomPet').node.props.onPositionChange;
assert.equal(dialogue.node.props.message,'home.conversation.morningA.mia');
reply.props.onLayout({nativeEvent:{layout:{height:60}}});
catBubble.props.onLayout({nativeEvent:{layout:{height:36}}});
camera.x.set(0); camera.y.set(0); camera.scale.set(1);
moveCat({x:0,y:0});
assert.equal(style(reply.props.style).opacity,1);
assert.equal(style(catBubble.props.style).opacity,0);
moveCat({x:0,y:135});
assert.equal(style(catBubble.props.style).opacity,1);
camera.y.set(-200);
assert.equal(style(reply.props.style).opacity,0);
assert.equal(style(catBubble.props.style).opacity,1);
sendLine(undefined);
// Only an invitation can start a puzzle. The anchored target moves
// with the speaker and yields immediately to care and cat feedback.
let plays = 0;
const offer = { puzzleInvite: { clock: { value: { remaining: 0, count: 0 } }, play: () => plays++ } };
const findOffer = nodes => nodes.find(({ node }) => node.props.testID === 'household-puzzle');
camera.y.set(0);
const inviteLine = { key: 'puzzle0.mia', point: [0, 1.8, 0], puzzle: true };
sendLine(inviteLine);
const prompt = findOffer(render(1, null, offer));
assert.equal(prompt.node.props.accessibilityRole, 'button');
assert.equal(prompt.node.props.accessibilityLabel, 'home.conversation.puzzle0.mia');
assert.equal(plays, 0);
const promptBox = prompt.ancestors.at(-1);
const startX = style(promptBox.props.style).transform[0].translateX;
sendLine({ ...inviteLine, point: [25, 1.8, 0] });
assert.equal(style(promptBox.props.style).transform[0].translateX, startX + 25);
prompt.node.props.onPress();
assert.equal(plays, 1);
assert.ok(!findOffer(render(1, 'Hello!', offer)));
assert.ok(!findOffer(render(1, null, { ...offer, roomActivityBlocked: true })));
assert.ok(!findOffer(render(1, null, { ...offer, roomVisible: false })));
assert.ok(!findOffer(render(1, null)));
sendLine(undefined);
assert.ok(!findOffer(render(1, null, offer)));
delete mocks['@/utils/native-room-world'].projectWorld;
// Exercise the draggable's live-position callback on layout and movement.
const draggableModule = { exports: {} };
mocks['@/components/pet/RoomActionMenu'] = { RoomActionMenu: 'RoomActionMenu' };
const draggableSource = ts.transpileModule(fs.readFileSync('components/pet/DraggableRoomPet.tsx', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.React },
}).outputText;
vm.runInNewContext(draggableSource, {
  module: draggableModule, exports: draggableModule.exports, React,
  require: id => { assert.ok(id in mocks, id); return mocks[id]; },
});
states.splice(0, states.length);
sharedValues.splice(0, sharedValues.length);
function renderPet(props) {
  const node = draggableModule.exports.DraggableRoomPet(props);
  return node.type(node.props);
}
let reportedPosition;
function renderDraggable() {
  stateIndex = 0; sharedIndex = 0;
  return flatten(renderPet({
    children: null, petSize: 120, initialOffset: offset,
    onPositionChange: position => { reportedPosition = position; },
  }));
}
renderDraggable()[0].node.props.onLayout({ nativeEvent: { layout: { width: 320, height: 320 } } });
const dragTarget = renderDraggable().find(({ node }) => node.props.onPanResponderMove).node;
assert.equal(reportedPosition.x, -40);
assert.equal(reportedPosition.y, 60);
dragTarget.props.onPanResponderGrant();
dragTarget.props.onPanResponderMove(null, { dx: 25, dy: -10 });
renderDraggable();
assert.equal(reportedPosition.x, -15, 'Live cat coordinates must be reported before drag release');
assert.equal(reportedPosition.y, 50);
console.log('Verified cat-attached speech at fractional zoom, live cat movement, panning and native text size during zoom.');

for (const [allowDrag, interactive] of [[true, true], [false, true], [true, false]]) {
  stateIndex = 0; sharedIndex = 0;
  const menuItem = flatten(renderPet({
    children: null, petSize: 120, allowDrag, interactive,
    menuActions: [{ label: 'Remove', icon: 'delete-outline', onPress() {} }],
  }));
  const menu = menuItem.find(({ node }) => node.type === 'RoomActionMenu')?.node;
  assert.equal(Boolean(menu), !allowDrag, 'Editable objects must be plain drag targets without a native menu competing for touches');
  const menuDragTarget = menuItem.find(({ node }) => node.props.onPanResponderMove)?.node;
  const menuLabel = menu?.props.children[0];
  if (menuLabel) {
    assert.equal(menuDragTarget,undefined,'Native menu buttons have no JS drag responder delaying their taps');
    assert.equal(menuLabel.props.pointerEvents,'none','The label passes touches to its native menu button');
    assert.equal(menuLabel.props.onPanResponderMove,undefined);
  }
  for (const target of [menuDragTarget].filter(Boolean)) {
    assert.equal(target.props.onStartShouldSetPanResponder(), allowDrag && interactive,
      'Editable menu labels must receive drag events from touch start; locked items must not');
    assert.equal(target.props.onMoveShouldSetPanResponderCapture(null, { dx: 2, dy: 1 }), false);
    assert.equal(target.props.onMoveShouldSetPanResponderCapture(null, { dx: 25, dy: -10 }), allowDrag && interactive,
      'Only editable, interactive room items may capture a drag past the movement threshold');
    assert.equal(target.props.onMoveShouldSetPanResponder(null, { dx: 25, dy: -10 }), allowDrag && interactive);
  }
}
// A small touch selects an item; a real drag saves its position without a tap.
stateIndex = 0; sharedIndex = 0;
let taps = 0, dragStarts = 0, saves = 0;
const dragItem = flatten(renderPet({
  children: null, petSize: 120, allowDrag: true,
  onPetTap: () => taps++, onDragStart: () => dragStarts++, onOffsetChange: () => saves++,
  menuActions: [{ label: 'Remove', icon: 'delete-outline', onPress() {} }],
}));
const plainTarget = dragItem.find(({ node }) => node.props.onPanResponderMove).node;
plainTarget.props.onPanResponderGrant();
plainTarget.props.onPanResponderMove(null, { dx: 2, dy: 1 });
plainTarget.props.onPanResponderRelease({ nativeEvent: { locationX: 60, locationY: 60 } });
assert.equal(taps, 1); assert.equal(dragStarts, 0); assert.equal(saves, 0);
plainTarget.props.onPanResponderGrant();
plainTarget.props.onPanResponderMove(null, { dx: 25, dy: -10 });
plainTarget.props.onPanResponderMove(null, { dx: 35, dy: -20 });
plainTarget.props.onPanResponderRelease({ nativeEvent: { locationX: 60, locationY: 60 } });
assert.equal(taps, 1, 'A drag must never trigger the tap action');
assert.equal(dragStarts, 1, 'Select the dragged object once when the movement threshold is crossed');
assert.equal(saves, 1, 'Save the final drag position once');
console.log('Verified editable objects bypass native menu gestures, small touches select, and real drags save without tapping.');

// A release or accessibility move must not snap an accepted drag inside an obstacle.
states.length=0;sharedValues.length=0;
let acceptedSave;
function renderBlockedDrag() {
  stateIndex=0;sharedIndex=0;
  return flatten(renderPet({children:null,petSize:120,initialOffset:{x:0,y:0},snapToGrid:true,
    onDragPositionChange:point=>({x:Math.min(16,point.x),y:point.y}),onOffsetChange:offset=>{acceptedSave=offset;}}));
}
renderBlockedDrag()[0].node.props.onLayout({nativeEvent:{layout:{width:320,height:320}}});
const blockedDrag=renderBlockedDrag().find(({node})=>node.props.onPanResponderMove).node;
blockedDrag.props.onPanResponderGrant();blockedDrag.props.onPanResponderMove(null,{dx:18,dy:0});blockedDrag.props.onPanResponderRelease();
assert.equal(acceptedSave.x,.16,'Grid snapping cannot override the accepted collision boundary');
blockedDrag.props.onAccessibilityAction({nativeEvent:{actionName:'moveRight'}});
assert.equal(acceptedSave.x,.16,'Accessibility movement uses the same collision boundary');
console.log('Verified final drag saves, grid snapping and accessibility movement respect accepted collision positions.');

for (const constrainToRoom of [false,true]) {
  states.length=0;sharedValues.length=0;
  let saved;
  function renderCurtainDrag() {
    stateIndex=0;sharedIndex=0;
    return flatten(renderPet({children:null,petSize:120,constrainToRoom,
      initialOffset:{x:0,y:0},onOffsetChange:offset=>{saved=offset;}}));
  }
  renderCurtainDrag()[0].node.props.onLayout({nativeEvent:{layout:{width:320,height:320}}});
  const target=renderCurtainDrag().find(({node})=>node.props.onPanResponderMove).node;
  target.props.onPanResponderGrant();
  target.props.onPanResponderMove(null,{dx:220,dy:-260});
  target.props.onPanResponderRelease();
  assert.equal(saved.x,constrainToRoom?1:2.2,'Free curtain drags can extend beyond the square sprite limit');
  assert.equal(saved.y,constrainToRoom?-1:-2.6);
  target.props.onAccessibilityAction({nativeEvent:{actionName:'moveUp'}});
  assert.equal(saved.y,constrainToRoom?-1:-2.72,'Accessible curtain movement uses the same free placement');
}
console.log('Verified free curtain gestures and accessible movement while other item drag bounds remain intact.');

for (const zoom of [1, 1.73, 2.6, 3]) {
  states.length = 0; sharedValues.length = 0;
  let live, saved;
  const zoomedDraggable = () => {
    stateIndex = 0; sharedIndex = 0;
    return flatten(renderPet({ children: null, petSize: 48,
      dragScale: zoom, initialOffset: { x: .2, y: .3 },
      onDragPositionChange: point => { live = point; }, onOffsetChange: offset => { saved = offset; } }));
  };
  zoomedDraggable()[0].node.props.onLayout({ nativeEvent: { layout: { width: 320, height: 400 } } });
  const target = zoomedDraggable().find(({ node }) => node.props.onPanResponderMove).node;
  target.props.onPanResponderGrant();
  target.props.onPanResponderMove(null, { dx: 36 * zoom, dy: -24 * zoom });
  assert.ok(Math.abs(live.x - (.2 * 136 + 36)) < 1e-8, 'The ball follows the finger by the same screen distance at fractional zoom');
  assert.ok(Math.abs(live.y - (.3 * 176 - 24)) < 1e-8);
  target.props.onPanResponderRelease();
  assert.ok(Math.abs(saved.x - live.x / 136) < 1e-8);
  assert.ok(Math.abs(saved.y - live.y / 176) < 1e-8, 'A zoomed drag saves unscaled room coordinates');
}
console.log('Verified actual drag callbacks at 1×, fractional zoom and 3× save the correct room placement.');

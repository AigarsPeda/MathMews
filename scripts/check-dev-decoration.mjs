import assert from 'node:assert/strict';
import { createGameLoader } from './game-loader.mjs';

const load = createGameLoader();
const { bounds, fits, parts, MIN, MAX } = load('@/scripts/native/room-decoration/furniture');
const { initial, edit, kitchen, preview } = load('@/scripts/native/room-decoration/editor');
const { startSlide, slidePose } = load('@/utils/room-furniture-slide');
const { frame, home, overhead, project, floor, pick, dragTarget, reveal, zoomCamera } = load('@/scripts/native/room-decoration/camera');
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} ≠ ${b}`);
const valid = items => assert.ok(items.every(item => fits(item, items)), 'No overlaps or overhangs');
const item = kind => kitchen.find(piece => piece.kind === kind);
const oven = item('oven'), sink = item('sink'), table = item('table');
const selected = edit(initial, { type: 'select', id: oven.id });
const drop = target => edit(selected, { type: 'drop', preview: preview(kitchen, oven, target) });
valid(kitchen);
for (const other of kitchen.filter(piece => ['counter', 'sink'].includes(piece.kind))) {
  const swapped = drop(other);
  valid(swapped.items);
  const moved = swapped.items.find(piece => piece.id === oven.id);
  assert.equal(moved.kind, 'oven');
  assert.equal(moved.x, other.x);
  assert.equal(moved.turn, other.turn);
  assert.equal(swapped.items.find(piece => piece.id === other.id).x, oven.x);
  assert.equal(edit(swapped, { type: 'undo' }).items, kitchen, 'One undo reverses both moves');
}
const movedOven = drop(table);
assert.notEqual(movedOven.items[6], table, 'Kitchen units can move loose furniture out of their way');
valid(movedOven.items);
assert.equal(edit(movedOven, { type: 'undo' }).items, kitchen);
const snap = preview(kitchen, oven, { x: oven.x - .1, z: sink.z + .16 });
assert.equal(snap.blocked, false);
close(snap.item.x, oven.x);
close(snap.item.z, sink.z);
const atWall = preview([oven], oven, { x: -12, z: 0 });
close(atWall.item.x - bounds(oven).dx, MIN);

function row(items, ids, axis = 'x') {
  const line = ids.map(id => items.find(i => i.id === id));
  const cross = axis === 'x' ? 'z' : 'x';
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i];
    assert.equal(a.turn, b.turn);
    close(a[cross], b[cross]);
    close(a[axis] + bounds(a)['d' + axis], b[axis] - bounds(b)['d' + axis]);
  }
}
function reflow(items, moving, target, action) {
  const before = JSON.stringify(items);
  const move = preview(items, moving, target);
  assert.equal(move.action, action);
  assert.equal(move.blocked, false);
  valid(move.items);
  const placed = edit({ items, selected: moving.id, history: [] }, { type: 'drop', preview: move });
  assert.equal(placed.items, move.items, 'Preview and release use the same poses');
  assert.deepEqual(placed.items.map(i => [i.id, i.kind]), items.map(i => [i.id, i.kind]));
  assert.equal(edit(placed, { type: 'undo' }).items, items, 'Undo restores all adjusted modules');
  assert.equal(JSON.stringify(items), before, 'Dragging leaves the original layout intact');
  return placed.items;
}

// The right chair passes over the table to the left chair in a single drag.
// Only the target may yield, even while the held footprint straddles both.
const leftChair = kitchen[7], rightChair = kitchen[8];
const chairState = edit(initial, { type: 'select', id: rightChair.id });
const dragChair = (x, z, last) => preview(chairState.items, rightChair, { x, z }, rightChair.turn, last?.push);
const touch = dragChair(1.1, table.z);
const over = dragChair(table.x, table.z, touch);
assert.equal(over.action, 'push');
assert.equal(over.push.contact, table.id);
assert.notEqual(over.items[6].z, table.z);
assert.equal(over.items[7], leftChair);
assert.equal(over.item.x, table.x);
assert.equal(over.item.z, table.z);
valid(over.items);
const across = dragChair(table.x - .04, table.z, over);
assert.deepEqual(across.items[6], over.items[6], 'The table stays on one side while crossing its center');
let last = over;
const targets = [];
for (const [from, to] of [[table, leftChair], [leftChair, table]]) {
  for (let frame = 1; frame <= 100; frame++) {
    last = dragChair(from.x + (to.x - from.x) * frame / 100, table.z, last);
    assert.equal(last.action, 'push');
    assert.equal(last.items[8], last.item);
    const target = last.push.contact;
    if (targets.at(-1) !== target) targets.push(target);
    for (const [i, piece] of kitchen.entries()) {
      if (piece !== rightChair && piece.id !== target) assert.equal(last.items[i], piece);
    }
    valid(last.items);
  }
  assert.equal(last.push.contact, to.id);
  close(last.item.x, to.x);
}
assert.deepEqual(targets, [table.id, leftChair.id, table.id]);
const onChair = dragChair(leftChair.x, leftChair.z, over);
assert.equal(onChair.items[6], table);
assert.notDeepEqual(onChair.items[7], leftChair);
const seam = dragChair(-.17, table.z, across);
const handoff = dragChair(-.20, table.z, seam);
assert.equal(seam.push.contact, table.id, 'A small change at the seam does not change the target');
assert.equal(handoff.push.contact, leftChair.id);
assert.equal(handoff.push.snapped, true);
assert.equal(handoff.items[6], table);
assert.equal(handoff.items[7].x, leftChair.x, 'The chair steps out of the way of a horizontal drag');
assert.notEqual(handoff.items[7].z, leftChair.z);
assert.equal(dragChair(-.16, table.z, handoff).push.contact, leftChair.id);
valid(handoff.items);
const placedOnChair = edit(chairState, { type: 'drop', preview: onChair });
assert.equal(placedOnChair.items, onChair.items);
assert.equal(edit(placedOnChair, { type: 'undo' }).items, kitchen);
const pastBoth = dragChair(leftChair.x - .55, leftChair.z, onChair);
assert.equal(pastBoth.items[6], table);
assert.equal(pastBoth.items[7], leftChair);
const away = dragChair(table.x, 1.65, across);
assert.equal(away.items[6], table);
assert.equal(away.items[7], leftChair);
assert.equal(chairState.items, kitchen);
assert.equal(chairState.history.length, 0);
const elsewhere = edit(chairState, { type: 'drop', preview: away });
assert.equal(elsewhere.items[6], table, 'Dropping elsewhere does not keep a temporary shift');
assert.equal(elsewhere.items[7], leftChair);
const returned = dragChair(rightChair.x, rightChair.z, over);
assert.equal(edit(chairState, { type: 'drop', preview: returned }).history.length, 0);
const confirmed = edit(chairState, { type: 'drop', preview: over });
assert.equal(confirmed.items, over.items);
assert.equal(confirmed.history.length, 1);
assert.equal(edit(confirmed, { type: 'undo' }).items, kitchen);
const slideOut = startSlide(table, over.items[6], 'push');
const during = slidePose(slideOut, slideOut.duration / 2);
const slideHome = startSlide(during, table, 'shift');
close(slidePose(slideHome, 0).z, during.z);
assert.equal(slidePose(slideHome, slideHome.duration), table);
for (const kind of Object.keys(parts)) {
  const obstacle = { ...table, kind };
  reflow([rightChair, obstacle], rightChair, obstacle, 'push');
  reflow([rightChair, obstacle], obstacle, rightChair, 'push');
}
const wallTable = { ...table, x: MIN + bounds(table).dx };
const againstWall = reflow([rightChair, wallTable], rightChair, wallTable, 'push');
assert.ok(againstWall[1].x >= wallTable.x, 'A wall forces an alternative direction');
const packed = Array.from({ length: 16 }, (_, i) => ({
  ...table, id: i + 30, x: MIN + .57 + i % 4 * 1.14, z: MIN + .57 + Math.floor(i / 4) * 1.14,
}));
packed[0] = { ...rightChair, x: packed[0].x, z: packed[0].z };
valid(packed);
const blocked = preview(packed, packed[0], packed[10]);
assert.equal(blocked.blocked, true);
assert.ok(blocked.items.slice(1).every((part, i) => part === packed[i + 1]));
const refused = edit({ ...chairState, items: packed }, { type: 'drop', preview: blocked });
assert.equal(refused.items, packed);
assert.equal(refused.history.length, 0);

const fridge = item('fridge'), cabinet = item('counter');
const swapped = reflow(kitchen, fridge, cabinet, 'swap');
row(swapped, [4, 2, 3, 1]);
// Check the actual poses used for an unequal-width swap during a drag.
const shift = startSlide(sink, swapped[1]);
assert.equal(startSlide(sink, sink), undefined, 'Stationary modules do not animate');
for (const fps of [30, 60, 120]) {
  let last = sink.x;
  for (let frame = 0; frame <= Math.ceil(fps * shift.duration); frame++) {
    const pose = slidePose(shift, frame / fps);
    assert.ok(pose.x <= last && pose.x >= swapped[1].x);
    close(pose.z, sink.z);
    last = pose.x;
  }
  close(last, swapped[1].x);
}
const exchange = startSlide(cabinet, swapped[0]);
const halfway = slidePose(exchange, exchange.duration / 2);
close(halfway.x, (cabinet.x + swapped[0].x) / 2);
assert.ok(halfway.z > cabinet.z + 2 * bounds(cabinet).dz, 'The returning cabinet passes in front of its neighbors');
const reverseSlide = startSlide(halfway, cabinet);
close(slidePose(reverseSlide, 0).x, halfway.x);
close(slidePose(reverseSlide, 0).z, halfway.z);
assert.equal(slidePose(reverseSlide, reverseSlide.duration), cabinet, 'Cancellation returns to the exact original pose');
const turn = startSlide({ ...cabinet, turn: 3 }, cabinet);
close(slidePose(turn, turn.duration / 2).turn, 3.5);
close(swapped[0].x + bounds(cabinet).dx, fridge.x + bounds(fridge).dx);
close(swapped[1].x, sink.x - .36);
for (const fixed of kitchen.slice(4)) assert.equal(swapped[fixed.id - 1], fixed);
row(reflow(kitchen, cabinet, fridge, 'swap'), [4, 2, 3, 1]);
const corner = reflow(kitchen, fridge, kitchen[5], 'swap');
row(corner, [1, 2, 3, 6]);
row(corner, [5, 4], 'z');
const around = startSlide(kitchen[5], corner[5]);
const back = startSlide(corner[5], kitchen[5]);
const mid = slidePose(around, around.duration / 2);
assert.ok(mid.x > (kitchen[5].x + corner[5].x) / 2 && mid.z > (kitchen[5].z + corner[5].z) / 2,
  'A sliding module turns through the open side of the kitchen');
for (let i = 0; i <= 20; i++) {
  const forward = slidePose(around, around.duration * i / 20);
  const reverse = slidePose(back, back.duration * (20 - i) / 20);
  close(forward.x, reverse.x);
  close(forward.z, reverse.z);
  close(forward.turn, reverse.turn);
}
close(corner[4].z - bounds(corner[4]).dz, corner[0].z + bounds(corner[0]).dz);
row(reflow(kitchen, fridge, { x: cabinet.x + bounds(cabinet).dx, z: sink.z }, 'insert'), [1, 4, 2, 3]);
row(reflow(kitchen, fridge, { x: kitchen[4].x, z: kitchen[4].z + bounds(kitchen[4]).dz }, 'insert'), [5, 4, 6], 'z');
row(reflow(kitchen, sink, { x: .5, z: 1.8 }, undefined), [1, 3, 4]);
row(edit({ ...initial, selected: sink.id }, { type: 'remove' }).items, [1, 3, 4]);

// An undersized gap against a wall needs the entire chain on the other side to slide.
const extra = { ...fridge, x: 0, z: 1.5 };
const chain = [cabinet, sink, oven].map((piece, i) => ({ ...piece, x: MIN + .552 + i * 1.104 + (i ? .2 : 0), z: 0 }));
const expanded = reflow([...chain, extra], extra, { x: MIN + 1.204, z: 0 }, 'insert');
row(expanded, [1, 4, 2, 3]);
close(expanded[0].x, chain[0].x);
close(expanded[2].x, chain[2].x + .544);
// The game's 4.8075-wide floor just fits two fridges and three counters.
const tight = [...kitchen, { ...extra, id: 20 }];
row(reflow(tight, tight.at(-1), { x: cabinet.x + bounds(cabinet).dx, z: sink.z }, 'insert'), [1, 20, 2, 3, 4]);
const full = [...kitchen, { ...extra, kind: 'counter', id: 20 }];
const noRoom = preview(full, full.at(-1), { x: cabinet.x + bounds(cabinet).dx, z: sink.z });
assert.equal(noRoom.blocked, true);
assert.equal(edit({ ...initial, items: full, selected: 20 }, { type: 'drop', preview: noRoom }).items, full);
assert.ok(expanded.every(i => i.x + bounds(i).dx <= MAX + .001));
const wider = { ...extra, id: 21, kind: 'counter' };
const elbow = reflow([...kitchen, wider], wider, fridge, 'swap');
row(elbow, [1, 2, 3, 21]);
row(elbow, [5, 6], 'z');
close(elbow[4].z - bounds(elbow[4]).dz, elbow[0].z + bounds(elbow[0]).dz);
close(elbow[3].x, wider.x);
close(elbow[3].z, wider.z);
const mirrored = [...chain, extra].map(i => ({ ...i, x: MIN + MAX - i.x, turn: 2 }));
const reverse = reflow(mirrored, mirrored[3], { x: MAX - 1.204, z: 0 }, 'insert');
row(reverse, [3, 2, 4, 1]);
close(reverse[0].x + bounds(reverse[0]).dx, MAX);

for (const kind of Object.keys(parts)) {
  const added = edit(initial, { type: 'add', kind });
  assert.equal(added.items.length, kitchen.length + 1);
  const rotated = edit(added, { type: 'rotate' });
  assert.equal(rotated.items.at(-1).turn, 1, kind);
  const copied = edit(rotated, { type: 'copy' });
  assert.equal(copied.items.length, kitchen.length + 2);
  valid(copied.items);
  const removed = edit(copied, { type: 'remove' });
  assert.deepEqual(removed.items, rotated.items);
  assert.equal(edit(removed, { type: 'reset' }).items, kitchen);
}

const size = { width: 390, height: 450 };
const view = frame(size, home);
const aim = dragTarget(kitchen, view, fridge, project(view, fridge.x, fridge.z, 1.5), project(view, cabinet.x, cabinet.z, bounds(cabinet).h));
row(reflow(kitchen, fridge, aim, 'swap'), [4, 2, 3, 1]);
const added = edit(initial, { type: 'add', kind: 'counter' }).items.at(-1);
assert.equal(reveal(home, size, added), home, 'Do not disturb a view that already fits the addition');
const panned = reveal({ ...home, zoom: 3 }, size, added);
const center = project(frame(size, panned), added.x, added.z, bounds(added).h / 2);
assert.equal(panned.zoom, 3);
close(center.x, size.width / 2);
close(center.y, size.height / 2);
const from = { x: 120, y: 200, distance: 80 }, to = { x: 150, y: 170, distance: 175 };
const zoom = zoomCamera(home, size, from, to);
const anchor = floor(frame(size, home), from), after = floor(frame(size, zoom), to);
close(anchor.x, after.x);
close(anchor.z, after.z);
for (const camera of [home, overhead, zoom, { ...home, yaw: -2.7, pitch: .38 }]) {
  const f = frame(size, camera);
  for (const piece of kitchen) {
    const base = floor(f, project(f, piece.x, piece.z));
    close(base.x, piece.x);
    close(base.z, piece.z);
    const top = project(f, piece.x, piece.z, bounds(piece).h);
    assert.equal(pick([piece], f, top), piece);
    if (camera === overhead) assert.equal(pick(kitchen, f, top), piece);
  }
}
assert.equal(pick(kitchen, frame(size, home), project(frame(size, home), oven.x, oven.z, .5)), oven);
console.log('Verified single furniture targets, return on drag-through, module swaps, sliding, undo, collisions, shelf actions, camera and picking.');

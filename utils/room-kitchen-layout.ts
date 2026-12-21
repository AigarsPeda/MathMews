import { bounds, fits, MAX, MIN, type Item, type Position } from '@/utils/room-floor-layout';

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
const width = (item: Item) => item.width;
const axisOf = (item: Item) => item.turn % 2 ? 'z' : 'x';
const across = (item: Item) => item.turn % 2 ? 'x' : 'z';
const seam = .06;
type Run = {
  anchor: Item; axis: keyof Position; cross: keyof Position;
  members: Item[]; order: Item[]; start: number; end: number;
};

// A run is a contiguous line of units with their fronts facing the same way.
// A deliberate drop in a narrow gap may join the two runs on either side.
function runAt(items: Item[], anchor: Item, bridge?: { at: number; width: number }): Run {
  const axis = axisOf(anchor), cross = across(anchor);
  const line = items.filter(item => item.modular && item.turn === anchor.turn
    && Math.abs(item[cross] - anchor[cross]) < .04).sort((a, b) => a[axis] - b[axis]);
  function joined(left: Item, right: Item) {
    const end = left[axis] + width(left) / 2, start = right[axis] - width(right) / 2;
    return start - end < seam || (bridge && end <= bridge.at && bridge.at <= start && start - end <= bridge.width + seam);
  }
  let first = line.findIndex(item => item.id === anchor.id), last = first;
  while (first > 0 && joined(line[first - 1], line[first])) first--;
  while (last + 1 < line.length && joined(line[last], line[last + 1])) last++;
  const members = line.slice(first, last + 1);
  return { anchor, axis, cross, members, order: [...members],
    start: line[first][axis] - width(line[first]) / 2, end: line[last][axis] + width(line[last]) / 2 };
}

function place(run: Run, obstacles: Item[]) {
  const { axis, cross, anchor, start, end, order } = run;
  const length = order.reduce((sum, item) => sum + width(item), 0);
  const depth = anchor.depth;
  let low = MIN, high = MAX;
  // Constrain the row to its original side of each obstacle. Never push a table
  // or jump to a different free part of the room to satisfy a drag.
  for (const obstacle of obstacles) {
    const { dx, dz } = bounds(obstacle);
    const radius = axis === 'x' ? dx : dz;
    if (Math.abs(obstacle[cross] - anchor[cross]) >= depth / 2 + (cross === 'x' ? dx : dz) - .001) continue;
    if (obstacle[axis] < (start + end) / 2) low = Math.max(low, obstacle[axis] + radius);
    else high = Math.min(high, obstacle[axis] - radius);
  }
  if (length > high - low + .001) return;

  // Preserve a wall or corner contact. For an island keep unchanged modules
  // as close as possible to their original positions.
  let offset = 0, sum = 0, count = 0;
  for (const item of order) {
    if (run.members.includes(item)) {
      sum += item[axis] - offset - width(item) / 2;
      count++;
    }
    offset += width(item);
  }
  let origin = count ? sum / count : (start + end - length) / 2;
  if (Math.abs(end - start - length) < .001 || Math.abs(start - low) < seam) origin = start;
  else if (Math.abs(end - high) < seam) origin = end - length;
  let cursor = clamp(origin, low, high - length);
  // When the longer arm needs the inside corner, fill it all the way to the wall.
  if (cursor < start - .001 && Math.abs(start - low - depth) < .001) cursor = low;
  if (cursor + length > end + .001 && Math.abs(high - end - depth) < .001) cursor = high - length;
  return order.map(item => {
    const center = cursor + width(item) / 2;
    cursor += width(item);
    if (item.turn === anchor.turn && Math.abs(item[axis] - center) < .0001 && item[cross] === anchor[cross]) return item;
    return { ...item, [axis]: center, [cross]: anchor[cross], turn: anchor.turn };
  });
}

// Solve both arms before exposing a preview. The exact same poses are committed
// on release, so a failed placement or a cancelled drag cannot leave a partial edit.
function layout(items: Item[], runs: Run[]) {
  const fixed = items.filter(item => !runs.some(run => run.order.includes(item)));
  const [a, b] = runs;
  const attempt = (order: Run[], obstacles: Item[], reserve = false) => {
    const changed: Item[] = [];
    for (const run of order) {
      const reserved = reserve && run === order[0] ? order[1].members : [];
      const pieces = place(run, obstacles.concat(changed, reserved));
      if (!pieces) return;
      changed.push(...pieces);
    }
    const result = items.map(item => changed.find(piece => piece.id === item.id) ?? item);
    if (changed.every(piece => fits(piece, result))) return result;
  };
  const direct = b ? attempt([a, b], fixed, true) ?? attempt([b, a], fixed, true)
    ?? attempt([a, b], fixed) ?? attempt([b, a], fixed) : attempt([a], fixed);
  if (direct) return direct;

  // A new unit brought in from the floor can need the corner too. Only slide
  // a perpendicular arm if it actually touches the growing end of this run.
  for (const run of runs) {
    if (run.order.reduce((n, item) => n + width(item), 0) <= run.end - run.start + .001) continue;
    for (const neighbor of fixed) {
      if (!neighbor.modular || axisOf(neighbor) === run.axis) continue;
      const edge = neighbor[run.axis], radius = neighbor.depth / 2;
      if (Math.min(Math.abs(edge + radius - run.start), Math.abs(edge - radius - run.end)) > seam) continue;
      if (Math.abs(neighbor[run.cross] - run.anchor[run.cross]) >= width(neighbor) / 2 + radius) continue;
      const arm = runAt(fixed, neighbor);
      const result = attempt([...runs, arm], fixed.filter(item => !arm.members.includes(item)));
      if (result) return result;
    }
  }
}

export function closeGap(items: Item[], original: Item, next: Item[]) {
  if (!original.modular) return next;
  const run = runAt(items, original);
  const index = run.members.indexOf(original);
  if (index <= 0 || index === run.members.length - 1) return next;
  run.order.splice(index, 1);
  return layout(next, [run]) ?? next;
}

function destination(items: Item[], moving: Item, point: Position) {
  let nearest: Item | undefined, distance = Infinity;
  for (const other of items) {
    if (other.id === moving.id || !other.modular) continue;
    const axis = axisOf(other), cross = across(other);
    const side = Math.abs(point[axis] - other[axis]) - width(other) / 2;
    const front = Math.abs(point[cross] - other[cross]);
    if (front > .35 || side > width(moving) / 2 + .18) continue;
    const score = Math.hypot(Math.max(0, side), front);
    if (score < distance) {
      nearest = other;
      distance = score;
    }
  }
  return nearest;
}

export function rearrange(items: Item[], original: Item, target: Position) {
  const other = destination(items, original, target);
  if (!other) return;
  const axis = axisOf(other), delta = target[axis] - other[axis];
  const swap = Math.abs(delta) < width(other) * .28;
  const to = runAt(items, other, swap ? undefined : { at: target[axis], width: width(original) });
  const from = to.members.includes(original) ? to : runAt(items, original);
  const source = from.order.indexOf(original);
  if (swap) {
    to.order[to.order.indexOf(other)] = original;
    from.order[source] = other;
  } else {
    from.order.splice(source, 1);
    to.order.splice(to.order.indexOf(other) + (delta > 0 ? 1 : 0), 0, original);
  }
  const runs = from === to || !from.order.length ? [to] : [to, from];
  const result = layout(items, runs);
  if (!result) return;
  const item = result.find(piece => piece.id === original.id)!;
  const changed = result.some((piece, i) => piece !== items[i]);
  return { item, items: result, blocked: false, action: changed ? (swap ? 'swap' : 'insert') : undefined } as const;
}

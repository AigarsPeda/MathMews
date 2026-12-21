// Footprints are in room coordinates. IDs identify instances within one layout.
export const MIN = -2.3075, MAX = 2.5;
export type Position = { x: number; z: number };
export type Item = Position & {
  id: number; turn: number; width: number; depth: number; modular: boolean;
};

export function bounds(item: Item) {
  return item.turn % 2 ? { dx: item.depth / 2, dz: item.width / 2 }
    : { dx: item.width / 2, dz: item.depth / 2 };
}

export function insideRoom(item: Item) {
  const { dx, dz } = bounds(item);
  return item.x - dx >= MIN - .001 && item.x + dx <= MAX + .001
    && item.z - dz >= MIN - .001 && item.z + dz <= MAX + .001;
}

export function overlaps(item: Item, other: Item) {
  if (item.id === other.id) return false;
  const a = bounds(item), b = bounds(other);
  return Math.abs(item.x - other.x) < a.dx + b.dx - .001 && Math.abs(item.z - other.z) < a.dz + b.dz - .001;
}

export function fits(item: Item, items: Item[]) {
  return insideRoom(item) && !items.some(other => overlaps(item, other));
}

type Direction = { axis: keyof Position; sign: 1 | -1 };
export type Push = Direction & { contact: number; snapped: boolean };
const directions: Direction[] = [
  { axis: 'z', sign: -1 }, { axis: 'z', sign: 1 }, { axis: 'x', sign: -1 }, { axis: 'x', sign: 1 },
];

function radius(item: Item, axis: keyof Position) {
  const size = bounds(item);
  return axis === 'x' ? size.dx : size.dz;
}

// At a seam the held footprint can cover two pieces. Aim at the deeper
// overlap, with a small margin so a shaky finger doesn't toggle the target.
function focus(held: Item, contacts: Item[], previous?: Push) {
  const { dx, dz } = bounds(held);
  let best = contacts[0], score = -Infinity;
  for (const piece of contacts) {
    const size = bounds(piece);
    const depth = Math.min(dx + size.dx - Math.abs(held.x - piece.x), dz + size.dz - Math.abs(held.z - piece.z));
    const weight = depth + (previous?.contact === piece.id ? .025 : 0);
    if (weight > score) { best = piece; score = weight; }
  }
  return best;
}

// Snap the held piece to the edge of a stationary neighbor at a narrow seam.
// Keep the finger within the footprint and use the exact same pose on drop.
function snapAtEdge(held: Item, fixed: Item[]) {
  if (fits(held, fixed)) return held;
  let best: Item | undefined, distance = Infinity;
  for (const other of fixed) {
    if (!overlaps(held, other)) continue;
    for (const { axis, sign } of directions) {
      const half = radius(held, axis);
      const edge = other[axis] + sign * (half + radius(other, axis));
      const delta = Math.abs(edge - held[axis]);
      if (delta > half || delta >= distance) continue;
      const candidate = { ...held, [axis]: edge };
      if (fits(candidate, fixed)) { best = candidate; distance = delta; }
    }
  }
  return best;
}

// Only the focused piece can yield. Stop at the first obstacle on each side,
// even if a position beyond it would be free.
function clearance(piece: Item, fixed: Item[], { axis, sign }: Direction) {
  const cross = axis === 'x' ? 'z' : 'x';
  let space = sign > 0 ? MAX - piece[axis] : piece[axis] - MIN;
  for (const other of fixed) {
    const ahead = sign * (other[axis] - piece[axis]);
    if (ahead <= 0 || Math.abs(piece[cross] - other[cross]) >= radius(piece, cross) + radius(other, cross) - .001) continue;
    space = Math.min(space, ahead - radius(other, axis));
  }
  return space - radius(piece, axis);
}

export function makeRoom(items: Item[], source: Item, held: Item, previous?: Push) {
  const contacts = items.filter(piece => overlaps(held, piece));
  // Kitchen modules keep their own swap and insertion rules.
  if (!contacts.length || (held.modular && contacts.some(piece => piece.modular))) return;
  const target = focus(held, contacts, previous);
  const fixed = items.filter(piece => piece !== target && piece.id !== held.id);
  const item = snapAtEdge(held, fixed);
  if (!item || !overlaps(item, target)) return;

  const approach = Math.hypot(target.x - source.x, target.z - source.z) || 1;
  let best: { moved: Item; push: Push; cost: number } | undefined;
  for (const direction of directions) {
    const { axis, sign } = direction;
    const space = clearance(target, fixed, direction);
    const separation = radius(item, axis) + radius(target, axis);
    const distance = separation + sign * (item[axis] - target[axis]);
    if (distance > space + .001) continue;
    const moved = { ...target, [axis]: target[axis] + sign * distance };
    const push = { axis, sign, contact: target.id, snapped: item !== held };
    if (previous?.contact === target.id && previous.axis === axis && previous.sign === sign) {
      best = { moved, push, cost: 0 };
      break;
    }
    // Prefer a sidestep with room for the center of the held piece. A piece
    // pushed straight ahead would have to pass through the finger on return.
    const along = sign * (target[axis] - source[axis]) / approach;
    const cost = distance + (space < separation ? separation : 0)
      + separation * Math.abs(along) * (along < 0 ? 1 : .4);
    if (!best || cost < best.cost - .025) best = { moved, push, cost };
  }
  if (!best) return;
  const { moved, push } = best;
  return { item, push, items: items.map(piece => piece.id === item.id ? item : piece === target ? moved : piece) };
}

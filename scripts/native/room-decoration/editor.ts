import { bounds, fits, floorPiece, MAX, MIN, modular, parts, type Item, type Kind, type Position } from '@/scripts/native/room-decoration/furniture';
import { closeGap as closeFloorGap, rearrange } from '@/utils/room-kitchen-layout';
import { makeRoom, type Item as FloorPiece, type Push } from '@/utils/room-floor-layout';

const unit = parts.counter, SCALE = unit.scale;
const back = MIN + unit.depth * SCALE / 2;
const step = unit.width * SCALE;
const start = MIN + unit.depth * SCALE + step / 2;
export const kitchen: Item[] = [
  { id: 1, kind: 'counter', x: start, z: back, turn: 0 },
  { id: 2, kind: 'sink', x: start + step, z: back, turn: 0 },
  { id: 3, kind: 'oven', x: start + step * 2, z: back, turn: 0 },
  { id: 4, kind: 'fridge', x: start + 2.5 * step + .62 * SCALE, z: back, turn: 0 },
  { id: 5, kind: 'counter', x: back, z: MIN + step / 2, turn: 1 },
  { id: 6, kind: 'counter', x: back, z: MIN + 1.5 * step, turn: 1 },
  { id: 7, kind: 'table', x: .45, z: .56, turn: 0 },
  { id: 8, kind: 'chair', x: -.42, z: .56, turn: 1 },
  { id: 9, kind: 'chair', x: 1.32, z: .56, turn: 3 },
  { id: 10, kind: 'plant', x: -1.78, z: 1.79, turn: 0 },
];

function wall(value: number, radius: number) {
  if (value < MIN + radius + .12) return MIN + radius;
  if (value > MAX - radius - .12) return MAX - radius;
  return value;
}

function poses(items: Item[], layout: FloorPiece[]) {
  return items.map((item, index) => {
    const { x, z, turn } = layout[index];
    return x === item.x && z === item.z && turn === item.turn ? item : { ...item, x, z, turn };
  });
}
function closeGap(items: Item[], source: Item, next: Item[]) {
  const floor = items.map(floorPiece);
  const updated = next.map(item => floor[items.indexOf(item)] ?? floorPiece(item));
  return poses(next, closeFloorGap(floor, floor[items.indexOf(source)], updated));
}

export type Preview = { item: Item; items: Item[]; action?: 'swap' | 'insert' | 'push'; push?: Push; blocked: boolean };
export function preview(items: Item[], original: Item, target: Position, turn = original.turn, previous?: Push): Preview {
  const index = items.findIndex(piece => piece.id === original.id);
  const source = items[index];
  if (!source) return { item: original, items, blocked: true };
  const { dx, dz } = bounds({ ...source, turn });
  const item = { ...source, x: wall(target.x, dx), z: wall(target.z, dz), turn };
  const drag = modular(item.kind) && turn === source.turn;
  if (drag) {
    const floor = items.map(floorPiece);
    const plan = rearrange(floor, floor[index], target);
    if (plan) {
      const next = poses(items, plan.items);
      return { item: next[index], items: next, blocked: false, action: plan.action };
    }
  }
  if (item.x === source.x && item.z === source.z && item.turn === source.turn) return { item: source, items, blocked: false };
  const blocked = !fits(item, items);
  if (blocked && turn === source.turn) {
    const plan = makeRoom(items.map(floorPiece), floorPiece(source), floorPiece(item), previous);
    if (plan) {
      const next = poses(items, plan.items);
      const adjusted = drag ? closeGap(items, source, next) : next;
      return { item: adjusted[index], items: adjusted, action: 'push', push: plan.push, blocked: false };
    }
  }
  const next = items.map(old => old.id === item.id ? item : old);
  return { item, blocked, items: drag && !blocked ? closeGap(items, source, next) : next };
}

export function findSpace(items: Item[], kind: Kind, source?: Item) {
  const next = { id: Math.max(0, ...items.map(item => item.id)) + 1, kind, turn: source?.turn ?? 0, x: 0, z: 0 };
  const { dx, dz } = bounds(next);
  // Start additions in the clear foreground instead of hiding them behind the table.
  const center = source ?? { x: .45, z: 1.85 };
  let best: Item | undefined, distance = Infinity;
  for (let x = MIN + dx; x <= MAX - dx; x += .12) {
    for (let z = MIN + dz; z <= MAX - dz; z += .12) {
      const d = Math.hypot(x - center.x, z - center.z);
      if (d >= distance) continue;
      const candidate = { ...next, x, z };
      if (fits(candidate, items)) {
        best = candidate;
        distance = d;
      }
    }
  }
  return best;
}

type Layout = { items: Item[]; selected?: number };
export type Editor = Layout & { history: Layout[]; error?: 'blocked' | 'full' };
export const initial: Editor = { items: kitchen, history: [] };
export type Action = { type: 'add'; kind: Kind } | { type: 'select'; id?: number }
  | { type: 'drop'; preview: Preview } | { type: 'undo' | 'reset' | 'rotate' | 'copy' | 'remove' };

export function edit(state: Editor, action: Action): Editor {
  const { items, selected, history } = state;
  const current = items.find(item => item.id === selected);
  const commit = (next: Item[], id?: number) => ({
    items: next, selected: id, history: [...history.slice(-39), { items, selected }],
  });
  switch (action.type) {
    case 'select': return { items, history, selected: action.id };
    case 'undo': return history.length ? { ...history[history.length - 1], history: history.slice(0, -1) } : state;
    case 'reset': return items === kitchen ? initial : commit(kitchen);
    case 'add':
    case 'copy': {
      const kind = action.type === 'add' ? action.kind : current?.kind;
      if (!kind) return state;
      const item = findSpace(items, kind, action.type === 'copy' ? current : undefined);
      return item ? commit([...items, item], item.id) : { ...state, error: 'full' };
    }
    case 'remove': return current ? commit(closeGap(items, current, items.filter(item => item !== current))) : state;
    case 'rotate':
    case 'drop': {
      if (!current) return state;
      const move = action.type === 'drop' ? action.preview : preview(items, current, current, (current.turn + 1) % 4);
      const { item } = move;
      if (item.id !== current.id) return state;
      if (move.blocked) return { ...state, error: 'blocked' };
      if (move.items.every((piece, i) => piece === items[i])) return { items, selected, history };
      return commit(move.items, item.id);
    }
  }
}

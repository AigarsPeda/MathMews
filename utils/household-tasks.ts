import type { HomeRoomId } from '@/constants/home-rooms';
import type { Person } from '@/utils/household-day';
import type { SeatActivity } from '@/utils/household-combinations';
import type { Floor } from '@/utils/household';
import type { NightStations } from '@/utils/household-bedtime';
import type { Item, Schedule } from '@/utils/household-routine';
import type { Vec3 } from '@/utils/native-room-geometry';

export type SoloAction =
  | SeatActivity['action']
  | 'lie'
  | 'sleep'
  | 'cook'
  | 'tree'
  | 'play'
  | 'look'
  | 'jump'
  | 'stretch'
  | 'workout'
  | 'wave'
  | 'sweep'
  | 'dust'
  | 'wipe'
  | 'water'
  | 'bath'
  | 'brush'
  | 'sketch'
  | 'phone'
  | 'view'
  | 'window'
  | 'mirror'
  | 'time'
  | 'fireplace'
  | 'listen'
  | 'read'
  | 'book'
  | 'rest'
  | 'work'
  | 'coffee'
  | 'drink';
// Places with room for company. Everyone is sent there on their own and
// leaves space for the others. Breakfast and conversations invite both.
export type PlaceChoice = { action: 'dine' } | { action: 'watch'; sofaId: string; screenId: string };
type PairChoice = { action: 'talk' } | { action: 'breakfast' };
export type SharedChoice = PlaceChoice | PairChoice;
export type HouseholdTask = {
  room: HomeRoomId;
  targetId?: string;
  catSeat?: Vec3; // Cushion promised to the cat, which may still be on its way.
} & ({ person: Person; action: SoloAction } | ({ person: Person } & PlaceChoice) | ({ person: 'both' } & PairChoice));

// The piece of furniture a resident is asked to sit on.
export function seatId(task: HouseholdTask) {
  if (task.action === 'watch') return task.sofaId;
  return task.action === 'rest' || task.action === 'book' ? task.targetId : undefined;
}

export const taskTools: Partial<Record<HouseholdTask['action'], Item>> = {
  sweep: 'Broom',
  water: 'Can',
  sketch: 'Sketchpad',
  phone: 'Phone',
  read: 'Book',
  cook: 'Bowl',
  book: 'Book',
  readingNook: 'Book',
  work: 'Laptop',
  coffee: 'Mug',
  drink: 'Mug',
};

// Things a resident walks up to and looks at. The first match wins.
const sights: [SoloAction, RegExp][] = [
  ['tree', /^winterTree$/],
  ['window', /^window/],
  ['mirror', /Mirror|^bedroomVanity$/],
  ['time', /Clock/],
  ['fireplace', /Fireplace/],
  ['listen', /Speaker/],
  [
    'view',
    /poster|canvas|portrait|photos|pictureFrame|diploma|corkboard|officeBoard|blueprint|garland|toriGate|vase|lavaLamp|^halloween/i,
  ],
];
export function sightAction(model: string) {
  return sights.find(([, pattern]) => pattern.test(model))?.[0];
}

export function isCoffeeTable(model: string) {
  return /^(table[A-Z]|living(Small|Low)?Table|japaneseTable)/.test(model);
}

export function isPlaything(model: string) {
  return /^(toy-(orangeBall|blueBall|pinkBall|mouse)|kidsTrain)$/.test(model);
}

export function television(model: string) {
  return /^(tvBig(Ani[AB]|Off)|tvDvdAni|officeTvOff)$/.test(model);
}

// Pin both pieces when the menu opens. A newly placed TV must not take
// over a queued request, even if it is now closer to the sofa.
export function sharedChoices(room: HomeRoomId, floor: Floor, targetId?: string): SharedChoice[] {
  if (!targetId) return [{ action: 'talk' }];
  const target = floor.targets.find((o) => o.room === room && o.id === targetId);
  if (!target) return [];
  const fixture = floor.fixtures.find((o) => o.room === room && o.id === targetId);
  if (fixture?.kind === 'table' || fixture?.diningSeats?.length)
    return fixture.breakfastSeats?.length ? [{ action: 'dine' }, { action: 'breakfast' }] : [{ action: 'dine' }];
  const screen = television(target.model);
  if (!screen && fixture?.kind !== 'sofa') return [];
  let best: SharedChoice | undefined;
  let score = Infinity;
  for (const sofa of floor.fixtures) {
    if (
      sofa.room !== room ||
      !sofa.cushion ||
      (!screen && sofa.id !== targetId)
    )
      continue;
    // Prefer a sofa where someone else can still join.
    const narrow = sofa.cushion.right - sofa.cushion.left < 1.24 ? 1 : 0;
    for (const tv of floor.targets) {
      if (tv.room !== room || !television(tv.model) || (screen && tv.id !== targetId)) continue;
      const x = tv.center[0] - sofa.center[0],
        z = tv.center[2] - sofa.center[2];
      const distance = Math.hypot(x, z);
      const forward = x * Math.sin(sofa.front) + z * Math.cos(sofa.front);
      if (distance < 0.7 || forward < 0.32 * distance) continue;
      const cost = distance - forward + 0.14 * distance + narrow;
      if (cost < score) {
        best = { action: 'watch', screenId: tv.id, sofaId: sofa.id };
        score = cost;
      }
    }
  }
  return best ? [best] : [];
}

// Both the menu and the next free resident check the live layout. A piece
// that disappeared while the request was waiting cannot be substituted.
export function householdActions(
  room: HomeRoomId,
  floor: Floor,
  layout: Schedule['layout'],
  stations?: NightStations,
  targetId?: string
): SoloAction[] {
  const target = floor.targets.find((o) => o.room === room && o.id === targetId);
  if (targetId && !target) return [];
  const has = (kind: Floor['fixtures'][number]['kind']) =>
    floor.fixtures.some((f) => f.room === room && f.kind === kind && (!target || f.id === target.id));
  const actions: SoloAction[] = target?.setups?.map((setup) => setup.action) ?? [];
  const basin = stations?.basin?.fixture;
  if (basin?.room === room && (!target || target.id === basin.id)) actions.push('brush');
  if (has('bath')) actions.push('bath');
  if (has('plant')) actions.push('water');
  if (has('shelf')) actions.push('dust');
  if (has('sofa')) {
    actions.push('rest');
    if (
      target &&
      floor.fixtures.some(
        (f) => f.room === room && f.id === target.id && f.cushion && f.cushion.right - f.cushion.left >= 1.46
      )
    )
      actions.push('lie');
    actions.push('book');
  }
  if (target && has('chair')) actions.push('rest', 'book');
  if (
    Object.values(stations?.beds ?? {}).some(
      (bed) => bed.fixture.room === room && (!target || target.id === bed.fixture.id)
    )
  )
    actions.push('sleep');
  if (layout.stove?.room === room && (!target || target.id === layout.stove.id)) actions.push('cook');
  const sight = target && sightAction(target.model);
  if (sight) actions.push(sight);
  if (target && isPlaything(target.model)) actions.push('play');
  const desk = layout.homes.Laptop;
  const computer = target?.model.startsWith('computer');
  if (computer || (desk?.room === room && (!target || target.id === desk.id))) actions.push('work');
  const model = target?.model ?? '';
  const sink = /^kitchen.*Sink/.test(model);
  if (floor.fixtures.some((f) => f.room === room && f.top !== undefined && (!target || f.id === target.id)))
    actions.push('wipe');
  if (has('desk') || has('table') || /Sketchbook|Pencil/.test(model)) actions.push('sketch');
  const eating = room === 'kitchen' || room === 'diningRoom';
  if (
    target?.coffeeTable?.seats.length ||
    (!target && eating && (has('table') || has('counter'))) ||
    /Espresso|CupTray/.test(model)
  )
    actions.push('coffee');
  if (sink || has('fridge') || /Thermos|WaterDispenser|^japanese(Tea|Cup|BaseCup)$/.test(model)) actions.push('drink');
  if (!target || /rug|carpet/i.test(target.model)) actions.push('workout', 'stretch', 'jump');
  if (target && (has('bed') || /Bed|Cottage|Crib/.test(target.model))) actions.push('stretch', 'read');
  if (target && (has('shelf') || (/book|library/i.test(model) && !/macbook|sketchbook/i.test(model)))) actions.push('read');
  if (target && /Nightstand|LoftStand/.test(target.model)) actions.push('phone');
  if (!target) actions.push('sketch', 'read', 'phone', 'wave', 'look');
  if (!target || /rug|carpet|trash/i.test(model)) actions.push('sweep');
  return actions.filter((action, i) => {
    const tool = taskTools[action];
    return (
      actions.indexOf(action) === i &&
      (!tool || !!layout.homes[tool] || !!layout.spares[tool] || (action === 'work' && computer))
    );
  });
}

export function taskAvailable(
  task: HouseholdTask,
  floor: Floor,
  layout: Schedule['layout'],
  stations?: NightStations
): boolean {
  const { room } = task;
  if (task.person === 'both')
    return task.action === 'talk' || sharedChoices(room, floor, task.targetId).some((c) => c.action === 'breakfast');
  if (task.action === 'watch') {
    return (
      floor.targets.some((o) => o.room === room && o.id === task.screenId) &&
      floor.fixtures.some((o) => o.room === room && o.id === task.sofaId)
    );
  }
  if (task.action === 'dine') return sharedChoices(room, floor, task.targetId).some((c) => c.action === 'dine');
  return householdActions(room, floor, layout, stations, task.targetId).includes(task.action);
}

// One JS endpoint belongs to the mounted apartment, regardless of which
// room currently owns the cat or the camera. No per-frame React updates.
export type HouseholdControls = {
  current?: {
    options: (
      room: HomeRoomId,
      id: string
    ) => {
      room: HomeRoomId;
      person?: Person;
      targetId?: string;
      actions: SoloAction[];
      shared: SharedChoice[];
    };
    assign: (task: HouseholdTask) => void;
    /** Seats taken or already promised to the residents, in apartment space. */
    seats: () => Vec3[];
  };
  /** The cushion promised to the cat, kept while it is still on its way. */
  catSeat: () => Vec3 | undefined;
  reserveCat: (seat?: Vec3) => void;
  notify: (task: HouseholdTask, state: 'rising' | 'waking' | 'started' | 'finished' | 'blocked') => void;
};

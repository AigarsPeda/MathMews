import { CAT_FURNITURE } from '@/constants/cat-furniture';
import type { DrawingPage } from '@/utils/household-drawing';
import type { Fixture, Floor } from '@/utils/household';
import { NATIVE_MODEL_CATALOG, type Vec3 } from '@/utils/native-room-geometry';
import { surfaceContains } from '@/utils/room-support-surface';

type ObjectTarget = Floor['targets'][number];
export type SeatActivity = {
  action: 'readingNook' | 'fireside' | 'deskWork' | 'deskDraw';
  seatId?: string;
  focusId: string;
  page?: DrawingPage;
  point: Vec3;
  facing: number;
};

const distance = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[2] - b[2]);
const bearing = (a: Vec3, b: Vec3) => Math.atan2(b[0] - a[0], b[2] - a[2]);
const faces = (seat: Fixture, angle: number) =>
  CAT_FURNITURE[seat.name]?.allSides || Math.cos(angle - seat.front) > 0.56;

// Match accessories to their actual supporting board, including rotated desks.
// A computer on an adjacent desk or a sketchbook on the floor does not count.
function deskActivities(desk: Fixture, items: ObjectTarget[], chairs: Fixture[]) {
  const top = NATIVE_MODEL_CATALOG[desk.name]?.supportSurfaces?.find((s) => !s.kind || s.kind === 'top');
  if (!top) return;
  const height = desk.position[1] + top.max[1] * desk.scale;
  const c = Math.cos(desk.front), s = Math.sin(desk.front);
  const onBoard = (p: Vec3, margin = 0) => {
    const x = p[0] - desk.position[0], z = p[2] - desk.position[2];
    const pad = -margin / desk.scale;
    return surfaceContains(top, (x * c - z * s) / desk.scale, (x * s + z * c) / desk.scale, pad, pad);
  };
  const board = items.find((o) => o.id === desk.id);
  if (!board) return;
  const objects = items.filter((o) => Math.abs(o.bottom - height) < 0.075 && onBoard(o.center));
  const pencils = objects.find((o) => /^(kidsPencils|officePencilHolder)$/.test(o.model));
  for (const object of objects) {
    const page = object.page;
    const display = /^computer.*(Screen|Imac|OldPc|Macbook(Open|Ani)|Studio|Dual|Meadow)/i.test(object.model);
    if (page ? !pencils : !display) continue;
    const keyboard = display
      ? objects.find((o) => /Keyboard/.test(o.model) && distance(o.center, object.center) < 0.65)
      : undefined;
    const input = keyboard || object;
    const center = page?.center ?? input.center;
    for (const chair of chairs) {
      if (height - chair.height < 0.12 || height - chair.height > 0.49 || onBoard(chair.center)) continue;
      const facing = bearing(chair.center, center);
      if (!faces(chair, facing)) continue;
      // Use the middle of the page or the near edge of a keyboard. A display without a
      // separate keyboard uses the clear strip directly in front of it.
      const gap = distance(chair.center, center);
      const inset = keyboard ? Math.min(0.13, Math.min(input.halfX, input.halfZ) * 0.65) : 0.46;
      const reach = page ? gap : Math.max(0.42, gap - inset);
      if (gap < 0.36 || reach > 0.76) continue;
      const point: Vec3 = page?.center ?? [
        chair.center[0] + Math.sin(facing) * reach,
        keyboard ? input.height : height,
        chair.center[2] + Math.cos(facing) * reach,
      ];
      if (!onBoard(point, 0.035)) continue;
      const setup: SeatActivity = {
        action: page ? 'deskDraw' : 'deskWork', page, seatId: chair.id, focusId: object.id, point, facing,
      };
      link(setup, board, object, page ? pencils : keyboard, items.find((o) => o.id === chair.id));
    }
    // A drawing board also works standing up. Try this only after all
    // seated options, and only from a free mark within reach of the paper.
    if (page && height >= 0.68 && height <= 1.16) {
      link({ action: 'deskDraw', focusId: object.id, page, point: page.center, facing: desk.front }, board, object, pencils);
    }
  }
}

function link(setup: SeatActivity, ...objects: (ObjectTarget | undefined)[]) {
  for (const object of objects) if (object) (object.setups ??= []).push(setup);
}

// Store the same placement on each participant so tapping the lamp, book
// or armchair always sends the reader to the matching corner.
export function matchSeatActivities(floor: Floor, seats: Fixture[]) {
  for (const desk of floor.fixtures) {
    if (desk.kind !== 'desk') continue;
    deskActivities(desk, floor.targets.filter((o) => o.room === desk.room),
      seats.filter((f) => f.room === desk.room && f.kind === 'chair'));
  }
  for (const seat of seats) {
    const items = floor.targets.filter((o) => o.room === seat.room);
    const furniture = items.find((o) => o.id === seat.id);
    if (!furniture) continue;
    // Measure to the nearest cushion, not the middle of a long sofa.
    const half = seat.cushion ? (seat.cushion.right - seat.cushion.left) / 2 - 0.23 : 0;
    const gap = (o: ObjectTarget) => {
      const dx = o.center[0] - seat.center[0], dz = o.center[2] - seat.center[2];
      const side = dx * Math.cos(seat.front) - dz * Math.sin(seat.front);
      return Math.hypot(Math.max(0, Math.abs(side) - half), dx * Math.sin(seat.front) + dz * Math.cos(seat.front));
    };
    const lamp = items.filter((o) => /^(lampFloor|lampTable|bedroomFloorLamp)/.test(o.model) && gap(o) <= 1.5)
      .sort((a, b) => gap(a) - gap(b))[0];
    if (lamp) {
      const book = items.find((o) => /^(livingBook|booksBook|booksPile)/.test(o.model) && gap(o) <= 1.55);
      if (book) link({
        action: 'readingNook', seatId: seat.id, focusId: lamp.id, point: lamp.center, facing: seat.front,
      }, furniture, lamp, book);
    }
    for (const fire of items) {
      if (!/Fireplace/.test(fire.model) || gap(fire) > 3.2 || gap(fire) < 0.72) continue;
      const facing = bearing(seat.center, fire.center);
      if (!faces(seat, facing) || Math.cos(facing - fire.front) > -0.3) continue;
      const point: Vec3 = [fire.center[0], fire.bottom + (fire.height - fire.bottom) * 0.38, fire.center[2]];
      link({ action: 'fireside', seatId: seat.id, focusId: fire.id, point, facing }, furniture, fire);
    }
  }
}

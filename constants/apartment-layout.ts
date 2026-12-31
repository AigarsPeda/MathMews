import type { HomeRoomId } from '@/constants/home-rooms';
import { WALL_PLACEMENT_MAX } from '@/constants/room-geometry';
import layout from '@/data/apartment.json';

// The shell, picking and swipe targets all use the same metre coordinates.
// Furniture keeps its local 5 x 5 frame, independent of the floor's actual outline.
export const FURNISHED = 5;
const extrema = (axis: number) => layout.outline.map(point => point[axis]);
export const WEST = Math.min(...extrema(0)), NORTH = Math.min(...extrema(1));
export const PLAN_WIDTH = Math.max(...extrema(0)) - WEST + .5;
export const PLAN_HEIGHT = Math.max(...extrema(1)) - NORTH + .5;
export const OUTLINE = layout.outline;
export const PARTITIONS = layout.partitions;
// The low cabinet is part of the shell GLB. Include the worktop overhang
// and handles in the apartment-space footprint shared by both route planners.
const cabinet = layout.kidsCabinet;
const halfWidth = (cabinet.panels * cabinet.panelWidth + .038) / 2;
export const KIDS_CABINET = [
  cabinet.x - halfWidth, cabinet.z - cabinet.depth / 2,
  cabinet.x + halfWidth, cabinet.z + .32,
];
export const LANDING = layout.landing;
export const CUTAWAYS = layout.cutaways;
export const PANEL_CUTAWAYS = layout.panelCutaways;
export const PLAN_ROOMS = (Object.keys(layout.zones) as HomeRoomId[]).map(id => {
  const zone = layout.zones[id];
  const [left, top, right, bottom] = zone.bounds;
  const [dx, dz] = 'inset' in zone ? zone.inset : [0, 0];
  // The open space is glazed along the cutaway. Leave its visible walls
  // solid, including the kitchen return and the wall behind the sofa.
  const west = OUTLINE.find(([x, z], i) => {
    const [nextX, nextZ] = OUTLINE[(i + 1) % OUTLINE.length];
    return x === left + dx && nextX === x && z > top + dz && nextZ <= top + dz;
  });
  const north = OUTLINE.some(([x, z], i) => {
    const [nextX, nextZ] = OUTLINE[(i + 1) % OUTLINE.length];
    return z === top + dz && nextZ === z && x <= left + dx && nextX >= left + dx + FURNISHED;
  });
  const windowSides = 'entry' in zone ? (north ? 'N' : '') + (west ? 'W' : '') : '';
  const westSpan = west && west[1] - top - dz;
  const leftWindowEnd = westSpan && westSpan < FURNISHED ? WALL_PLACEMENT_MAX - (FURNISHED - westSpan) : undefined;
  const backWidth = 'backWidth' in zone ? zone.backWidth : undefined;
  // Finishes start at the furnished corner but continue to the shell or the
  // first door jamb. The placement grid stays five metres wide.
  const x0 = left + dx, z0 = top + dz;
  const backPartition = PARTITIONS.find(([x, z, endX, endZ]) => z === z0 && endZ === z0 && x <= x0 && x0 < endX);
  const leftPartition = PARTITIONS.find(([x, z, endX, endZ]) => x === x0 && endX === x0 && z <= z0 && z0 < endZ);
  const wallSpans = {
    back: backWidth ?? Math.min(right, backPartition?.[2] ?? right) - x0,
    left: Math.min(bottom, leftPartition?.[3] ?? bottom) - z0,
  };
  const door = 'entry' in zone ? {
    x: Number(zone.entry[0]), z: Number(zone.entry[1]), vertical: zone.entry[2] === 'E', width: 1.22,
  } : undefined;
  return {
    id, left, top, windowSides, leftWindowEnd, width: right - left, depth: bottom - top, door, social: !door,
    x: x0 + FURNISHED / 2, z: z0 + FURNISHED / 2, wallSpans,
    onlyWall: id === 'livingRoom' ? 2 as const : undefined,
    // Preserve the rounded-edge clearance used on a full wall.
    backWidth, backWallEnd: backWidth === undefined ? undefined : WALL_PLACEMENT_MAX - (FURNISHED - backWidth),
  };
});

// The kitchen return is rendered with the player's actual wallpaper.
export const RETURNS = PLAN_ROOMS.flatMap(({ x, z, backWidth }) => {
  if (!backWidth) return [];
  const left = x - FURNISHED / 2, top = z - FURNISHED / 2;
  return [[left, top, left + backWidth, top]];
});

// Keep door gaps and the kitchen return identical for navigation and animation.
export const APARTMENT_WALL_BOUNDS = [...PARTITIONS, ...RETURNS, KIDS_CABINET, ...OUTLINE.map((a, i) => [...a, ...OUTLINE[(i + 1) % OUTLINE.length]])]
  .map(([x, z, endX, endZ]) => [Math.min(x, endX), Math.min(z, endZ), Math.max(x, endX), Math.max(z, endZ)]);

export type ApartmentFloor = Pick<typeof PLAN_ROOMS[number], 'id' | 'social' | 'width' | 'depth' | 'left' | 'top' | 'x' | 'z'>;

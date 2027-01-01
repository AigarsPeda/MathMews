import { type SofaBallRoll } from '@/utils/sofa-ball-roll';
import { type SurfaceUse, type ItemSurface } from '@/utils/room-support-surface';
import type { CatSleepPose } from '@/constants/cat-sleep';
import { type CatGait } from '@/utils/native-cat-gaits';
import { type CatMotionLeg, type CatTravelMotion } from '@/utils/native-cat-locomotion';
import type { BedPhase } from '@/constants/bedroom-activities';
import type { BathroomFixtureKind, BathroomPhase } from '@/constants/bathroom-activities';
import type { RockingChair } from '@/utils/native-rocking-chair';
import catalog from '@/assets/3d/native/catalog.json';
import placementBounds from '@/constants/room-placement-bounds.json';
import { type RoomPoint } from '@/utils/room-coordinates';
import type { RoomItemOffset } from '@/types/game';

export type Vec3 = [
  number,
  number,
  number
];
export type ModelMetadata = {
  kind: string;
  renderScale: number;
  center: number[];
  min: number[];
  max: number[];
  animated: boolean;
  wind?: boolean;
  interactionBounds?: { node: string; min: number[]; max: number[] }[];
  powerMaterials?: { node: string; color: number[] }[];
  interactionParts?: { node: string; pivot: number[]; axis: number[]; angle: number; offset: number[]; mode: string }[];
  drawer?: { surface: number[] };
  cupboard?: { surface: number[]; clearance: number[] };
  collisionBoxes?: { min: number[]; max: number[]; footprint?: number[][] }[];
  placementBoxes?: { min: number[]; max: number[]; footprint?: number[][] }[];
  supportSurfaces?: ItemSurface[];
  surfaceUse?: SurfaceUse;
  baseHull?: number[][];
  wallMountBounds?: { min: number[]; max: number[] };
  placementHull?: number[][];
  leaves?: { node: string; contact: string; point: number[] }[];
  bed?: { surface: number[]; covered: number[] };
  bathroom?: { kind: BathroomFixtureKind; contact: number[]; sprayHeight?: number };
};
export type CollisionBox = { min: Vec3; max: Vec3 };
type PlacementMetadata = Pick<ModelMetadata, "placementHull" | "collisionBoxes" | "supportSurfaces" | "surfaceUse" | "baseHull" | "wallMountBounds" | "interactionBounds"> & { placementBoxes?: string; placementBoxesFrom?: string };
const derivedPlacement = placementBounds as Record<string, PlacementMetadata>;
const decodedBoxes = new Map<string, NonNullable<ModelMetadata['placementBoxes']>>();
function placementBoxesFor(id: string) {
  const cached = decodedBoxes.get(id);
  if (cached) return cached;
  const data = derivedPlacement[id]?.placementBoxes;
  if (!data) return;
  const boxes = JSON.parse(data) as NonNullable<ModelMetadata['placementBoxes']>;
  decodedBoxes.set(id, boxes);
  return boxes;
}
export const NATIVE_MODEL_CATALOG: Record<string, ModelMetadata> = Object.fromEntries(
  Object.entries(catalog as Record<string, ModelMetadata>).map(([id, metadata]) => {
    const derived = derivedPlacement[id];
    // Worklet snapshots enumerate metadata. Only placement checks need the full mesh boxes.
    const model = { ...metadata, ...derived,
      get placementBoxes() { return placementBoxesFor(derived?.placementBoxesFrom ?? id); } };
    Object.defineProperty(model, 'placementBoxes', { enumerable: false });
    return [id, model];
  }),
);
export const FLOOR_Y = .068;
export const ROOM_SPAN = 7.45;
// Horizontal direction from the cat toward the room camera (+X, +Z).
export const ROOM_VIEW_HEADING = Math.PI / 4;
// Match the original room's orthographic camera exactly, including tall viewports.
export const elevation = 6.1 / Math.hypot(8, 8, 6.1);
export const vertical = Math.sqrt(1 - elevation * elevation);
export const TOP_PITCH = 74 * Math.PI / 180;
export const topElevation = Math.sin(TOP_PITCH);
export const topVertical = Math.cos(TOP_PITCH);
export const diagonal = Math.SQRT1_2;
export type NativeRoomObject = {
  /** Stable room and local ID even when the cat changes the projection origin. */
  apartmentTarget?: import('@/utils/apartment-world').ApartmentTarget;
  furnitureColor?: import('@/utils/furniture-color').FurnitureColor;
  /** Other objects carried by the editor preview, never persisted on the model. */
  editingChildren?: NativeRoomObject[];
  instanceId: string;
  modelId: string;
  scale: number;
  heading: number;
  position: Vec3;
  min: Vec3;
  max: Vec3;
  solid: boolean;
  collidable?: boolean;
  movable: boolean;
  poweredOn?: boolean;
  opened?: boolean;
  drawer?: Vec3;
  cupboard?: Vec3;
  cupboardFits?: boolean;
  interactionBoxes?: CollisionBox[];
  curtainOpen?: boolean;
  fridgeOpen?: boolean | "ajar";
  fridgeHingeSide?: "left" | "right";
  spotlightAngle?: number;
  spotlightSwivel?: number;
  /** Fixed coordinate of a wall-mounted item's mounting plane. */
  wallAxis?: 0 | 2;
  /** Optional mounting limit on a wall that ends before the floor edge. */
  wallEnd?: number;
  /** Surface holding this lamp, reconstructed from its saved screen anchor. */
  supportId?: string;
  /** Carpet clearance along the camera ray, preserving the saved screen anchor. */
  rugLift?: number;
  /** Corrected wall anchor when a saved window placement lies outside the walls. */
  placementOffset?: RoomItemOffset;
  seat?: Vec3;
  seatHeading?: number;
  approach?: Vec3;
  collisionBoxes?: CollisionBox[];
  /** Validated model-space parts for precise cat clearance at rotated seats. */
  catLocalBoxes?: ModelMetadata['collisionBoxes'];
  leaves?: Vec3[];
  bed?: { surface: Vec3; covered: Vec3 };
  bathroom?: { kind: BathroomFixtureKind; contact: Vec3 };
};
export type NativeRoomWorld = {
  width: number;
  height: number;
  catScale: number;
  kitchenNavigation?: boolean;
  /** Keep this activity outside the selected fridge's entire door swing. */
  fridgeDoorClearance?: string;
  radius: number;
  home: Vec3;
  /** Original cat placement when furniture forces the navigation home onto nearby free floor. */
  homeAnchor?: Vec3;
  /** Keep the cat's torso clear of the loose toy until its first swat. */
  toyClearance?: { center: Vec3; radius: number };
  /** Loose objects which can yield in flight but still occupy a resting spot. */
  trailLandingObstacles?: NativeRoomObject[];
  objects: NativeRoomObject[];
};
export type CatBrushPass = { from: Vec3; to: Vec3; side: number; instanceId: string };
export type NativeTravel = {
  /** Local start of the saved stroke after a replay's approach. */
  trailStart?: Vec3;
  apartmentEntry?: Vec3;
  apartment?: import('@/constants/home-rooms').HomeRoomId;
  /** Retain the planner's footprint for narrow aisles and open door approaches. */
  navigation?: Pick<NativeRoomWorld, 'radius' | 'kitchenNavigation' | 'fridgeDoorClearance' | 'toyClearance'>;
  sleepPose?: CatSleepPose;
  wakeToSit?: boolean;
  brushSide?: number;
  through?: boolean;
  entryMotion?: CatTravelMotion;
  launch?: import('@/utils/cat-takeoff').CatLaunch;
  arcHeight?: number;
  /** Fore/aft paw spacing on a small support; one is the ordinary stance. */
  stance?: number;
  launchStance?: number;
  stanceWidth?: number;
  launchStanceWidth?: number;
  landingHeading?: number;
  walkAfterLanding?: boolean;
  landingLook?: Vec3;
  /** The final walking step can load the haunches for this supported jump. */
  prepareJump?: { target: Vec3; light: boolean };
  voluntaryPerch?: Vec3;
  watchToy?: boolean;
  ballPush?: { id: number; impulse: Vec3 };
  catchBall?: boolean;
  sofaBallRoll?: SofaBallRoll;
  contactKey?: string;
  gait?: CatGait;
  ramp?: number;
  legs?: CatMotionLeg[];
  paces?: number[];
  awaitCompletion?: boolean;
  path: Vec3[];
  distance: number;
  duration: number;
  jump: boolean;
  blocked?: boolean;
  objectPath?: Vec3[];
  objectDuration?: number;
  heading?: number;
  hideEatingProps?: boolean;
  bowlScale?: number;
  refillBowl?: boolean;
  bowlApproach?: boolean;
  elapsed?: number;
  replanned?: boolean;
  targetPosition?: Vec3;
  treePlay?: boolean;
  scratchingPost?: { center: Vec3; radius: number; top: number };
  watchingWindow?: string;
  plantPlay?: boolean;
  plantLeafIndex?: number;
  lampTouch?: Vec3;
  playTargetId?: string;
  pawTargetRadius?: number;
  rockingChair?: RockingChair;
  bed?: { instanceId: string; phase: BedPhase };
  bathroom?: { instanceId: string; kind: BathroomFixtureKind; phase: BathroomPhase };
};

export function projectWorld(point: Vec3, width: number, topDown = false): RoomPoint {
  'worklet';
  const pixels = width / ROOM_SPAN;
  return { x: (point[0] - point[2]) * diagonal * pixels,
    y: ((topDown ? topElevation : elevation) * (point[0] + point[2]) * diagonal -
      (topDown ? topVertical : vertical) * (point[1] - .9)) * pixels };
}
export function unprojectFloor(point: RoomPoint, y: number, width: number, topDown = false): Vec3 {
  'worklet';
  const pixels = Math.max(1, width) / ROOM_SPAN;
  const difference = point.x / pixels / diagonal;
  const sum = (point.y / pixels + (topDown ? topVertical : vertical) * (y - .9)) / (topDown ? topElevation : elevation) / diagonal;
  return [(sum + difference) / 2, y, (sum - difference) / 2];
}
export function catScreenPoint(position: Vec3, world: Pick<NativeRoomWorld, 'width' | 'catScale'>, topDown = false): RoomPoint {
  'worklet';
  return projectWorld([position[0], position[1] + .94 * world.catScale, position[2]], world.width, topDown);
}
export function catFloorPoint(point: RoomPoint, world: Pick<NativeRoomWorld, 'width' | 'catScale'>, y = FLOOR_Y, topDown = false): Vec3 {
  return unprojectFloor(point, y + .94 * world.catScale, world.width, topDown).map((v, i) => i === 1 ? y : v) as Vec3;
}

// Read the horizontal cushions in the sofa's own frame. The chaise on
// a sectional projects past the normal sitting edge and blocks that end.
export function cushionBounds(o: NativeRoomObject) {
  if (!o.seat) return;
  const height = (o.seat[1] - o.position[1]) / o.scale;
  const boxes = NATIVE_MODEL_CATALOG[o.modelId]?.collisionBoxes
    ?.filter((b) => Math.abs(b.max[1] - height) < 0.01)
    .map(({ min, max }) =>
      o.modelId === 'sofaB'
        ? { left: -max[2], right: -min[2], edge: max[0] }
        : { left: min[0], right: max[0], edge: max[2] }
    );
  if (!boxes?.length) return;
  const edge = Math.min(...boxes.map((b) => b.edge));
  const row = boxes.filter((b) => b.edge < edge + 0.01);
  const left = Math.min(...row.map((b) => b.left)) * o.scale;
  const right = Math.max(...row.map((b) => b.right)) * o.scale;
  const front = o.heading + (o.modelId === 'sofaB' ? Math.PI / 2 : 0);
  // Keep the authored seat depth, even when the default perch is off-centre.
  const c = Math.cos(front), s = Math.sin(front);
  const shift = (left + right) / 2 - (o.seat[0] - o.position[0]) * c + (o.seat[2] - o.position[2]) * s;
  const middle: Vec3 = [o.seat[0] + shift * c, o.seat[1], o.seat[2] - shift * s];
  return { left, right, edge: edge * o.scale, front, middle };
}

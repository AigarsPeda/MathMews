import { plantPerchCandidates } from '@/utils/native-plant-perch';
import { LEAF_EDGE_RADIUS, restingLeafEdge } from '@/utils/native-plant-play';
import { lampFoot, lampFootRadius } from '@/utils/native-soft-contact';
import { sofaBallPosition } from '@/utils/sofa-ball-roll';
import { surfaceContains } from '@/utils/room-support-surface';
import { restoreRoomSupports, roomSupportGroup, transformRoomObject } from '@/utils/room-support';
import { isDecorationOpen } from '@/constants/item-interactions';
import { CAT_FURNITURE, isFurniturePerch } from '@/constants/cat-furniture';
import { catJourneyGait } from '@/utils/native-cat-gaits';
import { steerCatPath, roundCatPath, catPacedPath, catClimbArc, catJumpReach, catJumpPoint, catJumpAim, catJumpEffort, catWalkTiming } from '@/utils/native-cat-locomotion';
import { linkRunningTakeoffs, planRunningApproach } from '@/utils/cat-running-takeoff';
import { planCatJump, type CatJumpPlan } from '@/utils/cat-takeoff';
import { catLandingPoints } from '@/utils/native-cat-shortcuts';
import { catFlightClear, catCrawlClear, catTopWalkClear } from '@/utils/native-cat-clearance';
import { CURTAIN_FABRIC_BOUNDS, isBathroomLightDecorationId, isCurtainDecorationId, isPendantLamp, isWallSpotlightDecorationId, normalizeSpotlightAngle, normalizeSpotlightSwivel } from "@/constants/decoration-motion";
import { isRockingChair, isCatSeatDecorationId, isSeatingSofaDecorationId } from "@/constants/sofa-decorations";
import { normalizeRotationDegrees } from "@/utils/room-rotation";
import { isPlayablePlant } from "@/constants/plant-play";
import { isCatFeederDecorationId, isFoodBowlDecorationId } from "@/constants/cat-supplies-decorations";
import { isWindowDecorationId, isWindowFrame } from "@/constants/window-decorations";
import { isKitchenChairDecorationId, isKitchenIslandDecorationId, isKitchenPerchDecorationId } from '@/constants/kitchen-activities';
import type { RockingChair } from '@/utils/native-rocking-chair';
import { fridgeDoorGeometry } from '@/utils/native-fridge';
import windowMounts from '@/constants/window-mount-bounds.json';
import { fitToViewport } from '@/utils/window-sizing';
import { getPlacedDecorationDragSize, getPlacedDecorationSpriteId, getPlacedDecorationWallFlipped } from '@/constants/decoration-variants';
import { getBedDisplaySize, getEquippedBedScale, isCatPetBedId } from '@/constants/cat-beds';
import { getPlacedToyDisplaySize, getPlacedToyRotationIndex } from '@/constants/cat-toys';
import { isRoomDoor } from '@/constants/home-rooms';
import { WALL_MOUNT_PLANE, WALL_PLACEMENT_MIN, WALL_PLACEMENT_MAX, WALL_PLACEMENT_BOTTOM, WALL_PLACEMENT_TOP } from '@/constants/room-geometry';
import { isRoomBackgroundDecoration } from '@/utils/room-depth';
import { CAT_ANIMATION_CLIPS } from '@/constants/cat-animation-clips';
import { HANGING_TOY_PAD_RADIUS, hangingToyPosition } from '@/utils/native-hanging-toy';
import { roomOffsetToPoint, type RoomPoint } from '@/utils/room-coordinates';
import type { RoomActivityPlan, RoomActivityStep } from '@/utils/room-activities';
import type { PlacedDecoration, PlacedToy, RoomItemOffset, RoomLayerItem } from '@/types/game';
import {
  type Vec3, cushionBounds, NATIVE_MODEL_CATALOG, FLOOR_Y, ROOM_SPAN, ROOM_VIEW_HEADING,
  elevation, vertical, diagonal, type NativeRoomObject, type NativeRoomWorld,
  type NativeTravel, projectWorld, unprojectFloor, catScreenPoint, catFloorPoint,
} from '@/utils/native-room-geometry';
import {
  rotate, isLooseRoomToy, roomToyRadius, isSurfacePlaceable, placeObjectOnRugs,
  hasRoomItemSupport, placeObjectOnSurface,
} from '@/utils/native-room-physics';
import { isFree, clearLine, foodBowlRadius, nativeObstacleDistance } from '@/utils/native-room-collisions';
import {
  findCatCrawlPass, findCatBrushPass, createFloorSearch, nearestFree, nativeRoomEdge,
  findRoomPath, paceCatLegs, catRouteLinks, climbToWorktop, type CatRoute, findCatRoomRoute, searchRoomRoute, pathLength,
} from '@/utils/native-room-navigation';

export {
  type Vec3, type ModelMetadata, type CollisionBox, NATIVE_MODEL_CATALOG, FLOOR_Y,
  ROOM_SPAN, ROOM_VIEW_HEADING, type NativeRoomObject, type NativeRoomWorld, type CatBrushPass,
  type NativeTravel, projectWorld, unprojectFloor, catScreenPoint, catFloorPoint,
} from '@/utils/native-room-geometry';
export {
  nativeBodyRotation, updateNativeObjectPosition, nativeObjectPlacementOffset, mergeNativeRoomWorld, ballSwipeImpulse,
  nativeWallPlacementBounds, isLooseRoomToy, roomToyRadius, isSurfacePlaceable, placeObjectOnRugs,
  hasRoomItemSupport, placeObjectOnSurface,
} from '@/utils/native-room-physics';
export { isFree } from '@/utils/native-room-collisions';
export {
  findCatCrawlPass, findCatBrushPass, nearestFree, nativeRoomEdge, movingCatRoute,
  findRoomPath, findCatRoomRoute, pathLength,
} from '@/utils/native-room-navigation';

export const CAT_EATING_REACH = 1;
export function buildNativeRoomWorld(options: {
  width: number;
  height: number;
  petSize: number;
  sizeScale: number;
  homeOffset?: RoomItemOffset;
  bedId?: string;
  bedColor?: NativeRoomObject['furnitureColor'];
  bedOffset?: RoomItemOffset;
  bedFlipped?: boolean;
  bedRotationDegrees?: number;
  bedScale?: number;
  decorations: PlacedDecoration[];
  onlyWall?: 0 | 2;
  backWallEnd?: number;
  leftWindowEnd?: number;
  toys: PlacedToy[];
  livePositions?: Record<string, RoomPoint>;
  layerOrder?: RoomLayerItem[];
}): NativeRoomWorld {
  const { width, height, sizeScale } = options;
  const catScale = options.petSize * .9 / Math.max(1, width) * ROOM_SPAN / 2.7;
  const world: NativeRoomWorld = { width, height, catScale, radius: 1.04 * catScale, home: [0, FLOOR_Y, 0], objects: [] };
  const decorationSize = (item: PlacedDecoration) =>
    getPlacedDecorationDragSize(fitToViewport(item, width, sizeScale, options.backWallEnd, options.leftWindowEnd)) * sizeScale;
  const curtainMountDepth = (flip: boolean, screen: RoomPoint, curtainSize: number, curtainHeading: number) => {
    const nearby = options.decorations
      .filter(item => isWindowFrame(item.decorationId) && (options.onlyWall !== undefined || getPlacedDecorationWallFlipped(item) === flip))
      .map(item => {
        const meta = NATIVE_MODEL_CATALOG[getPlacedDecorationSpriteId(item)];
        const size = decorationSize(item);
        const point = options.livePositions?.[item.instanceId] ?? roomOffsetToPoint(item.offset, width, height, size);
        const distance = Math.hypot(screen.x - point.x, screen.y - point.y);
        const heading = (flip ? Math.PI / 2 : 0) + (normalizeRotationDegrees(item.rotationDegrees) ?? 0) * Math.PI / 180;
        const normal = flip ? 0 : 2;
        const mount = windowMounts[item.decorationId as keyof typeof windowMounts];
        // Parallel curtains hang against the frame; their panels drape over the
        // protruding sill. Angled fixtures retain clearance for their full bounds.
        const front = mount && Math.cos(curtainHeading - heading) > .999 ? mount.frame : meta;
        const depths = [front.min[0], front.max[0]].flatMap(x => [front.min[2], front.max[2]].map(z => rotate([x, 0, z], heading)[normal]));
        const backs = [meta.min[0], meta.max[0]].flatMap(x => [meta.min[2], meta.max[2]].map(z => rotate([x, 0, z], heading)[normal]));
        return { distance, size, depth: (Math.max(...depths) - Math.min(...backs)) * size / Math.max(1, width) * ROOM_SPAN / meta.renderScale };
      }).filter(window => window.distance <= (curtainSize + window.size) / 2)
      .sort((a, b) => a.distance - b.distance);
    // Use the nearest window's frame, rather than its deep sill or a remote window.
    return nearby.length ? nearby[0].depth + .015 : .025;
  };
  const add = (instanceId: string, modelId: string, size: number, offset: RoomItemOffset, flip = false, poweredOn?: boolean, rotationIndex = 0, rotationDegrees?: number, curtainOpen?: boolean, spotlightAngle?: number, spotlightSwivel?: number, fridgeOpen?: boolean | "ajar", fridgeHingeSide?: "left" | "right", opened?: boolean, furnitureColor?: NativeRoomObject['furnitureColor']) => {
    const meta = NATIVE_MODEL_CATALOG[modelId];
    if (!meta)
      return;
    const wall = isRoomDoor(modelId) || (isRoomBackgroundDecoration(modelId) && !/carpet|rug/i.test(modelId)) || /longshelf|smallshelf|shelving|japaneseshelf/i.test(modelId);
    if (wall && options.onlyWall !== undefined) flip = options.onlyWall === 0;
    const wallEnd = wall && !flip ? options.backWallEnd
      : flip && (isWindowFrame(modelId) || isCurtainDecorationId(modelId)) ? options.leftWindowEnd : undefined;
    const scale = size / Math.max(1, width) * ROOM_SPAN / meta.renderScale;
    const screen = options.livePositions?.[instanceId] ?? roomOffsetToPoint(offset, width, height, size);
    const modelHeading = wall && !isWallSpotlightDecorationId(modelId) && !isBathroomLightDecorationId(modelId) && meta.max[0] - meta.min[0] < meta.max[2] - meta.min[2] ? Math.PI / 2 : 0;
    const heading = (flip ? Math.PI / 2 : 0) - modelHeading + rotationIndex * Math.PI / 2 + (isWindowDecorationId(modelId) ? 0 : (normalizeRotationDegrees(rotationDegrees) ?? 0) * Math.PI / 180);
    const center = rotate(meta.center, heading);
    const horizontalCorners = [meta.min[0], meta.max[0]].flatMap(x =>
      [meta.min[2], meta.max[2]].map(z => rotate([x, meta.min[1], z], heading)));
    // A pendant moves parallel to the floor, suspended from the wall tops.
    const pendant = isPendantLamp(modelId);
    const base = pendant ? WALL_PLACEMENT_TOP - meta.max[1] * scale : FLOOR_Y;
    let desired = unprojectFloor(screen, base + center[1] * scale, width);
    if (wall) {
      // Solve on the wall plane, so moving a fixture preserves its screen anchor.
      // Keep inherited pack positions on the remaining wall, including
      // curtains. A later manual placement already has the correct sign.
      const alongScreen = options.onlyWall === undefined ? screen.x : (flip ? -1 : 1) * Math.abs(screen.x);
      const difference = alongScreen / (Math.max(1, width) / ROOM_SPAN) / diagonal;
      let plane = WALL_MOUNT_PLANE;
      if (isWindowFrame(modelId) || isCurtainDecorationId(modelId) || isWallSpotlightDecorationId(modelId) || isBathroomLightDecorationId(modelId) || meta.wallMountBounds || meta.supportSurfaces?.length || normalizeRotationDegrees(rotationDegrees)) {
        const normal = flip ? 0 : 2;
        const back = Math.min(...horizontalCorners.map(corner => corner[normal]));
        // Keep the glass and frame in front of the opaque room wall.
        plane -= (back - center[normal]) * scale;
      }
      if (isCurtainDecorationId(modelId)) {
        const normal = flip ? 0 : 2;
        const fabricBack = Math.min(...[CURTAIN_FABRIC_BOUNDS.minX, CURTAIN_FABRIC_BOUNDS.maxX]
          .flatMap(x => [CURTAIN_FABRIC_BOUNDS.minZ, CURTAIN_FABRIC_BOUNDS.maxZ].map(z => rotate([x, 0, z], heading)[normal])));
        const hardwareBack = Math.min(...horizontalCorners.map(corner => corner[normal]));
        const depth = Math.max(curtainMountDepth(flip, screen, size, heading), (fabricBack - hardwareBack) * scale + .015);
        plane = WALL_MOUNT_PLANE + depth - (fabricBack - center[normal]) * scale;
      }
      const x = flip ? plane : plane + difference;
      const z = flip ? plane - difference : plane;
      const y = .9 + (elevation * (x + z) * diagonal - screen.y / (Math.max(1, width) / ROOM_SPAN)) / vertical;
      desired = [x, y, z];
    }
    let placementOffset: RoomItemOffset | undefined;
    if (wallEnd !== undefined || isWindowFrame(modelId) || isWallSpotlightDecorationId(modelId) || isBathroomLightDecorationId(modelId)) {
      const before = [...desired];
      const along = flip ? 2 : 0;
      const mount = meta.wallMountBounds;
      const mountedCorners = mount ? [mount.min[0],mount.max[0]].flatMap(x =>
        [mount.min[2],mount.max[2]].map(z => rotate([x,0,z],heading))) : horizontalCorners;
      const limits = mountedCorners.map(point => point.map((v, i) => (v - center[i]) * scale));
      // The head can overhang the open end, but must clear the adjoining wall
      // at the room's inner corner.
      const low = Math.min(...horizontalCorners.map(point => (point[along]-center[along])*scale));
      const high = Math.max(...limits.map(point => point[along]));
      const clamp = (value: number, min: number, max: number) => min <= max ? Math.max(min, Math.min(max, value)) : (min + max) / 2;
      desired[along] = clamp(desired[along], WALL_PLACEMENT_MIN - low, (wallEnd ?? WALL_PLACEMENT_MAX) - high);
      const bottom = (meta.min[1] - meta.center[1]) * scale;
      const top = (meta.max[1] - meta.center[1]) * scale;
      desired[1] = clamp(desired[1], WALL_PLACEMENT_BOTTOM - bottom, WALL_PLACEMENT_TOP - top);
      if (Math.hypot(...desired.map((v,i) => v - before[i])) > 1e-6) {
        const point = projectWorld(desired, width);
        placementOffset = { x: point.x / Math.max(1, (width - size) / 2), y: point.y / Math.max(1, (height - size) / 2) };
      }
    }
    const position = desired.map((v, i) => v - center[i] * scale) as Vec3;
    if (isRoomBackgroundDecoration(modelId)) {
      const rank = options.layerOrder?.findIndex(item => item.kind !== 'bed' && item.instanceId === instanceId) ?? -1;
      // Shift along the camera ray: saved screen anchors stay exact, while
      // overlapping rugs and wall art retain the editor's front/back order.
      const depth = Math.max(0, rank + 1) * .0005;
      position[0] += depth * 8 / 6.1;
      position[1] += depth;
      position[2] += depth * 8 / 6.1;
    }
    const corners: Vec3[] = [];
    for (const x of [meta.min[0], meta.max[0]])
      for (const y of [meta.min[1], meta.max[1]])
        for (const z of [meta.min[2], meta.max[2]]) {
          corners.push(rotate([x, y, z], heading).map((v, i) => v * scale + position[i]) as Vec3);
        }
    const min = [0, 1, 2].map(i => Math.min(...corners.map(c => c[i]))) as Vec3;
    const max = [0, 1, 2].map(i => Math.max(...corners.map(c => c[i]))) as Vec3;
    const movable = isLooseRoomToy(modelId);
    // Flat feeding mats remain walkable; bowl rims and dispensers block the body.
    const feederObstacle = isFoodBowlDecorationId(modelId) || modelId === 'kibbleDispenser';
    const solid = (!isCatFeederDecorationId(modelId) || feederObstacle) && !wall && !pendant && !/carpet|rug/i.test(modelId) && !movable
      && max[1] > FLOOR_Y + (feederObstacle ? .01 : .10);
    const collidable = !isCurtainDecorationId(modelId) && !/carpet|rug/i.test(modelId) && (isSurfacePlaceable(modelId) || max[1] > FLOOR_Y + .01);
    const object: NativeRoomObject = { instanceId, modelId, furnitureColor: instanceId === 'bed' ? options.bedColor : furnitureColor, position, scale, heading, min, max, solid, collidable, movable, poweredOn, opened, curtainOpen, fridgeOpen, fridgeHingeSide, spotlightAngle: isWallSpotlightDecorationId(modelId) ? normalizeSpotlightAngle(spotlightAngle) : undefined, spotlightSwivel: isWallSpotlightDecorationId(modelId) ? normalizeSpotlightSwivel(spotlightSwivel) : undefined, placementOffset,
      wallEnd, wallAxis: wall ? flip ? 0 : 2 : undefined };
    if (opened && meta.interactionBounds) object.interactionBoxes = meta.interactionBounds.flatMap(bounds => {
      const part = meta.interactionParts?.find(part => part.node === bounds.node);
      if (!part) return [];
      const corners: Vec3[] = [];
      for (const amount of [1]) for (const x of [bounds.min[0], bounds.max[0]])
        for (const y of [bounds.min[1], bounds.max[1]]) for (const z of [bounds.min[2], bounds.max[2]]) {
          const p = [x,y,z].map((v,i) => v - part.pivot[i]), a = part.angle * amount, c = Math.cos(a), s = Math.sin(a);
          const [u,v,w] = part.axis, dot = u*p[0] + v*p[1] + w*p[2];
          const cross = [v*p[2]-w*p[1],w*p[0]-u*p[2],u*p[1]-v*p[0]];
          const moved = p.map((value,i) => value*c + cross[i]*s + part.axis[i]*dot*(1-c) + part.pivot[i] + part.offset[i]*amount);
          corners.push(rotate(moved,heading).map((value,i) => position[i] + value*scale) as Vec3);
        }
      return [{ min: [0,1,2].map(i=>Math.min(...corners.map(p=>p[i]))) as Vec3,
        max: [0,1,2].map(i=>Math.max(...corners.map(p=>p[i]))) as Vec3 }];
    });
    if (meta.cupboard) {
      object.cupboard = rotate(meta.cupboard.surface, heading).map((v,i) => position[i] + v * scale) as Vec3;
      object.cupboardFits = meta.cupboard.clearance.every((value,i) => value * scale >= [.65,1.25,.65][i] * world.catScale);
    }
    if (meta.drawer) object.drawer = rotate(meta.drawer.surface, heading).map((v,i) => position[i] + v * scale) as Vec3;
    if (meta.bed) {
      const at = (point: number[]) => rotate(point, heading).map((v, i) => position[i] + v * scale) as Vec3;
      object.bed = { surface: at(meta.bed.surface), covered: at(meta.bed.covered) };
      object.seat = object.bed.surface;
      object.seatHeading = heading;
      object.approach = at([0, 0, 1.2 + world.radius / scale]);
    }
    if (modelId.startsWith('bed-') && isCatPetBedId(modelId.slice(4))) {
      const at = (point: Vec3) => rotate(point, heading).map((v, i) => position[i] + v * scale) as Vec3;
      // Pet bed cushion: Blender center Z=.15 plus its .17 vertical radius.
      object.seat = at([0, .32, 0]);
      object.seatHeading = heading;
      object.approach = at([0, 0, 1.2 + world.radius / scale]);
      object.approach[1] = FLOOR_Y;
    }
    if (meta.bathroom) object.bathroom = { kind: meta.bathroom.kind,
      contact: rotate(meta.bathroom.contact, heading).map((v, i) => position[i] + v * scale) as Vec3 };
    if (meta.collisionBoxes) {
      object.collisionBoxes = meta.collisionBoxes.map(box => {
        const corners: Vec3[] = [];
        for (const x of [box.min[0], box.max[0]])
          for (const y of [box.min[1], box.max[1]])
            for (const z of [box.min[2], box.max[2]])
              corners.push(rotate([x, y, z], heading).map((v, i) => v * scale + position[i]) as Vec3);
        return {
          min: [0, 1, 2].map(i => Math.min(...corners.map(c => c[i]))) as Vec3,
          max: [0, 1, 2].map(i => Math.max(...corners.map(c => c[i]))) as Vec3,
        };
      });
    }
    if (isSeatingSofaDecorationId(modelId)) {
      // Sofa variants already contain their quarter turn in the exported model.
      const variant = modelId === 'sofaB' ? Math.PI / 2 : 0;
      const at = (p: Vec3) => rotate(rotate(p, variant), heading).map((v, i) => position[i] + v * scale) as Vec3;
      // Poppy's white pillow projects farther forward than the other throws.
      // Leave space for the tail root to curl up and the paws to land on the seat.
      const seatDepth = modelId === 'sofaPoppy' ? .32
        : modelId === 'sofaLoft' || modelId === 'sofaLilac' ? .28 : .16;
      object.seat = at([0, .70, seatDepth]);
      // Rest along the cushions, choosing the end that faces the camera at
      // positive X/Z. This keeps the face visible on either sofa orientation.
      const alongSeat = heading + variant + Math.PI / 2;
      object.seatHeading = Math.sin(alongSeat) + Math.cos(alongSeat) > 0
        ? alongSeat : alongSeat + Math.PI;
      object.approach = at([0, 0, .85 + world.radius / scale]);
      object.approach[1] = FLOOR_Y;
    }
    if (isRockingChair(modelId)) {
      const at = (p: Vec3) => rotate(p, heading).map((v, i) => position[i] + v * scale) as Vec3;
      // GLB cushion top: Blender Z=.69, with its front along native +Z.
      object.seat = at([0, .69, modelId === 'chairRockingNursery' ? .079 : .035]);
      object.seatHeading = heading;
      object.approach = at([0, 0, .78 + world.radius / scale]);
      object.approach[1] = FLOOR_Y;
    }
    const furniture = CAT_FURNITURE[modelId];
    if (furniture) {
      const top = furniture.surfaces[0];
      object.seat = rotate([(top.min[0]+top.max[0])/2,top.max[1],(top.min[2]+top.max[2])/2],heading)
        .map((v,i)=>position[i]+v*scale) as Vec3;
      object.seatHeading = heading+furniture.front;
      const front = object.seatHeading;
      const distance = Math.hypot(max[0]-min[0],max[2]-min[2])/2+world.radius+.04;
      object.approach = [object.seat[0]+Math.sin(front)*distance,FLOOR_Y,object.seat[2]+Math.cos(front)*distance];
    }
    if (isKitchenChairDecorationId(modelId) || isKitchenIslandDecorationId(modelId)) {
      const at = (p: Vec3) => rotate(p, heading).map((v, i) => position[i] + v * scale) as Vec3;
      const chair = isKitchenChairDecorationId(modelId);
      // Dining seats top out at .655; island worktops are 1.23 high.
      // The induction island has dry landing areas on either side of the glass.
      const seatX = modelId === 'kitchenGraphiteIsland' ? -.968 : 0;
      object.seat = at(chair ? [0, .655, .04] : [seatX, 1.233, 0]);
      object.seatHeading = heading;
      object.approach = at([seatX, 0, (chair ? .52 : .9) + world.radius / scale]);
      object.approach[1] = FLOOR_Y;
    }
    if (/^catTree|^toy-scratchPost/.test(modelId)) {
      const at = (p: Vec3) => rotate(p, heading).map((v, i) => position[i] + v * scale) as Vec3;
      object.seat = at([-.20, 1.64, -.06]);
      object.seatHeading = heading + Math.PI / 2;
      object.approach = at([.60 + .7 * world.catScale / scale + .04, 0, .12]);
      object.approach[1] = FLOOR_Y;
    }
    if (meta.leaves) object.leaves = meta.leaves.map(leaf => rotate(leaf.point, heading).map((v, i) => position[i] + v * scale) as Vec3);
    world.objects.push(object);
  };
  if (options.bedId)
    add('bed', 'bed-' + options.bedId, getBedDisplaySize(options.bedId) * getEquippedBedScale(options.bedScale) * sizeScale, options.bedOffset ?? { x: -.15, y: .3 }, options.bedFlipped, undefined, 0, options.bedRotationDegrees);
  for (const item of options.decorations)
    add(item.instanceId, getPlacedDecorationSpriteId(item), decorationSize(item), item.offset, getPlacedDecorationWallFlipped(item), item.poweredOn, 0, item.rotationDegrees, item.curtainOpen, item.spotlightAngle, item.spotlightSwivel, item.fridgeOpen, item.fridgeHingeSide, isDecorationOpen(item), item.furnitureColor);
  for (const item of options.toys)
    add(item.instanceId, 'toy-' + item.toyId, getPlacedToyDisplaySize(item) * sizeScale, item.offset, false, undefined, getPlacedToyRotationIndex(item), item.rotationDegrees);
  world.objects = world.objects.map(object => placeObjectOnRugs(object, world.objects));
  world.objects = world.objects.map(object => placeObjectOnSurface(object, world.objects, width, false, true));
  world.objects = restoreRoomSupports(world.objects, new Map([...options.decorations, ...options.toys]
    .filter(item => item.support).map(item => [item.instanceId, item.support!])));
  // An arranged toy stays on its support until the player returns it to the floor.
  for (const object of world.objects) if (object.supportId) object.movable = false;
  const findFree = createFloorSearch(world);
  // Land in navigable floor space so the following walk never relocates its start.
  for (const object of world.objects)
    if (object.approach) object.approach = findFree(object.approach);
  const home = catFloorPoint(options.livePositions?.cat ?? roomOffsetToPoint(options.homeOffset ?? { x: 0, y: .12 }, width, height, options.petSize), world);
  world.home = findFree(home);
  if (world.home !== home) world.homeAnchor = home;
  return world;
}

/** Preserve the preferred viewing angle when it is reachable on foot.
 * Behind a barrier, search all remaining approach points together. Trying
 * every angle separately could exhaust the same floor component 64 times. */
function findReachableApproach(start: Vec3, points: Vec3[], world: NativeRoomWorld): Vec3[] | undefined {
  if (!points.length) return;
  const preferred = findRoomPath(start, points[0], world);
  if (pathLength([preferred.at(-1)!, points[0]]) < .001) return preferred;
  return findApproachPath(start, points, world);
}

function findApproachPath(start: Vec3, points: Vec3[], world: NativeRoomWorld, floorOnly = false) {
  if (!points.length) return;
  const route = searchRoomRoute(start, points[0], world, floorOnly ? [] : catRouteLinks(world), points);
  return route.path.length > 1 ? route.path : undefined;
}
/** A nearby three-quarter view is as good as facing the viewer head-on. */
function facingPenalty(heading: number) {
  return Math.max(0, Math.SQRT1_2 - Math.cos(heading - ROOM_VIEW_HEADING));
}
function approachCost(start: Vec3, position: Vec3, heading: number, scale: number) {
  return Math.hypot(start[0] - position[0], start[2] - position[2])
    + 3 * scale * facingPenalty(heading);
}
/** Larger feeding surfaces are reached at their rim, with the body outside. */
export function foodBowlReach(bowl: NativeRoomObject, world: NativeRoomWorld, heading: number): number {
  if (!bowl.solid) return CAT_EATING_REACH * world.catScale;
  // Measure from the circular rim so a diagonal approach to a large dish
  // leaves the same space for the front paws as a head-on approach.
  if (isFoodBowlDecorationId(bowl.modelId))
    return Math.max(CAT_EATING_REACH * world.catScale, foodBowlRadius(bowl) + .54 * world.catScale);
  const x = Math.max(bowl.position[0] - bowl.min[0], bowl.max[0] - bowl.position[0]);
  const z = Math.max(bowl.position[2] - bowl.min[2], bowl.max[2] - bowl.position[2]);
  return Math.max(CAT_EATING_REACH * world.catScale,
    Math.abs(Math.sin(heading)) * x + Math.abs(Math.cos(heading)) * z + Math.min(world.radius, .3 * world.catScale) + .02);
}
/** Face the food from a reachable point, retaining the route already solved. */
export function findFoodBowlApproach(start: Vec3, bowl: NativeRoomObject, world: NativeRoomWorld): Vec3[] | undefined {
  const heading = Math.atan2(bowl.position[0] - start[0], bowl.position[2] - start[2]);
  const candidates: { point: Vec3; cost: number }[] = [];
  for (let i = 0; i < 64; i++) {
    const turn = i % 2 ? (i + 1) / 2 : -i / 2;
    const angle = heading + turn * Math.PI / 32;
    const reach = foodBowlReach(bowl, world, angle);
    const point: Vec3 = [bowl.position[0] - Math.sin(angle) * reach, FLOOR_Y,
      bowl.position[2] - Math.cos(angle) * reach];
    if (!isFree(point, world)) continue;
    // At close range a better camera angle can cost a sideways step and
    // an immediate turn back. Keep the muzzle on its current line to the food.
    if (i === 0 && pathLength([start, point]) <= 2.5 * world.catScale && clearLine(start, point, world))
      return [start, point];
    candidates.push({ point, cost: approachCost(start, point, angle, world.catScale) });
  }
  candidates.sort((a, b) => a.cost - b.cost);
  return findReachableApproach(start, candidates.map(candidate => candidate.point), world);
}
/** Try reachable leaves from free floor positions, including corner approaches. */
export function findPlantApproach(start: Vec3, object: NativeRoomObject, world: NativeRoomWorld): Vec3 | undefined {
  return findPawApproach(start, object.leaves ?? [], .20 * object.scale, world);
}

/** A plant pushed into a corner can hold every blade just past a small cat's
 * paw. Its drooping outer edge is lower and nearer, as when playing from a sofa. */
function plantTipReach(position: Vec3, plant: NativeRoomObject, world: NativeRoomWorld) {
  const c = world.catScale, limit = 1.49 * c + .18 * world.radius + LEAF_EDGE_RADIUS * plant.scale;
  const open = { ...world, radius: .12 * c, objects: world.objects.filter(other => other !== plant) };
  let best: { leaf: number; edge: Vec3; reach: number } | undefined;
  for (const [leaf, contact] of (plant.leaves ?? []).entries()) {
    const edge = restingLeafEdge(plant.position, contact, plant.scale);
    const across = Math.hypot(edge[0] - position[0], edge[2] - position[2]);
    const reach = Math.hypot(across, edge[1] - position[1] - .75 * c);
    if (across < .48 * c || reach > limit || best && reach >= best.reach) continue;
    // Never lean through a neighboring furnishing to touch the blade.
    if (clearLine(position, [edge[0], position[1], edge[2]], open)) best = { leaf, edge, reach };
  }
  return best;
}
function findPlantTipApproach(start: Vec3, plant: NativeRoomObject, world: NativeRoomWorld): Vec3 | undefined {
  const candidates: { position: Vec3; cost: number }[] = [];
  for (const contact of plant.leaves ?? []) {
    const edge = restingLeafEdge(plant.position, contact, plant.scale);
    for (const radius of [.6, .8, 1, 1.2, 1.4]) for (let i = 0; i < 32; i++) {
      const angle = i * Math.PI / 16;
      const position: Vec3 = [edge[0] + Math.sin(angle) * radius * world.catScale, FLOOR_Y,
        edge[2] + Math.cos(angle) * radius * world.catScale];
      const tip = plantTipReach(position, plant, world);
      if (!tip || !isFree(position, world)) continue;
      const heading = Math.atan2(tip.edge[0] - position[0], tip.edge[2] - position[2]);
      candidates.push({ position, cost: tip.reach + .08 * approachCost(start, position, heading, world.catScale) });
    }
  }
  candidates.sort((a, b) => a.cost - b.cost);
  return findApproachPath(start, candidates.map(candidate => candidate.position), world)?.at(-1);
}
/** The blade to lean toward on the floor, when no ordinary swat reaches one. */
function plantFloorTip(position: Vec3, plant: NativeRoomObject, world: NativeRoomWorld) {
  const near = plant.leaves?.some(leaf => pawReach(position, leaf, world)
    < .69 * world.catScale + .20 * plant.scale + .18 * world.radius);
  return near ? undefined : plantTipReach(position, plant, world);
}

/** Retain the plant as the command target. The sofa only supplies the foothold. */
export function findPlantPerch(plant: NativeRoomObject, world: NativeRoomWorld) {
  const candidates = plantPerchCandidates(plant, world);
  if (!candidates.length || findPlantApproach(world.home, plant, world)) return;
  for (const candidate of candidates) {
    const { support, seat } = candidate;
    const front = support.heading + (support.modelId === 'sofaB' ? Math.PI/2 : 0);
    // Launch from in front of this cushion or arm, not the sofa centre.
    for (const distance of [3.4, 3, 3.8, 2.6]) {
      const approach: Vec3 = [seat[0] + Math.sin(front)*distance*world.catScale, FLOOR_Y,
        seat[2] + Math.cos(front)*distance*world.catScale];
      if (!isFree(approach,world) || perchArc(approach,seat,world,support.instanceId) === undefined
        || perchArc(seat,approach,world,support.instanceId) === undefined) continue;
      if (pathLength([findRoomPath(world.home,approach,world).at(-1)!,approach]) < .01)
        return { ...candidate, approach };
    }
  }
}

// Apply the strict furniture-transfer sweep in both directions. An ordinary
// sofa jump ignores the sofa itself, which could cut through a raised arm.
function perchArc(from: Vec3, to: Vec3, world: NativeRoomWorld, supportId: string) {
  return nativeJumpArc(from,to,world,undefined,supportId);
}

export function findHangingToyApproach(start: Vec3, object: NativeRoomObject, world: NativeRoomWorld): Vec3 | undefined {
  // Match the contact radius of the suspended ball. The larger leaf
  // tolerance can leave the paw short when approaching behind the post.
  return findPawApproach(start, [hangingToyPosition(object)], .1 * object.scale, world, object.collisionBoxes, HANGING_TOY_PAD_RADIUS * world.catScale);
}

/** Distance from the nearer shoulder of a cat facing the point. */
function pawReach(position: Vec3, point: Vec3, world: NativeRoomWorld, obstacles?: NativeRoomObject['collisionBoxes']) {
  const heading = Math.atan2(point[0] - position[0], point[2] - position[2]);
  return Math.min(...[-1, 1].map(side => {
    const shoulder: Vec3 = [position[0] + (.4 * Math.sin(heading) + side * .247 * Math.cos(heading)) * world.catScale,
      FLOOR_Y + .79 * world.catScale,
      position[2] + (.4 * Math.cos(heading) - side * .247 * Math.sin(heading)) * world.catScale];
    // A short geometric reach can still put the sisal post between paw and ball.
    if (obstacles?.length) for (let sample = 0; sample <= 16; sample++) {
      const t = sample / 16;
      const paw = shoulder.map((v, k) => v + (point[k] - v) * t);
      if (obstacles.some(box => Math.hypot(...paw.map((v, k) =>
        v - Math.max(box.min[k], Math.min(box.max[k], v)))) < .1 * world.catScale)) return Infinity;
    }
    return Math.hypot(...shoulder.map((v, k) => v - point[k]));
  }));
}
function findPawApproach(start: Vec3, points: Vec3[], targetRadius: number, world: NativeRoomWorld, obstacles?: NativeRoomObject['collisionBoxes'], padRadius = .18 * world.radius): Vec3 | undefined {
  const candidates: { position: Vec3; cost: number }[] = [];
  for (const point of points) for (const radius of [.6, .75, .9, 1.05, 1.2])
    for (let i = 0; i < 64; i++) {
      const angle = i * Math.PI / 32;
      const distance = radius * world.catScale + targetRadius;
      const position: Vec3 = [point[0] + Math.sin(angle) * distance, FLOOR_Y, point[2] + Math.cos(angle) * distance];
      if (!isFree(position, world)) continue;
      const heading = Math.atan2(point[0] - position[0], point[2] - position[2]);
      const reach = pawReach(position, point, world, obstacles);
      if (reach < .69 * world.catScale + targetRadius + padRadius) {
        // Leave room to bend the elbow on a swat. Longer reaches are a
        // fallback for a toy hemmed in by furniture or a wall.
        const extension = obstacles ? Math.max(0, radius - .9) * world.catScale : 0;
        candidates.push({ position, cost: reach + 2 * extension + .08 * approachCost(start, position, heading, world.catScale) });
      }
    }
  // Favor a comfortable paw reach over stopping at the first distant contact edge.
  candidates.sort((a, b) => a.cost - b.cost);
  return candidates.find(({ position }) => pathLength([findRoomPath(start, position, world).at(-1)!, position]) < .01)?.position;
}
/** Only a temporary store preview may move to make room; saved objects stay put. */
export function placeNativePreview(world: NativeRoomWorld, id: string): void {
  const object = world.objects.find(o => o.instanceId === id);
  if (!object || !(object.solid || object.movable || isCatFeederDecorationId(object.modelId)))
    return;
  const center = object.min.map((v, i) => (v + object.max[i]) / 2) as Vec3;
  const half = object.min.map((v, i) => (object.max[i] - v) / 2);
  const clear = (x: number, z: number) => Math.abs(x) + half[0] < 2.3 && Math.abs(z) + half[2] < 2.3
    && world.objects.every(o => o === object || !(o.solid || o.movable) || x + half[0] + .08 < o.min[0] || x - half[0] - .08 > o.max[0] || z + half[2] + .08 < o.min[2] || z - half[2] - .08 > o.max[2]);
  let best: [
    number,
    number
  ] | undefined, distance = Infinity;
  for (let x = -2.1; x <= 2.1; x += .15)
    for (let z = -2.1; z <= 2.1; z += .15) {
      // Favor the foreground so a small new item is not hidden by taller
      // furnishings even when their floor footprints do not overlap.
      const d = Math.hypot(x - .8, z - 1.4);
      if (d < distance && clear(x, z)) {
        best = [x, z];
        distance = d;
      }
    }
  if (!best && isSeatingSofaDecorationId(object.modelId)) {
    // In a furnished room a second sofa often won't fit. Try the new
    // upholstery in the existing seat's footprint in this preview only.
    const seat = world.objects.find(o => o !== object && isSeatingSofaDecorationId(o.modelId));
    if (seat) {
      const front = (o: NativeRoomObject) => o.modelId === 'sofaB' ? Math.PI / 2 : 0;
      const heading = seat.heading + front(seat) - front(object);
      const pose = transformRoomObject(object, seat.position, heading);
      const fit = Math.min(1, ...[0, 2].map(i => (seat.max[i] - seat.min[i]) / (pose.max[i] - pose.min[i])));
      const scale = object.scale * fit;
      const position = seat.position.map((v, i) => i === 1 ? v :
        (seat.min[i] + seat.max[i]) / 2 - ((pose.min[i] + pose.max[i]) / 2 - v) * fit) as Vec3;
      const hidden = new Set(roomSupportGroup(world.objects, [seat.instanceId]));
      world.objects = world.objects.filter(o => !hidden.has(o) && o !== object);
      world.objects.push(transformRoomObject(object, position, heading, scale));
      world.home = nearestFree(world.home, world);
    }
    return;
  }
  if (!best)
    return;
  const shift = [best[0] - center[0], 0, best[1] - center[2]];
  for (let axis = 0; axis < 3; axis++) {
    object.position[axis] += shift[axis];
    object.min[axis] += shift[axis];
    object.max[axis] += shift[axis];
    for (const box of object.collisionBoxes ?? []) {
      box.min[axis] += shift[axis];
      box.max[axis] += shift[axis];
    }
  }
  if (object.seat)
    object.seat = object.seat.map((v, i) => v + shift[i]) as Vec3;
  if (object.approach)
    object.approach = object.approach.map((v, i) => v + shift[i]) as Vec3;
  world.home = nearestFree(world.home, world);
}
/** Validate the same arc that the native actor will play, including recovery
 * refreshes which must preserve the original airborne trajectory. */
function nativeJumpArc(start: Vec3, target: Vec3, world: NativeRoomWorld, ignoreId?: string, fromSupportId?: string, landingHeading?: number): CatJumpPlan | undefined {
  const furniture = world.objects.find(object=>object.instanceId===ignoreId && isFurniturePerch(object.modelId) && !object.opened);
  const kitchenChair = world.objects.find(object=>object.instanceId===ignoreId && isKitchenChairDecorationId(object.modelId));
  if (furniture && Math.hypot(start[0]-target[0],start[2]-target[2])>4*world.catScale) return undefined;
  const delta = target[1] - start[1];
  const minimum = Math.max(.35 * world.catScale, Math.abs(delta) * .25 + .06 * world.catScale);
  const preferred = delta > 0 ? catClimbArc(delta, world.catScale) : minimum;
  // The straight clip has a fixed flight fraction. Try a relaxed jump first,
  // then economise under shelves, then add clearance for taller obstacles.
  const attempt = (height: number, tight = false) => {
    const plan = planCatJump(start, target, height, world.catScale, { maxFlight: .75, tight });
    if (plan && isNativeJumpAtHeightClear(start, target, world, ignoreId, plan.arcHeight, fromSupportId, landingHeading)) return plan;
  };
  const flight = attempt(Math.max(minimum, preferred)) ?? attempt(minimum, true);
  if (flight) return flight;
  if (furniture || kitchenChair || fromSupportId) {
    for (const rise of [.5, .7, .9, 1.15, 1.4]) {
      const height = rise * world.catScale;
      if (height <= minimum) continue;
      const higher = attempt(height);
      if (higher) return higher;
    }
  }
  return undefined;
}
function isNativeJumpClear(start: Vec3, target: Vec3, world: NativeRoomWorld, ignoreId?: string): boolean {
  return nativeJumpArc(start,target,world,ignoreId)!==undefined;
}

/** Face the first floor stride while the paws are still airborne. */
export function planLandingWalk(jump: NativeTravel, walk: NativeTravel, world: NativeRoomWorld, supportId?: string): NativeTravel {
  if (walk.blocked) return jump;
  const from = jump.path[0], landing = jump.path[jump.path.length - 1];
  const landingLook = walk.path.find(p => Math.hypot(p[0]-landing[0], p[2]-landing[2]) > .25*world.catScale);
  const support = world.objects.find(object => object.instanceId === supportId);
  if (!landingLook || !support || !(isCatSeatDecorationId(support.modelId) || isKitchenChairDecorationId(support.modelId))
    || landing[1] > FLOOR_Y + .001 || from[1] <= landing[1]
    || walk.legs?.[0] && (walk.legs[0].kind !== 'walk' || walk.legs[0].animation)) return { ...jump, landingLook };
  const heading = Math.atan2(landing[0]-from[0], landing[2]-from[2]);
  const turn = Math.atan2(landingLook[0]-landing[0], landingLook[2]-landing[2]) - heading;
  const angle = Math.atan2(Math.sin(turn), Math.cos(turn));
  if (Math.abs(angle) < .05) return { ...jump, landingLook };
  const landingHeading = heading + Math.max(-Math.PI/3, Math.min(Math.PI/3, angle));
  // Recheck the turned head against the arms, back and neighboring furniture.
  const flight = nativeJumpArc(from, landing, { ...world, ...jump.navigation }, undefined, support.instanceId, landingHeading);
  if (!flight) return { ...jump, landingLook };
  return { ...jump, landingLook, landingHeading, ...flight };
}

function isNativeJumpAtHeightClear(start: Vec3, target: Vec3, world: NativeRoomWorld, ignoreId: string | undefined, height: number, fromSupportId?: string, landingHeading?: number): boolean {
  // A tucked jumping cat has the same body clearance on every furnishing.
  // Floor approaches still reserve their normal walking footprint.
  const radius = Math.min(world.radius,.55 * world.catScale);
  const kitchenChair = world.objects.find(object=>object.instanceId===ignoreId && isKitchenChairDecorationId(object.modelId));
  const gathered = kitchenChair && supportStance(kitchenChair, world);
  const gatheredRadius = gathered ? Math.min(radius, world.catScale * (.08 + Math.hypot(
    .43 * gathered.stance, .215 * gathered.width))) : radius;
  const furniture = !!fromSupportId || world.objects.some(object=>object.instanceId===ignoreId && isFurniturePerch(object.modelId) && !object.opened);
  const samples = furniture ? Math.max(100,Math.ceil((pathLength([start,target])+2*height)/(4*world.catScale))*100) : 40;
  for (let i = 0; i <= samples; i++) {
    // Check endpoints first: no higher arc can fix a blocked head at landing.
    const t = i===0 ? 0 : i===1 ? 1 : (i-1)/samples;
    const p = catJumpPoint(start, target, t, height, true);
    const aim=catJumpAim(start,target,t,landingHeading);
    const forwardX=Math.sin(aim.heading+aim.headTurn),forwardZ=Math.cos(aim.heading+aim.headTurn);
    if (fromSupportId && (Math.abs(p[0])+radius>2.35 || Math.abs(p[2])+radius>2.35
      || Math.abs(p[0]+forwardX*.70*world.catScale)+.32*world.catScale>2.35
      || Math.abs(p[2]+forwardZ*.70*world.catScale)+.32*world.catScale>2.35)) return false;
    if (world.objects.some(o => (o.solid || isFurniturePerch(o.modelId) && o.collidable) && (o.instanceId !== ignoreId || isFurniturePerch(o.modelId) && !o.opened || fromSupportId)
      && [...(o.collisionBoxes?.length ? o.collisionBoxes : [o]),...(o.interactionBoxes ?? [])].some((box, index) => {
        const own = o.instanceId === ignoreId || o.instanceId === fromSupportId;
        // At a small dining seat the paws gather beneath the torso. A nearby
        // tabletop below the belly must clear those gathered legs, rather than
        // the full walking envelope used while approaching on the floor.
        const gatheredLegs = kitchenChair?.seat && p[1] >= kitchenChair.seat[1] - .02 * world.catScale
          && box.max[1] <= kitchenChair.seat[1] + .45 * world.catScale;
        const clearance = own ? .285*world.catScale : gatheredLegs ? gatheredRadius : radius;
        // A support is contact only when the paws have risen above it. Lift
        // over the seat/table edge instead of passing through its front board.
        if (own && box.max[1]<=p[1]+.025*world.catScale) return false;
        const body = p[1] < box.max[1] && p[1] + (own ? 1.25 : .8)*world.catScale > box.min[1]
          && Math.hypot(p[0] - Math.max(box.min[0], Math.min(box.max[0], p[0])), p[2] - Math.max(box.min[2], Math.min(box.max[2], p[2]))) < clearance
          && (!NATIVE_MODEL_CATALOG[o.modelId] || index >= (o.collisionBoxes?.length ?? 1) || nativeObstacleDistance(p,o,index)<clearance);
        if (body) return true;
        // The head leads the flight. A root-only cylinder would let it land
        // inside a tall backrest; these chairs need a clear side approach.
        if (!furniture || box.max[1]<=p[1]+.75*world.catScale || box.min[1]>=p[1]+1.5*world.catScale) return false;
        return [.45,.70].some(lead=>{
          const head: Vec3 = [p[0]+forwardX*lead*world.catScale,p[1],p[2]+forwardZ*lead*world.catScale], radius=.32*world.catScale;
          return Math.hypot(head[0]-Math.max(box.min[0],Math.min(box.max[0],head[0])),head[2]-Math.max(box.min[2],Math.min(box.max[2],head[2])))<radius
            && (!NATIVE_MODEL_CATALOG[o.modelId] || index>=(o.collisionBoxes?.length ?? 1) || nativeObstacleDistance(head,o,index)<radius);
        });
      }))) return false;
  }
  return true;
}
/** A seat needs both a reachable floor point and a clear flight to its cushion.
 * Search exposed sides instead of moving a blocked anchor to an arbitrary
 * nearby floor point. Keep the chosen point for the exit. */
export function findSeatApproach(start: Vec3, object: NativeRoomObject, world: NativeRoomWorld, fromSupport = false): Vec3 | undefined {
  if (!object.seat || !object.approach) return undefined;
  const furniture = CAT_FURNITURE[object.modelId];
  const kitchenChair = isKitchenChairDecorationId(object.modelId), kitchenPerch = isKitchenPerchDecorationId(object.modelId);
  const chair = kitchenChair || !!furniture && !furniture.allSides, worktop = kitchenPerch || !!furniture?.allSides;
  const roundBed = object.modelId.startsWith('bed-') && isCatPetBedId(object.modelId.slice(4));
  const allSides = worktop || roundBed;
  if (kitchenChair || kitchenPerch || object.cupboard) world = kitchenNavigationWorld(world);
  const seat = object.seat;
  const front = object.heading + (furniture?.front ?? (object.modelId === 'sofaB' ? Math.PI / 2 : 0));
  const drawerFront = (object.drawer || object.cupboard) && object.interactionBoxes?.length ? Math.max(...object.interactionBoxes.map(box => Math.max(
    ...[box.min[0],box.max[0]].flatMap(x=>[box.min[2],box.max[2]].map(z=>(x-seat[0])*Math.sin(front)+(z-seat[2])*Math.cos(front)))))) + world.radius + .05 : undefined;
  const candidates = drawerFront === undefined ? [object.approach] : [[seat[0]+Math.sin(front)*drawerFront,FLOOR_Y,seat[2]+Math.cos(front)*drawerFront] as Vec3,object.approach];
  const rockingChair = isRockingChair(object.modelId);
  const fartherApproaches: Vec3[] = [];
  // A dining chair faces its table, so the cat often needs a side approach.
  // Worktops and round pet beds have no backrest limiting their entry side.
  // Every candidate still needs a clear floor route and an entrance/exit arc.
  for (let i = 0; i < (allSides ? 37 : chair ? 19 : 25); i++) {
    // Tall-backed seats are usually entered sideways. Try those exposed
    // sides first instead of sweeping every blocked front-facing angle.
    const turn = furniture && !furniture.allSides ? (i%2 ? -1 : 1)*(9-Math.floor(i/2))
      : i % 2 ? (i + 1) / 2 : -i / 2;
    const angle = front + turn * Math.PI / (chair || allSides ? 18 : 36);
    const x = Math.sin(angle), z = Math.cos(angle), clearance = world.radius + .04;
    const edge = Math.min(Math.abs(x) < 1e-6 ? Infinity : ((x > 0 ? object.max[0] + clearance : object.min[0] - clearance) - seat[0]) / x,
      Math.abs(z) < 1e-6 ? Infinity : ((z > 0 ? object.max[2] + clearance : object.min[2] - clearance) - seat[2]) / z);
    // Keep ordinary rocking-chair approaches first. In a crowded room the
    // bowl can occupy the near end of an otherwise clear takeoff line.
    for (const extra of furniture || rockingChair ? [0,.5,1,1.5] : [0]) {
      const reach = edge + extra * world.catScale;
      const fallback = rockingChair && extra > 0;
      if (fallback && reach > 4 * world.catScale) continue;
      (fallback ? fartherApproaches : candidates).push([seat[0] + x * reach, FLOOR_Y, seat[2] + z * reach]);
    }
  }
  candidates.push(...fartherApproaches);
  if (furniture?.allSides && !fromSupport) {
    // An open top can be entered from any side. Take the near one instead
    // of circling to the front and walking the same loop back afterwards.
    const reach = (p: Vec3) => Math.hypot(p[0] - start[0], p[2] - start[2]);
    candidates.sort((a, b) => reach(a) - reach(b));
  }
  const origin = fromSupport ? world.home : start;
  const takeoffs: Vec3[] = [];
  for (const point of candidates) {
    if (!isFree(point, world) || !isNativeJumpClear(point, seat, world, object.instanceId)
      || !isNativeJumpClear(seat, point, world, object.instanceId)) continue;
    // An elevated source is not a floor-route origin. Keep the destination's
    // later exit connected to the room instead of an isolated floor pocket.
    if (!takeoffs.length && hasNativeArrived(findRoomPath(origin, point, world).at(-1)!, point)) return point;
    takeoffs.push(point);
  }
  // A transfer needs an exit on foot. Hopping back across the destination
  // itself would make an isolated floor pocket appear reachable.
  return findApproachPath(origin, takeoffs, world, fromSupport)?.at(-1);
}

// A sit or transfer can put the cat off-centre, between trail markers.
// Check the same paw footprint used by that activity before allowing
// a saved trail to start there, including after a furniture move.
export function supportsCatSeat(object: NativeRoomObject, at: Vec3, world: NativeRoomWorld) {
  if (!object.seat || object.opened || object.fridgeOpen) return false;
  if (pathLength([object.seat,at]) < .001) return true;
  if (!catTransferSupport(object) || at[0]<object.min[0] || at[0]>object.max[0] ||
    at[2]<object.min[2] || at[2]>object.max[2]) return false;
  const heading = object.heading + (CAT_FURNITURE[object.modelId]?.front ?? 0);
  return catTransferPawsFit(at,heading,object,world) ||
    (heading !== object.seatHeading && catTransferPawsFit(at,object.seatHeading ?? object.heading,object,world));
}

// Use the same checked takeoff and seat clearance as an ordinary
// sit command. A dismount arc cannot be played backwards.
export function seatMount(foot: Vec3, target: Vec3, world: NativeRoomWorld) {
  const seat = world.objects.find(o => supportsCatSeat(o,target,world));
  if (seat) return nativeJumpArc(foot, target, world, seat.instanceId);
}

// Narrow seats can require the same gathered stance used on the way up.
// Only use that clearance at the seat the cat actually occupies.
export function seatDismount(start: Vec3, world: NativeRoomWorld) {
  const seat = world.objects.find(o => supportsCatSeat(o,start,world));
  if (!seat) return;
  const end = findSeatApproach(start, { ...seat, seat: start }, world, true);
  if (!end) return;
  const flight = nativeJumpArc(start, end, world, seat.instanceId);
  if (flight) return { end, flight };
}

/** Kitchen passages need the head/torso envelope, rather than a circle large
 * enough to contain the extended walking tail in every orientation. */
function kitchenNavigationWorld(world: NativeRoomWorld): NativeRoomWorld {
  return { ...world, radius: Math.min(world.radius, .55 * world.catScale), kitchenNavigation: true };
}

/** Keep the paws inside a dry worktop and clear of mixers, lamps and taps. */
function kitchenPerchPoints(object: NativeRoomObject, world: NativeRoomWorld): Vec3[] {
  const pawRadius = .4 * world.catScale, radius = .55 * world.catScale, points: Vec3[] = [];
  for (const top of NATIVE_MODEL_CATALOG[object.modelId]?.supportSurfaces ?? []) {
    const minX = top.min[0] * object.scale + pawRadius, maxX = top.max[0] * object.scale - pawRadius;
    const minZ = top.min[2] * object.scale + pawRadius, maxZ = top.max[2] * object.scale - pawRadius;
    if (maxX < minX || maxZ < minZ) continue;
    for (const x of [.5, .25, .75, 0, 1]) for (const z of [.5, 0, 1]) {
      const p = rotate([minX + (maxX - minX) * x, top.max[1] * object.scale + .003, minZ + (maxZ - minZ) * z], object.heading)
        .map((v, i) => v + object.position[i]) as Vec3;
      if (Math.abs(p[0]) > 2.32 - radius || Math.abs(p[2]) > 2.32 - radius) continue;
      const blocked = world.objects.some(other => (other.collidable ?? other.solid) &&
        (other.collisionBoxes ?? [other]).some(box => box.max[1] > p[1] + .01 && box.min[1] < p[1] + .9 * world.catScale
          && Math.hypot(p[0] - Math.max(box.min[0], Math.min(box.max[0], p[0])),
            p[2] - Math.max(box.min[2], Math.min(box.max[2], p[2]))) < radius));
      if (!blocked) points.push(p);
    }
  }
  return points;
}

/** The tap itself is never a landing point. Reserve a separate dismount
 * into the aisle, including when a new command interrupts the inspection. */
export function findTapVisit(sink: NativeRoomObject, room: NativeRoomWorld) {
  const world = kitchenNavigationWorld(room);
  const route = climbToWorktop(world.home, sink, world);
  if (!route) return;
  const seat = route.path.at(-1)!;
  const approach = findSeatApproach(world.home, { ...sink, seat, approach: [
    seat[0]+Math.sin(sink.heading)*2.5*world.catScale, FLOOR_Y, seat[2]+Math.cos(sink.heading)*2.5*world.catScale,
  ] }, world);
  if (!approach) return;
  const heading = Math.atan2(sink.position[0]-seat[0], sink.position[2]-seat[2]);
  return { seat, approach, heading, route };
}

function findKitchenIslandPerch(start: Vec3, object: NativeRoomObject, world: NativeRoomWorld): { seat: Vec3; approach: Vec3 } | undefined {
  for (const seat of kitchenPerchPoints(object, world)) {
    const approach = findSeatApproach(start, { ...object, seat }, world);
    if (approach) return { seat, approach };
  }
  return undefined;
}

/** A round dining cushion has usable space beside its centre. Keep every pad
 * supported while looking for a landing clear of the adjacent table edge. */
function findKitchenChairPerch(start: Vec3, object: NativeRoomObject, world: NativeRoomWorld): { seat: Vec3; approach: Vec3 } | undefined {
  if (!object.seat) return undefined;
  for (const z of [0,.04,.08,-.04]) for (const x of [0,-.04,.04,-.08,.08]) {
    const shift=rotate([x*object.scale,0,z*object.scale],object.heading);
    const seat=object.seat.map((value,i)=>value+shift[i]) as Vec3;
    if (!catTransferPawsFit(seat,object.seatHeading ?? object.heading,object,world)) continue;
    const approach=findSeatApproach(start,{...object,seat},world);
    if (approach) return {seat,approach};
  }
  return undefined;
}

/** Fit paws on an authored seat/top, then exclude backs, arms and placed props.
 * Try exposed parts of a table instead of requiring its exact center. */
export function findFurniturePerch(start: Vec3, object: NativeRoomObject, world: NativeRoomWorld,
  acceptSeat?: (seat: Vec3) => boolean): { seat: Vec3; approach: Vec3 } | undefined {
  if(object.opened)return undefined;
  const furniture = CAT_FURNITURE[object.modelId] ?? (acceptSeat && catTransferSupport(object) ? {
    front: (object.seatHeading ?? object.heading)-object.heading, allSides: false,
    surfaces: catSupportSurfaces(object),
  } : undefined);
  if (!furniture) return undefined;
  const pawRadius = .28*world.catScale, bodyRadius = .55*world.catScale;
  const pawPad = .08*world.catScale/object.scale;
  const { stance, width } = supportStance(object, world, furniture.surfaces);
  const pawDepth = acceptSeat ? [-.43*stance,.40*stance] : [-.271,.425];
  const paws = [-.215,.215].flatMap(x=>pawDepth.map(z=>rotate([x*width*world.catScale/object.scale,0,z*world.catScale/object.scale],furniture.front)));
  const fractions = (axis: number) => acceptSeat || furniture.allSides || Math.abs(axis)<.5 ? [.5,.25,.75,.125,.875,0,1]
    : axis>0 ? [1,.875,.75,.5,.25,.125,0] : [0,.125,.25,.5,.75,.875,1];
  // On both orientations of the sage sofa, land opposite the throw pillow
  // first so the cat has room to pivot. GLB mesh order can change on export.
  const surfaces = object.modelId === 'sofaA' || object.modelId === 'sofaB'
    ? [...furniture.surfaces].sort((a, b) => object.modelId === 'sofaA'
      ? a.max[0] - b.max[0] : b.min[2] - a.min[2])
    : furniture.surfaces;
  let farSide: { seat: Vec3; approach: Vec3 } | undefined, tried = 0;
  const reach = (p: Vec3) => Math.hypot(p[0]-start[0],p[2]-start[2]);
  for (const top of surfaces) {
    const minX=top.min[0]-Math.min(...paws.map(p=>p[0]))+pawPad,maxX=top.max[0]-Math.max(...paws.map(p=>p[0]))-pawPad;
    const minZ=top.min[2]-Math.min(...paws.map(p=>p[2]))+pawPad,maxZ=top.max[2]-Math.max(...paws.map(p=>p[2]))-pawPad;
    if (minX>maxX || minZ>maxZ) continue;
    for (const u of fractions(Math.sin(furniture.front))) for (const v of fractions(Math.cos(furniture.front))) {
      const x=minX+(maxX-minX)*u,z=minZ+(maxZ-minZ)*v;
      if (paws.some(p=>top.footprint.some((a,i,poly)=>{const b=poly[(i+1)%poly.length],dx=b[0]-a[0],dz=b[1]-a[1];
        return (dx*(z+p[2]-a[1])-dz*(x+p[0]-a[0]))/Math.hypot(dx,dz)<pawPad-1e-6;}))) continue;
      const seat=rotate([x,top.max[1],z],object.heading).map((value,i)=>object.position[i]+value*object.scale) as Vec3;
      if (seat[1]<FLOOR_Y+.06*world.catScale || seat[1]-FLOOR_Y>catJumpReach(2.4,world.catScale) || Math.abs(seat[0])>2.32-pawRadius || Math.abs(seat[2])>2.32-pawRadius) continue;
      const occupied=world.objects.some(other=>(other.collidable ?? other.solid) &&
        [...(other.collisionBoxes ?? [other]),...(other.interactionBoxes ?? [])].some((box,index)=>{
          if (box.max[1]<=seat[1]+.025*world.catScale || box.min[1]>=seat[1]+1.25*world.catScale) return false;
          const radius=other.instanceId===object.instanceId?pawRadius:bodyRadius;
          const broad=Math.hypot(seat[0]-Math.max(box.min[0],Math.min(box.max[0],seat[0])),seat[2]-Math.max(box.min[2],Math.min(box.max[2],seat[2])));
          return broad<radius && (!NATIVE_MODEL_CATALOG[other.modelId] || index>=(other.collisionBoxes?.length ?? 1) || nativeObstacleDistance(seat,other,index)<radius);
        }));
      if (occupied) continue;
      if (acceptSeat && !acceptSeat(seat)) continue;
      const approach=findSeatApproach(start,{...object,seat},world,!!acceptSeat);
      if (!approach) continue;
      // A vase can leave the middle reachable only from behind an open
      // tabletop. Prefer another clear spot over circling the furniture.
      if (acceptSeat || !furniture.allSides || reach(approach)<=reach(seat)) return {seat,approach};
      farSide ??= {seat,approach};
      if (++tried>=8) return farSide;
    }
  }
  return farSide;
}

function catTransferSupport(object: NativeRoomObject): boolean {
  return !!object.seat && !object.bathroom && !object.opened
    && (isFurniturePerch(object.modelId) || isSeatingSofaDecorationId(object.modelId)
      || isRockingChair(object.modelId) || isKitchenChairDecorationId(object.modelId)
      || isKitchenIslandDecorationId(object.modelId) || !!object.bed);
}

/** Seat cushions are support planes too; backs, arms and cushions behind the
 * cat remain obstacles. Generic furniture already has mesh-derived polygons. */
function catSupportSurfaces(object: NativeRoomObject) {
  if (CAT_FURNITURE[object.modelId]) return CAT_FURNITURE[object.modelId].surfaces;
  const height=(object.seat![1]-object.position[1])/object.scale;
  const surfaces=(NATIVE_MODEL_CATALOG[object.modelId]?.collisionBoxes ?? []).filter(box=>Math.abs(box.max[1]-height)<.03)
    .map(box=>({ ...box, footprint: box.footprint ?? [[box.min[0],box.min[2]],[box.max[0],box.min[2]],
      [box.max[0],box.max[2]],[box.min[0],box.max[2]]] }));
  // A paw can bridge the narrow seam between adjacent sofa cushions. Add
  // only that seam, preserving the outside edges and any genuinely open gaps.
  if (isSeatingSofaDecorationId(object.modelId)) for(const axis of [0,2]) {
    const across=2-axis;
    for (const a of [...surfaces]) for (const b of [...surfaces]) {
      if (a === b || b.min[axis] < a.max[axis] || b.min[axis] - a.max[axis] > .04
        || Math.abs(a.min[across]-b.min[across]) > .005 || Math.abs(a.max[across]-b.max[across]) > .005) continue;
      const min=[Math.max(a.min[0],b.min[0]),height,Math.max(a.min[2],b.min[2])],max=[Math.min(a.max[0],b.max[0]),height,Math.min(a.max[2],b.max[2])];
      // Candidate generation also needs the joined rectangle: otherwise a
      // cat spanning two cushions is rejected before its pads are tested.
      min[axis]=a.min[axis];max[axis]=b.max[axis];
      surfaces.push({min,max,footprint:[[min[0],min[2]],[max[0],min[2]],[max[0],max[2]],[min[0],max[2]]]});
    }
  }
  return surfaces;
}

/** Measure a support once for both the fore/aft and lateral paw spacing. */
function supportStance(object: NativeRoomObject, world: NativeRoomWorld, surfaces = catSupportSurfaces(object)) {
  if (!surfaces.length) return { stance: 1, width: 1 };
  const span = (axis: number) => (Math.max(...surfaces.map(s => s.max[axis]))
    - Math.min(...surfaces.map(s => s.min[axis]))) * object.scale / world.catScale;
  const size = Math.min(span(0), span(2));
  const chair = isKitchenChairDecorationId(object.modelId);
  const length = (Math.sqrt(Math.max(0, size * size - .59 * .59)) - .16) / .86;
  const width = chair ? (size - .16) / .95 : (size - .18) / .43;
  return { stance: Math.max(chair ? .35 : .65, Math.min(1, length)), width: Math.max(.45, Math.min(1, width)) };
}

function transferStance(object: NativeRoomObject | undefined, world: NativeRoomWorld) {
  return object && catTransferSupport(object) ? supportStance(object, world) : { stance: 1, width: 1 };
}

/** Test each round paw pad against the support union. A square around a paw
 * reserves empty diagonal corners and can wrongly reject a rotated seat. */
function catTransferPawsFit(at: Vec3, heading: number, object: NativeRoomObject, world: NativeRoomWorld): boolean {
  const surfaces = catSupportSurfaces(object);
  const { stance, width } = supportStance(object, world, surfaces);
  const pad = .08 * world.catScale;
  return [-.215,.215].every(x=>[-.43,.40].every(z=>Array.from({length:16},(_,i)=>i*Math.PI/8).every(angle=>{
    const px=Math.cos(angle)*pad,pz=Math.sin(angle)*pad;
    const p=rotate([x*world.catScale*width+px,0,z*world.catScale*stance+pz],heading);
    const dx=(at[0]+p[0]-object.position[0])/object.scale,dz=(at[2]+p[2]-object.position[2])/object.scale;
    const local=rotate([dx,0,dz],-object.heading);
    return surfaces.some(top=>Math.abs(top.max[1]*object.scale+object.position[1]-at[1])<.035*world.catScale
      && top.footprint.every((a,i,poly)=>{const b=poly[(i+1)%poly.length];
        return (b[0]-a[0])*(local[2]-a[1])-(b[1]-a[1])*(local[0]-a[0])>=-1e-6;}));
  })));
}

/** A place on the sofa that leaves room for the others, facing out or towards
 * the selected screen. The residents keep to the ends, so the middle is best
 * when three fit. A small sofa has one place at each end. */
export function sharedSofaSeat(world: NativeRoomWorld, sofaId: string, screenId?: string, taken: Vec3[] = []) {
  const sofa = world.objects.find(item => item.instanceId === sofaId);
  if (!sofa?.seat || !isSeatingSofaDecorationId(sofa.modelId)) return;
  const cushion = cushionBounds(sofa);
  if (!cushion) return;
  const { middle, front } = cushion, width = cushion.right - cushion.left;
  const screen = screenId && world.objects.find(item => item.instanceId === screenId);
  if (screenId && !screen) return;
  const end = width / 2 - .26;
  const places = width >= 1.48 ? [0, -end, end] : width > .95 ? [-end, end] : [0];
  for (const side of places) {
    const seatPosition: Vec3 = [middle[0] + side * Math.cos(front), middle[1], middle[2] - side * Math.sin(front)];
    const seatHeading = screen ? Math.atan2((screen.min[0] + screen.max[0]) / 2 - seatPosition[0],
      (screen.min[2] + screen.max[2]) / 2 - seatPosition[2]) : front;
    if (taken.some(p => Math.hypot(p[0] - seatPosition[0], p[2] - seatPosition[2]) < .43)) continue;
    if (!catTransferPawsFit(seatPosition, seatHeading, sofa, world)) continue;
    const covered = world.objects.some(other => other.supportId === sofaId
      && Math.hypot(seatPosition[0] - Math.max(other.min[0], Math.min(other.max[0], seatPosition[0])),
        seatPosition[2] - Math.max(other.min[2], Math.min(other.max[2], seatPosition[2]))) < .6 * world.catScale);
    if (!covered) return { seatPosition, seatHeading };
  }
}

/** Choose a planted swatting pose and an unobstructed roll off the front of the sofa. */
export function findSofaBallPlay(ball: NativeRoomObject, world: NativeRoomWorld) {
  const sofa = world.objects.find(item => item.instanceId === ball.supportId);
  if (!sofa?.seat || !isSeatingSofaDecorationId(sofa.modelId) || !/^toy-(orange|blue|pink)Ball$/.test(ball.modelId)) return;
  const start = ball.min.map((v, i) => (v + ball.max[i]) / 2) as Vec3;
  const radius = roomToyRadius(ball), height = ball.min[1] - .002;
  const front = sofa.heading + (sofa.modelId === 'sofaB' ? Math.PI / 2 : 0);
  if (!hasRoomItemSupport(ball, world.objects)) return;
  const obstacles = world.objects.filter(o => o.instanceId !== ball.instanceId && o.collidable);
  const clear = (point: Vec3, radius: number) => obstacles.every(object => {
    if (point.some((v, i) => v < object.min[i] - radius || v > object.max[i] + radius)) return true;
    const local = rotate(point.map((v, i) => (v - object.position[i]) / object.scale) as Vec3, -object.heading);
    const model = NATIVE_MODEL_CATALOG[object.modelId];
    return (model.collisionBoxes ?? [model]).every(box => {
      const distance = Math.hypot(...local.map((v, i) => Math.max(box.min[i] - v, v - box.max[i], 0)));
      return distance * object.scale >= radius - .004;
    });
  });
  const cushions = NATIVE_MODEL_CATALOG[sofa.modelId].supportSurfaces?.filter(surface => surface.kind === 'seat') ?? [];
  const onCushion = (point: Vec3) => {
    const local = rotate(point.map((v, i) => (v - sofa.position[i]) / sofa.scale) as Vec3, -sofa.heading);
    return cushions.some(top => surfaceContains(top, local[0], local[2]));
  };
  for (const spread of [0, .4, -.4, .8, -.8]) {
    const direction = front + spread;
    const along = (distance: number, y: number): Vec3 => [start[0] + Math.sin(direction) * distance, y, start[2] + Math.cos(direction) * distance];
    let distance = 0;
    while (distance < 4 && onCushion(along(distance, start[1]))) distance += .035;
    const edge = along(distance + radius, start[1]);
    for (const range of [1.1, .72, .48]) {
      const end = along(distance + radius + range, FLOOR_Y + radius);
      if (Math.max(Math.abs(end[0]), Math.abs(end[2])) + radius > 2.32) continue;
      const roll = { ballId: ball.instanceId, sofaId: sofa.instanceId, start, edge, end };
      if (!Array.from({ length: 41 }, (_, i) => i / 40).every(t => clear(sofaBallPosition(roll, t), radius))) continue;
      const headings = [0, .7, -.7, 1.35, -1.35, 2, -2].map(turn => direction + turn);
      headings.sort((a, b) => facingPenalty(a) - facingPenalty(b));
      // Near a cushion seam, a shorter side-on stance can keep all
      // four pads supported while the leading paw still reaches the ball.
      const attempts = headings.map(angle => ({ angle, reach: radius + .61 * world.catScale }));
      for (const side of [-1, 1]) attempts.push({ angle: front + side * Math.PI / 2, reach: radius + .50 * world.catScale });
      for (const { angle, reach } of attempts) {
        const seat: Vec3 = [start[0] - Math.sin(angle) * reach, height, start[2] - Math.cos(angle) * reach];
        if (!catTransferPawsFit(seat, angle, sofa, world)
          || !clear([seat[0], height + .48 * world.catScale, seat[2]], .35 * world.catScale)) continue;
        const approach = findSeatApproach(world.home, { ...sofa, seat }, world);
        if (approach && findPawApproach(approach, [end], radius, world)) return { roll, seat, approach, heading: angle };
      }
    }
  }
}

function furnitureTransferArc(start: Vec3, seat: Vec3, source: NativeRoomObject, target: NativeRoomObject, world: NativeRoomWorld, landingHeading?: number, launchHeading?: number): CatJumpPlan | undefined {
  if (!catTransferSupport(source) || !catTransferSupport(target)) return undefined;
  const distance=Math.hypot(seat[0]-start[0],seat[2]-start[2]);
  if (distance<.4*world.catScale || distance>4*world.catScale || Math.abs(seat[1]-start[1])>catJumpReach(1.65,world.catScale)) return undefined;
  const heading=Math.atan2(seat[0]-start[0],seat[2]-start[2]);
  if (landingHeading!==undefined && Math.abs(Math.atan2(Math.sin(landingHeading-heading),Math.cos(landingHeading-heading)))>Math.PI/6+1e-6) return undefined;
  if (!catTransferPawsFit(start,heading,source,world) || !catTransferPawsFit(seat,landingHeading ?? heading,target,world)) return undefined;
  // A narrow shelf may support the final heading but leave no room to turn
  // there. Validate the planted turn too, before offering a direct transfer.
  if (launchHeading!==undefined) {
    const turn=Math.atan2(Math.sin(heading-launchHeading),Math.cos(heading-launchHeading));
    const samples=Math.max(1,Math.ceil(Math.abs(turn)/(Math.PI/12)));
    for(let i=0;i<=samples;i++) if(!catTransferPawsFit(start,launchHeading+turn*i/samples,source,world)) return undefined;
  }
  return nativeJumpArc(start,seat,world,target.instanceId,source.instanceId,landingHeading);
}

/** A supported task can take the next clear seat directly, without visiting
 * the floor. Keep a validated floor exit for the destination's later return. */
export function findFurnitureTransfer(start: Vec3, sourceId: string, targetId: string, world: NativeRoomWorld, launchHeading?: number) {
  const source=world.objects.find(o=>o.instanceId===sourceId),target=world.objects.find(o=>o.instanceId===targetId);
  if (!source || !target || sourceId===targetId || !catTransferSupport(source) || !catTransferSupport(target)) return undefined;
  // Prefer any straight landing before trying a small, planned adjustment.
  for (const adjustment of [0,-Math.PI/6,Math.PI/6]) {
    let arcHeight: number | undefined,heading: number | undefined;
    const perch=findFurniturePerch(start,target,world,seat=>{
      heading=Math.atan2(seat[0]-start[0],seat[2]-start[2])+adjustment;
      arcHeight=furnitureTransferArc(start,seat,source,target,world,heading,launchHeading)?.arcHeight;
      return arcHeight!==undefined;
    });
    if (perch && arcHeight!==undefined) return {...perch,arcHeight,heading:heading!};
  }
  return undefined;
}

export function findWindowWatchPerch(start: Vec3, window: NativeRoomObject, world: NativeRoomWorld): {
  object: NativeRoomObject; seat: Vec3; approach: Vec3; heading: number;
} | undefined {
  world = kitchenNavigationWorld(world);
  const choices = world.objects.filter(object => isKitchenPerchDecorationId(object.modelId))
    .flatMap(object => kitchenPerchPoints(object, world).map(seat => ({ object, seat,
      distance: Math.hypot(seat[0] - window.position[0], seat[2] - window.position[2]) })))
    .filter(choice => choice.distance < 3 && choice.seat[1] + 1.2 * world.catScale > window.min[1])
    .sort((a,b) => a.distance - b.distance);
  for (const { object, seat } of choices) {
    const approach = findSeatApproach(start, { ...object, seat, approach: object.approach ?? [seat[0], FLOOR_Y, object.max[2] + world.radius + .05] }, world);
    if (approach) return { object, seat, approach, heading: Math.atan2(window.position[0] - seat[0], window.position[2] - seat[2]) };
  }
  return undefined;
}

/** Stand in front of the selected object, without drifting to a remote free tile. */
function findKitchenFloorApproach(start: Vec3, object: NativeRoomObject, world: NativeRoomWorld, fridge = false): Vec3 | undefined {
  const door = fridgeDoorGeometry(object);
  const reach = door.width * object.scale + world.radius + .12 + .06 * object.scale;
  // Keep the usual front approaches, then try beyond the open door's tip.
  // An island can occupy every front point while leaving a route around its
  // far end to the hinge side. All candidates still clear the full door swing.
  const points: Vec3[] = fridge ? [45, 60, 75, 25, 85, 0, 90, 95, 100, 105, 110, 115].map(degrees => {
    const angle = degrees * Math.PI / 180;
    return [door.hingeX * object.scale + door.latch * Math.cos(angle) * reach, 0, door.front * object.scale + Math.sin(angle) * reach];
  }) : [0, -.25, .25, -.5, .5].map(x => [x * object.scale, 0, world.radius + .15]);
  const candidates: Vec3[] = [];
  for (const local of points) {
    const point = rotate(local, object.heading).map((v,i) => v + object.position[i]) as Vec3;
    point[1] = FLOOR_Y;
    if (!isFree(point, world)) continue;
    candidates.push(point);
    const path = findRoomPath(start, point, world);
    if (hasNativeArrived(path.at(-1)!, point)) return point;
  }
  return findApproachPath(start, candidates, world)?.at(-1);
}

function findInvestigateApproach(start: Vec3, object: NativeRoomObject, world: NativeRoomWorld): Vec3 | undefined {
  if (object.modelId === 'lampFloorArc') {
    // Approach the round base from a clear side. Keep the full body margin.
    const center = lampFoot(object);
    const candidates = [0, Math.PI, -Math.PI / 2, Math.PI / 2].map(angle => {
      const distance = lampFootRadius(object) + world.radius + .021;
      return [center[0] + distance * Math.sin(angle + object.heading), FLOOR_Y,
        center[2] + distance * Math.cos(angle + object.heading)] as Vec3;
    });
    const near = candidates.sort((a,b) => pathLength([start,a]) - pathLength([start,b]))
      .find(point => isFree(point, world) && hasNativeArrived(findRoomPath(start, point, world).at(-1)!, point));
    if (near) return near;
  }
  const cx = (object.min[0] + object.max[0]) / 2, cz = (object.min[2] + object.max[2]) / 2;
  const hx = (object.max[0] - object.min[0]) / 2 + world.radius + .08;
  const hz = (object.max[2] - object.min[2]) / 2 + world.radius + .08;
  const points: Vec3[] = [];
  for (let i = 0; i < 24; i++) {
    const angle = object.heading + i * Math.PI / 12, x = Math.sin(angle), z = Math.cos(angle);
    const distance = Math.min(Math.abs(x) < 1e-6 ? Infinity : hx / Math.abs(x), Math.abs(z) < 1e-6 ? Infinity : hz / Math.abs(z));
    const px = cx + x * distance, pz = cz + z * distance;
    const edgeX = Math.max(object.min[0], Math.min(px, object.max[0]));
    const edgeZ = Math.max(object.min[2], Math.min(pz, object.max[2]));
    const outward = (world.radius + .08) / Math.hypot(px - edgeX, pz - edgeZ);
    points.push([edgeX + (px - edgeX) * outward, FLOOR_Y, edgeZ + (pz - edgeZ) * outward]);
  }
  // For low objects the cat can look across them without hiding its face.
  const low = object.max[1] < FLOOR_Y + world.catScale;
  const cost = (p: Vec3) => approachCost(start, p, Math.atan2(object.position[0]-p[0], object.position[2]-p[2]), low ? world.catScale : 0);
  points.sort((a,b) => cost(a) - cost(b));
  return findReachableApproach(start, points.filter(point => isFree(point, world)), world)?.at(-1);
}

/** Animation completion is not proof that navigation reached its endpoint. */
export function hasNativeArrived(position: Vec3, target: Vec3): boolean {
  'worklet';
  return Math.hypot(position[0] - target[0], position[1] - target[1], position[2] - target[2]) <= .06;
}
function findBathroomApproach(start: Vec3, object: NativeRoomObject, world: NativeRoomWorld): Vec3 | undefined {
  if (!object.bathroom) return undefined;
  const contact = object.bathroom.contact;
  if (!isFree(contact, world, object.instanceId)) return undefined;
  const takeoffs: Vec3[] = [];
  const span = object.bathroom.kind === 'bath' ? Math.PI : object.bathroom.kind === 'shower' ? Math.PI / 2 : Math.PI / 4;
  for (let i = 0; i < 33; i++) {
    const turn = i % 2 ? (i + 1) / 2 : -i / 2;
    const offset = turn / 16 * span;
    // The target fixture is excluded from jump collisions. Restrict its entry
    // rays to the gap between the glass panels or the clear part of the rim.
    if (object.modelId === 'bathroomShowerSpa' && Math.abs(offset) > Math.PI / 8) continue;
    if (object.modelId === 'bathroomBathSpa' && Math.abs(Math.sin(offset)) > .3) continue;
    const angle = object.heading + offset;
    const x = Math.sin(angle), z = Math.cos(angle);
    // Clear the fixture's face even when approaching it at an angle.
    // Adding clearance along the ray leaves diagonal entries too close.
    const clearance = world.radius + .04;
    const edge = Math.min(Math.abs(x) < 1e-6 ? Infinity : ((x > 0 ? object.max[0] + clearance : object.min[0] - clearance) - contact[0]) / x,
      Math.abs(z) < 1e-6 ? Infinity : ((z > 0 ? object.max[2] + clearance : object.min[2] - clearance) - contact[2]) / z);
    const point: Vec3 = [contact[0] + x * edge, FLOOR_Y, contact[2] + z * edge];
    if (!isFree(point, world)) continue;
    if (!isNativeJumpClear(point, contact, world, object.instanceId)
      || !isNativeJumpClear(contact, point, world, object.instanceId)) continue;
    if (!takeoffs.length && hasNativeArrived(findRoomPath(start, point, world).at(-1)!, point)) return point;
    takeoffs.push(point);
  }
  return findApproachPath(start, takeoffs, world)?.at(-1);
}

// The two mittens meet roughly .7 rig units in front of the root. Prefer
// running straight in, then try either side of an edge or obstacle.
function pounceApproach(start: Vec3, goal: Vec3, world: NativeRoomWorld): Vec3 | undefined {
  const incoming = Math.atan2(goal[0] - start[0], goal[2] - start[2]);
  for (const turn of [0, 1, -1, 2, -2, 3, -3, 4]) {
    const heading = incoming + turn * Math.PI / 4;
    const reach = .72 * world.catScale;
    const point: Vec3 = [goal[0] - Math.sin(heading) * reach, FLOOR_Y, goal[2] - Math.cos(heading) * reach];
    if (isFree(point, world)) return point;
  }
}

type ApproachKey = 'seatPosition' | 'seatApproach' | 'treeApproach' | 'bathroomApproach';

function resolveStepSupport(kind: RoomActivityPlan['kind'], step: RoomActivityStep,
  sourceObject: NativeRoomObject | undefined, world: NativeRoomWorld, start: Vec3,
  recorded: (key: ApproachKey) => Vec3 | undefined) {
  const previousSeatPosition = recorded('seatPosition');
  const kitchenPerch = sourceObject && isKitchenIslandDecorationId(sourceObject.modelId) && kind === 'islandSit';
  const kitchenChair = sourceObject && isKitchenChairDecorationId(sourceObject.modelId);
  const furniturePerch = sourceObject && isFurniturePerch(sourceObject.modelId);
  const savedSeat = step.seatPosition ?? previousSeatPosition;
  function findPerch() {
    if (!sourceObject || savedSeat) return;
    if (furniturePerch) return findFurniturePerch(start, sourceObject, world);
    if (kitchenPerch) return findKitchenIslandPerch(start, sourceObject, world);
    if (kitchenChair) return findKitchenChairPerch(start, sourceObject, world);
  }
  const perch = findPerch();

  // A return from the top of a cupboard must not start inside it.
  function returningFrom(interior?: Vec3) {
    return kind === 'returnHome' && previousSeatPosition && interior
      && Math.abs(previousSeatPosition[1] - interior[1]) < .1 * world.catScale;
  }
  const cupboardSeat = kind === 'cupboardHide' || returningFrom(sourceObject?.cupboard);
  const drawerSeat = kind === 'drawerHide' || returningFrom(sourceObject?.drawer);
  const bed = sourceObject?.bed;
  let seatPosition = savedSeat ?? perch?.seat;
  if (cupboardSeat) seatPosition = sourceObject?.cupboard ?? previousSeatPosition;
  else if (drawerSeat) seatPosition = sourceObject?.drawer ?? previousSeatPosition;
  else if (bed) {
    if (step.bedPhase === 'crawl' || step.bedPhase === 'covered') seatPosition = bed.covered;
    else if (step.bedPhase === 'uncover' || step.animation === 'wakeStretch') seatPosition = bed.surface;
    else seatPosition = savedSeat ?? bed.surface;
  }
  const object = sourceObject && seatPosition ? {
    ...sourceObject, seat: seatPosition, seatHeading: step.seatHeading ?? (cupboardSeat ? sourceObject.heading : sourceObject.seatHeading),
    approach: sourceObject.approach ?? [seatPosition[0], FLOOR_Y, sourceObject.max[2] + world.radius + .05] as Vec3,
  } : sourceObject;
  const tree = object && /^catTree|^toy-scratchPost/.test(object.modelId);
  const seating = object?.seat && !tree && (step.approachingSeat || step.sofaApproach);
  let seatApproach: Vec3 | undefined;
  if (seating) {
    const known = step.animation?.startsWith('walk') && !step.bedPhase && !step.plantPerch && !step.climb ? perch?.approach : step.seatApproach ?? recorded('seatApproach');
    seatApproach = known ?? findSeatApproach(start, object, world);
  }
  const unavailable = (seating && !seatApproach)
    || ((kitchenPerch || (furniturePerch || kitchenChair) && seating) && !seatPosition)
    || (kind === 'cupboardHide' && (!object?.cupboard || !object.cupboardFits || !object.opened))
    || (kind === 'drawerHide' && (!object?.drawer || !object.opened));
  return { object, seatPosition, seatApproach, tree, unavailable };
}

function resolveStepDestination(plan: RoomActivityPlan, step: RoomActivityStep, fromScreen: RoomPoint,
  world: NativeRoomWorld, fromY: number, objectScreen?: RoomPoint) {
  const targetId = step.targetInstanceId ?? plan.targetInstanceId;
  const sourceObject = world.objects.find(o => o.instanceId === targetId);
  function recorded(key: ApproachKey) {
    return plan.steps.find(s => s[key] && (s.targetInstanceId ?? plan.targetInstanceId) === sourceObject?.instanceId)?.[key];
  }
  // A chained command begins with the previous support's wake/exit steps.
  // Those still belong to the chair, even when the next destination is a fridge.
  const fridgeInvestigation = plan.kind === 'fridgeInvestigate'
    && targetId === plan.targetInstanceId;
  if (step.kitchenNavigation || plan.kind === 'cupboardHide' || plan.kind === 'drawerHide' && sourceObject && isKitchenPerchDecorationId(sourceObject.modelId) || ['chairNap', 'islandSit', 'windowWatch', 'fridgeInvestigate'].includes(plan.kind)
    || plan.kind === 'returnHome' && sourceObject && (isKitchenChairDecorationId(sourceObject.modelId) || isKitchenPerchDecorationId(sourceObject.modelId) || sourceObject.cupboard))
    world = kitchenNavigationWorld(world);
  if (sourceObject && (fridgeInvestigation || plan.kind === 'returnHome' && sourceObject.fridgeOpen))
    world = { ...world, fridgeDoorClearance: sourceObject.instanceId };
  const jump = step.animation === 'jumpOn' || step.animation === 'jumpOff';
  const onSeat = !!step.sofaApproach && (step.animation !== 'jumpOff' || !!step.jumpFromInstanceId);
  const start = step.enteringRoom && !step.entryFromCurrent ? step.entryPoint ?? nativeRoomEdge(world, step.travelDirection === -1 ? 1 : -1) : catFloorPoint(fromScreen, world, fromY);
  const walking = step.animation?.startsWith('walk');
  const approaching = walking && !step.returnHome;
  const { object, seatPosition, seatApproach, tree, unavailable: seatUnavailable } =
    resolveStepSupport(plan.kind, step, sourceObject, world, start, recorded);
  const plant = object && plan.kind === 'plantPlay' && isPlayablePlant(object.modelId);
  let bathroomApproach: Vec3 | undefined;
  if (object?.bathroom && step.bathroomPhase) {
    bathroomApproach = step.bathroomPhase === 'approach' ? findBathroomApproach(start, object, world)
      : step.bathroomApproach ?? recorded('bathroomApproach');
  }
  let bowlPath: Vec3[] | undefined;
  const scratching = plan.kind === 'scratchPost' && !!object && object.modelId.startsWith('toy-scratchPost');
  // The tall narrow collision box is the sisal column between the base and the perch.
  const column = scratching ? object.collisionBoxes?.find(box => box.max[1]-box.min[1] > object.scale) : undefined;
  const post = column && object ? { center: column.min.map((v,i)=>(v+column.max[i])/2) as Vec3,
    radius: .12*object.scale, top: column.max[1] } : undefined;
  let treeApproach = tree ? step.treeApproach ?? recorded('treeApproach') ?? object?.approach : undefined;
  if (tree && object && approaching && plan.kind !== 'investigate') {
    if (scratching) {
      const contactY = post && Math.min(post.top, FLOOR_Y + .84 * world.catScale);
      treeApproach = post && contactY !== undefined
        ? findPawApproach(start, [[post.center[0], contactY, post.center[2]]], post.radius, world)
        : undefined;
    } else {
      treeApproach = findHangingToyApproach(start, object, world);
    }
  }
  const plantApproach = plant && approaching ? findPlantApproach(start, object, world) ?? findPlantTipApproach(start, object, world) : undefined;
  let objectPath: Vec3[] | undefined;
  if (object && plan.kind === 'mouseChase' && step.objectPosition) {
    const meta = NATIVE_MODEL_CATALOG[object.modelId];
    const centerY = FLOOR_Y + (meta.max[1] + meta.min[1]) / 2 * object.scale;
    const at = (screen: RoomPoint): Vec3 => { const p = unprojectFloor(screen, centerY, world.width); return [p[0], FLOOR_Y, p[2]]; };
    // On the first dart a JS read of the UI shared values can still refer
    // to the previous toy. Start at the current physics centre in the room.
    const startObject: Vec3 = objectScreen && step !== plan.steps[0] ? at(objectScreen)
      : [(object.min[0] + object.max[0]) / 2, FLOOR_Y, (object.min[2] + object.max[2]) / 2];
    objectPath = findRoomPath(startObject, at(step.objectPosition), { ...world, radius: (object.max[0] - object.min[0]) / 2 });
  }
  const pounceTarget = step.returnHome ? undefined : plan.spark ?? objectPath?.at(-1);
  const pounce = pounceTarget && walking && pounceApproach(start, pounceTarget, world);
  let looseToyApproach: Vec3 | undefined;
  let target = plantApproach ?? catFloorPoint(step.position, world);
  const needsKitchenFloor = approaching && (plan.kind === 'fridgeInvestigate' || plan.kind === 'windowWatch' && !step.approachingSeat);
  const kitchenFloor = needsKitchenFloor && object
    ? findKitchenFloorApproach(start, object, world, plan.kind === 'fridgeInvestigate') : undefined;
  if (plan.kind === 'investigate' && approaching && !step.climb) target = object ? findInvestigateApproach(start, object, world) ?? start : start;
  if (kitchenFloor) target = kitchenFloor;
  if (step.returnHome) target = nearestFree(world.home, world);
  if (step.leavingRoom) target = nativeRoomEdge(world, step.travelDirection ?? 1);
  if (object?.bathroom && step.bathroomPhase) {
    target = ['enter', 'wash', 'use'].includes(step.bathroomPhase) ? object.bathroom.contact : bathroomApproach ?? start;
  }
  else if (object?.seat && object.approach) {
    if (onSeat)
      target = object.seat;
    else if (jump || approaching && (step.approachingSeat || tree && (plan.kind === 'toyPlay' || scratching)))
      target = treeApproach ?? seatApproach ?? object.approach;
  }
  else if (plan.kind === 'doorTravel' && object) {
    target = [object.position[0], FLOOR_Y, object.position[2]];
    target[object.heading > 0 ? 0 : 2] += world.radius + .2;
  }
  else if (plan.kind === 'bowlEat' && object && step.bowlApproach) {
    bowlPath = findFoodBowlApproach(start, object, world);
    target = bowlPath?.at(-1) ?? start;
  }
  else if (pounce) target = pounce;
  else if (plan.kind === 'toyPlay' && approaching && object) {
    if (object.movable) {
      const center = object.min.map((v, i) => (v + object.max[i]) / 2) as Vec3;
      const radius = roomToyRadius(object);
      const initialDistance = Math.hypot(start[0] - center[0], start[2] - center[2]);
      world = { ...world, toyClearance: { center, radius: Math.min(initialDistance, .40 * world.catScale + radius + .02) } };
      looseToyApproach = findPawApproach(start, [center], radius, world);
      target = looseToyApproach ?? start;
    } else {
      target = [object.position[0] - world.catScale * .20, FLOOR_Y, object.position[2] + world.radius + .15];
    }
  }
  const requiresObject = !step.returnHome && (step.approachingSeat || step.sofaApproach || step.bowlApproach
    || ['investigate', 'doorTravel', 'toyPlay', 'mouseChase', 'bowlEat', 'plantPlay', 'scratchPost'].includes(plan.kind));
  const missingApproach = (step.bathroomPhase && (!object?.bathroom || !bathroomApproach))
    || (plan.kind === 'bowlEat' && step.bowlApproach && !bowlPath)
    || (needsKitchenFloor && !kitchenFloor)
    || (approaching && ((tree && !treeApproach) || (plant && !plantApproach)
      || (plan.kind === 'toyPlay' && object?.movable && !looseToyApproach)));
  const unavailable = seatUnavailable || (requiresObject && !object)
    || (fridgeInvestigation && !step.returnHome && !object?.fridgeOpen);
  return {
    world, start, target, object, walking, jump, onSeat, unavailable: !!(missingApproach || unavailable),
    seatPosition, seatApproach, treeApproach, plantApproach, bathroomApproach,
    post, tree, plant, objectPath, pounce, pounceTarget,
  };
}

type StepDestination = ReturnType<typeof resolveStepDestination>;

function resolveStepRoute(plan: RoomActivityPlan, step: RoomActivityStep, destination: StepDestination) {
  const { world, start, target, object, walking, jump, onSeat, pounce } = destination;
  // A resting/play clip stays where navigation actually arrived. Reusing the
  // old sprite target here would undo the detour and snap into the furniture.
  const crawl = step.crawl && findCatCrawlPass(world,step.crawl.choice);
  const crawlValid=!!crawl && crawl.leg.supportId===step.crawl?.instanceId
    && pathLength([start,crawl.from])<.06*world.catScale;
  const brush = step.brush && findCatBrushPass(world, step.brush.choice);
  const brushValid = !!brush && brush.instanceId === step.brush?.instanceId
    && pathLength([start,brush.from]) < .06*world.catScale;
  const bedCrawl = !!object?.bed && (step.bedPhase === 'crawl' || step.bedPhase === 'uncover');
  let route: CatRoute | undefined;
  let path: Vec3[];
  if (step.crawl) {
    path = crawlValid && crawl ? [start, crawl.to] : [start];
    if (crawlValid && crawl) route = { path, legs: [{ ...crawl.leg, path }] };
  } else if (step.brush) {
    path = brushValid && brush ? [start, brush.to] : [start];
  } else if (step.climb) {
    // Verify the live supports as well as the flight. A removed chair
    // would leave a clear trajectory ending in midair.
    const valid = object && !object.opened && pathLength([step.climb.path[0], start]) < .001 &&
      step.climb.legs?.every(leg => {
        const landing = leg.path.at(-1)!;
        if (leg.animation === 'crawl') return catCrawlClear(leg.path[0], landing, world);
        if (leg.kind === 'walk' && !leg.supportId)
          return leg.path.every((p, i) => !i || clearLine(leg.path[i - 1], p, world));
        if (landing[1] > FLOOR_Y) {
          const support = world.objects.find(item => item.instanceId === leg.supportId);
          if (!support || !catLandingPoints(support, world).some(p => pathLength([p, landing]) < .001)) return false;
        }
        return leg.kind === 'walk' ? catTopWalkClear(leg.path[0], landing, world)
          : catFlightClear(leg.path[0], landing, leg.arcHeight!, world, leg.ballistic);
      });
    route = valid ? step.climb : object && climbToWorktop(start, object, world);
    if (route && !hasNativeArrived(route.path.at(-1)!, target)) route = undefined;
    path = route?.path ?? [start];
  } else if (jump || bedCrawl) {
    path = [start, target];
  } else if (walking) {
    route = findCatRoomRoute(start, target, world);
    path = route.path;
  } else {
    path = [start];
  }
  if (walking && !step.brush && !route?.legs) {
    const clear = (a: Vec3, b: Vec3) => clearLine(a, b, world);
    path = roundCatPath(path, .6 * world.catScale, clear);
    // Reverse a clear departure curve to face the bowl or seat at arrival.
    const face = step.bowlApproach ? object?.position : step.approachingSeat && !object?.bed ? object?.seat : undefined;
    if (face) {
      const heading = Math.atan2(target[0] - face[0], target[2] - face[2]);
      // Keep the full straight segment for braking on an apartment handoff.
      const straightToBowl = step.bowlApproach && path.length === 2 &&
        Math.cos(Math.atan2(start[0] - target[0], start[2] - target[2]) - heading) > .999999;
      if (!straightToBowl) {
        const arrival = steerCatPath([...path].reverse(), target, heading, world.catScale, clear);
        if (arrival) path = arrival.reverse();
      }
    }
  }
  let blocked = !!step.climb && !route || !!step.crawl && !crawlValid || !!step.brush && !brushValid || !!walking && path.length === 1 && Math.hypot(start[0] - target[0], start[2] - target[2]) > .05;
  if (walking && plan.spark && !step.returnHome && (!pounce || !hasNativeArrived(path.at(-1)!, pounce)))
    blocked = true;
  if (plan.kind === 'bowlEat' && step.animation === 'eating' && object
    && Math.abs(Math.hypot(start[0] - object.position[0], start[2] - object.position[2])
      - foodBowlReach(object, world, Math.atan2(object.position[0] - start[0], object.position[2] - start[2]))) > .08) blocked = true;
  if (destination.unavailable) {
    blocked = true;
    path = [start];
  }
  if (onSeat && !step.climb && !jump && !bedCrawl && object?.seat && !hasNativeArrived(start, object.seat)) blocked = true;
  if (object?.bathroom && ['wash', 'use'].includes(step.bathroomPhase ?? '')
    && !hasNativeArrived(start, object.bathroom.contact)) blocked = true;
  if (walking && (object?.seat || step.bathroomPhase || plan.kind === 'bowlEat' || step.leavingRoom) && Math.hypot(path.at(-1)![0] - target[0], path.at(-1)![2] - target[2]) > .12)
    blocked = true;
  const fromSupport = world.objects.find(o => o.instanceId === step.jumpFromInstanceId);
  let flight: CatJumpPlan | undefined;
  if (jump) {
    if (step.plantPerch && object) flight = perchArc(start,target,world,object.instanceId);
    else if (!step.jumpFromInstanceId) flight = nativeJumpArc(start, target, world, object?.instanceId);
    else if (fromSupport && object) {
      flight = furnitureTransferArc(start, target, fromSupport, object, world, step.seatHeading, step.jumpLaunchHeading);
    }
    if (!flight) { blocked = true; path = [start]; }
  }
  return { path, legs: route?.legs, blocked, flight, fromSupport, bedCrawl, brush };
}

function timeStepRoute(plan: RoomActivityPlan, step: RoomActivityStep, destination: StepDestination,
  route: ReturnType<typeof resolveStepRoute>) {
  const { world, walking, jump } = destination;
  const { blocked, bedCrawl, flight } = route;
  let { path, legs } = route;
  if (walking && !bedCrawl && !blocked) path = catPacedPath(path,world.catScale);
  let distance = pathLength(path);
  const paceIntent = step.returnHome ? 'returnHome' : plan.kind;
  const gait = step.brush ? 'walk' : step.gait ?? catJourneyGait(paceIntent, distance, world.catScale);
  const roomyWorld = { ...world, radius: world.radius + .16 * world.catScale };
  const roomy = (point: Vec3) => !step.brush && isFree(point, roomyWorld);
  const walkingThrough=!!walking && !blocked && (!!step.leavingRoom || plan.kind==='doorTravel') && (!legs?.length || legs.at(-1)?.kind === 'walk');
  const walkTiming = walking && !bedCrawl ? catWalkTiming(path,world.catScale,gait,roomy,walkingThrough,
    false,undefined,step.approachingSeat ? 'standing' : undefined) : undefined;
  if (step.brush && walkTiming) {
    walkTiming.paces=walkTiming.paces.map(pace=>pace*1.8);
    walkTiming.duration=(walkTiming.duration-walkTiming.ramp)*1.8+walkTiming.ramp;
  }
  if (legs && walking && !blocked) {
    legs = paceCatLegs(legs, world.catScale, paceIntent, walkingThrough, roomy, step.gait);
    legs = linkRunningTakeoffs(legs, world);
    if (legs.some(leg => leg.runningPush)) {
      path = legs.flatMap((leg, i) => i ? leg.path.slice(1) : leg.path);
      distance = pathLength(path);
    }
  }
  // Curling and waking take their full clip time even on the same seat.
  let duration = (step.animation === 'curlUp' ? step.durationMs : step.moveMs ?? step.durationMs) / 1000;
  if (legs && !blocked) duration = legs.reduce((sum, leg) => sum + leg.duration, 0);
  else if (jump && flight && !blocked) duration = flight.duration;
  else if (bedCrawl) duration = (step.moveMs ?? 1600) / 1000;
  else if (walkTiming) duration = walkTiming.duration;
  const entry = blocked || legs ? undefined : runningSeatEntry(plan, step, destination, paceIntent);
  if (entry) {
    const { legs: leap, seat } = entry;
    const total = leap.reduce((sum, leg) => sum + leg.duration, 0);
    const jumpTime = nativeJumpArc(path.at(-1)!, destination.object!.seat!, world, destination.object!.instanceId)?.duration ?? 0;
    // Keep the ordinary approach when lining up a run would take longer.
    if (total <= duration + jumpTime) {
      path = leap.flatMap((leg, i) => i ? leg.path.slice(1) : leg.path);
      return { path, distance: pathLength(path), duration: total, walkTiming: leap[0] as ReturnType<typeof catWalkTiming>,
        walkingThrough: false, legs: leap, landing: { seat, approach: entry.approach ?? destination.seatApproach } };
    }
  }
  return { path, distance, duration, walkTiming, walkingThrough, legs: blocked ? undefined : legs, landing: undefined };
}

/** A brisk approach to a low seat can carry its speed into the jump. The
 * following jumpOn step then finds the cat already on the support. */
function runningSeatEntry(plan: RoomActivityPlan, step: RoomActivityStep, destination: StepDestination, intent: string) {
  const { world, start, object, walking, tree } = destination;
  // An apartment crossing joins this approach from another room's floor.
  if (!walking || !step.approachingSeat || step.enteringRoom || step.plantPerch || !object?.seat || object.bed || object.opened
    || tree || isRockingChair(object.modelId)) return;
  const next = plan.steps.find(s => s.animation === 'jumpOn');
  if (!next || next.jumpFromInstanceId || next.plantPerch || (next.targetInstanceId ?? plan.targetInstanceId) !== object.instanceId) return;
  const reach = (p: Vec3) => Math.hypot(p[0] - start[0], p[2] - start[2]);
  if ((step.gait ?? catJourneyGait(intent, reach(object.seat), world.catScale)) !== 'run') return;
  // Keep the chosen resting spot if it has a run-up. An open top can offer
  // a nearer landing when an ornament stands in front of that spot.
  const seats = [object.seat];
  if (CAT_FURNITURE[object.modelId]?.allSides)
    seats.push(...catLandingPoints(object, world).sort((a, b) => reach(a) - reach(b)));
  for (const seat of seats) {
    const legs = planRunningApproach(start, seat, world, object.instanceId, (from, height) =>
      (!catTransferSupport(object) || catTransferPawsFit(seat, Math.atan2(seat[0] - from[0], seat[2] - from[2]), object, world))
      && isNativeJumpAtHeightClear(from, seat, world, object.instanceId, height));
    if (!legs) continue;
    if (seat === object.seat) return { legs, seat };
    // The visit still ends with an ordinary jump down from the same spot.
    const approach = findSeatApproach(start, { ...object, seat }, world);
    if (approach) return { legs, seat, approach };
  }
}

function stepHeading(plan: RoomActivityPlan, step: RoomActivityStep, destination: StepDestination) {
  const { world, start, object, onSeat, walking, post, tree, plant, pounceTarget } = destination;
  const face = (point: Vec3) => Math.atan2(point[0] - start[0], point[2] - start[2]);
  if (step.spontaneous || step.animation === 'playReady' || step.animation === 'playInvite' || (plan.kind === 'wander' && step.animation === 'idle')) return ROOM_VIEW_HEADING;
  if (step.animation === 'playPounce' && pounceTarget) return face(pounceTarget);
  if (walking || onSeat || step.ballPush || step.returnHome) return;
  if (plan.kind === 'windowWatch') {
    const window = world.objects.find(o => o.instanceId === plan.targetInstanceId);
    return window && face(window.position);
  }
  if (!object) return;
  if (plant) {
    const tip = plantFloorTip(start, object, world);
    if (tip) return face(tip.edge);
    const distance = (point: Vec3) => Math.hypot(...point.map((v, i) => v - start[i]));
    const nearest = [...(object.leaves ?? [])].sort((a, b) => distance(a) - distance(b))[0];
    return nearest && face(nearest);
  }
  if (post) return face(post.center);
  if (tree && plan.kind === 'toyPlay') {
    const toy = hangingToyPosition(object);
    return toy && face(toy);
  }
  if (['scratchPost', 'toyPlay', 'plantPlay', 'bowlEat', 'fridgeInvestigate', 'investigate'].includes(plan.kind)) {
    return face(object.position);
  }
}

/** Include the swept tail, butterfly and box corners even above floor colliders. */
export function hasPlaySpace(point: Vec3, world: NativeRoomWorld) {
  const radius = 1.7 * world.catScale;
  return Math.max(Math.abs(point[0]), Math.abs(point[2])) + radius < 2.32
    && isFree(point, { ...world, radius })
    && !world.objects.some(o => (o.solid || o.movable) && o.min[1] < FLOOR_Y + 2 * world.catScale
      && Math.hypot(point[0] - Math.max(o.min[0], Math.min(o.max[0], point[0])),
        point[2] - Math.max(o.min[2], Math.min(o.max[2], point[2]))) < radius);
}

export function prepareNativeStep(plan: RoomActivityPlan, step: RoomActivityStep, fromScreen: RoomPoint, world: NativeRoomWorld, fromY: number, objectScreen?: RoomPoint): RoomActivityStep & {
  native: NativeTravel;
} {
  const destination = resolveStepDestination(plan, step, fromScreen, world, fromY, objectScreen);
  if (step.animation === 'jumpOn' && !step.jumpFromInstanceId && destination.onSeat && destination.object?.seat
    && !destination.unavailable && hasNativeArrived(destination.start, destination.object.seat)) {
    // The running approach already landed here. Settle on all four paws
    // and turn to the resting pose without a second jump on the spot.
    return prepareNativeStep(plan, { ...step, animation: 'idle', durationMs: 120, moveMs: 0 }, fromScreen, world, fromY, objectScreen);
  }
  const { start, target, object, walking, jump, onSeat, tree, plant, post, objectPath, pounceTarget, treeApproach, plantApproach, bathroomApproach } = destination;
  world = destination.world;
  const route = resolveStepRoute(plan, step, destination);
  const { blocked, fromSupport, flight, brush } = route;
  if (step.spontaneous && !hasPlaySpace(start, world)) {
    // The room may have changed during the approach.
    step = { ...step, spontaneous: false, animation: 'idle', durationMs: 480 };
  }
  if (step.animation === 'playPounce' && pounceTarget && pathLength([start, pounceTarget]) > 1.05 * world.catScale) {
    const [frames, fps] = CAT_ANIMATION_CLIPS.playInvite;
    step = { ...step, animation: 'playInvite', durationMs: frames * 1000 / fps };
  }
  let lampTouch: Vec3 | undefined;
  if (plan.kind === 'investigate' && object?.modelId === 'lampFloorArc' && !blocked
    && (step.animation === 'sniff' || step.animation === 'batToy')) {
    const center = lampFoot(object);
    const distance = Math.hypot(start[0] - center[0], start[2] - center[2]);
    const edge = lampFootRadius(object);
    if (distance > edge && distance - edge < world.radius + .05) {
      const point: Vec3 = [center[0] + (start[0]-center[0])*edge/distance, center[1], center[2] + (start[2]-center[2])*edge/distance];
      if (clearLine(start, point, { ...world, radius: .12 * world.catScale, objects: world.objects.filter(o => o !== object) })) {
        lampTouch = point;
        step = { ...step, animation: 'batToy', durationMs: 2000 };
      }
    }
    if (!lampTouch) step = { ...step, animation: 'lookUp', durationMs: 2500 };
  }
  if (plan.kind === 'investigate' && !onSeat && (step.animation === 'sniff' || step.animation === 'lookUp') && object) {
    // Only lean toward a low edge close to the nose. A wall item or a
    // furnishing behind a blocker can still be inspected from a safe spot.
    const edge: Vec3 = [Math.max(object.min[0], Math.min(start[0], object.max[0])), start[1],
      Math.max(object.min[2], Math.min(start[2], object.max[2]))];
    const near = Math.hypot(edge[0] - start[0], edge[2] - start[2]) <= world.radius + .20;
    const clear = near && clearLine(start, edge, { ...world, radius: .04 * world.catScale,
      objects: world.objects.filter(other => other.instanceId !== object.instanceId) });
    step = { ...step, animation: clear && object.wallAxis === undefined && object.max[1] < FLOOR_Y + 1.45 * world.catScale ? 'sniff' : 'lookUp' };
  }
  const { path, distance, duration, walkTiming, walkingThrough, legs, landing } = timeStepRoute(plan, step, destination, route);
  const seatPosition = landing?.seat ?? destination.seatPosition;
  const seatApproach = landing?.approach ?? destination.seatApproach;
  const position = catScreenPoint(path.at(-1)!, world);
  const targetHeading = lampTouch ? Math.atan2(lampTouch[0]-start[0], lampTouch[2]-start[2]) : stepHeading(plan, step, destination);
  const rockingSupport=fromSupport && isRockingChair(fromSupport.modelId) ? fromSupport : object;
  const departureSupport=fromSupport ?? (jump && !onSeat ? object : undefined);
  const { stance, width: stanceWidth } = onSeat && step.plantPerch ? step.plantPerch : transferStance(onSeat || landing ? object : undefined, world);
  const { stance: launchStance, width: launchStanceWidth } = departureSupport && step.plantPerch ? step.plantPerch : transferStance(departureSupport, world);
  const rockingChair: RockingChair | undefined = rockingSupport && isRockingChair(rockingSupport.modelId) && step.sofaApproach && !blocked
    ? { instanceId: rockingSupport.instanceId, pivot: [...rockingSupport.position],
      axis: [Math.cos(rockingSupport.heading), 0, -Math.sin(rockingSupport.heading)], seat: rockingSupport.seat!, scale: rockingSupport.scale,
      leaving: rockingSupport===fromSupport || step.animation === 'jumpOff' && !step.jumpFromInstanceId }
    : undefined;
  const preparationArc=walking && step.approachingSeat && object?.seat && !object.bed && !blocked && !legs
    ? step.plantPerch ? perchArc(target,object.seat,world,object.instanceId) : nativeJumpArc(target,object.seat,world,object.instanceId) : undefined;
  const prepareJump=preparationArc!==undefined && object?.seat
    ? {target:object.seat,light:catJumpEffort(target,object.seat,world.catScale,preparationArc.arcHeight)<.8} : undefined;
  // From touchdown on, commands must treat the cat as seated and jump down.
  const landed = landing && seatApproach ? { sofaApproach: catScreenPoint(seatApproach, world) } : undefined;
  return { ...step, ...landed, kitchenNavigation: world.kitchenNavigation, seatPosition, seatApproach, treeApproach, plantApproach, bathroomApproach, position, durationMs: walking || jump ? duration * 1000 : step.durationMs, moveMs: walking || jump ? duration * 1000 : step.moveMs,
    native: { lampTouch, plantLeafIndex: onSeat && !jump && !blocked ? step.plantPerch?.leaf
        : plant && object && !walking && !blocked ? plantFloorTip(start, object, world)?.leaf : undefined,
      watchingWindow: plan.kind === 'windowWatch' && step.animation === 'blinkSit' && !blocked ? plan.targetInstanceId : undefined,
      scratchingPost: step.animation === 'scratchPost' && !blocked ? post : undefined,
      bowlApproach: step.bowlApproach && !blocked,
      bowlScale: step.animation === 'eating' && object && isFoodBowlDecorationId(object.modelId) ? object.scale : undefined,
      refillBowl: step.animation === 'eating' && plan.steps.some(next => (next.mealBiteOffset ?? 0) > (step.mealBiteOffset ?? 0)),
      ballPush: step.ballPush, catchBall: step.catchBall,
      watchToy: !!step.ballPush || step.toyBeat === 'watch' || step.toyBeat === 'wait'
        || !!objectPath && walking && !step.returnHome
        || plan.kind === 'toyPlay' && !!object?.movable && !step.returnHome,
      voluntaryPerch: !blocked && plan.userRequested === false && (plan.kind === 'sofaSit' || plan.kind === 'islandSit')
        ? prepareJump?.target ?? (step.animation === 'jumpOn' ? target : landing?.seat) : undefined,
      navigation: { radius: world.radius, kitchenNavigation: world.kitchenNavigation, fridgeDoorClearance: world.fridgeDoorClearance, toyClearance: world.toyClearance }, sleepPose: step.sleepPose, wakeToSit: step.wakeToSit, prepareJump, brushSide: !blocked ? brush?.side : undefined, through: walkingThrough, entryMotion: step.entryMotion, path, distance, duration, arcHeight: flight?.arcHeight, launch: flight?.launch, stance, launchStance, stanceWidth, launchStanceWidth, landingHeading:step.jumpFromInstanceId ? step.seatHeading : undefined, paces: walkTiming?.paces, gait: walkTiming?.gait, ramp: walkTiming?.ramp, legs, rockingChair, bed: object?.bed && step.bedPhase && !blocked
      ? { instanceId: object.instanceId, phase: step.bedPhase } : undefined, bathroom: object?.bathroom && step.bathroomPhase && !blocked
      ? { instanceId: object.instanceId, kind: object.bathroom.kind, phase: step.bathroomPhase } : undefined,
      jump: jump && !blocked, blocked, hideEatingProps: plan.kind === "bowlEat", treePlay: plan.kind === 'toyPlay' && !!tree, plantPlay: !!plant || !!step.plantPerch && onSeat && !jump && !blocked, sofaBallRoll: step.sofaBallRoll, playTargetId: step.sofaBallRoll?.ballId ?? (plan.kind==='toyPlay' || objectPath ? object?.instanceId : undefined), pawTargetRadius: tree && object ? .1*object.scale : 0, targetPosition: object?.position, objectPath, objectDuration: duration * .6,
      heading: object?.bed && (step.bedPhase === 'crawl' || step.bedPhase === 'covered') ? object.heading + Math.PI
        : object?.bathroom && step.bathroomPhase ? object.heading : object?.seat && onSeat ? object.seatHeading : targetHeading } };
}

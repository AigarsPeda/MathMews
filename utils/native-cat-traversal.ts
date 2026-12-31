import { FLOOR_Y, type NativeRoomObject, type NativeRoomWorld, type Vec3 } from '@/utils/native-room-geometry';
import { planCatJump } from '@/utils/cat-takeoff';
import { catJumpReach, type CatMotionLeg } from '@/utils/native-cat-locomotion';
import { CAT_FURNITURE } from '@/constants/cat-furniture';
import { fridgeDoorGeometry } from '@/utils/native-fridge';
import { catShortcuts, catTops } from '@/utils/native-cat-shortcuts';
import { catCrawlClear, catFlightClear, type CatTraversalLink } from '@/utils/native-cat-clearance';

export { catCrawlClear, catFlightClear, type CatTraversalLink };
const length = (a: Vec3, b: Vec3) => Math.hypot(...a.map((v, i) => v - b[i]));

function jumpLink(from: Vec3, to: Vec3, world: NativeRoomWorld, supportId: string): CatTraversalLink | undefined {
  const scale = world.catScale, distance = length(from, to);
  if (distance > 4 * scale || Math.abs(to[1] - from[1]) > catJumpReach(1.65, scale)) return undefined;
  for (let height = Math.max(.24 * scale,Math.abs(to[1]-from[1])*.25+.06*scale); height <= 3.3 * scale; height += .13 * scale) {
    const flight = planCatJump(from, to, height, scale);
    if (!flight || !catFlightClear(from, to, flight.arcHeight, world, true)) continue;
    return { from, to, leg: { kind: 'hop', path: [from, to], ...flight, supportId } };
  }
  return undefined;
}

/** Anchors follow the live instance transform; decorative/fragile items are never perches. */
export function catCrawlLinks(world: NativeRoomWorld, floorFree: (point: Vec3) => boolean): CatTraversalLink[] {
  const links: CatTraversalLink[] = [], floor = FLOOR_Y, scale = world.catScale;
  for (const object of world.objects) {
    if (!object.solid || object.opened || object.movable) continue;
    const { min, max } = object;
    if (object.instanceId === world.fridgeDoorClearance && object.fridgeOpen) {
      const door = fridgeDoorGeometry(object);
      if (object.position[1] + door.bottom * object.scale >= floor + 1.45 * scale) {
        const margin = 1.2 * scale + .06 * object.scale;
        const point = (x: number, z: number): Vec3 => [
          object.position[0] + Math.cos(object.heading) * x + Math.sin(object.heading) * z,
          floor,
          object.position[2] - Math.sin(object.heading) * x + Math.cos(object.heading) * z,
        ];
        for (const fraction of [.45, .7, .9]) {
          const z = (door.front + door.width * fraction) * object.scale;
          const from = point(door.hingeX * object.scale - door.latch * margin, z);
          const to = point((door.hingeX + door.latch * door.width) * object.scale + door.latch * margin, z);
          if (!floorFree(from) || !floorFree(to) || !catCrawlClear(from, to, world)) continue;
          const duration = length(from, to) / (1.05 * scale);
          links.push({ from, to, leg: { kind: 'walk', animation: 'crawl', path: [from, to], duration, supportId: object.instanceId } },
            { from: to, to: from, leg: { kind: 'walk', animation: 'crawl', path: [to, from], duration, supportId: object.instanceId } });
        }
      }
    }
    // Require real separate supports and an overhead panel, never a solid box.
    if (object.supportId || object.fridgeOpen || min[1] > floor + .1 * scale) continue;
    const overhead = object.collisionBoxes?.filter(box => box.min[1] >= floor + 1.42 * scale);
    if (overhead?.length && object.collisionBoxes?.some(box => box.min[1] <= floor + .1 * scale)) {
      for (const axis of [0,2]) for (const fraction of [.3,.5,.7]) {
        const other=axis===0?2:0;
        const from:Vec3=[0,floor,0],to:Vec3=[0,floor,0];
        from[other]=to[other]=min[other]+(max[other]-min[other])*fraction;
        if (!overhead.some(b => b.min[other] <= from[other] && b.max[other] >= from[other]
          && b.max[axis] - b.min[axis] >= .5 * scale)) continue;
        // Lower the head before it reaches the panel, and keep low until clear.
        from[axis]=min[axis]-1.2*scale;to[axis]=max[axis]+1.2*scale;
        if (!floorFree(from)||!floorFree(to)||!catCrawlClear(from,to,world)) continue;
        const duration=length(from,to)/(1.05*scale);
        links.push({from,to,leg:{kind:'walk',animation:'crawl',path:[from,to],duration,supportId:object.instanceId}},
          {from:to,to:from,leg:{kind:'walk',animation:'crawl',path:[to,from],duration,supportId:object.instanceId}});
      }
    }
  }
  return links;
}

export function buildCatTraversalLinks(world: NativeRoomWorld, floorFree: (point: Vec3) => boolean, goal?: NativeRoomObject) {
  const links = catCrawlLinks(world, floorFree), floor = FLOOR_Y, scale = world.catScale;
  for (const link of catShortcuts(world, floorFree, goal)) links.push(link);
  const addJump = (from: Vec3, to: Vec3, object: NativeRoomObject, animation: CatMotionLeg['animation'] = 'hop') => {
    const link = jumpLink(from, to, world, object.instanceId);
    if (link) links.push({ ...link, leg: { ...link.leg, animation } });
  };
  for (const object of world.objects) {
    if (!object.solid || object.opened || object.movable || object.supportId || object.fridgeOpen) continue;
    const { min, max } = object;
    // A compact straight crossing can fit a seat too narrow to turn on.
    // It is not a free landing node for transferring to other platforms.
    if (!object.seat || object.seat[1] - floor > catJumpReach(1.65, scale) || object.bed) continue;
    const furniture = CAT_FURNITURE[object.modelId];
    if (!catTops(object).some(top => top.kind === 'seat' || furniture)) continue;
    // Reserve room for all four paws on the cushion, excluding narrow miniatures.
    if (Math.min(max[0] - min[0], max[2] - min[2]) < .65 * scale) continue;
    // The resting cat can face along a sofa. Its cushion is offset from
    // the frame towards the open side, even on pre-rotated models.
    const dx = object.seat[0] - object.position[0], dz = object.seat[2] - object.position[2];
    const frontHeading = furniture ? object.heading + furniture.front
      : Math.hypot(dx, dz) > .001 ? Math.atan2(dx, dz) : object.heading;
    const sin = Math.sin(frontHeading), cos = Math.cos(frontHeading);
    if (furniture) {
      const dx=(object.seat[0]-object.position[0])/object.scale,dz=(object.seat[2]-object.position[2])/object.scale;
      const x=Math.cos(object.heading)*dx-Math.sin(object.heading)*dz,z=Math.sin(object.heading)*dx+Math.cos(object.heading)*dz;
      const paws=[-.30,.30].flatMap(side=>[-.55,.55].map(forward=>{
        const s=Math.sin(furniture.front),c=Math.cos(furniture.front),r=scale/object.scale;
        return [x+(side*c+forward*s)*r,z+(forward*c-side*s)*r];
      }));
      if (!furniture.surfaces.some(top=>paws.every(p=>top.footprint.every((a,i,poly)=>{const b=poly[(i+1)%poly.length];
        return (b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0])>=0;})))) continue;
    }
    const seatFront: Vec3 = [...object.seat];
    // Gather toward the cushion's front before turning to clear the backrest.
    const seatBack: Vec3 = [object.seat[0] + sin * .12 * object.scale, object.seat[1], object.seat[2] + cos * .12 * object.scale];
    const extent = (direction: number) => {
      const x = sin * direction, z = cos * direction;
      return Math.min(Math.abs(x) < 1e-6 ? Infinity : ((x > 0 ? max[0] : min[0]) - object.seat![0]) / x,
        Math.abs(z) < 1e-6 ? Infinity : ((z > 0 ? max[2] : min[2]) - object.seat![2]) / z) + world.radius + .12 * scale;
    };
    const frontDistance = extent(1), backDistance = extent(-1);
    const front: Vec3 = [object.seat[0] + sin * frontDistance, floor, object.seat[2] + cos * frontDistance];
    const back: Vec3 = [object.seat[0] - sin * backDistance, floor, object.seat[2] - cos * backDistance];
    if (!floorFree(front) || !floorFree(back)) continue;
    // The short step on the cushion must also clear arms, backrests and neighbors.
    if (!catFlightClear(seatFront, seatBack, 0, world)) continue;
    addJump(front, seatFront, object, 'jumpOn'); addJump(seatFront, front, object, 'jumpOff');
    addJump(seatBack, back, object, 'jumpOff'); addJump(back, seatBack, object, 'jumpOn');
    const duration = Math.max(.25, length(seatFront, seatBack) / (.9 * scale));
    links.push({ from: seatFront, to: seatBack, leg: { kind: 'walk', animation: 'sit', path: [seatFront, seatBack], duration, supportId: object.instanceId } },
      { from: seatBack, to: seatFront, leg: { kind: 'walk', animation: 'sit', path: [seatBack, seatFront], duration, supportId: object.instanceId } });
  }
  return links;
}

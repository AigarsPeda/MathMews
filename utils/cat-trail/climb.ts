import type { ApartmentFloor } from '@/constants/apartment-layout';
import { catRouteLinks, searchRoomRoute } from '@/utils/native-room-navigation';
import { trailLandings } from '@/utils/cat-trail/ledge';
import { planCatJump } from '@/utils/cat-takeoff';
import { catClimbArc, type CatMotionLeg } from '@/utils/native-cat-locomotion';
import { catFlightClear, type CatTraversalLink } from '@/utils/native-cat-clearance';
import { isFree } from '@/utils/native-room-collisions';
import { FLOOR_Y, NATIVE_MODEL_CATALOG, type NativeRoomObject, type NativeRoomWorld, type Vec3 } from '@/utils/native-room-geometry';

// Keep the solved push and flight intact on the drawn route and on a new
// approach after a diversion. Don't stretch the gather to match airtime.
export function paceTrailLaunches(legs: CatMotionLeg[], scale: number) {
  for (const [i, leg] of legs.entries()) {
    if (leg.kind !== 'hop' || !leg.launch || !leg.flightSeconds || leg.runningPush || leg.stepTo) continue;
    const rise = leg.path.at(-1)![1] - leg.path[0][1];
    const gather = leg.launch.pushSeconds + (rise > 2.1 * scale ? .06 : 0);
    const recovery = rise < -2.1 * scale ? .26 : .214;
    const duration = (leg.turnDuration ?? 0) + gather + leg.flightSeconds + recovery;
    if (duration < leg.duration) {
      leg.gatherSeconds = gather;
      leg.duration = duration;
    }
    // Line up over the last stride instead of planting for a tiny pivot.
    const run = legs[i - 1];
    if (!leg.turnDuration || !run?.trailLength || run.supportId || run.animation ||
        run.duration - (run.turnDuration ?? 0) <= .56) continue;
    const [a, b] = leg.path, prev = run.path.at(-2)!;
    const heading = Math.atan2(b[0]-a[0], b[2]-a[2]);
    const angle = heading - Math.atan2(a[0]-prev[0], a[2]-prev[2]);
    if (Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle))) < .52) {
      run.exitHeading = heading;
      leg.duration -= leg.turnDuration;
      leg.turnDuration = undefined;
    }
  }
}

// The ordinary landing disc fits four paws. A shell chair also needs
// room for the head and whiskers after the cat comes to rest. Derive
// clearance in chair coordinates so turning the chair turns its approach.
export function shellLandingClear(chair:NativeRoomObject, top:Vec3, scale:number, from?:Vec3) {
  if(chair.modelId!=='chairShell')return true;
  const frontX=Math.sin(chair.heading),frontZ=Math.cos(chair.heading);
  const height=(top[1]-chair.position[1])/chair.scale;
  const back=NATIVE_MODEL_CATALOG[chair.modelId].collisionBoxes?.find(box=>box.max[1]>height+.1);
  if(!back)return false;
  const depth=(top[0]-chair.position[0])*frontX+(top[2]-chair.position[2])*frontZ-back.max[2]*chair.scale;
  if(depth<.84*scale)return false;
  if(!from)return true;
  const dx=from[0]-top[0],dz=from[2]-top[2];
  const span=Math.hypot(dx,dz);
  if(span<1e-6)return false;
  const approach=(dx*frontX+dz*frontZ)/span;
  // A diagonal away from the backrest leaves more room for the nose.
  // From the floor, leave enough flight distance to lift past the rim.
  const across=((top[0]-chair.position[0])*frontZ-(top[2]-chair.position[2])*frontX)
    * Math.sign(dx*frontZ-dz*frontX);
  // A far-side landing crosses the near rim earlier in the flight.
  const minSpan=(across<-.1*scale ? 3.25 : across<.1*scale ? 2.45 : 1.9)*scale;
  return approach>=-.42 && approach<=.30 && (from[1]>FLOOR_Y+.01 || span>=minSpan);
}

// A safe descent need not be climbable in reverse. Offer a small fan
// of one-way flights toward the next stop, also when a resident moves
// into the original landing. Retain the usual grid as a fallback.
export function forwardDrops(world: NativeRoomWorld, room: ApartmentFloor, supportId: string,
  from: Vec3, goal: Vec3, available: (foot: Vec3) => boolean, bypass = false) {
  const links: CatTraversalLink[] = [];
  const item = world.objects.find(o => o.instanceId === supportId);
  const scale = world.catScale, rise = from[1] - FLOOR_Y;
  // Shell seats and cottage beds have their own rim and rail checks.
  if (!item || item.wallAxis !== undefined || item.modelId === 'chairShell' || item.modelId === 'kidsCottageBed' ||
      rise <= .01 || rise > 1.5) return links;
  const dx = goal[0] - from[0], dz = goal[2] - from[2], span = Math.hypot(dx, dz);
  const heading = Math.atan2(dx, dz), minimum = catClimbArc(rise, scale);
  // When bypassing a blocked landing, the old pad sets the bearing
  // only. A longer diagonal can put all four paws beyond the blocker.
  // Subdivide the outer sector where a narrow gap between the
  // blocker and the furniture can fall between two ordinary rays.
  const steps = bypass ? [0, 1, -1, 2, -2, 2.5, -2.5, 2.75, -2.75, 3, -3] : [0, 1, -1, 2, -2, 3, -3];
  const reaches = bypass ? [6.25, 5.5, 4.7, 3.5, 2.4] : [5.5, 4.7, 3.5, 2.4];
  for (const step of steps) {
    const angle = heading + step * Math.PI / 8;
    for (const reach of reaches) {
      const d = reach * scale;
      if (!bypass && d > span + 1e-6) continue;
      const to: Vec3 = [from[0] + d * Math.sin(angle), FLOOR_Y, from[2] + d * Math.cos(angle)];
      if (!available(to)) continue;
      const flight = planCatJump(from, to, minimum, scale);
      if (!flight || !catFlightClear(from, to, flight.arcHeight, world, true, room)) continue;
      links.push({ from, to, leg: { ...flight, kind: 'hop', animation: 'jumpOff', supportId, path: [from, to] } });
      if (links.length === 2) return links;
      break;
    }
  }
  return links;
}

export function climbPair(world: NativeRoomWorld, a: Vec3, b: Vec3, id: string, backId = id, room?: ApartmentFloor): CatTraversalLink[] | undefined {
  const scale = world.catScale;
  const rise = Math.abs(b[1] - a[1]);
  const span = Math.hypot(b[0] - a[0], b[2] - a[2]);
  if (rise > 1.5 || span < .5 * scale || span > 6.35 * scale) return;
  const chair=world.objects.find(o=>o.instanceId===id && o.modelId==='chairShell');
  // From beyond the usual furniture frame the forepaws reach a deep
  // counter lip ahead of the torso. Preserve the checked loft of short
  // transfers and shared landings in the original room.
  const beyond = room && Math.max(Math.abs(a[0]), Math.abs(a[2])) > 2.32 - .32 * scale;
  const high = beyond && rise > 2.5 * scale && span > 4 * scale;
  // The leading paws reach an obstacle before the body does. Reserve
  // extra loft on long level transfers across an obstructed gap.
  const overObstacle = rise < .1 * scale && span > 4 * scale && a[1] > FLOOR_Y + .1 * scale &&
    !catFlightClear(a, b, 0, world, true, room);
  const min = Math.max(catClimbArc(rise, scale), chair && span > 2.45 * scale ? 1.2 * scale : 0,
    high ? rise + .16 * scale : 0, overObstacle ? 1.8 * scale : 0);
  for (const height of [min, .35, .45, .55, .65, .75, .9, 1.05]) {
    if (height < min) continue;
    const up = planCatJump(a, b, height, scale);
    if (!up || !catFlightClear(a, b, up.arcHeight, world, true, room)) continue;
    const down = planCatJump(b, a, height, scale);
    if (!down || !catFlightClear(b, a, down.arcHeight, world, true, room)) continue;
    const links: CatTraversalLink[] = [];
    for (const [from, to, flight] of [[a, b, up], [b, a, down]] as const) links.push({ from, to, leg: {
      kind: 'hop', animation: to[1] === from[1] ? 'hop' : to[1] > from[1] ? 'jumpOn' : 'jumpOff',
      supportId: to === b ? id : backId, path: [from, to], ...flight,
    } });
    return links;
  }
}

// A free takeoff point may be in a pocket between the wall and a sofa.
// Check the whole route before assuming that an existing edge is usable.
export function climbLinks(world: NativeRoomWorld, passes: readonly {to:Vec3;dx:number;dz:number}[] = []) {
  const links = catRouteLinks(world);
  const scale = world.catScale;
  const surfaces = world.objects.map(o => ({ object:o, id: o.instanceId, pads: trailLandings(o, world) }))
    .filter(s => s.pads.length);
  function connect(a: Vec3, b: Vec3, id: string, backId = id) {
    const pair = climbPair(world, a, b, id, backId);
    if (!pair) return false;
    links.push(...pair);
    return true;
  }
  for (const { id, pads } of surfaces) {
    // A wall landing needs a lateral approach from a raised support.
    if (world.objects.some(o=>o.instanceId===id && o.wallAxis!==undefined)) continue;
    if (links.some(l => l.leg.supportId === id && l.to[1] > FLOOR_Y && l.from[1] === FLOOR_Y)
      && searchRoomRoute(world.home, pads[0], world, links, pads).legs?.length) continue;
    for (const top of pads) {
      if (top[1] - FLOOR_Y > 1.5) continue;
      let count = 0;
      for (let i = 0; i < 16 && count < 5; i++) {
        const angle = i * 5 * Math.PI / 8;
        for (const reach of [2.4, 3.5, 4.7, 5, 5.5, 6.25]) {
          const foot: Vec3 = [top[0] + Math.sin(angle)*reach*scale, FLOOR_Y, top[2] + Math.cos(angle)*reach*scale];
          if (isFree(foot, world) && connect(foot, top, id)) { count++; break; }
        }
      }
    }
    // A bed or table can be an intermediate step up to a tall cabinet.
    if (searchRoomRoute(world.home, pads[0], world, links, pads).legs?.length) continue;
    for (const other of surfaces) {
      if (other.id === id) continue;
      for (const top of pads) if (other.pads.some(point => connect(point, top, id, other.id))) break;
    }
  }
  // The floor graph rarely needs a wall board. For a drawn transfer
  // connect its actual top in both directions, including another board.
  for(const [i,a] of surfaces.entries())for(const b of surfaces.slice(i+1)) {
    const wall=a.object.wallAxis!==undefined || b.object.wallAxis!==undefined;
    const pair=[a.object.modelId,b.object.modelId];
    if(!wall && !(pair.includes('livingLowTable') && pair.includes('shelfWood')))continue;
    if(pair.includes('chairShell'))continue;
    for(const from of a.pads)for(const to of b.pads)connect(from,to,b.id,a.id);
  }
  // A clear exit is already a supported takeoff. Avoid a walk back
  // to a floor grid cell between the tunnel and a low table.
  for(const {to,dx,dz} of passes)for(const {object,id,pads} of surfaces) {
    if(object.modelId!=='livingLowTable')continue;
    for(const pad of pads) {
      const x=pad[0]-to[0],z=pad[2]-to[2];
      if(x*dx+z*dz>.94*Math.hypot(x,z))connect(to,pad,id);
    }
  }
  for (const chair of world.objects) {
    if(chair.modelId!=='chairShell')continue;
    const pads=trailLandings(chair,world).filter(top=>shellLandingClear(chair,top,scale));

    // Supply actual side approaches even if the room grid only found
    // front-facing ones. Select the nearer safe side during path search.
    const sideX=Math.cos(chair.heading),sideZ=-Math.sin(chair.heading);
    for(const top of pads)for(const sign of [-1,1])for(const forward of [0,.26]) {
      for(const span of [2.4,3.3,3,2.7]) {
        const d=sign*span*scale*Math.sqrt(1-forward*forward), f=forward*span*scale;
        const foot:Vec3=[top[0]+sideX*d-sideZ*f,FLOOR_Y,top[2]+sideZ*d+sideX*f];
        if(shellLandingClear(chair,top,scale,foot) && isFree(foot,world) && connect(foot,top,chair.instanceId))break;
      }
    }
    for(let i=links.length-1;i>=0;i--) {
      const {from,to,leg}=links[i];
      if(leg.supportId!==chair.instanceId || to[1]<=FLOOR_Y+.01)continue;
      // These pads are alternate landings on one narrow seat. Walking
      // between them would require turning through the backrest.
      if(leg.kind==='walk' || !shellLandingClear(chair,to,scale,from))links.splice(i,1);
    }
  }
  return links;
}

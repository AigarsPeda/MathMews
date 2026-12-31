import { catTopWalkClear } from '@/utils/native-cat-clearance';
import { catLandingPoints } from '@/utils/native-cat-shortcuts';
import { NATIVE_MODEL_CATALOG, type NativeRoomObject, type NativeRoomWorld, type Vec3 } from '@/utils/native-room-geometry';
import { rotate } from '@/utils/native-room-physics';
import { isSeatingSofaDecorationId } from '@/constants/sofa-decorations';

// A transient foothold, never an editor target. The upholstered ridge is
// narrower than a normal resting place. Stay inside one back cushion and
// leave a paw span at its ends for the change of heading.
export function sofaBackSteps(world: NativeRoomWorld, seat: Vec3, goal: Vec3) {
  const sofa = world.objects.find(o => isSeatingSofaDecorationId(o.modelId) &&
    catLandingPoints(o, world).some(p => Math.hypot(p[0]-seat[0],p[1]-seat[1],p[2]-seat[2]) < .02));
  if (!sofa) return [];
  const pad = world.catScale / sofa.scale;
  const steps: { at: Vec3; id: string; board: number; cost: number }[] = [];
  for (const [board, { min, max }] of (NATIVE_MODEL_CATALOG[sofa.modelId].collisionBoxes ?? []).entries()) {
    if (Math.abs(sofa.position[1] + max[1]*sofa.scale - sofa.max[1]) > .015) continue;
    const along = max[0]-min[0] > max[2]-min[2] ? 0 : 2;
    const across = along === 0 ? 2 : 0;
    if (max[along]-min[along] < 1.6*pad || max[across]-min[across] < .8*pad || max[across] > 0) continue;
    const center = (min[along]+max[along])/2;
    const reach = (max[along]-min[along])/2 - .90*pad;
    for (const direction of [0, -.5, .5, -1, 1]) {
      const local: Vec3 = [0, max[1], 0];
      local[along] = center + direction*reach;
      // The cushions lean back. Their top lies behind the box centre.
      local[across] = min[across] + .45*(max[across]-min[across]);
      const at = rotate(local, sofa.heading).map((v,i) => sofa.position[i]+v*sofa.scale) as Vec3;
      const out = Math.hypot(goal[0]-at[0], goal[2]-at[2]);
      if (out > 6.35*world.catScale || !catTopWalkClear(at, at, world)) continue;
      steps.push({ at, board, id: sofa.instanceId, cost: out + Math.hypot(seat[0]-at[0], seat[2]-at[2]) });
    }
  }
  return steps.sort((a,b) => a.cost-b.cost);
}

// Only use models with a continuous load-bearing
// top. Other wall decorations, populated ledges and thin rails stay out.
export function trailLandings(object:NativeRoomObject, world:NativeRoomWorld):Vec3[] {
  if(object.wallAxis===undefined) {
    const pads=catLandingPoints(object,world);
    // Keep a continuous foothold along the clear front of fitted
    // worktops. The centre pad can require a sideways step both before
    // and after clearing a bread basket. All pads passed the same sweep.
    if (/^kitchenModern(FloorShelf|Counter|Sink)/.test(object.modelId) && pads.length>1) {
      const x=Math.sin(object.heading), z=Math.cos(object.heading);
      pads.sort((a,b)=>(b[0]-a[0])*x+(b[2]-a[2])*z);
    }
    return pads;
  }
  if(!['bathroomLongShelf','japaneseShelf','kitchenModernShelfSage'].includes(object.modelId) || !object.collidable ||
    object.movable || object.opened || object.supportId || !object.collisionBoxes?.length)return [];
  const normal=object.wallAxis,along=normal===2 ? 0 : 2;
  const pad=.57*world.catScale;
  const board=object.collisionBoxes.find(({min,max})=>Math.abs(max[1]-object.max[1])<.02 &&
    max[along]-min[along]>4*pad && max[normal]-min[normal]>=2*pad);
  if(!board || board.max[1]+1.55*world.catScale>2.65)return [];
  const spot:Vec3=[(board.min[0]+board.max[0])/2,board.max[1],(board.min[2]+board.max[2])/2];
  spot[normal]=board.max[normal]-pad;
  // Use the near halves of adjacent shelves. The paws remain on
  // the top boards and the front edge stays clear of the back rail.
  const neighbour=world.objects.find(o=>o!==object && o.wallAxis===normal &&
    o.modelId===object.modelId && Math.abs(o.position[along]-spot[along])<8*world.catScale);
  if(neighbour)spot[along]+=Math.sign(neighbour.position[along]-spot[along])*
    Math.min(world.catScale,(board.max[along]-board.min[along])/2-2*pad);
  // At a room corner, take off and land towards the inside ends of
  // the boards. Keep two paw radii clear of either end during the turn.
  else if(world.objects.some(o=>o.wallAxis===along && o.modelId===object.modelId &&
    Math.hypot(o.position[0]-spot[0],o.position[2]-spot[2])<10*world.catScale)) {
    spot[along]-=Math.min(1.47*world.catScale,(board.max[along]-board.min[along])/2-2*pad);
  }
  return catTopWalkClear(spot,spot,world) ? [spot] : [];
}

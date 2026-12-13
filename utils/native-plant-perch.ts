import { isSeatingSofaDecorationId } from '@/constants/sofa-decorations';
import { FLOOR_Y, NATIVE_MODEL_CATALOG, type NativeRoomObject, type NativeRoomWorld, type Vec3 } from '@/utils/native-room-geometry';
import { rotate } from '@/utils/native-room-physics';
import { LEAF_EDGE_RADIUS, restingLeafEdge } from '@/utils/native-plant-play';

export type PlantPerch = { leaf: number; stance: number; width: number };
type Candidate = {
  support: NativeRoomObject; seat: Vec3; heading: number; perch: PlantPerch; distance: number;
};

// Keep the turning cat, its head and the swatting paw clear of higher parts
// of the sofa, the lamp and props placed on the landing surface.
function unobstructed(seat: Vec3, edge: Vec3, world: NativeRoomWorld) {
  const c = world.catScale;
  return world.objects.every(object => {
    if (!object.solid && !object.collidable) return true;
    const boxes = [...(object.collisionBoxes ?? [object]), ...object.interactionBoxes ?? []];
    return boxes.every(box => {
      if (box.max[1] <= seat[1] + .025*c || box.min[1] > seat[1] + 1.65*c) return true;
      const distance = (x: number, z: number) => Math.hypot(
        Math.max(0, box.min[0]-x, x-box.max[0]), Math.max(0, box.min[2]-z, z-box.max[2]));
      if (distance(seat[0],seat[2]) < .52*c) return false;
      for (let i=1; i<=12; i++) {
        const t=i/12, y=seat[1]+.76*c+(edge[1]-seat[1]-.76*c)*t;
        const radius=(t<.75 ? .32 : .12)*c;
        if (box.max[1] > y-radius && box.min[1] < y+radius &&
          distance(seat[0]+(edge[0]-seat[0])*t,seat[2]+(edge[2]-seat[2])*t)<radius) return false;
      }
      return true;
    });
  });
}

/** Try cushion tops and the flat armrests of each nearby sofa in its local frame. */
export function plantPerchCandidates(plant: NativeRoomObject, world: NativeRoomWorld) {
  const candidates: Candidate[] = [], c = world.catScale;
  const edges = plant.leaves?.map(p => restingLeafEdge(plant.position, p, plant.scale)) ?? [];
  for (const support of world.objects) {
    if (!support.seat || !isSeatingSofaDecorationId(support.modelId)) continue;
    const { modelId, scale, position, heading } = support;
    const along = modelId === 'sofaB' ? 2 : 0;
    for (const box of NATIVE_MODEL_CATALOG[modelId].collisionBoxes ?? []) {
      const y = position[1] + box.max[1]*scale;
      const cushion = Math.abs(y-support.seat[1]) < .03*scale;
      // The solid wooden and padded arms rise by different amounts. Identify
      // the long, narrow support beside the cushion and use its actual top.
      const rise = (y - support.seat[1]) / scale;
      const arm = modelId !== 'sofaCreamCloud' && rise > .1 && rise < .45
        && box.max[along]-box.min[along] < .45 && box.max[2-along]-box.min[2-along] > .8;
      if ((!arm && !cushion) || y-FLOOR_Y > 3*c) continue;
      const stance = arm ? .55 : 1, width = arm ? .68 : 1;
      // A circle enclosing the four pads also supports the pivot after landing.
      const inset = (Math.hypot(.43*stance,.215*width)+.08)*c/scale;
      if ([0,2].some(axis => box.max[axis]-box.min[axis] < 2*inset)) continue;
      for (const [leaf, edge] of edges.entries()) {
        const local = rotate(edge.map((v,i)=>(v-position[i])/scale), -heading);
        const clamp = (axis: number) => Math.min(box.max[axis]-inset,Math.max(box.min[axis]+inset,local[axis]));
        const seat = rotate([clamp(0),box.max[1],clamp(2)],heading).map((v,i)=>position[i]+v*scale) as Vec3;
        const dx = edge[0]-seat[0], dz = edge[2]-seat[2];
        const distance = Math.hypot(dx,dz,edge[1]-y-.75*c);
        // Shoulder, forward weight shift and bent foreleg, plus pad and blade.
        if (distance > (1.49*c + .18*world.radius + LEAF_EDGE_RADIUS*plant.scale)
          || Math.hypot(dx,dz) < .48*c || Math.max(Math.abs(seat[0]),Math.abs(seat[2]))+.55*c>2.32
          || !unobstructed(seat,edge,world)) continue;
        candidates.push({ support, seat, heading: Math.atan2(dx,dz), perch:{ leaf, stance, width }, distance });
      }
    }
  }
  return candidates.sort((a,b)=>a.distance-b.distance);
}

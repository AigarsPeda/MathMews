import type { FallenProp } from '@/types/game';
import type { CleanupJob } from '@/utils/household-cleanup';
import { WALL_PLACEMENT_MAX, WALL_PLACEMENT_MIN } from '@/constants/room-geometry';
import { FLOOR_Y, NATIVE_MODEL_CATALOG, type NativeRoomObject, type NativeRoomWorld, type Vec3 } from '@/utils/native-room-geometry';

// Only standalone GLB roots. Books modelled as part of a shelf have no independent transform.
const loose = new Set(['japaneseVase', 'booksPile', 'booksNotebooks', 'japaneseCup', 'kitchenLoftJar', 'officePencilHolder']);
export function trailKnockable(object: NativeRoomObject): boolean {
  const lamp = object.modelId === 'lampTableCeramic' && object.supportId !== undefined;
  return (lamp || loose.has(object.modelId)) && !object.movable && object.wallAxis === undefined;
}

type Exit = {
  x: number; z: number; axis: Vec3; lip: number; edge: number; side: number; distance: number; cost: number;
  turn: number; dip: number; flight: number; target: number;
  give?: [number, number]; // clear shelf along -axis and +axis for a sideways blow
  bookAxis?: Vec3; books?: Vec3[];
};
const LAMP_PITCH = .12; // seconds from the blow to the full lean
const LAMP_SKID = .11; // maximum seconds of sliding along the rim
const LAMP_SHIFT = .20; // longest slide along the rim
export type TrailKnockPlan = {
  center: Vec3; halfX: number; halfZ: number; halfY: number; cos: number; sin: number;
  extentX: number; extentZ: number;
  still?: TrailKnockState; resting?: TrailKnockState;
  scale: number; round: boolean; lamp: boolean; belly: number; floor: number; drop: number; exits: Exit[];
};
export type TrailKnockState = {
  cat: Vec3; paws: Vec3[];
  fall?: { exit: Exit; time: number; slide: number; flight: number; settled: boolean; held?: Vec3; lift?: number; turn?: number; contact?: Vec3; lean?: number; shift?: number; skid?: number;
    deflect?: { rim: number; end: number; normal: number } };
};

// Compute each trajectory once on JS. Keep the inflated envelope for obstacle
// and landing checks, but start tipping at the uninflated supporting face.
export function trailKnockPlan(object: NativeRoomObject, objects: NativeRoomObject[], offset?: Vec3): TrailKnockPlan {
  const { scale, heading, min, max } = object;
  const meta = NATIVE_MODEL_CATALOG[object.modelId];
  const halfX = (meta.max[0] - meta.min[0]) * scale / 2, halfZ = (meta.max[2] - meta.min[2]) * scale / 2;
  const halfY = (max[1] - min[1]) / 2;
  const center: Vec3 = [(min[0] + max[0]) / 2, min[1] + halfY, (min[2] + max[2]) / 2];
  const cos = Math.cos(heading), sin = Math.sin(heading);
  const vase = object.modelId === 'japaneseVase', lamp = object.modelId === 'lampTableCeramic';
  const round = lamp || vase || object.modelId === 'kitchenLoftJar' || object.modelId === 'officePencilHolder';
  const radius = .01 + Math.hypot(halfY, round ? halfX : Math.hypot(halfX, halfZ));
  const owner = objects.find(o => o.instanceId === object.supportId);
  const floor = object.rugLift ? min[1] : FLOOR_Y;
  const drop = owner ? Math.max(0, min[1] - floor) : 0;
  const exits: Exit[] = [];
  const obstacles = objects.filter(o => o !== owner && o !== object && o.max[1] > FLOOR_Y + .025
    && o.min[1] < max[1] && (o.solid || o.wallAxis !== undefined || trailKnockable(o)));
  // A plant's bounding box can cover a neighbouring shelf even though
  // its individual stems and leaves leave an open path past the rim.
  const sweep = lamp ? obstacles.flatMap(o => o.collisionBoxes?.length ? o.collisionBoxes : [o]) : obstacles;
  for (let i = 0; i < (lamp ? 24 : 12); i++) {
    // A coarse fan can leave only a way back through the cat. Refine it
    // for lamps that already yield, so the set the planner reads is unchanged.
    if (i === 12 && !exits.some(exit => exit.cost < 10)) break;
    const angle = (owner?.heading ?? heading) + (i + (i < 12 ? 0 : .5)) * Math.PI / 6;
    const x = Math.sin(angle), z = Math.cos(angle);
    let lip = 0, edge = 0, nx = x, nz = z;
    if (owner) {
      const bounds = NATIVE_MODEL_CATALOG[owner.modelId];
      const c = Math.cos(owner.heading), s = Math.sin(owner.heading);
      const dx = center[0] - owner.position[0], dz = center[2] - owner.position[2];
      const du = x*c - z*s, dv = x*s + z*c;
      const face = (axis: number, start: number, dir: number) => Math.abs(dir) < 1e-6 ? Infinity :
        ((dir > 0 ? bounds.max[axis] : bounds.min[axis]) * owner.scale - start) / dir;
      const a = face(0, dx*c - dz*s, du), b = face(2, dx*s + dz*c, dv);
      lip = Math.max(0, Math.min(a,b));
      edge = Math.max(0, Math.min(a + radius/Math.abs(du), b + radius/Math.abs(dv)));
      // An oblique push slides along the rim while rotating about it.
      nx = a < b ? Math.sign(du)*c : Math.sign(dv)*s;
      nz = a < b ? -Math.sign(du)*s : Math.sign(dv)*c;
    }
    const u = nx * cos - nz * sin, v = nx * sin + nz * cos;
    // At 90 degrees the outside of the mesh, including overhanging book covers, rests on the floor.
    const side = meta.placementHull?.length ? Math.max(...meta.placementHull.map(([a,b]) =>
      ((a - (meta.min[0] + meta.max[0]) / 2) * u + (b - (meta.min[2] + meta.max[2]) / 2) * v) * scale))
      : round ? halfX : Math.abs(u)*halfX + Math.abs(v)*halfZ;
    const distance = edge + (drop ? .16 + .28 * Math.sqrt(drop) : halfY + side);
    const endX = center[0] + x * distance - (offset?.[0] ?? 0), endZ = center[2] + z * distance - (offset?.[2] ?? 0);
    let cost = edge + (round ? 0 : .15 * Math.min(Math.abs(x*cos-z*sin), Math.abs(x*sin+z*cos)));
    // Between shelf boards only the open front clears the rear rails and uprights.
    if (owner?.modelId === 'shelfWood' && owner.max[1] > min[1] && i !== 0) cost += 20;
    // Price the walls and furniture along this path, moved by a sideways shift.
    const obstruction = (sx: number, sz: number) => {
      let total = 0;
      // The full rotation envelope must fit from the tipping point onward.
      const rotationRun = lamp ? distance - lip : 0;
      const rimX = endX - x*rotationRun, rimZ = endZ - z*rotationRun;
      if (Math.min(endX+sx, endZ+sz, rimX+sx, rimZ+sz) < WALL_PLACEMENT_MIN + radius
        || Math.max(endX+sx, endZ+sz, rimX+sx, rimZ+sz) > WALL_PLACEMENT_MAX - radius) total += 100;
      // Test the swept segment against the expanded boxes. Most furniture
      // lies outside even the first slab, especially in the full apartment.
      const startX = center[0]+sx, startZ = center[2]+sz;
      const dx = x || 1e-9, dz = z || 1e-9;
      for (const o of sweep) {
        const x0 = (o.min[0]-radius-startX)/dx, x1 = (o.max[0]+radius-startX)/dx;
        const begin = lamp && o.max[1] < min[1] ? lip : 0;
        if ((dx > 0 ? x0 : x1) > distance || (dx > 0 ? x1 : x0) < begin) continue;
        const z0 = (o.min[2]-radius-startZ)/dz, z1 = (o.max[2]+radius-startZ)/dz;
        const first = Math.max(begin, dx > 0 ? x0 : x1, dz > 0 ? z0 : z1);
        const last = Math.min(distance, dx > 0 ? x1 : x0, dz > 0 ? z1 : z0);
        if (first <= last) {
          total += 10 + last - first;
          if (lamp) break;
        }
      }
      return total;
    };
    cost += obstruction(0,0);
    let give: Exit['give'];
    if (lamp && owner && cost < 10) {
      const bounds = NATIVE_MODEL_CATALOG[owner.modelId];
      const c = Math.cos(owner.heading), s = Math.sin(owner.heading);
      const foot = .17*scale;
      const clear = (dir: number) => {
        let room = 0;
        for (let k = 1; k <= 4; k++) {
          const shift = dir*k*LAMP_SHIFT/4, sx = nz*shift, sz = -nx*shift;
          const dx = center[0]+sx-owner.position[0], dz = center[2]+sz-owner.position[2];
          const a = dx*c-dz*s, b = dx*s+dz*c;
          if (a-foot < bounds.min[0]*owner.scale || a+foot > bounds.max[0]*owner.scale
            || b-foot < bounds.min[2]*owner.scale || b+foot > bounds.max[2]*owner.scale || obstruction(sx,sz)) break;
          room = k*LAMP_SHIFT/4;
        }
        return room;
      };
      give = [clear(-1),clear(1)];
    }
    let bookAxis: Vec3 | undefined, books: Vec3[] | undefined;
    if (object.modelId === 'booksPile' && drop) {
      // In open space let the pile tumble onto the covers. Each Binding
      // carries its own pages and lettering. A full half-turn reverses
      // the stack so the last book is now the one touching the floor.
      const room = radius + .42*scale;
      const space = Math.min(endX-WALL_PLACEMENT_MIN,endZ-WALL_PLACEMENT_MIN,
        WALL_PLACEMENT_MAX-endX,WALL_PLACEMENT_MAX-endZ) > room &&
        obstacles.every(o=>Math.hypot(Math.max(0,o.min[0]-endX,endX-o.max[0]),Math.max(0,o.min[2]-endZ,endZ-o.max[2]))>room);
      if (space) bookAxis = [v,0,-u];
      if (space) books = [0,1,2,3].map((index):Vec3=>{
        const across = [-.21,.13,-.09,.24][index];
        const along = [-.33,-.12,.09,.32][index];
        return [along*u-across*v,(index-3)*.01,along*v+across*u];
      });
    }
    // The shade is wider than the foot. The common tangent through the
    // foot bevel and woven rim gives a stable two-point rest on the floor.
    const target = lamp ? Math.atan2((.465-.0119)*scale, side*(1-.166796/.312))
      : books ? Math.PI : Math.PI/2;
    const rest = lamp ? (halfY-.465*scale)*Math.cos(target) + side*Math.sin(target) : books ? halfY : side;
    const descent = Math.max(0, drop + halfY - rest);
    // From the lip to full clearance the prop still pivots past the rim.
    // Keep the trailing base above that corner even on diagonal exits:
    // (halfY - fall)*cos(theta) + overhang*sin(theta) >= halfY.
    const tipRun = edge - lip;
    const normal = tipRun * (nx*x + nz*z);
    const airRun = (distance-edge)/1.3; // remaining .3 goes into braking
    const turn = Math.min(Math.PI/2, normal/halfY, target*tipRun/(tipRun+airRun));
    // The centre descends quadratically during tipping. Limit the dip by
    // corner clearance, gravity and the maximum speed on short drops.
    // Carry its downward speed (2*dip / tip duration) into free flight.
    const ratio = tipRun > 0 ? airRun/tipRun : 0;
    const dip = Math.max(0, Math.min(turn*(normal-halfY*turn/2), descent/(1+ratio)**2,
      books ? (drop+halfY-Math.hypot(halfY,side))/2 : descent,
      (descent - .5*9.81*(airRun/2.2)**2)/(1+2*ratio)));
    const flight = drop ? Math.sqrt(2 * Math.max(.05, descent - dip*(1+2*ratio)) / 9.81)
      : .22 + .18 * Math.sqrt(halfY);
    exits.push({x,z,axis:[nz,0,-nx],lip,edge,side,distance,cost,bookAxis,books,turn,dip,flight,target,...(give && {give})});
  }
  // World axes for the broad phase. The precise sweep below uses local axes.
  const extentX = round ? halfX : Math.abs(cos)*halfX + Math.abs(sin)*halfZ;
  const extentZ = round ? halfX : Math.abs(sin)*halfX + Math.abs(cos)*halfZ;
  return { center, halfX, halfZ, halfY, cos, sin, extentX, extentZ, scale, round, lamp, belly: vase ? .31 * scale : 0, floor, drop, exits };
}

// Rotate around each binding's vertical axis. The book centres lie on
// that axis so the pages, spine and cover rotate around their shared centre.
export function trailBookPose(fall: NonNullable<TrailKnockState['fall']>, index:number): {offset:Vec3; spin:number; tilt:number} {
  'worklet';
  const end = fall.exit.books?.[index];
  if (!end) return {offset:[0,0,0],spin:0,tilt:0};
  const phase = (fall.time-fall.slide)/fall.flight;
  const t = Math.min(1,Math.max(0,(phase-.14+.03*index)/.92));
  const spread = t*t*(3-2*t)*(1-(fall.lift ?? 0));
  // Upper volumes lift farther on impact and stop later. After the
  // half-turn, negative local Y points up from the floor.
  const bounce = Math.min(1,Math.max(0,(phase-1)/(.56-.07*index)));
  const lift = (.046*(3-index))*4*bounce*(1-bounce);
  const spin = [.49,-.38,.33,-.46][index]*spread;
  // The bindings fan out along the rotating normal as soon as the pile
  // clears the shelf. Gap and angular lag vanish at impact, before the
  // individual rebounds. The centre of mass keeps the ballistic arc.
  const air = Math.max(0,Math.min(1,phase));
  const split = air<1 ? Math.sin(Math.PI*air)**2*(index-1.5) : 0;
  const tilt = .16*split;
  return {offset:[end[0]*spread,end[1]*spread+.20*split-lift,end[2]*spread],spin,tilt};
}

// Project the four bindings separately once they open. On low boards a
// spreading cover can reach the floor before the original pile would.
// Dimensions and spine spacing match book() in scripts/3d/render_assets.py.
function bookHeight(fall: NonNullable<TrailKnockState['fall']>, angle: number, scale: number) {
  'worklet';
  const [v,,minusU] = fall.exit.bookAxis!;
  const c = Math.cos(angle), s = Math.sin(angle);
  let height = 0;
  for (let i=0; i<4; i++) {
    const { offset, spin, tilt } = trailBookPose(fall,i);
    const yaw = spin + .08*i;
    const a = Math.cos(yaw), b = Math.sin(yaw);
    const depth = .5*Math.abs(minusU*a+v*b) + .34*Math.abs(v*a-minusU*b);
    const extent = depth*Math.abs(Math.sin(angle+tilt)) + .09*Math.abs(Math.cos(angle+tilt));
    const along = v*offset[2] - minusU*offset[0];
    height = Math.max(height, extent + along*s - (offset[1]+.17*(i-1.5))*c);
  }
  return height*scale;
}

// Only move independent props with an unobstructed way off their support.
// Keep the planner and renderer on the same set of yielding objects.
export function trailProps(objects: NativeRoomObject[], offset?: Vec3) {
  const plans = new Map<string, TrailKnockPlan>();
  for (const object of objects) {
    if (!trailKnockable(object) || objects.some(o => o.supportId === object.instanceId)) continue;
    const plan = trailKnockPlan(object, objects, offset);
    if (plan.lamp && !plan.drop) continue;
    plan.exits = plan.exits.filter(exit => exit.cost < 10);
    if (plan.exits.length) plans.set(object.instanceId, plan);
  }
  return plans;
}

// Meridians of the foot, ceramic body, neck, woven rim and tapered shade
// in lampTableCeramic.glb. Each pair of rings encloses a solid frustum.
// The wide rim must not turn the empty space below it into a collider.
const lampRings = [
  [0,.146085], [.00319,.158042], [.0119,.166796], [.024,.17], [.056,.17], [.08,.146],
  [.08,.126], [.125,.156], [.176,.174], [.23,.18], [.284,.174],
  [.335,.156], [.3785,.127], [.412,.09], [.433,.047], [.435,.034],
  [.465,.034], [.465,.312], [.476,.304], [.476,.297], [.815,.19],
];

const LAMP_SHADE = 18; // first sloped section above the open woven rim

// Return the earliest touching fraction of the sweep, or -1 for a miss.
function touchesLamp(x:number, y:number, z:number, dx:number, dy:number, dz:number, reach:number, scale:number, from:number) {
  'worklet';
  let first=-1;
  for (let i=from;i<lampRings.length;i++) {
    const bottom=lampRings[i-1][0]*scale, top=lampRings[i][0]*scale;
    if (bottom===top || Math.min(y,y+dy)>top+reach || Math.max(y,y+dy)<bottom-reach) continue;
    const base=lampRings[i-1][1]*scale, dr=lampRings[i][1]*scale-base, height=top-bottom;
    // Project the sphere centre onto the sloped wall or either cap.
    // The squared distance to this solid is convex along the sweep, so
    // once a touching point is known every miss below it precedes entry.
    let lo=0, hi=1, hit=-1;
    for (let j=0;j<20;j++) {
      const t=j===0 ? 1 : j===1 && hit<0 ? 0 : (lo+hi)*.5;
      const a=x+t*dx, b=z+t*dz, h=y+t*dy-bottom;
      const r=Math.hypot(a,b);
      const f=h<0 && r<=base ? 0 : h>height && r<=base+dr ? 1
        : Math.max(0,Math.min(1,((r-base)*dr+h*height)/(dr*dr+height*height)));
      const radial=Math.max(0,r-base-dr*f), vertical=h-height*f;
      if (h>=0 && h<=height && r<=base+dr*h/height || radial*radial+vertical*vertical<=reach*reach) hit=hi=t;
      else if (hit>=0 || radial*(a*dx+b*dz)/Math.max(r,1e-9)+vertical*dy<0) lo=t;
      else hi=t;
      if (lo===hi) break;
    }
    if (hit>=0 && (first<0 || hit<first)) first=hit;
  }
  return first;
}

// Sweep the displayed pad, torso or head sphere against the prop in its
// local frame. Squared distance to a cylinder/box is convex along a segment.
// Test the actual 3D closest point, including a fast descending jump.
// Returns the touching fraction of the sweep or -1. Only the lamp resolves
// the instant of entry. Other props respond from the displayed pose (1).
function touches(plan:TrailKnockPlan,from:Vec3,to:Vec3,reach:number,ring=1) {
  'worklet';
  const {center,halfX,halfY,halfZ,cos,sin}=plan;
  if(Math.max(from[1],to[1])+reach<center[1]-halfY ||
     Math.min(from[1],to[1])-reach>center[1]+halfY)return -1;
  const x=from[0]-center[0],z=from[2]-center[2];
  const dx=to[0]-from[0],dz=to[2]-from[2],dy=to[1]-from[1];
  const u=x*cos-z*sin,v=x*sin+z*cos,du=dx*cos-dz*sin,dv=dx*sin+dz*cos;
  if(Math.abs(u+du*.5)>halfX+reach+Math.abs(du)*.5 ||
     Math.abs(v+dv*.5)>halfZ+reach+Math.abs(dv)*.5)return -1;
  if(plan.lamp)return touchesLamp(x,from[1]-center[1]+halfY,z,dx,dy,dz,reach,plan.scale,ring);
  let lo=0,hi=1;
  for(let i=0;i<14;i++) {
    const t=i===0 ? 1 : i===1 ? 0 : (lo+hi)*.5;
    const a=u+t*du,b=v+t*dv,h=from[1]+dy*t-center[1];
    const factor=plan.round ? Math.max(0,1-halfX/Math.max(1e-9,Math.hypot(a,b))) : 0;
    const ex=plan.round ? a*factor : a-Math.min(halfX,Math.max(-halfX,a));
    const ez=plan.round ? b*factor : b-Math.min(halfZ,Math.max(-halfZ,b));
    const ey=h-Math.min(halfY,Math.max(-halfY,h));
    if(ex*ex+ey*ey+ez*ez<=reach*reach)return 1;
    if(ex*du+ey*dy+ez*dv<0)lo=t;
    else hi=t;
    if(lo===hi)return -1;
  }
  return -1;
}

// The vase rolls on its ellipsoidal belly. Other props pivot over a straight edge.
function supportHeight(plan: TrailKnockPlan, side: number, angle: number) {
  'worklet';
  const c = Math.cos(angle), s = Math.sin(angle);
  if (plan.lamp) {
    // The lamp rebounds on the bevel, then the rim meets the floor.
    return plan.halfY*c + Math.max(.146085*side*s/.312,
      .158042*side*s/.312-.00319*plan.scale*c, .166796*side*s/.312-.0119*plan.scale*c);
  }
  return plan.belly ? Math.hypot(plan.belly * c, side * s) + (plan.halfY - plan.belly) * c : plan.halfY * c + side * s;
}

function contactReach(index: number, radius: number) {
  'worklet';
  return (index < 4 ? .18 : index === 7 ? .34 : .38) * radius;
}

// The head joint is behind the muzzle and the paw joints stop short of
// the toes. Fit the cheek lobes, lower muzzle and foretoes separately to
// the skinned GLB instead of enlarging the entire head or foot. Entries
// are [joint, side, up, forward, radius] in cat units on the chest bearing.
const lampContacts = [
  [7,-.27,.05,.17,.2288], [7,.27,.05,.17,.2288],
  [7,-.39,.025,.225,.16], [7,.39,.025,.225,.16],
  [7,-.33,.012,.285,.14], [7,.33,.012,.285,.14],
  [7,0,-.015,.30,.112], [7,0,.09,.38,.055],
  [0,0,-.03,.16,.08], [1,0,-.03,.16,.08],
];
function lampPoint(joints: Vec3[], index: number, radius: number): Vec3 {
  'worklet';
  const [joint, side, up, forward] = lampContacts[index];
  const anchor = joints[joint], chest = joints[4], spine = joints[5];
  const dx = chest[0]-spine[0], dz = chest[2]-spine[2];
  const scale = radius/1.04, d = Math.max(.25*scale, Math.hypot(dx,dz));
  return [anchor[0]+scale*(forward*dx+side*dz)/d, anchor[1]+up*scale,
    anchor[2]+scale*(forward*dz-side*dx)/d];
}

// The clear exit may run back against the blow. Divert that part of
// the push into the skid, bounded by the actual motion along the rim.
// A shorter clear run brakes sooner, preserving the initial speed.
function rimSlide(exit: Exit, dx: number, dz: number, dt: number) {
  'worklet';
  if (!exit.give) return undefined;
  const tangent = (exit.axis[0]*dx+exit.axis[2]*dz)/dt;
  const opposed = Math.max(0,-(exit.x*dx+exit.z*dz)/dt);
  const speed = Math.min(4,4*Math.abs(tangent),2*Math.abs(tangent)+opposed);
  const room = tangent < 0 ? exit.give[0] : exit.give[1];
  if (!speed || !room) return undefined;
  const skid = Math.min(LAMP_SKID, 2*room/speed);
  return {shift: Math.sign(tangent)*speed*skid/2, skid};
}

function rimTravel(time: number, shift: number, skid: number) {
  'worklet';
  const t = Math.min(1,time/skid);
  return shift*t*(2-t);
}

// A cat can come down over the lamp, where the direction of the blow says
// little about the way out. Compare how far each path would press the shade
// into the torso and head while they finish the landing. Metres, summed
// over the first quarter of a second.
function lampCrowding(plan: TrailKnockPlan, exit: Exit, slide: ReturnType<typeof rimSlide>, joints: Vec3[], prior: Vec3[], radius: number, dt: number) {
  'worklet';
  let total = 0;
  for (let k = 1; k <= 4; k++) {
    // Compare both bodies at the same future instant on every sample.
    const time = .06*k, travel = 1.4*time, lead = time/dt;
    const along = slide ? rimTravel(time,slide.shift,slide.skid) : 0;
    const x = plan.center[0]+exit.x*travel+exit.axis[0]*along, z = plan.center[2]+exit.z*travel+exit.axis[2]*along;
    let depth = 0;
    for (let i = 4; i < 8; i++) {
      const a = prior[i], b = joints[i], reach = contactReach(i,radius);
      if (Math.abs(b[1]+(b[1]-a[1])*lead-plan.center[1]) > plan.halfY+reach) continue;
      depth = Math.max(depth, plan.halfX+reach-Math.hypot(b[0]+(b[0]-a[0])*lead-x, b[2]+(b[2]-a[2])*lead-z));
    }
    total += depth;
  }
  return total;
}

export type TrailKnockFrame = {
  timestamp: number; previous?: TrailKnockState; current: TrailKnockState;
  minX: number; minY: number; minZ: number; maxX: number; maxY: number; maxZ: number;
};

// All armed objects see one sample per Filament frame. Include both ends of
// each swept sphere, even when neither endpoint touches the prop.
function knockFrame(timestamp: number, previous: TrailKnockState | undefined, cat: Vec3, paws: Vec3[], radius: number): TrailKnockFrame {
  'worklet';
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  const count = paws.length, old = previous?.paws;
  // Partial rigs also test the root footprint. A full rig uses joints alone.
  for (let i = count === 8 ? 0 : -1; i < count; i++) {
    const b = i < 0 ? cat : paws[i];
    const a = (i < 0 ? previous?.cat : old?.[i]) ?? b;
    const ax = a[0], ay = a[1], az = a[2], bx = b[0], by = b[1], bz = b[2];
    // Enclose the extra cheek and toe spheres at any bearing.
    const reach = i === 7 ? .59 * radius : i < 0 ? .38 * radius : i < 2 ? .24 * radius : contactReach(i, radius);
    minX = Math.min(minX, Math.min(ax, bx) - reach);
    minY = Math.min(minY, Math.min(ay, by) - reach);
    minZ = Math.min(minZ, Math.min(az, bz) - reach);
    maxX = Math.max(maxX, Math.max(ax, bx) + reach);
    maxY = Math.max(maxY, Math.max(ay, by) + reach);
    maxZ = Math.max(maxZ, Math.max(az, bz) + reach);
  }
  return { timestamp, previous, current: { cat, paws }, minX, minY, minZ, maxX, maxY, maxZ };
}

// Test the whole fall against occupied space, including the lateral skid.
// The rotating lamp fits inside a sphere; the resident is a vertical column.
function lampObstruction(plan: TrailKnockPlan, exit: Exit, shift: number, occupants: Vec3[]) {
  'worklet';
  const radius = Math.hypot(plan.halfX, plan.halfY) + .25;
  const x = plan.center[0] + exit.axis[0]*shift, z = plan.center[2] + exit.axis[2]*shift;
  let worst = 0;
  for (const point of occupants) {
    const dx = point[0]-x, dz = point[2]-z;
    const t = Math.max(0, Math.min(exit.distance, dx*exit.x + dz*exit.z));
    worst = Math.max(worst, radius-Math.hypot(dx-exit.x*t, dz-exit.z*t));
  }
  return worst;
}

export function advanceTrailKnock(plan: TrailKnockPlan, previous: TrailKnockState | undefined,
  cat: Vec3, paws: Vec3[], radius: number, seconds: number, readOccupants?: () => Vec3[]): TrailKnockState {
  'worklet';
  const dt = Math.min(.1, Math.max(0, seconds));
  if (!previous) return { cat, paws };
  if (!dt || previous.fall?.settled) return previous;
  const fall = previous.fall;
  if (!fall) {
    let dx=cat[0]-previous.cat[0],dz=cat[2]-previous.cat[2];
    let travel=Math.hypot(dx,dz);
    // Ignore teleports. With an animated rig only a swept body part may hit.
    // The reduced-motion route has no bones and uses the footprint instead.
    if(travel>2*radius || Math.abs(cat[1]-previous.cat[1])>2*radius)return {cat,paws};
    const rig=paws.length===8;
    let origin=previous.cat,contact:Vec3|undefined,at=1,shade=false;
    const footprint=!rig && (!plan.lamp || !paws.length) && travel>=.12*radius*dt && touches(plan,previous.cat,cat,.38*radius)>=0
      && (!plan.drop || Math.max(previous.cat[1],cat[1])+.16*radius>=plan.center[1]-plan.halfY);
    if(!footprint) {
      let hit=false;
      const extra=plan.lamp && rig && previous.paws.length===8 ? lampContacts.length : 0;
      const moved=travel;
      for(let i=0;i<paws.length+extra;i++) {
        const k=i-paws.length;
        const a=k>=0 ? lampPoint(previous.paws,k,radius) : previous.paws[i];
        const b=k>=0 ? lampPoint(paws,k,radius) : paws[i];
        if(!a)continue;
        const speed=Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
        if(speed>2*radius || (moved<.12*radius*dt && speed<.6*radius*dt))continue;
        const reach=k>=0 ? lampContacts[k][4]*radius/1.04 : contactReach(i,radius);
        const t=touches(plan,a,b,reach);
        if(t<0 || hit && t>=at)continue;
        dx=b[0]-a[0];dz=b[2]-a[2];travel=Math.max(1e-6,Math.hypot(dx,dz));
        origin=a;contact=b;at=t;hit=true;
        if(!plan.lamp)break;
        // Several parts can arrive in one frame. The first one pushes.
        shade=touches(plan,a,b,reach,LAMP_SHADE)>=0;
      }
      if(!hit)return {cat,paws};
    }
    const awayX = (plan.center[0] - origin[0]) / radius, awayZ = (plan.center[2] - origin[2]) / radius;
    let exit = plan.exits[0], best = Infinity;
    const body = plan.lamp && rig && previous.paws.length===8;
    // Sample traffic only on impact. Once airborne the lamp keeps the
    // chosen momentum even if the reader moves or the route changes.
    const occupants = plan.lamp ? readOccupants?.() : undefined;
    for (const option of plan.exits) {
      const crowding = body ? lampCrowding(plan,option,rimSlide(option,dx,dz,dt),paws,previous.paws,radius,dt) : 0;
      const cost = option.cost + 3*crowding - .32 * (option.x * dx + option.z * dz) / travel - .22 * (option.x * awayX + option.z * awayZ);
      if (cost < best) { best = cost; exit = option; }
    }
    const rim = rimSlide(exit,dx,dz,dt);
    let deflect;
    if (occupants?.length) {
      // Preserve the initial push that clears the cat. At the rim the
      // foot can glance sideways onto another checked path on this face.
      // Never change the support normal or turn the lamp back into a wall.
      const [a,,b] = exit.axis;
      let blocked = lampObstruction(plan,exit,rim?.shift ?? 0,occupants);
      for (const option of plan.exits) {
        if (!blocked) break;
        if (option.axis[0]*a + option.axis[2]*b < .999) continue;
        const next = lampObstruction(plan,option,0,occupants);
        if (next >= blocked) continue;
        const tangent = option.x*a + option.z*b;
        const normal = (option.z*a - option.x*b)*option.distance - (exit.z*a - exit.x*b)*exit.distance;
        deflect = { rim: tangent*option.edge, end: tangent*option.distance, normal };
        blocked = next;
      }
    }
    const { flight, lip, edge } = exit;
    const edgeSpeed = (exit.distance - edge) / (1.3 * flight);
    // Do not accelerate the shade back into an incoming paw when
    // furniture leaves only an opposing exit.
    const drive = shade ? travel + Math.min(0,exit.x*dx+exit.z*dz) : travel;
    const impactSpeed = Math.min(2.49, edgeSpeed + .25 + (shade ? .9 : .45) * Math.min(1.6, drive / dt));
    const onTop = 2 * lip / (impactSpeed + edgeSpeed);
    const slide = plan.drop ? onTop + (edge-lip)/edgeSpeed : 0;
    // The shade is above the centre of mass. A blow there pitches the lamp
    // about the leading edge of its foot while it slides. Stay short of the
    // 22 degree balance point, so only the rim of the shelf tips it over.
    const lean = shade && slide ? Math.min(.3,.55*exit.turn)*Math.min(1,onTop/LAMP_PITCH) : undefined;
    // The sweep ends at the pose being displayed now. Show that first
    // contact before integrating the outgoing slide. Advancing by the
    // preceding frame here moved the object up to 7 cm ahead of the paw.
    // The lamp knows when it was struck, so it only moves for the rest of
    // the frame and responds equally at every frame rate.
    return { cat, paws, fall: { exit, time: (1-at)*dt, slide, flight, settled: false, contact, lean, shift: rim?.shift, skid: rim?.skid, deflect } };
  }
  const time = fall.time + dt;
  return { cat, paws, fall: { ...fall, time, settled: time >= fall.slide + 1.6 * fall.flight } };
}

// Undefined starts a fresh prop. Null means it is tracking the shared
// history, so misses need no per-object copies of all eight joints.
export function advanceTrailProp(plan: TrailKnockPlan, prior: TrailKnockState | null | undefined,
  frames: { value: TrailKnockFrame | undefined }, timestamp: number,
  position: { value: Vec3 }, contacts: { value: Vec3[] }, radius: number, seconds: number,
  readOccupants?: () => Vec3[]): TrailKnockState | null {
  'worklet';
  if (prior?.fall) return advanceTrailKnock(plan, prior, position.value, contacts.value, radius, seconds);
  if (seconds <= 0 && prior !== undefined) return prior;
  let frame = frames.value;
  if (!frame || frame.timestamp !== timestamp) {
    frame = knockFrame(timestamp, frame?.current, position.value, contacts.value, radius);
    frames.value = frame;
  }
  if (prior === undefined) return null;
  const [x, y, z] = plan.center;
  if (frame.maxX < x - plan.extentX || frame.minX > x + plan.extentX ||
      frame.maxZ < z - plan.extentZ || frame.minZ > z + plan.extentZ ||
      frame.maxY < y - plan.halfY || frame.minY > y + plan.halfY) return null;
  const previous = frame.previous;
  if (!previous) return null;
  const current = frame.current;
  // A missing animated rig is not evidence that the cat struck the lamp.
  // Reduced motion samples the planned footprint separately in stillProps.
  if (plan.lamp && !current.paws.length) return null;
  const next = advanceTrailKnock(plan, previous, current.cat, current.paws, radius, seconds, readOccupants);
  return next.fall ? next : null;
}

export function trailKnockPose(plan: TrailKnockPlan, fall: NonNullable<TrailKnockState['fall']>) {
  'worklet';
  if (fall.held) return { position: fall.held, angle: fall.exit.target * (1 - (fall.lift ?? 0)), axis: fall.exit.axis };
  const { exit, slide, flight, time } = fall;
  const { center, halfY, drop } = plan;
  const airDistance = (exit.distance - exit.edge) / 1.3;
  const speed = airDistance / flight;
  const tipping = (exit.edge-exit.lip)/speed;
  const onTop = slide - tipping;
  const run = onTop > 0 ? Math.min(1, time/onTop) : 0;
  const tip = tipping > 0 ? Math.max(0,Math.min(1,(time-onTop)/tipping)) : 0;
  const t = Math.max(0, (time - slide) / flight), air = Math.min(1, t);
  const rebound = t < 1 ? 0 : t < 1.44 ? (t - 1) * (1.44 - t) : t < 1.6 ? (t - 1.44) * (1.6 - t) : 0;
  const target = exit.target;
  const ratio = tipping > 0 ? flight/tipping : 0;
  const lean = time < slide ? fall.lean ?? 0 : 0;
  const q = lean ? 1-Math.min(1, time/Math.min(onTop,LAMP_PITCH)) : 0;
  // Leave the lean at rest and reach the release with its usual spin.
  const angle = lean ? (tip > 0 ? lean + (exit.turn-lean)*tip*tip*(3-2*tip) - exit.turn*tip*tip*(1-tip) : lean*(1-q*q))
    : drop ? exit.turn*tip + air*(exit.turn*ratio*(1-air) + (target-exit.turn)*air) - rebound*(exit.books ? .8 : 1.9)
    : target * air * (.65 + .35 * air) - rebound * 1.9;
  const axis = exit.axis;
  const c = Math.cos(angle), s = Math.sin(angle);
  const height = exit.books && t > 0 && t < 1.6 ? bookHeight(fall,angle,plan.scale)
    : exit.books ? halfY*Math.abs(c) + exit.side*s : supportHeight(plan, exit.side, angle);
  const braking = Math.min(1, Math.max(0, (t - 1) / .6));
  const travel = drop ? t >= 1.6 ? exit.distance :
    exit.lip * run + (exit.lip - speed * onTop) * run * (1 - run) + (exit.edge-exit.lip)*tip
      + airDistance * (air + .3 * braking * (2 - braking)) :
    exit.side * (1 - c) + halfY * s;
  let along = fall.shift ? rimTravel(time,fall.shift,fall.skid ?? LAMP_SKID) : 0;
  let outward = 0;
  if (fall.deflect && tip > 0) {
    const { rim, end, normal } = fall.deflect;
    // Both paths share the same supporting edge. Blend along it while
    // tipping, then use the new exit's full horizontal flight and skid.
    const span = (travel-exit.edge)/(exit.distance-exit.edge);
    const u = Math.min(1,tip*2);
    const tangent = rim + (end-rim)*span;
    along += (tangent - (exit.x*axis[0]+exit.z*axis[2])*travel - along)*u*u*(3-2*u);
    outward = normal*Math.max(0,span);
  }
  const px = center[0] + exit.x*travel + axis[0]*along - axis[2]*outward;
  const pz = center[2] + exit.z*travel + axis[2]*along + axis[0]*outward;
  if (lean) {
    // The foot rides on its leading bevel until that edge passes the rim.
    // Then the flat base pivots on the corner. Past the centre, blend the
    // height and its speed into the same release as an upright slide.
    const nx = -axis[2], nz = axis[0], out = nx*exit.x + nz*exit.z;
    const past = (travel-exit.lip)*out, start = halfY/Math.cos(lean), end = halfY-exit.dip;
    const lift = tip > 0 ? start + (end-start)*tip*tip*(3-2*tip)
        - (exit.edge-exit.lip)*out*Math.tan(lean)*tip*(1-tip)*(1-tip) + 2*exit.dip*tip*tip*(1-tip)
      : halfY*c + Math.min(supportHeight(plan,exit.side,angle)-halfY*c, (halfY*s-past)*s/c);
    return { position: [px, center[1]-halfY+lift, pz] as Vec3, angle, axis };
  }
  const y = !drop && t < 1 ? plan.floor + height + (center[1] - halfY - plan.floor) * (1 - air)
    : drop && t < 1 ? Math.max(plan.floor + height,
      center[1] - exit.dip*(tip*tip + 2*ratio*t) - .5*9.81*(t*flight)**2)
    : plan.floor + height + Math.max(.08, drop) * rebound;
  const position: Vec3 = [px, y, pz];
  return { position, angle, axis };
}

// The fall can clear every obstacle and still finish in an isolated
// pocket. Check both ends of a lamp's allowed sideways slide as well.
// Keep the full plans for restoring things already on the floor.
export function reachableFalls(plans: ReadonlyMap<string, TrailKnockPlan>, reachable: (point: Vec3) => boolean) {
  const result = new Map<string, TrailKnockPlan>();
  for (const [id, plan] of plans) {
    const exits = plan.exits.filter(exit => {
      const { position } = trailKnockPose(plan, { exit, time: 2 * exit.flight, slide: 0, flight: exit.flight, settled: true });
      if (!reachable(position)) return false;
      if (!exit.give) return true;
      const [x, y, z] = position;
      return [-exit.give[0], exit.give[1]].every(d => !d || reachable([x + exit.axis[0]*d, y, z + exit.axis[2]*d]));
    });
    if (exits.length) result.set(id, exits.length === plan.exits.length ? plan : { ...plan, exits });
  }
  return result;
}

// A moved shelf can lose all clear exits. Reconstruct the pose of an
// existing fall without arming that shelf for any new impacts.
export function withSavedFalls(plans: ReadonlyMap<string, TrailKnockPlan> | undefined, objects: NativeRoomObject[],
  saved?: FallenProp[]) {
  if (!saved?.length) return plans;
  let restored: Map<string, TrailKnockPlan> | undefined;
  for (const object of objects) {
    const target = object.apartmentTarget;
    if (!target || plans?.has(object.instanceId) || !trailKnockable(object)) continue;
    const key = target.room + ':' + target.id + ':' + object.modelId;
    if (!saved.some(item => item.id === key)) continue;
    restored ??= new Map(plans);
    restored.set(object.instanceId, trailKnockPlan(object, objects));
  }
  return restored ?? plans;
}

// Restore the resting pose, never an old animation or a person mid-stride.
// Exit order can change when another piece of furniture has moved.
export function restoredFall(plan: TrailKnockPlan, saved: FallenProp): TrailKnockState {
  const score = (exit: Exit) => exit.x * saved.dx + exit.z * saved.dz;
  const exit = plan.exits.reduce((best, next) => score(next) > score(best) ? next : best);
  return { cat: plan.center, paws: [], fall: { exit, time: 2 * exit.flight, slide: 0,
    flight: exit.flight, settled: true, held: saved.from } };
}

// A settled prop has a single owner on the drawing thread. Its floor pose
// survives camera changes, replays and a new local ID on room handoff.
export function cleanupTrailProp(id: string, plan: TrailKnockPlan, state: TrailKnockState,
  queue: { value: CleanupJob[] }): TrailKnockState | undefined {
  'worklet';
  const fall = state.fall;
  if (!fall?.settled) return state;
  const jobs = queue.value;
  // Worklets Core arrays can expose indexed reads without Array methods.
  for (let i = 0; i < jobs.length; i++) {
    const job = jobs[i];
    if (job.id !== id) continue;
    if (job.done) {
      const remaining: CleanupJob[] = [];
      for (let j = 0; j < jobs.length; j++) if (i !== j) remaining.push(jobs[j]);
      queue.value = remaining;
      return;
    }
    const point = job.position ?? job.from;
    if (fall.held && fall.lift === job.lift && fall.turn === job.turn &&
      fall.held[0] === point[0] && fall.held[1] === point[1] && fall.held[2] === point[2]) return state;
    return { ...state, fall: { ...fall, held: [point[0], point[1], point[2]], lift: job.lift, turn: job.turn } };
  }
  const from = trailKnockPose(plan, fall).position;
  // Grip the ceramic body below the wide shade.
  const radius = plan.lamp ? .18 * plan.scale : Math.max(plan.halfX, plan.halfZ);
  const gripHeight = plan.lamp ? .23 * plan.scale - plan.halfY : 0;
  const next: CleanupJob[] = [];
  for (let i = 0; i < jobs.length; i++) next.push(jobs[i]);
  next.push({ id, from, to: plan.center, radius, gripHeight });
  queue.value = next;
  return { ...state, fall: { ...fall, held: from } };
}

// Keep the navigation snapshot stable between pickup changes. Worklets
// can publish new wrappers for the same jobs on every read.
const fallenRooms = new WeakMap<NativeRoomWorld, { key: string; room: NativeRoomWorld }>();

// Use the same scene-space centre as the renderer without changing saved
// placements. A carried prop no longer obstructs either endpoint.
export function roomWithFallenProps(world: NativeRoomWorld, room: string, offset: Vec3, jobs: CleanupJob[]): NativeRoomWorld {
  let key = '';
  for (let i = 0; i < jobs.length; i++) {
    const job = jobs[i];
    if (job.done || !job.id.startsWith(room + ':')) continue;
    key += JSON.stringify(job.position && job.lift ? [job.id] :
      [job.id, job.from[0]-offset[0], job.from[1], job.from[2]-offset[2], job.radius]);
  }
  if (!key) return world;
  const cached = fallenRooms.get(world);
  if (cached?.key === key) return cached.room;
  let objects: NativeRoomObject[] | undefined;
  for (let i = 0; i < jobs.length; i++) {
    const job = jobs[i];
    if (job.done || !job.id.startsWith(room + ':')) continue;
    const source = objects ?? world.objects;
    const index = source.findIndex(o => room + ':' + o.instanceId + ':' + o.modelId === job.id);
    if (index < 0) continue;
    objects ??= world.objects.slice();
    if (job.position && job.lift) {
      objects.splice(index, 1);
      continue;
    }
    const object = objects[index];
    const x = job.from[0] - offset[0], y = job.from[1], z = job.from[2] - offset[2];
    const r = Math.max(job.radius, (object.max[1] - object.min[1]) / 2);
    objects[index] = { ...object, position: [x, y, z], min: [x-r, FLOOR_Y, z-r], max: [x+r, 2*y-FLOOR_Y, z+r],
      solid: true, supportId: undefined, collisionBoxes: undefined, interactionBoxes: undefined, catLocalBoxes: undefined };
  }
  if (!objects) return world;
  const result = { ...world, objects };
  fallenRooms.set(world, { key, room: result });
  return result;
}

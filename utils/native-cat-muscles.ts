import type { Entity, FilamentAsset, TransformManager } from 'react-native-filament';
import { AXIAL_MUSCLES, FORE_MUSCLES, HIND_MUSCLES, type Muscle } from '@/utils/cat-musculotendon';
import { METRES_PER_RIG_UNIT, stepChain, supportForces, type ChainState, type Flight } from '@/utils/cat-muscle-dynamics';
import { catGroundReactions, type GroundMotion } from '@/utils/cat-ground-motor';
import { advanceCatBody, catCapacity, type CatBody } from '@/utils/cat-body-dynamics';
import { VERTEBRAE, advanceColumn, spinalTorques } from '@/utils/cat-vertebrae';
import { stepMotor, type Cord, type MotorCommand } from '@/utils/cat-sensorimotor';
import { tailParentAxis } from '@/utils/native-cat-contact';
import type { Vec3 } from '@/utils/native-room-world';

type Leg = { upper: Entity; lower: Entity; parent: Entity; distal: Entity; paw: Entity; rear: boolean };
type Rig = { legs: Leg[]; spine: Entity; head: Entity };
type Envelope = { joint: Entity; index: number; optimal: number };

export function bindCatMuscles(asset: FilamentAsset) {
  function envelopes(side: string, specs: Muscle[]) {
    return specs.flatMap((m,index) => {
      const joint = asset.getFirstEntityByName(side+'.'+m.name);
      return joint ? [{joint,index,optimal:m.optimal}] : [];
    });
  }
  const limbs = ['L.front','R.front','L.rear','R.rear'].map((name,i) => ({
    muscles: envelopes(name[0],i<2 ? FORE_MUSCLES : HIND_MUSCLES),
    tip: asset.getFirstEntityByName(name+'.D3.3'),
    digits: [2,3,4,5].flatMap(d=>{
      const joint = asset.getFirstEntityByName(name+'.D'+d+'.1');
      return joint ? [joint] : [];
    }),
  }));
  const back = ['L','R'].map(side=>envelopes(side,AXIAL_MUSCLES));
  const thorax = asset.getFirstEntityByName('T13'), lumbar = asset.getFirstEntityByName('L1');
  if (!thorax || !lumbar || limbs.some((l,i)=>!l.tip || l.digits.length!==4 || l.muscles.length!==(i<2?2:3))
    || back.some(b=>b.length!==2)) return undefined;
  // Skin chains branch at the thoracolumbar junction and the neck.
  // Cache parent-first order once per model, outside the render worklet.
  const column=VERTEBRAE.flatMap((name,i)=>{
    const parentIndex=i===6 || i===19 || i===20 ? -1 : i<20 ? i+1 : i-1;
    const joint=asset.getFirstEntityByName(name);
    const parent=asset.getFirstEntityByName(parentIndex<0 ? i===6?'neck':'spine' : VERTEBRAE[parentIndex]);
    return joint && parent ? [{joint,parent,i,parentIndex}] : [];
  }).sort((a,b)=>(a.i<20 ? 19-a.i : a.i)-(b.i<20 ? 19-b.i : b.i));
  return { limbs, back, thorax, lumbar, column };
}

function diff(a: Vec3, b: Vec3): Vec3 {
  'worklet';
  return [a[0]-b[0],a[1]-b[1],a[2]-b[2]];
}
function dot(a: Vec3,b: Vec3) {
  'worklet';
  return a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
}
function cross(a: Vec3,b: Vec3): Vec3 {
  'worklet';
  return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
}
function scaled(a: Vec3, s: number): Vec3 {
  'worklet';
  return [a[0]*s,a[1]*s,a[2]*s];
}
function bounded(x: number, limit: number) {
  'worklet';
  return Math.max(-limit,Math.min(limit,x));
}

function rotate(manager: TransformManager, joint: Entity, parent: Entity, axis: Vec3, angle: number) {
  'worklet';
  if (Math.abs(angle)<1e-8) return;
  const local = manager.getTransform(joint), pivot = local.translation;
  const localAxis = tailParentAxis(axis, manager.getWorldTransform(parent).data);
  manager.setTransform(joint, local.translate(scaled(pivot,-1)).rotate(angle,localAxis).translate(pivot));
}

/** The skin has one envelope per visible muscle group. Replace the clip's
 * length scale along its local Y axis, compensating the transverse axes. */
function deform(manager: TransformManager, envelopes: Envelope[], state: ChainState) {
  'worklet';
  for (const {joint,index,optimal} of envelopes) {
    const local=manager.getTransform(joint), m=local.data;
    const length=Math.hypot(m[4],m[5],m[6]), radius=Math.hypot(m[0],m[1],m[2]);
    if (length<1e-6 || radius<1e-6) continue;
    const ratio=state.units[index].fibre/optimal;
    // Keep broad cartoon skin within its tested strain range at folded poses.
    const target=1+.18*Math.tanh((ratio-1)/.18);
    const transverse=1/(Math.sqrt(target)*radius);
    const sine=Math.hypot(m[4],m[6]);
    const axis:Vec3=sine>1e-8 ? [-m[6]/sine,0,m[4]/sine] : [1,0,0];
    const tilt=Math.atan2(sine,m[5]);
    const pivot=local.translation;
    manager.setTransform(joint,local.translate(scaled(pivot,-1)).rotate(tilt,axis)
      .scaling([transverse,target/length,transverse]).rotate(-tilt,axis).translate(pivot));
  }
}

/** Null-space motion for a three-segment leg. Rotate the last link about
 * the normal of the first two, then close the remaining triangle exactly.
 * The inverse terminal rotation keeps the pad and all its contacts fixed. */
function bendLeg(manager: TransformManager, leg: Leg, normal: Vec3, a: Vec3, b: Vec3, c: Vec3, angle: number) {
  'worklet';
  if (Math.abs(angle)<.00001) return;
  const x=scaled(a,1/Math.hypot(...a)), y=cross(normal,x);
  const cx=dot(c,x), cy=dot(c,y), u=Math.cos(angle), v=Math.sin(angle);
  const lengthA=Math.hypot(...a), lengthB=Math.hypot(...b);
  const dx=lengthA+dot(b,x)+cx*(1-u)+cy*v, dy=dot(b,y)+cy*(1-u)-cx*v;
  const cosine=(dx*dx+dy*dy-lengthA*lengthA-lengthB*lengthB)/(2*lengthA*lengthB);
  if (Math.abs(cosine)>=.99999) return;
  const hinge=Math.acos(cosine);
  const upper=Math.atan2(dy,dx)-Math.atan2(lengthB*Math.sin(hinge),lengthA+lengthB*cosine);
  const lower=hinge-Math.atan2(dot(b,y),dot(b,x));
  if (Math.abs(upper)>.13 || Math.abs(lower)>.16) return;
  rotate(manager,leg.upper,leg.parent,normal,upper);
  rotate(manager,leg.lower,leg.upper,normal,lower);
  rotate(manager,leg.distal,leg.lower,normal,angle-upper-lower);
  rotate(manager,leg.paw,leg.distal,normal,-angle);
}

export function simulateCatMuscles(manager: TransformManager, rig: Rig,
  binding: NonNullable<ReturnType<typeof bindCatMuscles>>, previous: ChainState[],
  dt: number, scale: number, heading: number, floor: number, lifts: number[],
  flight: Flight | undefined, resting: boolean, motion?: GroundMotion,
  previousBody?: CatBody, tail?: Entity[], prior?:Cord, command?:MotorCommand, crawlExit=false) {
  'worklet';
  const state: ChainState[]=[];
  const lateral: Vec3=[Math.cos(heading),0,-Math.sin(heading)];
  const forward: Vec3=[Math.sin(heading),0,Math.cos(heading)];
  const paws=rig.legs.map(leg=>manager.getWorldTransform(leg.paw).translation);
  const clearance=paws.map((paw,i)=>(paw[1]-floor-(lifts[i]??0))/scale-.10);
  // IK-placed pads on the crawl and turning landings have 0.48 mm
  // tolerance. Use the same contacts for the reflexes and load solver.
  const tolerance=crawlExit || flight?.landingTurn || flight?.staggeredCatch ? .00048/METRES_PER_RIG_UNIT : .028;
  const contact=clearance.map(h=>{
    const weight=Math.max(0,Math.min(1,1-h/tolerance));
    if(!flight?.landingTurn)return weight;
    // A fully extended wrist can finish a fraction of a millimetre
    // above its IK target. Keep the pad loaded through that residual,
    // then release it smoothly within the same contact tolerance.
    const t=Math.min(1,weight*3);
    return t*t*(3-2*t);
  });
  const ground = motion && !resting && !flight ? catGroundReactions(contact,motion) : undefined;
  const base = ground ?? supportForces(contact,flight).map(normal=>({normal,side:0,forward:0}));
  const metres=METRES_PER_RIG_UNIT/scale;
  const shoulders=rig.legs.map(leg=>manager.getWorldTransform(leg.upper).translation);
  const mid=manager.getWorldTransform(rig.spine).translation;
  const elbows=rig.legs.map(leg=>manager.getWorldTransform(leg.lower).translation);
  const heels=rig.legs.map(leg=>manager.getWorldTransform(leg.distal).translation);
  // Measure the animated skeleton in a co-moving frame. A camera move or
  // a room change must not supply a fictitious impulse to the cat.
  const local=(point:Vec3):Vec3=>{
    const d=scaled(diff(point,mid),metres);
    return [dot(d,lateral),d[1],dot(d,forward)];
  };
  const middle=(a:Vec3,b:Vec3):Vec3=>[(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2];
  const points:Vec3[]=[local(middle(shoulders[0],shoulders[1])),[0,0,0],
    local(middle(shoulders[2],shoulders[3])),local(manager.getWorldTransform(rig.head).translation)];
  const tailPoints=tail?.map(j=>manager.getWorldTransform(j).translation);
  for(let i=0;i<4;i++)points.push(tailPoints ? local(middle(tailPoints[i],tailPoints[i+1])) : points[2]);
  const pads:Vec3[]=[];
  for(let i=0;i<4;i++) {
    const pad=local(paws[i]);
    pad[2]+=.055*METRES_PER_RIG_UNIT;
    points.push(local(middle(shoulders[i],elbows[i])),local(middle(elbows[i],heels[i])),
      local(middle(heels[i],paws[i])),pad);
    pads.push([pad[0],pad[1]-.10*METRES_PER_RIG_UNIT,pad[2]]);
  }
  const body=advanceCatBody(previousBody,points,pads,base,catCapacity(previous),dt,!!flight,resting);
  const motor=stepMotor(prior,previous,body,contact,command ?? {
    phase:0,gait:'walk',frequency:0,turn:0,
  },dt,resting);
  const exertion=resting ? 0 : flight ? 1.4 : motion ? Math.min(1.45,.65+.52*motion.speed) : .22;
  for (let i=0;i<4;i++) {
    const leg=rig.legs[i], detail=binding.limbs[i], specs=leg.rear?HIND_MUSCLES:FORE_MUSCLES;
    const shoulder=shoulders[i], elbow=elbows[i];
    const heel=heels[i], paw=paws[i];
    const a=diff(elbow,shoulder), b=diff(heel,elbow), c=diff(paw,heel);
    const area=cross(a,b), determinant=Math.hypot(...area);
    const normal=determinant>1e-9 ? scaled(area,1/determinant) : scaled(lateral,leg.rear?1:-1);
    // Differentiate the fixed-end constraint A + B + C = constant.
    const k1=dot(cross(b,c),normal)/Math.max(1e-9,determinant);
    const k2=dot(cross(c,a),normal)/Math.max(1e-9,determinant);
    const divisor=Math.max(1,Math.abs(k1),Math.abs(k1-k2),Math.abs(1-k2));
    const projection=[k1/divisor,(k1-k2)/divisor,(1-k2)/divisor];
    const tip=manager.getWorldTransform(detail.tip!).data;
    const pad=manager.getWorldTransform(leg.paw).data;
    const digit=tailParentAxis([tip[4],tip[5],tip[6]],pad);
    const pose=[
      bounded((leg.rear?-1:1)*Math.atan2(dot(a,forward),-a[1])+.42,.98),
      bounded(Math.atan2(determinant,-dot(a,b))-(leg.rear?2.13:2.27),1.22),
      bounded(Math.atan2(Math.hypot(...cross(b,c)),-dot(b,c))-(leg.rear?2.21:2.46),1.25),
      bounded(Math.atan2(digit[2],digit[1])+.14,.9),
    ];
    // Ground reaction at the centre of pressure. The sign of the middle
    // hinge is opposite to the other two. Gravity acts at link midpoints.
    const f=body.forces[i];
    const weight=resting ? .12*f.normal : f.normal;
    const load:Vec3 = [forward[0]*f.forward+lateral[0]*f.side,weight,forward[2]*f.forward+lateral[2]*f.side];
    const centre=diff(paw,scaled(forward,-.055*scale));
    const gravity:Vec3=[0,-.8,0];
    const external=[shoulder,elbow,heel].map((joint,j)=>{
      const moment=dot(normal,cross(diff(centre,joint),load));
      const limb=dot(normal,cross(diff(paw,joint),gravity))*(2.5-j);
      return (moment+limb)*metres*(j===1?-1:1);
    });
    external.push(weight*.004);
    const chain=stepChain(specs,previous[i],pose,external,weight,projection,dt,exertion,0,motor.output[i]);
    state.push(chain);
    deform(manager,detail.muscles,chain);
    if (!resting && determinant>1e-9) {
      bendLeg(manager,leg,normal,a,b,c,chain.displacement[0]/divisor);
      const free=Math.max(0,Math.min(1,(clearance[i]-.035)/.06));
      if (free>0) for (const joint of detail.digits)
        rotate(manager,joint,leg.paw,lateral,-free*chain.displacement[1]);
    }
  }
  let flex=0;
  for (let side=0;side<2;side++) {
    const fore=diff(shoulders[side],mid), rear=diff(mid,shoulders[side+2]);
    const angle=Math.atan2(fore[1],dot(fore,forward))-Math.atan2(rear[1],dot(rear,forward));
    const weight=state[side].weight+state[side+2].weight;
    const torque=.012*(state[side].weight-state[side+2].weight);
    const back=stepChain(AXIAL_MUSCLES,previous[4+side],[bounded(angle,.85)],[torque],weight,[1],dt,exertion,0,motor.output[4+side]);
    state.push(back);
    deform(manager,binding.back[side],back);
    flex+=back.displacement[0]*.5;
  }
  const column=advanceColumn(prior?.column,spinalTorques(body,state,resting),dt);
  const n=binding.column.length;
  if(n===VERTEBRAE.length) {
    // Convert absolute small rotations to relative joint rotations. The
    // rig keeps its authored translations and the locked feet stay put.
    const q=column.angle;
    for(const {joint,parent,i,parentIndex:j} of binding.column) {
      const pitch=q[i]-(j<0?0:q[j]);
      const yaw=q[n+i]-(j<0?0:q[n+j]);
      const twist=q[2*n+i]-(j<0?0:q[2*n+j]);
      const angle=Math.hypot(pitch,yaw,twist);
      if(angle<1e-8)continue;
      rotate(manager,joint,parent,[(lateral[0]*pitch+forward[0]*twist)/angle,
        yaw/angle,(lateral[2]*pitch+forward[2]*twist)/angle],angle);
    }
  } else {
    rotate(manager,binding.thorax,rig.spine,lateral,-.36*flex);
    rotate(manager,binding.lumbar,rig.spine,lateral,.64*flex);
  }
  return {chains:state,body,cord:{column,motor}};
}

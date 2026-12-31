import { CAT_MASS_KG, type ChainState } from '@/utils/cat-muscle-dynamics';
import { PAW_GRIP } from '@/utils/cat-ground-motor';
import type { Vec3 } from '@/utils/native-room-world';

// Centroidal equations in the moving reference frame of the planned route.
// X is lateral, Y up, Z forward. Distances in m, angular quantities in rad.
export type PawForce = { side: number; normal: number; forward: number };
type Sense = { at: number; roll: number; pitch: number; side: number; fore: number; diagonal: number };
export type CatBody = {
  centre: Vec3; points: Vec3[]; inertia: number[];
  offset: Vec3; velocity: Vec3; angles: Vec3; posture: Vec3; momentum: Vec3;
  time: number; history: Sense[]; reflex: number[]; tail: number;
  pace: number; forces: PawForce[];
};

function limit(x: number, max: number) {
  'worklet';
  return Math.max(-max,Math.min(max,x));
}

// Chest, middle back, pelvis, head/neck, four tail links, then four
// upper/lower/distal/pad chains. Fractions sum to 1, including the paws.
const MASS = [.22,.10,.18,.14,.014,.011,.009,.006,
  .033,.025,.014,.008, .033,.025,.014,.008,
  .033,.025,.014,.008, .033,.025,.014,.008];

export function catMassProperties(points: Vec3[]) {
  'worklet';
  const centre: Vec3 = [0,0,0];
  for (let i=0;i<points.length;i++) {
    for(let k=0;k<3;k++) centre[k]+=MASS[i]*points[i][k];
  }
  // Parallel-axis theorem, with finite cross-sections for the trunk/head.
  let xx=0, yy=0, zz=0, xy=0, xz=0, yz=0;
  for (let i=0;i<points.length;i++) {
    const m=MASS[i]*CAT_MASS_KG, p=points[i];
    const x=p[0]-centre[0], y=p[1]-centre[1], z=p[2]-centre[2];
    const intrinsic=.4*(i<4 ? .072 : .018)**2;
    xx+=m*(y*y+z*z+intrinsic);
    yy+=m*(x*x+z*z+intrinsic);
    zz+=m*(x*x+y*y+intrinsic);
    xy-=m*x*y; xz-=m*x*z; yz-=m*y*z;
  }
  return { centre, inertia:[xx,yy,zz,xy,xz,yz] };
}

function angularVelocity(inertia: number[], h: Vec3): Vec3 {
  'worklet';
  const [a,b,c,d,e,f]=inertia;
  const det=a*b*c+2*d*e*f-a*f*f-b*e*e-c*d*d;
  return [
    ((b*c-f*f)*h[0]+(e*f-c*d)*h[1]+(d*f-b*e)*h[2])/det,
    ((e*f-c*d)*h[0]+(a*c-e*e)*h[1]+(d*e-a*f)*h[2])/det,
    ((d*f-b*e)*h[0]+(d*e-a*f)*h[1]+(a*b-d*d)*h[2])/det,
  ];
}

// Extensor reserve, weighted toward the most heavily recruited units.
// Keep a small reserve for ordinary short moves and for safe landing.
export function catCapacity(chains: ChainState[]) {
  'worklet';
  const capacity: number[]=[];
  for(let i=0;i<4;i++) {
    const u=chains[i]?.units;
    const loss=u ? i<2 ? .6*u[2].fatigue+.4*u[0].fatigue
      : .30*u[0].fatigue+.32*u[2].fatigue+.28*u[4].fatigue+.10*u[8].fatigue : 0;
    capacity.push(1-(loss||0));
  }
  return capacity;
}

// A finite sensor delay separates immediate passive unloading from active
// recruitment. A missing limb favours the opposite diagonal. Keep support
// unilateral, preserve the total planned impulse and obey the friction cone.
function distribute(base: PawForce[], pads: Vec3[], centre: Vec3, capacity: number[],
  response: Sense | undefined, total: number, reflex: number[]) {
  'worklet';
  let sum=0;
  const loads=base.map((f,i)=>{
    const x=pads[i][0]-centre[0], z=pads[i][2]-centre[2];
    const diagonal=i===0||i===3 ? 1 : -1;
    const bias=response ? limit(-x*response.roll+z*response.pitch+diagonal*response.diagonal,.72) : 0;
    reflex[i]=f.normal>0 ? bias*.28 : 0;
    const n=f.normal*(1+bias)*capacity[i];
    sum+=n;
    return n;
  });
  return base.map((f,i)=>{
    const normal=sum>0 ? total*loads[i]/sum : 0;
    const lateral=f.side/Math.max(1e-8,f.normal)+(response?.side??0);
    const fore=f.forward/Math.max(1e-8,f.normal)+(response?.fore??0);
    const gain=normal*Math.min(1,PAW_GRIP/Math.max(1e-8,Math.hypot(lateral,fore)));
    return {normal,side:lateral*gain,forward:fore*gain};
  });
}

export function advanceCatBody(previous: CatBody | undefined, points: Vec3[], pads: Vec3[],
  base: PawForce[], capacity: number[], seconds: number, jumping: boolean, resting: boolean): CatBody {
  'worklet';
  if(previous && seconds<=0)return previous;
  const {centre,inertia}=catMassProperties(points);
  const dt=Math.max(0,Math.min(seconds,1/15));
  const offset:Vec3=previous ? [...previous.offset] : [0,0,0];
  const velocity:Vec3=previous ? [...previous.velocity] : [0,0,0];
  const angles:Vec3=previous ? [...previous.angles] : [0,0,0];
  const posture:Vec3=previous?.posture ? [...previous.posture] : [0,0,0];
  const momentum:Vec3=previous ? [...previous.momentum] : [0,0,0];
  const history=resting ? [] : [...(previous?.history??[])];
  let time=previous?.time??0;
  const relative:Vec3=[0,0,0];
  // Moving limbs and tail exchange angular momentum with the trunk. Remove
  // translation by measuring about the instantaneous centre of mass.
  if(previous && dt>0 && !resting)for(let i=0;i<points.length;i++) {
    const p=points[i], q=previous.points[i], m=MASS[i]*CAT_MASS_KG/dt;
    const x=p[0]-centre[0], y=p[1]-centre[1], z=p[2]-centre[2];
    relative[0]+=m*(y*(p[2]-q[2])-z*(p[1]-q[1]));
    relative[1]+=m*(z*(p[0]-q[0])-x*(p[2]-q[2]));
    relative[2]+=m*(x*(p[1]-q[1])-y*(p[0]-q[0]));
  }
  const total=base[0].normal+base[1].normal+base[2].normal+base[3].normal;
  const supported=total>1e-6;
  // Scale delayed gains to the current posture. The same pressure shift
  // produces much more angular acceleration in a tucked, low-inertia cat.
  let pitchLever=0,rollLever=0;
  for(let i=0;i<4;i++) {
    const height=Math.abs(pads[i][1]-centre[1]);
    pitchLever+=base[i].normal*(38*(pads[i][2]-centre[2])**2+1.8*height);
    rollLever+=base[i].normal*(90*(pads[i][0]-centre[0])**2+1.8*height);
  }
  const pitchGain=Math.min(1,420*inertia[0]/Math.max(1e-8,pitchLever));
  const rollGain=Math.min(1,420*inertia[2]/Math.max(1e-8,rollLever));
  const reflex=[0,0,0,0];
  let forces=base, tail=previous?.tail??0;
  // Average the impulses over the displayed frame so the leg solver sees
  // the same landing load as the trunk even at lower display rates.
  const mean=base.map(()=>({normal:0,side:0,forward:0}));
  const steps=Math.max(1,Math.ceil(dt*120)), h=dt/steps;
  const reserve=.5*(capacity[2]+capacity[3]);
  // Keep the first 8% of slowing for repeated short sprints. At the
  // same stride length, inertial load scales with speed squared, so
  // beyond that point use half the incremental force loss for pace.
  const loss=Math.max(0,.965-reserve);
  const pace=1-Math.min(.28,loss,.08+.5*Math.max(0,loss-.08));
  for(let s=0;s<steps;s++) {
    const due=time-.05;
    while(history.length && history[0].at<time-.075)history.shift();
    let response: Sense|undefined;
    for(const sample of history)if(sample.at<=due+1e-9)response=sample;
    const omega=angularVelocity(inertia,momentum);
    if(!resting) {
      // Only a three-paw stance calls for diagonal redistribution.
      let diagonal=0;
      if(supported && base.filter(f=>f.normal>0).length===3)
        diagonal=base[0].normal && base[3].normal ? .48 : -.48;
      history.push({at:time,roll:limit(rollGain*(90*angles[2]+2*omega[2]),8),
        pitch:limit(pitchGain*(38*angles[0]+.85*omega[0]),4),diagonal,
        side:limit(rollGain*(-18*offset[0]-1.4*velocity[0]-1.8*angles[2]),.14),
        fore:limit(pitchGain*(-18*offset[2]-1.4*velocity[2]+1.8*angles[0]),.20)});
    }
    // A stride can lose all support. On recontact the leg spring has
    // to absorb downward velocity as well as support the resting weight.
    const catchLoad=supported && !jumping && !resting
      ? CAT_MASS_KG*limit(-36*36*offset[1]-72*velocity[1],19.62) : 0;
    forces=distribute(base,pads,centre,capacity,response,Math.max(0,total+catchLoad),reflex);
    tail+=((response ? limit(-.035*response.roll,.24) : 0)-tail)*-Math.expm1(-12*h);
    const torque:Vec3=[0,0,0], force:Vec3=[0,0,0];
    for(let i=0;i<4;i++) {
      const f=forces[i], p=pads[i];
      mean[i].normal+=f.normal/steps;
      mean[i].side+=f.side/steps;
      mean[i].forward+=f.forward/steps;
      const x=p[0]-centre[0],y=p[1]-centre[1],z=p[2]-centre[2];
      torque[0]+=y*f.forward-z*f.normal;
      torque[1]+=z*f.side-x*f.forward;
      torque[2]+=x*f.normal-y*f.side;
      force[0]+=f.side-base[i].side;
      force[1]+=f.normal;
      force[2]+=f.forward-base[i].forward;
    }
    // The ballistic route already integrates gravity and launch/impact.
    // Ground strides can have unsupported intervals and load the legs again.
    force[1]-=jumping || resting ? total : CAT_MASS_KG*9.81;
    const free=!supported && !resting;
    for(let k=0;k<3;k++) {
      const rate=free || (k===1 && !jumping && !resting) ? 0 : k===1 ? 36 : 19;
      velocity[k]=(velocity[k]+h*(force[k]/CAT_MASS_KG-rate*rate*offset[k]))/(1+h*rate)**2;
      const travel=k===1 ? .012 : .009;
      offset[k]=limit(offset[k]+h*velocity[k],travel);
      if(Math.abs(offset[k])>=travel)velocity[k]=0;
      // The reference animation supplies gross launch pitch. Retain the
      // residual moment from uneven paw loading and an elastic joint limit.
      const stiffness=free ? 0 : 32;
      const moment=resting ? 0 : limit(torque[k],inertia[k]*(jumping?24:48));
      momentum[k]=(momentum[k]+h*(moment-inertia[k]*stiffness**2*angles[k]))/(1+h*stiffness)**2;
    }
    const spin=angularVelocity(inertia,[momentum[0]-relative[0],momentum[1]-relative[1],momentum[2]-relative[2]]);
    for(let k=0;k<3;k++) {
      angles[k]=limit(angles[k]+h*limit(spin[k],1.6),.065);
      posture[k]+=(angles[k]-posture[k])*-Math.expm1(-20*h);
    }
    time+=h;
  }
  return {centre,points,inertia,offset,velocity,angles,posture,momentum,time,history,tail,reflex,pace,forces:mean};
}

import type { CatBody } from '@/utils/cat-body-dynamics';
import type { ChainState } from '@/utils/cat-muscle-dynamics';

// Anatomical order. The three skin branches have separate attachment
// frames. The mechanical column also spans C7/T1 and T13/L1.
export const VERTEBRAE = Array.from({length:28},(_,i)=>
  i<7 ? 'C'+(i+1) : i<20 ? 'T'+(i-6) : i<27 ? 'L'+(i-19) : 'sacrum');
const N=VERTEBRAE.length, H=1/120;
export type ColumnState = {
  // Absolute small rotations around the animated reference, axis-major.
  angle: number[]; velocity: number[]; remainder: number;
};
export const SPINAL_LINKS=VERTEBRAE.map((name,i)=>{
  // Rest lengths converted from cat_anatomy.py. Effective masses include
  // attached soft tissue already counted by the whole-body solver.
  const length=i<7?.00976:i<20?.01055:i<27?.01370:.04531;
  const mass=i<7?.008:i<20?.011:i<27?.015:.024;
  const radius=i<7?.007:i<20?.009:.011;
  const bend=mass*(3*radius*radius+length*length)/12;
  return {name,length,mass,inertia:[bend,bend,mass*radius*radius/2]};
});

function matrix() {
  return Array.from({length:N},()=>Array<number>(N).fill(0));
}

// Factor the linearized, pin-constrained rigid body equations on JS once.
// M = I + Jᵀ m J. Rotating a link also translates every distal mass.
// The two directions start at the shared thoracolumbar attachment.
// Flexion and lateral bending use the unbent chain. Twist is axial.
function operator(axis: number) {
  const M=matrix(),K=matrix();
  for(let i=0;i<N;i++) {
    const link=SPINAL_LINKS[i];
    M[i][i]+=link.inertia[axis];
    if(axis!==2) {
      const first=i<20?i:20,last=i<20?19:i;
      for(let j=first;j<=last;j++)for(let k=first;k<=last;k++)
        M[j][k]+=link.mass*SPINAL_LINKS[j].length*(j===i?.5:1)*SPINAL_LINKS[k].length*(k===i?.5:1);
    }
    // Passive intervertebral joints and active tracking around the clip.
    // Thoracic axial twist is softer than lumbar twist.
    const stiffness=axis===2 ? (i<7?.042:i<20?.026:.115) :
      i<7?.065:i<20?.12:axis===0?.080:.14;
    K[i][i]+=(i===19||i===20?.095:i===0||i===27?.052:.015);
    if(i>0) {
      K[i][i]+=stiffness;
      K[i-1][i-1]+=stiffness;
      K[i][i-1]-=stiffness;
      K[i-1][i]-=stiffness;
    }
  }
  // Implicit Euler with mass- and stiffness-proportional damping.
  // Compute all columns of (M + h D + h² K)⁻¹ by Cholesky solves.
  const L=matrix(),inverse=matrix();
  for(let i=0;i<N;i++)for(let j=0;j<=i;j++) {
    let v=(1+24*H)*M[i][j]+H*(.019+H)*K[i][j];
    for(let k=0;k<j;k++)v-=L[i][k]*L[j][k];
    L[i][j]=i===j?Math.sqrt(v):v/L[j][j];
  }
  for(let j=0;j<N;j++) {
    for(let i=0;i<N;i++) {
      let v=i===j?1:0;
      for(let k=0;k<i;k++)v-=L[i][k]*inverse[k][j];
      inverse[i][j]=v/L[i][i];
    }
    for(let i=N-1;i>=0;i--) {
      let v=inverse[i][j];
      for(let k=i+1;k<N;k++)v-=L[k][i]*inverse[k][j];
      inverse[i][j]=v/L[i][i];
    }
  }
  const terms:number[]=[];
  for(let i=0;i<N;i++)for(let j=0;j<N;j++) {
    let v=0,q=0;
    for(let k=0;k<N;k++) {
      v+=inverse[i][k]*M[k][j];
      q-=inverse[i][k]*H*K[k][j];
    }
    terms.push(v,q,H*inverse[i][j]);
  }
  return terms;
}
const operators=[operator(0),operator(1),operator(2)];

export function spinalTorques(body:CatBody, chains:ChainState[], resting:boolean) {
  'worklet';
  const torque=Array<number>(3*N).fill(0);
  if(resting)return torque;
  const [lf,rf,lh,rh]=body.forces;
  const front=lf.normal+rf.normal, rear=lh.normal+rh.normal;
  const load=Math.max(40,front+rear);
  const bend=Math.tanh((chains[4].torque[0]+chains[5].torque[0])*.65);
  const side=Math.tanh(chains[4].torque[0]-chains[5].torque[0]);
  const turn=(lf.side+rf.side+lh.side+rh.side)/load;
  const force=(front-rear)/load;
  for(let i=0;i<N;i++) {
    const neck=i<7, lumbar=i>=20;
    const sign=lumbar?1:-1;
    const twist=(lumbar ? rh.normal-lh.normal : rf.normal-lf.normal)/load;
    torque[i]=neck ? -.011*body.angles[0] : sign*(.00085*bend+.00025*force);
    torque[N+i]=neck ? .0008*turn : -sign*(.0011*turn+.00035*side);
    torque[2*N+i]=neck ? -.009*body.angles[2] : .00055*twist+.00026*side;
  }
  return torque;
}

export function advanceColumn(previous:ColumnState|undefined,torque:number[],seconds:number):ColumnState {
  'worklet';
  if(previous && seconds<=0)return previous;
  let remainder=(previous?.remainder??0)+Math.max(0,Math.min(seconds,1/15));
  const angle=previous ? [...previous.angle] : Array<number>(3*N).fill(0);
  const velocity=previous ? [...previous.velocity] : Array<number>(3*N).fill(0);
  const next=Array<number>(N);
  while(remainder>=H-1e-10) {
    remainder-=H;
    for(let axis=0;axis<3;axis++) {
      const coeff=operators[axis],start=axis*N;
      let index=0;
      for(let i=0;i<N;i++) {
        let v=0;
        for(let j=start;j<start+N;j++) {
          v+=coeff[index++]*velocity[j]+coeff[index++]*angle[j]+coeff[index++]*torque[j];
        }
        next[i]=v;
      }
      for(let i=0;i<N;i++) {
        const j=start+i;
        const q=angle[j]+H*next[i];
        angle[j]=Math.max(-.065,Math.min(.065,q));
        velocity[j]=q===angle[j] ? next[i] : 0;
      }
    }
  }
  return {angle,velocity,remainder:Math.max(0,remainder)};
}

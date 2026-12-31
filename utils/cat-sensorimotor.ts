import type { CatBody } from '@/utils/cat-body-dynamics';
import type { ChainState } from '@/utils/cat-muscle-dynamics';
import { FORE_MUSCLES, HIND_MUSCLES, AXIAL_MUSCLES } from '@/utils/cat-musculotendon';
import { CAT_GAITS, CAT_SPRINT, type CatGait } from '@/utils/native-cat-gaits';
import type { ColumnState } from '@/utils/cat-vertebrae';

export type MotorCommand = {
  gait:CatGait; sprint?:boolean; phase:number; frequency:number; turn:number;
};
export type MotorState = {
  phase:number[]; extend:number[]; flex:number[];
  spindle:number[][]; tension:number[][]; output:number[][];
};
export type Cord = { column:ColumnState; motor:MotorState };

function unit(x:number) {
  'worklet';
  return Math.max(0,Math.min(1,x));
}

// Reduced population model, not individual neurons. The rhythm generators
// entrain to stride distance and one another. Pattern formation integrates
// touch, postural feedback and reciprocal inhibition before motor recruitment.
export function stepMotor(previous:Cord|undefined,chains:ChainState[],body:CatBody,
  touch:number[],command:MotorCommand,seconds:number,resting:boolean):MotorState {
  'worklet';
  const old=previous?.motor;
  if(old && seconds<=0)return old;
  const dt=Math.max(0,Math.min(seconds,1/15));
  const spec=command.sprint ? CAT_SPRINT : CAT_GAITS[command.gait],tau=2*Math.PI;
  const frequency=resting?0:command.frequency;
  const effort=unit(frequency/.9);
  const phase:number[]=[],extend:number[]=[],flex:number[]=[];
  const spindle:number[][]=[],tension:number[][]=[],output:number[][]=[];
  const response=1-Math.exp(-dt/.032);
  const alpha=1-Math.exp(-dt/.019);
  for(let i=0;i<4;i++) {
    const target=command.phase-spec.offsets[i];
    const prior=old?.phase[i]??target;
    const predicted=prior+frequency*dt;
    const error=tau*(target-predicted);
    let coupling=0;
    if(old)for(let j=0;j<4;j++) {
      const lag=old.phase[j]+spec.offsets[j]-prior-spec.offsets[i];
      coupling+=Math.sin(tau*lag);
    }
    const contact=resting?0:touch[i];
    const load=resting?0:unit(body.forces[i].normal/22);
    const rhythm=predicted+(1-Math.exp(-dt*18))*Math.atan2(Math.sin(error),Math.cos(error))/tau
      +dt*(.40*coupling-.11*load*Math.sin(tau*prior));
    phase.push(rhythm-Math.floor(rhythm));
    const wave=effort*Math.cos(tau*(rhythm-spec.stance*.5));
    const e=old?.extend[i]??0,f=old?.flex[i]??0;
    const support=unit(.53*wave+.34*contact+.42*load-.44*f);
    const swing=unit(-.68*wave+.2*effort*(1-contact)-.44*e);
    extend.push(e+response*(support-e));
    flex.push(f+response*(swing-f));
  }

  // Lumbar activation is biphasic at walk/trot and reciprocal in a bound.
  const back=previous?.column;
  const strain=back ? Math.tanh(12*(back.angle[26]-back.angle[19])+.08*(back.velocity[26]-back.velocity[19])) : 0;
  const running=command.gait==='run';
  const axial=effort*Math.cos(tau*phase[2]*(running?1:2));
  for(let i=0;i<6;i++) {
    const specs=i<2?FORE_MUSCLES:i<4?HIND_MUSCLES:AXIAL_MUSCLES;
    const ia:number[]=[],ib:number[]=[],drive:number[]=[];
    const lateral=(i%2?1:-1)*command.turn;
    const support=i<4 ? body.reflex[i] : (body.reflex[i-4]-body.reflex[i-2])*.5;
    for(let k=0;k<specs.length;k++) {
      const m=specs[k],unitState=chains[i]?.units[k];
      const stretch=unitState ? unit(3*(unitState.fibre/m.optimal-1)+.52*unitState.velocity/(m.optimal*m.maxSpeed)) : 0;
      const force=unitState ? unit(unitState.force/m.maxForce) : 0;
      const lastIa=old?.spindle[i][k]??0,lastIb=old?.tension[i][k]??0;
      ia.push(lastIa+alpha*(stretch-lastIa));
      ib.push(lastIb+alpha*(force-lastIb));
      const sign=Math.sign(m.arm);
      const burst=i<4 ? sign*(extend[i]-flex[i]) :
        (running ? sign*axial : .5*(effort+axial))-sign*strain;
      const input=.048*burst+.045*ia[k]-.025*ib[k]+sign*(support+.045*lateral);
      const last=old?.output[i][k]??0;
      drive.push(last+alpha*((resting?0:Math.max(-.10,Math.min(.15,input)))-last));
    }
    spindle.push(ia);tension.push(ib);output.push(drive);
  }
  return {phase,extend,flex,spindle,tension,output};
}

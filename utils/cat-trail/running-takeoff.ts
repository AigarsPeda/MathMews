import { shellLandingClear } from '@/utils/cat-trail/climb';
import { runningTakeoff as linkTakeoff } from '@/utils/cat-running-takeoff';
import { planCatJump } from '@/utils/cat-takeoff';
import { catFlightClear, catTopWalkClear } from '@/utils/native-cat-clearance';
import { catMotionSample, catPathCosts, catWalkExitRate, type CatMotionLeg } from '@/utils/native-cat-locomotion';
import { FLOOR_Y, projectWorld, type NativeRoomWorld, type Vec3 } from '@/utils/native-room-geometry';
import { pathLength } from '@/utils/native-room-navigation';

// A floor sprint into a low landing can gather on the last stride. Keep
// stationary takeoffs for high climbs, reversals and cramped approaches.
type Point = {x:number;y:number};

// A screen-space line to an elevated target projects onto floor behind
// the support. Do not follow the navigation grid around a leg and double
// back when the finger explicitly drew one straight approach.
function straightToTop(line:Point[], start:Vec3, top:Vec3, width:number) {
  const a=projectWorld(start,width),b=projectWorld(top,width);
  const x=b.x-a.x,y=b.y-a.y,d=Math.hypot(x,y);
  if(d<20 || Math.hypot(line[0].x-a.x,line[0].y-a.y)>12)return false;
  let previous=0;
  for(const p of line) {
    const along=((p.x-a.x)*x+(p.y-a.y)*y)/d;
    if(along<previous-1 || Math.abs((p.x-a.x)*y-(p.y-a.y)*x)>3*d)return false;
    previous=along;
    if(along>=d-5)return true;
  }
  return false;
}

// The physical solver is shared with ordinary game routes. Only the ink
// shortcut and the shell chair's landing rules belong to the trail editor.
export function runningTakeoff(run:CatMotionLeg, hop:CatMotionLeg, world:NativeRoomWorld, ink?:Point[]) {
  const top=hop.path[1], origin=run.path[0], scale=world.catScale;
  const support=world.objects.find(o=>o.instanceId===hop.supportId);
  const clear=(from:Vec3)=>!support || shellLandingClear(support,top,scale,from);
  const direct=ink && run.kind==='walk' && hop.kind==='hop' && straightToTop(ink,origin,top,world.width);
  return linkTakeoff(run,hop,world,direct
    ? {clear,travel:[origin,[top[0],FLOOR_Y,top[2]]],retreats:[3.3,3.15,3,2.7,2.4]} : {clear});
}

// Let the last low stride supply the horizontal momentum. Preserve both
// the drawn exit and the supported recovery planned for the next turn.
export function crawlTakeoff(run:CatMotionLeg, hop:CatMotionLeg, world:NativeRoomWorld) {
  if(run.animation!=='crawl' || run.turnDuration || !run.paces || run.path.length!==3 ||
    hop.animation!=='jumpOn' || hop.turnDuration || hop.landingWalk || hop.overBackrest ||
    !hop.flightSeconds || !hop.arcHeight || !hop.launch)return;
  const [a,b,end]=run.path, [from,to]=hop.path, scale=world.catScale;
  const rise=to[1]-from[1], length=pathLength(run.path);
  if(rise<=0 || rise>2.1*scale || pathLength([end,from])>1e-5 || length<4*scale)return;
  const dx=(end[0]-a[0])/length,dz=(end[2]-a[2])/length;
  const span=Math.hypot(to[0]-from[0],to[2]-from[2]);
  if(dx*(to[0]-from[0])+dz*(to[2]-from[2])<.9999*span)return;
  const jump=planCatJump(from,to,hop.arcHeight,scale,{running:true,tight:true});
  if(!jump || !catFlightClear(from,to,jump.arcHeight,world,true))return;
  const speed=span/jump.flightSeconds, push=jump.launch.pushSeconds;
  if(speed>Math.min(2.25,7.9*scale) || speed<length/run.duration)return;
  // Only begin lifting after the shoulders have cleared the tunnel.
  const tunnel=world.objects.find(o=>o.instanceId===run.supportId);
  if(!tunnel)return;
  const edge=(from[0]-(dx>0?tunnel.max:tunnel.min)[0])*dx+(from[2]-(dz>0?tunnel.max:tunnel.min)[2])*dz;
  if(edge<speed*push+.65*scale)return;
  // Invert the trapezoidal pace integral for the terminal weight.
  const half=pathLength([b,end])/2, rate=catWalkExitRate(run.duration,run.ramp);
  const pace=catPathCosts(run.path,[run.paces[0],run.paces[1],0])[2]/(speed/rate-half);
  if(!(pace>0 && pace<=run.paces[1]))return;
  const recovery=hop.duration-catMotionSample([hop],0).takeoffTime-hop.flightSeconds;
  if(recovery<.09)return;
  run.through=true;
  run.paces[2]=pace;
  Object.assign(hop,jump,{runningPush:push,gatherSeconds:push,duration:jump.flightSeconds+recovery});
}

// On a broad board the diagonals can change direction AND advance.
// Use the long axis so the wrist cannot step off the front of a shelf.
export function stepAcrossLanding(incoming:CatMotionLeg, outgoing:CatMotionLeg, world:NativeRoomWorld) {
  if(incoming.animation!=='jumpOn' || outgoing.animation!=='jumpOn' ||
     !incoming.launch || !outgoing.launch || !outgoing.arcHeight || !incoming.flightSeconds || !outgoing.flightSeconds ||
     incoming.runningPush || incoming.path[0][1]<=FLOOR_Y+.01 || incoming.flightSeconds<=.36 || outgoing.flightSeconds<=.36 ||
     incoming.landingWalk || outgoing.landingWalk || outgoing.turnDuration || outgoing.overBackrest)return;
  const [from,at]=incoming.path, to=outgoing.path[1];
  if(pathLength([at,outgoing.path[0]])>1e-5)return;
  const support=world.objects.find(o=>o.instanceId===incoming.supportId);
  if(!support || (support.modelId!=='shelfWood' && support.wallAxis===undefined))return;
  const board=support.collisionBoxes?.find(box=>Math.abs(box.max[1]-at[1])<.001);
  if(!board)return;
  const k=board.max[0]-board.min[0]>board.max[2]-board.min[2] ? 0 : 2;
  const axis=to[k]-at[k], scale=world.catScale;
  if(Math.abs(axis)<.55*Math.hypot(to[0]-at[0],to[2]-at[2]))return;
  const end:Vec3=[...at];
  end[k]+=Math.sign(axis)*(support.wallAxis===undefined ? .74 : .42)*scale;
  const yaw=Math.atan2(to[0]-end[0],to[2]-end[2])-Math.atan2(at[0]-from[0],at[2]-from[2]);
  if(Math.cos(yaw)>.8 || Math.cos(yaw)<0 || end[k]<board.min[k]+.65*scale || end[k]>board.max[k]-.65*scale ||
     !catTopWalkClear(at,end,world))return;
  const target=world.objects.find(o=>o.instanceId===outgoing.supportId);
  if(!target || !shellLandingClear(target,to,scale,end))return;
  const jump=planCatJump(end,to,outgoing.arcHeight,scale,{tight:true});
  if(!jump || jump.flightSeconds<=.36 || !catFlightClear(end,to,jump.arcHeight,world,true))return;
  // On a broad bookcase, catch on the near half, keeping the drawn
  // point inside the stride. Preserve the original landing if the wider
  // step would need a reversal or if the new approach is obstructed.
  if(support.wallAxis===undefined && incoming.arcHeight && at[1]-from[1]>2.1*scale) {
    const catchAt:Vec3=[...at];
    catchAt[k]-=Math.sign(axis)*.28*scale;
    const turn=Math.atan2(to[0]-end[0],to[2]-end[2])-Math.atan2(catchAt[0]-from[0],catchAt[2]-from[2]);
    if(Math.cos(turn)>=0 && catchAt[k]>=board.min[k]+.65*scale && catchAt[k]<=board.max[k]-.65*scale &&
       catTopWalkClear(catchAt,at,world)) {
      const approach=planCatJump(from,catchAt,incoming.arcHeight,scale,{tight:true});
      if(approach && approach.flightSeconds>.36 && catFlightClear(from,catchAt,approach.arcHeight,world,true))
        Object.assign(incoming,approach,{path:[from,catchAt],duration:incoming.duration-incoming.flightSeconds+approach.flightSeconds});
    }
  }
  incoming.stepTo=end;
  if(support.modelId==='shelfWood')incoming.bookcaseStep=true;
  Object.assign(outgoing,jump,{path:[end,to],duration:outgoing.duration-outgoing.flightSeconds+jump.flightSeconds});
}

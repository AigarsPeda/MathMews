import { roomItemAnchor } from '@/utils/room-item-placement';
import { officeLaptop } from '@/utils/office-laptop';
import { trailLandings } from '@/utils/cat-trail/ledge';
import { climbLinks, shellLandingClear } from '@/utils/cat-trail/climb';
import { chairParts, chairPassages, drawnPassages } from '@/utils/cat-trail/underpass';
import { createFloorSearch, paceCatLegs, pathLength, searchRoomRoute } from '@/utils/native-room-navigation';
import { crawlTakeoff, runningTakeoff, stepAcrossLanding } from '@/utils/cat-trail/running-takeoff';
import { planCatJump } from '@/utils/cat-takeoff';
import { catFlightClear, catTopWalkClear } from '@/utils/native-cat-clearance';
import { clearLine, isFree } from '@/utils/native-room-collisions';
import { catClimbArc, CAT_JUMP_TAKEOFF, CAT_JUMP_TOUCHDOWN, CAT_LANDING_WALK_PHASE, catMotionSample, catHopPoint, catWalkTiming, roundCatPath, tableTurnProgress, type CatMotionLeg } from '@/utils/native-cat-locomotion';
import { catTurnDuration, landingTurnCapacity } from '@/utils/native-cat-turn';
import { FLOOR_Y, projectWorld, unprojectFloor, type NativeRoomWorld, type Vec3 } from '@/utils/native-room-geometry';
import { advanceTrailKnock, trailProps, type TrailKnockState } from '@/utils/native-trail-knock';
import type { prepareNativeStep } from '@/utils/native-room-world';

// Only geometry and deliberate joins belong to a route. The speed control
// selects the gait independently of touch timestamps.
export type Ink = { x: number; y: number; surfaceY?: number; strokeStart?:boolean; touch?:{x:number;y:number} };
export type Stroke = { points: Ink[]; start?: Vec3; fallen?: Map<string, TrailKnockState> };
const gap = (a: Ink, b: Ink) => Math.hypot(a.x - b.x, a.y - b.y);
const raised = (p: Vec3) => p[1] > FLOOR_Y + .01;

// Only drawn trails use local seat clearance. The original
// apartment, floor walk boxes and underpass checks remain unchanged.
function trailWorld(scene:NativeRoomWorld) {
  const loose=trailProps(scene.objects);
  const solid={...scene,objects:scene.objects.filter(o=>!loose.has(o.instanceId)),
    trailLandingObstacles:scene.objects.filter(o=>o.modelId==='lampTableCeramic' && loose.has(o.instanceId))};
  // Keep the conservative sweep wherever it already fits. Only refine
  // a rotated backrest that hid the entire usable part of the seat.
  return {...solid,objects:solid.objects.map(o=>o.modelId==='chairShell' &&
    !trailLandings(o,solid).some(p=>shellLandingClear(o,p,solid.catScale))
    ? {...o,catLocalBoxes:chairParts(o)} : o)};
}

// Stops are furniture surfaces only. A loose prop must never attract the
// stroke or change its path, even if the finger passes over its silhouette.
export function trailMarkers(scene: NativeRoomWorld,map=trailMap(scene)) {
  const solid = map.world;
  return solid.objects.flatMap(o=>{
    const pad = trailLandings(o,solid).find(p=>shellLandingClear(o,p,solid.catScale));
    if(!pad)return [];
    const screen=projectWorld(pad,scene.width);
    if(o.wallAxis!==undefined && !map().connect(scene.home,{at:pad,screen,id:o.instanceId}).legs?.length)return [];
    return [{...screen,id:o.instanceId,at:pad,surfaceY:pad[1]}];
  });
}

export function closestMarker<T extends Ink>(point: Ink, markers: T[], radius = 22) {
  let closest: T | undefined;
  for (const marker of markers) {
    const d = gap(marker,point);
    if (d < radius) { closest=marker; radius=d; }
  }
  return closest;
}

// Keep the bends of a long swipe. Repeatedly dropping alternate points
// turned the beginning of a long route into straight lines across rooms.
export function compactStroke(points: Ink[], scale: number) {
  // Both planners read at most 1024 points including the cat. Reserve
  // the origin, and leave room for more samples between passes.
  if (points.length < 1023) return points;
  const last = points.length - 1;
  // The combined course can reach the limit before a single swipe does.
  // Keep the flag on each side of a join and every explicit landing.
  const pinned = [0];
  for (let i = 1; i < last; i++) {
    if (points[i].strokeStart || points[i+1].strokeStart || 'id' in points[i]) pinned.push(i);
  }
  pinned.push(last);
  for (let tolerance = 1 / scale; ; tolerance *= 2) {
    const keep = new Set(pinned);
    const spans = pinned.slice(1).map((end, i) => [pinned[i], end]);
    while (spans.length) {
      const [start, end] = spans.pop()!;
      const a = points[start], b = points[end];
      const dx = b.x - a.x, dy = b.y - a.y, length2 = dx*dx + dy*dy || 1;
      let split = -1, worst = tolerance*tolerance;
      for (let i = start + 1; i < end; i++) {
        const x = points[i].x - a.x, y = points[i].y - a.y;
        const t = Math.max(0, Math.min(1, (x*dx + y*dy) / length2));
        const error = (x-t*dx)**2 + (y-t*dy)**2;
        if (error > worst) { split = i; worst = error; }
      }
      if (split < 0) continue;
      keep.add(split);
      spans.push([start, split], [split, end]);
    }
    if (keep.size <= Math.max(832, pinned.length)) return points.filter((_, i) => keep.has(i));
  }
}

// Filter touch noise in screen space before picking furniture. Equal
// distances on both sides keep the curve independent of finger speed.
// Keep the two ends and deliberate out-and-back turns exactly in place.
export function smoothStroke(points: Ink[]) {
  return points.map((p,i)=>{
    if(!i || i===points.length-1)return p;
    function neighbour(step:number) {
      let a=p,left=4.5;
      for(let j=i+step;j>=0 && j<points.length;j+=step) {
        const b=points[j],d=gap(a,b);
        if(d>=left)return {x:a.x+(b.x-a.x)*left/d,y:a.y+(b.y-a.y)*left/d};
        left-=d;
        a=b;
      }
      return a;
    }
    const a=neighbour(-1),b=neighbour(1);
    const before=gap(a,p),after=gap(p,b);
    if(before*after<1e-6)return p;
    const ax=(a.x-p.x)/before,ay=(a.y-p.y)/before,bx=(b.x-p.x)/after,by=(b.y-p.y)/after;
    // Preserve corners and retracing. Round only once, on the safe path.
    if(ax*bx+ay*by>-.1)return p;
    const r=Math.min(.25*Math.min(before,after),.75/(Math.hypot(ax+bx,ay+by)||1));
    // A previous endpoint becomes an interior point on the next frame.
    // Retain the actual contact for thin shelf edges.
    return {...p,x:p.x+r*(ax+bx),y:p.y+r*(ay+by),touch:p.touch??p};
  });
}

// Use screen distances so slow fingers and sparse swipes draw the same
// shapes. Keep the final touch, including a small loop's closing edge.
export function trailShape(line:Ink[]) {
  const anchors:Ink[]=[];
  for(const p of line) {
    if(!anchors.length || gap(anchors.at(-1)!,p)>=4)anchors.push(p);
  }
  if(anchors.length<4)return;
  if(gap(anchors.at(-1)!,line.at(-1)!)>1)anchors.push(line.at(-1)!);
  const distances=[0],turns=[0,0];
  let loop=false,zigzag=false,sign=0,corners=0,previous=0,first=0;
  for(let i=1;i<anchors.length;i++) {
    const p=anchors[i],b=anchors[i-1];
    distances.push(distances[i-1]+gap(b,p));
    if(i===1)continue;
    const a=anchors[i-2];
    const t=Math.atan2(p.y-b.y,p.x-b.x)-Math.atan2(b.y-a.y,b.x-a.x);
    const delta=Math.atan2(Math.sin(t),Math.cos(t));
    turns.push(turns[i-1]+delta);
    // A reversal isn't a half circle. Start counting anew after retracing.
    if(Math.abs(delta)>2.85) {first=i-1;corners=0;continue;}
    // A dense stroke can split one corner across two nearby samples.
    const bend=i>2 && distances[i-1]-distances[i-2]<8 && i-2>=first
      ? turns[i]-turns[i-2] : delta;
    if(Math.max(Math.abs(delta),Math.abs(bend))>.86 && Math.abs(bend)<2.85) {
      const along=distances[i-1]-previous;
      if(along>=8) {
        corners=Math.sign(delta)===-sign ? corners+1 : 1;
        sign=Math.sign(delta);
        previous=distances[i-1];
        if(corners>=3 && distances[i]>=36)zigzag=true;
      }
    }
    // Scan back at most two turns, excluding the approach to each shape.
    // Successive half turns in a spiral grow or shrink in the same order.
    // Repeated circles and ellipses have approximately equal diameters.
    let half=p,d1=0,d2=0,closed=false;
    for(let j=i-2;j>=first && j>=i-256;j--) {
      const angle=Math.abs(turns[i]-turns[j+1]);
      const length=distances[i]-distances[j];
      if(angle>4 && angle<7 && length>=30) {
        const distance=gap(p,anchors[j]);
        if(distance<Math.min(15,length*.16))loop=true;
        if(distance<Math.max(3,length*.035))closed=true;
      }
      if(angle<Math.PI*(d2 ? 2.85 : d1 ? 1.85 : .85))continue;
      const diameter=gap(half,anchors[j]);
      if(d2) {
        const change=diameter-d1;
        if(!closed && Math.abs(change)>Math.max(4,.2*Math.max(diameter,d1)) &&
          (diameter-d2)*change>0 && (d2-d1)*change>0)return 'spiral';
        break;
      }
      if(d1)d2=diameter;
      else d1=diameter;
      half=anchors[j];
    }
  }
  if(loop)return 'loop';
  if(zigzag)return 'zigzag';
}

export function markerPosition(point:Ink,width:number,scale:number,drawing:boolean,height=width) {
  const x=width/2+point.x*scale,y=height/2+point.y*scale;
  const above=drawing ? 56 : 43;
  const side=y<above;
  const left=x-13+(side ? x>width/2 ? -46 : 46 : 0);
  return {left:Math.max(0,Math.min(width-26,left)),top:Math.max(0,Math.min(height-26,y-(side?13:above)))};
}

// A short direction change can come from finger noise. Only use this
// evidence inside a narrow corridor between confirmed destinations.
function twitch(a:Ink,b:Ink,c:Ink) {
  const u=gap(a,b),v=gap(b,c);
  return u*v>1e-6 && Math.min(u,v)<8 &&
    (b.x-a.x)*(c.x-b.x)+(b.y-a.y)*(c.y-b.y)<.92*u*v;
}

// A straight swipe at a landing should pick the same intermediate surfaces
// and run-up as a tap. Keep bends, reversals, extensions and explicit stops.
export function straightApproach(line: Ink[], pads: Target[], tolerance=3) {
  const a=line[0], b=line.at(-1)!;
  const dx=b.x-a.x,dy=b.y-a.y,length=gap(a,b);
  if(!length)return false;
  let furthest=0;
  const noisy=line.some((p,i)=>i>0 && i+1<line.length && twitch(line[i-1],p,line[i+1]));
  const slack=noisy ? Math.max(5.5, tolerance) : tolerance;
  for(let i=1;i<line.length;i++) {
    const p=line[i], x=p.x-a.x, y=p.y-a.y;
    const along=(x*dx+y*dy)/length;
    if(p.strokeStart || along<furthest-(noisy ? 8 : 1) || Math.abs(x*dy-y*dx)>slack*length)return false;
    if(i<line.length-1 && gap(p,a)>.01 && gap(p,b)>.01 && pads.some(pad=>gap(p,pad.screen)<.01))return false;
    furthest=Math.max(furthest,along);
  }
  return true;
}

// The seat icon spans several possible landing pads. Resolve its 10 pt
// radius while we still know the camera scale, before planning or replay.
export function snapChairEndpoint(line: Ink[], scale: number, perches: (Ink & {id:string})[], map: ReturnType<typeof trailMap>) {
  const marker=closestMarker(line.at(-1)!,perches,10/scale);
  if(!marker || !map().world.objects.some(o=>o.instanceId===marker.id && o.modelId==='chairShell'))return line;
  // Test straightness against the actual finger chord, before moving its end.
  const otherPads=[...map().pads.values()].filter(p=>p.id!==marker.id);
  return straightApproach(line,otherPads) ? [line[0],marker] : [...line.slice(0,-1),marker];
}

// Keep turns, even in a closed loop, while bounding the number of searches.
// On fast swipes interpolate the skipped pixels before testing tabletops.
function samples(line: Ink[], pads: Target[]) {
  const out = [line[0]];
  for (let i=1; i<line.length; i++) {
    const a = line[i-1], b = line[i];
    // Two explicit landings already define a transfer. Sampling between
    // them would invent zigzags on neighbouring pads along the way.
    const direct = pads.some(p=>gap(a,p.screen)<.01) && pads.some(p=>gap(b,p.screen)<.01);
    const n = direct ? 1 : Math.ceil(gap(a,b)/7);
    for (let j=1; j<n; j++) out.push({ x:a.x+(b.x-a.x)*j/n, y:a.y+(b.y-a.y)*j/n });
    if(n)out.push(b);
  }
  return out;
}

// `drawn` is the distance along the ink where the stroke asks for this target.
type Target = { at: Vec3; screen: Ink; id?: string; drawn?: number; join?: boolean };

// Measure the same bends before and after smoothing. Signed area is
// independent of touch density and cancels alternating finger tremor.
function chordBends(length:number) {
  let early=0,late=0,previousAlong=0,previousOffset=0;
  let previous=0,direction=0,low=0,high=0;
  return {
    side:0,crossings:0,reversals:0,lowIndex:0,highIndex:0,
    add(along:number,offset:number,index:number) {
      if(offset<low){low=offset;this.lowIndex=index;}
      if(offset>high){high=offset;this.highIndex=index;}
      const area=(previousOffset+offset)*(along-previousAlong)*.5;
      if(previousAlong+along<length)early+=area;
      else late+=area;
      previousAlong=along;
      previousOffset=offset;
      if(Math.abs(offset-previous)>1) {
        const turn=Math.sign(offset-previous);
        if(direction && turn!==direction)this.reversals++;
        direction=turn;
        previous=offset;
      }
      if(Math.abs(offset)>.6) {
        if(this.side && this.side!==Math.sign(offset))this.crossings++;
        this.side=Math.sign(offset);
      }
    },
    get area() {return early+late;},
    get opposite() {
      return early*late<0 && Math.min(Math.abs(early),Math.abs(late))>=length;
    },
    get shallowS() {
      // The drag threshold can skip the crest of a short extension.
      // Accept smaller lobes only for a single crossing with exactly
      // two changes of lateral direction, one at each crest.
      return this.crossings===1 && this.reversals===2 && low<-2 && high>2 &&
        early*late<0 && Math.min(Math.abs(early),Math.abs(late))>=.5*length;
    },
  };
}

// Simplify only uninterrupted floor strokes. Measure the error against
// every original touch, including a loop or a return on the same line.
function simplifyFloor(input: Target[], world: NativeRoomWorld) {
  const out: Target[]=[];
  function append(first: number,last: number,keepBend=false) {
    if(last<=first+1) {out.push(input[first]);return;}
    const a=input[first].screen,b=input[last].screen;
    const dx=b.x-a.x,dy=b.y-a.y,denom=dx*dx+dy*dy;
    const length=Math.sqrt(denom);
    let worst=.60,split=-1,peak=0,peakIndex=first,reverse=-1;
    const bends=chordBends(length);
    let flicks=0;
    for(let i=first+1;i<=last;i++) {
      const p=input[i].screen,x=p.x-a.x,y=p.y-a.y;
      const along=(x*dx+y*dy)/(length||1);
      const t=Math.max(0,Math.min(1,along/(length||1)));
      const distance=Math.hypot(x-t*dx,y-t*dy);
      bends.add(along,(x*dy-y*dx)/(length||1),i);
      if(i<last && distance>worst){worst=distance;split=i;}
      // Distinguish a real return from a few samples going backwards
      // while the finger wobbles. Use cumulative progress so a slowly
      // drawn reversal is preserved at every sampling density.
      if(along>peak){peak=along;peakIndex=i;}
      if(reverse<0 && peak-along>8 && peakIndex>first)reverse=peakIndex;
      // A smoothly drawn arc has small consecutive heading changes.
      // Widen the corridor only for a short twitch or abrupt kink.
      if(i<last && twitch(input[i-1].screen,p,input[i+1].screen))flicks++;
    }
    let otherCrest=-1;
    if(worst<=5.5 && length>10) {
      if(reverse>=0)split=reverse;
      else if(input[first].join && bends.shallowS) {
        // After splitting at the larger crest, the smaller one can look
        // like a twitch on the new chord. Preserve that bend too.
        otherCrest=split===bends.lowIndex ? bends.highIndex : bends.lowIndex;
      }
      // The first move after a grab can itself look like a kink. On a
      // sampled extension require another one before discarding a bend.
      else if(!keepBend && flicks>(input[first].join ? 1 : 0) && Math.abs(bends.area)<2.25*length &&
        !bends.opposite)split=-1;
    }
    if(split<0 && !clearLine(input[first].at,input[last].at,world))split=(first+last)>>>1;
    if(split<0) out.push(input[first]);
    else {append(first,split,otherCrest>first && otherCrest<split);append(split,last,otherCrest>split);}
  }
  for(let i=0;i<input.length;) {
    let end=i;
    // Keep the shared anchor. Otherwise the previous stroke can dilute
    // the area of a shallow bend and erase the start of the next one.
    if(!input[i].id)while(end+1<input.length&&!input[end+1].id) {
      end++;
      if(input[end].join)break;
    }
    append(i,end);
    if(end>i && input[end].join) { i=end;continue; }
    if(end!==i)out.push(input[end]);
    i=end+1;
  }
  return out;
}

export function previewInk(legs: CatMotionLeg[], width: number) {
  return legs.flatMap((leg, index) => {
    // Join the ink exactly at the shared marker, independent of flight solver rounding.
    const points = leg.kind === 'hop' ? Array.from({length:13}, (_, i) =>
      i === 12 ? leg.path.at(-1)! : catHopPoint(leg, i/12)) : leg.path;
    if(leg.stepTo)points.push(leg.stepTo);
    return points.slice(index ? 1 : 0).map(p => {
      const screen = projectWorld(p, width);
      return p[1] === FLOOR_Y ? screen : { ...screen, surfaceY: p[1] };
    });
  });
}

// With reduced motion the actor cuts to its goal. Sweep the same route
// once on JS and present only the final resting poses of contacted props.
export function stillProps(scene: NativeRoomWorld, legs: CatMotionLeg[]) {
  const plans = trailProps(scene.objects);
  const duration = legs.reduce((time, leg) => time + leg.duration, 0);
  for (const plan of plans.values()) {
    let state: TrailKnockState | undefined;
    for (let i = 0; i <= Math.ceil(duration * 30); i++) {
      const sample = catMotionSample(legs, i / 30);
      state = advanceTrailKnock(plan, state, sample.position, [], scene.radius, 1/30);
      if (state.fall) {
        const { slide, flight } = state.fall;
        plan.still = { ...state, fall: { ...state.fall, time: slide + 1.6 * flight, settled: true } };
        break;
      }
    }
  }
  return plans;
}

// A wall shelf can be reached via another support yet allow a direct
// drop. Test the outgoing flight independently of the much harder climb.
// A far destination gets a landing along the same bearing and a run out.
function wallDescent(from:Vec3,goal:Vec3,world:NativeRoomWorld,axis:0|2):CatMotionLeg[]|undefined {
  const scale=world.catScale,drop=from[1]-goal[1];
  if(drop<=0 || drop>1.5 || !isFree(goal,world))return;
  const dx=goal[0]-from[0],dz=goal[2]-from[2],span=Math.hypot(dx,dz);
  if(span<.5*scale || goal[axis]<=from[axis])return;
  const minimum=catClimbArc(drop,scale);
  for(const reach of [6.35,5.5,4.7,3.8]) {
    const t=Math.min(1,reach*scale/span);
    const foot:Vec3=t===1 ? goal : [from[0]+t*dx,FLOOR_Y,from[2]+t*dz];
    if(!isFree(foot,world) || t<1 && !clearLine(foot,goal,world))continue;
    for(const arc of [minimum,.5,.55,.6,.65,.7,.75,.8]) {
      if(arc<minimum)continue;
      const jump=planCatJump(from,foot,arc,scale);
      if(!jump || !catFlightClear(from,foot,jump.arcHeight,world,true))continue;
      const legs:CatMotionLeg[]=[{kind:'hop',animation:'jumpOff',path:[from,foot],...jump}];
      if(t<1)legs.push({kind:'walk',path:[foot,goal],duration:0});
      return legs;
    }
    if(t===1)return;
  }
}

// On a fast, high drop leave one short braking stride on clear floor.
// Aim before launch, preserving the original bearing and vertical arc.
function finalFloorStride(leg:CatMotionLeg|undefined,world:NativeRoomWorld) {
  if(leg?.animation!=='jumpOff' || !leg.gatherSeconds || !leg.flightSeconds || !leg.arcHeight ||
     leg.supportId || leg.landingTurn || leg.stepTo || leg.turnDuration || leg.landingWalk)return;
  const [from,goal]=leg.path,scale=world.catScale;
  if(raised(goal) || from[1]-goal[1]<=2.1*scale)return;
  // Match touchdown velocity to the initial slope of 1-(1-t)^5.
  const recovery=.34, fraction=recovery/(5*leg.flightSeconds+recovery);
  const dx=from[0]-goal[0],dz=from[2]-goal[2],stride=Math.hypot(dx,dz)*fraction;
  if(stride<.36*scale || stride>.55*scale)return;
  const foot:Vec3=[goal[0]+dx*fraction,goal[1],goal[2]+dz*fraction];
  if(!clearLine(foot,goal,world))return;
  const jump=planCatJump(from,foot,leg.arcHeight,scale,{tight:true});
  if(!jump || Math.abs(jump.flightSeconds-leg.flightSeconds)>1e-6 ||
     !catFlightClear(from,foot,jump.arcHeight,world,true))return;
  Object.assign(leg,jump,{path:[from,foot],stepTo:goal,duration:leg.gatherSeconds+jump.flightSeconds+recovery});
}

// A room layout is immutable during drawing. Build the map lazily and
// reuse it on subsequent strokes and speed changes, never across edits.
function prepare(world: NativeRoomWorld) {
  // The generic crawl links use a smaller body envelope. Allow only
  // deliberate crossings checked against the exported cat in this editor.
  const passes = chairPassages(world);
  const links = climbLinks(world,passes).filter(l=>l.leg.animation!=='crawl');
  const pads = new Map<string, { at: Vec3; screen: Ink; id: string }>();
  for (const { to, leg } of links) if (raised(to) && leg.supportId) {
    pads.set(to.join(), { at: to, screen: projectWorld(to, world.width), id: leg.supportId });
  }
  const markers=world.objects.flatMap(o=>{
    const point=trailLandings(o,world)[0];
    const pad=point && pads.get(point.join());
    return pad ? [pad] : [];
  });
  const floor = createFloorSearch(world);
  const magnets = world.objects.flatMap(object => {
    const choices = [...pads.values()].filter(p => p.id === object.instanceId);
    if (!choices.length) return [];
    const [x,,z] = object.min.map((v,i)=>(v+object.max[i])/2);
    const top = projectWorld([x, Math.max(...choices.map(p=>p.at[1])), z], world.width);
    return [top,roomItemAnchor(object,world.width)].map(screen=>({ screen, choices }));
  });
  // A stroke grows one point at a time. Reuse unchanged approach and
  // transfer searches. Each caller copies the leg paths before joining.
  const routes=new Map<string,ReturnType<typeof searchRoomRoute>>();
  function connect(at:Vec3,target:Target):ReturnType<typeof searchRoomRoute> {
    const pass = passes.find(p=>p.from===at && p.to===target.at);
    if(pass)return {path:pass.leg.path,legs:[pass.leg]};
    const hop=(target.id || raised(at)) && links.find(l=>l.leg.kind==='hop' && (!target.id || l.leg.supportId===target.id) &&
      pathLength([l.from,at])<1e-6 && pathLength([l.to,target.at])<1e-6);
    if(hop)return {path:hop.leg.path,legs:[hop.leg]};
    if(!target.id && !raised(at) && clearLine(at,target.at,world))return {path:[at,target.at]};
    const key=at.join()+':'+target.at.join()+':'+(target.id??'');
    const prior=routes.get(key);
    if(prior)return prior;
    const axis=!target.id && raised(at) && !raised(target.at)
      ? boards.find(({pad})=>pathLength([pad.at,at])<1e-6)?.axis : undefined;
    const descent=axis!==undefined && wallDescent(at,target.at,world,axis);
    const route=descent ? {path:descent.flatMap((leg,i)=>leg.path.slice(i?1:0)),legs:descent}
      : searchRoomRoute(at,target.at,world,links,target.id ? [target.at] : undefined,raised(at));
    if(routes.size>=256)routes.clear();
    routes.set(key,route);
    return route;
  }
  const boards=world.objects.flatMap(o=>{
    if(o.wallAxis===undefined)return [];
    const pad=markers.find(p=>p.id===o.instanceId);
    const board=pad && o.collisionBoxes?.find(box=>Math.abs(box.max[1]-pad.at[1])<.001);
    return pad && board ? [{pad,board,axis:o.wallAxis}] : [];
  });
  const boardAt=boards.length ? (p:Ink)=>boards.find(({pad,board})=>{
    const hit=unprojectFloor(p,pad.at[1],world.width);
    return [0,2].every(k=>hit[k]>=board.min[k]-.04 && hit[k]<=board.max[k]+.04);
  })?.pad : undefined;
  return { world, links, pads, floor, magnets, passes, connect, markers, boardAt, boards };
}

function mapFor(world: NativeRoomWorld) {
  let cached: ReturnType<typeof prepare> | undefined;
  return Object.assign(() => cached ??= prepare(world), { world });
}

export function trailMap(scene: NativeRoomWorld, office = false) {
  const world = trailWorld(scene);
  if (office) world.objects = world.objects.map(o => {
    const laptop = officeLaptop(o, scene.objects);
    return laptop ? { ...o, interactionBoxes: [...o.interactionBoxes ?? [], laptop.box] } : o;
  });
  return mapFor(world);
}

// Placement, resizing and fallen props replace the room snapshot. Share only
// its geometry and landing markers. Route searches belong to one drawing.
type TrailGeometry = { world: NativeRoomWorld; perches: ReturnType<typeof trailMarkers> };
const rooms = new WeakMap<NativeRoomWorld, TrailGeometry>();
const offices = new WeakMap<NativeRoomWorld, TrailGeometry>();

export function trailRoom(scene: NativeRoomWorld, office: boolean) {
  const cache = office ? offices : rooms;
  const saved = cache.get(scene);
  if (saved) return { map: mapFor(saved.world), perches: saved.perches };
  const map = trailMap(scene, office);
  const perches = trailMarkers(scene, map);
  cache.set(scene, { world: map.world, perches });
  return { map, perches };
}

export type Beat = ReturnType<typeof prepareNativeStep> & { stop: number; target: string };
export type TrailResult = {
  beats: Beat[]; blocked: number | undefined; fault: Ink | undefined;
  preview: Ink[]; jumps: number;
  // The cut point belongs to both the playable ink and the unused tail.
  trimmed?: Ink[];
};

// Least-squares fit to a shallow arc with fixed endpoints. Compare the
// explained lateral motion to all lateral motion, so a noisy straight
// swipe with a lift off to one side does not become a bow.
function bowHeight(points:Ink[],scale:number) {
  const a=points[0],b=points.at(-1)!,length=gap(a,b);
  if(points.length<6 || length*scale<10)return 0;
  const dx=(b.x-a.x)/length,dy=(b.y-a.y)/length;
  let weight=0,bend=0,energy=0;
  for(let i=1;i<points.length-1;i++) {
    const p=points[i].touch??points[i],x=p.x-a.x,y=p.y-a.y;
    const t=(x*dx+y*dy)/length,arc=4*t*(1-t),offset=x*dy-y*dx;
    weight+=arc*arc;
    bend+=arc*offset;
    energy+=offset*offset;
  }
  return Math.abs(bend)*scale>2.75*weight && bend*bend>.78*weight*energy ? bend/weight : 0;
}

// Once the flag has moved to the anchor, suppress only small oscillations
// about a confirmed bow. Keep hooks, stops and reversals as drawn.
export function steadyBow(points:Ink[],scale:number,stops:Target[]) {
  const height=bowHeight(points,scale);
  if(!height || Math.abs(height)*scale>8)return points;
  const a=points[0],b=points.at(-1)!,length=gap(a,b);
  const dx=(b.x-a.x)/length,dy=(b.y-a.y)/length;
  const result=[a];
  let previous=0,flicks=0;
  for(let i=1;i<points.length-1;i++) {
    const p=points[i].touch??points[i],x=p.x-a.x,y=p.y-a.y;
    const t=(x*dx+y*dy)/length,offset=4*t*(1-t)*height;
    if(t<previous || t>1 || Math.abs(x*dy-y*dx-offset)*scale>3 ||
      stops.some(stop=>gap(points[i],stop.screen)<.01))return points;
    if(twitch(points[i-1].touch??points[i-1],p,points[i+1].touch??points[i+1]))flicks++;
    result.push({x:a.x+t*length*dx+dy*offset,y:a.y+t*length*dy-dx*offset});
    previous=t;
  }
  return flicks ? [...result,b] : points;
}

// Measure an extension against its own finger chord, before moving the
// flag to its floor anchor or projecting a lift near the room boundary.
// Small oscillations cross the chord repeatedly. A bow stays on one side,
// and a smooth S crosses once. Use the actual contacts for short flicks.
export function straightExtension(points: Ink[], scale: number, stops: Target[], tremorOnly=false) {
  const a=points[0],b=points.at(-1)!,length=gap(a,b);
  if(length*scale<10)return false;
  const dx=(b.x-a.x)/length,dy=(b.y-a.y)/length;
  let peak=0,flick=false,onChord=true;
  // The lift can be on the opposite side of the tremor from the
  // preceding touch. Intersect the slopes of lines through the grab
  // that fit the interior touches. Project jitter on both screen axes
  // onto the chord and its normal.
  const projection=Math.abs(dx)+Math.abs(dy),radius=4.5*projection;
  let low=-Infinity,high=Infinity;
  const bends=chordBends(length*scale);
  for(let i=1;i<points.length;i++) {
    const p=points[i].touch??points[i],x=(p.x-a.x)*scale,y=(p.y-a.y)*scale;
    const along=x*dx+y*dy,offset=x*dy-y*dx;
    if(points[i].strokeStart || along<peak-8*projection)return false;
    bends.add(along,offset,i);
    onChord &&= along>=peak-8 && Math.abs(offset)<=5.5;
    peak=Math.max(peak,along);
    if(i===points.length-1)break;
    if(stops.some(stop=>gap(points[i],stop.screen)<.01))return false;
    if(along>0) {
      low=Math.max(low,(offset-radius)/along);
      high=Math.min(high,(offset+radius)/along);
    } else if(Math.abs(offset)>radius)low=Infinity;
    // The drag threshold skips the first ten points of motion. A curve
    // can legitimately change direction before its first move arrives.
    if(i>1)flick ||= twitch(points[i-1].touch??points[i-1],p,points[i+1].touch??points[i+1]);
  }
  const {side,crossings,reversals}=bends;
  if(bends.opposite || !tremorOnly && bends.shallowS)return false;
  if(bowHeight(points,scale))return false;
  if(!tremorOnly && onChord && (!side || crossings>=2 || crossings===1 && flick))return true;
  // Require repeated oscillations and check the lift against the middle
  // of the fitted range. Letting it tilt the fit can erase a final hook.
  const liftError=Math.abs((low+high)*.5*length*scale);
  return flick && reversals>=(tremorOnly ? Math.max(4,points.length*.23) : 3) && low<=high && liftError<=Math.max(5.5,radius);
}

// Find a corner by fitting both arms to the same contact. Picking the
// farthest sample from the chord would favour the outside of a wobble.
// Sum squared perpendicular errors in two linear scans, one from each end.
function cornerIndex(points:Ink[],first:number,last:number) {
  const errors=new Array<number>(last-first+1).fill(0);
  for(const step of [1,-1]) {
    const start=step===1 ? first : last,a=points[start];
    let xx=0,xy=0,yy=0;
    for(let i=start+step;i>first && i<last;i+=step) {
      const p=points[i],x=p.x-a.x,y=p.y-a.y,d2=x*x+y*y;
      // Each arm needs the same ten points of travel as a straight swipe.
      errors[i-first]+=d2<100 ? Infinity : (xx*y*y-2*xy*x*y+yy*x*x)/d2;
      xx+=x*x;
      xy+=x*y;
      yy+=y*y;
    }
  }
  const a=points[first],b=points[last],length=gap(a,b);
  let best=Infinity,split=-1;
  for(let i=first+1;i<last;i++) {
    if(errors[i-first]>=best)continue;
    const p=points[i];
    if(Math.abs((p.x-a.x)*(b.y-a.y)-(p.y-a.y)*(b.x-a.x))<=8*length)continue;
    best=errors[i-first];
    split=i;
  }
  return split;
}

// Detect repeated left/right flicks before long touch gaps are interpolated.
// Keep the sample count and exact lift for trimming and extensions.
function steadyStroke(line: Ink[], world: NativeRoomWorld, stops: Target[]) {
  const pinned=(p:Ink)=>p.strokeStart || stops.some(stop=>gap(p,stop.screen)<.01);
  const floor=(p:Ink)=>unprojectFloor(p,FLOOR_Y,world.width);
  const input=line.slice();
  function straighten(points:Ink[],offset:number) {
    if(points.length<6 || !straightExtension(points,1,stops,true))return false;
    const first=points[0],last=points.at(-1)!;
    if(!clearLine(floor(first),floor(last),world))return false;
    input[offset]=first;
    for(let i=1;i<points.length-1;i++) {
      const t=i/(points.length-1);
      input[offset+i]={x:first.x+(last.x-first.x)*t,y:first.y+(last.y-first.y)*t};
    }
    input[offset+points.length-1]=last;
    return true;
  }
  if(straighten(line,0))return input;

  // A major change of heading can hide tremor on either side. Partition
  // at real contacts, then refit each corner to its two neighbours so a
  // later turn cannot skew an earlier one. Only straighten verified runs.
  const contacts=line.map((p,i)=>i && i<line.length-1 && !line[i+1].strokeStart && !pinned(p) ? p.touch??p : p);
  const corners=[0];
  function partition(first:number,last:number) {
    const a=contacts[first],b=contacts[last];
    let worst=8*gap(a,b),split=-1,flicks=0;
    for(let i=first+1;i<last;i++) {
      const before=contacts[i-1],p=contacts[i],after=contacts[i+1];
      if(twitch(before,p,after))flicks++;
      // Use a local average only to locate the turn. Otherwise two
      // opposite spikes near the apex can register as separate corners.
      const x=(before.x+2*p.x+after.x)*.25,y=(before.y+2*p.y+after.y)*.25;
      const error=Math.abs((x-a.x)*(b.y-a.y)-(y-a.y)*(b.x-a.x));
      if(error>worst){worst=error;split=i;}
    }
    if(flicks<4 || split<0)corners.push(last);
    else {partition(first,split);partition(split,last);}
  }
  partition(0,line.length-1);
  for(let i=1;i<corners.length-1;i++) {
    const split=cornerIndex(contacts,corners[i-1],corners[i+1]);
    if(split>0)corners[i]=split;
  }
  if(corners.length>2)for(let i=1;i<corners.length;i++) {
    const start=corners[i-1];
    straighten(contacts.slice(start,corners[i]+1),start);
  }

  // Adjacent midpoints still trace a curved stroke when the fingertip
  // alternates between its two sides. Keep isolated corners and returns.
  const result=input.slice();
  const signs=input.map((p,i)=>{
    const a=input[i-1],b=input[i+1];
    if(!a || !b || pinned(p) || b.strokeStart)return 0;
    const u=gap(a,p),v=gap(p,b);
    if(u>17 || v>17 || (p.x-a.x)*(b.x-p.x)+(p.y-a.y)*(b.y-p.y)>.94*u*v)return 0;
    return Math.sign((p.x-a.x)*(b.y-p.y)-(p.y-a.y)*(b.x-p.x));
  });
  for(let i=1;i<input.length-1;i++) {
    const a=input[i-1],p=input[i],b=input[i+1];
    if(p.strokeStart || b.strokeStart)continue;
    if(gap(a.touch??a,b.touch??b)<.5 && gap(a.touch??a,p.touch??p)<=7.2 && gap(a,p)>0 && !pinned(p)) {
      result[i]=result[i-1]=a.touch??a;
      if(i+1<input.length-1 && !pinned(b))result[i+1]=result[i];
      continue;
    }
    if(!signs[i])continue;
    let last=i;
    while(signs[last+1]===-signs[last])last++;
    if(last-i>=3) {
      for(let j=i;j<=last;j++) {
        const a=input[j-1],p=input[j],b=input[j+1];
        const w=j===i || j===last ? .5 : .25;
        const x=p.x+(j===last?0:w*(b.x-p.x))+(j===i?0:w*(a.x-p.x));
        const y=p.y+(j===last?0:w*(b.y-p.y))+(j===i?0:w*(a.y-p.y));
        const mid={x,y};
        if(gap(mid,p)<=8 && clearLine(floor(p),floor(mid),world))result[j]=mid;
      }
      i=last;
    } else if(!pinned(p) && gap(a,p)<=9 && gap(p,b)<=9 && input[i-2] && input[i+2]) {
      // Remove a single outlier only when the stroke enters and leaves
      // on the same tangent. Preserve the rest of a shallow arc.
      const aligned=(u:Ink,v:Ink)=>(v.x-u.x)*(b.x-a.x)+(v.y-u.y)*(b.y-a.y)>.97*gap(u,v)*gap(a,b);
      if(aligned(input[i-2],a) && aligned(b,input[i+2]) && clearLine(floor(a),floor(b),world))
        result[i]={x:(a.x+b.x)/2,y:(a.y+b.y)/2};
    }
  }
  return result;
}

export function drawTrail(scene: NativeRoomWorld, line: Ink[], fast: boolean, map = trailMap(scene), start = scene.home): TrailResult {
  const fail:TrailResult = {beats:[], blocked:0, preview:[], jumps:0, fault:line.at(-1)};
  // Bound both the touch count (including extensions) and interpolation on
  // fast swipes before allocating samples or running any room searches.
  const distances:number[]=[];
  for(let i=0;i<line.length && i<1024;i++) {
    const p=line[i];
    if(!Number.isFinite(p.x) || !Number.isFinite(p.y))return fail;
    const d=i ? distances[i-1]+gap(line[i-1],p) : 0;
    if(d>3200)break;
    distances.push(d);
  }
  // Replan the actual prefix because lift-off changes snapping.
  const raw=line.slice(0,distances.length);
  const origin=projectWorld(start,scene.width);
  let skipped=-1;
  let count=distances.length;
  for(let tries=0;tries<4 && count>=2 && distances[count-1]>0;tries++) {
    raw.length=count;
    const prepared=map();
    const input=steadyStroke(raw,scene,[...prepared.pads.values()]);
    // Grabbing the back of the cat should not create a short backwards
    // leg before the first stride. Keep the original indices for trims.
    if(gap(input[0],origin)<=6 && input.some(p=>gap(p,origin)>8))input[0]=origin;
    for(let i=1;i<count;i++)distances[i]=distances[i-1]+gap(input[i-1],input[i]);
    if(!distances[count-1])break;
    const result=planInk(input,fast,prepared,start,distances);
    if(!('cut' in result)) {
      // The trim boundary must still be a sample of the original stroke.
      const last=skipped>=0 && count>skipped ? count : count-1;
      if(result.beats.length && last<line.length-1)result.trimmed=line.slice(last);
      return result;
    }
    fail.fault=result.fault;
    if(result.stray!==undefined && tries===0) {
      skipped=result.stray;
      raw.splice(skipped,1);
      count--;
      continue;
    }
    do {count--;} while(count && distances[count-1]>result.cut+1e-6);
  }
  return fail;
}

// A nearly straight stroke between successive markers describes one jump
// per board. Test it before projecting the empty space behind them onto the
// floor. A detour or a reversal still goes through ordinary freehand routing.
function linkedStroke(points:Ink[],drawn:number[],cursor:number,origin:Vec3,boardEnd:Target|undefined,
  {world,links,markers,boardAt}:ReturnType<typeof prepare>): {chain:Target[];resume?:number}|{cut:number;fault:Ink}|undefined {
  const chain:Target[]=[];
  while(cursor+1<points.length) {
    // Measure straightness in the original ink. A safe tunnel exit or
    // landing can be several pixels to the side of the finger. Mixing
    // that snapped origin with raw samples adds an artificial hairpin.
    // The sample closest to the marker can precede the actual corner.
    // Start the outgoing chord at the last touch still on that landing.
    const previous=chain.at(-1);
    let departure=cursor;
    if(previous)while(departure+1<points.length && gap(points[departure+1],previous.screen)<9)departure++;
    const a=points[departure];
    const choices=markers.filter(b=>links.some(l=>l.leg.kind==='hop' &&
      pathLength([l.from,origin])<1e-6 && pathLength([l.to,b.at])<1e-6));
    if(!choices.length)break;
    const follows=(b:Ink,until:number,landing?:Ink)=>{
      let progress=0,peak=a;
      const len=gap(a,b);
      if(len<1)return false;
      for(let j=departure+1;j<until;j++) {
        const p=points[j];
        const along=((p.x-a.x)*(b.x-a.x)+(p.y-a.y)*(b.y-a.y))/len;
        const off=Math.abs((p.x-a.x)*(b.y-a.y)-(p.y-a.y)*(b.x-a.x))/len;
        if(off>7 || along>len+5)return false;
        // A slowing finger can cross the pad and settle back on it. Keep
        // the tighter limit in transit and measure from the furthest touch
        // so a longer return cannot hide in a series of short steps.
        if(progress-along>5 && (progress-along>8 || !landing ||
          gap(peak,landing)>=9 || gap(p,landing)>=9))return false;
        if(along>progress){progress=along;peak=p;}
      }
      return true;
    };
    let closest:Target|undefined,at=cursor,miss=8;
    for(let j=departure+1;j<points.length;j++) {
      if(closest && gap(points[j],closest.screen)>13)break;
      for(const marker of choices) {
        const d=gap(points[j],marker.screen);
        if(d<miss) {miss=d;closest=marker;at=j;}
      }
    }
    // A stroke can reach the visible end of a board without crossing
    // its centre marker. Use the same verified pad as for a direct tap.
    // Keep an actual rim crossing through a short excursion just outside
    // the board. The filtered last sample can move as new touches arrive.
    let board=boardEnd;
    if(!closest && !board && boardAt) {
      for(let j=points.length-2;j>departure && gap(points[j],points.at(-1)!)<10;j--) {
        board=boardAt(points[j].touch??points[j])??boardAt(points[j]);
        if(board)break;
      }
    }
    if(!closest && board && choices.some(p=>p.id===board.id) && follows(points.at(-1)!,points.length-1)) {
      chain.push({...board,drawn:drawn.at(-1)});
      return {chain};
    }
    if(!closest) {
      // While still drawing out of a tunnel, don't route backwards to a
      // floor cell just because the exit was centred between the legs.
      if(!chain.length && gap(a,projectWorld(origin,world.width))>1) {
        const next=choices.find(p=>follows(p.screen,points.length));
        if(next) {
          if(gap(points.at(-1)!,next.screen)<12)chain.push({...next,drawn:drawn.at(-1)});
          return {chain};
        }
      }
      // While the finger is between two reachable boards, the previous
      // landing remains valid. Keep the unflown tail available to extend.
      if(chain.length && choices.some(p=>follows(p.screen,points.length)))return {cut:drawn[departure],fault:points.at(-1)!};
      break;
    }
    const b=closest.screen;
    if(!follows(points[at],at,b))break;
    chain.push({...closest,drawn:drawn[at]});
    cursor=at;
    origin=closest.at;
    if(points.slice(at).every(p=>gap(p,b)<9))return {chain};
  }
  // Keep the confirmed prefix when the next span is a freehand curve.
  if(chain.length)return {chain,resume:cursor};
}

// Animation limits, not a measured feline yaw range. Beyond a small
// adjustment, redirect on the support.
const airAlignment=16*Math.PI/180;
function impactSpeed(leg:CatMotionLeg) {
  return leg.launch ? Math.max(0,9.81*leg.launch.flightSeconds-leg.launch.velocity[1]) : 0;
}

function pivotRecovery(leg:CatMotionLeg, angle:number) {
  const vertical=impactSpeed(leg);
  let lo=.16,hi=Math.max(lo,angle*Math.PI/(2*4.74));
  for(let i=0;i<12;i++) {
    const mid=(lo+hi)/2;
    if(landingTurnCapacity(mid,vertical,leg.pairedCatch)<angle)lo=mid;
    else hi=mid;
  }
  return hi;
}

// Redirect over the planted paws during impact recovery. A linked drop
// can also use the same small airborne alignment as a local trail.
export function turnOnLanding(hop: CatMotionLeg, step: CatMotionLeg) {
  const transfer = step.kind === 'hop' && step.animation === 'jumpOn' && !step.runningPush;
  const descending = step.kind === 'hop' && step.animation === 'jumpOff' && !step.runningPush &&
    step.gatherSeconds !== undefined;
  // A descent can land on another piece of furniture. Its support id
  // names the lower pad, not the board the cat just left.
  const lowerPad = descending && !!step.supportId && raised(step.path[1]);
  // Joined worktops can differ by a fraction of a millimetre. In all
  // three jump directions the landing disc allows the same planted turn.
  const levelPad = step.kind === 'hop' && !!step.supportId && !step.runningPush &&
    step.gatherSeconds !== undefined && raised(step.path[1]) && Math.abs(step.path[1][1] - step.path[0][1]) < .001;
  const drop = descending && step.supportId === hop.supportId && !raised(step.path[1]);
  const stride = step.kind === 'walk' && !step.animation;
  const onPad = hop.animation === 'jumpOn' || hop.animation === 'jumpOff' && raised(hop.path[1]);
  const top = onPad && step.supportId && (stride || transfer || drop || lowerPad || levelPad);
  const floor = hop.animation === 'jumpOff' && !step.supportId && stride && step.trailLength;
  if (!step.turnDuration || (!top && !floor) || hop.kind !== 'hop' || hop.gatherSeconds === undefined ||
      !hop.flightSeconds || hop.stepTo || hop.runningPush || hop.landingWalk || hop.landingTurn) return;
  const [a, b] = hop.path, c = step.path[1];
  const heading = Math.atan2(b[0]-a[0], b[2]-a[2]);
  const delta = Math.atan2(c[0]-b[0], c[2]-b[2]) - heading;
  const angle = Math.atan2(Math.sin(delta), Math.cos(delta));
  // There is room for a wider step on the floor than on a shelf.
  if (!drop && !levelPad && Math.abs(angle) > (floor ? 2 * Math.PI / 3 : Math.PI / 2)) return;
  // The paired catch reaches straight into a single wrist exchange.
  // For a wider turn use the ordinary alternating diagonal placements.
  const linked = drop || lowerPad || levelPad;
  const lead = linked ? Math.sign(angle) * Math.min(Math.abs(angle), airAlignment) : 0;
  const supported = angle - lead;
  const paired = drop && Math.abs(supported) <= Math.PI / 2;
  const recovery = pivotRecovery(paired ? { ...hop, pairedCatch: true } : hop, Math.abs(supported));
  // highJumpPhase blends from flight speed with a cubic. Its midpoint
  // would play backwards above three times the mean recovery speed.
  // Leave the separate pivot intact for that short a flight.
  if (linked && recovery * (CAT_JUMP_TOUCHDOWN - CAT_JUMP_TAKEOFF) >
      3 * hop.flightSeconds * (1 - CAT_JUMP_TOUCHDOWN)) return;
  if (lead) hop.landingHeading = heading + lead;
  if (paired) hop.pairedCatch = true;
  hop.landingTurn = supported;
  hop.duration = Math.max(hop.duration, (hop.turnDuration ?? 0) + hop.gatherSeconds + hop.flightSeconds + recovery);
  step.duration -= step.turnDuration;
  step.turnDuration = undefined;
}

function planInk(line: Ink[], fast: boolean, prepared: ReturnType<typeof prepare>, start: Vec3, distances:number[]):
  TrailResult | {cut:number; fault:Ink; stray?:number} {
  const beats: Beat[] = [];
  const fail = { beats, blocked: 0, preview: [] as Ink[], jumps: 0, fault:line.at(-1) };
  const { world, links, pads, floor, magnets, passes, connect, markers, boardAt } = prepared;
  let targets: Target[] = [];
  const home = projectWorld(world.home,world.width);
  const tops = [...pads.values()];
  // A child often aims at the front of a cabinet or at the middle of
  // a crowded desk. Snap this final touch to the nearest clear pad.
  let end = line.at(-1)!;
  // A low tabletop projects onto the floor behind the tunnel. A straight
  // swipe onto its near corner should use the same validated takeoff as
  // a tap on its centre. Only consider a hop aligned with this entrance.
  const entrance=passes.find(p=>pathLength([start,p.from])<.01 &&
    gap(line[0],projectWorld(start,world.width))<=6);
  const aligned=entrance && markers.find(p=>links.some(l=>l.leg.kind==='hop' &&
    pathLength([l.from,entrance.to])<1e-6 && pathLength([l.to,p.at])<1e-6 &&
    (p.at[0]-entrance.to[0])*entrance.dx+(p.at[2]-entrance.to[2])*entrance.dz>
      .995*Math.hypot(p.at[0]-entrance.to[0],p.at[2]-entrance.to[2])));
  if(aligned && straightApproach(line,tops,4)) {
    const surface=world.objects.find(o=>o.instanceId===aligned.id);
    const hit=unprojectFloor(end,aligned.at[1],world.width);
    if(surface?.collisionBoxes?.some(box=>Math.abs(box.max[1]-aligned.at[1])<.001 &&
      [0,2].every(k=>hit[k]>=box.min[k] && hit[k]<=box.max[k])))end=aligned.screen;
  }
  const openFloor = isFree(unprojectFloor(end,FLOOR_Y,world.width),world);
  const goal = magnets.filter(m=>gap(end,m.screen) < (openFloor ? 5 : 14))
    .sort((a,b)=>gap(end,a.screen)-gap(end,b.screen))[0]?.choices
    .slice().sort((a,b)=>gap(end,a.screen)-gap(end,b.screen))[0];
  const endRadius = openFloor ? 5 : 12;
  const aimed = goal || tops.some(p=>gap(end,p.screen)<endRadius) ||
    (raised(start) && gap(end,home)<22);
  const direct = end!==line.at(-1) || line.length>2 && aimed && straightApproach(line,tops);
  // A direct extension already consists of just the anchor and lift.
  // Allow collinear segments to merge, but simplify sampled curves apart.
  const joins=new Set(line.filter((_,i)=>line[i+1]?.strokeStart && line[i+2] && !line[i+2].strokeStart));
  const points = samples(direct ? [line[0],end] : line,tops);
  // Decide whether the ink actually crosses a landing before choosing a
  // run-up. Otherwise a finger just outside a table can cause two jumps.
  const nearest=points.map(p=>{
    let distance=Infinity,pad:Target|undefined;
    for(const top of pads.values()) {
      const d=gap(p,top.screen);
      if(d<distance){distance=d;pad=top;}
    }
    return {pad,distance};
  });
  // A board is wider than its marker. A touch on its outer end projects
  // well behind the back wall if interpreted at floor height. Intersect
  // the visible top first, then use its verified landing, never the rim.
  if(boardAt)for(const [i,p] of points.entries()) {
    if(nearest[i].distance<5)continue;
    const pad=boardAt(p);
    if(pad)nearest[i]={pad,distance:0};
  }
  const endsAtGoal=!!goal && nearest.at(-1)!.distance>6;
  if(endsAtGoal)nearest[nearest.length-1]={pad:goal,distance:0};
  const landings=nearest.map(({pad,distance},i)=>distance<(i===points.length-1 ? endRadius : 5) ? pad : undefined);
  const seatTap=(line.length===2 || direct) && nearest.at(-1)!.distance<.01;
  const crossings=drawnPassages(points,seatTap ? passes.filter(p=>p.leg.supportId!==landings.at(-1)?.id) : passes,world);
  // A swipe to an elevated target can miss the passage when unprojected
  // onto the floor. Match its screen chord only when starting at a real
  // entrance and a verified jump continues straight out of that passage.
  const lastPad=landings.at(-1);
  if(!crossings.has(0) && entrance && aligned &&
     !(seatTap && lastPad && lastPad.id===entrance.leg.supportId && gap(lastPad.screen,end)<.01)) {
    const pass=entrance,pad=aligned;
    const a=projectWorld(pass.from,world.width),exit=projectWorld(pass.to,world.width);
    const len=gap(a,pad.screen),dx=(pad.screen.x-a.x)/len,dy=(pad.screen.y-a.y)/len;
    const through=(exit.x-a.x)*dx+(exit.y-a.y)*dy;
    let progress=0;
    for(let j=1;j<points.length;j++) {
      const x=points[j].x-a.x,y=points[j].y-a.y,along=x*dx+y*dy;
      if(along<progress-4 || Math.abs(x*dy-y*dx)>7)break;
      progress=Math.max(progress,along);
      if(progress>=through-5) {
        crossings.set(0,{pass,last:j});
        break;
      }
      if(j===points.length-1)return {...fail,preview:line,fault:undefined};
    }
  }
  for(const [first,{last,pass}] of crossings) {
    // At some camera angles the seat projects onto the approach. An
    // explicit final seat marker still requests a jump onto that surface.
    if(last===points.length-1 && landings[last] &&
       (landings[last].id!==pass.leg.supportId || gap(end,landings[last].screen)<endRadius)) {
      crossings.delete(first);
      continue;
    }
    for(let j=first;j<=last;j++)landings[j]=undefined;
    for(const step of [-1,1]) {
      for(let j=step<0?first-1:last+1;j>0 && j<points.length-1;j+=step) {
        if(nearest[j].pad?.id!==pass.leg.supportId || nearest[j].distance>12)break;
        landings[j]=undefined;
      }
    }
  }
  for(let i=1;i<points.length;i++) {
    const top=landings[i];
    if(!top)continue;
    // Leave room for the takeoff before a confirmed crossing. Backtrack
    // along the ink, never across an earlier visit or a loop.
    let length=0;
    for(let j=i-1;j>=0 && !landings[j];j--) {
      length+=gap(points[j],points[j+1]);
      const near=nearest[j];
      if(length>22 || near.distance>=20 || near.pad?.id!==top.id)break;
      // Earlier samples reserve run-up space. They do not request a
      // visit to a different pad on the same board.
      landings[j]=top;
    }
  }
  const boardEnd=boardAt?.(end);
  let snapped=endsAtGoal || !!boardEnd;
  // Keep the original distance so trimming ends on a real touch.
  const inked=distances[line.length-1];
  let along=0;
  const drawn=points.map((p,i)=>{
    if(direct)return inked*i/(points.length-1);
    if(i)along+=gap(points[i-1],p);
    return along;
  });
  // The screen between a board and the visible floor is mostly wall.
  // Keep the landing, then resume tracing at the first floor bend. Do
  // not create a trip behind the shelf from the samples in mid-air.
  const finalPad=landings.findLastIndex(Boolean);
  const departure=finalPad>=0 ? landings[finalPad] : tops.find(p=>pathLength([p.at,start])<1e-6);
  let resume=finalPad;
  if(departure && world.objects.some(o=>o.instanceId===departure.id && o.wallAxis!==undefined)) {
    const a=departure.screen;
    for(let i=finalPad+1;i<points.length;i++) {
      if(crossings.has(i))break;
      const b=points[i],raw=unprojectFloor(b,FLOOR_Y,world.width);
      if(!isFree(raw,world)) {
        if(resume>finalPad)break;
        continue;
      }
      // Near lift-off a sideways twitch can be longer than the remaining
      // forward motion. Check the full floor span before taking a single
      // change of direction as a request to land under the shelf.
      if(resume===finalPad && openFloor && ![...crossings.keys()].some(k=>k>=i)) {
        const descent=[a];
        for(let j=i;j<points.length;j++) {
          const prev=points[j-1],p=points[j],next=points[j+1];
          descent.push(!prev || !next || p.strokeStart ? p : {
            x:(prev.x+p.x+next.x)/3,y:(prev.y+p.y+next.y)/3,
          });
        }
        if(straightApproach(descent,[]) || straightExtension(descent,1,[])) {
          resume=points.length-1;
          break;
        }
      }
      if(resume>finalPad && gap(a,points[resume])+gap(points[resume],b)>gap(a,b)+1.2)break;
      resume=i;
    }
  }
  const sections: Target[]=[];
  let touch=0;
  for (let i=0;i<points.length;i++) {
    if(i>finalPad && i<resume)continue;
    const crossing=crossings.get(i);
    if(crossing) {
      const {last,pass:{from,to}}=crossing;
      // Pin the two endpoints so simplification and rounding never turn
      // a safe straight crawl into a curve through a chair leg.
      const entry=projectWorld(from,world.width);
      // A descent onto the entrance can use that very point. A small
      // projected floor detour here would make the cat double back.
      const top=targets.findLastIndex(t=>!!t.id);
      if(top>=0 && links.some(l=>l.leg.kind==='hop' && pathLength([l.from,targets[top].at])<1e-6 &&
        pathLength([l.to,from])<1e-6)) {
        const a=targets[top];
        const part=points.filter((_,k)=>drawn[k]>a.drawn! && k<i);
        if(straightApproach([a.screen,...part,entry],[]))targets.length=top+1;
      }
      if(!sections.length && gap(projectWorld(start,world.width),entry)<.01 &&
        points.slice(0,i).every(p=>gap(p,entry)<15))targets=[];
      targets.push({at:from,screen:entry,drawn:drawn[i]});
      sections.push(...simplifyFloor(targets,world));
      targets=[{at:to,screen:projectWorld(to,world.width),drawn:drawn[last]}];
      const linked=linkedStroke(points,drawn,last,to,boardEnd,prepared);
      if(linked) {
        if('cut' in linked)return linked;
        targets.push(...linked.chain);
        if(linked.resume===undefined) {
          // A verified rim can be far from the safe landing marker.
          if(linked.chain.length)snapped=true;
          break;
        }
        i=linked.resume;
        continue;
      }
      i=last;
      continue;
    }
    const p=points[i];
    const pad=landings[i];
    const last = targets.at(-1);
    if (pad) {
      if (last?.at === pad.at) continue;
      if (last && last.id === pad.id && gap(last.screen, pad.screen) < 9 && gap(last.screen,p) < 7) {
        if(gap(p,pad.screen)<.01)targets[targets.length-1]={...pad,drawn:drawn[i]};
        continue;
      }
      targets.push({...pad,drawn:drawn[i]});
    } else {
      if (last?.id && i !== points.length-1 && gap(p,last.screen)<15) continue;
      const raw = unprojectFloor(p, FLOOR_Y, world.width);
      const at = floor(raw);
      const screen = projectWorld(at, world.width);
      if (raised(at) || !isFree(at,world) || gap(p,screen)>31) {
        // Interpolated samples may cross a wall on the way to a high
        // landing. Only an original touch can cut the stroke.
        if(direct && i>0 && i<points.length-1)continue;
        while(touch<line.length && distances[touch]<drawn[i]-1e-6)touch++;
        if(touch===line.length || distances[touch]>drawn[i]+1e-6)continue;
        // Discard a single excursion beyond the room only when both real
        // neighbours are on connected floor. Replan before interpolation
        // so the outgoing and returning segments cannot invent a wall trip.
        const before=line[touch-1],after=line[touch+1];
        const fault={cut:distances[touch-1]??0,fault:line[touch]};
        if(before && after && !line[touch].strokeStart && !after.strokeStart &&
          (Math.abs(raw[0])>2.32 || Math.abs(raw[2])>2.32)) {
          const a=floor(unprojectFloor(before,FLOOR_Y,world.width));
          const b=floor(unprojectFloor(after,FLOOR_Y,world.width));
          if(!raised(a) && !raised(b) && gap(before,projectWorld(a,world.width))<=31 &&
            gap(after,projectWorld(b,world.width))<=31 && clearLine(a,b,world))return {...fault,stray:touch};
        }
        // A curve to a landing can cross several touches with no floor
        // below them. Keep the ink clock and route between the remaining
        // targets through connect(), just as for an interpolated gap.
        if(i>0 && i<points.length-1 && landings.at(-1))continue;
        return fault;
      }
      // A projected obstacle edge is a fallback. Avoid following the
      // staircase of floor-search cells when the finger is on a cabinet.
      if(last && i!==points.length-1 && gap(last.screen,screen)<(at===raw ? .5 : 12)) continue;
      targets.push({ at, screen, drawn:drawn[i], join:joins.has(p) });
    }
  }
  targets=sections.concat(simplifyFloor(targets,world));
  // A tap on a narrow seat chooses the chair. Floor samples projected
  // behind its backrest can otherwise send the cat out and back first.
  const seat=targets.at(-1);
  if(seatTap && seat?.id && !raised(start) && gap(line[0],projectWorld(start,world.width))<5 &&
    world.objects.some(o=>o.instanceId===seat.id && o.modelId==='chairShell') &&
    targets.every(p=>!p.id || p.id===seat.id)) {
    targets=[seat];
  }
  // A short stroke between two silhouettes marks a direct transfer.
  // Don't interpret the few pixels of wall behind them as a floor detour.
  for (let i=0; i<targets.length-2; i++) {
    const a=targets[i];
    if (!a.id || targets[i+1].id) continue;
    const j=targets.findIndex((b,k)=>k>i && !!b.id);
    if (j<0 || targets[j].id===a.id) continue;
    const b=targets[j], length=gap(a.screen,b.screen);
    if (length>130 || !links.some(l=>l.leg.supportId===b.id && raised(l.from) && raised(l.to))) continue;
    if (targets.slice(i+1,j).every(p=>!passes.some(pass=>pass.from===p.at) && gap(a.screen,p.screen)+gap(p.screen,b.screen)<length+23))
      targets.splice(i+1,j-i-1);
  }
  // The return arrow marks a real floor point, even when a nearby
  // ottoman overlaps it on screen. Preserve intentional detours.
  if (raised(start) && gap(end,home)<22) {
    const origin = projectWorld(start,world.width);
    const direct = gap(origin,end);
    if (line.every(p=>gap(origin,p)+gap(p,end)<direct+7)) targets.length = 0;
    targets.push({at:world.home,screen:home,drawn:inked});
    snapped = true;
  }
  // A new endpoint changes which corners survive simplification. Leave
  // enough room for those extra targets on the next pass.
  if (targets.length > 128) return {cut:targets[111].drawn!,fault:targets[128].screen};
  if (!targets.length) return fail;
  if (!snapped && gap(end,targets.at(-1)!.screen)>35) return {cut:targets.at(-1)!.drawn!,fault:end};
  const raw: CatMotionLeg[] = [];
  let at = start;
  for (const original of targets) {
    let target=original;
    // A very steep drop can clear the root and still scrape the shelf
    // with the trailing feet. At lift-off, show the nearest safe floor
    // point within a fingertip of the intended finish. Never add a
    // backwards step to reach a point underneath the lip.
    if(!target.id && raised(at) && !raised(target.at) && target.at!==world.home) {
      const shelf=prepared.boards.find(({pad})=>pathLength([pad.at,at])<1e-6);
      if(shelf) {
        const {axis,board}=shelf,limit=board.max[axis]+1.68*world.catScale;
        const delta=limit-target.at[axis];
        if(delta>0 && delta<.82*world.catScale && original===targets.at(-1)) {
          const foot:Vec3=[...target.at];
          foot[axis]=limit;
          if(clearLine(target.at,foot,world) && wallDescent(at,foot,world,axis))
            target={...original,at:foot,screen:projectWorld(foot,world.width)};
        }
      }
    }
    const entry=passes.some(pass=>pass.from===target.at);
    if (pathLength([at, target.at]) < (entry ? 1e-6 : .015)) {
      if(entry)at=target.at;
      continue;
    }
    const route = connect(at,target);
    if (pathLength([route.path.at(-1)!,target.at]) > .01) {
      // The visible face of a cabinet can project onto an isolated pocket
      // of floor. Skip only that intermediate sample on the way to a top.
      if (!entry && !target.id && targets.at(-1)?.id) continue;
      return {cut:target.drawn!-1e-5,fault:target.screen};
    }
    const legs = route.legs ?? [{kind:'walk' as const, path:route.path, duration:0}];
    // While crossing a wall, the first free floor cell can still sit
    // beneath the board. A graph detour over the previous furniture
    // would undo the child's last jump. Keep the confirmed landing
    // until the stroke reaches a safe direct drop or another drawn pad.
    if(!target.id && raised(at) && !raised(target.at) &&
      legs.some(l=>l.kind==='hop' && raised(l.path.at(-1)!)) &&
      !targets.slice(targets.indexOf(original)+1).some(t=>t.id)) {
      // On a fresh stroke the cat already occupies the board and there
      // is no incoming leg to trim to. The home arrow requests a return.
      const support=raw.length ? raw.at(-1)!.supportId : tops.find(p=>pathLength([p.at,start])<1e-6)?.id;
      if(support && world.objects.some(o=>o.instanceId===support && o.wallAxis!==undefined)) {
        if(!raw.length && target.at!==world.home)return fail;
        const lastPad=targets.findLast(t=>t.id===support);
        if(lastPad?.drawn!==undefined)return {cut:lastPad.drawn,fault:target.screen};
      }
    }
    for (const leg of legs) {
      const last = raw.at(-1);
      if (leg.kind === 'walk' && !leg.animation && last?.kind === 'walk' && !last.animation && last.supportId === leg.supportId) {
        last.path.push(...leg.path.slice(1));
      } else {
        const turn = leg.turnDuration ?? 0;
        const next={ ...leg, path: [...leg.path], duration: leg.duration-turn };
        next.turnDuration=undefined;
        if(leg.animation==='crawl' && passes.some(p=>p.leg===leg) && last && last.path.length>=2) {
          const a=last.path.at(-2)!, b=leg.path[0], c=leg.path[1];
          const diff=Math.atan2(c[0]-b[0],c[2]-b[2])-Math.atan2(b[0]-a[0],b[2]-a[2]);
          const angle=Math.abs(Math.atan2(Math.sin(diff),Math.cos(diff)));
          if(angle>.12) {
            next.turnDuration=catTurnDuration(angle);
            next.duration+=next.turnDuration;
          }
        }
        raw.push(next);
      }
    }
    at = target.at;
  }
  if (!raw.length) return fail;
  // The same cushion can cover both a landing and a patch of floor in
  // projection. A sampled edge can then send the graph out and back to
  // the identical pad. Remove only short retraces between jumps. Keep a
  // real excursion if the finger went to the projected turnaround.
  for(let i=1;i<raw.length-1;i++) {
    const walk=raw[i],up=raw[i-1],down=raw[i+1];
    if(walk.kind!=='walk' || walk.animation || up.kind!=='hop' || down.kind!=='hop' ||
      pathLength(walk.path)>2*world.catScale)continue;
    const seat=walk.supportId ?? up.supportId;
    if(!seat || !world.objects.some(o=>o.instanceId===seat && o.seat))continue;
    const origin=walk.path[0];
    if(pathLength([origin,walk.path.at(-1)!])>.0001)continue;
    const turn=walk.path.reduce((a,b)=>pathLength([origin,a])>pathLength([origin,b]) ? a : b);
    const screen=projectWorld(turn,world.width);
    if(line.some((p,j)=>{
      if(gap(p,screen)>=5)return false;
      const a=line[j-1],b=line[j+1];
      return !a || !b || p.strokeStart || (p.x-a.x)*(b.x-p.x)+(p.y-a.y)*(b.y-p.y)<0;
    }))continue;
    const retrace=up.animation==='jumpOff' && down.animation==='jumpOn' &&
      up.supportId===down.supportId && pathLength([up.path[0],down.path.at(-1)!])<.0001;
    if(retrace) {
      raw.splice(i-1,3);
      i=Math.max(0,i-3);
    } else {
      raw.splice(i,1);
      i--;
    }
  }
  if(!raw.length)return fail;
  // A reversal has no forward tangent. Brake at the last pad and give
  // the return its own acceleration ramp, even on a continuous stroke.
  const segments = raw.flatMap((leg,index) => {
    if (leg.kind !== 'walk' || leg.animation) {
      return [leg];
    }
    // A landing graph can put the takeoff just behind the last touch.
    // Remove that tiny hook only if the direct approach remains clear.
    if(!leg.supportId && raw[index+1]?.kind==='hop') {
      const end=leg.path.at(-1)!;
      while(leg.path.length>2 && gap(projectWorld(leg.path.at(-2)!,world.width),projectWorld(end,world.width))<5
        && clearLine(leg.path.at(-3)!,end,world)) {
        leg.path.splice(-2,1);
      }
    }
    const parts: CatMotionLeg[] = [];
    let start = 0;
    for (let i=1; i<leg.path.length; i++) {
      const a=leg.path[i-1], b=leg.path[i], c=leg.path[i+1];
      if (c) {
        const dot=(b[0]-a[0])*(c[0]-b[0])+(b[2]-a[2])*(c[2]-b[2]);
        const length=Math.hypot(b[0]-a[0],b[2]-a[2])*Math.hypot(c[0]-b[0],c[2]-b[2]);
        const agile=fast && !leg.supportId && isFree(b,{...world,radius:world.radius+.16*world.catScale});
        if(dot>=(agile?-.72:-.42)*length)continue;
      }
      const path=leg.path.slice(start,i+1);
      // Stay within the width of the ink. Check the entire rounded arc
      // against floor collisions or the top of the original support.
      const clear=leg.supportId ? catTopWalkClear : clearLine;
      const radius=Math.min(.38*world.catScale, .076*361/world.width);
      const rounded=roundCatPath(path,radius,(p,q)=>clear(p,q,world));
      parts.push({...leg,trailLength:pathLength(rounded),path:rounded});
      start = i;
    }
    return parts;
  });
  const roomy = { ...world, radius:world.radius+.16*world.catScale };
  const legs = paceCatLegs(segments, world.catScale, 'toyPlay', false, p=>isFree(p,roomy), fast ? 'run' : 'walk', fast);
  // Use the brisk crawl in either direction when the adjoining jump
  // is aligned. A deliberate walk keeps the slower crawl.
  if(fast)for(const [i,leg] of legs.entries()) {
    if(leg.animation!=='crawl')continue;
    // A clear tunnel admits a low scurry even without an aligned jump.
    // Keep a supported turn and never accelerate the walk setting.
    const length=pathLength(leg.path);
    leg.duration=(leg.turnDuration??0)+length/(2.95*world.catScale);
    if(leg.turnDuration)continue;
    const [start,end]=leg.path;
    const next=legs[i+1],prev=legs[i-1];
    const hop=next?.kind==='hop' ? next : prev?.kind==='hop' ? prev : undefined;
    if(!hop)continue;
    const [a,b]=hop.path;
    const dot=(b[0]-a[0])*(end[0]-start[0])+(b[2]-a[2])*(end[2]-start[2]);
    if(dot<.995*length*Math.hypot(b[0]-a[0],b[2]-a[2]))continue;
    leg.duration=length/(4.12*world.catScale);
    leg.ramp=.095;
    leg.path=[start,[.35*start[0]+.65*end[0],start[1],.35*start[2]+.65*end[2]],end];
    leg.paces=[1.10,1,.65];
  }
  if (fast) paceFurnitureSteps(legs, world.catScale);
  // Fix both ends of each supported stride before deriving the incoming
  // and outgoing headings. An offset catch also changes the previous aim.
  if(fast)for(let i=1;i<legs.length;i++)stepAcrossLanding(legs[i-1],legs[i],world);
  for (let i=1; i<legs.length; i++) {
    const prior = legs[i-1], leg = legs[i];
    if(fast && runningTakeoff(prior,leg,world,i===1 ? points : undefined))continue;
    if (prior.path.length < 2 || leg.path.length < 2 || leg.kind === 'walk' && leg.animation) continue;
    const a = prior.path.at(-2)!, b = prior.path.at(-1)!, c = leg.path[1];
    const launch=prior.stepTo??b;
    const diff = Math.atan2(c[0]-launch[0], c[2]-launch[2])-Math.atan2(b[0]-a[0], b[2]-a[2]);
    const angle = Math.abs(Math.atan2(Math.sin(diff), Math.cos(diff)));
    if(prior.animation==='crawl' && leg.kind==='hop' && angle<.1)continue;
    // A linked landing takes one diagonal step per pair at most.
    // For a reversal use the ordinary multi-step pivot below.
    if(prior.kind==='hop' && leg.kind==='hop' && prior.flightSeconds && leg.flightSeconds &&
      (prior.animation===leg.animation || prior.animation==='jumpOn' && leg.animation==='jumpOff' && !leg.supportId) && !leg.landingWalk &&
      angle<=Math.PI/2+airAlignment && !prior.landingWalk && !prior.runningPush) {
      const advance=Math.min(angle,airAlignment);
      const sign=Math.sign(Math.sin(diff));
      prior.landingHeading=Math.atan2(b[0]-a[0],b[2]-a[2])+sign*advance;
      prior.landingTurn=sign*(angle-advance);
      if(fast && (prior.animation==='jumpOn' || prior.animation==='jumpOff') && prior.launch && leg.launch && prior.flightSeconds>.36 && leg.flightSeconds>.36) {
        const high=c[1]-b[1]>2.1*world.catScale;
        prior.gatherSeconds??=prior.launch.pushSeconds;
        prior.duration=(prior.turnDuration??0)+prior.gatherSeconds+prior.flightSeconds+(high ? .134 : .098);
        leg.gatherSeconds=leg.launch.pushSeconds+(high ? .06 : 0);
        // Keep the last landing soft. If another jump follows, the
        // next iteration turns the recovery into a supported rebound.
        leg.duration=leg.gatherSeconds+leg.flightSeconds+.214;
      }
      if(prior.landingTurn) {
        const gather=catMotionSample([prior],0).takeoffTime;
        // Both hind pads land in the push stance on the bookcase. The
        // shorter wrist swings allow a 3 rig unit/s supported stride.
        const bookcase=prior.bookcaseStep;
        const rate=bookcase && Math.abs(prior.landingTurn)>.85 ? 3 : 2.4;
        const crossing=prior.stepTo ? pathLength([b,prior.stepTo])/(rate*world.catScale) : 0;
        if(fast && !prior.stepTo && leg.gatherSeconds && leg.animation==='jumpOff' && prior.animation==='jumpOn')
          prior.pairedCatch=true;
        const recovery=Math.max(crossing,pivotRecovery(prior,Math.abs(prior.landingTurn)));
        const minimum=(prior.turnDuration??0)+gather+prior.flightSeconds+recovery;
        if(minimum>prior.duration) {
          prior.gatherSeconds=gather;
          prior.duration=minimum;
        }
      }
      continue;
    }
    // A small launch alignment fits into the last approaching stride.
    // A real reversal or a very short run-up still needs planted feet.
    const sideApproach=prior.trailLength && !prior.supportId && leg.animation==='jumpOn' &&
      world.objects.some(o=>o.instanceId===leg.supportId && o.modelId==='chairShell');
    if(leg.kind==='hop' && prior.trailLength && angle<(sideApproach ? 1.35 : .52)
      && prior.duration-(prior.turnDuration??0)>.56+Math.max(0,angle-.52)*.3) {
      prior.exitHeading=Math.atan2(c[0]-b[0],c[2]-b[2]);
      if(angle>.52)prior.exitTurnTime=.4+(angle-.52)*.3;
      const entry=legs[i-2];
      if(prior.supportId && entry?.runningPush && entry.landingWalk && entry.landingTurn &&
        entry.landingHeading!==undefined && entry.flightSeconds && leg.gatherSeconds && leg.animation==='jumpOn' &&
        prior.duration<1.1 && Math.hypot(prior.path[0][0]-b[0],prior.path[0][2]-b[2])>.995*prior.trailLength) {
        const recovery=entry.duration-entry.flightSeconds;
        const delta=prior.exitHeading-entry.landingHeading;
        const turn=Math.atan2(Math.sin(delta),Math.cos(delta));
        // One supported stride. Leave time for the shared turn (peak
        // derivative 1.59), followed by the full hindlimb push.
        const duration=Math.max(.42,prior.trailLength/(3.75*world.catScale),1.59*Math.abs(turn)/4.74-recovery);
        prior.bridgeRecovery=recovery;
        prior.duration=duration;
        prior.paces=undefined;
        entry.landingTurn=turn*tableTurnProgress(recovery/(recovery+duration));
      }
      continue;
    }
    // At a sharp side entry the body can already bank toward the seat
    // on approach. Only the residual turn needs a supported pivot.
    let remainingTurn=angle;
    if(sideApproach && angle>=1.35 && angle<2.35 && prior.duration-(prior.turnDuration??0)>.9) {
      const lead=Math.min(1.05,angle-.5);
      prior.exitHeading=Math.atan2(b[0]-a[0],b[2]-a[2])+Math.sign(Math.sin(diff))*lead;
      prior.exitTurnTime=.6;
      remainingTurn-=lead;
    }
    const transfer=fast && prior.runningPush && leg.trailLength && legs[i+1]?.kind==='hop' && angle<1.8;
    // Split a running tabletop entry between the flight, contact and
    // the first supported stride. Never borrow time from the launch.
    if(transfer && prior.landingWalk && prior.flightSeconds && angle>Math.PI/4 &&
      world.objects.some(o=>o.instanceId===leg.supportId && o.modelId==='livingLowTable')) {
      const recovery=prior.duration-prior.flightSeconds;
      const supported=Math.min(angle-airAlignment,landingTurnCapacity(recovery,impactSpeed(prior)));
      if(supported>0 && angle-airAlignment-supported<=Math.PI/4) {
        const sign=Math.sign(Math.sin(diff));
        prior.landingHeading=Math.atan2(b[0]-a[0],b[2]-a[2])+sign*airAlignment;
        prior.landingTurn=sign*supported;
        // The supported stride inherits momentum from the catch. It
        // needs a braking ramp before the next jump, but no cold start.
        if(leg.ramp && leg.duration>.72 && leg.duration<1.1 &&
          Math.hypot(leg.path.at(-1)![0]-b[0],leg.path.at(-1)![2]-b[2])>.995*leg.trailLength!) {
          leg.duration-=Math.min(leg.ramp*1.35,leg.duration-.60);
          // The last stride loads the haunches. Only the actual thrust
          // remains at the edge, with the original flight and recovery.
          const next=legs[i+1];
          if(next.launch && next.flightSeconds && next.animation==='jumpOn' &&
            !next.landingWalk && !next.turnDuration && next.path[1][1]-next.path[0][1]>1.55*world.catScale) {
            const gather=catMotionSample([next],0).takeoffTime;
            if(gather>next.launch.pushSeconds) {
              next.gatherSeconds=next.launch.pushSeconds;
              next.duration+=next.gatherSeconds-gather;
            }
          }
        }
        continue;
      }
    }
    if (angle <= (leg.kind === 'hop' ? .01 : Math.PI/4)) continue;
    // Once the head and shoulders have led on landing, the diagonals can
    // step through the turn sooner. Keep peak body yaw below 4.8 rad/s.
    leg.turnDuration = transfer ? Math.max(angle/(.8*.88*4.7),.83*catTurnDuration(angle)) : catTurnDuration(remainingTurn);
    leg.duration += leg.turnDuration;
    // A running cat can start turning once all four feet have landed.
    // Keep the full recovery for a reversal or a precarious landing.
    if (prior.landingWalk && !transfer) {
      prior.landingWalk = false;
      const pivot=prior.turnDuration??0;
      prior.duration = (prior.duration-pivot+(prior.runningPush??0))/CAT_LANDING_WALK_PHASE-(prior.runningPush??0)+pivot;
    }
  }
  if(fast)for(let i=1;i<legs.length;i++)crawlTakeoff(legs[i-1],legs[i],world);
  if(fast)finalFloorStride(legs.at(-1),world);
  const path = legs.flatMap((leg,i) => leg.path.slice(i ? 1 : 0).concat(leg.stepTo ? [leg.stepTo] : []));
  const duration = legs.reduce((time,leg)=>time+leg.duration,0);
  if (!Number.isFinite(duration) || duration <= 0) return fail;
  if (duration > 100) return {cut:inked*95/duration,fault:end};
  const native = { path, legs, duration, gait: fast ? 'run' as const : 'walk' as const, distance:pathLength(path), jump:false, awaitCompletion:true };
  beats.push({ stop:0, target:'drawn', mood:'idle', animation:'walk', position:projectWorld(at,world.width),
    native, durationMs:duration*1000, moveMs:duration*1000 });
  return { beats, blocked:undefined, fault:undefined, preview:previewInk(legs,world.width), jumps:legs.filter(l=>l.kind==='hop').length };
}

// Use ordinary acceleration and corner limits on long tabletops. A short
// bridge between jumps fits one brisk stride with overlapping support.
export function paceFurnitureSteps(legs: CatMotionLeg[], scale: number) {
  for (const [i, leg] of legs.entries()) {
    if (!leg.supportId || leg.kind !== 'walk' || leg.animation) continue;
    const length = pathLength(leg.path) / scale;
    if (length > 2) {
      const short = length < 3 && legs[i-1]?.kind === 'hop' && legs[i+1]?.kind === 'hop';
      const timing = catWalkTiming(leg.path, scale, short ? 'trot' : 'run', undefined, false, short);
      Object.assign(leg, timing, { trailLength: length * scale });
    } else if (length > 1.3 && legs[i-1]?.kind === 'hop' && legs[i+1]?.kind === 'hop') {
      Object.assign(leg, catWalkTiming(leg.path, scale, 'trot', undefined, false, true), { gait: 'walk' });
    }
  }
}

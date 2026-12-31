import type { CatDecorationId } from '@/constants/cat-decorations';
import { getDecorationDefaultPlacementScale } from '@/constants/decoration-variants';
import type { PetProfile, PlacedDecoration } from '@/types/game';
import { createDefaultGameSave } from '@/utils/game-storage';
import type { CatMotionLeg } from '@/utils/native-cat-locomotion';
import { pathLength } from '@/utils/native-room-navigation';
import { clearLine, isFree } from '@/utils/native-room-collisions';
import { catScreenPoint, type Vec3, FLOOR_Y, NATIVE_MODEL_CATALOG, projectWorld, unprojectFloor, type NativeRoomWorld } from '@/utils/native-room-geometry';
import { hasRoomItemSupport, nativeObjectPlacementOffset } from '@/utils/native-room-physics';
import { trailProps } from '@/utils/native-trail-knock';
import { createRoomPlacementResolver } from '@/utils/room-item-placement';
import { drawTrail, trailMap, type Ink } from '@/utils/cat-trail/drawn-trail';
import { playOptions } from '@/scripts/native/apartment-play/room';

const low = ['livingLowTable','livingPouf','tablePoppy','japaneseTable','tableBlue','tablePink','bedroomOakStool'] as const;
const tall = ['shelfWood','shelfBlue','shelfGreen','bedroomCitrusDresser','shelfGrid','bedroomDresser'] as const;
const passage = ['kitchenDiningTable','deskCitrus','deskWoodA','livingTable','officeKitchenTable'] as const;
const seats = ['chairShell','chairCove','chairPebble','chairSling','sofaA','sofaPoppy','sofaLilac','sofaTanLeather'] as const;

// Look for a clear, aligned approach to a real landing. Project the intended
// stops back to ink, then check what the same planner used by the finger
// actually does. Silhouettes can overlap even on an unobstructed floor.
function exampleMotion(legs: readonly CatMotionLeg[]) {
  const turns=legs.reduce((sum,l)=>sum+(l.turnDuration??0),0);
  // Avoid a stop before a second jump and long detours around an edge.
  if(turns>.38 || legs.some(l=>l.animation==='sit' || l.kind==='hop' && l.duration>1.32 ||
    l.kind==='walk' && !l.animation && !!l.supportId && l.duration>.64 ||
    l.kind==='walk' && !l.animation && !l.supportId && !l.through && l.duration>1.35 ||
    l.kind==='walk' && !l.animation && pathLength(l.path)>1.08*pathLength([l.path[0],l.path.at(-1)!])))return;
  return {turns};
}

// Trace the camera ray through the projected chest. A valid floor route
// can be hidden behind a sofa, even though no paws touch it. Only filter
// generated approaches. A deliberate tunnel or finger stroke stays valid.
function obscuredApproach(legs: readonly CatMotionLeg[],world:NativeRoomWorld) {
  const approach=legs[0];
  if(approach.kind!=='walk' || approach.animation)return false;
  const [dx]=unprojectFloor(projectWorld([0,0,0],world.width),1,world.width);
  const hidden=approach.path.filter(([x,y,z])=>{
    const chest=y+.94*world.catScale;
    return world.objects.some(o=>(o.collisionBoxes?.length ? o.collisionBoxes : [o]).some(({min,max})=>{
      const enter=Math.max(0,min[0]-x,min[2]-z,(min[1]-chest)*dx);
      return enter<Math.min(max[0]-x,max[2]-z,(max[1]-chest)*dx);
    }));
  });
  return hidden.length>approach.path.length*.33;
}

function* example(world: NativeRoomWorld, finishLow:boolean) {
  const map=trailMap(world);
  const {markers,passes,links,pads}=map();
  yield;
  const screen=(p:Vec3)=>projectWorld(p,world.width);
  const distance=(a:Ink,b:Ink)=>Math.hypot(a.x-b.x,a.y-b.y);
  const candidates:{start:Vec3;points:Ink[];rank:number;drop?:boolean}[]=[];
  const span=(a:Vec3,b:Vec3)=>Math.hypot(b[0]-a[0],b[2]-a[2]);
  const samePad=(a:Vec3,b:Vec3)=>a===b || Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])<.001;
  const cosine=(a:Vec3,b:Vec3,c:Vec3)=>((b[0]-a[0])*(c[0]-b[0])+(b[2]-a[2])*(c[2]-b[2]))/
    Math.max(.001,span(a,b)*span(b,c));
  const hops=links.filter(l=>l.leg.kind==='hop' && l.to[1]>FLOOR_Y+.01);
  const drops=links.filter(l=>l.leg.animation==='jumpOff' && l.to[1]===FLOOR_Y && l.to[0]+l.to[2]>-.9);
  const first=hops.filter(l=>l.from[1]===FLOOR_Y);
  const next=hops.filter(l=>l.from[1]>FLOOR_Y+.01);
  for(const pass of passes)for(const m of markers) {
    if(m.id===pass.leg.supportId || cosine(pass.from,pass.to,m.at)<.1)continue;
    candidates.push({start:pass.from,points:[pass.from,pass.to,m.at].map(screen),rank:12});
  }
  for(const {from,to} of first) {
    if(from[0]+from[2]<-.3 || span(from,to)<.35)continue;
    const dx=(from[0]-to[0])/span(from,to),dz=(from[2]-to[2])/span(from,to);
    const run:Vec3=[to[0]+dx*7.7*world.catScale,FLOOR_Y,to[2]+dz*7.7*world.catScale];
    const sprint=to[1]-FLOOR_Y<=2.1*world.catScale && clearLine(run,from,world) && isFree(run,world);
    const exit=drops.find(l=>samePad(l.from,to) && cosine(from,to,l.to)>.5);
    if(exit && (finishLow || sprint)) {
      const start=sprint ? run : from;
      candidates.push({start,points:[start,to,exit.to].map(screen),drop:true,rank:finishLow ? 8+(sprint ? 1 : 0) : 4});
    }
    if(sprint)candidates.push({start:run,points:[run,to].map(screen),rank:1});
    for(const link of next) {
      if(link.from!==to && (Math.abs(link.from[1]-to[1])>.001 || span(link.from,to)>.001))continue;
      const aim=cosine(from,to,link.to);
      if(aim<-.15 || pads.get(to.join())?.id===pads.get(link.to.join())?.id)continue;
      const side=Math.abs(screen(from).x-screen(link.to).x)/100;
      const rank=aim+side+(link.leg.supportId==='shuffle-wall'?1:0);
      // A third landing makes a short series of bounds possible without
      // turning back towards the first support.
      const down=finishLow && drops.find(l=>samePad(l.from,link.to) && cosine(to,link.to,l.to)>.35);
      if(down) {
        const start=sprint ? run : from;
        candidates.push({start,points:[start,to,link.to,down.to].map(screen),drop:true,rank:rank+6});
      }
      const last=next.find(l=>samePad(l.from,link.to) && cosine(to,link.to,l.to)>.2 &&
        l.leg.supportId!==pads.get(to.join())?.id);
      if(last) {
        const start=sprint ? run : from;
        candidates.push({start,points:[start,to,link.to,last.to].map(screen),rank:rank+3+(sprint ? 2 : 0)});
      }
      if(sprint)candidates.push({start:run,points:[run,to,link.to].map(screen),rank:rank+3.5});
      candidates.push({start:from,points:[from,to,link.to].map(screen),rank});
    }
  }
  candidates.sort((a,b)=>b.rank-a.rank);
  const home=screen(world.home);
  const stops=markers.slice().sort((a,b)=>distance(a.screen,home)-distance(b.screen,home));
  // Some layouts need a different pad, an intermediate surface or a floor
  // stride. Let normal pathfinding solve these as a fallback.
  // Keep the search balanced. Several edges can share the same landing.
  const routes=candidates.slice(0,5);
  // Nearby pads often lead to the same obstacle. Reserve alternatives
  // for a different action when that landing is obscured in projection.
  const drop=candidates.find(c=>c.drop);
  if(drop && !routes.includes(drop))routes.push(drop);
  const approach=candidates.find(c=>c.points.length===2);
  if(approach && !routes.includes(approach))routes.push(approach);
  for(const [i,a] of stops.entries())for(const b of stops.slice(i+1))
    routes.push({start:world.home,points:[home,a.screen,b.screen],rank:0});
  let best, bestCost=Infinity;
  for(const {start,points} of routes.slice(0,10)) {
    yield;
    const plan=drawTrail(world,points,true,map,start);
    const travel=plan.beats[0]?.native,legs=travel?.legs;
    if(!travel || !legs || plan.trimmed || plan.blocked!==undefined || travel.duration>8 || !plan.jumps ||
      distance(screen(travel.path.at(-1)!),points.at(-1)!)>2)continue;
    const motion=exampleMotion(legs);
    if(!motion || obscuredApproach(legs,world))continue;
    const {turns}=motion;
    const crawl=legs.some(l=>l.animation==='crawl');
    const sprint=legs.some(l=>l.runningPush);
    const across=legs.some(l=>l.supportId==='shuffle-wall');
    if(plan.jumps===1 && !crawl && !sprint)continue;
    const supports=new Set(legs.filter(l=>l.kind==='hop' && l.path.at(-1)![1]>FLOOR_Y).map(l=>l.supportId));
    const cost=travel.duration+turns*4-(crawl ? 3 : 0)-(sprint ? 1 : 0)-(across ? 2 : 0)
      -Math.min(3,supports.size)*2.5-Math.min(3,plan.jumps)*.65;
    if(cost<bestCost) {best={start,points};bestCost=cost;}
    if(crawl || supports.size>1 || finishLow && travel.path.at(-1)![1]===FLOOR_Y)break;
  }
  return best;
}

// Local seed makes a recorded layout reproducible in the actor tests.
// Furniture keeps its shop scale. Nothing is written to the player's save.
export function* buildShuffle(seed:number) {
  let state=seed>>>0;
  const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  const pick=<T,>(values:readonly T[])=>values[Math.floor(random()*values.length)];
  const {pet}=createDefaultGameSave();
  const blank:PetProfile={...pet,roomId:'room36',wallId:undefined,floorId:undefined,
    homeRooms:{},roomLayerOrder:undefined,bedId:undefined,placedToys:[],placedDecorations:[]};
  // Favour a descent or an underpass in a subset of rooms. Keep a
  // confirmed alternative so a rare action cannot stall the button.
  let fallback;
  for(let attempt=0;attempt<24;attempt++) {
    if(fallback && attempt>=5)return fallback;
    yield;
    const side=pick([-1,1]);
    const roomPetOffset={x:side*(.14+.24*random()),y:.34+.05*random()};
    const ids:CatDecorationId[]=[pick(low),pick(tall),pick(seats),pick(passage)];
    if(random()<.55)ids.push(pick(['plantSmall','plantA','kitchenBarStoolOak','livingPouf'] as const));
    // Reserve a lane between a tall desk and a low landing in some layouts.
    // The usual passage and flight checks still decide if the cat fits.
    const lane=seed%5===0 && attempt<3;
    if(lane) {
      ids[3]=pick(['deskWoodA','deskCitrus'] as const);
      ids.length=4;
    }
    const pieces:PlacedDecoration[]=ids.map((decorationId,i)=>({
      instanceId:'shuffle-'+i,decorationId,scale:getDecorationDefaultPlacementScale(decorationId),
      rotationDegrees:pick(i===1 || i===2 ? [0,90] : [0,90,180,270]),offset:{x:0,y:0},
    }));
    if(lane)pieces[3].rotationDegrees=pick([90,270]);
    const models=playOptions({...blank,placedDecorations:pieces}).nativeWorld;
    const placedDecorations:PlacedDecoration[]=[];
    const layout={...blank,roomPetOffset,placedDecorations};
    // Keep an open approach at the camera side and leave room between
    // furniture for the cat. The editor checks actual rotated footprints.
    const slots=[[-1.11,-1.13],[1.16,-1.12],[-1.12,1.08],[1.12,1.11],[0,0]];
    const back=pick([[-1.28,-.45],[-.45,-1.28],[-1.15,-1.17]]);
    const laneZ=lane ? .94+random()*.32 : 0;
    const laneSlots=[[side*(1.02+laneZ*.1),laneZ],back,[1.22,-1.23],[-side*.91,laneZ]];
    const world0=playOptions(layout).nativeWorld;
    for(const [i,item] of pieces.entries()) {
      const model=models.objects.find(o=>o.instanceId===item.instanceId);
      if(!model)continue;
      for(let j=0;j<8;j++) {
        const slot=Math.floor(random()*slots.length);
        const [x,z]=lane ? laneSlots[i] : i===1 ? back : slots[slot];
        const spread=lane ? .13 : .36;
        if(!lane && i===1 && slots[slot][0]+slots[slot][1]>-.5)continue;
        const offset=nativeObjectPlacementOffset(models,model,[x+(2*random()-1)*spread,FLOOR_Y,z+(2*random()-1)*spread]);
        if(Math.max(Math.abs(offset.x),Math.abs(offset.y))>1)continue;
        const candidate={...item,offset};
        const world=playOptions({...layout,placedDecorations:[...placedDecorations,candidate]}).nativeWorld;
        const object=world.objects.find(o=>o.instanceId===item.instanceId);
        if(!object || object.supportId || !isFree(world0.home,world) || !createRoomPlacementResolver(world).canPlace(object,.00001))continue;
        placedDecorations.push(candidate);
        slots.splice(slot,1);
        break;
      }
      if(placedDecorations.length<=i && i<2)break;
      yield;
    }
    if(placedDecorations.length<3)continue;
    if(random()<.5) {
      const wallFlipped=random()<.5;
      const shelf:PlacedDecoration={instanceId:'shuffle-wall',decorationId:'kitchenModernShelfSage',
        scale:getDecorationDefaultPlacementScale('kitchenModernShelfSage'),wallFlipped,
        offset:{x:(wallFlipped?-1:1)*(.33+.32*random()),y:-.18-.13*random()}};
      const trial=playOptions({...layout,placedDecorations:[...placedDecorations,shelf]}).nativeWorld;
      const object=trial.objects.find(o=>o.instanceId===shelf.instanceId);
      if(object && createRoomPlacementResolver(trial).canPlace(object,.00001))placedDecorations.push(shelf);
    }
    let world=playOptions(layout).nativeWorld;
    // A small object has to fit on a real shelf and have a clear fall.
    // The path planner ignores it. Only a physical brush can tip it.
    const hostId=random()<.5?'shuffle-1':'shuffle-3';
    const host=world.objects.find(o=>o.instanceId===hostId);
    const top=host && NATIVE_MODEL_CATALOG[host.modelId].supportSurfaces?.at(-1);
    if(host && top) {
      const decorationId=pick(['japaneseVase','booksPile','japaneseCup'] as const);
      const prop:PlacedDecoration={instanceId:'shuffle-prop',decorationId,offset:{x:0,y:0},
        scale:getDecorationDefaultPlacementScale(decorationId)};
      const item=playOptions({...blank,placedDecorations:[prop]}).nativeWorld.objects[0];
      const y=top.max[1]+(.002-item.scale*NATIVE_MODEL_CATALOG[decorationId].min[1])/host.scale;
      prop.support={parentId:host.instanceId,heading:0,position:[
        top.min[0]+(.28+.44*random())*(top.max[0]-top.min[0]),y,(top.min[2]+top.max[2])/2]};
      const trial=playOptions({...layout,placedDecorations:[...placedDecorations,prop]}).nativeWorld;
      const object=trial.objects.find(o=>o.instanceId===prop.instanceId);
      if(object && object.supportId===host.instanceId && hasRoomItemSupport(object,trial.objects) &&
        createRoomPlacementResolver(trial).canPlace(object,.00001) && trailProps(trial.objects).has(prop.instanceId)) {
        placedDecorations.push(prop);
        world=trial;
      }
    }
    const resolver=createRoomPlacementResolver(world);
    if(!isFree(world0.home,world) || world.objects.some(o=>!resolver.canPlace(o,.00001)))continue;
    const route=yield* example(world,seed%3===0);
    if(!route)continue;
    const {start,points}=route;
    const {width,height,petSize}=playOptions(layout);
    const cat=catScreenPoint(start,world);
    layout.roomPetOffset={x:cat.x*2/(width-petSize),y:cat.y*2/(height-petSize)};
    const scene=playOptions(layout).nativeWorld;
    if(pathLength([start,scene.home])>.001 || !isFree(start,scene))continue;
    yield;
    const preparedMap=trailMap(scene);
    const confirmed=drawTrail(scene,points,true,preparedMap);
    const travel=confirmed.beats[0]?.native;
    if(!travel?.legs || confirmed.blocked!==undefined || confirmed.trimmed || !confirmed.jumps ||
      !exampleMotion(travel.legs))continue;
    const end=projectWorld(travel.path.at(-1)!,width),goal=points.at(-1)!;
    if(Math.hypot(end.x-goal.x,end.y-goal.y)>2)continue;
    const firstId=travel.legs.find(l=>l.supportId)?.supportId;
    const opening=scene.objects.find(o=>o.instanceId===firstId)?.modelId;
    const finish=travel.path.at(-1)!;
    const style=travel.legs.some(l=>l.animation==='crawl') ? 'crawl'
      : finish[1]===FLOOR_Y ? 'drop' : travel.legs.some(l=>l.supportId==='shuffle-wall') ? 'shelf'
      : confirmed.jumps>=2 ? 'chain' : 'run';
    const landing=travel.legs.find(l=>l.kind==='hop')!.path.at(-1)!;
    const sideOfRoom=Math.round(projectWorld(landing,width).x/(width*.24));
    const direction=Math.sign(end.x-points[0].x);
    const room={seed,pet:layout,points,opening,style,preparedMap,sideOfRoom,direction};
    if(style!=='crawl' && (lane || seed%3===0 && style!=='drop')) {
      fallback ??= room;
      continue;
    }
    return room;
  }
  return fallback;
}

// Synchronous entry for repeatable off-device tests.
export function shuffleRoom(seed:number) {
  const jobs=buildShuffle(seed);
  let result=jobs.next();
  while(!result.done)result=jobs.next();
  return result.value;
}

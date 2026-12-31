import { shellLandingClear } from '@/utils/cat-trail/climb';
import { trailMap } from '@/utils/cat-trail/drawn-trail';
import { trailLandings } from '@/utils/cat-trail/ledge';
import { FLOOR_Y, projectWorld, type NativeRoomWorld, type Vec3 } from '@/utils/native-room-geometry';
import { pathLength } from '@/utils/native-room-navigation';

// Approach a table, turn on its top, then cross to the nearest shelf
// landing. The example is independent of anything placed on the furniture.
export function demoStroke(scene:NativeRoomWorld, map=trailMap(scene)) {
  if(scene.objects.some(o=>o.instanceId==='run-tunnel')) {
    const {passes,world}=map();
    const pass=passes.find(p=>p.leg.supportId==='run-tunnel' && p.dz<-.99);
    if(!pass)return [];
    const sequence=[world.home,pass.from,pass.to];
    for(const id of ['run-table','run-bookcase','run-ledge','run-finish']) {
      const o=world.objects.find(o=>o.instanceId===id);
      const pad=o && trailLandings(o,world)[0];
      if(!pad)return [];
      sequence.push(pad);
    }
    return sequence.map(p=>projectWorld(p,world.width));
  }
  const chair=scene.objects.find(o=>o.instanceId==='seat-demo');
  if(chair) {
    const seat=trailLandings(chair,map().world).find(p=>shellLandingClear(chair,p,scene.catScale));
    return seat ? [scene.home,seat].map(p=>projectWorld(p,scene.width)) : [];
  }
  if(scene.objects.some(o=>o.instanceId==='passage-demo')) {
    const pass=map().passes.filter(p=>p.leg.supportId==='passage-demo')
      .sort((a,b)=>pathLength([scene.home,a.from])-pathLength([scene.home,b.from]))[0];
    if(!pass)return [];
    const exit:Vec3=[pass.to[0]+pass.dx*.25,FLOOR_Y,pass.to[2]+pass.dz*.25];
    return [scene.home,pass.from,pass.to,exit].map(p=>projectWorld(p,scene.width));
  }
  const table=scene.objects.find(o=>o.instanceId==='play-table');
  const shelf=scene.objects.find(o=>o.instanceId==='demo-shelf');
  if(!table || !shelf)return [];
  const {world}=map();
  const tops=trailLandings(table,world);
  const ledges=trailLandings(shelf,world);
  if(!tops.length || !ledges.length)return [];
  const nearest=(points:Vec3[],to:Vec3)=>points.reduce((a,b)=>
    pathLength([a,to])<pathLength([b,to]) ? a : b);
  const from=nearest(tops,shelf.position),to=nearest(ledges,from);
  const entry=nearest(tops,scene.home);
  const approach:Vec3=[(scene.home[0]+entry[0])/2,FLOOR_Y,scene.home[2]*.265];
  return [scene.home,approach,entry,from,to].map(p=>projectWorld(p,scene.width));
}

import { apartmentTestRoom, apartmentTestWorlds } from './apartment-test-worlds.mjs';
/** Replay a sofa → bookcase gesture with the apartment renderer's rig and room offsets. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createGameLoader } from './game-loader.mjs';
import { actorBones, drawCat, enableActorCrossfade, idle, openSkin, render, resetCatActor, walking } from './check-cat-turning.mjs';
import { skinVertices } from './cat-skin-vertices.mjs';

const load = createGameLoader();
const { WALL_PLACEMENT_MIN, WALL_PLACEMENT_MAX } = load('@/constants/room-geometry');
const { roomObjectScale } = load('@/constants/room-scale');
const { apartmentObjects, apartmentOffset, visibleHome } = load('@/utils/apartment-world');
const { buildNativeRoomWorld, FLOOR_Y } = load('@/utils/native-room-world');
const { NATIVE_MODEL_CATALOG: catalog } = load('@/utils/native-room-geometry');
const { apartmentTrail, trailLens } = load('@/utils/cat-trail/apartment-trail');
const { moveRoomSupportGroup, transformRoomObject } = load('@/utils/room-support');
const { catLandingPoints } = load('@/utils/native-cat-shortcuts');
const { advanceTrailProp, reachableFalls, trailKnockPose, trailProps } = load('@/utils/native-trail-knock');

const width = 360, height = 453, frame = { width, height, sizeScale: roomObjectScale(width) };
const rooms = apartmentTestWorlds(load, frame);
const base = rooms.livingRoom, offset = apartmentOffset('livingRoom');
const [shelf, lamp, sofa] = ['shelfWood','lampTableCeramic','sofaBlueClassic'].map(id => base.objects.find(o => o.modelId === id));
assert.equal(lamp.supportId, shelf.instanceId);
const { armReach, householdFloor, pickupArea, reachStance } = load('@/utils/household');
const { furnishing } = load('@/utils/household-routine');
const { residentsAt } = load('@/utils/native-cat-traffic');
const reader = furnishing(householdFloor(apartmentObjects(rooms, 'livingRoom').objects)).homes.Book.goal;

// Free space between the desk, chair and dresser is disconnected from
// the walkable floor. Keep the two open directions even in a remote room.
{
  const { createPackLayout } = load('@/utils/room-pack');
  const kidsRoom = visibleHome(buildNativeRoomWorld(apartmentTestRoom(load, frame, 'kidsRoom',
    id => createPackLayout('suiteCitrusKids', frame, id))));
  for (const origin of ['livingRoom', 'kidsRoom']) {
    const layout = apartmentObjects({ ...rooms, kidsRoom }, origin).objects;
    const floor = householdFloor(layout);
    const objects = layout.filter(o => o.apartmentTarget?.room === 'kidsRoom');
    const key = objects.find(o => o.modelId === 'lampTableCeramic').instanceId;
    const plans = trailProps(objects, apartmentOffset('kidsRoom'));
    const plan = plans.get(key);
    const retained = reachableFalls(plans, pickupArea(floor)).get(key);
    assert.equal(plan.exits.length, 3);
    assert.equal(retained.exits.length, 2);
    for (const exit of plan.exits) {
      for (const shift of [0, -exit.give[0], exit.give[1]]) {
        const { position } = trailKnockPose(plan, { exit, shift, slide: 0, flight: exit.flight, time: 2, settled: true });
        const stance = reachStance(floor, reader, position, [], .18 * plan.scale, armReach('alex', position[1]));
        assert.equal(retained.exits.includes(exit), !!stance && !stance.short, 'fall must allow pickup from the apartment');
      }
    }
    assert.equal(reachableFalls(plans, () => false).size, 0);
  }
  console.log('Verified local and remote lamp exits against actual pickup routes in the Citrus bedroom.');
}

// Read the actual independent lamp meshes, including each node's local
// translation and scale. Do not use the contact solver's ring dimensions.
const file = fs.readFileSync('assets/3d/native/lampTableCeramic.glb'), len = file.readUInt32LE(12);
const glb = JSON.parse(file.subarray(20,20+len));
const mesh = glb.nodes.filter(n => n.mesh !== undefined).flatMap(node => {
  assert.ok(!node.rotation && !node.matrix);
  return glb.meshes[node.mesh].primitives.flatMap(({attributes}) => {
    const a = glb.accessors[attributes.POSITION], v = glb.bufferViews[a.bufferView];
    const start = 28+len+(v.byteOffset ?? 0)+(a.byteOffset ?? 0);
    return Array.from({length:a.count}, (_, i) => ({
      name:node.name, xyz:[0,1,2].map(k => file.readFloatLE(start+i*(v.byteStride ?? 12)+4*k)
        * (node.scale?.[k] ?? 1)+(node.translation?.[k] ?? 0)),
    }));
  });
});
const skin = skinVertices('orange');

// Outline of each exported lamp part, from its own vertices, as a closed
// solid of revolution. Signed distance is negative inside the lamp.
const outlines = [...new Set(mesh.map(p => p.name))].map(name => {
  const points = mesh.filter(p => p.name === name).map(p => p.xyz);
  const heights = [...new Set(points.map(p => +p[1].toFixed(5)))].sort((a,b) => a-b);
  const rings = heights.map(y => [Math.max(...points.filter(p => Math.abs(p[1]-y)<2e-5).map(([x,,z]) => Math.hypot(x,z))),y]);
  return [[0,heights[0]],...rings,[0,heights.at(-1)]];
});
function outlineDistance(line,r,h) {
  let distance = Infinity, inside = false;
  for (let i=0,j=line.length-1; i<line.length; j=i++) {
    const ax = line[i][0], ay = line[i][1], bx = line[j][0], by = line[j][1], x = bx-ax, y = by-ay;
    if (ax || bx) {
      const t = Math.max(0,Math.min(1,((r-ax)*x+(h-ay)*y)/(x*x+y*y)));
      distance = Math.min(distance,Math.hypot(r-ax-x*t,h-ay-y*t));
    }
    if ((ay>h)!==(by>h) && r<x*(h-ay)/y+ax) inside = !inside;
  }
  return inside ? -distance : distance;
}
// The displayed cat against the displayed lamp, wherever it has moved.
function lampGap(object, plan, fall, bones=actorBones()) {
  const {position:[px,py,pz],angle,axis:[a,,b]} = fall ? trailKnockPose(plan,fall) : {position:plan.center,angle:0,axis:[1,0,0]};
  const c = Math.cos(angle), s = Math.sin(angle);
  let gap = Infinity;
  skin(bones, (X,Y,Z,name) => {
    const x = X-px, y = Y-py, z = Z-pz;
    if (name.includes('Whisker') || Math.hypot(x,y,z)>.5) return;
    const d = (a*x+b*z)*(1-c);
    const h = (y*c-(b*x-a*z)*s+plan.halfY)/object.scale;
    const r = Math.hypot(x*c+b*y*s+a*d,z*c-a*y*s+b*d)/object.scale;
    // The lamp ends at radius .312 and height .815. Farther skin is clear.
    if (r>.6 || h<-.3 || h>1.1) return;
    for (const line of outlines) gap = Math.min(gap,outlineDistance(line,r,h)*object.scale);
  });
  return gap;
}

// The outermost exported vertices at each height, once each. The rest of the
// mesh lies inside this shell in every pose.
const widest = new Map(), shell = [];
for (const p of mesh) {
  const key = p.name+p.xyz[1].toFixed(5), r = Math.hypot(p.xyz[0],p.xyz[2]);
  if (r > (widest.get(key) ?? -1)) widest.set(key,r);
}
const kept = new Set();
for (const p of mesh) {
  const id = p.name+p.xyz.map(v => v.toFixed(5));
  if (kept.has(id) || Math.hypot(p.xyz[0],p.xyz[2]) < widest.get(p.name+p.xyz[1].toFixed(5))-2e-5) continue;
  kept.add(id);
  shell.push(p);
}

// The reader in recording 323 was between the shelf and the lamp's
// preferred resting place. Test the fall in apartment coordinates, not
// just the last pose. The alternate path must also clear the cat.
function checkReader(object, plan, fall, occupant) {
  const c = Math.cos(object.heading), s = Math.sin(object.heading);
  let gap = Infinity;
  for (let i=0; i<=80; i++) {
    const time = i/80*(fall.slide + 1.6*fall.flight);
    const {position, angle, axis:[a,,b]} = trailKnockPose(plan,{...fall,time});
    const sin=Math.sin(angle), cos=Math.cos(angle);
    for (const {xyz:[u,v,w]} of shell) {
      const x=(u*c+w*s)*object.scale, y=v*object.scale-plan.halfY, z=(w*c-u*s)*object.scale;
      const d=(a*x+b*z)*(1-cos);
      const X=position[0]+x*cos-b*y*sin+a*d, Z=position[2]+z*cos+a*y*sin+b*d;
      gap=Math.min(gap,Math.hypot(X-occupant[0],Z-occupant[2]));
    }
  }
  assert.ok(gap>=.24,'lamp crosses the reader at the bookcase, minimum distance to body axis '+gap);
  return gap;
}

// Rotate the exported vertices about the same world axis as the renderer.
// Check every allowed exit, including those not selected by this gesture,
// for an upright slide and for the strongest lean and sideways push.
function checkExits(object, plan, objects) {
  const c = Math.cos(object.heading), s = Math.sin(object.heading);
  const local = shell.map(({xyz:[x,y,z]}) => [(x*c+z*s)*object.scale, y*object.scale-plan.halfY, (z*c-x*s)*object.scale]);
  const owner = objects.find(o => o.instanceId === object.supportId), bounds = catalog[owner.modelId];
  const oc = Math.cos(owner.heading), os = Math.sin(owner.heading);
  const board = object.min[1], radius = .001+Math.max(...local.map(p => Math.hypot(...p)));
  const near = objects.filter(o => o !== object && o !== owner && (o.solid || o.wallAxis !== undefined))
    .flatMap(o => o.collisionBoxes?.length ? o.collisionBoxes : [o])
    .filter(o => Math.hypot(Math.max(o.min[0]-plan.center[0],plan.center[0]-o.max[0],0),
      Math.max(o.min[2]-plan.center[2],plan.center[2]-o.max[2],0))<2 && o.max[1]>FLOOR_Y+.025);
  let edge = 0;
  for (const exit of plan.exits) {
    const [a,,b] = exit.axis;
    const tipping = 1.3*exit.flight*(exit.edge-exit.lip)/(exit.distance-exit.edge);
    const slide = tipping+2*exit.lip/((exit.distance-exit.edge)/(1.3*exit.flight)+1.82);
    assert.ok(exit.give?.every(n => n>=0 && n<=.2));
    for (const [lean,shift] of [[undefined,undefined],[Math.min(.3,.55*exit.turn),-exit.give[0]],[Math.min(.3,.55*exit.turn),exit.give[1]]]) {
      const fall = {exit,slide,flight:exit.flight,lean,shift};
      let floor, foot, rim, previous;
      for (let i=0; i<=60; i++) {
        const time = i*(slide+1.6*exit.flight)/60;
        const {position, angle} = trailKnockPose(plan,{...fall,time});
        const sin = Math.sin(angle), cos = Math.cos(angle);
        floor = foot = rim = Infinity;
        // Only boxes within the lamp's own radius can touch it in this pose.
        const close = near.filter(o => position.every((v,k) => v>o.min[k]-radius && v<o.max[k]+radius));
        for (let index=0; index<local.length; index++) {
          const x = local[index][0], y = local[index][1], z = local[index][2];
          const d = (a*x+b*z)*(1-cos);
          const X = position[0]+x*cos-b*y*sin+a*d, Z = position[2]+z*cos+a*y*sin+b*d;
          const u = X-offset[0], v = Z-offset[2];
          assert.ok(Math.min(u,v)>=WALL_PLACEMENT_MIN && Math.max(u,v)<=WALL_PLACEMENT_MAX, 'lamp crossed a wall');
          const height = position[1]+y*cos+(b*x-a*z)*sin;
          floor = Math.min(floor,height);
          if (shell[index].name==='Ceramic lamp foot') foot=Math.min(foot,height);
          if (shell[index].name==='Shade woven edge') rim=Math.min(rim,height);
          // Depth below the shelf top, while still over the shelf.
          const p = X-owner.position[0], q = Z-owner.position[2], m = p*oc-q*os, n = p*os+q*oc;
          edge = Math.max(edge,Math.min(board-height, m-bounds.min[0]*owner.scale, bounds.max[0]*owner.scale-m,
            n-bounds.min[2]*owner.scale, bounds.max[2]*owner.scale-n));
          for (const o of close) assert.ok(X<=o.min[0] || X>=o.max[0] || Z<=o.min[2] || Z>=o.max[2]
            || height<=o.min[1] || height>=o.max[1], 'lamp crossed '+o.modelId);
        }
        assert.ok(floor>=FLOOR_Y-1e-5, 'lamp crossed the floor');
        if (previous !== undefined && time<slide) assert.ok(angle>=previous-1e-9,'lamp swung back towards the cat');
        previous = angle;
      }
      assert.ok(Math.abs(foot-FLOOR_Y)<1e-5 && Math.abs(rim-FLOOR_Y)<1e-5, 'lamp rests on its foot and shade');
      // No jump in height, angle or speed at the end of the lean or at release.
      const dt = 1e-6, onTop = slide-tipping;
      const at = time => { const p = trailKnockPose(plan,{...fall,time}); return [...p.position,p.angle]; };
      for (const [time,limit] of [[onTop,lean ? .001 : 2.5],[slide,.001]]) {
        const [p,q,r] = [at(time-dt),at(time),at(time+dt)];
        for (let k=0;k<4;k++) {
          assert.ok(Math.abs(r[k]-p[k])<1e-4,'continuous lamp pose');
          assert.ok(Math.abs(r[k]+p[k]-2*q[k])/dt<limit,'continuous lamp velocity '+[k,time===slide,(r[k]+p[k]-2*q[k])/dt]);
        }
      }
    }
  }
  assert.ok(edge<.003,'lamp cut into the shelf '+edge);
}

openSkin('orange');
enableActorCrossfade();
// Pass one index to replay a single placement, e.g. to run them in parallel.
const placements = [[0,0,0,true],[1,0,0,true],[2,.35,1,true],[2.5,.35,1,true],[1,.35,3,true],
  [2.5,.35,3,true],[3,2.9,1,true],[3,3.35,2,false],[2,0,2,false]];
const only = process.argv[2];
assert.ok(only === undefined || placements[only],'unknown placement');
for (const [x,z,turn,hit] of only === undefined ? placements : [placements[only]]) {
  const [u,y,v] = shelf.position;
  const target = transformRoomObject(shelf,[u+x,y,v+z],shelf.heading+turn*Math.PI/2);
  const moved = moveRoomSupportGroup(base.objects,shelf,target,[lamp.instanceId]);
  const world = x ? {...base, objects:base.objects.map(o => moved.find(p => p.instanceId === o.instanceId) ?? o)} : base;
  const objects = apartmentObjects({livingRoom:world},'livingRoom').objects;
  const object = objects.find(o => o.instanceId === lamp.instanceId);
  const plan = trailProps(objects,offset).get(lamp.instanceId);
  assert.ok(plan?.drop>1 && plan.exits.length);
  checkExits(object,plan,objects);
  const course = apartmentTrail(world,world.home,'livingRoom',{...rooms,livingRoom:world});
  const [a,b] = [sofa,shelf].map(o => course.perches.find(p => p.id===o.instanceId));
  const free = catLandingPoints(target,world);
  if (free.length) assert.deepEqual(b.at,free[0], 'use the clear end of the shelf');
  else assert.ok(Math.hypot(b.at[0]-target.position[0],b.at[2]-target.position[2])<1e-5,
    'use the middle when the lamp or wall shelves cover every pad');
  const lens = trailLens('livingRoom',width,height,false,width);
  const first = course.plan(undefined,[a],width,lens,false);
  const {result} = course.plan(first,[b],width,lens,false);
  const travel = result.beats[0].native;
  assert.ok(!result.trimmed && result.blocked===undefined && travel.legs.some(l => l.supportId===b.id));
  const [start,next] = travel.legs[0].path;
  const heading = Math.atan2(next[0]-start[0],next[2]-start[2]);
  let firstContact;
  for (const fps of x ? [30,60,120] : [30,60,120,15,12,10,8]) {
    const dt=1/fps, positionValue={value:world.home}, trailContacts={value:[]}, frames={};
    const actor={world,active:true,positionValue,trailContacts,apartmentOffset:offset};
    resetCatActor();
    const callback=render({...actor,captureTrailContacts:false,playback:idle,trailAnchor:start,initialPosition:start,initialHeading:heading});
    drawCat(0);
    assert.equal(trailContacts.value.length,0,'Drawing does not sample the contact joints');
    assert.equal(render({...actor,playback:walking,activityKey:'trail-1-0',travel}),callback,'Start keeps the native cat callback');
    let state, contact, touched, leaned, parted, previousBones, worst=0, gap=Infinity, diverted;
    for (let i=0;i<(travel.duration+1.5)*fps;i++) {
      drawCat(dt);
      const time=(i+1)*dt;
      assert.equal(trailContacts.value.length,8);
      state=advanceTrailProp(plan,state,frames,i,positionValue,trailContacts,world.radius,dt);
      const fall=state?.fall, over=positionValue.value[1]>1.1
        && trailContacts.value.some(p => Math.hypot(p[0]-plan.center[0],p[2]-plan.center[2])<.5);
      if (over && !fall) {
        previousBones=actorBones();
        const still=lampGap(object,plan,undefined,previousBones);
        gap=Math.min(gap,still);
        worst=Math.max(worst,-still);
        if (still<0) touched ??= time;
      }
      if (fall && contact===undefined) {
        contact=time;
        firstContact ??= contact;
        assert.ok(Math.abs(contact-firstContact)<=Math.max(1/30,dt)+1e-6,'contact drifted by more than one frame');
        // The lamp may only have moved since the instant within this frame
        // at which it was struck, and the skin must really have reached it.
        assert.ok(hit && fall.contact && fall.time>=0 && fall.time<=Math.min(.1,dt));
        // Skinning is linear in the final bone matrices. Interpolating
        // them samples every vertex at the solver's swept entry time.
        const back=fall.time/Math.min(.1,dt);
        const entry=Object.fromEntries(Object.entries(actorBones()).map(([name,m]) =>
          [name,m.map((v,k) => v+back*(previousBones[name][k]-v))]));
        const reached=lampGap(object,plan,undefined,entry);
        assert.ok(reached<=0 && reached>-.006,'skin gap at swept impact '+reached);
        assert.ok(lampGap(object,plan)<=.002,'no visible contact with the lamp');
        assert.ok(contact-(touched ?? contact)<=1/30+1e-6,'late response to the skin '+(contact-touched));
        assert.deepEqual([...trailKnockPose(plan,{...fall,time:0}).position],[...plan.center]);
        assert.ok(fall.lean>.15,'a blow on the shade pitches the lamp');
        if (!x && fps>=30) {
          const avoid = read => advanceTrailProp(plan,null,frames,i,positionValue,trailContacts,world.radius,dt,read).fall;
          const far = [20,FLOOR_Y,20];
          assert.deepEqual(avoid(() => [far,far,far]),fall,'distant residents cannot change the impulse');
          diverted = avoid(() => [reader,far,far]);
          const distance=checkReader(object,plan,diverted,reader);
          const end=[1e6,FLOOR_Y,1e6];
          const lanes=[far,far,[reader[0]+.65,FLOOR_Y,reader[2]],end,end,reader,end];
          const crossing = avoid(() => [...lanes.slice(0,3),...residentsAt(lanes,.7)]);
          checkReader(object,plan,crossing,reader);
          console.log(fps+' FPS, falling lamp minimum distance to reader axis '+distance.toFixed(3)+' m');
        }
      }
      if (fall && !fall.settled) {
        if (diverted && fall.time<.6)
          assert.ok(lampGap(object,plan,{...diverted,time:fall.time})>-.008,'diverted lamp swung into the cat');
        const age=time-contact, {angle}=trailKnockPose(plan,fall);
        if (angle>.1) leaned ??= age;
        if (parted===undefined || age<.6) {
          const depth=-lampGap(object,plan,fall);
          worst=Math.max(worst,depth);
          if (depth<=0) parted ??= age;
          else parted=undefined;
        }
      }
      if (fall?.settled) break;
    }
    assert.equal(!!state?.fall?.settled,hit);
    const lastContacts=trailContacts.value;
    assert.equal(render({...actor,playback:idle,captureTrailContacts:false}),callback,'Close keeps the native cat callback');
    drawCat(dt);
    assert.equal(trailContacts.value,lastContacts,'Close stops the contact samples');
    if (hit) {
      assert.ok(leaned<=Math.max(.05,dt)+1e-6,'lamp stayed upright after contact '+leaned);
      assert.ok(worst<.008,'cat sank into the lamp '+worst);
      assert.ok(parted<=.17+(fps<30 ? dt : 0),'lamp was slow to clear the cat '+parted);
    } else assert.ok(gap>.01 && gap<.1,'genuine near miss '+gap);
    console.log('Shelf lamp',x,z,turn,fps,'FPS',hit ? 'contact '+contact.toFixed(3)+'s, leaning after '+leaned.toFixed(3)
      +'s, deepest '+(worst*1000).toFixed(1)+' mm, clear after '+parted.toFixed(3)+'s' : 'clear '+gap.toFixed(3));
  }
}

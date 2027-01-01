/* eslint-disable react-hooks/immutability */
import { useMemo } from 'react';
import { RenderCallbackContext, useFilamentContext, useModel, useWorkletEffect } from 'react-native-filament';
import { useSharedValue, type ISharedValue } from 'react-native-worklets-core';
import dust from '@/assets/3d/native/cat-skid-dust.glb';
import { APARTMENT_DUST_WALLS } from '@/utils/apartment-world';
import { containDust, dustWalls } from '@/utils/cat-trail/dust-clearance';
import { clearSkidPads, skidDustPose, skidDustVisibility, type SkidContact } from '@/utils/native-cat-skid';
import { roomPitch } from '@/utils/native-room-camera';
import { worldDaylight, type WorldClock } from '@/utils/world-clock';
import type { Vec3 } from '@/utils/native-room-geometry';

type Puff = { hit: SkidContact; age: number; wake: boolean; shown: boolean; walls: number[]; release: number };

export function NativeSkidDust({ contact, track, pads, catPosition, viewport, clock }: {
  clock?: WorldClock;
  track?: ISharedValue<Vec3 | undefined>;
  contact: ISharedValue<SkidContact | undefined>;
  pads: ISharedValue<Vec3[]>;
  catPosition: ISharedValue<Vec3>;
  viewport: { readonly value: { chaseLift: number; sideYaw?: number } };
}) {
  const { transformManager, renderableManager, scene } = useFilamentContext();
  const model = useModel(dust, { addToScene: false });
  const asset = model.state === 'loaded' ? model.asset : undefined;
  const [quads, marks] = useMemo(() => ['Dust ', 'Scuff '].map(prefix => [0,1,2,3,4,5,6,7].flatMap(index => {
    const entity = asset?.getFirstEntityByName(prefix + index);
    return entity ? [{ entity, material: renderableManager.getMaterialInstanceAt(entity,0) }] : [];
  })), [asset, renderableManager]);
  const identity = useMemo(() => transformManager.createIdentityMatrix(), [transformManager]);
  const scratch = useSharedValue<{ from?: Vec3; angle?: number; gap?: number; next: number; ages: number[] }>({next:0, ages:[]});
  const active = useSharedValue<(Puff | null)[]>([]);
  useWorkletEffect(() => {
    'worklet';
    for (const q of [...quads,...marks]) renderableManager.setCastShadow(q.entity,false);
    return () => {
      'worklet';
      if (quads.length) scene.removeEntities([...quads,...marks].map(q=>q.entity));
      scratch.value = {next:0, ages:[]};
      if (track) track.value = undefined;
      active.value = [];
      contact.value = undefined;
    };
  });
  RenderCallbackContext.useRenderCallback(({ timeSinceLastFrame }) => {
    'worklet';
    const hit = contact.value, prior = active.value;
    if (!quads.length) return;
    const point = track?.value, last = scratch.value;
    if (!hit && !prior.length && !point && !last.from && !last.ages.length) return;
    if (point && track) track.value = undefined;
    const dt = Math.max(0,timeSinceLastFrame);
    // The smoke material is unlit. Match the room's daylight cycle so
    // overlapping puffs do not turn into a white streak at night.
    const daylight = clock ? worldDaylight(clock) : 1;
    const light = .36 + .64 * daylight;
    // Deposit short strokes in world space. Only the newest segment
    // needs a transform. Older strokes fade where the foot slid.
    if (marks.length && (point || last.from || last.ages.length)) {
      let next = last.next, from = point, angle = last.angle;
      const ages: number[] = Array(marks.length).fill(-1);
      let visible = false;
      // A pushing hind leg briefly leaves the scuff at full extension.
      // Keep its endpoint for a short recovery, without drawing while
      // the leg is up or connecting separate kicks across a pause.
      const gap = (last.gap ?? 0) + dt;
      if (!point && gap < .05 && last.ages.length) from = last.from;
      if (point && last.from && (last.gap ? gap <= .075 : dt < .1)) {
        const dx = point[0]-last.from[0], dz = point[2]-last.from[2];
        const span = Math.hypot(dx,dz);
        if (span < .11) from = last.from;
        else if (span < (last.gap ? .29 : .36)) {
          // Leave the last few centimetres under the paw unpainted.
          // The next sample can round the corner without redrawing
          // any earlier strokes when the foot changes direction.
          const length = span-.04;
          from = [point[0]-.04*dx/span,point[1],point[2]-.04*dz/span];
          const heading = Math.atan2(dx,dz);
          const delta = heading - (angle ?? heading);
          const turn = Math.atan2(Math.sin(delta),Math.cos(delta));
          // Round a long corner with two equal chords. Their endpoint
          // is unchanged. Never evict a fresh mark to smooth a bend.
          const spare = last.ages[(next+1)%marks.length];
          const round = length > .09 && Math.abs(turn) > .20 && Math.abs(turn) < .84
            && !(spare >= 0 && spare < .20);
          const deflect = round ? turn*.28 : 0;
          const part = round ? length/(2*Math.cos(deflect)) : length;
          for (let j=0;j<(round ? 2 : 1);j++) {
            angle = heading + (j ? deflect : -deflect);
            const end = j ? from : last.from;
            const half = j ? -.5*part : .5*part;
            const mark = marks[next];
            transformManager.setTransform(mark.entity,identity.scaling([.064,1,part*.57])
              .rotate(angle,[0,1,0])
              .translate([end[0]+half*Math.sin(angle),point[1]+.006,end[2]+half*Math.cos(angle)]));
            if (!(last.ages[next]>=0)) scene.addEntities([mark.entity]);
            ages[next] = 0;
            next = (next+1)%marks.length;
          }
        }
      }
      for (let i=0;i<marks.length;i++) {
        const prev = last.ages[i];
        if (ages[i]<0 && !(prev>=0)) continue;
        const age = ages[i]===0 ? 0 : prev+dt;
        const mark = marks[i];
        if (age>=.34) {
          scene.removeEntities([mark.entity]);
          continue;
        }
        visible = true;
        ages[i] = age;
        const fade = 1-age/.34;
        mark.material.setFloat4Parameter('baseColorFactor',[light,.84*light,.58*light,.54*fade*(.55+.45*fade)]);
      }
      scratch.value = {from,next,angle:from === point ? undefined : angle,gap:point ? 0 : gap,ages:visible ? ages : []};
    }
    if (!hit && !prior.length) return;
    // On sunlit parquet a pair of white streaks all but disappears.
    // Shade the heavy dust under the bright wake, keeping both pale
    // in the dark. Their timing and visibility over the paws are shared.
    const shade = daylight * daylight;
    const view = viewport.value;
    const pitch = roomPitch(view.chaseLift);
    const bearing = Math.PI/4 + (view.sideYaw ?? 0);
    const eyeX = Math.sin(bearing), eyeZ = Math.cos(bearing);
    const sin = Math.sin(pitch), cos = Math.cos(pitch);
    // Flatten in the plane of the billboard so its dense rim clears
    // the floor without lifting the whole cloud to the tail.
    const projection = Math.sin(pitch + .625);
    const cat = catPosition.value, feet = pads.value;
    // The plume clears both hind pads, so it can stay close to neutral.
    // A saturated tint turns it into a puddle, especially at night.
    const moon = feet.length ? 1 - daylight : 0;
    const x = cat[0], y = cat[1] + .13, z = cat[2];
    // Worklets expose the shared array by index, without Array.prototype.
    const pool: (Puff | null)[] = Array(quads.length).fill(null);
    // A held slide feeds another puff about every .2 seconds. Once
    // traction returns, disperse the remaining plume as a single unit.
    let latest = hit ? 0 : Infinity;
    if (!hit) for (let i=0; i<prior.length; i++) {
      const puff = prior[i];
      if (puff) latest = Math.min(latest, puff.age);
    }
    let remaining = 0, emitted = 0;
    let walls: number[] | undefined;
    for (let i=0;i<quads.length;i++) {
      const { entity, material } = quads[i];
      let puff = prior[i];
      if (!puff && hit && emitted < 2) {
        walls ??= dustWalls(hit.x,hit.z,APARTMENT_DUST_WALLS);
        puff = { hit, age: 0, wake: emitted > 0, shown: false, walls, release: 1 };
        emitted++;
      }
      if (!puff) continue;
      const age = puff.age + dt;
      // Once a plume starts fading, a later kick belongs to a new slide.
      const release = puff.release < 1 ? puff.release - dt/.13 : Math.min(1, (.34-latest)/.13);
      const foot = feet[puff.hit.paw];
      const pose = release > 0 && skidDustPose(puff.hit,age,i,puff.wake,!!foot);
      if (!pose) {
        if (puff.shown) scene.removeEntities([entity]);
        continue;
      }
      if (!puff.shown && !pose.opacity && !foot) {
        pool[i] = { hit: puff.hit, age, wake: puff.wake, shown: false, walls: puff.walls, release };
        remaining++;
        continue;
      }
      // Filament may upload the material a frame after adding the quad.
      // Prime tracked contacts on the landing frame, even when the
      // plume is still transparent. A fast pivot can hide the pad again
      // within two or three frames.
      // A broadside slide needs a long wake. When the paw moves into
      // depth, shorten it and keep a round tuft behind the toes. The
      // product of height and stretch caps the rim at the lower leg.
      const { forwardX, forwardZ } = puff.hit;
      const across = forwardX*eyeZ-forwardZ*eyeX;
      const streak = puff.wake && !!foot;
      // Billow out behind the toes after the kick. Grow in the floor
      // plane, leaving the vertical limit and emission timing intact.
      const bloom = foot ? Math.min(1, age/.13) : 0;
      const stretch = streak ? .88 + .10*across*across + .055*bloom : puff.wake ? 1.15 : 1.02;
      // As the kick expands, curl the light layer up from the heavier
      // dust. A flat pair of white ovals looks like a second pair of paws.
      const rise = Math.min(1, age / .16);
      const height = streak ? Math.min(.50 + .45*rise, .133/pose.radius)/stretch : .40;
      const sheet = height * projection;
      // Keep both layers of a kick together in the wake of the actual
      // outside foot. At a hairpin its travel can oppose the torso.
      // Let the cloud disperse before it can follow another stride.
      const reach = streak ? Math.min(.135, .88*pose.radius) : Math.min(.08, .48*pose.radius);
      let attached = 1, trail = 0;
      if (foot) {
        const dx = foot[0]-pose.x, dz = foot[2]-pose.z;
        const distance = Math.hypot(dx,dz);
        // Let the expanding cloud trail the toes by part of its radius.
        // The rim still touches the pad, even when the paw changes lead.
        trail = Math.min(distance, reach);
        const pull = Math.min(distance-trail, streak ? .32 : .20)/Math.max(.001,distance);
        pose.x += dx*pull;
        pose.z += dz*pull;
        if (streak && distance-trail <= .32) {
          // A reversing foot can overtake its own smoke. Keep the wake
          // behind the toes without dragging an old puff into a new step.
          const correction = reach+forwardX*(pose.x-foot[0])+forwardZ*(pose.z-foot[2]);
          if (correction>0) {
            const side = Math.max(-.025,Math.min(.025,forwardZ*(pose.x-foot[0])-forwardX*(pose.z-foot[2])));
            pose.x = foot[0]-reach*forwardX+side*forwardZ;
            pose.z = foot[2]-reach*forwardZ-side*forwardX;
          }
        }
      }
      if (puff.walls.length) containDust(puff.walls,puff.hit,pose,stretch);
      if (foot) {
        // The wall can deflect the wake away from the paw. Measure the
        // final gap, including a lifted foot as it starts the next bound.
        const offset = Math.hypot(foot[0]-pose.x, foot[2]-pose.z);
        const rim = streak ? reach : trail;
        // Let a sliding toe pull ahead of the dust along the floor.
        // A lifted toe still releases the plume at the usual height.
        const gap = Math.hypot(.78*Math.max(0,offset-rim), Math.max(0,foot[1]-puff.hit.y));
        attached = Math.max(0,Math.min(1,(.115-gap)/.075));
        // Foreshortening can bring either rear toe back over the cloud,
        // as can the heading change after a kick. Separate them on
        // screen, then keep the shifted cloud on this side of the wall.
        if (clearSkidPads(pose,feet,forwardX,forwardZ,sheet,sin,cos,eyeX,eyeZ) && puff.walls.length)
          containDust(puff.walls,puff.hit,pose,stretch);
      }
      // Collapse toward the contact as the puff disperses. Shrinking
      // only the quad leaves a floating spot above the floor.
      const hold = foot ? .235 - .155*(puff.hit.release ?? 0) : .22;
      const fade = Math.max(0, 1 - (puff.wake ? 8 : 10) * Math.max(0,age-hold));
      // Spread the darker base beyond the white centre on pale floors.
      const base = foot && !puff.wake ? shade : 0;
      const shrink = (streak ? .90 : foot ? .84 + .14*base : 1) * (.45 + .55 * release * fade * attached);
      const r = puff.shown ? pose.radius * shrink : .001;
      // The dense rim spans 80% of the tilted quad. Keep that rim just
      // above the floor even when the wake points away from the viewer.
      pose.y = puff.hit.y + .003 + height * .8 * .586 * stretch * r;
      const visibility = skidDustVisibility(pose.x-x, pose.y-y, pose.z-z, pose.radius, sin, cos, eyeX, eyeZ);
      // Mask both rear toes in projection. The inside paw can overtake
      // the sliding one and cross the centre of its wake on the way out.
      let overlap = 0;
      if (foot) for (let j=2;j<=3;j++) {
        const pad = feet[j];
        if (!pad) continue;
        const dx = pose.x-pad[0], dz = pose.z-pad[2];
        const separation = Math.hypot(dx*eyeZ-dz*eyeX,
          (pose.y-pad[1])*cos-(dx*eyeX+dz*eyeZ)*sin);
        overlap = Math.max(overlap, 1-separation/.27);
      }
      // As the travelling pad catches the cloud, let the thin rim
      // disappear first. The grey floor layer keeps the contact readable.
      const clarity = 1 - (streak ? .98 : .62)*overlap;
      const alpha = clarity * release * fade * attached * pose.opacity * (puff.wake
        ? (foot ? 1.04 + 1.38*visibility : .10 + 1.04*visibility)
        : 1.06*visibility + base*(.68 + .23*visibility));
      // Pale smoke over a mid-grey underside reads on both floors. Keep
      // the hue close to neutral: blue alone looks like spilled water.
      // Unlit billboards add up quickly on a dark floor. Let the tips
      // catch daylight and lose brightness as the particles disperse.
      const glow = streak ? (light - .055*moon + .16*shade) * (1 - .24*age) : light;
      // Preserve a grey contact shadow under the white tip on pale
      // flooring. Keep its footprint and lifetime tied to the same pad.
      const underside = .27*base + .32*moon;
      material.setFloat4Parameter('baseColorFactor',streak
        ? [.84*glow,.91*glow,.97*glow,alpha * (1 - .16*moon)]
        : puff.wake ? [(1-.20*moon)*light,(.99-.10*moon)*light,.97*light,alpha]
        : [(.94-.46*shade-.10*moon-underside)*light,(.92-.44*shade-.06*moon-underside)*light,(.87-.36*shade-.02*moon-underside)*light,alpha]);
      // Align the thin wake with projected travel. Account for the
      // different foreshortening of the floor and the tilted quad.
      // Start both parts along the paw stroke, then let the denser
      // part spread across it as it fades.
      const angle = Math.atan2(across*sheet,(forwardX*eyeX+forwardZ*eyeZ)*sin)
        + (puff.wake ? 0 : age*1.6);
      const width = r * (puff.wake ? streak ? stretch : .64 + .52*age : Math.min(1, .75 + .25*base + .79 * age));
      transformManager.setTransform(entity,identity.scaling([width,1,r*stretch]).rotate(angle,[0,1,0])
        .scaling([1,1,height]).rotate(bearing,[0,1,0])
        .rotate(.625,[eyeZ,0,-eyeX]).translate([pose.x,pose.y,pose.z]));
      if (!puff.shown) scene.addEntities([entity]);
      pool[i] = { hit: puff.hit, age, wake: puff.wake, shown: true, walls: puff.walls, release };
      remaining++;
    }
    active.value = remaining ? pool : [];
    if (hit) contact.value = undefined;
  }, [contact, track, scratch, marks, pads, catPosition, viewport, clock, active, quads, identity, scene, transformManager]);
  return null;
}

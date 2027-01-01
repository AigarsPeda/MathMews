import type { Vec3 } from '@/utils/native-room-geometry';
import { catLaunchBlend } from '@/utils/native-cat-walk-launch';

/** Yaw of the trunk about the shoulders, in radians. Positive turns the
 * nose toward +X, as the heading does, so the hips swing the other way. */
export type CatSkid = { yaw: number; rate: number; grip: number };

/** The hindquarters let go only at the top of the lean on a fast floor
 * bend. The planner reaches this combination on clear floor with good
 * grip, so tight, narrow and slippery corners stay under both limits. */
export function catSkidDemand(speed: number, bank: number, detour = false) {
  'worklet';
  // Keep the outside paw planted longer on an evasive turn. A slide
  // there changes the push-off just as the cat passes a moving obstacle.
  const lean = detour ? (Math.abs(bank) - .23) / .10 : (Math.abs(bank) - .20) / .04;
  // During entry the paws still have grip. At a shallow bank only
  // a faster approach should start a slide before the body loads up.
  const onset = 2.3 + (detour ? 0 : 4*Math.max(0,.32-Math.abs(bank)));
  return Math.sign(bank) * catLaunchBlend((speed - onset) / .25) * catLaunchBlend(lean);
}

/** The slide follows the lean, eases while the pads bite during a long
 * bend and springs back with one small catch. The route stays unchanged. */
export function stepCatSkid(state: CatSkid | undefined, demand: number, seconds: number, loaded?: boolean, drift = 0): CatSkid {
  'worklet';
  let { yaw, rate, grip } = state ?? { yaw: 0, rate: 0, grip: 0 };
  const steps = Math.ceil(Math.min(.1, Math.max(0, seconds)) * 240 - 1e-6);
  const dt = steps ? Math.min(.1, seconds) / steps : 0;
  for (let i = 0; i < steps; i++) {
    // A hard change of direction can carry the hips farther than a
    // running arc. The contact phase still builds at the same rate.
    grip += (Math.min(1,Math.abs(demand)) - grip) * Math.min(1, dt / .42);
    // Let the hips follow the turn briefly before the pads bite.
    // Load the outside pad first, then bring the hips back behind
    // the shoulders while the cat is still leaning through the turn.
    const recovery = catLaunchBlend((grip - .48) / .40);
    // Keep the hips out during the first recovery swing. The next
    // outside contact supplies the impulse that brings them back.
    const carry = loaded === false && grip > .24 && grip < .63
      ? catLaunchBlend((grip-.24)/.05)*(1-catLaunchBlend((grip-.49)/.14)) : 0;
    const brake = loaded && grip > .4 && grip < .73
      ? catLaunchBlend((grip-.4)/.12)*(1-catLaunchBlend((grip-.61)/.12)) : 0;
    const angle = loaded === false ? .16+.053*carry : .209-.025*brake;
    // A broad sweep recovers as grip builds. Tight cuts can keep
    // the pelvis out across subsequent strides.
    const slip = angle * demand * (1 - .70 * grip * Math.sqrt(grip)) * (1 - .8 * recovery);
    const target = Math.abs(drift) > Math.abs(slip) ? drift : slip;
    // A loaded outside pad can torque the hips sooner than a leg in
    // recovery. The preload fades as soon as the paw starts to grip.
    const response = loaded ? 1 + .44*brake + 2.5*catLaunchBlend(grip/.10)*(1-catLaunchBlend(grip/.40)) : 1;
    rate += response * (266 * response * (target - yaw) - 22 * rate) * dt;
    // Let the planted hind foot take the load early, but spread the
    // rotation over several frames even on a rapid change of heading.
    if (loaded) rate = Math.max(-2.85, Math.min(2.85, rate));
    // A rapid kick can overshoot the stance even when its target is
    // inside it. Ease the outward speed over the last few degrees.
    // Leave the return spring and the change of lead unrestricted.
    if (yaw*rate > 0) {
      const remaining = Math.max(0, .555-Math.abs(yaw));
      rate = Math.sign(rate)*Math.min(Math.abs(rate), 24*remaining);
    }
    yaw += rate * dt;
    if (!demand && Math.abs(yaw) < 1e-5 && Math.abs(rate) < 1e-4) yaw = rate = 0;
  }
  return { yaw, rate, grip };
}

// Both hind pads move with the hips on entry. The inside toes catch
// first, leaving the outside pad to finish the slide on the next stride.
// A sustained drift can break traction again on the next outside step.
export function skidPawTravel(skid: CatSkid, leg: number, seconds: number, travelled: number, drifting = false) {
  'worklet';
  const outside = leg === (skid.yaw < 0 ? 3 : 2);
  // The outside pad keeps slipping on subsequent strides of a held
  // drift. The inside foot regains grip and pushes against the slide.
  const sliding = drifting && outside;
  if (leg < 2 || leg > 3 || (!sliding && skid.grip >= (outside ? .72 : .34))) return 0;
  const load = catLaunchBlend((Math.abs(skid.yaw) - (outside ? .06 : .027)) / .04);
  const bite = sliding ? 0 : outside ? catLaunchBlend((skid.grip - .54) / .18) : catLaunchBlend((skid.grip - .20) / .14);
  // As the toes catch, the slip slows down within this stance. Integrate
  // the remaining lateral reach so a long contact cannot drag the paw
  // beyond its stance, even if the skid started at touchdown.
  const reach = sliding ? .30 : outside ? .138 : .064;
  const remaining = Math.max(0, reach - travelled);
  if (!load || !remaining || seconds <= 0) return 0;
  // Advance a cubic ease-out by time, even across uneven frame intervals.
  const phase = Math.cbrt(remaining / reach);
  const next = Math.max(0, phase - (sliding ? 9 : 8.6) * load * (1 - bite) * Math.min(seconds, 1/30));
  return -Math.sign(skid.yaw) * (remaining - reach*next*next*next);
}

// A loaded rear paw can scuff backwards as it pushes out of a slide.
// A sustained drift allows about 5 cm of backwards travel per stance.
export function skidPush(skid: CatSkid, seconds: number, spent: number, drifting = false) {
  'worklet';
  const load = drifting ? 1 : catLaunchBlend((skid.grip-.20)/.12) * (1-catLaunchBlend((skid.grip-.52)/.13));
  const slipping = catLaunchBlend((Math.abs(skid.yaw)-.055)/.09);
  const reach = drifting ? .19 : .07;
  const rate = drifting ? 5 : 1.25;
  return Math.min(Math.max(0,reach-spent), Math.max(0,seconds)*rate*load*slipping);
}

export type SkidContact = { x: number; y: number; z: number; dx: number; dz: number; power: number;
  forwardX: number; forwardZ: number; release?: number; paw: 2 | 3 };

// A traffic check can hold the distance clock mid-stride. The front
// paws brace while the hind pair scrabble in alternating short strokes.
// Keep this offset out of the stored anchors and the collision path.
export function skidScrabble(paw: Vec3, root: Vec3, heading: number, scale: number,
  time: number, weight: number, right: boolean): Vec3 {
  'worklet';
  const phase = 2*Math.PI*(time*3.6 + (right ? .5 : 0));
  const sin = Math.sin(heading), cos = Math.cos(heading);
  const reach = -.46 + .20*Math.cos(phase);
  const lift = .10 + .14*Math.max(0,-Math.sin(phase));
  const side = right ? .18 : -.18;
  return [
    paw[0]+weight*(root[0]+scale*(reach*sin+side*cos)-paw[0]),
    paw[1]+weight*(root[1]+scale*lift-paw[1]),
    paw[2]+weight*(root[2]+scale*(reach*cos-side*sin)-paw[2]),
  ];
}

// Project the puff relative to the paws using the same bearing as
// the room. Keep the wake dense once it clears the cat's silhouette.
export function skidDustVisibility(dx: number, dy: number, dz: number, radius: number, sin: number, cos: number, eyeX = Math.SQRT1_2, eyeZ = Math.SQRT1_2) {
  'worklet';
  const forward = dx*eyeX + dz*eyeZ;
  const right = dx*eyeZ - dz*eyeX;
  const up = dy * cos - forward * sin;
  const depth = dy * sin + forward * cos;
  const distance = Math.sqrt(right * right + up * up);
  const overlap = catLaunchBlend((.42 + radius - distance) / (.22 + .4 * radius));
  return 1 - .90 * overlap * catLaunchBlend((depth + radius) / radius);
}

// Slide a plume back along the floor until its toe-side rim clears both
// hind pads in projection. Returns the distance moved.
export function clearSkidPads(pose: { x: number; y: number; z: number; radius: number }, feet: Vec3[],
  forwardX: number, forwardZ: number, sheet: number, sin: number, cos: number, eyeX: number, eyeZ: number) {
  'worklet';
  // One unit backwards along the floor, seen by the camera.
  const right = forwardZ*eyeX-forwardX*eyeZ, up = (forwardX*eyeX+forwardZ*eyeZ)*sin;
  const unit = right*right+up*up;
  if (unit < 1e-8) return 0;
  let back = 0;
  for (let j=2;j<=3;j++) {
    const pad = feet[j];
    if (!pad) continue;
    const dx = pose.x-back*forwardX-pad[0], dz = pose.z-back*forwardZ-pad[2];
    const u = dx*eyeZ-dz*eyeX, v = (pose.y-pad[1])*cos-(dx*eyeX+dz*eyeZ)*sin;
    const gap = Math.hypot(u,v);
    // The dense half of the billboard is an ellipse. Measure it towards
    // this pad, and add the half-width of the white toes.
    const rim = .058 + .55*pose.radius*(gap>.001 ? Math.hypot(u,v*sheet)/gap : 1);
    if (gap >= rim) continue;
    const along = u*right+v*up;
    back += (Math.sqrt(along*along+unit*(rim*rim-gap*gap))-along)/unit;
  }
  // Leave a wisp under a crossing foot instead of throwing it a stride back.
  back = Math.min(.20,back);
  pose.x -= back*forwardX;
  pose.z -= back*forwardZ;
  return back;
}

// The plume keeps its release point in the apartment as the cat and
// camera move. Overlap successive kicks while the hindquarters slide.
export function skidDustPose(hit: SkidContact, age: number, index: number, wake = false, trackingPad = false) {
  'worklet';
  const duration = wake ? .45 : .44+.015*(index%4);
  const t = age / duration;
  if (t < 0 || t >= 1) return;
  const spread = t*(2-t), fan = index%2 ? .38 : -.38;
  // Fine particles are carried along briefly in the wake of the paw.
  // The heavier part of the same kick spreads from the point of contact.
  // Let the translucent lower rim intersect the floor. Lifting the
  // entire billboard as it grows places the wake up at tail height.
  // The fine dust initially shares the velocity of the slipping paw.
  // Shed it rapidly so the wake stays close during the first push and
  // still stops within 35 cm of the original contact.
  const carry = wake ? .35*spread*(2-spread) : .14*spread;
  const distance = .025 + spread*(wake ? .04 : .06+.055*hit.power);
  // Kicks land about half a metre apart in a held drift. Thinner, wider
  // smoke joins them up without hiding the paws or the floor.
  // A fast rear step can lift after only a few frames. Open the tuft
  // sooner at a confirmed pad, keeping the final radius unchanged.
  const size = .075+(wake ? .265 : .205)*spread+(trackingPad ? .05*Math.max(0,1-age/.13) : 0);
  const radius = size*(.65+.45*hit.power)*(.88+.08*(index%4));
  // Allow 200 ms between contacts at 30 Hz, plus the time it takes
  // the next plume to build. Fade the heavier dust first.
  const hold = wake ? .50 : .36;
  // The actor already confirmed sustained slip. A tracked foot can
  // throw a tuft before the next flight. Let untracked dust build
  // slowly so it cannot hide the paw as it leaves the ground.
  const build = trackingPad ? catLaunchBlend((age-.017)/.029)
    : age < .08 ? .2*catLaunchBlend((age-.042)/.038) : .2+.8*catLaunchBlend((age-.08)/.065);
  return {
    x: hit.x + carry*hit.forwardX + distance*(hit.dx + fan*hit.dz),
    y: hit.y + .012 + radius*(wake ? .24 : .29) + .018*spread,
    z: hit.z + carry*hit.forwardZ + distance*(hit.dz - fan*hit.dx),
    radius, opacity: hit.power*(wake ? .43 : .46)*build*(1-catLaunchBlend((t-hold)/(1-hold))),
  };
}

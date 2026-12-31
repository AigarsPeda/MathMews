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
  return Math.sign(bank) * catLaunchBlend((speed - 2.3) / .25) * catLaunchBlend(lean);
}

/** The slide follows the lean, eases while the pads bite during a long
 * bend and springs back with one small catch. The route stays unchanged. */
export function stepCatSkid(state: CatSkid | undefined, demand: number, seconds: number, loaded?: boolean): CatSkid {
  'worklet';
  let { yaw, rate, grip } = state ?? { yaw: 0, rate: 0, grip: 0 };
  const steps = Math.ceil(Math.min(.1, Math.max(0, seconds)) * 240 - 1e-6);
  const dt = steps ? Math.min(.1, seconds) / steps : 0;
  for (let i = 0; i < steps; i++) {
    grip += (Math.abs(demand) - grip) * Math.min(1, dt / .42);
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
    const target = angle * demand * (1 - .70 * grip * Math.sqrt(grip)) * (1 - .8 * recovery);
    // A loaded outside pad can torque the hips sooner than a leg in
    // recovery. The preload fades as soon as the paw starts to grip.
    const response = loaded ? 1 + .44*brake + 2.5*catLaunchBlend(grip/.10)*(1-catLaunchBlend(grip/.40)) : 1;
    rate += response * (266 * response * (target - yaw) - 22 * rate) * dt;
    // Let the planted hind foot take the load early, but spread the
    // rotation over several frames even on a rapid change of heading.
    if (loaded) rate = Math.max(-2.85, Math.min(2.85, rate));
    yaw += rate * dt;
    if (!demand && Math.abs(yaw) < 1e-5 && Math.abs(rate) < 1e-4) yaw = rate = 0;
  }
  return { yaw, rate, grip };
}

// Both hind pads move with the hips on entry. The inside toes catch
// first, leaving the outside pad to finish the slide on the next stride.
// Grip builds during suspension too, so a later step cannot restart it.
export function skidPawTravel(skid: CatSkid, leg: number, seconds: number, travelled: number) {
  'worklet';
  const outside = leg === (skid.yaw < 0 ? 3 : 2);
  if (leg < 2 || leg > 3 || skid.grip >= (outside ? .72 : .34)) return 0;
  const load = catLaunchBlend((Math.abs(skid.yaw) - (outside ? .06 : .027)) / .04);
  const bite = outside ? catLaunchBlend((skid.grip - .54) / .18) : catLaunchBlend((skid.grip - .20) / .14);
  // As the toes catch, the slip slows down within this stance. Integrate
  // the remaining lateral reach so a long contact cannot drag the paw
  // farther than .138 rig units, even if the skid started at touchdown.
  const reach = outside ? .138 : .064;
  const remaining = Math.max(0, reach - travelled);
  if (!load || !remaining || seconds <= 0) return 0;
  // Advance a cubic ease-out by time, even across uneven frame intervals.
  const phase = Math.cbrt(remaining / reach);
  const next = Math.max(0, phase - 8.6 * load * (1 - bite) * Math.min(seconds, 1/30));
  return -Math.sign(skid.yaw) * (remaining - reach*next*next*next);
}

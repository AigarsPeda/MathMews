import { apartmentFrame, APARTMENT_ZOOM, type CareView } from '@/utils/room-camera';
import { isSeatingSofaDecorationId } from '@/constants/sofa-decorations';
import { elevation, FLOOR_Y, projectWorld, ROOM_SPAN, TOP_PITCH, topElevation, topVertical, unprojectFloor, vertical, type CollisionBox, type NativeRoomObject, type Vec3 } from '@/utils/native-room-geometry';

export const ROOM_CAMERA_EYE: Vec3 = [56, 43.6, 56];
export const ROOM_CAMERA_TARGET: Vec3 = [0, .9, 0];
export const ROOM_CAMERA_DISTANCE = Math.hypot(56, 42.7, 56);
// Down alone stays inside the side camera's depth range in the wide shot.
// Move away along all three axes so a parked rig also clears the far plane
// while the camera tilts between the room and overhead views.
export const HIDDEN_HOUSEHOLD_POSITION: Vec3 = [-40, -40, -40];
const ROOM_PITCH = Math.asin(elevation);
export function roomPitch(lift: number) {
  'worklet';
  return ROOM_PITCH + lift * (TOP_PITCH - ROOM_PITCH);
}
// At 74° the spine clears the low partitions, but a paw 15 cm from
// the wall is still hidden. Raise the playback lens during its existing
// push-in, keeping both drawing angles and their touch projections intact.
export const FOLLOW_PITCH = 80 * Math.PI / 180;

export function cameraLift(topDown: boolean, follow: number, sideFollow = false) {
  'worklet';
  if (sideFollow) return topDown ? 1 - follow : 0;
  return (topDown ? 1 : follow) + follow * (FOLLOW_PITCH - TOP_PITCH) / (TOP_PITCH - ROOM_PITCH);
}

// Keep just the obstructing faces in the camera worklet. A single sofa
// envelope would treat the empty space above the seat as a solid backrest.
export function sideViewObstacles(objects: NativeRoomObject[]) {
  const faces: number[] = [];
  for (const item of objects) {
    const sofa = isSeatingSofaDecorationId(item.modelId);
    if (!sofa && !(item.leaves?.length && item.min[1] < FLOOR_Y + .15)) continue;
    // Plant collision boxes cover the pot. The leaves also block the camera.
    for (const { min, max } of sofa && item.collisionBoxes?.length ? item.collisionBoxes : [item]) {
      if (max[1] > FLOOR_Y + .35) faces.push(min[0], min[2], max[0], max[2], max[1]);
    }
  }
  return faces;
}

// A post or the end of a stepped return can cover an outstretched paw while
// the centre is still in the open. Return the lift that clears one end of the
// body, given the distances along the sightline to a face and out of it.
function limbLift(near: number, far: number, rise: number, swing: number) {
  'worklet';
  // Beside a wall the centre ray already reserves more room.
  if (near < .3 || far < near - swing) return 0;
  const cover = Math.min(1, (far - near + swing) / .12);
  return cover * (Math.atan2(rise, Math.SQRT2 * (near - .10)) - ROOM_PITCH) / (TOP_PITCH - ROOM_PITCH);
}

type FollowPoint = { x: number; z: number; strideX?: number; strideZ?: number; bend?: number; awayStride?: number; closeLoop?: boolean; finished?: boolean };

function sideViewGoal(faces: number[], cat: Vec3, follow?: FollowPoint, restHeading?: number, eyeX = Math.SQRT1_2, eyeZ = Math.SQRT1_2) {
  'worklet';
  // Scale the two axes so the chosen eye ray follows the diagonal.
  const sx = Math.SQRT1_2 / eyeX, sz = Math.SQRT1_2 / eyeZ;
  // Intersect that ray with each footprint and
  // raise the lens enough to see the paws over the closest edge.
  // The tracking centre trails the cat. When both axes are advancing
  // toward the eye, the nose has already passed any post behind the
  // centre. Applying the approach margin there causes a second tilt.
  const moveX = follow ? cat[0] - (follow.strideX ?? follow.x) : 0;
  const moveZ = follow ? cat[2] - (follow.strideZ ?? follow.z) : 0;
  const emerging = moveX >= 0 && moveZ >= 0 && moveX + moveZ > .02;
  // That lag also gives the direction of the body. The front paws reach
  // 28 cm ahead of the centre and the hind paws 30 cm behind it.
  const lag = Math.hypot(moveX, moveZ), limbs = lag >= .04;
  const noseX = limbs ? sx * moveX * .28 / lag : 0, noseZ = limbs ? sz * moveZ * .28 / lag : 0;
  const tailX = limbs ? sx * moveX * -.30 / lag : 0, tailZ = limbs ? sz * moveZ * -.30 / lag : 0;
  let slope = 0, lift = 0;
  for (let i = 0; i < faces.length; i += 5) {
    const rise = faces[i + 4] - cat[1] - .025;
    if (rise <= 0) continue;
    const left = sx*(faces[i] - cat[0]), back = sz*(faces[i + 1] - cat[2]);
    const right = sx*(faces[i + 2] - cat[0]), front = sz*(faces[i + 3] - cat[2]);
    // A tall outside corner projects across the full width of a
    // drifting stride. Reserve the outside paw even as the centre
    // starts to clear the end of the trim.
    if (limbs && faces[i+4] > 2.8) {
      // Anticipate a fast diagonal approach to the outside of a recess.
      // The lens needs several frames to rise from the lowered partitions.
      if (Math.min(Math.abs(moveX), Math.abs(moveZ)) > .10 && moveX * moveZ < 0 && (left > 0 && front < 0 || back > 0 && right < 0)) {
        const dx = (left > 0 ? left : right)/sx, dz = (back > 0 ? back : front)/sz;
        const ahead = (dx * moveX + dz * moveZ) / (lag * lag);
        const miss = Math.abs(dx * moveZ - dz * moveX) / lag;
        if (ahead > 0 && ahead < 4.5 && miss < .42) {
          slope = Math.max(slope, rise / (Math.SQRT2 * Math.max(.018, miss - .28)));
        }
      }
      const near = Math.max(left,back), far = Math.min(right,front);
      // On an oblique retreat the scaled ray distances can be metres
      // apart even when the nose is a stride from the edge. Project
      // the gap and closing speed onto the camera's horizontal axis.
      if (near > 0 && far < near && moveX < 0 && moveZ < 0) {
        const crossing = (moveX*eyeZ-moveZ*eyeX)*(left > back ? 1 : -1);
        const gap = (near-far)*Math.SQRT2*eyeX*eyeZ;
        if (crossing > .04 && gap < .30 + 1.8*crossing)
          slope = Math.max(slope, rise / (Math.SQRT2*Math.max(.018,near-.20)));
      }
      if (near > 0 && far > 0 && far > near-.62) {
        const cover = Math.min(1,(far-near+.62)/.12);
        slope = Math.max(slope,cover*rise/(Math.SQRT2*Math.max(.018,near-.46)));
      }
    }
    if (limbs) {
      // The hips swing out while the cat rounds the corner by a riser.
      // They follow almost straight through a door, behind the front paws.
      const corner = rise > 1.5;
      lift = Math.max(lift,
        limbLift(Math.max(left - noseX, back - noseZ), Math.min(right - noseX, front - noseZ), rise, corner ? .28 : .16),
        limbLift(Math.max(left - tailX, back - tailZ), Math.min(right - tailX, front - tailZ), rise, corner ? .28 : .05));
    }
    const near = Math.max(left, back), far = Math.min(right, front);
    // At a doorway the nose rounds the post before the centre ray
    // intersects it. Leave room for the front of the cat and the lens
    // rise, including when the centre is still just outside the span.
    if (near < 0 || far < (emerging ? 0 : -.28) || near > far + .62) continue;
    // When the cat is between the jambs, the far post lies beyond
    // its reach and the sightline misses the end of the wall.
    const overlap = Math.min(1, (far - near + .32) / .32);
    const edge = Math.min(1, (far + .28) / .10, (.42 - near) / .16);
    const coverage = Math.max(overlap, edge);
    if (coverage <= 0) continue;
    // On approach leave space for the nose. On exit the tracking
    // centre and sliding hind feet still trail behind the root.
    const lead = Math.min(.30, Math.abs(left > back ? moveX : moveZ));
    // At a tight reversal the outside paw can plant just 3 cm from
    // a tall partition. A low sill needs much less correction.
    const gap = rise > .9 ? Math.min(.06, Math.max(.018, near - .18)) : .06;
    // Taper that space beyond 1.2 m. A distant door post would otherwise
    // nudge the lens while every paw is still visible past it.
    // Once the paws have gathered parallel to a wall the lens can
    // settle behind them. Keep the running margin at posts and corners.
    const besideWall = restHeading !== undefined && near > 0 && (left > back
      ? back < -.45 && front > .45 && Math.abs(Math.sin(restHeading)) < .1
      : left < -.45 && right > .45 && Math.abs(Math.cos(restHeading)) < .1);
    // When running parallel to a low worktop the paws reach along
    // its face. Reserve the pad width across it, plus any approach.
    const parallel = rise > .4 && rise < .9 && near > 0 && (left > back
      ? back < -.35 && front > .35 : left < -.35 && right > .35);
    const space = besideWall ? .14 : parallel ? .19 + lead
      : ((rise > .9 ? .28 : .24) + lead) * Math.min(1, 1.2 / Math.max(.01, near));
    slope = Math.max(slope, rise / (Math.SQRT2 * Math.max(gap, near - space)) *
      coverage);
  }
  // Keep the eye off the vertical axis so lookAt preserves screen right.
  const pitch = Math.min(89 * Math.PI / 180, Math.atan(slope));
  return Math.max(lift, (pitch - ROOM_PITCH) / (TOP_PITCH - ROOM_PITCH));
}

const LOOP_LIFT = .28;

// Will the next stride cross the camera axis? Front and rear views
// foreshorten the spine equally, so measure the angle modulo half a turn.
export function crossingLift(heading: number, next: number, yaw = 0) {
  'worklet';
  const delta = next-heading;
  const sweep = Math.atan2(Math.sin(delta),Math.cos(delta));
  if (Math.abs(sweep) <= .17) return 0;
  const axis = 2*(Math.PI/4+yaw-heading);
  const ahead = .5*Math.atan2(Math.sign(sweep)*Math.sin(axis),Math.cos(axis));
  // A fast sweep needs a longer lead to clear the shoulders before
  // the head and hips line up. Leave shallow bends on the side lens.
  const lead = .32 + .22*Math.min(1,(Math.abs(sweep)-.17)/.6);
  const t = Math.max(0,Math.min(1,(Math.abs(sweep)-.17)/.38,
    (Math.abs(sweep)+lead-ahead)/.42,(ahead+.5)/.42));
  return t*t*(3-2*t);
}

// Choose a single side for the whole loop. Weigh sustained retreats
// toward the back walls by length, ignoring cross-screen runs. A
// balanced loop keeps the usual diagonal. Avoid swinging at each bend.
export function trailLoopAngle(path: Vec3[]) {
  let returned = false, away = 0, other = 0, repeated = false, bias = 0;
  const count = Math.min(128, path.length);
  let a = path[0];
  for (let i=1; i<count; i++) {
    const b = path[Math.round(i*(path.length-1)/(count-1))];
    const x = a[0]-b[0], z = a[2]-b[2], distance = Math.hypot(x,z);
    if (distance < .12) continue;
    if (Math.abs(a[1]-b[1]) < .02 && (x+z)*Math.SQRT1_2 > .67*distance) {
      away += distance;
      other = 0;
      bias += z-x;
      if (returned && away >= 1.5) repeated = true;
    } else {
      other += distance;
      if (other >= 1) {
        if (away >= 1.5) returned = true;
        away = 0;
      }
    }
    a = b;
  }
  return { lift: repeated ? LOOP_LIFT : 0, yaw: repeated ? .32*Math.max(-1, Math.min(1, bias/4)) : 0 };
}

// Reserve a few degrees for tracking lag on short runs. Tall obstacles
// and people can still raise the lens over the baseline during playback.
export function trailSideBase(faces: number[], path: Vec3[], offset: Vec3, duration: number, baseline = trailLoopAngle(path).lift) {
  if (duration > 12 || !path.length) return baseline;
  let lift = 0;
  const count = Math.min(96, path.length);
  for (let i = 0; i < count; i++) {
    const [x,y,z] = path[Math.round(i * (path.length - 1) / Math.max(1, count - 1))];
    lift = Math.max(lift, sideViewGoal(faces, [x + offset[0], y, z + offset[2]]));
    if (lift >= .26) break;
  }
  return Math.max(baseline, lift ? Math.min(.38, lift + .12) : 0);
}

// A running U-turn can swing the spine straight away from the lens
// before the position filter sees a departing stride. Look ahead along
// the signed bend to anticipate when the hips will hide the chest.
export function hairpinLift(previous: number, heading: number, bank: number, angle: number, seconds: number, yaw = 0) {
  'worklet';
  const dt = Math.max(0, Math.min(1/15, seconds));
  let target = 0;
  if (angle > 2.4 && Math.abs(bank) > .2) {
    const away = 1.25*Math.PI + yaw - heading;
    const ahead = Math.atan2(Math.sign(bank)*Math.sin(away), Math.cos(away));
    const weight = Math.max(0, Math.min(1, (angle-2.4)/.27, (ahead+.7)/.5, (2.5-ahead)/.55));
    target = .54*weight*weight*(3-2*weight);
    // In a side-on loop a full retrace can also hide the sliding
    // feet behind the head. Use a smaller lift on that half-turn.
    if (yaw && angle > 2.92) {
      const toward = ahead > 0 ? ahead-Math.PI : ahead+Math.PI;
      const front = Math.max(0, Math.min(1, (angle-2.92)/.18, (toward+.55)/.45, (2.1-toward)/.6));
      target = Math.max(target,.35*front*front*(3-2*front));
    }
  }
  if (!target && !previous) return 0;
  // Soften the entry and let the running stride take over on exit.
  const next = previous + Math.min(dt*1.65, (target-previous)*(1-Math.exp(-dt/(target > previous ? .12 : .24))));
  return next < .001 ? 0 : next;
}

// A short pan with the loaded turn keeps the first shoulder visible
// as the cat runs away. Cap the excursion and ease back more slowly
// than the entry. The underlying room bearing stays fixed.
export function followTurnYaw(previous: number, base: number, turn: number, seconds: number,
  stride?: { sampleX: number; sampleZ: number; strideX: number; strideZ: number; bend?: number; awayStride?: number },
  flag?: Vec3, finishHeading?: number) {
  'worklet';
  if (!stride && !turn && previous === base) return previous;
  const dt = Math.min(1/15, Math.max(0, seconds));
  // The bearing that opens up one leg of a loop can put the next one
  // head-on. Ease back toward the room diagonal on that stride. Use
  // the fixed bearing for the test so the pan cannot chase itself.
  let bearing = base + .5*turn;
  let limit = .42;
  if (stride) {
    const dx = stride.sampleX-stride.strideX, dz = stride.sampleZ-stride.strideZ;
    const length = Math.hypot(dx,dz);
    const depth = Math.abs(dx*Math.sin(Math.PI/4+base)+dz*Math.cos(Math.PI/4+base));
    const improves = depth - Math.abs(dx+dz)*Math.SQRT1_2;
    const t = Math.max(0, Math.min(1, (length-.07)/.08, (improves-.004)/.023));
    bearing -= base*t*t*(3-2*t);
    // Across a long bend the runner can face the lens for half a
    // second if it pans with the shoulders. Counter-pan through that
    // crossing. Use the fixed diagonal so the bearing cannot feed back.
    const bend = stride.bend ?? 0;
    if (Math.abs(bend) > .06 && length > .09) {
      const sign = Math.sign(bend);
      const ahead = Math.atan2(sign*(dz-dx)*Math.sign(dx+dz),Math.abs(dx+dz));
      const weight = Math.max(0, Math.min(1,(Math.abs(bend)-.06)/.09,(length-.09)/.055,
        (1.55-ahead)/.2,(ahead+.03)/.32));
      // On a retreat, starting the pan at full speed brings the tail
      // into view too early. Ease in while the flank is still visible,
      // then match the usual pan as the shoulders cross the doorway.
      const entry = Math.max(0,Math.min(1,1.55-ahead));
      const counter = -.38*sign*(dx+dz < 0 ? entry*entry*(2-entry) : entry);
      bearing += weight*(counter-bearing);
    }
    // Keep the side already opened through the doorway. Resetting to
    // the base angle before the next stride swings the lens back twice.
    const side = length ? (dx-dz)*Math.SQRT1_2/length : 0;
    if (dx+dz < 0 && previous*bend < 0 && length > .09) {
      const through = Math.max(0, Math.min(1, (Math.abs(bend)-.05)/.1,
        (Math.abs(previous)-.05)/.1, (.88-Math.abs(side))/.16, (.12-Math.sign(bend)*side)/.2));
      bearing += through*(previous-bearing);
    }
    // On a long retreat, open the flank. Keep the existing side near
    // the diagonal so small variations in the ink don't switch the lead.
    const away = stride.awayStride ?? 0;
    if (away > .06 && length > .14 && dx+dz < 0) {
      const sign = Math.abs(side) > .10 ? Math.sign(side) : Math.sign(previous || base || 1);
      const open = Math.max(0,Math.min(1,(away-.06)/.15,(.84-Math.abs(side))/.15,(length-.14)/.06));
      // Widen the side angle only after a sustained run away from us.
      // Keep the same angular speed as the shorter pans across a door.
      limit += .26*Math.max(0,Math.min(1,(away-.20)/.32));
      bearing += open*(sign*limit-bearing);
    }
    // A sliding pelvis is still crossing the old line when the stride
    // starts to reverse. Hold the loaded shoulder in view until release.
    const load = Math.max(0, Math.min(1, (Math.abs(turn)-.12)/.17));
    bearing += load*(Math.sign(turn)*.42-bearing);
    // At a wall the last stride turns parallel to the cabinet. Start
    // framing the arriving paws while there is still room to pan.
    // The actor only publishes the flag on its final approach.
    if (flag && finishHeading !== undefined) {
      const gap = Math.hypot(flag[0]-stride.sampleX,flag[2]-stride.sampleZ);
      const lateral = Math.sin(finishHeading-Math.PI/4);
      const away = -Math.cos(finishHeading-Math.PI/4);
      const weight = Math.max(0,Math.min(1,(1.38-gap)/.70,(away-.3)/.35));
      const side = Math.abs(lateral)>.1 ? Math.sign(lateral) : Math.sign(previous || 1);
      bearing += weight*(side*.68-bearing);
      limit = Math.max(limit,.42+.26*weight);
    }
  }
  const target = Math.max(-limit, Math.min(limit, bearing));
  const delta = target-previous;
  if (Math.abs(delta)<.0002) return target;
  const rate = turn && delta*turn>0 ? 13 : 6;
  return previous + Math.max(-dt,Math.min(dt,delta*(1-Math.exp(-dt*rate))));
}

// The extra pitch on a close pass must unwind in the same second.
// Ease back to the normal return speed as the lens clears the wall.
function returnRate(lift: number) {
  'worklet';
  return 1.18 + 7 * Math.max(0, lift - 1);
}

export function sideViewClearance(faces: number[], cat: Vec3, previous: number, seconds: number,
  follow?: FollowPoint, base = 0, lanes?: Vec3[], restHeading?: number, turnLift = 0, yaw = 0, crossing = 0) {
  'worklet';
  // A short rear-on cut ends before the full lift clears the loop
  // baseline. Start rising with the shoulders and keep the side lens
  // on the straights and at the flag after the path is released.
  if (follow?.closeLoop) base = Math.max(base, LOOP_LIFT + .52*turnLift);
  const stride = !base && !follow?.finished && restHeading === undefined ? follow?.awayStride ?? 0 : 0;
  const amount = Math.max(0, Math.min(1, (stride-.48)/.48));
  const strideLift = .28 * amount * amount * (3 - 2*amount);
  const eyeX = yaw ? Math.sin(Math.PI/4+yaw) : Math.SQRT1_2;
  const eyeZ = yaw ? Math.cos(Math.PI/4+yaw) : Math.SQRT1_2;
  // During a loop either the head or the tail can hide the entire
  // stride. Open the lens on the depth axis, leaving the room bearing
  // alone. Ignore short steps and let the existing release ease down.
  if (follow?.closeLoop && !follow.finished && restHeading === undefined) {
    const dx = cat[0] - (follow.strideX ?? cat[0]);
    const dz = cat[2] - (follow.strideZ ?? cat[2]);
    const travel = Math.hypot(dx,dz);
    // The stride lags the shoulders by about a tenth of a second.
    // Look one bend ahead as they turn into the sight line. Hold the
    // existing lift through the crossing instead of chasing their yaw.
    const bend = Math.max(-.55,Math.min(.55,2*(follow.bend ?? 0)));
    const along = dx*eyeX+dz*eyeZ;
    const ahead = bend ? along*Math.cos(bend)+(dz*eyeX-dx*eyeZ)*Math.sin(bend) : along;
    const depth = Math.max(Math.abs(along),Math.abs(ahead)) / Math.max(.001,travel);
    const endOn = Math.max(0, Math.min(1, (depth-.57)/.28, (travel-.09)/.08));
    // On a retreat the tail covers the rear feet. Raise the lens a
    // few degrees farther while the cat crosses the viewing axis.
    const retreat = Math.max(0, Math.min(1, -along / Math.max(.001, travel)));
    const lift = LOOP_LIFT + Math.max(.30*endOn*endOn*(3-2*endOn),(.46+.13*retreat)*crossing);
    base = Math.max(base, Math.min(lift, previous + (1.10+.25*crossing)*Math.min(1/15,seconds)));
  }
  let goal = Math.max(base, strideLift, turnLift, sideViewGoal(faces, cat, follow, restHeading, eyeX, eyeZ));
  // Only current positions can block the lens. The lower silhouette
  // of the dog matters when she passes directly in front of the cat.
  if (lanes) for (let i=0; i<3 && i<lanes.length; i++) {
    const p = lanes[i], x = p[0]-cat[0], z = p[2]-cat[2];
    const depth = x*eyeX+z*eyeZ, lateral = x*eyeZ-z*eyeX;
    if (depth <= .25 || depth > 3.8 || Math.abs(lateral) >= 1.48) continue;
    const dog = i === 2;
    // At sprint speed the nose arrives about one filtered stride
    // before the centre. Start opening the lens on approach only.
    const stride = !dog && follow ? Math.sign(lateral)*(
      (cat[0]-(follow.strideX ?? follow.x))*eyeZ - (cat[2]-(follow.strideZ ?? follow.z))*eyeX) : 0;
    const across = Math.max(0, Math.abs(lateral)-Math.min(.33, Math.max(0,stride)));
    if (across >= 1.15) continue;
    // The full height only matters on a head-on crossing. At the
    // shoulder the head is already clear of the projected running cat.
    const shoulder = Math.max(0, Math.min(1, (across-.26)/.30));
    const rise = p[1]+(dog ? .50 : 1.78-.34*shoulder)-cat[1];
    const margin = dog ? .22 : .36-.12*shoulder;
    const pitch = Math.min(FOLLOW_PITCH, Math.atan2(rise, Math.max(.1, depth-margin)));
    const cover = dog ? Math.max(0, Math.min(1, (.95-depth)/.24, (.68-across)/.36, (depth-.25)/.28))
      : Math.min(1, (1.15-across)/.58, (depth-.25)/.28);
    let lift = cover*(pitch-ROOM_PITCH)/(TOP_PITCH-ROOM_PITCH);
    // Keep the full lead while approaching a walker. After the cat
    // clears their centre by a body width and is still moving away
    // across the screen, ease back towards a three-quarter view.
    if (across > .35 && lift > .58 && stride < -.04*Math.SQRT1_2) lift = .58;
    goal = Math.max(goal, lift);
  }
  const dt = Math.min(1 / 15, Math.max(0, seconds));
  return Math.max(previous - dt * returnRate(previous), Math.min(previous + dt * 3, goal));
}

// A jamb can clear the sightline and cover it again in the same stride.
// Rise immediately, then let the hind feet pass before easing back down.
type SideTilt = { lift: number; release: number };
export function trackSideTilt(previous: SideTilt, target: number, seconds: number): SideTilt {
  'worklet';
  if (target >= previous.lift) {
    return target === previous.lift && !previous.release ? previous : { lift: target, release: 0 };
  }
  const dt = Math.min(1 / 15, Math.max(0, seconds));
  // A diagonal approach can briefly lose the corner between the nose
  // and hip rays. Even at full lift, bridge that gap before descending.
  // Skip the slow ramp here so the lens can still return in one second.
  if (previous.lift > 1.18 * (1 - .17) && previous.release < .25) {
    const elapsed = previous.release + dt;
    if (elapsed <= .06) return { lift: previous.lift, release: elapsed };
    const drop = returnRate(previous.lift) * (elapsed - .06);
    return { lift: Math.max(target, previous.lift - drop), release: .25 };
  }
  const release = Math.min(.25, previous.release + dt);
  // Integrate the linear speed ramp so the hold is independent of FPS.
  const start = Math.max(0, previous.release - .09);
  const end = Math.max(0, release - .09);
  const descent = (end * end - start * start) / .32 + Math.max(0, previous.release + dt - .25);
  const lift = Math.max(target, previous.lift - returnRate(previous.lift) * descent);
  return { lift, release: lift > 0 ? release : 0 };
}

export type RoomViewport = CareView & { width: number; height: number; sideYaw?: number };

// effectInView pads each horizontal edge by height * |yaw|. Reuse
// the list until either edge has moved by 2.5% of the viewport.
// Measure from the last cull so small steps accumulate across frames.
export function needsFurnitureCull(last: RoomViewport | undefined, view: RoomViewport) {
  'worklet';
  const { width, height, scale, x, y, sideYaw = 0 } = view;
  if (!last || scale !== last.scale || width !== last.width || height !== last.height) return true;
  const edge = height * Math.abs(Math.abs(sideYaw) - Math.abs(last.sideYaw ?? 0));
  return Math.abs(x - last.x) + edge > .025 * width || Math.abs(y - last.y) > .025 * height;
}

export type ApartmentLens = CareView & { manual?: CareView; topDown?: boolean; inkView?: string; sideFollow?: boolean };

// Filament calls us before drawing. The overlay should follow the last
// submitted frame, including the final one when the finger has lifted.
export function advanceInkPan(frame: { value: { submitted: number; reported: number } }, step: number) {
  'worklet';
  // Snapshot both numbers. Worklets Core writes through the previous
  // object's proxy, so comparing the objects after publication loses the report.
  const { submitted, reported } = frame.value;
  if (submitted === step && reported === step) return 0;
  const presented = step ? submitted : 0;
  frame.value = { submitted: step, reported: presented };
  return presented !== reported ? presented : 0;
}

// The render callback runs before Filament presents its frame. Allow both
// queued buffers to retire before placing touch markers over the new room.
export function advanceInkFrame(previous: { view?: string; frames: number }, view?: string, settled = true) {
  'worklet';
  if (view && !settled) return previous.view === view && !previous.frames ? previous : { view, frames: 0 };
  if (view !== previous.view) return { view, frames: view ? 1 : 0 };
  if (!view || previous.frames >= 3) return previous;
  return { view, frames: previous.frames + 1 };
}

// Ease a room choice, zoom and tilt together. Reversing starts from the
// last rendered pose. A touch or live edge pan takes over immediately.
export function stepInkCamera(previous: CareView & { chaseLift: number; inkView?: string; inkProgress: number },
  target: CareView, goal: number, view: string, seconds: number) {
  'worklet';
  if (!previous.inkView) return;
  if (previous.chaseLift === goal && previous.scale === target.scale &&
      previous.x === target.x && previous.y === target.y) return;
  const start = previous.inkView === view ? previous.inkProgress : 0;
  const progress = start + Math.min(1/15, Math.max(0, seconds)) / .15;
  if (progress >= 1 - 1e-6) return;
  // Remaining distance after smoothstep(t) is (1-t)^2 * (1+2t).
  const t = 1 - ((1-progress)/(1-start)) ** 2 * (1+2*progress)/(1+2*start);
  const frame = {
    x: previous.x + (target.x - previous.x) * t,
    y: previous.y + (target.y - previous.y) * t,
    scale: previous.scale + (target.scale - previous.scale) * t,
  };
  return { frame, progress, pitch: previous.chaseLift + (goal - previous.chaseLift) * t };
}

// Zoom the projection itself, keeping the UI's coordinate system at the
// unscaled viewport centre. Furniture picking uses the same transform.
export function zoomApartmentFrame(base: CareView, manual?: CareView): CareView {
  'worklet';
  if (!manual) return base;
  return { x: manual.x + manual.scale * base.x, y: manual.y + manual.scale * base.y,
    scale: manual.scale * base.scale };
}

export function zoomApartmentPoint(x: number, y: number, width: number, height: number, manual?: CareView) {
  if (!manual) return { x, y };
  return { x: width / 2 + manual.x + (x - width / 2) * manual.scale,
    y: height / 2 + manual.y + (y - height / 2) * manual.scale };
}

// Cache boxes in the ordinary room view. When replaying from one side,
// a corner of the rotated viewport can extend past its horizontal bounds.
export function effectBounds({ min, max }: CollisionBox) {
  const left = projectWorld([min[0], 0, max[2]], 1).x;
  const right = projectWorld([max[0], 0, min[2]], 1).x;
  const top = projectWorld([min[0], max[1], min[2]], 1).y;
  const bottom = projectWorld([max[0], min[1], max[2]], 1).y;
  return { left, right, top, bottom };
}

export function effectInView(bounds: ReturnType<typeof effectBounds>, frame: RoomViewport) {
  'worklet';
  const { x, y, width, height, scale } = frame;
  if (!width || !height) return true;
  // Objects on the far plane project up to 16 / 90 closer to the centre.
  // Leave some extra space for the first visible frame of a fast swipe.
  const halfWidth = width * .62 + height * Math.abs(frame.sideYaw ?? 0), halfHeight = height * .62;
  const pixels = width * scale;
  return x + pixels * bounds.right >= -halfWidth && x + pixels * bounds.left <= halfWidth
    && y + pixels * bounds.bottom >= -halfHeight && y + pixels * bounds.top <= halfHeight;
}

// A window illuminates a rounded patch on the floor, narrowing toward
// the opening. Project its footprint and the opening separately: a tall
// box around both would keep distant rooms in several extra shadow passes.
export function windowShadowBounds(x: number, y: number, z: number, dx: number, dy: number, dz: number) {
  const roof = dy < -.9;
  const reach = roof ? 0 : 2.4;
  const radius = (roof ? 2.7 : 2.05) / ROOM_SPAN;
  const floor = projectWorld([x + dx * reach, FLOOR_Y, z + dz * reach], 1);
  const opening = projectWorld([x, y, z], 1);
  const sill = (roof ? .65 : 1.25) / ROOM_SPAN;
  return {
    left: Math.min(floor.x - radius, opening.x - sill),
    right: Math.max(floor.x + radius, opening.x + sill),
    top: Math.min(floor.y - radius * elevation - vertical / ROOM_SPAN, opening.y - sill * elevation),
    bottom: Math.max(floor.y + radius * elevation, opening.y + sill * elevation),
  };
}

// Reserve space for limbs, held objects and nearby shadows. Simulation stays
// live outside these limits so the first frame back uses the current pose.
export function actorInView(point: Vec3, height: number, frame: RoomViewport) {
  'worklet';
  if (!frame.width || !frame.height) return true;
  const base = projectWorld(point, 1);
  const pixels = frame.width * frame.scale;
  const padding = pixels * 1.15 / ROOM_SPAN;
  const x = frame.x + base.x * pixels, y = frame.y + base.y * pixels;
  return Math.abs(x) <= frame.width * .62 + frame.height * Math.abs(frame.sideYaw ?? 0) + padding && y >= -frame.height * .62 - padding
    && y <= frame.height * .62 + padding + height * vertical * pixels / ROOM_SPAN;
}

export function apartmentGroundY(width: number, height: number, scale: number) {
  'worklet';
  return apartmentFrame(width, height).y * scale / APARTMENT_ZOOM;
}

// Intersect the actual perspective ray with the slab. At apartment scale,
// treating the image as orthographic can miss the nearest corners by a metre.
export function unprojectApartmentFloor(x: number, y: number, frame: CareView, width: number, height: number, topDown = false) {
  const groundY = apartmentGroundY(width, height, frame.scale);
  const units = ROOM_SPAN / (width * frame.scale);
  const rise = ROOM_CAMERA_DISTANCE * (topDown ? topElevation : elevation);
  const up = topDown ? topVertical : vertical;
  const eyeHeight = ROOM_CAMERA_TARGET[1] + rise + groundY * units * up;
  const down = y - height / 2;
  const depth = (eyeHeight - FLOOR_Y) / (rise + down * units * up);
  return unprojectFloor({
    x: (x - width / 2) * depth - frame.x,
    y: down * depth - frame.y,
  }, FLOOR_Y, width * frame.scale, topDown);
}

// Walls, culling and follow targets use the original room coordinates.
// Only the extra vertical distance of a pan depends on camera elevation.
export function sideFrameY(y: number, groundY: number) {
  'worklet';
  return groundY + (y - groundY) * elevation / topElevation;
}

// Limit the angular speed, including when a second tap reverses the move.
export function approachCameraPitch(previous: number, target: number, seconds: number) {
  'worklet';
  if (!Number.isFinite(previous)) return target;
  const step = Math.min(1 / 15, Math.max(0, seconds)) / .15;
  return previous < target ? Math.min(target, previous + step) : Math.max(target, previous - step);
}

export type RoomProjection = { aspect: number; zoom: number; range: number };

/** Reuse the last projection of this camera while translating the view. */
export function configureRoomCamera(camera: {
  setProjection: (fov: number, aspect: number, near: number, far: number, direction: 'vertical') => void;
  lookAt: (eye: Vec3, target: Vec3, up: Vec3) => void;
}, aspect: number, focus?: CareView, width = 1, groundY?: number, projection?: RoomProjection, chaseLift = 0, yaw = 0): RoomProjection {
  'worklet';
  // Keep the entire room inside Filament's default 100-unit lighting range.
  const distance = ROOM_CAMERA_DISTANCE;
  const zoom = focus?.scale ?? 1;
  const range = groundY !== undefined || (zoom <= 1.1 && (focus?.x || focus?.y)) ? 16 : 8;
  if (projection?.aspect !== aspect || projection.zoom !== zoom || projection.range !== range) {
    // Distant perspective avoids Filament's orthographic local-light culling seams.
    const fov = 2 * Math.atan(ROOM_SPAN / (2 * aspect * distance * zoom)) * 180 / Math.PI;
    // The native binding needs its fifth argument, despite the four-argument TS declaration.
    camera.setProjection(fov, aspect, distance - range, distance + range, 'vertical');
    projection = { aspect, zoom, range };
  }
  // A ground offset still moves the lens at the exact origin. Skipping it
  // there shifts the apartment for the single frame a pan crosses 0, 0.
  if (!focus || !chaseLift && !groundY && zoom === 1 && !focus.x && !focus.y) {
    camera.lookAt(ROOM_CAMERA_EYE, ROOM_CAMERA_TARGET, [0, 1, 0]);
    return projection;
  }
  // Translate both ends along screen right and down. This preserves the
  // lighting range, viewing direction and projected room menu coordinates.
  const units = -ROOM_SPAN / (Math.max(1, width) * zoom);
  const right = focus.x * units * Math.SQRT1_2;
  if (groundY !== undefined) {
    // Follow the floor plane rather than a vertical screen plane. This keeps
    // the lens at constant height and distance over even the farthest rooms.
    const slope = ROOM_CAMERA_EYE[1] - ROOM_CAMERA_TARGET[1];
    const along = (focus.y - groundY) * units * Math.SQRT1_2 * distance / slope;
    // Shift the editing dock and manual pan in the screen plane of the current
    // pitch. The floor focus then stays under the finger through the whole
    // tilt, including when a high wall calls for a steeper follow angle.
    const pitch = roomPitch(chaseLift);
    const eyeX = yaw ? Math.sin(Math.PI/4+yaw) : Math.SQRT1_2;
    const eyeZ = yaw ? Math.cos(Math.PI/4+yaw) : Math.SQRT1_2;
    // Rotate around the tracked floor point. Only the screen-space dock
    // offset turns with the lens, so a change of side never moves the cat.
    const dock = groundY * units * Math.sin(pitch);
    const target: Vec3 = [right + along + dock*eyeX, ROOM_CAMERA_TARGET[1] - groundY * units * Math.cos(pitch), along - right + dock*eyeZ];
    const side = Math.cos(pitch) * distance;
    camera.lookAt([target[0] + side*eyeX, target[1] + Math.sin(pitch) * distance, target[2] + side*eyeZ], target, [0, 1, 0]);
    return projection;
  }
  const down = focus.y * units * Math.SQRT1_2 * ROOM_CAMERA_EYE[0] / distance;
  const across = down * (ROOM_CAMERA_EYE[1] - ROOM_CAMERA_TARGET[1]) / ROOM_CAMERA_EYE[0];
  const shift = (p: Vec3): Vec3 => [p[0] + right + across, p[1] - 2 * down, p[2] - right + across];
  camera.lookAt(shift(ROOM_CAMERA_EYE), shift(ROOM_CAMERA_TARGET), [0, 1, 0]);
  return projection;
}

/** The standing cat spans about two rig units. A gap between thresholds
 * keeps subpixel hairs from flickering during a slow pinch or camera ease. */
export function showCatFur(width: number, catScale: number, zoom: number, visible = false) {
  'worklet';
  const height = 2 * catScale * width * zoom / ROOM_SPAN;
  return height >= (visible ? 78 : 96);
}

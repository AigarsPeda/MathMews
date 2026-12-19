/** Check the shipped meshes in the two furnished bedrooms, including the return motion. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { enableActorCrossfade, load, openAnimatedModel } from './check-cat-turning.mjs';

const { createPackLayout, PACK_FRAME } = load('@/utils/room-pack');
const { ROOM_CAT_SIZE, ROOM_OBJECT_SCALE } = load('@/constants/room-scale');
const { buildNativeRoomWorld, FLOOR_Y } = load('@/utils/native-room-world');
const { apartmentObjects } = load('@/utils/apartment-world');
const { householdFloor } = load('@/utils/household');
const { nextBeat } = load('@/utils/household-routine');
const { beginScene, advanceScene, residentPoint } = load('@/utils/household-motion');
const { propsAt, handTargets } = load('@/utils/household-props');
const { bedTime, wakeTime, outfitAt } = load('@/utils/household-bedtime');
const { householdArms, reachHouseholdProps, climbPosture, braceOnSeat } = load('@/utils/native-household-arms');
const { householdLegs, plantHouseholdFeet, supportedFeet, residentRise } = load('@/utils/native-household-legs');

const cat = [8.25, FLOOR_Y, 4.2];
const point = (m, x = 0, y = 0, z = 0) => [0, 1, 2].map((k) => m[12 + k] + m[k] * x + m[k + 4] * y + m[k + 8] * z);
const local = (f, p) => {
  const x = p[0] - f.position[0],
    z = p[2] - f.position[2],
    c = Math.cos(f.front),
    s = Math.sin(f.front);
  return [(c * x - s * z) / f.scale, (p[1] - f.position[1]) / f.scale, (s * x + c * z) / f.scale];
};

function geometry(name) {
  const file = fs.readFileSync('assets/3d/household/' + name + '.glb');
  const end = 20 + file.readUInt32LE(12);
  const model = JSON.parse(file.subarray(20, end));
  function positions(index) {
    const a = model.accessors[index],
      view = model.bufferViews[a.bufferView];
    assert.equal(a.sparse, undefined);
    assert.equal(a.componentType, 5126);
    const start = end + 8 + (view.byteOffset ?? 0) + (a.byteOffset ?? 0);
    return Array.from({ length: a.count }, (_, i) =>
      [0, 1, 2].map((k) => file.readFloatLE(start + i * (view.byteStride ?? 12) + k * 4))
    );
  }
  return (node) => {
    const mesh = model.meshes[model.nodes.find((n) => n.name === node).mesh];
    const primitive = mesh.primitives[0];
    const vertices = positions(primitive.attributes.POSITION);
    if (!primitive.targets) return vertices;
    assert.deepEqual(mesh.extras.targetNames, ['Folded', 'Raised edge']);
    const [fold, lift] = primitive.targets.map((t) => positions(t.POSITION));
    return vertices.map(([x, y, z], i) => ({ x, y, z, fold: fold[i][1], lift: lift[i][1] }));
  };
}

function furnished(pack) {
  const placed = createPackLayout(pack, PACK_FRAME);
  const bedroom = buildNativeRoomWorld({
    ...PACK_FRAME,
    petSize: (ROOM_CAT_SIZE * PACK_FRAME.sizeScale) / ROOM_OBJECT_SCALE,
    decorations: placed.placedDecorations,
    toys: placed.placedToys,
    homeOffset: placed.roomPetOffset,
    layerOrder: placed.roomLayerOrder,
  });
  const floor = householdFloor(apartmentObjects({ bedroom }, 'livingRoom').objects);
  const clock = { worldMs: 23 * 3600000, realMs: 0, speed: 1 };
  const { scene, schedule } = nextBeat(floor, cat, clock, undefined, undefined, undefined, 0);
  const morning = (pet) =>
    nextBeat(floor, pet, { ...clock, worldMs: 30 * 3600000 }, schedule, scene, beginScene(scene), 0).scene;
  const wake = morning(cat);
  for (const id of ['alex', 'mia']) {
    const trip = wake.trips[id],
      front = trip.errand.night.station.fixture.front;
    assert.equal(trip.errand.night.kind, 'wake');
    const side = trip.facing - front;
    if (pack === 'suiteModernBedroom' || id === 'alex') {
      assert.ok(
        Math.abs(side - ((id === 'alex' ? -1 : 1) * Math.PI) / 2) < 0.001,
        'missing side exit ' + pack + ' ' + id
      );
      // A cat can occupy the only clear side exit before the alarm.
      const blocked = morning(trip.goal).trips[id];
      assert.ok(planar(blocked.goal, trip.goal) > 0.67, 'occupied landing');
      assert.equal(blocked.facing, front, 'turning into the cat');
    } else {
      assert.equal(side, 0, 'unreachable landing behind the wardrobe');
    }
    assert.equal(trip.path.length, 1, 'walking in bed');
  }
  return { floor, scene, wake };
}

const planar = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
const distance = (a, b) => Math.hypot(...a.map((v, k) => v - b[k]));
const props = geometry('props');
const layouts = ['suiteBedroom', 'suiteModernBedroom'].map(furnished);
enableActorCrossfade();
for (const id of ['alex', 'mia']) {
  const mia = id === 'mia',
    suffix = mia ? '.001' : '',
    label = mia ? 'Mia' : 'Alex';
  const { asset, transforms: m, rootEntity, animator } = openAnimatedModel('assets/3d/household/' + id + '.glb');
  const mesh = geometry(id);
  const legs = householdLegs(asset, m, suffix),
    arms = householdArms(asset, m, suffix);
  const I = m.createIdentityMatrix();
  const world = (n) => m.getWorldTransform(asset.getFirstEntityByName(n + suffix)).data;
  const quilt = props('Prop Duvet' + label);
  const outside = quilt.filter((p) => p.x * (mia ? 1 : -1) > 0.421);
  assert.ok(outside.length > 20);
  // Check real sleeves, fingers, trousers and shoes against the moving panel.
  const parts = [
    'Cup',
    'Palm-1',
    'Sleeve1',
    'Sleeve-1',
    'Forearm1',
    'Forearm-1',
    'Thigh1',
    'Thigh-1',
    'Shin1',
    'Shin-1',
    'Foot1',
    'Foot-1',
  ].map((name) => {
    const day = mesh(name + suffix + ' surface');
    const hand = name === 'Cup' || name === 'Palm-1';
    return {
      name,
      day,
      night: hand ? day : mesh('Night ' + name + ' surface' + suffix),
      mask: /^(Foot|Thigh|Shin)/.test(name) ? 2 : 4,
    };
  });
  for (const { floor, scene: original, wake } of layouts) {
    const stations = original.inventory.stations;
    const bed = stations.beds[id],
      closet = stations.closet;
    assert.ok(bed && closet);
    const drawer = closet.fixture.name === 'bedroomNightstand';
    for (const kind of drawer ? ['change', 'dress', 'sleep', 'wake'] : ['sleep', 'wake']) {
      const lying = kind === 'sleep' || kind === 'wake';
      const station = lying ? bed : closet,
        f = station.fixture;
      const waking = kind === 'wake';
      const duration = waking ? wake.trips[id].errand.night.duration : lying ? 8 : mia ? 10.4 : 9.6;
      const night = waking ? wake.trips[id].errand.night : { kind, station, duration, person: id };
      const trip = waking
        ? wake.trips[id]
        : {
            ...(lying ? original.trips[id] : { activity: 'stretch' }),
            path: [station.goal],
            goal: station.goal,
            facing: f.front + (lying ? 0 : Math.PI),
            errand: { night },
          };
      const scene = {
        ...original,
        night: kind === 'sleep',
        trips: { ...original.trips, [id]: trip },
        inventory: { ...original.inventory, nightwear: { [id]: kind !== 'change' } },
      };
      const moves = trip.sit?.climb?.transfers;
      if (waking) assert.ok(moves?.length >= 3);
      let state = beginScene(scene, waking ? beginScene(original) : undefined);
      let previousRoot,
        previousFeet,
        previousTime,
        contacts = 0,
        slip = 0,
        footJump = 0,
        landing = 0;
      let previous,
        inside = 0,
        settled = 0,
        highestJump = 0;
      for (let i = 0; i < duration * 30; i++) {
        state = advanceScene(scene, state, 1 / 30, cat);
        const actor = state.actors[id],
          u = bedTime(night, actor.elapsed);
        const at = [...residentPoint(trip, actor, id)];
        const rise = residentRise(actor, at, floor.rugs);
        const { result, appliance } = propsAt(scene, state, { [id]: rise });
        animator.applyAnimation(0, actor.sample);
        if (actor.fade < 1) animator.applyCrossFade(0, actor.previous, actor.fade);
        if (actor.feet) plantHouseholdFeet(m, I, legs, supportedFeet(actor.feet, at, actor.heading, rise, floor.rugs));
        at[1] += rise;
        if (actor.brace) climbPosture(m, arms, actor.brace);
        const hand = handTargets(trip, actor, result);
        if (hand) reachHouseholdProps(m, I, arms, legs, hand, at, actor.heading);
        if (actor.brace) {
          const climb = trip.sit.climb;
          braceOnSeat(m, arms, legs, at, actor.heading, climb.brace, climb.inset, actor.brace, false);
        }
        m.setTransform(rootEntity, I.rotate(actor.heading, [0, 1, 0]).translate(at));
        const context = [id, kind, f.name, i].join(' ');
        const joints = ['Head', 'Cup', 'Palm-1', 'Forearm1', 'Forearm-1'].map((name) => point(world(name)));
        if (previous)
          joints.forEach((v, j) => {
            highestJump = Math.max(highestJump, Math.hypot(...v.map((x, k) => x - previous[j][k])));
          });
        previous = joints;
        if (!lying) {
          const outfit = outfitAt(kind === 'dress', night, actor.elapsed);
          const panel = 0.34 + 0.45 * (appliance?.doorOpen ?? 0);
          for (const part of parts) {
            const matrix = world(part.name);
            for (const vertex of outfit & part.mask ? part.night : part.day) {
              const [x, y, z] = local(f, point(matrix, ...vertex));
              if (Math.abs(x) < 0.347 && y > 0.191 && y < 0.574 && Math.abs(z - panel) < 0.023) {
                if (!inside) console.log(context, part.name, x, y, z, panel);
                inside++;
              }
            }
          }
          continue;
        }
        if (waking) {
          const time = wakeTime(night, actor.elapsed);
          const feet = [-1, 1].map((side) => point(world('Foot' + side), 0, -6, 36));
          const move = moves.find((step) => time >= step.start && time <= step.end);
          if (time <= moves[0].start) assert.ok(planar(at, bed.pillow) < 0.001, context + ' premature drift');
          if (time <= 6) {
            if (move) {
              assert.ok(hand?.bracing && hand.weight === 1, context + ' missing support');
              slip = Math.max(slip, distance(joints[1], move.right), distance(joints[2], move.left));
              contacts++;
            } else if (previousRoot && !moves.some((step) => step.end >= previousTime && step.end < time)) {
              assert.ok(planar(previousRoot, at) < 0.0001, context + ' unsupported slide');
            }
          }
          if (time > 5.85 && time < 6.15)
            feet.forEach((v, k) => {
              footJump = Math.max(footJump, distance(v, previousFeet[k]));
            });
          if (time >= 6 && actor.feet) {
            if (actor.brace === 1) {
              // Measure both palms against the actual edge throughout
              // descent, even on a rug that raises the feet early.
              const edge = trip.sit.climb.brace;
              const front = { ...f, position: edge, front: trip.facing, scale: 1 };
              for (const [j, side] of [
                [1, 1],
                [2, -1],
              ]) {
                const contact = local(front, joints[j]);
                const target = [side * (mia ? 0.231 : 0.247), 0.027, trip.sit.climb.inset - 0.038];
                slip = Math.max(slip, distance(contact, target));
              }
              contacts++;
            }
            // After clearing the rim the toes meet the floor first.
            // At least one sole must bear weight before the hands let go.
            const gap = [-1, 1].map((side) => {
              const foot = world('Foot' + side);
              const sole = point(foot, 0, -18, foot[9] < 0 ? 47.55 : -13.9);
              const base = point(foot);
              return sole[1] - FLOOR_Y - residentRise({ seated: 0 }, base, floor.rugs);
            });
            assert.ok(Math.min(...gap) > -0.004, context + ' foot below floor ' + gap);
            if (actor.brace < 0.999) {
              assert.ok(Math.min(...gap) < 0.004, context + ' released both hands before landing ' + gap);
              landing++;
            }
          }
          previousFeet = feet;
          previousTime = time;
          previousRoot = at;
        }
        const duvet = result['Duvet' + label];
        const [fold, lift] = duvet.folds;
        const height = (p) => duvet.p[1] + (p.y + p.fold * fold + p.lift * lift) * duvet.stretch[1];
        const rim = f.position[1] + 0.58 * f.scale;
        assert.ok(
          outside.every((p) => height(p) - rim < 0.036),
          context + ' floating hem'
        );
        if (u >= 2) {
          const hip = point(world('Body'))[1];
          assert.ok(
            hip >= rim + 0.065 && hip < bed.pillow[1] + 0.117 + (hand?.bracing ? 0.034 : 0),
            context + ' unsupported pelvis'
          );
        }
        if (u < 4.31) continue;
        const resting = u >= 5.96;
        if (resting) settled++;
        const clear = (p, radius, label) => {
          const [dx, , z] = local({ ...f, position: duvet.p }, p);
          const x = (dx * f.scale) / duvet.stretch[0];
          // A foot can still be outside the moving edge while lifting
          // the quilt. Once covered, even the underside must clear it.
          if (!resting && Math.abs(x) > 0.418) return;
          const near = quilt.filter((v) => Math.hypot(v.x - x, v.z - z) < 0.042);
          assert.ok(near.length && near.every((v) => height(v) > p[1] + radius), context + ' exposed ' + label);
        };
        for (const side of [-1, 1]) {
          const foot = world('Foot' + side);
          const heel = local(f, point(foot, 0, -3, -19));
          if (resting) {
            assert.ok(heel[1] > 0.577 && heel[1] < 0.645, context + ' heel ' + heel);
            clear(point(world(side === 1 ? 'Cup' : 'Palm-1')), 0.044, 'palm');
          }
          clear(point(foot, 0, -6, 36), 0.051, 'toe');
        }
      }
      assert.equal(inside, 0, id + ' ' + kind + ' drawer intersections');
      if (lying) assert.ok(settled > 0);
      if (waking) {
        console.log(
          label,
          f.name,
          contacts,
          'supported frames, palm error',
          (slip * 1000).toFixed(2),
          'mm, toe motion at clip change',
          (footJump * 1000).toFixed(2),
          'mm/frame'
        );
        assert.ok(contacts > 30 && slip < 0.003, 'palm slip ' + slip);
        assert.ok(landing > 20, 'no supported step');
        assert.ok(footJump < 0.012, 'foot jump ' + footJump);
        assert.ok(state.actors[id].done && planar(previousRoot, trip.goal) < 0.001, 'missed landing');
      }
      assert.ok(highestJump < 0.095, id + ' ' + kind + ' jump ' + highestJump);
      console.log(label, kind, f.name, 'checked', Math.ceil(duration * 30), 'frames');
    }
  }
}

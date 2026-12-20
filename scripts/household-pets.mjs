import assert from 'node:assert/strict';

// Seeded, independent trips between the seven real room homes. Build routes
// lazily and reuse them across days, but never reuse movement state.
export function petRoutes(load, rooms) {
  const { apartmentRoute } = load('@/utils/apartment-route');
  const { apartmentOffset, translated } = load('@/utils/apartment-world');
  const cache = new Map();
  const homes = Object.keys(rooms)
    .filter((name) => name !== 'livingRoom')
    .concat('livingRoom');
  const home = (room) => translated(rooms[room].home, apartmentOffset(room));
  function journey(from, to) {
    const key = from + '-' + to;
    if (!cache.has(key)) {
      const route = apartmentRoute(rooms, from, to, rooms[from].home);
      assert.ok(!route.blocked && !route.legs, key);
      cache.set(key, { ...route, path: route.path.map((p) => translated(p, apartmentOffset(from))) });
    }
    return cache.get(key);
  }
  const scale = +rooms.livingRoom.catScale.toFixed(6);
  const { catWalkTiming, catTravelProgress, catPathPoint, catPathCosts, catPacedPath } = load(
    '@/utils/native-cat-locomotion'
  );
  const { catPassage, residentLanes } = load('@/utils/native-cat-traffic');
  const { catFloorRoute, catPassageMap } = load('@/utils/household');
  const { residentPoint } = load('@/utils/household-motion');
  const gap = (p, q) => Math.hypot(p[0] - q[0], p[2] - q[2]);
  return function newDay(floor, layout, day, dt) {
    const map = catPassageMap(floor);
    let rng = day * 1234567 + layout.charCodeAt(0) * 18737;
    const rand = () => (rng = (Math.imul(1664525, rng) + 1013904223) >>> 0) / 4294967296;
    let place = 'livingRoom',
      cat = home(place),
      dest,
      route,
      eta = 0,
      wait = 1 + rand() * 3;
    let trail = [],
      pass,
      stopped = 0,
      cool = 0;
    let walked = 0,
      journeys = 0,
      dogDistance = 0,
      still = 0;
    // An autonomous cat may choose a new destination when the aisle closes.
    // Player orders retain their goal in NativeCatActor.
    function choose(lanes) {
      const opts = homes.filter((n) => n !== place && n !== dest);
      for (let i = opts.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [opts[i], opts[j]] = [opts[j], opts[i]];
      }
      let best,
        cost = Infinity;
      for (let room of opts) {
        const initial = journey(place, room);

        if (gap(initial.path[0], cat) > 0.001) continue;
        let score = 0;
        for (const p of lanes) {
          if (gap(p, initial.path.at(-1)) < 2.1) score += 3;
          if (initial.path.some((q) => gap(p, q) < 1.02)) score++;
        }
        if (score < cost) {
          best = initial;
          cost = score;
        }
        if (!score) break;
      }
      if (cost > 0) {
        for (const room of opts) {
          const goal = home(room);
          if (lanes.some((p) => gap(goal, p) < 1.1) || gap(goal, cat) < 1.8) continue;
          const raw = catFloorRoute(floor, cat, goal, lanes.slice(0, 3));
          if (!raw) continue;
          const path = catPacedPath(raw, scale);
          best = { path, ...catWalkTiming(path, scale, 'trot'), apartment: room };
          break;
        }
      }
      if (!best && trail.length > 6) {
        const path = [cat, ...trail.slice(0, -1).reverse()];
        if (gap(path.at(-1), home(place)) < 0.001)
          best = { path, ...catWalkTiming(path, scale, 'trot'), apartment: place };
      }
      if (!best) return;
      if (!route) trail = [cat];
      route = best;
      dest = route.apartment;
      route.costs ??= catPathCosts(route.path, route.paces);
      eta = 0;
      pass = undefined;
      stopped = 0;
    }
    function walk(lanes) {
      if (!route) {
        if ((wait -= dt) > 0) return;
        choose(lanes);
        if (!route) {
          wait = 0.7;
          return;
        }
      }
      if (cool > 0) {
        cool -= dt;
        return;
      }
      const r = route;
      const sample = (t) => catPathPoint(r.path, catTravelProgress(t, r.duration, r.ramp), r.paces, r.costs);
      const move = catPassage(pass, sample, eta, r.duration, dt, lanes, map);

      pass = move.state;
      eta = move.elapsed;
      const q = move.position;
      const prevP = cat;
      walked += gap(q, cat);
      cat = q;
      stopped = gap(prevP, q) < 0.001 ? stopped + dt : 0;
      if (gap(trail.at(-1), cat) > 0.08) trail.push(cat);
      if (stopped > 0.65) {
        const old = route;
        choose(lanes);
        if (old !== route) {
          cool = 0.55;
          return;
        }
        stopped = 0;
      }
      if (eta >= r.duration) {
        journeys++;
        place = dest;
        route = undefined;
        wait = 1.5 + rand() * 7;
      }
    }

    return {
      start: cat,
      step(scene, state) {
        const before = cat;
        walk(
          residentLanes(
            scene,
            state,
            ['alex', 'mia', 'maple'].map((id) => residentPoint(scene.trips[id], state.actors[id], id))
          )
        );
        const distance = gap(cat, before);
        still = distance < 0.00001 ? still + dt : 0;
        assert.ok(still < 10, 'cat stuck in the aisle');
        assert.ok(distance < dt * 3, 'cat teleported');
        return cat;
      },
      check(scene, previous, state) {
        const dog = residentPoint(scene.trips.maple, state.actors.maple, 'maple');
        assert.ok(gap(dog, cat) > 0.54, 'Maple crossed the cat');
        dogDistance += gap(previous, state.actors.maple.position);
      },
      finish() {
        console.log(layout, day, journeys, 'trips, cat', walked.toFixed(1), 'm, dog', dogDistance.toFixed(1), 'm');
        assert.ok(journeys >= 20 && walked > 100 && dogDistance > 50);
      },
    };
  };
}

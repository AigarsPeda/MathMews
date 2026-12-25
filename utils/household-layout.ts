import {
  detour,
  planScene,
  residents,
  sharedTask,
  routeCovered,
  sweepObstructed,
  type Floor,
  type Group,
  type Scene,
  type Trip,
} from '@/utils/household';
import { nightStations, type NightStations, type NightTask } from '@/utils/household-bedtime';
import type { Resident } from '@/utils/household-day';
import { beginScene, type Playback } from '@/utils/household-motion';
import { propsAt } from '@/utils/household-props';
import { furnishing, type Errand, type Item, type Schedule, type Spot } from '@/utils/household-routine';
import { redirectWalk } from '@/utils/household-steps';
import type { Vec3 } from '@/utils/native-room-geometry';

// Rebuilding a room can create new objects with the same placement.
function samePlacement(a: unknown, b: unknown) {
  return a === b || JSON.stringify(a) === JSON.stringify(b);
}

function relocateNight(task: NightTask, stations?: NightStations): NightTask | undefined {
  switch (task.kind) {
    case 'wake':
    case 'sleep': {
      if (task.station.fixture.kind === 'sofa') return task;
      const bed = stations?.beds[task.person];
      return bed && { ...task, station: bed };
    }
    default: {
      const station = task.kind === 'brush' ? stations?.basin : stations?.closet;
      return station && { ...task, station };
    }
  }
}

// An edit is not a new beat. Retain the current hand-off, future jobs,
// and exact foot contacts for everyone whose route remains usable.
export function rearrangeHousehold(
  previous: Floor,
  floor: Floor,
  scene: Scene,
  frame: Playback,
  schedule: Schedule,
  cat: Vec3
) {
  const fixturesChanged = !samePlacement(previous.fixtures, floor.fixtures);
  const targetMoved = (job?: Errand) => {
    const task = job?.task;
    if (!task?.targetId || job?.stop[1] === 'take' || job?.stop[1] === 'put') return false;
    const ids = task.action === 'watch' ? [task.sofaId, task.screenId] : [task.targetId];
    return ids.some((id) => {
      const matches = (o: Floor['targets'][number]) => o.id === id && o.room === task.room;
      return !samePlacement(previous.targets.find(matches), floor.targets.find(matches));
    });
  };
  if (
    !fixturesChanged &&
    !residents.some((id) => targetMoved(scene.trips[id].errand)) &&
    !floor.adult.some((v, i) => previous.adult[i] !== v || previous.dog[i] !== floor.dog[i]) &&
    samePlacement(previous.rugs, floor.rugs)
  )
    return;

  const layout = fixturesChanged ? furnishing(floor, cat) : schedule.layout;
  const stations = fixturesChanged ? nightStations(floor) : scene.inventory.stations;
  const moved = new Map<string, Spot | undefined>();
  const bind = (before?: Spot, after?: Spot) => {
    if (before && !samePlacement(before, after)) moved.set(JSON.stringify(before.point), after);
  };
  if (fixturesChanged) {
    const old = schedule.layout;
    for (const key of Object.keys({ ...old.spares, ...old.homes }) as Item[])
      bind(old.homes[key] ?? old.spares[key], layout.homes[key] ?? layout.spares[key]);
    bind(old.stove, layout.stove);
    for (const key of ['seats', 'slots'] as const)
      old.meal?.[key].forEach((spot, i) => bind(spot, layout.meal?.[key][i]));
  }
  const relocate = (spot: Spot) => {
    const key = JSON.stringify(spot.point);
    return moved.has(key) ? moved.get(key) : spot;
  };
  const locations = { ...scene.inventory.locations };
  for (const key of Object.keys(locations) as Item[]) {
    const value = locations[key];
    if (
      typeof value === 'string' &&
      !layout.homes[key] &&
      !layout.spares[key] &&
      (schedule.layout.homes[key] || schedule.layout.spares[key])
    )
      delete locations[key];
    if (value && typeof value !== 'string') locations[key] = relocate(value);
  }
  for (const key of Object.keys(layout.homes) as Item[]) locations[key] ??= layout.homes[key];
  const inventory = { ...scene.inventory, locations, stations, rack: layout.rack };
  function update(job: Errand): Errand {
    if (!fixturesChanged) return job;
    const nextJob = job.nextJob && update(job.nextJob);
    const spot = job.spot && relocate(job.spot);
    const night = job.night && relocateNight(job.night, stations);
    // A replacement cupboard is fine for borrowing tools. A replacement
    // appliance or desk cannot stand in for the one the player tapped.
    const target = job.task?.targetId;
    if (
      (job.spot && !spot) ||
      (target && job.spot?.id === target && job.spot.room === job.task?.room && spot?.id !== target) ||
      (job.night && !night) ||
      (job.task?.targetId && night && night.station.fixture.id !== job.task.targetId)
    ) {
      return job.task
        ? { ...job, spot: undefined, night: undefined, unavailable: true, nextJob }
        : { stop: [job.stop[0], 'look'], nextJob };
    }
    return { ...job, spot, night: samePlacement(night?.station, job.night?.station) ? job.night : night, nextJob };
  }
  const queue = fixturesChanged
    ? schedule.queue.map((beat) => ({ ...beat, alex: update(beat.alex), mia: update(beat.mia) }))
    : schedule.queue;
  const active: Partial<Group<Trip>> = {};
  const jobs: Partial<Group<Errand>> = {};
  const tasks = { ...schedule.agenda.tasks };
  const actors = { ...frame.actors };
  const positions = { alex: actors.alex.position, mia: actors.mia.position, maple: actors.maple.position };
  const changed: Resident[] = [];
  for (const id of residents) {
    const trip = scene.trips[id],
      actor = actors[id];
    const job = trip.errand && update(trip.errand);
    jobs[id] = job;
    tasks[id] = job?.stop ?? [trip.sit?.room ?? tasks[id][0], trip.activity];
    const sofa = trip.sit?.sofa;
    const seatMoved =
      fixturesChanged &&
      sofa &&
      !floor.fixtures.some(
        (f) => f.position.every((v, k) => v === sofa[k]) && previous.fixtures.some((old) => samePlacement(old, f))
      );
    const obstructed = trip.activity === 'sweep' && !actor.done && sweepObstructed(previous, floor, trip);
    const movedTarget =
      targetMoved(job) ||
      obstructed ||
      seatMoved ||
      job?.spot !== trip.errand?.spot ||
      job?.night !== trip.errand?.night;
    const covered = routeCovered(previous, floor, id, trip.path, actor.position, actor.next);
    if (!movedTarget && !covered) {
      active[id] = { ...trip, errand: job };
      continue;
    }
    if (!movedTarget && actor.walk) {
      const reroute = redirectWalk(trip, actor.walk, (from) => {
        if (routeCovered(previous, floor, id, [from], actor.position)) return;
        return detour(floor, id, trip, from, []);
      });
      if (reroute) {
        active[id] = { ...trip, errand: job, path: reroute.path };
        actors[id] = { ...actor, walk: reroute.walk };
        continue;
      }
    }
    changed.push(id);
  }
  // Shared seats and place settings are a single reservation.
  if (sharedTask(scene.trips.alex.errand, scene.trips.mia.errand) && changed.some((id) => id !== 'maple')) {
    for (const id of ['alex', 'mia'] as const)
      if (active[id]) {
        delete active[id];
        changed.push(id);
      }
  }
  const next = changed.length
    ? planScene(floor, { ...schedule.agenda, tasks }, cat, positions, inventory, jobs, false, active, actors)
    : { ...scene, trips: active as Group<Trip>, inventory, sight: floor.sight };
  if (!next) return;
  if (changed.length) {
    next.independent = scene.independent;
    next.night = scene.night;
    next.overnight = scene.overnight;
    next.pendingCommand = scene.pendingCommand;
    const restart = beginScene(next, frame);
    for (const id of changed) {
      const actor = actors[id];
      if (actor.clip === 'sweep' && actor.elapsed && !actor.done && inventory.locations.Broom === id) {
        const { Broom, BroomHandle } = propsAt(scene, frame, undefined, previous.rugs).result;
        if (Broom && BroomHandle)
          next.trips[id].broomLift = {
            at: actor.clock,
            p: Broom.p,
            yaw: Broom.yaw,
            pitch: BroomHandle.pitch,
            roll: BroomHandle.roll,
          };
      }
      actors[id] = restart.actors[id];
    }
  }
  const playback = { ...frame, actors };
  return { scene: next, playback, schedule: { ...schedule, layout, queue } };
}

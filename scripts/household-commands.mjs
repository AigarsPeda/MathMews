import assert from 'node:assert/strict';

// Follow menu selections through the real scheduler and motion on furnished
// and empty floor plans. This includes all pickups, transfers and put-downs.
export function residentCommands(load, floor, objects, rooms) {
  const { PLAN_ROOMS } = load('@/constants/apartment-layout');
  const { FLOOR_Y } = load('@/utils/native-room-world');
  const { beginScene, advanceScene, avoidOccupant, residentPoint } = load('@/utils/household-motion');
  const { furnishing, nextBeat, queueHouseholdTask } = load('@/utils/household-routine');
  const { handTargets, propsAt } = load('@/utils/household-props');
  const { rearrangeHousehold } = load('@/utils/household-layout');
  const { householdActions, sharedChoices, taskTools } = load('@/utils/household-tasks');
  const { householdMenu } = load('@/components/pet/household-menu');
  const { nightStations } = load('@/utils/household-bedtime');
  const { roomAt, householdFloor } = load('@/utils/household');
  const time = { worldMs: 14 * 3600000, realMs: 0, speed: 1 };
  const cat = [9.7, FLOOR_Y, 5.1];
  const layout = furnishing(floor, cat);
  const stations = nightStations(floor);

  const night = { ...time, worldMs: 2 * 3600000 };
  function drive(world, commands, outcome = true, edit, clock = time) {
    let { scene, schedule } = nextBeat(world, cat, clock, undefined, undefined, undefined, 0);
    let frame = beginScene(scene);
    let results;
    const left = new Set(commands);
    const seen = new Map(commands.map((task) => [task, []]));
    for (const task of commands) schedule = queueHouseholdTask(schedule, task);
    let paired = false;
    const [first, second] = commands;
    const together = second && first.action === second.action && ['rest', 'watch', 'dine'].includes(first.action);
    for (let i = 0; i < 80; i++) {
      ({ scene, schedule, results } = nextBeat(world, cat, clock, schedule, scene, frame, 0));
      if (clock === night && i === 0) {
        for (const who of ['alex', 'mia']) {
          const chosen = commands.some((task) => task.person === who);
          assert.equal(scene.trips[who].errand.night.kind, chosen ? 'wake' : 'sleep');
          if (!chosen) assert.ok(scene.continuing[who]);
        }
      }
      for (const { task, success } of results) {
        assert.ok(left.delete(task), 'one result per request');
        assert.equal(success, outcome, JSON.stringify(task));
      }
      if (!left.size) {
        assert.equal(schedule.requests.length, 0);
        if (clock === night) assert.ok(scene.night, 'the regular night resumes');
        if (outcome && together) assert.ok(paired, 'both people used their places together');
        if (outcome)
          for (const task of commands) {
            const tool = taskTools[task.action];
            if (tool && !['work', 'cook'].includes(task.action))
              assert.deepEqual(scene.inventory.locations[tool], schedule.layout.homes[tool]);
          }
        return seen;
      }
      for (const person of ['alex', 'mia']) {
        const trip = scene.trips[person];
        const task = trip.errand?.task;
        if (!task || scene.continuing?.[person]) continue;
        assert.equal(person, task.person);
        if (task.action === 'dine' && outcome) assert.ok(trip.sit && trip.dining, 'uses a real chair');
        if (task.action === 'watch' && outcome) assert.equal(trip.screen.id, task.screenId);
        seen.get(task).push(trip.activity);
        if (!trip.errand.spot) assert.equal(roomAt(trip.path.at(-1))?.id, task.room);
        if (outcome && ['rest', 'book', 'sleep', 'lie', 'watch'].includes(task.action) && !trip.errand.spot) {
          const fixture = world.fixtures.find((o) => o.id === (task.sofaId ?? task.targetId) && o.room === task.room);
          assert.deepEqual(trip.sit.sofa, fixture.position);
        }
      }
      frame = beginScene(scene, frame);
      if (edit && scene.trips.alex.errand?.task) {
        const updated = rearrangeHousehold(world, edit, scene, frame, schedule, cat);
        assert.ok(updated, 'active target was edited');
        ({ scene, schedule, playback: frame } = updated);
        world = edit;
        edit = undefined;
      }
      for (let n = 0; n < 1200; n++) {
        frame = advanceScene(scene, frame, 1 / 15, cat);
        const active = scene.trips.alex.errand?.task;
        if (together && active && scene.trips.mia.errand?.task && frame.actors.alex.elapsed > 4 && frame.actors.mia.elapsed > 4 && !paired) {
          const { result, appliance } = propsAt(scene, frame);
          const { alex, mia } = scene.trips;
          if (active.action === 'watch') assert.equal(appliance.screen.id, active.screenId);
          if (active.action === 'dine') {
            assert.notDeepEqual(alex.sit.sofa, mia.sit.sofa);
            assert.deepEqual(result.PlateA.p, alex.dining.plate);
            assert.deepEqual(result.PlateB.p, mia.dining.plate);
            // Each eats at their own pace, so the first may have finished.
            assert.ok((result.SpoonA && result.FoodA) || (result.SpoonB && result.FoodB));
          }
          assert.ok(frame.actors.alex.seated && frame.actors.mia.seated);
          paired = true;
        }
        for (const person of ['alex', 'mia']) {
          const actor = frame.actors[person];
          const trip = scene.trips[person];
          const task = trip.errand?.task;
          if (!task || actor.clip !== trip.activity || actor.done) continue;
          if (trip.errand.night?.nap && actor.elapsed >= 9 && actor.elapsed < 9.1) {
            const p = residentPoint(trip, actor, person);
            assert.ok(Math.hypot(p[0] - trip.support[0], p[2] - trip.support[2]) < 0.02, 'lying on cushion');
          }
          if (actor.elapsed < 1.25 || actor.elapsed >= 1.35) continue;
          const { appliance, result } = propsAt(scene, frame);
          if (task.action === 'play') {
            const { toy } = appliance;
            assert.equal(toy.id, task.targetId);
            assert.ok(Math.hypot(...toy.offset) > 0.08);
            const hand = handTargets(trip, actor, result);
            for (const k of [0, 2]) assert.equal(hand.right[k], trip.contact[k] + toy.offset[k]);
          }
          if (trip.activity === 'cook') assert.ok(appliance.heat);
          if (trip.activity === 'work') assert.equal(handTargets(trip, actor, result).weight, 1);
        }
        if (frame.request === 'next') break;
        if (frame.request) ({ scene, playback: frame } = avoidOccupant(world, scene, frame, frame.request, cat));
      }
      assert.equal(frame.request, 'next');
      if (clock === night && i === 0) assert.ok(frame.seconds < 4.2);
      assert.ok(frame.seconds < 75);
    }
    assert.fail('lost request ' + JSON.stringify([...left]));
  }

  function pick(model, action, person, which = 0, world = floor) {
    const target = world.targets.filter((o) => o.model === model)[which];
    assert.ok(target, model);
    let assigned;
    const options = (room, targetId) => ({
      room,
      targetId,
      shared: sharedChoices(room, world, targetId),
      actions: householdActions(room, world, layout, stations, targetId),
    });
    const menu = householdMenu(
      {
        current: {
          options,
          assign: (task) => {
            assigned = task;
          },
        },
      },
      target.room,
      target.id,
      (key) => key.split('.').at(-1)
    );
    assert.ok(menu, model);
    const rows = menu.actions.filter((row) => row.label === action);
    assert.equal(rows.length, 1, model + ' ' + action);
    const choice = rows[0].choices.find((option) => option.label === person);
    assert.ok(choice, model + ' ' + action + ' ' + person);
    choice.onPress();
    assert.equal(assigned.person, person);
    assert.equal(assigned.action, action);
    assert.equal(assigned.targetId, target.id);
    return assigned;
  }
  // Every option belongs to the thing that was tapped. Chores that suit any
  // room are offered on a resident, not on a lamp or a bookcase.
  for (const target of floor.targets) {
    const actions = householdActions(target.room, floor, layout, stations, target.id);
    assert.ok(!actions.includes('photo'), target.model);
    assert.equal(actions.includes('sweep'), /rug|carpet|trash/i.test(target.model), target.model);
  }
  for (const [model, expected] of [
    ['lampTableMushroom', ''],
    ['shelfWood', 'dust read'],
    ['windowOakWide', 'window'],
    ['bathroomMirror', 'mirror'],
    ['kitchenModernSinkSage', 'wipe drink'],
    ['computerMacbookOpen', 'work'],
    ['kidsSketchbook', 'sketch'],
    ['livingFireplaceCream', 'fireplace'],
    ['officeTrashFull', 'sweep'],
  ]) {
    const known = floor.targets.find((o) => o.model === model);
    const target = known ?? { ...floor.targets[0], id: 'sample', model };
    const world = known ? floor : { ...floor, targets: [...floor.targets, target] };
    assert.equal(householdActions(target.room, world, layout, stations, target.id).join(' '), expected, model);
  }
  const both = (model, action, which, world) => ['alex', 'mia'].map((person) => pick(model, action, person, which, world));
  for (const person of ['alex', 'mia']) {
    for (const [model, action, sequence] of [
      ['sofaBlueClassic', 'rest', 'rest'],
      ['sofaBlueClassic', 'lie', 'rest'],
      ['sofaBlueClassic', 'book', 'take book put'],
      ['livingBook', 'read', 'take read put'],
      ['chairOfficeMain', 'rest', 'rest'],
      ['kitchenChairUpholstered', 'rest', 'rest'],
      ['kitchenBarStoolOak', 'rest', 'rest'],
      ['computerBendedScreenAni', 'work', 'work'],
      ['computerNewImacA', 'work', 'work'],
      ['kitchenModernInductionSage', 'cook', 'take put cook take put'],
      ['bathroomWcFurniture', 'brush', 'stretch'],
      ['bedroomDoubleBed', 'sleep', 'rest'],
      ['winterTree', 'tree', 'look'],
      ['kidsTrain', 'play', 'shelf'],
      ['toy-blueBall', 'play', 'shelf'],
      ['kitchenDiningTable', 'wipe', 'shelf'],
      ['shelfWood', 'dust', 'shelf'],
      ['bedroomRug', 'workout', 'stretch jump jump jump stretch'],
      ['plantTallBlue', 'water', 'take water put'],
      ['windowOakWide', 'window', 'look'],
      ['bathroomMirror', 'mirror', 'look'],
      ['officeClockAni', 'time', 'look'],
      ['poster1', 'view', 'look'],
      ['livingSpeaker', 'listen', 'look'],
      ['kitchenModernSinkSage', 'wipe', 'shelf'],
      ['kitchenModernSinkSage', 'drink', 'take coffee put'],
      ['kitchenModernFridgeSage', 'drink', 'take coffee put'],
    ]) {
      const task = pick(model, action, person);
      assert.equal(drive(floor, [task]).get(task).join(' '), sequence);
    }
  }
  // The furnished starter room has a couch but no television.
  const sofa = floor.targets.find((o) => o.model === 'sofaBlueClassic');
  assert.equal(sharedChoices(sofa.room, floor, sofa.id).length, 0);
  const tv = {
    ...sofa,
    model: 'tvBigAniA',
    id: 'screen-1',
    center: [10, FLOOR_Y, 4.59],
    front: -Math.PI / 2,
    bottom: 0.65,
    height: 1.55,
  };
  const screens = { ...floor, targets: [...floor.targets, tv, { ...tv, id: 'screen-2', center: [10, FLOOR_Y, 5.01] }] };
  const watch = both('sofaBlueClassic', 'watch', 0, screens);
  const fromTV = both('tvBigAniA', 'watch', 1, screens);
  assert.equal(watch[0].screenId, tv.id);
  assert.equal(fromTV[1].screenId, 'screen-2');
  drive(screens, watch);
  drive(screens, fromTV, true, undefined, night);
  drive(screens, watch, false, { ...screens, targets: screens.targets.filter((o) => o !== tv) });
  drive(floor, both('sofaCreamCloud', 'rest'));
  drive(floor, both('kitchenDiningTable', 'dine'), true, undefined, night);
  drive(floor, both('kitchenModernIslandSage', 'dine'));
  drive(floor, [pick('winterTree', 'tree', 'alex')], true, undefined, night);
  drive(floor, [pick('plantTallBlue', 'water', 'mia')], true, undefined, night);
  // The cat lands on one diner's chair while they are walking. With no other
  // chair free that person is told, and the other one still gets to eat.
  {
    const [a, b] = both('kitchenDiningTable', 'dine');
    const sim = run();
    sim.plan(a);
    sim.plan(b);
    const start = [...cat];
    cat.splice(0, 3, ...sim.scene.trips.alex.support);
    sim.until((t) => t.alex.activity === 'wait', 2);
    sim.until(() => sim.results.length);
    assert.equal(sim.results[0].task, a);
    assert.equal(sim.results[0].success, false);
    assert.equal(sim.scene.trips.mia.errand.task, b);
    sim.until((_, actors) => actors.mia.seated === 1 && actors.mia.elapsed > 4);
    cat.splice(0, 3, ...start);
  }
  // Even a nap explicitly started by the player yields to a new order.
  {
    const nap = pick('bedroomDoubleBed', 'sleep', 'alex');
    const order = pick('winterTree', 'tree', 'alex');
    let { scene, schedule } = nextBeat(floor, cat, time, undefined, undefined, undefined, 0);
    ({ scene, schedule } = nextBeat(floor, cat, time, queueHouseholdTask(schedule, nap), scene, beginScene(scene), 0));
    const frame = beginScene(scene);
    Object.assign(frame.actors.alex, { position: scene.trips.alex.goal, elapsed: 11, seated: 1, ready: true });
    const queued = queueHouseholdTask(schedule, order);
    const wake = nextBeat(floor, cat, time, queued, scene, frame, 0);
    assert.equal(wake.scene.trips.alex.errand.night.kind, 'wake');
    assert.equal(wake.schedule.requests[0], order);
    assert.equal(wake.results.length, 0);
  }
  // Execute taps exactly as the native scene does, even between planning
  // boundaries. A cancelled request must never report success or failure.
  function run(clock = time, world = floor) {
    let { scene, schedule } = nextBeat(world, cat, clock, undefined, undefined, undefined, 0);
    let frame = beginScene(scene);
    const results = [];
    function plan(task) {
      if (task) schedule = queueHouseholdTask(schedule, task);
      const next = nextBeat(world, cat, clock, schedule, scene, frame, 0);
      ({ scene, schedule } = next);
      results.push(...next.results);
      frame = beginScene(scene, frame);
    }
    function until(condition, seconds = 100) {
      for (let i = 0; i < seconds * 15; i++) {
        if (condition(scene.trips, frame.actors)) return;
        frame = advanceScene(scene, frame, 1 / 15, cat);
        if (frame.request === 'next') plan();
        else if (frame.request) ({ scene, playback: frame } = avoidOccupant(world, scene, frame, frame.request, cat));
      }
      assert.fail(
        'Timed out waiting for ' + condition + ' during ' + scene.trips.alex.activity + ' / ' + scene.trips.mia.activity
      );
    }
    return {
      plan,
      until,
      results,
      get scene() {
        return scene;
      },
      get frame() {
        return frame;
      },
      get pending() {
        return schedule.requests;
      },
      // Only the partner's own finished order may be reported alongside.
      finish(task, partner) {
        until(() => results.some((entry) => entry.task === task));
        assert.equal(results.filter((entry) => entry.task === task).length, 1);
        assert.ok(results.every((entry) => entry.success && (entry.task === task || entry.task === partner)));
        assert.equal(schedule.requests.length, 0);
      },
    };
  }
  const tree = pick('winterTree', 'tree', 'alex');
  const reading = pick('sofaBlueClassic', 'book', 'alex');
  const exercise = pick('bedroomRug', 'workout', 'mia');
  const dinner = both('kitchenDiningTable', 'dine');
  // Both backless stools in the starter kitchen point out into the aisle.
  // The resident should pivot on the seat to face the long edge of the island.
  const island = floor.fixtures.find((o) => o.name === 'kitchenModernIslandSage');
  for (const [which, action] of ['rest', 'book'].entries()) {
    const sim = run();
    const task = pick('kitchenBarStoolOak', action, 'mia', which);
    sim.plan(task);
    sim.until((t, a) => t.mia.activity === action && a.mia.seated === 1 && a.mia.elapsed > 4);
    const trip = sim.scene.trips.mia;
    const actor = sim.frame.actors.mia;
    const p = residentPoint(trip, actor, 'mia');
    assert.ok(Math.hypot(p[0] - trip.support[0], p[2] - trip.support[2]) < 0.001, 'pivot stays over the stool');
    assert.ok(Math.cos(actor.heading - island.front) > 0.999, action + ' faces the kitchen island');
    sim.finish(task);
  }
  {
    const sim = run();
    sim.plan(reading);
    sim.until((_, a) => a.alex.walking);
    sim.plan(exercise);
    assert.equal(sim.scene.trips.alex.errand.task, reading);
    sim.until((_, a) => a.mia.walking);
    const partner = sim.frame.actors.mia;
    const position = sim.frame.actors.alex.position;
    sim.plan(tree);
    assert.equal(sim.frame.actors.mia, partner, 'independent motion continues untouched');
    assert.deepEqual(sim.scene.trips.alex.path[0], position);
    assert.equal(sim.scene.trips.alex.errand.task, tree);
    assert.equal(sim.scene.trips.mia.errand.task, exercise);
    for (const task of dinner) sim.plan(task);
    assert.equal(sim.scene.trips.alex.errand.task, dinner[0]);
    assert.equal(sim.scene.trips.mia.errand.task, dinner[1]);
    sim.until((_, a) => a.alex.seated && a.mia.seated && a.mia.elapsed > 4);
    const diner = sim.frame.actors.mia;
    const plate = sim.scene.trips.mia.dining;
    const heading = sim.frame.actors.alex.heading;
    const seated = residentPoint(sim.scene.trips.alex, sim.frame.actors.alex, 'alex');
    sim.plan(tree);
    assert.equal(sim.frame.actors.alex.heading, heading);
    assert.deepEqual(residentPoint(sim.scene.trips.alex, sim.frame.actors.alex, 'alex'), seated);
    assert.ok(sim.scene.trips.alex.rise && !sim.scene.trips.mia.rise);
    assert.equal(sim.frame.actors.mia, diner);
    assert.equal(sim.scene.trips.mia.dining, plate);
    sim.until((t) => t.alex.errand?.task === tree, 1.5);
    assert.ok(sim.frame.actors.mia.seated && sim.frame.actors.mia.elapsed > diner.elapsed);
    assert.deepEqual(propsAt(sim.scene, sim.frame).result.PlateB.p, plate.plate);
    sim.finish(tree, dinner[1]);
  }
  {
    const sim = run();
    sim.plan(reading);
    sim.until((t, a) => t.alex.activity === 'book' && a.alex.seated === 1);
    const seat = residentPoint(sim.scene.trips.alex, sim.frame.actors.alex, 'alex');
    assert.equal(sim.scene.inventory.locations.Book, 'alex');
    sim.plan(pick('kidsTrain', 'play', 'alex'));
    assert.deepEqual(sim.scene.inventory.locations.Book, layout.homes.Book);
    assert.deepEqual(residentPoint(sim.scene.trips.alex, sim.frame.actors.alex, 'alex'), seat);
    sim.until((_, a) => a.alex.elapsed >= 0.4, 1);
    const rising = sim.frame.actors.alex;
    sim.plan(tree);
    assert.equal(sim.frame.actors.alex, rising);
    assert.deepEqual([...sim.pending], [tree]);
    sim.until((t) => t.alex.errand?.task === tree, 1);
    sim.finish(tree);
  }
  {
    const sim = run(night);
    for (const task of dinner) sim.plan(task);
    sim.until((_, a) => a.alex.elapsed > 1, 2);
    const wake = sim.frame.actors.alex;
    sim.plan(reading);
    sim.plan(tree);
    assert.equal(sim.frame.actors.alex, wake, 'no second wake-up');
    assert.deepEqual([...sim.pending], [dinner[1], tree]);
    sim.until((t) => t.alex.errand?.task === tree, 3.2);
    sim.finish(tree, dinner[1]);
  }
  {
    const sim = run();
    const hob = pick('kitchenModernInductionSage', 'cook', 'mia');
    sim.plan(hob);
    sim.until((t, a) => t.mia.activity === 'cook' && a.mia.elapsed > 1);
    assert.ok(propsAt(sim.scene, sim.frame).appliance.heat);
    sim.plan(exercise);
    assert.equal(sim.scene.trips.mia.errand.task, exercise);
    assert.deepEqual(sim.scene.inventory.locations.Bowl, layout.homes.Bowl);
    assert.ok(!propsAt(sim.scene, sim.frame).appliance?.heat);
    sim.until((t, a) => t.mia.activity === 'jump' && a.mia.elapsed > 0.4);
    const play = pick('kidsTrain', 'play', 'mia');
    sim.plan(play);
    assert.equal(sim.scene.trips.mia.errand.task, play);
    sim.finish(play);
  }
  {
    const sim = run();
    sim.plan({ action: 'sweep', person: 'alex', room: 'livingRoom' });
    sim.until((t, a) => t.alex.activity === 'sweep' && a.alex.elapsed > 1);
    const sweep = { action: 'sweep', person: 'alex', room: 'office' };
    sim.plan(sweep);
    assert.equal(sim.scene.trips.alex.activity, 'sweep');
    assert.equal(sim.scene.trips.alex.errand.task, sweep);
    assert.equal(sim.scene.inventory.locations.Broom, 'alex');
    sim.plan(tree);
    assert.equal(sim.scene.trips.alex.errand.task, tree);
    assert.deepEqual(sim.scene.inventory.locations.Broom, layout.homes.Broom);
    sim.finish(tree);
  }
  {
    const sim = run({ ...time, worldMs: 9 * 3600000 });
    sim.until((t, a) => t.alex.activity === 'cook' && a.alex.elapsed > 1);
    sim.plan(tree);
    assert.equal(sim.scene.trips.alex.errand.task, tree);
    assert.deepEqual(sim.scene.inventory.locations.Bowl, layout.homes.Bowl);
    assert.ok(!propsAt(sim.scene, sim.frame).appliance?.heat);
    sim.finish(tree);
  }
  // Changing one person's task must not reset the other person's pose,
  // elapsed time, plate or TV. Exercise both seating orders and repeat
  // the change once the first person is on their way.
  for (const pair of [watch, dinner]) {
    for (const leaving of ['alex', 'mia']) {
      const staying = leaving === 'alex' ? 'mia' : 'alex';
      const sim = run(leaving === 'alex' ? time : night, pair === watch ? screens : floor);
      for (const task of pair) sim.plan(task);
      sim.until((_, a) => a.alex.elapsed > 4.2 && a.mia.elapsed > 4.2);
      const trip = sim.scene.trips[staying];
      const actor = sim.frame.actors[staying];
      const prior = propsAt(sim.scene, sim.frame);
      const side = staying === 'alex' ? 'A' : 'B';
      const order = pick('winterTree', 'tree', leaving);
      sim.plan(order);
      assert.equal(sim.frame.actors[staying], actor);
      assert.equal(sim.scene.trips[staying], trip);
      assert.ok(sim.scene.trips[leaving].rise && !sim.scene.sofaChat);
      const after = propsAt(sim.scene, sim.frame);
      if (pair === watch) assert.equal(after.appliance.screen.id, watch[0].screenId);
      else {
        for (const name of ['Plate', 'Food', 'Spoon'])
          assert.deepEqual(after.result[name + side], prior.result[name + side]);
        assert.ok(!sim.scene.trips[leaving].dining);
      }
      sim.until((t) => t[leaving].errand?.task === order, 1.5);
      assert.equal(sim.scene.trips[staying], trip);
      assert.ok(sim.frame.actors[staying].elapsed > actor.elapsed && sim.frame.actors[staying].seated);
      const change = { person: leaving, room: 'office', action: 'stretch' };
      sim.plan(change);
      assert.equal(sim.scene.trips[staying], trip);
      sim.until((_, a) => a[staying].elapsed > actor.elapsed + 4, 4);
      assert.ok(sim.frame.actors[staying].seated);
      const current = propsAt(sim.scene, sim.frame);
      if (pair === watch) assert.equal(current.appliance.screen.id, watch[0].screenId);
      else {
        assert.deepEqual(current.result['Plate' + side].p, trip.dining.plate);
        assert.ok((current.result['Food' + side]?.size ?? 0) < prior.result['Food' + side].size);
      }
      sim.finish(change, pair[staying === 'alex' ? 0 : 1]);
    }
  }
  {
    const sim = run({ ...time, worldMs: 9 * 3600000 });
    sim.until(
      (t, a) => t.alex.activity === 'eat' && t.mia.activity === 'eat' && a.alex.elapsed > 1.5 && a.mia.elapsed > 1.5,
      550
    );
    const diner = sim.frame.actors.mia;
    const dish = propsAt(sim.scene, sim.frame).result.PlateB;
    sim.plan(tree);
    assert.equal(sim.frame.actors.mia, diner);
    assert.deepEqual(propsAt(sim.scene, sim.frame).result.PlateB, dish);
    sim.finish(tree);
    assert.deepEqual(sim.scene.inventory.locations.PlateB, layout.homes.PlateB);
  }
  const first = pick('kitchenModernCounterSage', 'wipe', 'alex', 0);
  const second = pick('kitchenModernCounterSage', 'wipe', 'mia', 1);
  assert.notEqual(first.targetId, second.targetId);
  drive(floor, [first, second]);
  const without = householdFloor(objects.filter((o) => o.apartmentTarget.id !== second.targetId));
  drive(without, [second], false);
  const chair = pick('chairOfficeMain', 'rest', 'alex');
  drive(floor, [chair], false, householdFloor(objects.filter((o) => o.apartmentTarget.id !== chair.targetId)));
  const basin = pick('bathroomWcFurniture', 'brush', 'alex');
  drive(floor, [basin], false, householdFloor(objects.filter((o) => o.apartmentTarget.id !== basin.targetId)));
  const hob = pick('kitchenModernInductionSage', 'cook', 'alex');
  drive(floor, [hob], false, householdFloor(objects.filter((o) => o.apartmentTarget.id !== hob.targetId)));
  const bare = householdFloor([]);
  for (const { id: room } of PLAN_ROOMS) {
    drive(bare, [
      { room, action: 'workout', person: 'alex' },
      { room, action: 'sweep', person: 'mia' },
    ]);
  }
  console.log(
    'Verified resident commands, exact furniture selection, prop returns, and activities across seven rooms.'
  );
}

/** Record the orange cat for Blender's --anticipation and --walking-turns previews. */
import fs from 'node:fs';
import path from 'node:path';
import {
  actorBones, actorState, drawCat, enableActorCrossfade, idle, load,
  openSkin, render, resetCatActor, walking,
} from '../check-cat-turning.mjs';

const { catPacedPath, catWalkTiming, roundCatPath } = load('@/utils/native-cat-locomotion');
const { FLOOR_Y } = load('@/utils/native-room-world');
const scale = .4;
const fps = 60;
const output = process.argv[2] ?? '/tmp';
openSkin('orange');
enableActorCrossfade();

function record(gait, points, stride) {
  resetCatActor();
  const home = points[0];
  const world = { width: 390, height: 420, catScale: scale, radius: .16, home, objects: [] };
  const bend = gait === 'anticipation';
  if (!bend) {
    render({ active: true, world, playback: idle, travel: { path: [home], heading: 0, distance: 0, duration: 0, jump: false } });
    drawCat(1 / fps);
  }
  const route = catPacedPath(points, scale);
  const distance = route.slice(1).reduce((sum, p, i) => sum + Math.hypot(...p.map((v, k) => v - route[i][k])), 0);
  const travel = { path: route, ...catWalkTiming(route, scale, bend ? 'trot' : 'walk'), distance, jump: false, awaitCompletion: !bend };
  render({ active: true, world, playback: walking, travel, activityKey: gait });
  const poses = [];
  for (let frame = 0; frame < 10 * fps; frame++) {
    drawCat(1 / fps);
    const state = actorState();
    if (frame / fps > (bend ? travel.duration + 1 : state.routeDuration + .2)) break;
    if (frame % stride === 0) poses.push({ gait, time: frame / fps, nodes: actorBones(), position: [...state.position], scale });
  }
  return poses;
}

const corner = roundCatPath([[0, FLOOR_Y, -1.5], [0, FLOOR_Y, .3], [1.4, FLOOR_Y, .3]], .24, () => true);
const turns = [90, 180].flatMap(degrees => {
  const angle = degrees * Math.PI / 180;
  return record(`turn-${degrees}`, [[0, FLOOR_Y, 0], [1.6 * Math.sin(angle), FLOOR_Y, 1.6 * Math.cos(angle)]], 6);
});
fs.writeFileSync(path.join(output, 'brainpet-walking-turns-poses.json'), JSON.stringify(turns));
fs.writeFileSync(path.join(output, 'brainpet-anticipation-poses.json'), JSON.stringify(record('anticipation', corner, 3)));

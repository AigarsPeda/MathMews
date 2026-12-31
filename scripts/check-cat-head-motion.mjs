/** Compare the rendered skull, including clip, neck and gaze, with Fig. 8
 * of Head Movement During Walking in the Cat. Heights are in metres. */
import assert from 'node:assert/strict';
import { openSkin, resetCatActor, render, drawCat, actorState, actorBones, load, walking, idle, enableActorCrossfade } from './check-cat-turning.mjs';
const m = load('@/utils/native-cat-locomotion');
const w = load('@/utils/native-room-world');
const { roomCatSize } = load('@/constants/room-scale');
const world = w.buildNativeRoomWorld({ width:361, height:394, petSize:roomCatSize(361), sizeScale:1.15, decorations:[], toys:[] });
world.home = [0,w.FLOOR_Y,-1.7];
const path = m.catPacedPath([world.home,[0,w.FLOOR_Y,1.7]],world.catScale);
const timing = m.catWalkTiming(path, world.catScale, 'walk');
enableActorCrossfade();
for (const coat of ['orange','grey','white']) {
  openSkin(coat);
  for (const fps of [30,60,120]) {
    resetCatActor();
    render({active:true,world,playback:idle}); drawCat(1/fps);
    render({active:true,world,playback:walking,activityKey:'study',travel:{path,...timing,distance:3.4,jump:false}});
    const samples = [];
    for (let frame=0; frame<Math.ceil(timing.duration*fps); frame++) {
      drawCat(1/fps);
      const s = actorState();
      if (Math.abs(s.position[2]) > .62 || s.gait !== 'walk') continue;
      const h = actorBones().head;
      samples.push({ z:s.position[2], height:h[13]*100, noseUp:Math.atan2(h[9],Math.hypot(h[8],h[10]))*180/Math.PI,
        phase:4*Math.PI*(s.distance/(s.walkStride*world.catScale)+s.walkOffset) });
    }
    const span = key => Math.max(...samples.map(s => s[key])) - Math.min(...samples.map(s => s[key]));
    // Phase of the twice-per-stride component. Subtract the DC offset
    // because this central interval may contain partial strides.
    function angle(key) {
      const mean = samples.reduce((sum,s) => sum+s[key],0)/samples.length;
      const sum = fn => samples.reduce((v,s) => v+(s[key]-mean)*fn(s.phase),0);
      return Math.atan2(sum(Math.sin),sum(Math.cos))*180/Math.PI;
    }
    const lag = angle('noseUp') - angle('height');
    const speed = span('z')*fps/(samples.length-1);
    console.log(coat, fps, 'FPS', speed.toFixed(3),'m/s',span('height').toFixed(2),'cm',span('noseUp').toFixed(2),'deg',lag.toFixed(1),'deg lag');
    assert.ok(speed >= .49 && speed <= .65);
    assert.ok(span('height') > 1.3 && span('height') < 1.7);
    assert.ok(span('noseUp') > 2.5 && span('noseUp') < 3.5);
    assert.ok(lag >= 40 && lag <= 90);
  }
}

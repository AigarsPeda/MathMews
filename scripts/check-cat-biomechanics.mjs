/** Measure the exported skeleton in apartment units. See docs/art/cat-motion-study.md
 * for sources, landmarks and the distinction between observations and rig limits. */
import assert from 'node:assert/strict';
import jump from '../constants/cat-jump.json' with { type: 'json' };
import { load, openSkin, sampleCatClip } from './check-cat-turning.mjs';

const { buildNativeRoomWorld } = load('@/utils/native-room-world');
const { roomCatSize, roomObjectScale } = load('@/constants/room-scale');
const { catTurnDuration, catTurnPose } = load('@/utils/native-cat-turn');
const { CAT_GAITS } = load('@/utils/native-cat-gaits');
const width = 361;
const { catScale } = buildNativeRoomWorld({
  width, height: 394, petSize: roomCatSize(width), sizeScale: roomObjectScale(width), decorations: [], toys: [],
});
const cm = 100 * catScale;
const minus = (a,b) => a.map((v,i) => v-b[i]);
function angle(a,b,c) {
  const x = minus(a,b), y = minus(c,b);
  const cos = x.reduce((sum,v,i) => sum + v*y[i],0) / (Math.hypot(...x)*Math.hypot(...y));
  return Math.acos(Math.min(1,Math.max(-1,cos))) * 180/Math.PI;
}
function between(value,min,max,label) {
  assert.ok(value >= min && value <= max, label+' measured '+value+' outside ['+min+', '+max+']');
}
function range(values) {
  const min = Math.min(...values), max = Math.max(...values);
  return { min, max, span: max-min, text: min.toFixed(1)+'–'+max.toFixed(1) };
}

function legAngles(bones, side, label) {
  const point = name => bones[side+'.'+name].slice(12,15);
  const arm = point('forelegjoint0'), elbow = point('forelegjoint1'), wrist = point('carpus');
  const hip = point('hindlegjoint0'), knee = point('hindlegjoint1'), ankle = point('hock');
  // Forward is +Z. The elbow and knee must bend in opposite directions.
  const pole = (a,b,c) => (b[1]-a[1])*(c[2]-a[2]) - (b[2]-a[2])*(c[1]-a[1]);
  assert.ok(pole(arm,elbow,wrist)<0 && pole(hip,knee,ankle)>0, label+' '+side+' reversed bend');
  const front=point('front.paw'), rear=point('rear.paw'), blade=point('scapula');
  // The actor aims these two chords during contact correction. Keep their
  // original reach safeguards separate from the actual joint measurements.
  const foreReach=angle(arm,elbow,front), rearReach=angle(hip,knee,rear);
  assert.ok(pole(elbow,wrist,front)>0 && pole(knee,ankle,rear)<0, label+' '+side+' reversed wrist or hock');
  const lengths = [[blade,arm],[arm,elbow],[elbow,wrist],[wrist,front],[hip,knee],[knee,ankle],[ankle,rear]]
    .map(([a,b]) => cm*Math.hypot(...minus(a,b)));
  return { elbow:angle(arm,elbow,wrist), knee:angle(hip,knee,ankle),
    wrist:angle(elbow,wrist,front), hock:angle(knee,ankle,rear), lengths, foreReach, rearReach,
    blade:Math.atan2(arm[2]-blade[2],blade[1]-arm[1])*180/Math.PI };
}

function fixedLengths(rest,joints,label) {
  for (const [index,length] of rest.lengths.entries()) {
    between(length,3,12,label+' segment '+index+' cm');
    const error=Math.max(...joints.map(j=>Math.abs(j.lengths[index]-length)));
    between(error,0,.01,label+' segment '+index+' change from idle in cm');
  }
}

// These clips last one second in the file. The actor advances by distance.
// Measure actual bone origins, including the wrist and the hock.
for (const coat of ['orange','grey','white']) {
  openSkin(coat);
  const idle = sampleCatClip('idle',0);
  for (const side of ['L','R']) {
    const fore = idle[side+'.forelegjoint0'][13]*cm;
    const hind = idle[side+'.hindlegjoint0'][13]*cm;
    between(fore,22,26,coat+' fore pivot cm');
    between(hind,23,27,coat+' hip pivot cm');
    between(hind/fore,1,1.08,coat+' hip/fore height');
    const rest = legAngles(idle,side,coat+' idle');
    between(rest.elbow,120,150,coat+' '+side+' resting elbow');
    between(rest.knee,115,145,coat+' '+side+' resting knee');
  }
  for (const gait of ['walk','trot','run']) {
    const spec = CAT_GAITS[gait];
    const cycle = Array.from({length:60},(_,i) => sampleCatClip(gait,i/60));
    const torso = range(cycle.map(b => angle(b.chest.slice(12,15),b.spine.slice(12,15),b.pelvis.slice(12,15))));
    const length = range(cycle.map(b => cm*Math.hypot(...minus(b.chest.slice(12,15),b.pelvis.slice(12,15)))));
    if (gait === 'walk') {
      between(spec.stride*cm,36,47,'Walk stride cm');
      between(spec.speed*catScale,.49,.65,'Walk speed m/s');
      between(spec.stance,.55,.65,'Walk support fraction');
    }
    if (gait === 'run') {
      between(torso.span,50,70,'Back gather and extension in degrees');
      between(length.span,11,16,'Running chest-to-pelvis excursion cm');
    } else {
      assert.ok(torso.span < 8, 'The back is stable in '+gait);
    }
    for (const side of ['L','R']) {
      const joints = cycle.map(b => legAngles(b,side,coat+' '+gait));
      const elbow = range(joints.map(j => j.elbow)), knee = range(joints.map(j => j.knee));
      const wrist=range(joints.map(j=>j.wrist)), hock=range(joints.map(j=>j.hock)), blade=range(joints.map(j=>j.blade));
      const label=coat+' '+side+' '+gait;
      fixedLengths(legAngles(idle,side,coat+' idle'),joints,label);
      assert.ok(joints.every(j=>j.foreReach>55 && j.foreReach<165 && j.rearReach>85 && j.rearReach<165),
        label+' locked contact chain');
      if (side === 'L') console.log(coat,gait,'elbow',elbow.text,'wrist',wrist.text,'knee',knee.text,'hock',hock.text,
        'scapula',blade.text,'back',torso.text,'deg, torso',length.text,'cm');
      if (gait === 'walk') {
        between(knee.min,98,115,'Walking knee flexion');
        between(knee.max,135,150,'Walking knee extension');
        between(knee.span,30,46,'Walking knee excursion');
        between(hock.min,100,112,'Walking hock flexion');
        between(hock.max,125,136,'Walking hock extension');
        between(hock.span,18,31,'Walking hock excursion');
      }
      between(blade.span,12,48,label+' blade rotation');
      between(wrist.span,35,65,label+' wrist excursion');
      assert.ok(wrist.min>95 && wrist.max<175 && hock.min>90 && hock.max<150,label+' distal bend');
      assert.ok(elbow.min>48 && elbow.max<155 && knee.min>78 && knee.max<155,label+' elbow and knee bend');
    }
  }
  for (const clip of ['jumpOn','jumpOff','hop','jumpOnLight','jumpOffLight','crawl']) {
    const poses=Array.from({length:61},(_,i)=>sampleCatClip(clip,i/60));
    for (const side of ['L','R']) {
      const joints=poses.map(b=>legAngles(b,side,coat+' '+clip));
      fixedLengths(legAngles(idle,side,coat+' idle'),joints,coat+' '+side+' '+clip);
      if (clip==='crawl') continue;
      for (const key of ['wrist','hock']) {
        const label=coat+' '+side+' '+clip+' '+key;
        const angles=joints.map(j=>j[key]);
        const contact=Math.round(60*(key==='wrist' ? jump.touchdown : jump.hindTouchdown));
        const gathered=angles[Math.round(.43*60)];
        assert.ok(gathered < angles[0]-8 && gathered < angles[contact]-8,label+' folds in flight and opens for its landing');
        between(Math.abs(angles[0]-angles[60]),0,.1,label+' returns to stance');
      }
    }
  }
}

// Timing is a game choice. During a planted turn the head should lead,
// then the chest should turn before the pelvis, in either direction.
for (const degrees of [-180,-90,90,180]) {
  const angle = degrees*Math.PI/180, duration = catTurnDuration(angle);
  if (Math.abs(degrees) === 90) between(duration,.55,.75,'Quarter turn seconds');
  else between(duration,1,1.25,'Half turn seconds');
  const poses = Array.from({length:121},(_,i) => catTurnPose(angle,i/120));
  const starts = key => poses.findIndex(p => Math.abs(key(p)) > .001);
  const head = starts(p => p.head), chest = starts(p => p.heading+p.chestYaw), hip = starts(p => p.heading+p.hipYaw);
  assert.ok(head >= 0 && head < chest && chest < hip, 'Head-led pivot '+degrees);
  between((hip-chest)*duration/120,.025,.075,'Hip delay in seconds');
  assert.ok(Math.abs(poses.at(-1).heading-angle)<1e-6);
  console.log(degrees+'° pivot',duration.toFixed(2)+' s');
}

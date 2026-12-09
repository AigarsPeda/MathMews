import { readPuzzles } from './catalog.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { HARD_MEASUREMENT } from './measurement-hard.mjs';
// Wave 7: the measurement path decides the grid tasks; these four lessons teach area, perimeter, comparison and missing sides.
const GRID_LESSONS = ['hard-measurement-area', 'hard-measurement-explore-3', 'hard-measurement-explore-4', 'hard-measurement-explore-5'];
const gridSpecs = Object.values(HARD_MEASUREMENT).flatMap(p => [...p.practice, p.stretch, ...p.boss, ...p.extra]).filter(s => s.type === 'geometry_measure');

export function checkGeometryModels({load}) {
 const clone=v=>JSON.parse(JSON.stringify(v));
 const {geometryTarget,checkGeometryAnswer,appendGeometryDigit,rectangleEdges,geometryMeasurement,measureStops,perimeterPoint}=load('@/utils/geometry-models');
 const {distanceAtStops}=load('@/utils/puzzle-motion');
 const {checkPuzzleAnswer}=load('@/utils/puzzle-type');
 const {getPuzzleDraftAnswer,getPuzzleAttemptHint}=load('@/utils/puzzle-attempt');
 const {helpKeyFor}=load('@/constants/help-examples');
 const puzzles=Object.fromEntries(['en','lv','ru'].map(locale=>[locale,readPuzzles(locale, 'hard')]));
 const en=puzzles.en.filter(p=>p.type==='geometry_measure');assert.equal(en.length,gridSpecs.length);
 const facts=list=>list.map(({guided,...payload})=>JSON.stringify(payload)).sort();
 assert.deepEqual(facts(en.map(p=>clone(p.payload))),facts(gridSpecs.map(s=>clone(s.payload))),'Grid puzzles match the measurement path');
 const labels=['en','lv','ru'].map(l=>JSON.parse(fs.readFileSync(`locales/${l}.json`)).geometryModels);
 for(const label of labels){assert.deepEqual(Object.keys(label).sort(),Object.keys(labels[0]).sort());assert.ok(Object.values(label).every(v=>v.length));}
 const comparisons=new Set();
 for(const p of en){
  const {mode,width:w,height:h,other}=p.payload;
  assert.ok([w,h].every(n=>Number.isInteger(n)&&n>0&&n<=9));
  const target=mode==='area'?w*h:mode==='perimeter'?2*w+2*h:mode.startsWith('missing')?h:w+h===other.width+other.height?2:w+h>other.width+other.height?0:1;
  assert.equal(geometryTarget(p),target);
  const reveal = geometryMeasurement(p);
  const end = Math.max(reveal.total, reveal.otherTotal);
  for (const marked of [0, 1, end - 1, end]) {
   const stops = measureStops(p, marked);
   assert.equal(stops[0], marked);
   assert.equal(stops.at(-1), end);
   let last = marked;
   for (let clock = marked; clock <= end; clock += .125) {
    const distance = distanceAtStops(clock, stops, .55);
    assert.ok(last <= distance && distance <= end);
    last = distance;
   }
   for (const stop of stops.slice(1)) assert.equal(distanceAtStops(stop - .1, stops, .55), stop);
  }
  assert.equal(reveal.total, ['area','missing_area'].includes(mode) ? w*h : 2*(w+h));
  if (mode === 'compare') assert.equal(reveal.otherTotal, 2*(other.width + other.height));
  else assert.ok(reveal.equation.endsWith(' = ' + target));

  assert.equal(getPuzzleDraftAnswer(p,{geometry:null}),null);
  assert.equal(checkPuzzleAnswer(p,{kind:'choice',index:target}),false);
  for(let value=-1;value<=100;value++)assert.equal(checkPuzzleAnswer(p,{kind:'geometry',value}),value===target);
  for(const bad of [NaN,Infinity,target+.5])assert.equal(checkGeometryAnswer(p,bad),false);
  let entered=null;for(const digit of String(target))entered=appendGeometryDigit(entered,Number(digit));
  assert.ok(checkPuzzleAnswer(p,getPuzzleDraftAnswer(p,{geometry:entered})));
  assert.equal(helpKeyFor(p), mode.toLowerCase().includes('area') ? 'area' : 'perimeter');
  if(mode==='compare'){assert.equal(w*h,other.width*other.height,'Equal-area comparison really has equal area');comparisons.add(target);}
  if(mode==='area'&&w*h!==2*(w+h))assert.equal(getPuzzleAttemptHint(p,{kind:'geometry',value:2*(w+h)}).key,'geometryAreaNotBoundary');
  if(mode==='perimeter'&&w*h!==2*(w+h))assert.equal(getPuzzleAttemptHint(p,{kind:'geometry',value:w*h}).key,'geometryBoundaryNotArea');
  for(const locale of ['lv','ru']){
   const translated=puzzles[locale].find(q=>q.id===p.id);assert.equal(translated.type,p.type);assert.deepEqual(translated.payload,p.payload);assert.deepEqual(translated.learning,p.learning);
   assert.ok(checkPuzzleAnswer(translated,{kind:'geometry',value:target}));assert.ok(translated.question!==p.question);
  }
 }
 assert.deepEqual([...comparisons].sort(),[0,1,2],'All comparison answers occur, including equal perimeters');
 for(let w=1;w<=9;w++)for(let h=1;h<=9;h++){
  const edges=rectangleEdges(w,h);assert.equal(edges.length,2*(w+h));
  for (let step=0; step<edges.length; step++) {
   const a=perimeterPoint(w,h,step), b=perimeterPoint(w,h,step+1), edge=edges[step];
   assert.equal(Math.abs(a.x-b.x) + Math.abs(a.y-b.y), 1);
   assert.equal(Math.min(a.x,b.x), edge.x); assert.equal(Math.min(a.y,b.y), edge.y);
  }
  assert.deepEqual(clone(perimeterPoint(w,h,edges.length)), { x:0, y:0 });
  assert.equal(new Set(edges.map(e=>`${e.x},${e.y},${e.horizontal}`)).size,edges.length);
  assert.ok(edges.every(e=>e.horizontal?(e.y===0||e.y===h)&&e.x>=0&&e.x<w:(e.x===0||e.x===w)&&e.y>=0&&e.y<h),'Only outside unit edges are traced');
 }
 assert.equal(appendGeometryDigit(null,0),0);assert.equal(appendGeometryDigit(99,9),999);assert.equal(appendGeometryDigit(999,9),999);
 for(const bad of [-1,10,.5,NaN])assert.equal(appendGeometryDigit(null,bad),null);
 const {PUZZLE_PATHS,getPathStepState,isPathAvailable}=load('@/constants/puzzle-path');
 const {createDefaultGameSave,parseGameSaveFromValue}=load('@/utils/game-storage');
 const {beginTimedChallenge}=load('@/utils/timed-challenge');
 for(const id of GRID_LESSONS){
  const lesson=PUZZLE_PATHS.find(l=>l.id===id),tasks=lesson.levels.map(l=>puzzles.en.find(p=>p.id===l.puzzleIds[0]));
  assert.equal(tasks.length,10);
  assert.equal(tasks.filter(p=>p?.payload?.guided).length,3,`${id}: three guided boards`);
  for(const locale of ['en','lv','ru'])for(let count=0;count<=10;count++){
   const save=createDefaultGameSave();save.wallet.coins=241;
   save.progress.completedPuzzleIds=lesson.levels.slice(0,count).flatMap(l=>l.puzzleIds);
   save.progress.attemptedPuzzleIds=[...save.progress.completedPuzzleIds];save.progress.unlockedPathLessonIds=[lesson.id];save.progress.learningSupportIds=[lesson.levels[0].puzzleIds[0]];
   if(count===7)save.progress=beginTimedChallenge(save.progress,lesson.levels[7],'pre-geometry',Date.now(),'untimed');
   const before=clone(save),restored=parseGameSaveFromValue(JSON.stringify(save)).save;
   for(const key of ['completedPuzzleIds','attemptedPuzzleIds','unlockedPathLessonIds','learningSupportIds'])assert.deepEqual(clone(restored.progress[key]),before.progress[key]);
   assert.equal(restored.wallet.coins,241);assert.deepEqual(lesson.levels.map(l=>getPathStepState(lesson,l,restored.progress)),lesson.levels.map(l=>getPathStepState(lesson,l,before.progress)));
   assert.deepEqual(PUZZLE_PATHS.map(l=>isPathAvailable(l,restored.progress)),PUZZLE_PATHS.map(l=>isPathAvailable(l,before.progress)));
   for(const id of restored.progress.completedPuzzleIds)assert.ok(puzzles[locale].some(p=>p.id===id),'Completed IDs resolve after changing language');
   if(count===7)assert.deepEqual(clone(restored.progress.challengeAttempt),before.progress.challengeAttempt);
  }
 }
 console.log(`Verified ${en.length} geometry tasks in English, Latvian and Russian: exact area/perimeter, boundary edges, equal-area comparisons, missing sides, answer entry, guidance and progress across every lesson boundary.`);
}

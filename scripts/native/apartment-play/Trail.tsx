import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { NativeRoomScene, type NativeRoomPicker } from '@/components/pet/native/NativeRoomScene';
import { catModelRegistry, createRoomActivitySegment } from '@/pet-display/registry/cat-model-registry';
import { GameColors as c } from '@/constants/game';
import { getCatBedSource } from '@/constants/cat-beds';
import { useSharedValue as useNativeValue } from 'react-native-worklets-core';
import { resetRoomPreview, setRoomPreview } from '@/utils/native-room-preview';
import { FLOOR_Y, type NativeRoomObject } from '@/utils/native-room-geometry';
import { useSharedValue, withTiming } from 'react-native-reanimated';
import { ToySpriteImage } from '@/components/pet/ToySpriteImage';
import { Trace } from '@/components/pet/CatTrailTrace';
import { CourseGoal, courseFlagPosition, MovePreview, TrailBrush } from '@/scripts/native/apartment-play/TrailOverlays';
import { demoStroke } from '@/scripts/native/apartment-play/demo-stroke';
import type { CatCommandAttention } from '@/utils/native-cat-expression';
import { trailKnockable, trailKnockPose, trailProps, type TrailKnockState } from '@/utils/native-trail-knock';
import { closestMarker, markerPosition, snapChairEndpoint, steadyBow, straightExtension, trailShape, trailMarkers, drawTrail, stillProps, trailMap, type Ink } from '@/utils/cat-trail/drawn-trail';
import { getCatToySource, type CatToyId } from '@/constants/cat-toys';
import { CAT_DECORATION_CATALOG, type CatDecorationId } from '@/constants/cat-decorations';
import type { PetProfile, RoomLayerItem } from '@/types/game';
import { roomItemAnchor } from '@/utils/room-item-placement';
import { nativeObjectPlacementOffset, projectWorld } from '@/utils/native-room-world';
import { applyRoomObjectEdits, createRoomPlacementDraft, type RoomPlacementDraft } from '@/utils/room-edit';
import { roomSurfaces } from '@/utils/room-finishes';
import type { SofaBallRoll } from '@/utils/sofa-ball-roll';
import { CAT_JUMP_TOUCHDOWN, catMotionSample, type CatMotionLeg } from '@/utils/native-cat-locomotion';
import { useAnimationActivity } from '@/hooks/use-animation-activity';
import lv from '@/locales/lv.json';
import { itemId, playOptions, stopsFor } from './room';
import { MAX_STOPS, movableStop, planTrail, trailFrame, trailStops } from './trail-plan';
import { placement, playBox } from './trail-edit';
import { courseLegs, nextLeg, type CourseLeg, type CourseReplay, type CourseStroke } from '@/scripts/native/apartment-play/trail-course';
import { Button, styles as ui } from './ui';

function shortLabel(item: RoomLayerItem) {
  if (item.kind === 'toy') {
    if (/Ball$/.test(item.toyId)) return 'Bumba';
    if (item.toyId === 'mouse') return 'Pele';
    if (item.toyId.startsWith('scratchPost')) return 'Stabiņš';
  }
  if (item.kind !== 'decoration') return;
  const id = item.decorationId;
  if (id.startsWith('yarn')) return 'Kamols';
  if (/shelf|shelving|library|bookCubby|ledges/i.test(id)) return 'Plaukts';
  if (/carpet|rug/i.test(id)) return 'Paklājs';
  if (/^tv|officeTv/i.test(id)) return 'TV';
  if (/chair|stool|seat/i.test(id)) return 'Krēsls';
  if (/^lamp|Lamp|spotlight/i.test(id)) return 'Lampa';
  if (/table|desk|island/i.test(id)) return 'Galds';
  if (/window/i.test(id)) return 'Logs';
  if (/poster|portrait/i.test(id)) return 'Plakāts';
  if (/book/i.test(id)) return 'Grāmatas';
  if (/Vase/i.test(id)) return 'Vāze';
  if (/Cup/i.test(id)) return 'Krūze';
  if (/^sofaPillow/.test(id)) return 'Spilvens';
  if (id.startsWith('sofa')) return 'Dīvāns';
  if (item.decorationId.startsWith('bowl')) return 'Bļoda';
  if (item.decorationId.startsWith('plant')) return 'Augs';
  if (item.decorationId.startsWith('catTree')) return 'Kaķu koks';
  const name = lv.store.decorationName[id as keyof typeof lv.store.decorationName]?.toLowerCase();
  const noun = name?.split(/\s+/).find(word =>
    /^(skapis|skapītis|gulta|gultiņa|spogulis|vanna|plīts|izlietne|kumode|gaismeklis|galds|galdiņš|krēsls|dators|monitors|duša|ledusskapis|servīze|durvis|sols|kaste|grozs|trauks|trauciņš|trauciņi|pufs|soliņš|aizkars|čības|blociņš|vilcieniņš|pulkstenis|eglīte|kamīns|paklājiņš|panelis|paneļi|virtene|mikseris|robots|dozators|paplāte|maiss|karuselis|termoss|plaukts|aizkari|spilvens|glezna|naktsgaldiņš)$/.test(word));
  if (noun) return noun[0].toUpperCase()+noun.slice(1);
}

function display(item: RoomLayerItem, pet: PetProfile) {
  const name = (labels: Record<string, string>, key: string) => labels[key]?.replace(/\s*\(animēt[as]\)/gi, '').replace(/\s+/g, ' ');
  if (item.kind === 'bed') return { source: getCatBedSource(pet.bedId), name: 'Guļvieta' };
  if (item.kind === 'toy') return { source: getCatToySource(item.toyId), name: name(lv.store.toyName, item.toyId) };
  return { source: CAT_DECORATION_CATALOG[item.decorationId as CatDecorationId]?.source,
    name: name(lv.store.decorationName, item.decorationId) };
}

const clock = { worldMs: 12 * 3600000, realMs: 1, speed: 0, weather: 'clear' } as const;
export type PreviousTrack = { line: CourseStroke; picks: string[] };
const tricks=[
  {id:'loop',name:'Cilpa',icon:'reload-outline',hint:'Velc apli un savieno galus!'},
  {id:'zigzag',name:'Zigzags',icon:'pulse-outline',hint:'Velc pa labi, pa kreisi un vēlreiz!'},
  {id:'spiral',name:'Spirāle',icon:'at-outline',hint:'Sāc ar mazu apli un tin arvien lielāku!'},
  {id:'hop',name:'Lēciens',icon:'arrow-up-outline',hint:'Velc līdz bultiņai uz mēbeles!'},
  {id:'crawl',name:'Tunelis',icon:'enter-outline',hint:'Istabā “Zem augstā krēsla” velc cauri starp kājām!'},
] as const;
// The shelf course has one order. Its ids match the points of demoStroke:
// the first stop uses points 1 and 2, every later stop uses one more.
const shelfStops=[
  {id:'run-tunnel',name:'Zem krēsla'},
  {id:'run-table',name:'Galds'},
  {id:'run-bookcase',name:'Grāmatas'},
  {id:'run-ledge',name:'1. plaukts'},
  {id:'run-finish',name:'Finišs'},
] as const;
// The hop includes recovery on the board. Count it just after forepaw
// contact, using the actor's clock for the initial turn and running push.
function stopTime(leg:CatMotionLeg) {
  if(leg.kind!=='hop')return leg.duration;
  const {takeoffTime,actionTime,actionDuration}=catMotionSample([leg],0);
  const contact=leg.flightSeconds ? takeoffTime+leg.flightSeconds : actionDuration*CAT_JUMP_TOUCHDOWN;
  return Math.min(leg.duration,contact-actionTime+.05);
}
// Count only the next stop in order. Landing further along the course does
// not fill in the ones that were skipped. Times are seconds from the start.
function followStops(legs: readonly CatMotionLeg[]=[], from=0) {
  const times:number[]=[];
  let at=from,time=0;
  for(const leg of legs) {
    if(at===shelfStops.length)break;
    const reached=leg.supportId===shelfStops[at]?.id && (at===0 ? leg.animation==='crawl'
      : leg.kind==='hop' && leg.path.at(-1)![1]>FLOOR_Y+.01);
    if(reached) {at++;times.push(time+stopTime(leg));}
    time+=leg.duration;
  }
  return {at,times};
}

// Each trip to the floating flag stands for a visit to the board below.
// Keep a return to the preceding ledge, even if it stays above the board.
function snapCourseFlag(points:Ink[],goal:Ink,ledge:Ink|undefined,width:number,scale:number) {
  const {left,top}=courseFlagPosition(goal,width,scale);
  const fx=(left+17-width/2)/scale,fy=(top+17-width/2)/scale;
  const line:Ink[]=[];
  const distance=(p:Ink,q:Ink)=>Math.hypot(p.x-q.x,p.y-q.y)*scale;
  // Only straighten a direct approach. Stop at this visit's nearest
  // ledge sample so a previous crossing of the gap is never erased.
  function approach() {
    if(!ledge)return;
    const dx=fx-ledge.x,dy=fy-ledge.y,len=Math.hypot(dx,dy);
    if(len<1)return;
    let from=-1,nearest=14;
    for(let i=line.length-1;i>=0;i--) {
      const p=line[i],d=distance(p,ledge);
      if(d<nearest) {nearest=d;from=i;}
      else if(from>=0 && d>18)break;
      const x=p.x-ledge.x,y=p.y-ledge.y,t=(x*dx+y*dy)/(len*len);
      if(t<0 || t>1.15 || Math.abs(x*dy-y*dx)*scale>=11*len)break;
    }
    if(from<0 || from===line.length-1)return;
    const last=line.at(-1)!;
    const t=Math.min(.85,((last.x-ledge.x)*dx+(last.y-ledge.y)*dy)/(len*len));
    return {from,point:{x:ledge.x+t*(goal.x-ledge.x),y:ledge.y+t*(goal.y-ledge.y)}};
  }
  for(let i=0;i<points.length;i++) {
    const p=points[i],last=i===points.length-1;
    line.push(p);
    if((!ledge && !last) || Math.hypot(fx-p.x,fy-p.y)*scale>=(last ? 22 : 18))continue;
    const direct=approach();
    if(direct)line.length=direct.from+1;
    else {
      const hit=line.findLastIndex(q=>distance(q,goal)<19);
      const stem=hit>=0 && line.slice(hit).every(q=>Math.abs(q.x-goal.x)*scale<22 &&
        q.y<=goal.y+19/scale && q.y>=fy-22/scale);
      line.length=stem ? hit : line.length-1;
    }
    line.push(goal);
    if(!ledge)break;
    // Ignore the stem on departure, stopping at the first floor sample
    // or the next ledge. Use the closest touch on a sampled reversal.
    while(i+1<points.length) {
      const q=points[i+1];
      if(distance(q,ledge)<14) {
        while(i+2<points.length && distance(points[i+2],ledge)<distance(points[i+1],ledge))i++;
        break;
      }
      if(q.y>goal.y+9/scale)break;
      i++;
    }
  }
  // Keep the ledge lit while the finger is still crossing the gap.
  const partial=approach();
  if(partial)line.splice(partial.from+1,Infinity,partial.point);
  return line;
}
export type TrailTrick=typeof tricks[number]['id'];
type Props = {
  auto?:boolean;
  preparedMap?:ReturnType<typeof trailMap>;
  onIdle?:(idle:boolean)=>void;
  badges?:ReadonlySet<TrailTrick>;
  onEarn?:(ids:TrailTrick[])=>void;
  lastGood?: PreviousTrack;
  onRemember?: (track?: PreviousTrack) => void;
  pet: PetProfile;
  change: (pet: PetProfile) => void;
  undo?: () => void;
  initial?: string[];
  covered: boolean;
  onPick?: (ids: string[]) => void;
  onPranks?: () => void;
  line?: CourseStroke;
  fast?: boolean;
  onSpeed?: (fast:boolean) => void;
  onLine?: (ink: CourseStroke) => void;
};
export function Trail({ auto, preparedMap, onIdle, badges, onEarn, pet, change, undo, covered, lastGood, onRemember, onPick, onPranks, line: saved, onLine, fast: pace = true, onSpeed, initial = [] }: Props) {
  // Replay the course from local state. The saved stroke stays in place, so
  // leaving the room or stopping halfway never loses a part of the course.
  const [tour, setTour] = useState<CourseReplay>();
  const leg = tour?.legs[tour.at];
  const line = useMemo<CourseStroke | undefined>(() => tour && leg
    ? { points: leg.points, start: leg.start, fallen: tour.fallen } : saved, [tour, leg, saved]);
  const fast = leg?.fast ?? pace;
  const [framed, frameCourse] = useState(false);
  const [showTricks, setShowTricks] = useState(false);
  const [savedPicks, storePicks] = useState(initial);
  function setPicked(ids: string[]) { storePicks(ids); onPick?.(ids); }
  const camera = useSharedValue({ x: 0, y: 0, scale: 1 });
  const [editing, setEditing] = useState(false);
  const screen=useWindowDimensions();
  const cardWidth = Math.max(76, Math.min(96, (screen.width - 36) / 3.55));
  const [box, setBox] = useState(false);
  const [selection, select] = useState<string | RoomPlacementDraft>();
  const moving = typeof selection === 'string' ? selection : undefined;
  const draft = typeof selection === 'object' ? selection : undefined;
  const [message, setMessage] = useState('');
  const [ready, setReady] = useState(false);
  const [run, setRun] = useState(0);
  const [index, setIndex] = useState(-1);
  const [paused, setPaused] = useState(false);
  const [released, setReleased] = useState<PetProfile>();
  const [width, setWidth] = useState(0);
  const { active: focused, reduceMotion } = useAnimationActivity();
  const active = focused && !covered;
  const [queued, setQueued] = useState<Ink[]>();
  const [part, setPart] = useState(0);
  const [replay, queueReplay] = useState(false);
  const onReady = useCallback(() => {
    setReady(true);
    if (replay) { queueReplay(false); setIndex(0); }
  }, [replay]);
  const picker = useRef<NativeRoomPicker | undefined>(undefined);
  const room = useMemo(() => playOptions(pet), [pet]);
  const world = room.nativeWorld;
  const drawing = useMemo(() => released ? playOptions(released).nativeWorld : world, [released, world]);
  const finishes = roomSurfaces(pet);
  const available = useMemo(() => auto ? [] : stopsFor(pet), [auto,pet]);
  const stops = useMemo(() => trailStops(savedPicks, available), [savedPicks, available]);
  const picked = useMemo(() => stops.map(stop => stop.id), [stops]);
  useEffect(() => {
    if (picked.length !== savedPicks.length) onPick?.(picked);
  }, [picked, savedPicks, onPick]);
  const edit = useMemo(() => selection && editing ? placement(pet, world, selection) : undefined, [editing, pet, selection, world]);
  const preview = useNativeValue<NativeRoomObject | undefined>(undefined);
  const previewReset = useNativeValue(0);
  const clearPreview = useCallback(()=>resetRoomPreview(preview,previewReset),[preview,previewReset]);
  useLayoutEffect(()=>clearPreview,[clearPreview, selection, covered]);
  const suggestion = useMemo(() => edit?.suggest(), [edit]);
  function saveTrack() {
    if (saved && (drawn?.beats.length || picked.length)) onRemember?.({ line:saved, picks:picked });
  }
  function undoTrack() {
    if (!lastGood) return;
    reset(); setPicked(lastGood.picks); onLine?.(lastGood.line); onRemember?.(undefined);
  }
  const [impacts, setHits] = useState(() => new Map<string,TrailKnockState>());
  const [arrived, setArrived] = useState(false);
  const falling = [...impacts.values()].some(state=>!state.fall?.settled);
  const [suggestionIndex,advanceSuggestion] = useState(-1);
  const [finishesCount, countFinish] = useState(0);
  const liveRun = useRef(run);
  useLayoutEffect(() => { liveRun.current = run; }, [run]);
  const [attention,lookAt] = useState<CatCommandAttention & { brush?: Ink }>();
  // A single piece of furniture is easy to misjudge in close-up. Start
  // those examples with the same room framing as the furnished apartment.
  const [wide,setWide] = useState(()=>world.objects.some(o=>o.instanceId==='passage-demo' || o.instanceId==='seat-demo'));
  const canKnock=useMemo(()=>world.objects.some(trailKnockable),[world]);
  const preparedKnock=useMemo(()=>canKnock ? trailProps(world.objects) : undefined,[canKnock,world]);
  const recordHit = useCallback((id: string, state: TrailKnockState) => {
    if (run !== liveRun.current || !state.fall) return;
    setHits(old => new Map(old).set(id, state));
    if (!state.fall.settled && !reduceMotion) {
      const plan = preparedKnock?.get(id);
      const {slide,flight,time,contact} = state.fall;
      const now = Date.now();
      if (plan) lookAt({id:now,issuedAt:now-time*1000,fallenProp:{from:plan.center,slide,flight},
        brush:contact && projectWorld(contact,world.width),
        target:trailKnockPose(plan,{...state.fall,time:slide+1.6*flight}).position});
    }
  }, [run,reduceMotion,preparedKnock,world.width]);
  const map = useMemo(() => preparedMap ?? trailMap(world), [preparedMap,world]);
  const shelfRun = world.objects.some(o=>o.instanceId==='run-tunnel');
  // The course goes under this chair, so its seat is never a target.
  const perches = useMemo(() => trailMarkers(world,map).filter(p=>p.id!=='run-tunnel'), [world,map]);
  const demo = useMemo(() => demoStroke(world,map), [world,map]);
  // The end of a replay hands the same points and start back to the saved
  // stroke. Depend on those, so the finished route is not planned again.
  const ink = line?.points, inkStart = line?.start;
  const drawn = useMemo(() => ink?.length && !editing ? drawTrail(world, ink, fast, map, inkStart) : undefined, [world, ink, inkStart, fast, editing, map]);
  const playable=useMemo(()=>{
    const points=line?.points ?? [];
    return drawn?.trimmed ? points.slice(0,points.length-drawn.trimmed.length+1) : points;
  },[line,drawn]);
  const hasDemo = !onPranks && demo.length>1;
  // Match the row shown before drawing, so the room keeps its size.
  const controls = {minHeight:hasDemo ? 54 : 94};
  const canZoom = !auto && !onPranks && !editing && !undo && !stops.length;
  const far = !!drawn?.preview.some(p=>Math.max(Math.abs(p.x),Math.abs(p.y))>world.width*(shelfRun ? .38 : .33));
  // One framing for a whole replay, so the camera never jumps between legs.
  const zoom = auto ? 1.08 : canZoom && !wide && !framed && !far ? shelfRun ? 1.14 : 1.43 : 1;
  const route = useMemo(() => drawn ?? planTrail(room, stops), [drawn, room, stops]);
  const started = index >= 0;
  // Keep the cat's contact channels mounted between preview and playback.
  // Only an active plan can apply an impact to an object.
  const knockPlans = useMemo(() => {
    const legs = drawn?.beats[0]?.native.legs;
    if (!drawn || (!started && !line?.fallen?.size)) return;
    if (!reduceMotion && !line?.fallen?.size) return preparedKnock;
    const plans = started && legs?.length && reduceMotion ? stillProps(world,legs) : trailProps(world.objects);
    for (const [id, plan] of plans) {
      plan.resting = line?.fallen?.get(id);
      if (!started && !plan.resting) plans.delete(id);
    }
    return plans.size ? plans : undefined;
  }, [drawn, world, started, reduceMotion, line?.fallen, preparedKnock]);
  const beat = route.beats[index], playing = !!beat;
  const end = drawn && started && !playing ? drawn.beats[0]?.native.path.at(-1) : undefined;
  // Earlier strokes of the same course count too. Legs keep their identity,
  // so each one is planned once per room layout.
  const planCache = useMemo(() => ({ world, legs: new WeakMap<CourseLeg, readonly CatMotionLeg[]>() }), [world]);
  const earlier = tour ? tour.legs.slice(0,tour.at) : line?.before;
  const base = shelfRun ? (earlier ?? []).reduce((count,part)=>{
    let legs=planCache.legs.get(part);
    if(!legs) {
      legs=drawTrail(planCache.world,part.points,part.fast,map,part.start).beats[0]?.native.legs ?? [];
      planCache.legs.set(part,legs);
    }
    return followStops(legs,count).at;
  },0) : 0;
  const milestones = useMemo(()=>followStops(shelfRun ? drawn?.beats[0]?.native.legs : undefined,base),[shelfRun,drawn,base]);
  const planned = milestones.at, nextStop = shelfStops[planned];
  const lastLeg = drawn?.beats[0]?.native.legs?.at(-1);
  const atFinish = shelfRun && lastLeg?.supportId==='run-finish' && lastLeg.path.at(-1)![1]>FLOOR_Y+.01;
  const returning=shelfRun && base===shelfStops.length && lastLeg?.animation==='crawl' &&
    lastLeg.supportId==='run-tunnel' && lastLeg.path.at(-1)!.every((v,k)=>Math.abs(v-world.home[k])<.01);
  const returnSteps=useMemo(()=>{
    if(!returning)return;
    const steps=['1. plaukts','Grāmatas','Galds','Grīda','Zem krēsla'];
    let time=0;
    const times=drawn!.beats[0].native.legs!.map(leg=>{
      const reached=time+stopTime(leg);
      time+=leg.duration;
      return reached;
    });
    return times.length===steps.length ? {steps,times} : undefined;
  },[drawn,returning]);
  // Stop five is a checkpoint. The player can finish on the shelf or
  // carry on to the floor without losing the completed course.
  const extended=shelfRun && !nextStop && !!lastLeg && !atFinish && !returning;
  const floorFinish=extended && lastLeg.path.at(-1)![1]<=FLOOR_Y+.01;
  const won = shelfRun && started && !playing && !nextStop;
  const [inkCount,setInkCount]=useState<number>();
  const highlighted=inkCount??planned;
  const returnLine=useMemo(()=>{
    if(!won || !atFinish || !end || demo.length!==7)return;
    const points=demo.slice().reverse();
    const back=drawTrail(world,points,fast,map,end);
    const legs=back.beats[0]?.native.legs;
    return !back.trimmed && legs?.length===5 && legs.at(-1)?.animation==='crawl' &&
      legs.slice(0,4).every(l=>l.animation==='jumpOff') ? points : undefined;
  },[won,atFinish,end,demo,world,fast,map]);
  // After an arrival point at the next stop in order, if the cat can get there.
  const stopGuide = useMemo(()=>{
    if(!shelfRun || !end || planned>=shelfStops.length)return;
    const to=planned ? demo.slice(planned+2,planned+3) : demo.slice(1,3);
    if(!to.length)return;
    const points=[projectWorld(end,world.width),...to];
    const plan=drawTrail(world,points,fast,map,end);
    return !plan.trimmed && followStops(plan.beats[0]?.native.legs,planned).at>planned ? points : undefined;
  },[shelfRun,end,planned,demo,world,fast,map]);
  const descent = !won && !stopGuide && end && end[1] > FLOOR_Y+.01
    ? [projectWorld(end,world.width),projectWorld(world.home,world.width)] : undefined;
  const onward = shelfRun ? stopGuide : end && !descent && canZoom && perches.length
    ? [projectWorld(end,world.width),perches[Math.max(0,suggestionIndex)%perches.length]] : undefined;
  // When the finger lifts, turn in place while the player studies the
  // preview. Reuse the actor's normal supported turn, without starting
  // the route clock, collecting contacts or firing completion callbacks.
  const faceStart = useMemo(() => {
    const legs=drawn?.beats[0]?.native.legs;
    if(started || replay || reduceMotion || !legs?.length || drawn?.blocked!==undefined)return;
    const [start,next]=legs[0].path;
    if(!next || start[1]>FLOOR_Y+.01)return;
    return {path:[start],heading:Math.atan2(next[0]-start[0],next[2]-start[2]),duration:0,distance:0,jump:false};
  },[drawn,started,replay,reduceMotion]);
  const key = playing ? 'trail-' + run + '-' + index + (part ? '-' + part : '') : undefined;
  // Tick off each stop as the cat gets there. The last one waits for the
  // real arrival. Pausing keeps the time already played.
  const initialDone=returnSteps ? 0 : base;
  const [passed,setPassed]=useState<{key:string;count:number}>();
  const [touchdownKey,setTouchdownKey]=useState<string>();
  const touchdown=!!key && key===touchdownKey && floorFinish && !reduceMotion;
  // The actor clock excludes the initial turn, pauses and stalled frames.
  // Ignore late reports from a previous replay and wait for real completion
  // before awarding the last stop.
  const liveKey = useRef<string | undefined>(undefined);
  const reportProgress=useCallback((_:number[],elapsed?:number,event?:string)=>{
    if(!key || event!==key || key!==liveKey.current || elapsed===undefined || paused || !active || reduceMotion)return;
    const times=returnSteps?.times??milestones.times;
    const count=Math.min(shelfStops.length-(extended ? 0 : 1),initialDone+times.filter(time=>elapsed>=time).length);
    if(count>initialDone && (passed?.key!==key || passed.count<count))setPassed({key,count});
    // Let one sparkle appear as the forepaws land. The actor still has
    // to finish the recovery before the floor checkmark and star appear.
    if(floorFinish && !touchdown && lastLeg.kind==='hop') {
      const local=elapsed-(beat.native.duration-lastLeg.duration);
      if(local<0)return;
      const sample=catMotionSample([lastLeg],local);
      if(sample.kind==='hop' && sample.progress>=CAT_JUMP_TOUCHDOWN)setTouchdownKey(key);
    }
  },[key,active,paused,reduceMotion,milestones,initialDone,returnSteps,passed,extended,floorFinish,touchdown,lastLeg,beat]);
  const done = playing ? passed && passed.key===key ? passed.count : initialDone : started ? planned : initialDone;
  const destination=drawn?.beats[0]?.native.path.at(-1);
  const nextPlan=useMemo(()=>queued && destination ? drawTrail(world,queued,fast,map,destination) : undefined,
    [queued,destination,world,fast,map]);
  // In the shuffle screen the generated path runs once the scene is ready.
  // Stop the countdown as soon as the player touches the drawing surface.
  const [drawingNow,setDrawingNow]=useState(false);
  const [autoBlocked,setAutoBlocked]=useState(false);
  const idle=active && ready && started && !playing && !replay && !drawingNow;
  useLayoutEffect(()=>{onIdle?.(idle);},[onIdle,idle]);
  useEffect(()=>{
    if(!auto || !ready || !active || started || drawingNow || autoBlocked || replay || !drawn?.beats.length || drawn.blocked!==undefined)return;
    const timer=setTimeout(()=>setIndex(0),line?.start ? 160 : 950);
    return ()=>clearTimeout(timer);
  },[auto,ready,active,started,drawingNow,autoBlocked,replay,drawn,line]);
  const canQueue=!!drawn && playing && !reduceMotion && !paused && !tour;
  useEffect(() => {
    const frame = beat && !drawn && !reduceMotion ? trailFrame(world,beat) : {x:0,y:0,scale:zoom};
    camera.set(!beat || drawn || reduceMotion ? frame : withTiming(frame, { duration: 540 }));
  }, [camera, world, beat, drawn, reduceMotion, zoom]);
  // Filament may still deliver reports from a stopped run after replay.
  useLayoutEffect(() => {
    liveKey.current = key;
    return () => { liveKey.current = undefined; };
  }, [key]);
  const playback = useMemo(() => ({ kind: 'segment' as const, mood: beat?.mood ?? 'idle',
    segment: beat?.animation ? createRoomActivitySegment(beat.animation, beat.reverse, beat.animationFps)
      : catModelRegistry.getSegment(beat?.mood ?? 'idle') }), [beat]);
  const release = useCallback((event: string, roll: SofaBallRoll) => {
    const ball = world.objects.find(item => item.instanceId === roll.ballId);
    if (!ball || event !== key || event !== liveKey.current || ball.supportId !== roll.sofaId) return false;
    setReleased(previous => applyRoomObjectEdits(previous ?? pet, [{ instanceId: ball.instanceId, support: undefined,
      offset: nativeObjectPlacementOffset(world, ball, roll.end) }]));
    return true;
  }, [key, pet, world]);
  const finish = useCallback((event: string) => {
    if (event !== key || event !== liveKey.current) return;
    const roll = beat?.native.sofaBallRoll;
    // A previous ball's release cannot authorize this chase.
    const dropped = released?.placedToys?.some(toy => toy.instanceId === beat?.target && !toy.support);
    // With reduced motion the engine skips the moving object contacts.
    if (reduceMotion && roll && !dropped) release(event, roll);
    liveKey.current = undefined;
    if (route.beats[index + 1]?.chaseReleasedBall && !dropped) {
      setQueued(undefined); setIndex(-1); setReleased(undefined); setReady(false); setRun(value => value + 1);
      setMessage('Ķepiņa netrāpīja bumbai. Mēģini vēlreiz!');
      return;
    }
    if (beat.target === 'drawn') { setArrived(true); return; }
    if (index + 1 === route.beats.length)
      setMessage('Finišs! Pamēģini citu secību.');
    setIndex(value => value === index ? value + 1 : value);
  }, [beat, index, key, reduceMotion, release, released, route.beats]);
  // Keep the camera on the last landing until the books hit the floor.
  // Bound the wait if a native callback is lost during a scene change.
  useEffect(()=>{
    if (!active || paused || !arrived || !beat || drawingNow) return;
    const timer=setTimeout(()=>{
      const landed=falling ? new Map([...impacts].map(([id,state])=>{
        const fall = state.fall;
        return [id,fall ? {...state,fall:{...fall,settled:true,time:fall.slide+1.6*fall.flight}} : state] as const;
      })) : impacts;
      const next=tour && nextLeg(tour,landed);
      if(next) {
        // Go straight on from this landing in the live scene. The new part
        // gives the leg its own key, as for a stroke queued by the child.
        setArrived(false); setHits(new Map());
        setTour(next); setPart(value=>value+1);
        return;
      }
      if(tour) {
        // Keep the props where this replay dropped them when continuing.
        if(saved)onLine?.({...saved,fallen:tour.fallen});
        setTour(undefined);
      }
      const up = (beat.native.path.at(-1)?.[1] ?? FLOOR_Y) > FLOOR_Y + .01;
      const prompts=['Velc no kaķa tālāk!', 'Pamēģini uzzīmēt cilpu!', 'Velc lēni, tad strauji!', 'Izmēģini zigzagu!'];
      setMessage(returning ? 'Turp un atpakaļ! Tagad izdomā savu taku!' : shelfRun ? atFinish
        ? nextStop ? 'Esmu augšā! Izlaidām pieturu · '+nextStop.name+'. Mēģināsim vēlreiz?'
          : 'Urā, finišs! Vai tiksi atpakaļ zem krēsla?'
        : nextStop ? 'Nākamā pietura · '+nextStop.name+'. Velc no kaķa!' : 'Finišs! Velc no kaķa tālāk!'
        : up ? 'Spied uz bultiņas vai velc uz grīdu!' : 'Finišs! '+prompts[finishesCount%prompts.length]);
      if(!up) {
        countFinish(n=>n+1);
        advanceSuggestion(previous=>{
          const last=line?.start ?? world.home;
          const from=projectWorld(last,world.width);
          const visited=perches.findIndex(p=>Math.hypot(p.x-from.x,p.y-from.y)<12);
          const next=(previous+1)%Math.max(1,perches.length);
          return next===visited && perches.length>1 ? (next+1)%perches.length : next;
        });
      }
      // Ignore shapes lost to an obstacle detour or an approach to a perch.
      const intended=trailShape(playable);
      const shape=intended && drawn && trailShape(drawn.preview)===intended ? intended : undefined;
      const earned:TrailTrick[]=shape ? [shape] : [];
      if(beat.native.legs?.some(l=>l.kind==='hop'))earned.push('hop');
      if(beat.native.legs?.some(l=>l.animation==='crawl'))earned.push('crawl');
      if(earned.length)onEarn?.(earned);
      // Shapes still count here, but the course keeps its own guidance.
      const cheer=shelfRun ? undefined : shape;
      if(cheer) {
        const name=cheer==='loop' ? 'Cilpa!' : cheer==='spiral' ? 'Spirāle!' : 'Zigzags!';
        const challenge=cheer==='loop' ? 'Pamēģini zigzagu!' : cheer==='zigzag' ? 'Pamēģini spirāli!' : 'Pamēģini cilpu!';
        setMessage(name+' '+(up ? 'Velc no manis uz grīdu!' : challenge));
      }
      if(!reduceMotion && !falling && !queued) {
        const now=Date.now(),at=beat.native.path.at(-1)!;
        // Look back at the child after the last landing, also on a shelf.
        lookAt({id:now,issuedAt:now,trailFinish:(shelfRun && !nextStop) ? 'course' : cheer ?? (up ? 'perch' : 'floor'),target:[at[0]+.5,at[1]+.65,at[2]+.5]});
      }
      setArrived(false);
      if(queued && destination && nextPlan?.beats.length && onLine) {
        setAutoBlocked(false);
        // Preserve the live scene and contacts. Advance the command key
        // before any late callback from the previous route can arrive.
        if(line)onRemember?.({line,picks:[]});
        onLine({points:queued,start:destination,fallen:new Map([...(line?.fallen ?? []),...landed]),
          before:line && courseLegs(line,fast,far)});
        setPart(value=>value+1); setQueued(undefined);
        setHits(new Map());
        if(!cheer)setMessage('');
      } else {
        if(falling)setHits(landed);
        setIndex(value=>value===index ? value+1 : value);
      }
    },reduceMotion ? 0 : falling ? 2500 : queued || (tour && tour.at+1<tour.legs.length) ? 40 : 90);
    return ()=>clearTimeout(timer);
  },[active,paused,arrived,beat,drawingNow,falling,index,reduceMotion,impacts,finishesCount,line,perches,world,
    queued,destination,nextPlan,playable,drawn,onLine,onRemember,onEarn,tour,saved,fast,far,
    shelfRun,atFinish,nextStop,returning]);
  function replayCourse() {
    if (!line || !drawn) return;
    const legs = courseLegs(line,fast,far);
    reset(); queueReplay(true);
    // A single stroke from home already replays from a clean room.
    if (legs.length>1) {
      setTour({legs,at:0,fallen:new Map()});
      frameCourse(legs.some(l=>l.far));
    }
  }
  function reset() {
    setTour(undefined); frameCourse(false);
    setPart(0); setQueued(undefined);
    liveKey.current = undefined;
    setArrived(false);
    lookAt(undefined); setHits(new Map()); queueReplay(false); setIndex(-1); setReleased(undefined); setPaused(false); setReady(false);
    setRun(value => value + 1); setMessage('');
  }
  // Prepare another route in the live scene. The next part gives it a new
  // command key, so late reports from the finished route stay rejected.
  function continueTrack() {
    setPart(value => value + 1); setQueued(undefined); frameCourse(false);
    setArrived(false); lookAt(undefined); setHits(new Map());
    setPaused(false); setIndex(-1);
  }
  useEffect(() => {
    if (!active || paused || !beat || arrived) return;
    const timeout = setTimeout(() => {
      if (liveKey.current !== key) return;
      liveKey.current = undefined;
      setTour(undefined); frameCourse(false);
      // Remounting the surface discards the responder without a release.
      setDrawingNow(false); setAutoBlocked(false);
      setQueued(undefined); setIndex(-1); setReleased(undefined); setReady(false); setRun(value => value + 1);
      setMessage('Kaķis apstājās. Pamēģini pārbīdīt pieturu.');
    }, (beat.native.duration + 9) * 1000);
    return () => clearTimeout(timeout);
  }, [active, paused, beat, key, arrived]);
  const items: RoomLayerItem[] = editing ? box ? playBox : [
    ...room.decorations.map(d => ({ ...d, kind: 'decoration' as const })),
    ...room.toys.map(t => ({ ...t, kind: 'toy' as const })),
    ...(pet.bedId ? [{ kind: 'bed' as const }] : []),
  ] : available.map(s => s.item);
  const pendingPick = useRef<symbol | undefined>(undefined);
  useLayoutEffect(() => () => { pendingPick.current = undefined; },
    [editing, box, selection, pet, picked, playing, replay, covered]);
  function choose(id: string) {
    if (playing || replay) return;
    if (index !== -1 || line?.start) reset();
    setMessage('');
    if (editing) {
      const item = box && playBox.find(entry => itemId(entry) === id);
      if (item) select(draft?.target.id === id ? undefined : createRoomPlacementDraft({ kind: item.kind, id }, pet));
      else select(moving === id ? undefined : id);
      return;
    }
    const stop = available.find(item => item.id === id);
    if (!stop) { setMessage('Izvēlies kādu no mantām zem trases.'); return; }
    if (picked.length >= MAX_STOPS) { setMessage('Trase pilna. Noņem kādu pieturu.'); return; }
    if (movableStop(stop) && picked.includes(id)) { setMessage('Šī rotaļlieta aizripos. Izvēlies citu!'); return; }
    saveTrack(); onLine?.({ points:[] }); setPicked([...picked, id]);
  }
  const scale = width / world.width * zoom;
  const xy = (p: { x:number; y:number }) => ({ x: width / 2 + p.x * scale, y: width / 2 + p.y * scale });
  const prints = useMemo(() => {
    const marks: { x:number; y:number; angle:number }[] = [];
    let gap = 9;
    for (const { native } of route.beats) {
      const points = native.path.map(point => projectWorld(point, world.width));
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1], b = points[i];
        const dx = (b.x - a.x) * scale, dy = (b.y - a.y) * scale;
        const length = Math.hypot(dx, dy);
        for (; gap < length; gap += 18) marks.push({
          x: width / 2 + scale * a.x + dx * gap / length, y: width / 2 + scale * a.y + dy * gap / length,
          angle: Math.atan2(dx, -dy),
        });
        gap -= length;
      }
    }
    return marks;
  }, [route, scale, width, world.width]);
  function commit(next: PetProfile | undefined, success: string) {
    if (!next) { setMessage('Te nepietiek vietas. Izvēlies brīvu laukumu.'); return; }
    onRemember?.(undefined);
    if (line?.start) onLine?.({ points:line.points });
    change(next); select(undefined); setMessage(success);
  }
  function dropTarget(x:number,y:number) {
    const point = { x: (x - width / 2) / scale, y: (y - width / 2) / scale };
    const snap = suggestion && Math.hypot(point.x - suggestion.point.x, point.y - suggestion.point.y) * scale <= 22;
    return { point, snapped: snap ? suggestion : undefined };
  }
  async function tap(x: number, y: number) {
    if (!width || playing || replay || covered) return;
    if(auto) {
      setAutoBlocked(false);
      if(started && drawn?.beats.length)replayCourse();
      return;
    }
    if (editing && selection) {
      const {point,snapped} = dropTarget(x,y);
      commit(snapped?.next ?? edit?.drop(point), draft ? 'Pievienots!' : 'Pārvietots!');
      return;
    }
    if (box) { setMessage('Izvēlies mantu trasei.'); return; }
    const point = {x:(x-width/2)/scale,y:(y-width/2)/scale};
    if (!editing && tunnelGuide?.some(p=>Math.hypot(point.x-p.x,point.y-p.y)*scale<22)) {
      trace(shelfRun ? demo.slice(0,3) : demo);
      return;
    }
    if(!started && goal && !stops.length) {
      const flag=courseFlagPosition(goal,width,scale);
      if(Math.hypot(flag.left+17-x,flag.top+17-y)<22) { addStop(4);return; }
    }
    const board=!editing && !started && !stops.length && map().boardAt?.(point);
    const near = !editing && !started && !stops.length &&
      (board ? perches.find(p=>p.id===board.id) : closestMarker(point,perches));
    if (near) {
      const prior = drawn?.beats.length && line ? playable : [projectWorld(line?.start ?? world.home,world.width)];
      const last = prior.at(-1)!;
      if (Math.hypot(last.x-near.x,last.y-near.y)>1) trace([...prior,near]);
      return;
    }
    const next = descent ?? onward;
    if (!editing && next && Math.hypot(point.x-next.at(-1)!.x,point.y-next.at(-1)!.y)<22) {
      // The arrow is the command to go. A route that cannot be planned
      // stays on screen as blocked, with the cat still waiting here.
      const reachable = drawTrail(world,next,fast,map,end).beats.length>0;
      trace(next);
      if (reachable) setIndex(0);
      return;
    }
    const request = Symbol();
    pendingPick.current = request;
    const current = picker.current;
    const id = await current?.pick(x, y).catch(() => undefined);
    if (current !== picker.current || request !== pendingPick.current) return;
    if (id && items.some(item => itemId(item) === id)) choose(id);
    else if (!editing) setMessage(index >= 0 ? 'Velc no kaķa uz nākamo vietu!' : 'Velc ar pirkstu pa istabu!');
    else setMessage('Izvēlies mantu attēlā vai sarakstā.');
  }
  // Each tap adds the next stop to the line, also to one drawn by hand.
  function addStop(at: number) {
    if(playing || replay || covered || returnSteps)return;
    if(at<planned) {
      setMessage(nextStop ? shelfStops[at].name+' jau ir takā. Nākamā pietura · '+nextStop.name+'!'
        : started ? 'Visas pieturas izietas! Spied “Vēlreiz”!' : 'Visas pieturas ir takā. Spied “Aiziet!”');
      return;
    }
    if(at>planned) { setMessage('Sāc te · '+nextStop.name+'!'); return; }
    const to=at ? demo.slice(at+2,at+3) : demo.slice(1,3);
    if(!to.length) { setMessage('Līdz šai pieturai netieku. Pārbīdi šķēršļus!'); return; }
    const prior=started && end ? [projectWorld(end,world.width)] : drawn?.beats.length && line ? playable
      : [projectWorld(line?.start ?? world.home,world.width)];
    trace([...prior,...to]);
  }
  const selected = draft?.item ?? items.find(item => itemId(item) === moving);
  const marker = suggestion && xy(suggestion.point);
  const positions = (id: string) => {
    const visits = picked.flatMap((pick, i) => pick === id ? [i + 1] : []);
    return visits.length > 3 ? '×' + visits.length : visits.join('·');
  };
  const blocked = route.blocked;
  const current = !drawn && beat && stops[beat.stop]?.item;
  const continuation = useMemo(()=>started ? new Map([...(line?.fallen ?? []), ...impacts]) : undefined,
    [started,line?.fallen,impacts]);
  function strokeFor(points: Ink[], drag:boolean): CourseStroke {
    const end = drawn?.beats[0]?.native.path.at(-1);
    const anchor = end && projectWorld(end,world.width);
    if(drag && shelfRun && !started && !line?.start && demo.length===7) {
      // The visible face is above the floor anchor. Treat grabbing the
      // cat and heading into the entrance as one clean starting point.
      const home=demo[0],entry=demo[1],exit=demo[2];
      const marker=tunnelGuide?.[0];
      if(marker && Math.hypot(marker.x-points[0].x,marker.y-points[0].y)*scale<14) {
        // The visible numeral sits inside the passage. Include its hidden
        // entrance when the player starts on the number itself.
        const table=demo[3];
        const at=points.findIndex(p=>Math.hypot(p.x-table.x,p.y-table.y)*scale<9);
        const dx=table.x-marker.x,dy=table.y-marker.y,length=Math.hypot(dx,dy);
        // From the numeral, the centre of the passage and the tabletop
        // are not quite collinear in perspective. A straight swipe still
        // goes through the exit, with no walk around the legs.
        const straight=at>0 && length>1 && points.slice(0,at).every(p=>{
          const x=p.x-marker.x,y=p.y-marker.y,along=(x*dx+y*dy)/length;
          return along*scale>=-14 && along<=length && Math.abs(x*dy-y*dx)*scale<14*length;
        });
        points=straight ? [home,exit,table,...points.slice(at+1)]
          : [home,...points];
      }
      if(Math.hypot(home.x-entry.x,home.y-entry.y)<1 &&
        Math.hypot(home.x-points[0].x,home.y-points[0].y)*scale<24) {
        const firstMove=points.findIndex(p=>Math.hypot(p.x-home.x,p.y-home.y)*scale>=24);
        if(firstMove>0 && Math.hypot(points[firstMove].x-exit.x,points[firstMove].y-exit.y)<Math.hypot(exit.x-home.x,exit.y-home.y)-9)
          points=[home,...points.slice(firstMove)];
      }
    }
    if(drag && goal)points=snapCourseFlag(points,goal,returning ? undefined : demo[5],width,scale);
    if(drag && !started && !stops.length && !passage)points=snapChairEndpoint(points,scale,perches,map);
    const first=points[0];
    const distance=anchor ? Math.hypot(anchor.x-first.x,anchor.y-first.y) : Infinity;
    // Before departure, grabbing the end extends the line. A new stroke
    // elsewhere replaces it. Always favour a fresh start at the cat.
    if(!auto && drag && !started && anchor && line?.points.length) {
      const origin=projectWorld(line.start??world.home,world.width);
      const atGoal=goal && Math.hypot(goal.x-anchor.x,goal.y-anchor.y)<9;
      const {left,top}=atGoal ? courseFlagPosition(goal,width,scale) : markerPosition(anchor,width,scale,false);
      const half=atGoal ? 17 : 13;
      const flag=Math.hypot(left+half-width/2-first.x*scale,top+half-width/2-first.y*scale);
      if(Math.min(distance*scale,flag)<15 && Math.hypot(origin.x-first.x,origin.y-first.y)*scale>16) {
        const last=points.at(-1)!;
        const vx=last.x-first.x,vy=last.y-first.y,length=Math.hypot(vx,vy);
        const pads=[...map().pads.values()];
        if(!atGoal && straightExtension(points,scale,pads)) {
          points=[anchor,last];
        } else if(!atGoal && flag<distance*scale && length>1e-6) {
          const dx=anchor.x-first.x,dy=anchor.y-first.y;
          // Measure progress across the flag stem to preserve bows in the
          // direction of the offset. Use the chord for near-vertical swipes.
          const span=(vx*dy-vy*dx)/distance,blend=Math.min(1,Math.abs(span)/distance);
          let peak=0,bend=0;
          const progress=points.map(p=>{
            const x=p.x-first.x,y=p.y-first.y;
            const along=(x*vx+y*vy)/length;
            // Tremor adds travel without increasing the bend. Measure
            // distance off the chord and how far a turn doubles back.
            peak=Math.max(peak,along);
            bend=Math.max(bend,peak-along,Math.abs(x*vy-y*vx)/length);
            const across=(x*dy-y*dx)/distance;
            return (1-blend)*along/length+blend*across/(span||1);
          });
          if(bend>1e-6 && bend<distance/2) {
            // Apply the full shift for small motions, then ease it away
            // between a quarter and half of the flag offset.
            const fade=Math.max(0,4*bend/distance-1);
            const weight=1-fade*fade*(3-2*fade);
            // Average progress from both ends so the shift stays steady
            // while the finger doubles back through a small loop.
            const backward=progress.slice();
            for(let i=points.length-2;i>0;i--)backward[i]=Math.min(backward[i+1],progress[i]);
            let forward=0;
            points=points.map((p,i)=>{
              if(!i || i===points.length-1)return p;
              forward=Math.max(forward,progress[i]);
              const t=weight*Math.max(0,Math.min(1,1-(forward+backward[i])/2));
              const shift=(q:Ink)=>({x:q.x+t*dx,y:q.y+t*dy});
              return {...p,...shift(p),touch:p.touch && shift(p.touch)};
            });
          }
        }
        if(!atGoal && points.length>2)points=steadyBow([anchor,...points.slice(1)],scale,pads);
        const rest=points.slice(1).map((p,i)=>i===0 ? {...p,strokeStart:true} : p);
        return {...line,points:[...playable.slice(0,-1),anchor,...rest]};
      }
    }
    const continuing = index >= 0 && end;
    const start = continuing ? end : index < 0 ? line?.start : undefined;
    if (continuing && anchor && distance*scale<22) points = [anchor,...points.slice(1)];
    return {points,start,fallen:continuing ? continuation : start ? line?.fallen : undefined,
      before:continuing && line ? courseLegs(line,fast,far) : start ? line?.before : undefined};
  }
  function previewStroke(points: Ink[]) {
    const stroke=strokeFor(points,true);
    // Before the finger comes out the other side, show the entrance
    // stroke rather than a provisional detour round the chair legs.
    if(shelfRun && !stroke.start && demo.length===7 && !playing) {
      const [home,entry,exit]=demo;
      const dx=exit.x-entry.x,dy=exit.y-entry.y,len=Math.hypot(dx,dy);
      if(Math.hypot(home.x-entry.x,home.y-entry.y)<1 &&
        Math.hypot(stroke.points[0].x-home.x,stroke.points[0].y-home.y)*scale<24 &&
        stroke.points.every(p=>Math.hypot(p.x-home.x,p.y-home.y)*scale<24 ||
          Math.abs((p.x-entry.x)*dy-(p.y-entry.y)*dx)<7*len &&
          (p.x-entry.x)*dx+(p.y-entry.y)*dy<len*(len-5) &&
          (p.x-entry.x)*dx+(p.y-entry.y)*dy>0))return {line:stroke.points,count:0};
    }
    const plan=drawTrail(world,stroke.points,fast,map,stroke.start);
    const count=shelfRun && !playing ? followStops(plan.beats[0]?.native.legs,base).at : undefined;
    return {count,trimmed:plan.trimmed,line:plan.preview.length ? plan.preview : stroke.points,fault:plan.fault};
  }
  function trace(points: Ink[],drag=false) {
    setShowTricks(false);
    const stroke=strokeFor(points,drag);
    if(playing && !canQueue)return;
    if(auto || playing) {
      const next=drawTrail(world,stroke.points,fast,map,stroke.start);
      if(auto) {
        const invalid=next.blocked!==undefined || !next.beats.length;
        setAutoBlocked(invalid);
        if(invalid)return;
      }
      if(playing) {
        if(next.beats.length) { setQueued(stroke.points); setMessage(''); }
        else setMessage('Netieku līdz turienei. Velc vēlreiz!');
        return;
      }
    }
    // After an arrival the mounted cat already stands at the new start.
    if (index >= 0 && stroke.start) continueTrack();
    else if (index !== -1 || line?.start !== stroke.start) reset();
    pendingPick.current = undefined;
    saveTrack();
    setMessage(''); setPicked([]); onLine?.(stroke);
  }
  const passage=hasDemo && world.objects.find(o=>o.instanceId==='passage-demo');
  const tunnelGuide=passage && !drawn && !stops.length && demo.length===4
    ? [demo[1],demo[3]] : shelfRun && !drawn && !stops.length && demo.length===7
      // The passage starts at the cat, so keep the first chevron off its face.
      ? [{x:demo[1].x+.42*(demo[2].x-demo[1].x),y:demo[1].y+.42*(demo[2].y-demo[1].y)},demo[2]] : undefined;
  const goal = returning ? projectWorld(world.home,world.width) : shelfRun ? perches.find(p=>p.id==='run-finish') : undefined;
  const showStops = shelfRun && !editing && !stops.length;
  const targets = shelfRun ? perches.map(p=>{
    const at=shelfStops.findIndex(stop=>stop.id===p.id);
    return at<0 ? p : {...p,label:String(at+1),next:at===highlighted};
  }) : perches;
  const course = !!line?.before?.length;
  const hint = auto ? autoBlocked && !drawingNow ? 'Te netieku. Uzzīmē citu ceļu!'
    : playing ? queued ? 'Nākamā trase gatava!' : canQueue ? 'Skrienu! Vari zīmēt tālāk.' : 'Seko trasei!'
    : started ? 'Velc tālāk. Pieskaries, lai atkārtotu.'
    : 'Seko trasei vai uzzīmē savu!'
    : inkCount!==undefined ? inkCount>=5 ? 'Vari turpināt līdz grīdai!' : 'Velc tālāk · '+shelfStops[inkCount].name :
    returning && !message ? 'Atpakaļ pa plauktiem un zem krēsla!' : replay ? 'Gatavojam trasi…' : tour && playing ? 'Visa trase · ' + (tour.at+1) + '. posms no ' + tour.legs.length : drawn ? message ||
    (blocked !== undefined ? 'Pie × netieku. Velc tuvāk vai īsāk!' :
    shelfRun && playing && !queued && done<planned ? 'Tagad · '+(extended && done===4 ? '2. plaukts' : shelfStops[done].name)+'!' :
    floorFinish && playing && !queued ? 'Finišs uz grīdas!' :
    shelfRun && !playing && !drawn.trimmed ? !nextStop ? atFinish ? 'Velc no plaukta uz grīdu vai spied “Aiziet!”' : 'Taka gatava! Spied “Aiziet!”' :
      atFinish ? 'Izlaista pietura · '+nextStop.name+'. Vari sākt no jauna!' : 'Nākamā pietura · '+nextStop.name+'. Velc vai spied!' :
    playing ? queued ? 'Nākamā taka gatava!' : canQueue ? 'Kamēr skrienu, velc nākamo taku!' : 'Seko manām ķepām!' :
    drawn.trimmed ? 'Tikšu līdz karodziņam. Velc no tā tālāk!' :
    drawn.beats[0]?.native?.legs?.some(l=>l.animation==='crawl') ? drawn.jumps ? 'Tunelis un lēcieni · ' + drawn.jumps : 'Līdīšu pa apakšu!' : drawn.jumps ? 'Lēcieni takā · ' + drawn.jumps : 'Velc no finiša, lai pagarinātu taku!') : playing ? 'Kaķa taka  ·  ' + (beat.stop + 1) + ' / ' + stops.length
    : message || (editing ? selected ? (shortLabel(selected) ?? display(selected, pet).name) +
      (suggestion?.sofa ? ' · Liec uz dīvāna vai grīdas' : suggestion ? ' · Spied uz + vai citā brīvā vietā' : ' · Izvēlies vietu istabā')
      : box ? 'Izvēlies mantu trasei' : 'Izvēlies, ko pārvietot'
      : blocked !== undefined ? 'Pietura ' + (blocked + 1) + ' nav sasniedzama. Pārvieto to!'
      : (stops.length ? 'Pievieno pieturu vai noņem ar ×' : onPranks ? perches.length ? 'Velc līdz bultiņai vai spied uz mantām' : 'Velc ar pirkstu vai spied uz mantām' : hasDemo && world.objects.some(o=>o.instanceId==='seat-demo') ? 'Velc līdz bultiņai uz krēsla!' : shelfRun ? 'Ved kaķi līdz karodziņam! Sāc ar 1. pieturu.' : passage ? 'Velc starp kājām līdz otrai pusei!' : 'Velc ar pirkstu, lai uzzīmētu taku!'));
  // Short phones have no spare height for the tricks. A counter beside the
  // hint opens them in place of the controls, so the room keeps its size.
  const canShowTricks = !!badges && !shelfRun && !editing && !stops.length;
  const short = screen.height<730;
  const tricksOpen = canShowTricks && short && showTricks && !playing && !replay;
  const trickRow = badges && <View style={styles.tricks}>
    {tricks.map(({id,name,icon,hint})=>{
      const won=badges.has(id);
      return <Pressable key={id} accessibilityRole="button" accessibilityLabel={'Triks · '+name}
        accessibilityState={{selected:won}} disabled={playing || replay}
        onPress={()=>setMessage(hint)} style={[styles.trick,won && styles.earned]}>
        <Ionicons name={won?'checkmark-circle':icon} size={19} color={won?'#086452':'#69577B'}/>
        <Text style={styles.trickName} numberOfLines={1} adjustsFontSizeToFit>{name}</Text>
      </Pressable>;
    })}
  </View>;
  const stopRow = <View style={styles.tricks}>
    {shelfStops.map(({id,name:outbound},i)=>{
      const name=returnSteps?.steps[i]??(extended && i===4 ? '2. plaukts' : outbound);
      const past=i<done, inLine=i<highlighted, now=i===(playing && done<planned ? done : highlighted);
      const state=past ? 'izieta' : inLine ? 'ir takā' : now ? 'nākamā' : 'vēl priekšā';
      return <Pressable key={id} accessibilityRole="button" accessibilityLabel={(i+1)+'. pietura · '+name}
        accessibilityValue={{text:state}} accessibilityState={{selected:inLine,disabled:playing || replay || !!returnSteps}}
        disabled={playing || replay || !!returnSteps} onPress={()=>addStop(i)}
        style={[styles.trick,styles.courseStop,inLine && styles.inLine,past && styles.earned,now && styles.nextStop]}>
        {past ? <Ionicons name="checkmark-circle" size={19} color="#086452"/>
          : <Text style={styles.stopNumber}>{i+1}</Text>}
        <Text style={styles.trickName} numberOfLines={1} adjustsFontSizeToFit>{name}</Text>
      </Pressable>;
    })}
    {floorFinish && <View accessible accessibilityLabel="6. pietura · Finišs uz grīdas"
      accessibilityValue={{text:won ? 'izieta' : 'ir takā'}}
      style={[styles.trick,styles.courseStop,styles.inLine,won && styles.earned,playing && done===5 && styles.nextStop]}>
      <Ionicons name={won ? 'checkmark-circle' : 'flag'} size={19} color={won ? '#086452' : '#8A4B00'}/>
      <Text style={styles.trickName} numberOfLines={1} adjustsFontSizeToFit>Grīda</Text>
    </View>}
  </View>;
  return <View style={ui.fill}>
    <View style={[styles.prompt,auto && {paddingLeft:62,paddingRight:12}]}>
      <Text numberOfLines={2} adjustsFontSizeToFit minimumFontScale={.8} style={[styles.hint, ui.fill]} accessibilityLiveRegion="polite">{hint}</Text>
      {canZoom && !playing && !replay &&
        <Button label={wide ? 'Tuvāk' : 'Visa istaba'} compact icon={wide ? 'expand' : 'contract'} onPress={()=>setWide(!wide)}/>}
      {lastGood && !playing && !editing && !replay &&
        <Pressable onPress={undoTrack} accessibilityLabel="Atgūt iepriekšējo taku" accessibilityRole="button" style={styles.pranks}>
          <Ionicons name="arrow-undo" size={17} color={c.secondaryDark}/>{!short && <Text style={styles.prankLabel}>Iepriekšējā taka</Text>}
        </Pressable>}
      {canShowTricks && short && !playing && !replay &&
        <Pressable onPress={()=>setShowTricks(!showTricks)} accessibilityRole="button" accessibilityState={{expanded:tricksOpen}}
          accessibilityLabel={'Triki · '+badges.size+' no '+tricks.length} style={[styles.pranks,styles.count]}>
          <Ionicons name={tricksOpen?'close':'ribbon-outline'} size={17} color={c.secondaryDark}/>
          <Text style={styles.prankLabel}>{badges.size}/{tricks.length}</Text>
        </Pressable>}
      {onPranks && !playing && !editing && !drawn && !stops.length &&
        <Pressable onPress={onPranks} accessibilityRole="button" style={styles.pranks}>
          <Ionicons name="flash" size={16} color={c.secondaryDark}/><Text style={styles.prankLabel}>Nedarbi</Text>
        </Pressable>}
    </View>
    {canShowTricks && !short && trickRow}
    {showStops && stopRow}
    <View style={styles.stage} onLayout={e => setWidth(Math.min(e.nativeEvent.layout.width, e.nativeEvent.layout.height))}>
      {width > 0 && <View style={{ width, height: width }}>
        <NativeRoomScene key={run} world={edit?.world ?? drawing} editing={editing} editingObject={editing ? preview : undefined} previewReset={previewReset} initialCatPosition={drawn ? line?.start : undefined} trailKnock={knockPlans} preparedKnock={preparedKnock} onTrailHit={canKnock ? recordHit : undefined} worldClock={clock} overheadLight={auto || hasDemo} roomId={finishes.wall} floorId={finishes.floor}
          skinId="orange" commandAttention={attention} playback={playback} pickerRef={picker} paused={paused || !active} careView={camera} onSceneReady={onReady}
          travel={beat?.native ?? faceStart} activityKey={key} playingId={beat?.target} playContact={beat?.animation === 'batToy'}
          onContactPosition={shelfRun ? reportProgress : undefined} onReleaseBall={release} onRoomStepComplete={finish}/>
        {editing && selected ? <MovePreview drop={tap} clear={clearPreview} preview={(x,y,resting)=>{
          const {point,snapped} = dropTarget(x,y);
          if (resting) return !!(snapped || edit?.drop(point));
          const pose = snapped ? undefined : edit?.preview(point);
          setRoomPreview(preview,snapped?.object ?? pose?.object);
          return !!(snapped || pose?.valid);
        }}/> : editing ? <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={e => tap(e.nativeEvent.locationX, e.nativeEvent.locationY)}/> :
          (!playing || !!drawn) && (!auto || ready) && !covered && !replay && <Trace playing={playing} queue={canQueue ? nextPlan?.preview ?? [] : undefined}
            trimmed={playing ? nextPlan?.trimmed : drawn?.trimmed} finished={started && !playing} width={width} scale={scale} onTap={tap} onDraw={points=>trace(points,true)} plan={previewStroke}
            onDrawing={auto ? setDrawingNow : undefined} tunnel={tunnelGuide} goal={goal} onProgress={shelfRun ? setInkCount : undefined}
            perches={!auto && !started && !stops.length && !passage ? targets : undefined}
            descent={auto ? undefined : descent ?? onward} down={!auto && !!descent}
            fault={drawn?.fault} blocked={!!drawn && blocked !== undefined} preview={drawn ? blocked !== undefined ? line!.points : drawn.preview : []}/>}
        {!auto && playing && !reduceMotion && attention?.brush && <TrailBrush key={attention.id}
          at={attention.brush} width={width} scale={scale}/>}
        {goal && !editing && (!extended || won || touchdown) && <CourseGoal
          at={extended && destination ? projectWorld(destination,world.width) : goal}
          width={width} scale={scale} won={won} touchdown={touchdown}/>}
        {!playing && !editing && !drawn && <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          {prints.map((p, i) => <Ionicons key={i} name="chevron-up" size={11} color="#006B62"
            style={{ position: 'absolute', top: p.y - 6, left: p.x - 6, transform: [{ rotate: p.angle + 'rad' }] }}/>)}
        </View>}
        {marker && suggestion && <Pressable accessibilityRole="button"
          accessibilityLabel={suggestion.sofa ? 'Nolikt bumbu uz dīvāna' : 'Nolikt šeit'}
          style={[styles.marker, { left: marker.x - 22, top: marker.y - 22 }]}
          onPress={() => commit(suggestion.next, draft ? 'Pievienots!' : 'Pārvietots!')}>
          <Ionicons name="add-circle" color={c.secondaryDark} size={32} style={styles.plus}/>
        </Pressable>}
        {!playing && (editing ? moving ? [moving] : [] : [...new Set(picked)]).map(id => {
          const object = world.objects.find(o => o.instanceId === id);
          if (!object) return null;
          const p = xy(roomItemAnchor(object, world.width));
          const label = editing ? '' : positions(id);
          const size = Math.max(26, 12 + label.length * 8);
          return <View key={id} pointerEvents="none" style={[styles.number, { width: size, left: p.x - size / 2, top: p.y - 13 },
            !editing && blocked !== undefined && picked[blocked] === id && { backgroundColor: c.primary }]}>
            {editing ? <Ionicons name="move" size={16} color="white"/> : <Text style={styles.digit}>{label}</Text>}
          </View>;
        })}
      </View>}
    </View>
    {!auto && <>
    {current && <View style={[styles.shelf, styles.progress]}>
      {current.kind === 'toy' ? <ToySpriteImage still toyId={current.toyId as CatToyId} size={48}/> :
        <Image style={styles.thumb} resizeMode="contain" source={display(current, pet).source}/>}
      <View style={ui.fill}>
        <Text style={ui.title} numberOfLines={1}>{shortLabel(current) ?? display(current, pet).name}</Text>
        <View style={styles.steps}>{stops.map((stop, i) =>
          <View key={stop.id + '-' + i} style={[styles.step, i === beat.stop && styles.now]}>
            {i < beat.stop ? <Ionicons name="checkmark" size={18} color={c.secondaryDark}/> :
              <Text style={[styles.digit, i !== beat.stop && { color: c.secondaryDark }]}>{i + 1}</Text>}
          </View>)}</View>
      </View>
    </View>}
    {!playing && !editing && stops.length > 0 && <View style={styles.sequence}>
      {stops.map(({ id, item }, i) => {
        const { name, source } = display(item, pet);
        return <Pressable key={id + '-' + i} accessibilityRole="button" disabled={replay}
          accessibilityLabel={'Noņemt ' + (i + 1) + '. pieturu. ' + name}
          style={[styles.stop, blocked === i && { borderColor: c.primary }]}
          onPress={() => { if (index !== -1) reset(); saveTrack(); setMessage(''); setPicked(picked.filter((_, n) => n !== i)); }}>
          {item.kind === 'toy' ? <ToySpriteImage still toyId={item.toyId as CatToyId} size={30}/> :
            <Image style={styles.mini} resizeMode="contain" source={source}/>}
          <Text style={styles.order}>{i + 1}</Text>
          <Ionicons name="close-circle" size={16} color={c.secondaryDark} style={styles.remove}/>
        </Pressable>;
      })}
    </View>}
    {drawn && playing && <View style={[ui.row,styles.runRow,controls]}>
      {queued ? <Button label="Atcelt nākamo taku" icon="arrow-undo" onPress={()=>{setQueued(undefined);setMessage('');}}/>
        : <><Ionicons name={fast?'flash':'walk'} size={18} color={c.secondaryDark}/>
          <Text style={styles.prankLabel}>{drawn.jumps ? 'Lēcieni takā · '+drawn.jumps :
            beat.native.legs?.some(l=>l.animation==='crawl') ? 'Starp kājām' : fast ? 'Skrējiens' : 'Pastaiga'}</Text></>}
    </View>}
    {tricksOpen && <View style={[styles.trickPanel,controls]}>{trickRow}</View>}
    {drawn && !playing && !tricksOpen && <View style={[ui.row,controls]}>
      {blocked === undefined && <>
        <Button label="Iet" icon="walk" active={!fast} disabled={replay} onPress={() => { if (index !== -1) reset(); onSpeed?.(false); }}/>
        <Button label="Skriet" icon="flash" active={fast} disabled={replay} onPress={() => { if (index !== -1) reset(); onSpeed?.(true); }}/>
        {returnLine && <Button label="Atpakaļ" icon="arrow-undo" disabled={!ready} onPress={()=>{
          trace(returnLine);
          setIndex(0);
        }}/>}
        {course && !started && !replay && <Button label="Visa trase" icon="repeat" disabled={!ready} onPress={replayCourse}/>}
      </>}
    </View>}
    {!playing && !drawn && !editing && !tricksOpen && hasDemo && !stops.length && <View style={ui.row}>
      <Button label="Parādi piemēru" icon="trail-sign-outline" onPress={() => trace(demo)}/>
    </View>}
    {!playing && !drawn && !tricksOpen && (!hasDemo || editing || !!stops.length) && <View style={styles.shelf}>
      <ScrollView key={box ? 'box' : editing ? 'move' : 'route'} horizontal contentContainerStyle={styles.cards} showsHorizontalScrollIndicator={false}>
        {items.map(item => {
          const id = itemId(item), { name, source } = display(item, pet);
          const selected = editing ? (draft?.target.id ?? moving) === id : picked.includes(id);
          return <Pressable accessibilityRole="button" accessibilityState={{ selected }} key={id} onPress={() => choose(id)}
            style={[styles.card, { width: cardWidth }, selected && styles.selected]} accessibilityLabel={name}>
            {item.kind === 'toy' ? <ToySpriteImage still toyId={item.toyId as CatToyId} size={44}/> :
              <Image style={styles.thumb} resizeMode="contain" source={source}/>}
            <Text style={styles.name} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={.85}>{shortLabel(item) ?? name}</Text>
            {selected && !editing && <Text style={styles.badge}>{positions(id)}</Text>}
          </Pressable>;
        })}
        {!items.length && <Text style={ui.note}>Izvēlies istabu ar kaķa rotaļlietām vai sēdvietām.</Text>}
      </ScrollView>
    </View>}
    <View style={ui.row}>
      {playing ? <>
        <Button label="Apturēt" icon="stop" onPress={()=>{
          reset();
          if (tour) setMessage('Kaķis gaida pēdējā posma sākumā.');
        }}/>
        <Button active label={paused ? 'Turpināt' : 'Pauze'} icon={paused ? 'play' : 'pause'} onPress={() => setPaused(!paused)}/>
      </> : <>
        <Button label={editing ? 'Gatavs' : 'Šķēršļi'} icon={editing ? 'checkmark' : 'construct-outline'} onPress={() => {
          reset(); select(undefined); setBox(false); setEditing(!editing);
        }}/>
        {editing ? <>
          <Button icon={box ? 'home-outline' : 'gift-outline'} label={box ? 'Istabā' : 'Trases mantas'} active={box}
            onPress={() => { select(undefined); setBox(!box); setMessage(''); }}/>
          {selected && edit?.rotate && <Button compact icon="refresh" label="Pagriezt"
            onPress={() => commit(edit.rotate?.(selected), 'Pagriezts!')}/>}
          <Button compact icon="arrow-undo" label="Atsaukt" onPress={() => {
            if (line?.start) onLine?.({ points:line.points }); onRemember?.(undefined); undo?.(); setMessage(''); select(undefined);
          }} disabled={!undo}/>
        </> :
          <>
            <Button icon="trash-outline" label="Dzēst trasi" disabled={!picked.length && !drawn} onPress={() => { saveTrack(); setPicked([]); onLine?.({ points:[] }); reset(); }}/>
            <Button icon="play" active label={index >= 0 ? 'Vēlreiz' : 'Aiziet!'} disabled={!ready || replay || blocked !== undefined || !route.beats.length}
              onPress={() => {
                if (index >= 0 && drawn) replayCourse();
                else if (index >= 0) { reset(); queueReplay(true); }
                else { setMessage(''); setPaused(false); setIndex(0); }
              }}/>
          </>}
      </>}
    </View>
    </>}
  </View>;
}

const styles = StyleSheet.create({
  marker: { position: 'absolute', width: 44, height: 44, alignItems: 'center', justifyContent: 'center',
    borderRadius: 22, backgroundColor: '#B4FFE99C', borderWidth: 2, borderStyle: 'dashed', borderColor: c.secondaryDark },
  plus: { backgroundColor: 'white', borderRadius: 16, overflow: 'hidden' },
  sequence: { flexDirection: 'row', justifyContent: 'center', gap: 5, paddingHorizontal: 10 },
  stop: { flex: 1, maxWidth: 56, height: 44, alignItems: 'center', justifyContent: 'flex-end',
    borderRadius: 12, borderWidth: 1.5, borderColor: '#B1DDD5', backgroundColor: c.card },
  mini: { width: 32, height: 30 },
  order: { position: 'absolute', top: 0, left: 4, color: c.secondaryDark, fontWeight: '900', fontSize: 13 },
  remove: { position: 'absolute', top: 1, right: 2 },
  tricks:{flexDirection:'row',gap:5,paddingHorizontal:10,paddingVertical:3},
  trickPanel:{justifyContent:'center'}, count:{paddingHorizontal:8,marginLeft:4},
  trick:{flex:1,minHeight:44,borderRadius:14,justifyContent:'center',alignItems:'center',backgroundColor:'#F3EBF6'},
  courseStop:{borderWidth:2,borderColor:'transparent',paddingHorizontal:3,backgroundColor:c.card},
  inLine:{backgroundColor:'#E0F7F1',borderColor:'#B1DDD5'},
  nextStop:{backgroundColor:'#FFEFBC',borderColor:'#C98A00'},
  stopNumber:{fontSize:16,lineHeight:19,fontWeight:'900',color:c.secondaryDark},
  earned:{backgroundColor:'#CBF3DF'},
  trickName:{fontSize:12,fontWeight:'700',color:c.text},
  runRow: { justifyContent:'center' },
  prompt: { minHeight: 44, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6 },
  pranks: { flexDirection: 'row', gap: 5, alignItems: 'center', justifyContent: 'center', minHeight: 44, paddingHorizontal: 12, borderRadius: 16, backgroundColor: '#D5F6ED' },
  prankLabel: { color: c.secondaryDark, fontSize: 14, fontWeight: '800' },
  // As tall as the stops and the item list that it replaces.
  progress: { height: 138, flexDirection: 'row', gap: 14, alignItems: 'center', paddingHorizontal: 20, backgroundColor: c.card },
  steps: { flexDirection: 'row', gap: 6, marginTop: 6 },
  step: { height: 26, width: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E0F7F1' },
  now: { backgroundColor: c.secondaryDark },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  hint: { textAlign: 'center', fontWeight: '700', fontSize: 14, color: c.text, paddingHorizontal: 10, paddingVertical: 5 },
  shelf: { height: 94 }, cards: { paddingHorizontal: 10, gap: 7, alignItems: 'center' },
  card: { borderRadius: 16, padding: 5, borderColor: c.cardBorder, borderWidth: 2, alignItems: 'center', backgroundColor: c.card },
  selected: { backgroundColor: '#E0F7F1', borderColor: c.secondaryDark },
  name: { textAlign:'center', fontSize: 13, lineHeight:15, fontWeight: '700', color: c.text, marginTop: 1 }, thumb: { height: 44, width: 56 },
  number: { position: 'absolute', width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: 'white',
    alignItems: 'center', justifyContent: 'center', backgroundColor: c.secondaryDark },
  digit: { color: 'white', fontWeight: '900' },
  badge: { position: 'absolute', right: 3, top: 3, borderRadius: 9, backgroundColor: c.secondaryDark,
    color: 'white', fontSize: 12, fontWeight: '800', textAlign: 'center', lineHeight: 18, minWidth: 18, paddingHorizontal: 3, overflow: 'hidden' },
});

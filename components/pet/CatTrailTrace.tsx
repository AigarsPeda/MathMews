import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';
import { createPicture, PaintStyle, Skia, SkiaPictureView, StrokeCap, StrokeJoin, type SkPath } from '@shopify/react-native-skia';
import Ionicons from '@expo/vector-icons/Ionicons';
import { GameColors as c } from '@/constants/game';
import { compactStroke, markerPosition, smoothStroke, type Ink } from '@/utils/cat-trail/drawn-trail';

export type Perch = Ink & { id?: string; label?: string; next?: boolean };
type Props = {
  tunnel?: Ink[]; switching?: boolean;
  width: number; height?: number; compact?: boolean; scale: number; preview: Ink[]; blocked: boolean;
  queue?: Ink[]; trimmed?: Ink[]; finished?: boolean; playing?: boolean; descent?: Ink[]; down?: boolean; fault?: Ink; perches?: Perch[];
  // The fixed end of an ordered course. The caller draws its flag.
  goal?: Ink; onProgress?: (count?:number)=>void;
  plan?: (points:Ink[])=>{count?:number;line:Ink[];fault?:Ink;trimmed?:Ink[]};
  onDrawing?: (active:boolean)=>void;
  // Asks for a camera move, or returns false at the end of the floor. Once
  // it is on screen, `carry` gets the transform from the old ink plane.
  onPan?: (delta: Ink, carry: (project: (point: Ink) => Ink) => void, elapsedMs: number) => boolean;
  onTap: (x: number, y: number) => void; onDraw: (line: Ink[]) => void;
};

// Keep the full unplanned part of a fast swipe visible until the route
// catches up. Skia trims by distance, not by the number of touch events.
function fingerTailStart(points: Ink[], scale: number, planned: number) {
  let length=0, confirmed=0;
  for(let i=1;i<points.length;i++) {
    length+=Math.hypot(points[i].x-points[i-1].x,points[i].y-points[i-1].y);
    if(i<planned)confirmed=length;
  }
  return Math.min(confirmed/Math.max(.001,length),1-18/Math.max(18,length*scale));
}

// Coalesce touch events without re-rendering the room. Only guided
// courses need a running progress preview while a finger is down.
export function Trace({ switching, queue, trimmed, width, height = width, compact, scale, preview, blocked, finished, playing, descent, down, fault, perches, goal, onProgress, tunnel, plan, onTap, onDraw, onDrawing, onPan }: Props) {
  const stroke = useRef<Ink[]>([]);
  const [wet,show]=useState<ReturnType<NonNullable<Props['plan']>> & {finger:Ink[];planned:number}>();
  const ink=wet?.line ?? [];
  const tip=wet?.finger.at(-1);
  const owner=useRef<GestureResponderEvent['nativeEvent']['identifier'] | undefined>(undefined);
  const plannedAt=useRef(-Infinity);
  const deferred=useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const frame=useRef<number | undefined>(undefined);
  const edge = useRef<{ time: number; frame: number } | undefined>(undefined);
  // The latest touch, which stays put on screen while the room scrolls.
  const touch = useRef<Ink | undefined>(undefined);
  const stopEdge=useCallback(()=>{
    if (edge.current) cancelAnimationFrame(edge.current.frame);
    edge.current = undefined;
  },[]);
  const cancel=useCallback(()=>{
    stopEdge();
    if(frame.current!==undefined)cancelAnimationFrame(frame.current);
    frame.current=undefined;
    if(deferred.current!==undefined)clearTimeout(deferred.current);
    deferred.current=undefined;
    plannedAt.current=-Infinity;
    owner.current=undefined;
  },[stopEdge]);
  useEffect(()=>cancel,[cancel]);
  function clear() {
    cancel();
    stroke.current=[];
    show(undefined);
    onProgress?.();
    onDrawing?.(false);
  }
  function point({nativeEvent:e}:GestureResponderEvent) {
    // A second finger can become the first changed touch. Only sample
    // the finger that owns this stroke, including its final lift.
    const touch=e.identifier===owner.current ? e :
      e.changedTouches?.find(t=>t.identifier===owner.current);
    if (!touch || !Number.isFinite(touch.locationX) || !Number.isFinite(touch.locationY)) return;
    const x = onPan ? Math.max(0, Math.min(width, touch.locationX)) : touch.locationX;
    const y = onPan ? Math.max(0, Math.min(height, touch.locationY)) : touch.locationY;
    return {x:(x-width/2)/scale,y:(y-height/2)/scale};
  }
  function atPerch(tip:Ink | undefined, radius=.01) {
    return tip && perches?.some(p=>Math.hypot(tip.x-p.x,tip.y-p.y)*scale<radius);
  }
  function updatePlan() {
    deferred.current=undefined;
    if(!plan || stroke.current.length<2)return;
    const finger=[...stroke.current];
    plannedAt.current=performance.now();
    const result=plan(smoothStroke(finger));
    onProgress?.(result.count);
    show({...result,finger,planned:finger.length});
  }
  // A stroke from the flag starts at the landing below the icon.
  function leavingPerch(first:Ink) {
    const end=preview.at(-1);
    if(!compact || !end || !atPerch(end))return false;
    const flag=markerPosition(end,width,scale,false,height);
    return Math.hypot(first.x-end.x,first.y-end.y)*scale<22 ||
      Math.hypot(width/2+first.x*scale-flag.left-13,height/2+first.y*scale-flag.top-13)<22;
  }
  function updateInk() {
    frame.current=undefined;
    const finger=[...stroke.current];
    // Freehand input stays raw, even while crossing a landing arrow.
    // Only the guided course needs a live progress calculation.
    if(!plan) {
      show({ line: [], planned: 0, finger });
      return;
    }
    const delay=72-(performance.now()-plannedAt.current);
    if(delay<=0 && deferred.current===undefined) { updatePlan(); return; }
    // Present the touch first. A release or cancellation invalidates
    // the deferred progress update.
    show(previous=>({...previous ?? {line:[],planned:0},finger}));
    if(deferred.current===undefined)deferred.current=setTimeout(updatePlan,Math.max(0,delay));
  }
  function add(p: Ink) {
    const points = stroke.current, last = points.at(-1);
    if (last && Math.hypot(p.x-last.x,p.y-last.y)*scale<(points.length===1 ? 10 : 2)) return;
    stroke.current = compactStroke(points,scale);
    stroke.current.push(p);
  }
  // Keep scrolling while held at the edge, including when a mouse
  // stops delivering move events. A tap near the edge never scrolls.
  function followEdge() {
    const active = edge.current, finger = touch.current;
    if (!active || !finger || !onPan) return;
    const { time } = active;
    const now = performance.now();
    const band = Math.min(42, width * .12, height * .12);
    const speed = (p: number, span: number) => {
      const depth = 1 - (span / 2 - Math.abs(p * scale)) / band;
      const t = Math.min(1, depth);
      return t <= 0 ? 0 : -Math.sign(p) * (.075 + .925 * t * t);
    };
    const x = speed(finger.x, width), y = speed(finger.y, height);
    const distance = Math.min(width, height) * .85 * Math.min(.05, (now - time) / 1000) /
      Math.max(1, Math.hypot(x, y));
    // A very short first frame can fall below the pan threshold. Accumulate
    // that time without rescheduling when the finger has left the band.
    if ((x || y) && Math.hypot(x, y) * distance < .05) {
      active.frame = requestAnimationFrame(followEdge);
      return;
    }
    if (!onPan({ x: x * distance, y: y * distance }, carryInk, now-time)) {
      edge.current = undefined;
      add(finger);
      if (frame.current !== undefined) cancelAnimationFrame(frame.current);
      updateInk();
      return;
    }
    edge.current = { time: now, frame: requestAnimationFrame(followEdge) };
  }
  // The room has scrolled on screen. Keep the line on its floor and extend
  // it to the finger, also when the finger has just left the edge.
  function carryInk(project: (point: Ink) => Ink) {
    const finger = touch.current;
    // A delayed frame from the last drag must not turn a new tap into a line.
    if (!finger || stroke.current.length < 2) return;
    stroke.current = stroke.current.map(project);
    add(finger);
    if (stroke.current.length < 2) return;
    if (frame.current !== undefined) cancelAnimationFrame(frame.current);
    frame.current = undefined;
    // Keep the visible tip under the finger even when the movement
    // was below the two-pixel sampling threshold for the planner.
    const visible = [...stroke.current];
    visible[visible.length - 1] = finger;
    show({ line: [], planned: 0, finger: visible });
  }
  const waiting=playing && !!queue?.length;
  // The first compact frame has a finger but no plan yet. Draw it over
  // the accepted ink, keeping the occupied landing markers hidden too.
  const accepted = waiting ? queue : preview;
  const line = wet?.planned ? ink : wet && !accepted.length ? wet.finger : accepted;
  const tail = wet ? wet.trimmed : trimmed;
  const faint = !wet && !waiting && (playing || finished);
  function path(points:Ink[]) {
    const result=Skia.Path.Make();
    for(let i=0;i<points.length;i++) {
      const x=width/2+points[i].x*scale,y=height/2+points[i].y*scale;
      if(i)result.lineTo(x,y);
      else result.moveTo(x,y);
    }
    return result;
  }
  const pending = (compact || !!onPan) && wet && !wet.planned && !accepted.length;
  const color = wet?.fault ? '#C93D53' : pending ? '#F07824' : ink.length ? '#E66826' : blocked ? '#C93D53' : '#007E73';
  const finish = wet ? wet.fault ?? line.at(-1) : blocked ? fault ?? line.at(-1) : line.at(-1);
  const atGoal = goal && finish && !wet?.fault && (wet || !blocked) && Math.hypot(goal.x-finish.x,goal.y-finish.y)<9;
  // On an ordered course the finished line would cross the resting cat.
  const hidden = !!goal && (finished || playing) && !waiting && !wet;
  const guide = descent?.at(-1);
  const padRadius = compact ? 5 : 10;
  // Draw freehand ink over the arrows. Hiding them under individual
  // samples made them blink as the camera moved past a tall shelf.
  const occupied = onPan ? accepted : line;
  const arrow = useMemo(() => <Ionicons name="arrow-up" size={compact ? 8 : 13} color="#006B62"/>, [compact]);
  // Follow the furniture by id with a transform. Layout would snap each
  // circle and its arrow to whole pixels separately on every pan frame.
  // Mount the next row of arrows just outside the viewport. A skipped
  // camera frame on a tablet can otherwise reveal an entire new circle.
  const margin = padRadius + (onPan ? 16 : 0);
  const pads = useMemo(() => perches?.map((p,i)=>Math.abs(p.x*scale)<=width/2+margin && Math.abs(p.y*scale)<=height/2+margin &&
    !occupied.some(q=>(p.x-q.x)**2+(p.y-q.y)**2 < ((padRadius+2)/scale)**2) && <View key={p.id ?? 'pad'+i} style={[styles.pad,p.next && styles.next,{
        width:2*padRadius, height:2*padRadius, left:0, top:0,
        transform:[{translateX:width/2+p.x*scale-padRadius},{translateY:height/2+p.y*scale-padRadius}],
      }]}>
        {p.label ? <Text allowFontScaling={false} style={styles.label}>{p.label}</Text> : arrow}
      </View>),
    [perches,occupied,scale,padRadius,margin,width,height,arrow]);
  const routePath = line.length && !hidden ? path(line) : undefined;
  // Publish ink and the native flag in the same commit. A separate
  // canvas reconciliation could lag several taps behind the flag.
  const picture = routePath && createPicture(canvas => {
    const paint = Skia.Paint();
    paint.setAntiAlias(true);
    paint.setStyle(PaintStyle.Stroke);
    paint.setStrokeCap(StrokeCap.Round);
    paint.setStrokeJoin(StrokeJoin.Round);
    function draw(shape: SkPath, tint: string, thickness: number, alpha: number) {
      paint.setColor(Skia.Color(tint));
      paint.setStrokeWidth(thickness);
      paint.setAlphaf(alpha);
      canvas.drawPath(shape,paint);
    }
    if (playing && !goal && (wet || waiting)) draw(path(preview),'#007E73',2,.12);
    if (tail?.length) draw(path(tail),'#734B36',2,.35);
    if (!faint) draw(routePath,'white',6,.8);
    if (wet && !pending) {
      let points=wet.finger;
      const end=preview.at(-1);
      if (compact && !wet.planned && end) {
        // The flag floats above its anchor. Don't draw a spurious leg
        // from the icon while the planner resolves this first touch.
        const flag=markerPosition(end,width,scale,false,height);
        const x=width/2+points[0].x*scale, y=height/2+points[0].y*scale;
        if (leavingPerch(points[0]) || Math.hypot(x-flag.left-13,y-flag.top-13)<=13) points=[end,...points.slice(1)];
      }
      const finger = path(points);
      if (wet.planned) finger.trim(fingerTailStart(points,scale,wet.planned),1,false);
      draw(finger,compact || onPan ? '#F07824' : '#FFE7A6',compact || onPan ? 3 : 2.5,compact || onPan ? .9 : .65);
    }
    draw(routePath,waiting && !wet ? '#5A409E' : color,faint && playing ? 2 : 4,
      faint ? playing ? .055 : .32 : wet ? 1 : .96);
  }, {width,height});
  return <View style={StyleSheet.absoluteFill} pointerEvents={playing && !queue ? 'none' : 'auto'} accessible={false} onStartShouldSetResponder={()=>true}
    onResponderGrant={e=>{
      clear();
      owner.current=e.nativeEvent.identifier;
      const first=point(e);
      if (!first) return;
      onDrawing?.(true);
      stroke.current=[first];
      touch.current=first;
    }}
    onResponderMove={e=>{
      const sample=point(e);
      if(!sample || !stroke.current.length)return;
      // Combine finger travel and camera travel in the same frame.
      // Sampling before and after the pan draws little right angles.
      const nearEdge = Math.abs(sample.x * scale) > width / 2 - 42 || Math.abs(sample.y * scale) > height / 2 - 42;
      const last=stroke.current.at(-1)!, tip=touch.current ?? last;
      touch.current = sample;
      if (edge.current && nearEdge) {
        // A quick return can arrive before the next camera frame.
        // Keep its tip if both sides are longer than touch jitter.
        const x = tip.x-last.x, y = tip.y-last.y, u = sample.x-tip.x, v = sample.y-tip.y;
        if (x*u+y*v < 0 && Math.min(x*x+y*y,u*u+v*v)*scale*scale > 16) add(tip);
        return;
      }
      if (edge.current) {
        // A fast reversal can leave the edge before its frame is due.
        add(tip);
        stopEdge();
      }
      add(sample);
      if (onPan && nearEdge && stroke.current.length > 1) {
        edge.current = { time: performance.now(), frame: requestAnimationFrame(followEdge) };
      }
      if(stroke.current.length<2 || last===stroke.current.at(-1) || frame.current!==undefined)return;
      frame.current=requestAnimationFrame(updateInk);
    }}
    onResponderEnd={e=>{
      const end=point(e);
      if(end && stroke.current.length) {
        if (edge.current && touch.current) add(touch.current);
        stopEdge();
        add(end);
        touch.current = end;
      }
    }}
    onResponderTerminationRequest={()=>false}
    onResponderTerminate={clear}
    onResponderRelease={e=>{
      const end=point(e) ?? stroke.current.at(-1);
      if(!end || !stroke.current.length) return;
      add(end);
      const points=stroke.current;
      // Preserve lift-off even when it falls inside the move-event jitter threshold.
      if(points.length>1)points[points.length-1]=end;
      clear();
      if (points.length<2) onTap(width/2+end.x*scale,height/2+end.y*scale);
      else onDraw(smoothStroke(points));
    }}>
    {/* Keep the responder alive while the room lens catches up. */}
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, onPan && { overflow: 'hidden' }, switching && !wet && { opacity: 0 }]}>
      {!wet && goal && tunnel && [.25,.5,.75].map(t=><View key={t} style={{
        position:'absolute',backgroundColor:'#006B62',width:5,height:5,borderRadius:3,borderWidth:1,borderColor:'white',
        left:width/2+(tunnel[0].x*(1-t)+tunnel[1].x*t)*scale-2.5,
        top:height/2+(tunnel[0].y*(1-t)+tunnel[1].y*t)*scale-2.5,
      }}/>)}
      {!wet && tunnel?.map((p,i)=><View key={'tunnel'+i} style={[styles.pad,goal && i===0 && styles.next,{
        left:width/2+p.x*scale-10,top:height/2+p.y*scale-10,
        transform:goal && i===0 ? undefined : [{rotate:Math.atan2(tunnel[1].y-tunnel[0].y,tunnel[1].x-tunnel[0].x)+'rad'}],
      }]}>
        {goal && i===0 ? <Text style={styles.label}>1</Text> : <Ionicons name="arrow-forward" size={15} color="#006B62"/>}
      </View>)}
      {!switching && pads}
      {/* Keep the full tap area in Trail while leaving the seat visible. */}
      {guide && !wet && <View style={[styles.pad,{left:width/2+guide.x*scale-13,top:height/2+guide.y*scale-13,width:26,height:26,borderRadius:13,borderWidth:2,backgroundColor:'#FFEFBC'}]}>
        <Ionicons name={down ? "arrow-down" : descent!.length>2 ? "arrow-forward" : "arrow-up"} size={17} color="#006B62"/>
      </View>}
      {picture && <SkiaPictureView picture={picture} style={StyleSheet.absoluteFill}/>}
      {tip && <View style={[styles.tip,{left:width/2+tip.x*scale-6,top:height/2+tip.y*scale-6}]}/>}
      {/* The flag floats above the line and can overlap another loop.
          Mark the actual lift point even at a self-intersection. */}
      {!wet && !faint && !blocked && !atGoal && finish && !goal &&
        <View style={[styles.tip,{left:width/2+finish.x*scale-6,top:height/2+finish.y*scale-6,backgroundColor:color}]}/>}
      {!faint && finish && !atGoal && (!wet || !!wet.fault) &&
        (!onPan || Math.abs(finish.x*scale)<=width/2 && Math.abs(finish.y*scale)<=height/2) &&
        <View style={[styles.flag,{...markerPosition(finish,width,scale,!!wet,height),backgroundColor:color}]}>
        <Ionicons name={wet?.fault || blocked && !ink.length ? 'close' : 'flag'} color="white" size={15}/>
      </View>}
    </View>
  </View>;
}

const styles=StyleSheet.create({
  pad:{position:'absolute',width:20,height:20,borderRadius:10,alignItems:'center',justifyContent:'center',backgroundColor:'#F3FFFCED',borderWidth:1,borderColor:'#007E73'},
  next:{backgroundColor:'#FFEFBC',borderWidth:2},
  label:{color:c.secondaryDark,fontSize:12,lineHeight:15,fontWeight:'900',textAlign:'center'},
  tip:{position:'absolute',width:12,height:12,borderRadius:6,borderWidth:2,borderColor:'white',backgroundColor:'#F07824'},
  flag:{position:'absolute',width:26,height:26,borderRadius:13,borderWidth:2,borderColor:'white',alignItems:'center',justifyContent:'center'},
});

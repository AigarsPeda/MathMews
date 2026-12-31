import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GameColors as c } from '@/constants/game';
import { buildShuffle, type shuffleRoom } from '@/scripts/native/apartment-play/shuffle';
import type { CourseStroke } from './trail-course';
import { Trail } from './Trail';
import { Button } from './ui';

export default function CatTrailTest() {
  if (!__DEV__) return null;
  return <Course/>;
}

type Room = NonNullable<ReturnType<typeof shuffleRoom>>;

function furniture(room: Room) {
  return room.pet.placedDecorations.filter(item=>!item.support && item.instanceId!=='shuffle-wall')
    .map(item=>item.decorationId).sort().join(',');
}

// Seeds that found a playable route on the first placement pass. If a
// button press outpaces background preparation, prefer a quick fresh
// approach on another side. These are hints, never saved layouts or paths.
// Every proposal goes through the same placement and motion checks.
const quickSeeds=[
  [64161,20577,10842,1107,26769,67922,35621,82301,61283,55756,46021,2437,28099,18364,5365],
  [30312,76992,44691,77657,93584,85397,64379,25003,81418,37834,74779,53761],
  [25668,73896,23673,57522,94467,40712,30977,76109,87392,21242,27434,38717,6416,41813,21907],
];
function* nextRoom(previous?: Room, olderStyle?: string, quick=false) {
  let seed=1+Math.floor(Math.random()*99999);
  const choices=quick ? quickSeeds.flatMap((list,i)=>i===1+(previous?.sideOfRoom ?? 0) ? [] : list) : [];
  const offset=Math.floor(Math.random()*choices.length);
  let fallback:Room|undefined;
  for(let i=0;i<6;i++,seed=seed%99999+1) {
    if(i<choices.length)seed=choices[(offset+i)%choices.length];
    if(seed===previous?.seed)continue;
    // A dense room can take many route searches. Try another random
    // layout early, keeping the full search available as a last resort.
    const task=buildShuffle(seed);
    let result=task.next();
    for(let n=0;!result.done && (!previous || i===5 || n<18);n++) {
      yield;
      result=task.next();
    }
    const room=result.done ? result.value : undefined;
    if(!room)continue;
    if(!previous)return room;
    if(furniture(room)===furniture(previous))continue;
    const moved=room.pet.placedDecorations.some(item=>{
      if(item.support || item.instanceId==='shuffle-wall')return false;
      const before=previous.pet.placedDecorations.find(o=>o.instanceId===item.instanceId);
      return !before || Math.hypot(before.offset.x-item.offset.x,before.offset.y-item.offset.y)>.24;
    });
    if(!moved)continue;
    if(room.opening===previous.opening && i<5)continue;
    const newAngle=room.direction!==previous.direction || room.sideOfRoom!==previous.sideOfRoom;
    if(newAngle && room.style!==previous.style && room.style!==olderStyle)return room;
    if(!fallback || room.style!==previous.style)fallback=room;
    // Once a valid choice exists, a press can take it immediately.
    yield fallback;
    if(i>=2)return fallback;
  }
  return fallback;
}

function Run({room,onIdle}: {room: Room; onIdle:(idle:boolean)=>void}) {
  const [line,setLine]=useState<CourseStroke>(()=>({points:room.points}));
  return <Trail auto preparedMap={room.preparedMap} onIdle={onIdle} pet={room.pet} covered={false} line={line} onLine={setLine} change={()=>{}}/>;
}

function Course() {
  const [room,setRoom]=useState<Room>();
  const [pending,setPending]=useState(true);
  const [failed,setFailed]=useState(false);
  const [idle,setIdle]=useState(false);
  const jobs=useRef<ReturnType<typeof nextRoom> | undefined>(undefined);
  const priorStyle=useRef<string | undefined>(undefined);
  const alternative=useRef<Room | undefined>(undefined);
  const prepared=useRef<Room | undefined>(undefined);
  const show=useCallback((next:Room)=>{
    priorStyle.current=room?.style;
    alternative.current=undefined;
    prepared.current=undefined;
    jobs.current=undefined;
    setRoom(next);
    setIdle(false);
    setPending(false);
    setFailed(false);
  },[room]);
  function changeRoom() {
    const available=prepared.current ?? alternative.current;
    if(available)show(available);
    else {
      setFailed(false);
      setPending(true);
    }
  }
  useEffect(()=>{
    // Pause speculative work during a stroke, a replay or a live run.
    // Resume the same generator once the cat is resting, or on demand.
    if(!pending && (!idle || failed || prepared.current))return;
    let task=jobs.current ??= nextRoom(room,priorStyle.current);
    const requested=performance.now();
    let expedited=false;
    let frame:number;
    function advance() {
      if(pending && room && !expedited && performance.now()-requested>700) {
        expedited=true;
        task=jobs.current=nextRoom(room,priorStyle.current,true);
      }
      const until=performance.now()+(pending ? 26 : 5);
      let result=task.next();
      while(!result.done && !result.value && performance.now()<until)result=task.next();
      if(!result.done && result.value) {
        if(pending)return show(result.value);
        alternative.current=result.value;
      }
      if(!result.done)frame=requestAnimationFrame(advance);
      else if(!result.value) {
        jobs.current=undefined;
        setFailed(true);
        setPending(false);
      } else if(pending)show(result.value);
      else prepared.current=result.value;
    }
    const timer=setTimeout(()=>{frame=requestAnimationFrame(advance);},pending ? 0 : 350);
    return ()=>{clearTimeout(timer);if(frame!==undefined)cancelAnimationFrame(frame);};
  },[room,idle,pending,failed,show]);
  return <SafeAreaView edges={['bottom']} style={styles.page}>
    {room ? <Run key={room.seed} room={room} onIdle={setIdle}/> : <View style={styles.stage}/>}
    {failed && !pending && <Text style={styles.number}>Neizdevās atrast brīvu ceļu. Mēģini vēlreiz!</Text>}
    <View style={styles.bar}>
      {room && <Text style={styles.number}>#{String(room.seed).padStart(5,'0')}</Text>}
      <Button active icon="shuffle" disabled={pending} label={pending ? 'Mainu mēbeles…' : 'Mainīt mēbeles'} onPress={changeRoom}/>
    </View>
  </SafeAreaView>;
}

const styles=StyleSheet.create({
  page:{flex:1,backgroundColor:c.background},
  stage:{flex:1},
  bar:{flexDirection:'row',alignItems:'center',paddingHorizontal:18,paddingVertical:12,gap:16},
  number:{fontVariant:['tabular-nums'],fontSize:14,fontWeight:'700',color:c.textMuted},
});

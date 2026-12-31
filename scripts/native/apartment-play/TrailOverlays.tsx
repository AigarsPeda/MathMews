import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import type { Ink } from '@/utils/cat-trail/drawn-trail';

// Keep the full landing silhouette and the last part of the arc visible.
// Use the same position for the flag, its touch target and extensions.
export function courseFlagPosition(at:Ink,width:number,scale:number) {
  return {
    left:Math.max(4,Math.min(width-38,width/2+at.x*scale-17)),
    top:Math.max(4,width/2+at.y*scale-17-Math.max(60,58*scale)),
  };
}

// A small flash on the struck side of the object. Only a new physical
// contact mounts this view. Saved falls and reduced motion skip it.
export function TrailBrush({ at, width, scale }: {at:Ink; width:number; scale:number}) {
  const [visible,show]=useState(true);
  useEffect(()=>{
    const timer=setTimeout(()=>show(false),160);
    return ()=>clearTimeout(timer);
  },[]);
  if(!visible)return null;
  return <View pointerEvents="none" style={{position:'absolute',left:width/2+at.x*scale,top:width/2+at.y*scale}}>
    {[-.82,0,.82].map(angle=><View key={angle} style={{
      position:'absolute',left:12*Math.sin(angle)-1.5,top:-12*Math.cos(angle)-5,
      width:3.5,height:angle ? 8 : 11,borderRadius:2,backgroundColor:'#FFCF42',
      borderWidth:.8,borderColor:'#9B4406',transform:[{rotate:angle+'rad'}],
    }}/>)}
  </View>;
}

export function CourseGoal({ at, width, scale, won, touchdown }: { at:Ink; width:number; scale:number; won:boolean; touchdown?:boolean }) {
  // The goal flag floats above the cat. Contact feedback belongs
  // beside the paws, even when the flag would overlap a wall shelf.
  const position=touchdown ? {
    left:Math.max(20,Math.min(width-38,width/2+at.x*scale-17)),
    top:Math.max(6,width/2+at.y*scale-9),
  } : courseFlagPosition(at,width,scale);
  return <View pointerEvents="none" style={[styles.goal,won && styles.won,touchdown && styles.touchdown,position]}>
    {!touchdown && <Ionicons name={won ? 'star' : 'flag'} size={won ? 23 : 18} color={won ? '#E99A00' : '#8A4B00'}/>}
    {(won || touchdown) && <Ionicons name="sparkles" size={18} color="#E99A00" style={styles.sparkLeft}/>}
    {won && <>
      <Ionicons name="sparkles" size={14} color="#E66826" style={styles.sparkRight}/>
      <Ionicons name="happy" size={15} color="#086452" style={styles.smile}/>
    </>}
  </View>;
}
// The room renders the actual selected model. Keep the validity marker
// above the finger and commit only the final point through the drop checks.
export function MovePreview({ preview, clear, drop }: {
  preview: (x:number,y:number,resting:boolean)=>boolean; clear:()=>void; drop:(x:number,y:number)=>void;
}) {
  const [at, move] = useState<(Ink & {valid:boolean})>();
  // Route checks can be expensive in crowded rooms. Check exits once the
  // pointer rests and cancel if the gesture continues or the view closes.
  useEffect(()=>{
    if (!at?.valid) return;
    const timer = setTimeout(()=>{
      if (!preview(at.x,at.y,true)) move(previous=>previous===at ? {...at,valid:false} : previous);
    },140);
    return ()=>clearTimeout(timer);
  },[at,preview]);
  return <View style={StyleSheet.absoluteFill} accessible={false} onStartShouldSetResponder={()=>true}
    onResponderMove={({nativeEvent:e})=>move({x:e.locationX, y:e.locationY, valid:preview(e.locationX,e.locationY,false)})}
    onResponderTerminate={()=>{clear(); move(undefined);}}
    onResponderRelease={({nativeEvent:e})=>{ clear(); move(undefined); drop(e.locationX,e.locationY); }}>
    {at && <View pointerEvents="none" style={[styles.flag,{left:at.x-13,top:at.y-59,backgroundColor:at.valid?'#007E73':'#C93D53'}]}>
      <Ionicons name={at.valid?'checkmark':'close'} color="white" size={18}/>
    </View>}
  </View>;
}

const styles=StyleSheet.create({
  goal:{position:'absolute',width:34,height:34,borderRadius:17,borderWidth:2,borderColor:'#8A4B00',backgroundColor:'#FFE08A',alignItems:'center',justifyContent:'center'},
  won:{backgroundColor:'#FFF7D6',borderColor:'#E99A00'},
  touchdown:{backgroundColor:'transparent',borderColor:'transparent'},
  sparkLeft:{position:'absolute',left:-17,top:-9}, sparkRight:{position:'absolute',right:-14,top:-5},
  smile:{position:'absolute',right:-7,bottom:-6,backgroundColor:'white',borderRadius:8,overflow:'hidden'},
  flag:{position:'absolute',width:26,height:26,borderRadius:13,borderWidth:2,borderColor:'white',alignItems:'center',justifyContent:'center'},
});

import { useRef, useState } from 'react';
import { FractionStrip, fractionStripHeight } from '@/components/puzzle/fraction/FractionStrip';
import { EverydayDiagram } from '@/components/puzzle/EverydayDiagram';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { IconText as Text } from '@/components/ui/IconText';
import { BackButtonLabel } from '@/components/ui/BackButtonLabel';
import { PuzzleLives } from '@/components/puzzle/PuzzleLives';
import { LEARNING_CATALOG } from '@/constants/curriculum';
import { GameColors } from '@/constants/game';
import { getLearningReview } from '@/constants/learning-review';
import { useGame } from '@/contexts/GameProvider';
import { useLocale } from '@/contexts/LocaleProvider';
import { useWorldClockNow } from '@/hooks/use-world-clock-now';
import { applyLifeRegen } from '@/utils/lives';

export default function ReviewScreen() {
  const {lesson: lessonId}=useLocalSearchParams<{lesson?:string}>();
  const scroll=useRef<ScrollView>(null);
  const router=useRouter(), {t}=useTranslation(), {locale}=useLocale();
  const {isReady,hasCompletedOnboarding,progress,answerLearningReview}=useGame();
  const now=useWorldClockNow(1000,true);
  const [day]=useState(()=>Math.floor(Date.now()/86400000));
  const lesson=LEARNING_CATALOG.lessons.find(l=>l.id===lessonId);
  const [selected,setSelected]=useState<number|null>(null),[result,setResult]=useState<boolean|null>(null);
  const lives=applyLifeRegen(progress.lives,now);
  if(!isReady)return <View style={styles.safe}><ActivityIndicator color={GameColors.primary}/></View>;
  if(!hasCompletedOnboarding)return <Redirect href="/onboarding/name-pet"/>;
  if(!lesson)return <Redirect href="/puzzles"/>;
  const question=getLearningReview(lesson,day),done=progress.reviewAttemptKeys?.includes(`${lesson.id}/${day}`)??false;
  const stale=day!==Math.floor(now/86400000);
  const canCheck=!done&&!stale&&lives.current>0&&selected!==null;
  const back=()=>router.canGoBack()?router.back():router.replace('/puzzles');
  return <SafeAreaView style={styles.safe} edges={['top','bottom']}>
    <View style={styles.header}><Pressable onPress={back} accessibilityRole="button" style={styles.button}><BackButtonLabel/></Pressable><PuzzleLives lives={lives} onPress={()=>router.push('/puzzles')}/></View>
    <ScrollView ref={scroll} contentContainerStyle={styles.content} onContentSizeChange={()=>{if(result!==null)scroll.current?.scrollToEnd({animated:false});}}>
      <Text style={styles.title} accessibilityRole="header">{t('learningReview.review')}</Text><Text style={styles.subtitle}>{lesson.title[locale]}</Text>
      <Text style={styles.body}>{t('learningReview.reviewPolicy')}</Text>
      {!done || result!==null ? <>
        <Text style={styles.question}>{question.prompt[locale]}</Text>
        {question.models ? <EverydayDiagram model={question.models[locale]} /> : null}
        {question.diagram && (
          <View accessible accessibilityRole="image" accessibilityLabel={t('learningReview.reviewDiagram', {
            colored: question.diagram.colored, total: question.diagram.parts,
          })}>
            <FractionStrip parts={question.diagram.parts} shaded={question.diagram.colored} height={fractionStripHeight} tone="teal" lip />
          </View>
        )}
        {(question.localizedChoices?.[locale] ?? question.choices).map((choice,index)=><Pressable key={`${day}-${index}`} accessibilityRole="button" accessibilityState={{selected:selected===index,disabled:done}} disabled={done} onPress={()=>setSelected(index)} style={[styles.choice,selected===index&&styles.selected]}><Text style={styles.subtitle}>{choice}</Text></Pressable>)}
      </>:null}
      {result!==null?<View accessibilityLiveRegion="polite"><Text style={styles.subtitle}>{t(result?'learningReview.reviewCorrect':'learningReview.reviewTry')}</Text><Text style={styles.body}>{question.explanation[locale]}</Text></View>:done?<Text style={styles.body}>{t('learningReview.reviewDone')}</Text>:null}
      {stale?<Text style={styles.body}>{t('learningReview.reviewStale')}</Text>:null}
      {lives.current===0&&!done?<Text style={styles.body}>{t('learningReview.reviewNoLives')}</Text>:null}
    </ScrollView>
    <View style={styles.content}>
      {!done?<Pressable disabled={!canCheck} accessibilityRole="button" accessibilityState={{disabled:!canCheck}} onPress={()=>{if(selected!==null)setResult(answerLearningReview(lesson.id,day,selected));}} style={[styles.primary,!canCheck&&styles.disabled]}><Text style={styles.primaryText}>{t('play.checkAnswer')}</Text></Pressable>:null}
      <Pressable accessibilityRole="button" style={styles.button} onPress={()=>router.replace({pathname:'/puzzles',params:{difficulty:lesson.difficulty,topic:lesson.topicId,lesson:lesson.id}})}><Text style={styles.link}>{t('learning.backToLesson')}</Text></Pressable>
    </View>
  </SafeAreaView>;
}
const styles=StyleSheet.create({safe:{flex:1,backgroundColor:GameColors.background},header:{paddingHorizontal:20,flexDirection:'row',alignItems:'center',justifyContent:'space-between'},content:{paddingHorizontal:20,paddingVertical:12,gap:12},title:{fontSize:26,fontWeight:'800',color:GameColors.text},subtitle:{fontSize:18,lineHeight:25,fontWeight:'700',color:GameColors.text},body:{fontSize:16,lineHeight:23,color:GameColors.text},question:{fontSize:21,lineHeight:29,fontWeight:'700',color:GameColors.text},choice:{paddingHorizontal:16,paddingVertical:12,borderWidth:2,borderColor:GameColors.cardBorder,borderRadius:14,backgroundColor:GameColors.card,minHeight:52},selected:{borderColor:GameColors.secondaryDark,backgroundColor:'#E8FAF8'},button:{minHeight:48,padding:10,justifyContent:'center',alignItems:'center'},primary:{padding:16,minHeight:54,borderRadius:16,backgroundColor:GameColors.primary,alignItems:'center'},primaryText:{fontSize:18,fontWeight:'800',color:GameColors.card},disabled:{opacity:0.5},link:{fontSize:17,fontWeight:'700',color:GameColors.secondaryDark}});

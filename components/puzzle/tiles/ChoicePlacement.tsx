import { PuzzleText } from '@/components/puzzle/PuzzleText';
import { Announce } from './Announce';
import { Ink } from '@/constants/puzzle-theme';
import { moderateScale } from '@/utils/scale';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';

/**
 * One tap places a piece. Tapping the placed piece again, or its destination, takes it back to the bank.
 * (A select-then-place flow looked like a tap that did nothing, so `picked` is always null now.)
 */
export function useChoicePlacement(placed: number | null, onPlace: (index: number | null) => void) {
  const place = (index: number | null) => onPlace(index);
  return {
    picked: null as number | null, pick: (index: number) => place(placed === index ? null : index),
    place, activate: () => place(null), enabled: placed !== null,
  };
}

export function PlacementCue({ instruction, picked }: { instruction: string; picked?: string }) {
  const { t } = useTranslation();
  const message = picked === undefined ? instruction : t('challenges.pickedTile', { value: picked });
  return <>
    <PuzzleText style={styles.cue}>{message}</PuzzleText>
    <Announce trigger={picked} message={picked === undefined ? null : message} />
  </>;
}

const styles = StyleSheet.create({
  cue: { fontSize: moderateScale(15), fontWeight: '700', textAlign: 'center', color: Ink.soft },
});

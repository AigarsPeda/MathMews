import { IconText as Text } from '@/components/ui/IconText';
import { getStoreCoinPrice, subscribeStoreCatalog } from '@/utils/store-catalog';
import type { Progress } from '@/types/game';
import { getStoreGoalDetails, type starterSuggestion } from '@/utils/store-goal';
import { memo, useCallback, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import type { StyleProp, TextStyle } from 'react-native';

/** Price updates only affect the saving hint, not the preloaded room tree. */
export const HomePuzzleHint = memo(function HomePuzzleHint({ goal, suggestion, coins, petName, style }: {
  suggestion?: ReturnType<typeof starterSuggestion>;
  goal: Progress['storeGoal']; coins: number; petName: string; style: StyleProp<TextStyle>;
}) {
  const target = goal ?? suggestion;
  const getPrice = useCallback(() => target ? getStoreCoinPrice(target.kind, target.id) : undefined, [target]);
  const amount = useSyncExternalStore(subscribeStoreCatalog, getPrice, getPrice);
  const { t } = useTranslation();
  const savingGoal = getStoreGoalDetails(goal, coins, t, amount);
  if (!goal && suggestion && amount !== undefined && amount > coins) {
    return <Text style={style}>{t('store.goalProgress', {
      name: t('store.starterNames.' + suggestion.id), remaining: amount - coins,
    })}</Text>;
  }
  return <Text style={style}>{savingGoal
    ? t('store.goalProgress', { name: savingGoal.name, remaining: savingGoal.remaining })
    : t('home.solvePuzzleHint', { name: petName })}</Text>;
});

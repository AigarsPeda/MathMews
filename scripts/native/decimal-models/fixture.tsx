/** Real boards and shared grading with isolated drafts. Never writes player progress. */
import { DecimalGridTask } from '@/components/puzzle/DecimalGridTask';
import { DecimalPlaceValueTask } from '@/components/puzzle/DecimalPlaceValueTask';
import { PuzzleText as Text } from '@/components/puzzle/PuzzleText';
import { PuzzleColors as Colors } from '@/constants/puzzle-theme';
import { getPuzzlesByDifficulty } from '@/constants/puzzles';
import i18n from '@/i18n';
import type { DecimalPlaceState } from '@/utils/decimal-models';
import { getPuzzleDraftAnswer } from '@/utils/puzzle-attempt';
import { checkPuzzleAnswer } from '@/utils/puzzle-type';
import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { I18nextProvider } from 'react-i18next';
import { Pressable, ScrollView, TurboModuleRegistry, View, type TurboModule } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

const PREVIOUS_FAST_REFRESH = true;
const scenarios = [
  'v2-medium-fractions-explore-7-2', 'v2-medium-fractions-explore-7-1',
  'v2-medium-fractions-explore-8-2', 'v2-medium-fractions-explore-8-1',
  'v2-medium-fractions-explore-9-3', 'v2-medium-fractions-explore-9-4', 'v2-medium-fractions-explore-9-2',
];
export default function DecimalFixture() {
  useEffect(() => {
    if (!__DEV__) return;
    const settings = TurboModuleRegistry.getEnforcing<TurboModule & { setHotLoadingEnabled(enabled: boolean): void }>('DevSettings');
    settings.setHotLoadingEnabled(false);
    return () => settings.setHotLoadingEnabled(PREVIOUS_FAST_REFRESH);
  }, []);
  const [language] = useState(() => i18n.cloneInstance({ lng: 'en' }));
  const [locale, setLocale] = useState<'en' | 'lv'>('en');
  const [slot, setSlot] = useState(0);
  const [point, setPoint] = useState<number | null>(null);
  const [strip, setStrip] = useState<DecimalPlaceState | null>(null);
  const [result, setResult] = useState('');
  const source = getPuzzlesByDifficulty(locale, 'medium').find(p => p.id === scenarios[slot])!;
  // This fixture exercises the underlying exchange even when the catalog asks for a verdict.
  const puzzle = source.response ? { ...source, response: undefined } : source;
  if (!__DEV__) return <Redirect href="/" />;
  const answer = getPuzzleDraftAnswer(puzzle, { decimalPlace: strip, decimalGrid: point, numberLine: null, choice: null, operators: [], shaded: 0, pairIndices: [], order: [], matchedCount: 0, pairs: [], challenge: null });
  const reset = () => { setPoint(null); setStrip(null); setResult(''); };
  const control = (label: string, id: string, action: () => void, disabled = false) => <Pressable accessibilityRole="button" testID={id} disabled={disabled} onPress={action} style={{ padding: 12, minHeight: 48 }}><Text>{label}</Text></Pressable>;
  return <I18nextProvider i18n={language}><SafeAreaView style={{ flex: 1, backgroundColor: Colors.background, width: locale === 'lv' ? 320 : '100%', alignSelf: 'center' }}>
    <View style={{ flexDirection: 'row', gap: 8 }}>
      {control('Next', 'pilot-next', () => { setSlot((slot + 1) % scenarios.length); reset(); })}
      {control(locale === 'en' ? 'Latviski' : 'English', 'pilot-language', () => { const next = locale === 'en' ? 'lv' : 'en'; void language.changeLanguage(next); setLocale(next); })}
      {control('Again', 'pilot-again', reset)}
    </View>
    <ScrollView contentContainerStyle={{ padding: 20, gap: 20 }}>
      <Text style={{ fontSize: 24, fontWeight: '900', color: Colors.text }}>{puzzle.question}</Text>
      {puzzle.type === 'decimal_grid' ? <DecimalGridTask key={`${slot}-${locale}`} puzzle={puzzle} value={point}
        onChange={n => { setPoint(n); setResult(''); }} answered={result === 'Correct'} /> : null}
      {puzzle.type === 'decimal_place_value' ? <DecimalPlaceValueTask key={`${slot}-${locale}`} puzzle={puzzle} value={strip}
        onChange={next => { setStrip(next); setResult(''); }} answered={result === 'Correct'} /> : null}
    </ScrollView>
    <View style={{ paddingHorizontal: 20 }}>
      <Text>{puzzle.type === 'decimal_grid' ? `Grid ${point ?? 'none'}` : `Columns ${strip?.ones ?? 'none'}/${strip?.tenths ?? 'none'}/${strip?.hundredths ?? 'none'}`}</Text>
      <Text>{result || 'Ready'}</Text>
      {control(locale === 'en' ? 'Check' : 'Pārbaudīt', 'pilot-check', () => setResult(answer && checkPuzzleAnswer(puzzle, answer) ? 'Correct' : 'Try again'), !answer || result === 'Correct')}
    </View>
  </SafeAreaView></I18nextProvider>;
}

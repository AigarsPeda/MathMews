import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { GameColors } from '@/constants/game';
import { FURNITURE_COLORS, type FurnitureColor } from '@/utils/furniture-color';
import { AppIcon } from '@/components/ui/AppIcon';

const colors = Object.keys(FURNITURE_COLORS) as FurnitureColor[];
const rows = [colors.slice(0, 6), colors.slice(6)];

export function FurniturePalette({ color, onChange }: {
  color?: FurnitureColor; onChange: (value?: FurnitureColor) => void;
}) {
  const { t } = useTranslation();
  return <View style={styles.palette}>
    <View style={styles.header}>
      <Text style={styles.current} accessibilityLiveRegion="polite">
        {t('home.freeColor', { color: t(`home.furnitureColors.${color ?? 'original'}`) })}
      </Text>
      <Pressable onPress={() => onChange()} disabled={!color} accessibilityRole="button"
        accessibilityState={{ disabled: !color }} style={styles.reset}>
        <AppIcon name="undo" size={16}/>
        <Text style={[styles.label, !color && styles.muted]}>{t('home.resetColor')}</Text>
      </Pressable>
    </View>
    {rows.map(row => <View key={row[0]} style={styles.row}>
      {row.map(id => <Pressable key={id} accessibilityRole="radio" accessibilityState={{ checked: color === id }}
        testID={'finish-' + id} accessibilityLabel={t(`home.furnitureColors.${id}`)}
        onPress={() => onChange(id)} style={({ pressed }) => [styles.target, pressed && styles.pressed]}>
        <View style={[styles.ring, color === id && styles.selected]}>
          <View style={[styles.swatch, { backgroundColor: FURNITURE_COLORS[id] }]}>
            {color === id && <View style={styles.check}><AppIcon name="check" size={16}/></View>}
          </View>
        </View>
      </Pressable>)}
    </View>)}
  </View>;
}

const styles = StyleSheet.create({
  palette: { width: '100%', paddingBottom: 4 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  current: { flex: 1, color: GameColors.text, fontSize: 15, fontWeight: '700' },
  reset: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 5 },
  label: { fontWeight: '600', fontSize: 14, color: GameColors.secondaryDark },
  muted: { color: GameColors.textMuted },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around' },
  target: { flex: 1, minHeight: 46, justifyContent: 'center', alignItems: 'center' },
  ring: { width: 42, height: 42, borderRadius: 21, borderColor: 'transparent', borderWidth: 2, padding: 2 },
  selected: { borderColor: GameColors.secondaryDark },
  swatch: { flex: 1, borderRadius: 17, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#00000016' },
  check: { backgroundColor: GameColors.card, borderRadius: 11, padding: 2 },
  pressed: { opacity: .7 },
});

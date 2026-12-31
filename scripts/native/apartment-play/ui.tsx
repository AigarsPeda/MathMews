import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { GameColors as c } from '@/constants/game';

export function Button({ label, icon, active, onPress, compact, disabled }: {
  label: string; icon: ComponentProps<typeof Ionicons>['name']; active?: boolean;
  onPress: () => void; compact?: boolean; disabled?: boolean;
}) {
  const color = active ? c.card : c.secondaryDark;
  return <Pressable onPress={onPress} disabled={disabled} accessibilityLabel={label}
    accessibilityRole="button" accessibilityState={{ disabled }}
    style={({ pressed }) => [styles.button, compact ? { width: 44 } : styles.fill, active && styles.primary,
      (disabled || pressed) && { opacity: .48 }]}>
    <Ionicons name={icon} color={color} size={19}/>
    {!compact && <Text style={{ color, fontWeight: '800', fontSize: 15 }} numberOfLines={1} adjustsFontSizeToFit>{label}</Text>}
  </Pressable>;
}

export function Header({ title, onBack }: { title: string; onBack: () => void }) {
  return <View style={styles.row}>
    <Button label="Atpakaļ" icon="arrow-back" compact onPress={onBack}/>
    <Text style={styles.title} numberOfLines={1}>{title}</Text>
  </View>;
}

export const styles = StyleSheet.create({
  fill: { flex: 1 },
  row: { flexDirection: 'row', gap: 7, alignItems: 'center', paddingHorizontal: 10, paddingVertical: 5 },
  button: { minHeight: 44, flexDirection: 'row', gap: 5, justifyContent: 'center', alignItems: 'center',
    borderRadius: 15, backgroundColor: c.card, borderWidth: 1.5, borderColor: '#B1DDD5' },
  primary: { backgroundColor: c.secondaryDark, borderColor: c.secondaryDark },
  title: { color: c.text, fontSize: 17, fontWeight: '800', flexShrink: 1 },
  note: { color: c.textMuted, fontSize: 14, lineHeight: 19, flexShrink: 1 },
});

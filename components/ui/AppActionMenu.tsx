import { AppIcon } from "@/components/ui/AppIcon";
import type { AppIconName } from "@/constants/app-icons";
import { GameColors } from "@/constants/game";
import { PuzzleFontAssets } from "@/constants/puzzle-fonts";
import { useFonts } from "expo-font";
import { useRef, useState, type ReactNode, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export type ActionMenuItem = {
  id?: string;
  label: string;
  icon?: AppIconName;
  selected?: boolean;
  section?: string;
  onPress: () => void;
  disabled?: boolean;
  destructive?: boolean;
};

type Props = {
  actions: ActionMenuItem[];
  label: string;
  showSectionTitles?: boolean;
  blocked?: boolean;
  style?: StyleProp<ViewStyle>;
  size?: { width: number; height: number };
  children: ReactNode;
};

type MenuAnchor = { x: number; y: number } | "trigger";

export function AppActionMenu({ actions, label, showSectionTitles, blocked = false, style, size, children }: Props) {
  const trigger = useRef<View>(null);
  const [anchor, setAnchor] = useState<MenuAnchor | null>(null);
  const disabled = blocked || actions.length === 0;
  if (anchor && disabled) setAnchor(null);

  return <>
    <Pressable ref={trigger} style={[style, size]} accessibilityRole="button" accessibilityLabel={label}
      accessibilityState={{ disabled, expanded: !!anchor && !disabled }} disabled={disabled}
      pointerEvents={blocked ? "none" : "auto"} onTouchStart={event => event.stopPropagation()}
      onPress={event => {
        const { pageX, pageY } = event?.nativeEvent ?? {};
        // Keyboard and accessibility activation can omit the point or report (0, 0).
        setAnchor(Number.isFinite(pageX) && Number.isFinite(pageY) && (pageX !== 0 || pageY !== 0)
          ? { x: pageX, y: pageY } : "trigger");
      }}>
      {children}
    </Pressable>
    {anchor && !disabled && <ActionPopover trigger={trigger} anchor={anchor} actions={actions} label={label} showSectionTitles={showSectionTitles} onClose={() => setAnchor(null)} />}
  </>;
}

const menuFont = { MewsNunito700: PuzzleFontAssets.MewsNunito700 };

export function ActionPopover({ trigger, anchor, actions, label, showSectionTitles, onClose }: Pick<Props, "actions" | "label" | "showSectionTitles"> & {
  trigger: RefObject<View | null>;
  anchor: MenuAnchor;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [fontReady] = useFonts(menuFont);
  const [position, setPosition] = useState<ViewStyle>();
  const closed = useRef(false);

  function close(action?: ActionMenuItem) {
    if (closed.current || action?.disabled) return;
    closed.current = true;
    onClose();
    action?.onPress();
  }

  function positionMenu({ nativeEvent: { layout } }: LayoutChangeEvent) {
    trigger.current?.measureInWindow((x, y, width, height) => {
      if (!width || !height) { close(); return; }
      const left = insets.left + 8;
      const right = layout.width - insets.right - 8;
      const top = insets.top + 8;
      const bottom = layout.height - insets.bottom - 8;
      const menuWidth = Math.min(right - left, Math.max(212, Math.min(290, width)));
      const menuLeft = anchor === "trigger" ? x : anchor.x - menuWidth / 2;
      const belowY = (anchor === "trigger" ? y + height : anchor.y) + 6;
      const aboveY = (anchor === "trigger" ? y : anchor.y) - 6;
      const below = bottom - belowY;
      const above = aboveY - top;
      setPosition({
        left: Math.max(left, Math.min(menuLeft, right - menuWidth)), width: menuWidth,
        ...(below >= above
          ? { top: Math.max(top, belowY), maxHeight: Math.min(bottom - top, below) }
          : { bottom: layout.height - Math.min(bottom, aboveY), maxHeight: Math.min(bottom - top, above) }),
      });
    });
  }

  return <Modal transparent animationType="none" presentationStyle="overFullScreen" statusBarTranslucent navigationBarTranslucent onRequestClose={() => close()}>
    <View style={styles.overlay} onLayout={positionMenu} accessibilityViewIsModal onAccessibilityEscape={() => close()}>
      <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel={t("common.close")} onPress={() => close()} />
      {position && <View style={[styles.card, position]} accessibilityRole="menu" accessibilityLabel={label}>
        <ScrollView bounces={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.items}>
          {actions.map((action, index) => <View key={action.id ?? action.label}>
            {index > 0 && action.section !== actions[index - 1].section && <View style={styles.divider} />}
            {showSectionTitles && action.section && action.section !== actions[index - 1]?.section && (
              <Text accessibilityRole="header" style={styles.sectionTitle}>{action.section}</Text>
            )}
            <Pressable accessibilityRole="menuitem" accessibilityLabel={action.label} disabled={action.disabled}
              accessibilityState={{ disabled: !!action.disabled, selected: action.selected }} onPress={() => close(action)}
              style={({ pressed }) => [styles.row, action.selected && styles.selected, pressed && styles.pressed]}>
              {action.icon && <AppIcon name={action.icon} size={30} style={action.disabled && styles.disabledIcon} />}
              <Text style={[styles.label, fontReady && styles.font, action.destructive && styles.destructive, action.disabled && styles.disabledLabel]}>
                {action.label}
              </Text>
              {action.selected && <AppIcon name="check" size={18} />}
            </Pressable>
          </View>)}
        </ScrollView>
      </View>}
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  overlay: { flex: 1 },
  card: {
    position: "absolute", backgroundColor: GameColors.card, borderRadius: 16,
    borderWidth: 1.5, borderColor: GameColors.cardBorder, boxShadow: "0 4px 12px rgba(80, 52, 33, 0.18)",
  },
  items: { padding: 5 },
  row: { minHeight: 48, paddingVertical: 6, paddingHorizontal: 10, flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 10 },
  selected: { backgroundColor: "#E8FAF8" },
  sectionTitle: { paddingHorizontal: 10, paddingVertical: 6, color: GameColors.textMuted, fontSize: 14, fontWeight: "700" },
  pressed: { backgroundColor: GameColors.background },
  label: { flex: 1, color: GameColors.text, fontSize: 16, fontWeight: "700" },
  font: { fontFamily: "MewsNunito700", fontWeight: "normal" },
  disabledLabel: { color: GameColors.textMuted },
  disabledIcon: { opacity: 0.45 },
  destructive: { color: GameColors.primaryDark },
  divider: { height: 1, marginVertical: 3, marginHorizontal: 10, backgroundColor: GameColors.cardBorder },
});

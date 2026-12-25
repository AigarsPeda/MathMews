import { AppIcon } from "@/components/ui/AppIcon";
import type { AppIconName } from "@/constants/app-icons";
import { GameColors } from "@/constants/game";
import { PuzzleFontAssets } from "@/constants/puzzle-fonts";
import { useFonts } from "expo-font";
import { useRef, useState, type ReactNode, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, View, type ImageSourcePropType, type LayoutChangeEvent, type StyleProp, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export type ActionMenuItem = {
  id?: string;
  label: string;
  icon?: AppIconName;
  actor?: ActionPortrait;
  selected?: boolean;
  section?: string;
  onPress: () => void;
  disabled?: boolean;
  destructive?: boolean;
};

export type ActionPortrait = {
  label: string;
  faces: readonly ImageSourcePropType[];
  tone: "sky" | "mint" | "honey" | "lilac" | "rose";
};

export type ActionChoice = ActionPortrait & Pick<ActionMenuItem, "onPress" | "disabled">;

export type ActionChoiceRow = {
  id: string;
  label: string;
  icon: AppIconName | ImageSourcePropType;
  section: string;
  choices: ActionChoice[];
};

export type ActionMenuRow = ActionMenuItem | ActionChoiceRow;

type Props = {
  actions: ActionMenuRow[];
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

  function close(action?: Pick<ActionMenuItem, "onPress" | "disabled">) {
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
      const maxChoices = Math.max(0, ...actions.map(row => "choices" in row ? row.choices.length : row.actor ? 1 : 0));
      const menuWidth = Math.min(right - left, maxChoices >= 4 ? 388 : maxChoices ? 356 : Math.max(212, Math.min(290, width)));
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

  function portraits(actor: ActionPortrait, compact = false) {
    const grouped = compact && actor.faces.length > 1;
    return <View pointerEvents="none" style={[styles.portraits, styles[actor.tone], grouped && styles.group]}>
      {actor.faces.map((source, index) => <Image key={index} source={source}
        style={[styles.face, grouped && styles.smallFace, grouped && index > 0 && styles.neighbor]}
        accessible={false} accessibilityIgnoresInvertColors resizeMode="contain" />)}
    </View>;
  }

  // Keep the task visible once. Each choice is an independent menu item
  // with the full description for VoiceOver and TalkBack.
  function choiceRow(row: ActionChoiceRow) {
    const crowded = row.choices.length >= 4;
    const full = row.choices.length > 4;
    const showIcon = !crowded || (!full && Number(position?.width) >= 370);
    const compact = full || row.choices.some(c => c.faces.length > 2);
    const title = <View style={[styles.taskTitle, crowded && styles.shortTitle]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {showIcon && (typeof row.icon === "string" ? <AppIcon name={row.icon} size={30} /> :
        <Image source={row.icon} resizeMode="contain" style={styles.picture} accessible={false} />)}
      <Text style={[styles.label, fontReady && styles.font]}>{row.label}</Text>
    </View>;
    const name = (choice: ActionChoice) => choice.label + " · " + row.label;
    if (row.choices.length === 1) {
      const choice = row.choices[0];
      return <Pressable accessibilityRole="menuitem" accessibilityLabel={name(choice)} onPress={() => close(choice)}
        disabled={choice.disabled} accessibilityState={{ disabled: !!choice.disabled }}
        style={({ pressed }) => [styles.task, choice.disabled && styles.disabledIcon, pressed && styles.pressed]}>
        {title}{portraits(choice)}
      </Pressable>;
    }
    return <View style={[styles.task, full && styles.fullTask]}>
      {title}
      <View style={[styles.choices, full && styles.fullChoices]}>
        {row.choices.map(choice => <Pressable key={choice.label} accessibilityRole="menuitem"
          accessibilityLabel={name(choice)} onPress={() => close(choice)}
          disabled={choice.disabled} accessibilityState={{ disabled: !!choice.disabled }}
          style={({ pressed }) => [styles.choice, choice.disabled && styles.disabledIcon, pressed && styles.choicePressed]}>
          {portraits(choice, compact)}
        </Pressable>)}
      </View>
    </View>;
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
            {"choices" in action ? choiceRow(action) : <Pressable accessibilityRole="menuitem"
              accessibilityLabel={action.actor ? action.actor.label + " · " + action.label : action.label} disabled={action.disabled}
              accessibilityState={{ disabled: !!action.disabled, selected: action.selected }} onPress={() => close(action)}
              style={({ pressed }) => [action.actor ? styles.task : styles.row, action.selected && styles.selected, pressed && styles.pressed]}>
              {action.icon && <AppIcon name={action.icon} size={30} style={action.disabled && styles.disabledIcon} />}
              <Text style={[styles.label, fontReady && styles.font, action.destructive && styles.destructive, action.disabled && styles.disabledLabel]}>
                {action.label}
              </Text>
              {action.actor && <View style={action.disabled && styles.disabledIcon}>{portraits(action.actor)}</View>}
              {action.selected && <AppIcon name="check" size={18} />}
            </Pressable>}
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
  task: { minHeight: 50, paddingVertical: 3, paddingLeft: 10, paddingRight: 6, flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 8, borderRadius: 10 },
  taskTitle: { flexDirection: "row", flexBasis: 115, flexGrow: 1, alignItems: "center", gap: 8 },
  shortTitle: { flexBasis: 44 },
  fullTask: { columnGap: 4, paddingLeft: 6 },
  fullChoices: { columnGap: 3 },
  picture: { width: 30, height: 30 },
  choices: { flexDirection: "row", flexWrap: "wrap", columnGap: 4, marginLeft: "auto", justifyContent: "flex-end", maxWidth: "100%" },
  choice: { minHeight: 44, justifyContent: "center" },
  choicePressed: { opacity: 0.65, transform: [{ scale: 0.96 }] },
  portraits: { flexDirection: "row", height: 44, paddingHorizontal: 4, alignItems: "center", borderRadius: 15, borderWidth: 1 },
  face: { width: 34, height: 34 },
  group: { paddingHorizontal: 2 },
  smallFace: { width: 28, height: 28 },
  neighbor: { marginLeft: -6 },
  rose: { backgroundColor: "#FFE9F0", borderColor: "#F6B5CC" },
  sky: { backgroundColor: "#E3F2FF", borderColor: "#ABD6FA" },
  mint: { backgroundColor: "#E3F8F5", borderColor: "#A8E5DC" },
  honey: { backgroundColor: "#FFF1DA", borderColor: "#FFD79C" },
  lilac: { backgroundColor: "#F2EDFF", borderColor: "#DCD0FB" },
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

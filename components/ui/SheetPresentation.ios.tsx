import { BottomSheet, Group, Host } from "@expo/ui/swift-ui";
import { frame, presentationBackground, presentationDetents, presentationDragIndicator } from "@expo/ui/swift-ui/modifiers";
import { GameColors } from "@/constants/game";
import type { SheetPresentationProps } from "./SheetPresentation.types";

export function SheetPresentation({ visible, expanded, preferredHeight, onClose, onDismissComplete, children, backgroundColor = GameColors.background }: SheetPresentationProps) {
  const detent = preferredHeight ? { height: preferredHeight } : expanded ? { fraction: 0.88 } : "medium";
  return (
    <Host style={{ position: "absolute" }} pointerEvents="none">
      <BottomSheet
        isPresented={visible}
        onIsPresentedChange={presented => { if (!presented) onClose(); }}
        onDismiss={onDismissComplete}
      >
        <Group modifiers={[
          frame({ maxWidth: Infinity, alignment: "topLeading" }),
          presentationDetents([detent], { selection: detent }),
          presentationDragIndicator("visible"),
          presentationBackground(backgroundColor),
        ]}>
          {children}
        </Group>
      </BottomSheet>
    </Host>
  );
}

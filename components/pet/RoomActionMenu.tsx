import type { ActionMenuItem } from "@/components/ui/AppActionMenu";
import type { AppIconName } from "@/constants/app-icons";
import type { RoomCommandKind } from "@/constants/room-commands";

export { AppActionMenu as RoomActionMenu } from "@/components/ui/AppActionMenu";

export type RoomItemMenuAction = ActionMenuItem & {
  id?: "turn" | "size-up" | "size-down" | "put-away" | "face-wall";
  catCommand?: RoomCommandKind;
  icon: AppIconName;
};

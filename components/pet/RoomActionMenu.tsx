import type { ActionMenuItem } from "@/components/ui/AppActionMenu";
import type { AppIconName } from "@/constants/app-icons";

export { AppActionMenu as RoomActionMenu } from "@/components/ui/AppActionMenu";

export type RoomItemMenuAction = ActionMenuItem & {
  id?: "turn" | "size-up" | "size-down" | "put-away" | "face-wall";
  icon: AppIconName;
};

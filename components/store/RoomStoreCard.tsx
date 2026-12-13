import { FINISH_SWATCHES } from '@/constants/finish-swatches';
import type { RoomProductId } from '@/utils/room-finishes';
import { getCatRoomSource } from '@/constants/cat-rooms';
import { useTranslation } from 'react-i18next';
import { EquipCard, type EquipProps } from './StoreCard';

export function RoomStoreCard({ roomId, ...props }: EquipProps & { roomId: RoomProductId }) {
  const { t } = useTranslation();
  return <EquipCard {...props} kind="Room" source={FINISH_SWATCHES[roomId] ?? getCatRoomSource(roomId)}
    name={t(`store.roomStyles.${roomId}.name`)} description={t(`store.roomStyles.${roomId}.description`)} />;
}

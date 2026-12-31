import type { RoomItemMenuAction } from '@/components/pet/RoomActionMenu';
import type { ActionChoiceRow, ActionMenuRow } from '@/components/ui/AppActionMenu';
import type { AppIconName } from '@/constants/app-icons';
import type { HomeRoomId } from '@/constants/home-rooms';
import type { RoomCommandKind } from '@/constants/room-commands';
import { seatId, type HouseholdControls, type HouseholdTask, type SoloAction } from '@/utils/household-tasks';

const alex = require('@/assets/3d/household/cafe/alex-face.png');
const mia = require('@/assets/3d/household/cafe/mia-face.png');
const portraits = {
  alex: { tone: 'mint', faces: [alex] },
  mia: { tone: 'honey', faces: [mia] },
  both: { tone: 'lilac', faces: [alex, mia] },
} as const;

// The cat takes its own place beside the residents, like everyone else.
export type CatSeating = {
  join: (sofaId: string, screenId: string) => ActionChoiceRow['choices'][number] | undefined;
  makeRoom: (seatId: string) => void;
};

// Match the task on this exact object, independent of how each menu labels it.
const matchingTasks: Partial<Record<RoomCommandKind, SoloAction[]>> = {
  sofaSit: ['rest'],
  sofaSleep: ['lie'],
  bedSleep: ['sleep'],
  bathWash: ['bath'],
  showerWash: ['bath'],
  toyPlay: ['play'],
  mouseChase: ['play'],
  windowWatch: ['window'],
  investigate: ['tree', 'view'],
};

const icons: Record<SoloAction, AppIconName> = {
  readingNook: 'book',
  deskWork: 'stats',
  deskDraw: 'palette',
  fireside: 'flame',
  look: 'search',
  jump: 'arrow-up',
  stretch: 'person',
  workout: 'challenge-timer',
  wave: 'person',
  sweep: 'sparkle',
  dust: 'sparkle',
  wipe: 'sparkle',
  water: 'plant',
  bath: 'bathtub',
  brush: 'sparkle',
  sketch: 'palette',
  read: 'book',
  book: 'book',
  rest: 'chair',
  work: 'stats',
  coffee: 'cookie',
  drink: 'cookie',
  view: 'search',
  window: 'weather-sun',
  mirror: 'person',
  time: 'clock-real-time',
  fireplace: 'flame',
  listen: 'play',
  phone: 'person',
  lie: 'sofa',
  sleep: 'sleep',
  cook: 'cooking-pot',
  tree: 'weather-snow',
  play: 'ball',
};

export function householdMenu(
  controls: HouseholdControls | undefined,
  roomId: HomeRoomId,
  id: string,
  t: (key: string) => string,
  itemActions: RoomItemMenuAction[] = [],
  cat?: CatSeating
) {
  const options = controls?.current?.options(roomId, id);
  if (!options || (!options.actions.length && !options.shared.length)) return;
  const { person, room, targetId } = options;
  const assign = (task: HouseholdTask) => {
    const seat = seatId(task);
    if (seat) cat?.makeRoom(seat);
    controls?.current?.assign(task);
  };
  const actions: ActionMenuRow[] = [];
  const groups = new Map<string, ActionChoiceRow>();

  function group(action: string, icon: AppIconName) {
    let row = groups.get(action);
    if (!row) {
      row = {
        id: 'resident-' + action,
        section: 'residents',
        label: t('home.residents.' + action),
        icon: action === 'tree' ? require('@/assets/3d/decoration/winterTree.png') : icon,
        choices: [],
      };
      groups.set(action, row);
      actions.push(row);
    }
    return row;
  }

  const sharedIcons = { watch: 'film', dine: 'cooking-pot', breakfast: 'cooking-pot', talk: 'person' } as const;
  for (const choice of options.shared) {
    const row = group(choice.action, sharedIcons[choice.action]);
    if (choice.action === 'talk' || choice.action === 'breakfast') {
      row.choices.push({
        label: t('home.residents.both'),
        ...portraits.both,
        onPress: () => assign({ person: 'both', room, targetId, ...choice }),
      });
      continue;
    }
    const seat = choice.action === 'watch' && cat?.join(choice.sofaId, choice.screenId);
    if (seat) row.choices.push(seat);
    for (const who of ['alex', 'mia'] as const) {
      row.choices.push({
        label: t('home.residents.' + who),
        ...portraits[who],
        onPress: () => assign({ person: who, room, targetId, ...choice }),
      });
    }
  }
  // Keep the cat's original callback, including travel and the selected instance.
  const separate: RoomItemMenuAction[] = [];
  for (const item of itemActions) {
    const { catCommand, actor, disabled, onPress } = item;
    const action = catCommand && matchingTasks[catCommand]?.find((task) => options.actions.includes(task));
    if (person || !actor || !action) {
      separate.push(item);
      continue;
    }
    const row = group(action, icons[action]);
    if (catCommand === 'showerWash') row.label = item.label;
    row.choices.push({ ...actor, disabled, onPress });
  }
  for (const action of options.actions) {
    if (person) {
      // Direct resident taps already identify the performer.
      actions.push({
        section: 'residents',
        label: t('home.residents.' + action),
        icon: icons[action],
        onPress: () => assign({ person, action, room, targetId }),
      });
      continue;
    }
    for (const who of ['alex', 'mia'] as const) {
      group(action, icons[action]).choices.push({
        label: t('home.residents.' + who),
        ...portraits[who],
        onPress: () => assign({ person: who, action, room, targetId }),
      });
    }
  }
  return { label: person && t('home.residents.' + person), actions: [...separate, ...actions] };
}

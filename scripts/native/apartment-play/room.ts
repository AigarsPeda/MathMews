import { planTrail, type Stop } from '@/scripts/native/apartment-play/trail-route';
import { getDecorationDefaultPlacementScale } from '@/constants/decoration-variants';
import { roomCatSize } from '@/constants/room-scale';
import { getRoomCommands } from '@/constants/room-commands';
import type { PetProfile, RoomLayerItem } from '@/types/game';
import { createDefaultGameSave } from '@/utils/game-storage';
import { applyRoomObjectEdits } from '@/utils/room-edit';
import { createRoomPlacementResolver } from '@/utils/room-item-placement';
import { buildNativeRoomWorld, NATIVE_MODEL_CATALOG, findSofaBallPlay } from '@/utils/native-room-world';
import { createPackLayout, PACK_FRAME, suggestedRoom } from '@/utils/room-pack';
import type { RoomPackId } from '@/constants/store-packs';
import { normalizeRoomLayerOrder } from '@/utils/room-layer-order';
import { buildRoomActivity, type RoomActivityOptions } from '@/utils/room-activities';

// Each test room has its own temporary layout. There are no wallet,
// ownership, clock or cloud-save callbacks anywhere in the trail editor.
export type PlayRoom = 'shelfRun' | 'pranks' | 'onChair' | 'underChair' | 'underTable' | 'welcome' | RoomPackId;
export function playRoom(id: PlayRoom): PetProfile {
  const { pet } = createDefaultGameSave();
  if (id === 'shelfRun') return {
    // Dark wood and teal make the paws and the arc between the boards
    // readable at phone scale, without changing the player's apartment.
    ...pet, roomId:'room36', wallId:undefined, floorId:undefined,
    homeRooms: {}, roomPetOffset: { x: -0.206307468, y: 0.383833763 }, roomLayerOrder: undefined,
    bedId: undefined, placedToys: [], placedDecorations: [
      { instanceId:'run-tunnel', decorationId:'chairShell', scale:1.4, offset:{ x: -0.017168368, y: 0.310776059 } },
      { instanceId:'run-table', decorationId:'livingLowTable', scale:1.2, offset:{ x: 0.413419676, y: 0.187057701 } },
      { instanceId:'run-bookcase', decorationId:'shelfWood', scale:1.35, offset:{ x: 0.674501196, y: -0.041113328 } },
      { instanceId:'run-ledge', decorationId:'kitchenModernShelfSage', scale:1.4, offset:{ x: 0.430443067, y: -0.287808181 } },
      { instanceId:'run-finish', wallFlipped:true, decorationId:'kitchenModernShelfSage', scale:1.4, offset:{ x: -0.453249587, y: -0.331503025 } },
      // Loose props sit 2 mm above their supports. Leave the right edges
      // clear for a paw to push the vase and the four books into open space.
      { instanceId:'run-vase', decorationId:'japaneseVase', scale:.8, offset:{ x: .352519103, y: .096401993 },
        support:{ parentId:'run-table', heading:0, position:[.28, .477470, .24] } },
      { instanceId:'run-books', decorationId:'booksPile', scale:.4, offset:{ x: .574124988, y: -.161719972 },
        support:{ parentId:'run-bookcase', heading:0, position:[.39, 2.071843, .02] } },
    ],
  };
  if (id === 'onChair' || id === 'underChair' || id === 'underTable') {
    // Use the store's actual seat for jumping and the furnished nursery's
    // taller variant for crawling. Clearance is still tested by the planner.
    const decorationId = id === 'underTable' ? 'kitchenDiningTable' : 'chairShell';
    const scale = id === 'underChair'
      ? createPackLayout('suitePoppyKids', PACK_FRAME, suggestedRoom('suitePoppyKids'))
        .placedDecorations?.find(item => item.decorationId === decorationId)?.scale
      : getDecorationDefaultPlacementScale(decorationId);
    return {
      ...pet, homeRooms: {}, roomPetOffset: { x: -.31, y: .39 }, roomLayerOrder: undefined,
      bedId: undefined, placedToys: [], placedDecorations: [
        { instanceId: id === 'onChair' ? 'seat-demo' : 'passage-demo', decorationId, scale,
          // Start with a side approach along the open edge of the seat.
          rotationDegrees: id === 'onChair' ? 285 : 0, offset: { x: 0, y: .06 } },
      ],
    };
  }
  if (id === 'pranks') return {
    ...pet, roomId:'room36', wallId:undefined, floorId:undefined,
    homeRooms: {}, roomPetOffset: { x: -.31, y: .39 }, roomLayerOrder: undefined,
    bedId: undefined, placedToys: [], placedDecorations: [
      { instanceId: 'prank-plant', decorationId: 'plantSmall', scale: 1.1, offset: { x: .79, y: .11 } },
      { instanceId: 'demo-shelf', decorationId: 'shelfWood', offset: { x: -.39, y: -.075 }, scale: 1.28 },
      { instanceId: 'play-table', decorationId: 'livingLowTable', offset: { x: .32, y: .145 }, scale: 1.4 },
      { instanceId: 'books', decorationId: 'booksPile', scale: .4, offset: { x: -.35, y: -.20 },
        support: { parentId: 'demo-shelf', heading: 0, position: [.21, 2.070831, 0] } },
      { instanceId: 'vase', decorationId: 'japaneseVase', scale: .63, offset: { x: .24, y: .02 },
        support: { parentId: 'play-table', heading: 0, position: [-.07, .462018, .04] } },
    ],
  };
  if (id !== 'welcome') {
    const room = suggestedRoom(id);
    return { ...pet, ...createPackLayout(id, PACK_FRAME, room), homeRoomId: room, homeRooms: {} };
  }
  return { ...pet, roomLayerOrder: undefined, homeRooms: {} };
}

export function playOptions(pet: PetProfile) {
  const toys = pet.placedToys ?? [];
  const room = {
    ...PACK_FRAME, petSize: roomCatSize(PACK_FRAME.width),
    homeRoomId: pet.homeRoomId, homeOffset: pet.roomPetOffset ?? { x: 0, y: .12 },
    bedId: pet.bedId, bedOffset: pet.roomBedOffset, bedScale: pet.bedScale,
    bedFlipped: pet.bedFlipped, bedRotationDegrees: pet.bedRotationDegrees, bedColor: pet.bedColor,
    decorations: pet.placedDecorations ?? [], toys, layerOrder: pet.roomLayerOrder,
    ownedToyIds: toys.map(toy => toy.toyId), hungry: false, asleep: false, nativeStepCompletion: true,
  } satisfies RoomActivityOptions & Parameters<typeof buildNativeRoomWorld>[0];
  return { ...room, nativeWorld: buildNativeRoomWorld(room) };
}

export function itemId(item: RoomLayerItem) {
  return item.kind === 'bed' ? 'bed' : item.instanceId;
}
export type { Stop };

// The picker is memoized by layout. Check each whole trip from home once
// here, then replan from the previous landing when stops are chained.
export function stopsFor(pet: PetProfile): Stop[] {
  const room = playOptions(pet);
  return normalizeRoomLayerOrder(pet).flatMap(item => {
    const commands = getRoomCommands(item, pet.bedId);
    const action = commands.find(c => c.kind === 'scratchPost')
      ?? commands.find(c => ['sofaSit', 'chairNap', 'islandSit', 'toyPlay', 'plantPlay',
      'windowWatch', 'bedSleep', 'bowlEat'].includes(c.kind));
    if (!action) return [];
    const stop = { id: itemId(item), kind: action.kind, item };
    return planTrail(room, [stop]).blocked === undefined ? [stop] : [];
  });
}

// Test the roll as well as the attachment. A legal seat position can still
// leave no room for a swat or for the ball to roll off the front.
export function ballOnSofa(pet: PetProfile, onlyBall?: string) {
  const current = playOptions(pet);
  const { nativeWorld } = current;
  const balls = nativeWorld.objects.filter(o => (!onlyBall || o.instanceId === onlyBall) && /^toy-(orange|blue|pink)Ball$/.test(o.modelId));
  // Keep the child's own arrangement when a swat can be played there.
  for (const ball of balls) {
    if (ball.supportId && findSofaBallPlay(ball, nativeWorld)
      && createRoomPlacementResolver(nativeWorld, [ball.instanceId]).canPlace(ball)
      && buildRoomActivity(current, 0, 'toyPlay', ball.instanceId)?.steps.some(step => step.sofaBallRoll))
      return { pet, id: ball.instanceId };
  }
  for (const ball of balls) {
    for (const seat of nativeWorld.objects.filter(o => o.seat)) {
      for (const top of NATIVE_MODEL_CATALOG[seat.modelId].supportSurfaces ?? []) {
        for (const ratio of [.5, .25, .75]) {
          const position: [number, number, number] = [
            top.min[0] + ratio * (top.max[0] - top.min[0]),
            top.max[1] + (.002 - NATIVE_MODEL_CATALOG[ball.modelId].min[1] * ball.scale) / seat.scale,
            (top.min[2] + top.max[2]) / 2,
          ];
          const toy = pet.placedToys!.find(t => t.instanceId === ball.instanceId)!;
          const placed = applyRoomObjectEdits(pet, [{ instanceId: toy.instanceId, offset: toy.offset,
            support: { parentId: seat.instanceId, heading: 0, position } }]);
          const options = playOptions(placed), world = options.nativeWorld;
          const target = world.objects.find(o => o.instanceId === ball.instanceId)!;
          if (!findSofaBallPlay(target, world) || !createRoomPlacementResolver(world, [ball.instanceId]).canPlace(target)) continue;
          if (buildRoomActivity(options, 0, 'toyPlay', ball.instanceId)?.steps.some(step => step.sofaBallRoll))
            return { pet: placed, id: ball.instanceId };
        }
      }
    }
  }
}

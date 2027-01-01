import type { FallenProp } from '@/types/game';
import type { CleanupJob } from '@/utils/household-cleanup';
import { isPlaything, television } from '@/utils/household-tasks';
import { drawingPage, type PencilMark } from '@/utils/household-drawing';
import { NativePageDrawing } from './NativePageDrawing';
import { householdFloor, pickupArea } from '@/utils/household';
import type { LeafFall } from '@/utils/household-attention';
import { bedCoverScale, type Appliance } from '@/utils/household-props';
import { TRAIL_CAMERA_WALLS, TRAIL_WALL_SCALE, apartmentGeometry, apartmentMotion, apartmentFrameAt, trailCameraAt, trailCameraLift, type TrailCamera, type TrailCameraPhase, type ArrivalFrame, type journeyFrame, translated, type ApartmentObjects, type ApartmentTarget } from '@/utils/apartment-world';
import { PLAN_ROOMS, type ApartmentFloor } from '@/constants/apartment-layout';
import { cutawayForWall, wallProgressAt, mountedScale } from '@/utils/apartment-walls';
import { CutawayContext, PartitionScaleContext, foregroundMotion, useApartmentWalls, useCutaways, type WallMotion } from './use-apartment-walls';
import { isRockingChair } from '@/constants/sofa-decorations';
import { buildRugSurfaces, rollingToyPosition } from '@/utils/native-ground-support';
import { cushionNames, seatIndex, shadeSwing, STILL_SHADE, type SeatPressure } from '@/utils/native-soft-contact';
import { sofaBallPosition, SOFA_BALL_ROLL_SECONDS, type SofaBallRoll } from '@/utils/sofa-ball-roll';
import { NativeRoomColliders } from '@/components/pet/native/NativeRoomColliders';
import { recordRoomDragFrame } from '@/utils/room-drag-latency';
import { stepRoomSlides, type RoomSlide } from '@/utils/room-drag-slides';
import { IDLE_ROOM_DRAG, roomDragPreview, type RoomDragBase, type RoomDragMotion, type RoomDragPreview } from '@/utils/room-drag-motion';
import { useSharedValue as useUISharedValue, type SharedValue } from 'react-native-reanimated';
import { advanceTrailProp, cleanupTrailProp, reachableFalls, restoredFall, trailBookPose, trailKnockPose, withSavedFalls, type TrailKnockFrame, type TrailKnockPlan, type TrailKnockState } from '@/utils/native-trail-knock';
import { pawContactImpulse, type PawObjectTarget } from '@/utils/native-paw-contact';
import type { CatCommandAttention } from '@/utils/native-cat-expression';
import type { CatTravelMotion } from '@/utils/native-cat-locomotion';
import { catReservedLanding, residentsAt, trailDeparture } from '@/utils/native-cat-traffic';
import { itemInteraction } from '@/constants/item-interactions';
import { cullFurniture, fineDetail, fridgeContents, storageContents, type FurnitureDraw, type FurnitureCull } from '@/utils/native-furniture-detail';
import { NativeItemInteraction } from './NativeItemInteraction';
import { NativeHousehold } from './NativeHousehold';
import { NativeFireplace } from './NativeFireplace';
import { CAT_ANIMATION_CLIPS } from '@/constants/cat-animation-clips';
import { apartmentFrame, APARTMENT_ZOOM, type CareView } from '@/utils/room-camera';
import { advanceInkFrame, advanceInkPan, approachCameraPitch, apartmentGroundY, cameraLift, configureRoomCamera, effectBounds, followTurnYaw, needsFurnitureCull, showCatFur, sideViewClearance, sideViewObstacles, stepInkCamera, trackSideTilt, trailLoopAngle, trailSideBase, zoomApartmentFrame, type ApartmentLens, type RoomProjection, type RoomViewport } from '@/utils/native-room-camera';
import { registerRoomModelWarmup } from '@/utils/native-model-warmup';
import type { HomeRoomId } from '@/constants/home-rooms';
import { OpenFloor, useApartmentFloor } from './use-apartment-floor';
import { prepareModel, clearPreparedModels } from 'react-native-filament';
import { useFilamentSharedValue } from '@/hooks/use-filament-shared-value';
import { advanceSpotlightAim, type SpotlightAim } from '@/utils/native-spotlight-aim';
import { NativeFridge } from './NativeFridge';
import { NativeCurtain } from './NativeCurtain';
import { apartmentPreview, nativeRoomPoseMatches, nativeRoomPreview, type ApartmentEditor } from '@/utils/native-room-preview';
import { NativeLightning } from './NativeLightning';
import type { CurtainProgress } from '@/utils/native-curtains';
/* Native worklet shared values synchronize the drawing thread with React. */
/* eslint-disable react-hooks/immutability */
import { advanceRockingChair, STILL_ROCKING_MOTION, type RockingMotion } from '@/utils/native-rocking-chair';
import { advanceBathroomMotion, bathWaterDetailPose, STILL_BATHROOM_MOTION } from '@/utils/native-bathroom';
import { NativeAirflow } from "./NativeAirflow";
import { NativeFoodSpill } from "./NativeFoodSpill";
import { isCatFeederDecorationId, isFoodBowlDecorationId } from "@/constants/cat-supplies-decorations";
import { isFridgeDecorationId, isPoweredDecorationId, isAirConditionerDecorationId, isCurtainDecorationId, isLampDecorationId, isWallSpotlightDecorationId } from "@/constants/decoration-motion";
import { NativeLampLight } from './NativeLampLight';
import { NativeSpotlightHead } from './NativeSpotlightHead';
import { NativeLampGlow } from './NativeLampGlow';
import { NativeContactShadows } from './NativeContactShadows';
import { useModelShadows } from './use-model-shadows';
import { shadowCastingLocalLightIds } from '@/utils/native-shadows';
import { NativeWorldLighting } from './NativeWorldLighting';
import { NativeWindowPane } from './NativeWindowPane';
import type { FeatherTouch } from '@/utils/guided-feather';
import { NativeGuidedFeather } from '@/components/pet/native/NativeGuidedFeather';
import { useFurnitureColor } from './use-furniture-color';
import { NativeWallWeather } from './NativeWallWeather';
import type { SkidContact } from '@/utils/native-cat-skid';
import { NativeSkidDust } from './NativeSkidDust';
import { NativeWindowWeather } from './NativeWindowWeather';
import { isWindowLightSource } from '@/utils/native-window-light';
import { worldClockHandAngles, worldDaylight, type WorldClock } from '@/utils/world-clock';
import { useWorldClockNow } from '@/hooks/use-world-clock-now';
import { useStartupVisualReady } from "@/contexts/StartupVisualContext";
import { useAnimationActivity } from "@/hooks/use-animation-activity";
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { DefaultLight, FilamentScene, FilamentView, RenderCallbackContext, useAnimator, useBoxShape, useFilamentContext, useModel, useRigidBody, useWorkletEffect, useSphereShape, useStaticPlaneShape, useWorld, type DiscreteDynamicWorld, type FilamentAsset, type Float3, type Mat4 } from 'react-native-filament';
import { useSharedValue, Worklets, type ISharedValue } from 'react-native-worklets-core';
import type { CatPetting } from '@/utils/cat-petting';
import { NativeCatActor, useCatModel } from './NativeCatActor';
import { movingLeafEdge, LEAF_EDGE_RADIUS, advancePlantLeaf, attachedPlantLeaf, detachPlantLeaf, LEAF_REGROW_DELAY, type PlantLeafState } from '@/utils/native-plant-play';
import { airflowStrength, roomAirflowSources, type AirflowSource } from '@/utils/native-airflow';
import { advanceHangingToy, containHangingToySwing, HANGING_TOY_PAD_RADIUS, hangingToyContact } from '@/utils/native-hanging-toy';
import { NATIVE_MODEL_SOURCES } from '@/constants/native-model-sources';
import { FLOOR_Y, projectWorld, nativeBodyRotation, roomToyRadius, NATIVE_MODEL_CATALOG, type NativeRoomWorld, type NativeRoomObject, type NativeTravel, type Vec3 } from '@/utils/native-room-world';
import { GameColors } from '@/constants/game';
import { RecoveryBoundary } from '@/components/recovery/RecoveryBoundary';
import { SceneLoadGuard } from '@/components/recovery/SceneLoadGuard';
import { enableSimpleGraphicsForSession } from '@/lib/graphics-mode';
import type { PetPlaybackState } from '@/pet-display/types';
export type NativeRoomPicker = { target?: (x: number, y: number) => Promise<ApartmentTarget | undefined>; pick: (x: number, y: number) => Promise<string | undefined> };
export type InkPan = ApartmentLens & { step: number };
type Props = {
  fallenProps?: FallenProp[];
  saveFall?: (id: string, placement?: FallenProp) => void;
  cleanup?: ISharedValue<CleanupJob[]>;
  trailCamera?: boolean;
  trailRun?: number;
  trailActorEpoch?: number;
  initialCatHeading?: number;
  previewHeading?: number;
  stopTrail?: boolean;
  trailAnchor?: Vec3;
  trailKnock?: ReadonlyMap<string, TrailKnockPlan>;
  preparedKnock?: ReadonlyMap<string, TrailKnockPlan>;
  inkLens?: ApartmentLens;
  inkPan?: ISharedValue<InkPan | undefined>;
  /** Last submitted camera step and the interval between accepted frames. */
  onInkPan?: (step: number, seconds: number) => void;
  onInkView?: (view: string | undefined) => void;
  onTrailHit?: (id: string, state: TrailKnockState) => void;
  householdControls?: React.ComponentProps<typeof NativeHousehold>['controls'];
  onHouseholdLine?: React.ComponentProps<typeof NativeHousehold>['onLine'];
  invitations?: React.ComponentProps<typeof NativeHousehold>['invitations'];
  onLoadStage?: (stage: number) => void;
  apartmentObjects?: ApartmentObjects;
  apartmentFocus?: HomeRoomId;
  apartmentEditor?: ApartmentEditor;
  followCat?: boolean;
  journey?: Parameters<typeof journeyFrame>[0];
  surroundings?: (onReady: () => void, onProgress: (count: number) => void) => React.ReactNode;
  apartmentArea?: ApartmentFloor;
  careView?: SharedValue<CareView>;
  manualScale?: SharedValue<number>;
  petting?: CatPetting;
  featherTouch?: ISharedValue<FeatherTouch | undefined>;
  entryId?: number;
  homeRoomId?: HomeRoomId;
  pickerRef?: RefObject<NativeRoomPicker | undefined>;
  spotlightAim?: ISharedValue<SpotlightAim | undefined>;
  editingObject?: ISharedValue<NativeRoomObject | undefined>;
  previewReset?: ISharedValue<number>;
  dragMotion?: SharedValue<RoomDragMotion>;
  dragBase?: SharedValue<RoomDragBase | undefined>;
  overheadLight?: boolean;
  worldClock?: WorldClock;
  world: NativeRoomWorld;
  catPresent?: boolean;
  roomId?: string;
  floorId?: string;
  skinId?: string;
  playback: PetPlaybackState;
  travel?: NativeTravel;
  readTrail?: () => NativeTravel;
  activityKey?: string;
  commandAttention?: CatCommandAttention;
  hungry?: boolean;
  playingId?: string;
  playContact?: boolean;
  paused?: boolean;
  transitioning?: boolean;
  editing?: boolean;
  initialCatPosition?: Vec3;
  onSceneReady?: () => void;
  onReleaseBall?: (key: string, roll: SofaBallRoll) => boolean;
  onObjectPosition?: (id: string, point: {
    x: number;
    y: number;
  }, center?: Vec3, settled?: boolean) => void;
  onPosition?: (point: {
    height?: number;
    x: number;
    y: number;
    headX?: number;
    headY?: number;
  }) => void;
  onTrailJoin?: (key: string) => void;
  onContactPosition?: (position: Vec3, elapsed?: number, activityKey?: string, catchPhase?: number) => void;
  onRoomStepComplete?: (key: string, position: Vec3, motion?: CatTravelMotion, toy?: PawObjectTarget) => void;
  onAnimationComplete?: () => void;
  onStepComplete?: (index: number) => void;
};
function RoomModel({ id, onReady, area, motion }: { motion?: WallMotion; id: string; area?: ApartmentFloor; onReady?: () => void }) {
  const model = useModel(NATIVE_MODEL_SOURCES[id] ?? NATIVE_MODEL_SOURCES.room1);
  useApartmentWalls(model.state === 'loaded' ? model.asset : undefined, motion);
  useApartmentFloor(model.state === 'loaded' ? model.asset : undefined, area);
  useModelShadows(model.state === 'loaded' ? model.asset : undefined);
  useEffect(() => { if (model.state === 'loaded') onReady?.(); }, [model.state, onReady]);
  return area?.social && model.state === 'loaded' ? <OpenFloor area={area} asset={model.asset}/> : null;
}
// The floor slab is the only mesh whose finish differs below the skirting.
// Keep the original one-asset path for matching sets.
function MixedRoom({ wallId, floorId, onReady, area, motion }: { motion?: WallMotion; area?: ApartmentFloor; wallId: string; floorId: string; onReady: () => void }) {
  const { scene } = useFilamentContext();
  const wallModel = useModel(NATIVE_MODEL_SOURCES[wallId], { addToScene: false });
  const floorModel = useModel(NATIVE_MODEL_SOURCES[floorId], { addToScene: false });
  const walls = wallModel.state === 'loaded' ? wallModel.asset : undefined;
  const floor = floorModel.state === 'loaded' ? floorModel.asset : undefined;
  useApartmentWalls(walls, motion);
  useApartmentFloor(floor, area);
  useModelShadows(walls);
  useModelShadows(floor);
  useWorkletEffect(() => {
    'worklet';
    if (!walls?.isValid || !floor?.isValid) return;
    const oldSlab = walls.getFirstEntityByName('Cream floor');
    const newSlab = floor.getFirstEntityByName('Cream floor');
    if (!oldSlab || !newSlab) return;
    const parts = walls.getRenderableEntities().filter(part => part.id !== oldSlab.id);
    parts.push(newSlab);
    scene.addEntities(parts);
    return () => { 'worklet'; scene.removeEntities(parts); };
  });
  useEffect(() => { if (walls && floor) onReady(); }, [walls, floor, onReady]);
  return area?.social ? <OpenFloor area={area} asset={floor}/> : null;
}
// The final eighth of the authored bowl clip resets the portion for reuse.
const [mealFrames, mealRate] = CAT_ANIMATION_CLIPS.eating;
const bowlBeforeRefill = .875 * mealFrames / mealRate;

const NO_RUGS: ReturnType<typeof buildRugSurfaces> = [];
const NO_AIRFLOW: AirflowSource[] = [];
const NO_WINDOWS: NativeRoomObject[] = [];

// Worklets updates the outer proxy in place. Publish a new nested snapshot so
// a frame always reads the revision and the matching list together.
type FurnitureSnapshot = { revision: number; items: FurnitureDraw[] };
type FurnitureList = ISharedValue<{ current: FurnitureSnapshot }>;

// Only the DEV tunnel chair fades. Keep its legs more visible
// as landmarks and fade the shell back in as the cat clears the seat.
function TrailChairVisibility({ asset, center, cat }: {
  asset: FilamentAsset; center: Vec3; cat: ISharedValue<Vec3>;
}) {
  const {renderableManager}=useFilamentContext();
  const {shell,previous}=useMemo(()=>({
    previous:Worklets.createSharedValue(-1),
    shell:['Seat','Backrest','Beech leg','Beech leg.001','Beech leg.002','Beech leg.003'].flatMap(name=>{
      const part=asset.getFirstEntityByName(name);
      if(!part)return [];
      return (name==='Seat' && renderableManager.getPrimitiveCount(part)>1 ? [.76,.39] : [name.startsWith('Beech') ? .36 : .70]).map((amount,index)=>{
        const material=renderableManager.getMaterialInstanceAt(part,index);
        return {material,color:material.getFloat4Parameter('baseColorFactor'),amount};
      });
    }),
  }),[asset,renderableManager]);
  const update=useCallback(()=>{
    'worklet';
    const p=cat.value;
    const distance=Math.hypot(p[0]-center[0],p[2]-center[2]);
    const t=Math.max(0,Math.min(1,Math.max((distance-.44)/.36,(p[1]-center[1]-.12)/.28)));
    if(t===previous.value || !asset.isValid)return;
    previous.value=t;
    const fade=1-t*t*(3-2*t);
    for(const {material,color,amount} of shell)
      material.setFloat4Parameter('baseColorFactor',[color[0],color[1],color[2],color[3]*(1-amount*fade)]);
  },[asset,cat,center,previous,shell]);
  RenderCallbackContext.useRenderCallback(update,[update],true);
  return null;
}

function fallenTransform(base: Mat4, plan: TrailKnockPlan, fall: NonNullable<TrailKnockState['fall']>) {
  'worklet';
  const pose = trailKnockPose(plan, fall);
  const [x, y, z] = plan.center;
  let transform = base.translate([-x, -y, -z]).rotate(pose.angle, pose.axis);
  if (fall.turn) transform = transform.rotate(fall.turn, [0, 1, 0]);
  return transform.translate(pose.position);
}

const RoomObject = memo(function RoomObject({ savedFall, saveFall, cleanup, knockRun, knockPlan, armed, onTrailHit, furniture, apartment, appliances, offset, object, readyKey, wallRise, rugs, support, castFireShadows, watchTarget, mealClock, careFocus, curtainProgress, lightning, windows, viewport, world, worldClock, editingObject, previewReset, spotlightPose, catPosition, pressure, rockingMotion, hangingBall, floorToy, plantLeaf, leafFall, trailContacts, knockFrame, lampLanes, pawPositions, playingId, playContact, catPresent, active, lightingActive, reduceMotion, roomWidth, catRadius, onPosition, onReleaseBall, travel, activityKey, airflow, onReady, registerPickEntities }: {
  savedFall?: FallenProp;
  saveFall?: Props['saveFall'];
  cleanup?: ISharedValue<CleanupJob[]>;
  knockRun?: number;
  knockPlan?: TrailKnockPlan;
  armed: boolean;
  onTrailHit?: Props['onTrailHit'];
  apartment: boolean;
  appliances: ISharedValue<Appliance | undefined>;
  readyKey?: string;
  furniture?: FurnitureList;
  registerPickEntities?: (id: string, entities: { id: number }[]) => () => void;
  lightning: ISharedValue<number>;
  spotlightPose?: ISharedValue<SpotlightAim | undefined>;
  editingObject?: ISharedValue<NativeRoomObject | undefined>;
  previewReset?: ISharedValue<number>;
  worldClock?: WorldClock;
  curtainProgress: ISharedValue<CurtainProgress>;
  windows: NativeRoomObject[];
  viewport?: ISharedValue<RoomViewport>;
  object: NativeRoomObject;
  wallRise?: ISharedValue<number>;
  rugs: ReturnType<typeof buildRugSurfaces>;
  support?: NativeRoomObject;
  castFireShadows: boolean;
  watchTarget?: ISharedValue<Vec3 | undefined>;
  careFocus?: ISharedValue<CareView>;
  mealClock?: ISharedValue<{ name: string; time: number }>;
  onReady?: (key: string) => void;
  offset?: Vec3;
  world: DiscreteDynamicWorld;
  catPosition: ISharedValue<Vec3>;
  pressure: ISharedValue<SeatPressure | undefined>;
  rockingMotion: ISharedValue<RockingMotion>;
  hangingBall: ISharedValue<Vec3>;
  floorToy?: ISharedValue<PawObjectTarget | undefined>;
  plantLeaf: ISharedValue<Vec3 | undefined>;
  leafFall: ISharedValue<LeafFall | undefined>;
  pawPositions: ISharedValue<Vec3[]>;
  trailContacts: ISharedValue<Vec3[]>;
  knockFrame: ISharedValue<TrailKnockFrame | undefined>;
  lampLanes?: ISharedValue<Vec3[]>;
  playingId?: string;
  playContact?: boolean;
  active: ISharedValue<boolean>;
  lightingActive: boolean;
  reduceMotion: boolean;
  catPresent: boolean;
  airflow: AirflowSource[];
  travel?: NativeTravel;
  activityKey?: string;
  roomWidth: number;
  catRadius: number;
  onReleaseBall?: Props['onReleaseBall'];
  onPosition?: (id: string, point: {
    x: number;
    y: number;
  }, center?: Vec3, settled?: boolean) => void;
}) {
  'use no memo';
  const { transformManager, renderableManager, scene, nameComponentManager } = useFilamentContext();
  const modelMetadata = NATIVE_MODEL_CATALOG[object.modelId];
  // Pass only the render inputs across runtimes, keeping model geometry on the JS side.
  const sprayHeight = modelMetadata.bathroom?.sprayHeight ?? 0;
  const centerOffset = useMemo(() => modelMetadata.min.map((v, i) =>
    -(v + modelMetadata.max[i]) / 2) as Float3, [modelMetadata]);
  const tunnelChair=__DEV__ && object.instanceId==='run-tunnel' && object.modelId==='chairShell';
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- keep this Metro asset behind the DEV gate
  const model = useModel(tunnelChair ? require('@/scripts/native/apartment-play/trail-chair.glb') :
    NATIVE_MODEL_SOURCES[object.modelId], { shouldReleaseSourceData: false });
  useEffect(() => {
    if (model.state === 'loaded') onReady?.(readyKey ?? `${object.instanceId}:${object.modelId}`);
  }, [model.state, object.instanceId, object.modelId, onReady, readyKey]);
  const entity = model.state === 'loaded' ? model.rootEntity : undefined;
  const asset = model.state === 'loaded' ? model.asset : undefined;
  useModelShadows(asset, apartment ? 'furniture' : 'full');
  // Model loading, picking and physics stay independent of draw visibility.
  // Register after useModel adds the asset. A hidden model must rejoin the
  // scene before its first edit, even if the camera hasn't moved.
  const drawn = useMemo(() => asset && furniture && Worklets.createSharedValue(true), [asset, furniture]);
  const detail = useMemo(() => {
    if (!asset || !drawn || object.movable || !nameComponentManager) return;
    const fridge = isFridgeDecorationId(object.modelId);
    const cabinet = modelMetadata.interactionParts?.some(part => part.mode === 'open');
    const hasTrim = /^(plant|bedroomRug|livingShelving|shelfWood|kidsCottageBed)/.test(object.modelId);
    if (!fridge && !cabinet && !hasTrim) return;
    const inside = [], fine = [];
    for (const entity of asset.getRenderableEntities()) {
      const name = nameComponentManager.getEntityName(entity) ?? '';
      if (fridge ? fridgeContents(name) : cabinet && storageContents(name)) inside.push(entity);
      else if (hasTrim && fineDetail(name)) fine.push(entity);
    }
    if (!inside.length && !fine.length) return;
    return { fine, inside, visible: drawn, open: Worklets.createSharedValue(false), hidden: Worklets.createSharedValue(0) };
  }, [asset, drawn, modelMetadata, nameComponentManager, object.modelId, object.movable]);
  // Changing the cat's home room changes local IDs, not the shape or position
  // of static furniture. Keep the existing render registration on handoff.
  const [minX, minY, minZ] = object.min, [maxX, maxY, maxZ] = object.max;
  const bounds = useMemo(() => furniture && !savedFall && !object.movable && !editingObject
    ? effectBounds({ min: [minX, minY, minZ], max: [maxX, maxY, maxZ] }) : undefined,
  [furniture, savedFall, object.movable, editingObject, minX, minY, minZ, maxX, maxY, maxZ]);
  useWorkletEffect(() => {
    'worklet';
    if (!asset?.isValid || !drawn || !furniture) return;
    if (!bounds) {
      if (!drawn.value) {
        scene.addAssetEntities(asset);
        drawn.value = true;
      }
      return;
    }
    // A previous position's asynchronous cleanup must not unregister
    // a newer placement of the very same native entity.
    const snapshot = furniture.value.current;
    const id = snapshot.revision + 1;
    furniture.value = { current: { revision: id, items: [...snapshot.items, { id, asset, bounds, visible: drawn, detail }] } };
    return () => {
      'worklet';
      const { revision, items } = furniture.value.current;
      furniture.value = { current: { revision: revision + 1, items: items.filter(item => item.id !== id) } };
    };
  });
  useFurnitureColor(asset, object.modelId, object.furnitureColor);
  useEffect(() => asset ? registerPickEntities?.(object.instanceId, asset.getRenderableEntities()) : undefined,
    [asset, object.instanceId, registerPickEntities]);
  const clockHands = useMemo(() => {
    if (!asset || object.modelId !== 'officeClockAni') return [];
    return ['Hour hand', 'Minute hand'].flatMap(name => {
      const entity = asset.getFirstEntityByName(name);
      return entity ? [{ entity, name, transform: transformManager.getTransform(entity) }] : [];
    });
  }, [asset, object.modelId, transformManager]);
  const hanging = useMemo(() => {
    if (!asset) return undefined;
    const pivot = asset.getFirstEntityByName('Hanging toy pivot');
    const ball = asset.getFirstEntityByName('Dangling toy');
    return pivot && ball ? { entity: pivot, ball, transform: transformManager.getTransform(pivot) } : undefined;
  }, [asset, transformManager]);
  const bedCover = useMemo(() => {
    const entity = asset?.getFirstEntityByName('Bed cover lift');
    return entity ? { entity, transform: transformManager.getTransform(entity) } : undefined;
  }, [asset, transformManager]);
  const softParts = useMemo(() => {
    if (!asset) return [];
    const names = object.modelId === 'lampFloorArc' ? ['Arc lamp shade', 'Warm bulb', 'Warm shade interior'] : cushionNames(object.modelId);
    return names.flatMap((name, index) => {
      const entity = asset.getFirstEntityByName(name);
      return entity ? [{ entity, index, transform: transformManager.getTransform(entity) }] : [];
    });
  }, [asset, object.modelId, transformManager]);
  const shade = useSharedValue(STILL_SHADE);
  const coverScale = useSharedValue(1);
  const bathroomKind = object.bathroom?.kind;
  const bathroomParts = useMemo(() => {
    if (!asset || !bathroomKind) return [];
    const names = ['Toilet lid hinge', ...Array.from({ length: 8 }, (_, i) => `Bathroom water drop ${i + 1}`),
      ...Array.from({ length: 3 }, (_, i) => `Bathroom wash ripple ${i + 1}`),
      ...Array.from({ length: 4 }, (_, i) => `Bath water glint ${i + 1}`)];
    return names.flatMap(name => {
      const entity = asset.getFirstEntityByName(name);
      const surfaceDetail = name.startsWith('Bath water glint') || name.startsWith('Bathroom wash ripple');
      return entity ? [{ entity, name, transform: transformManager.getTransform(entity),
        material: surfaceDetail ? renderableManager.getMaterialInstanceAt(entity, 0) : undefined }] : [];
    });
  }, [asset, bathroomKind, renderableManager, transformManager]);
  const bathroomMotion = useSharedValue(STILL_BATHROOM_MOTION);
  const leaves = useMemo(() => {
    if (!asset) return [];
    return (NATIVE_MODEL_CATALOG[object.modelId].leaves ?? []).flatMap(meta => {
      const entity = asset.getFirstEntityByName(meta.node), contact = asset.getFirstEntityByName(meta.contact);
      return entity && contact ? [{ entity, contact, transform: transformManager.getTransform(entity) }] : [];
    });
  }, [asset, object.modelId, transformManager]);
  const leafStates = useSharedValue<PlantLeafState[]>([]);
  const leafBends = useSharedValue<number[]>([]);
  const leavesMoving = useSharedValue(false);
  const leafCooldown = useSharedValue(0);
  const leafTouch = useSharedValue<{ index: number; age: number } | undefined>(undefined);
  const previousLeaves = useSharedValue<{ points: Vec3[]; paws: Vec3[]; edge?: number } | undefined>(undefined);
  useEffect(() => {
    leafStates.value = leaves.map(() => attachedPlantLeaf());
    leafBends.value = leaves.map(() => 0);
    leavesMoving.value = false;
    leafCooldown.value = 0;
    leafTouch.value = undefined;
    previousLeaves.value = undefined;
  }, [leaves, leafStates, leafBends, leavesMoving, leafCooldown, leafTouch, previousLeaves]);
  const previousContact = useSharedValue<{ ball: Vec3; paws: Vec3[] } | undefined>(undefined);
  const swing = useSharedValue({ x: 0, z: 0, vx: 0, vz: 0, touching: false });
  const animator = useAnimator(model.state === 'loaded' ? model.asset : undefined);
  const halfSize = useMemo(() => object.max.map((v, i) => Math.max(.01, (v - object.min[i]) / 2)) as Float3, [object]);
  const center = useMemo(() => object.max.map((v, i) => (v + object.min[i]) / 2) as Float3, [object]);
  const radius = roomToyRadius(object);
  const box = useBoxShape(...halfSize);
  const sphere = useSphereShape(radius);
  const body = useRigidBody({ id: object.instanceId, mass: object.movable ? .22 : 0,
    shape: object.movable ? sphere : box, origin: center, world: object.movable || (object.collidable ?? object.solid) && !object.collisionBoxes ? world : undefined,
    friction: .5, damping: [.35, .45] });
  const clock = useSharedValue({ time: 0, contact: false, reset: false, report: 0, screenX: Infinity, screenY: Infinity,
    mouseYaw: object.heading, mouseSize: 1, lastPosition: center as Vec3, still: 0, settled: false });
  const callback = useRef(onPosition);
  useEffect(() => { callback.current = onPosition; }, [onPosition]);
  const receive = useCallback((id: string, x: number, y: number, center: Vec3, settled: boolean) => callback.current?.(id, { x, y }, center, settled), []);
  // The registered callback runs later on RN, never while React renders.
  const notify = useMemo(() => Worklets.createRunOnJS(receive), [receive]);
  const release = useRef(onReleaseBall);
  useEffect(() => { release.current = onReleaseBall; }, [onReleaseBall]);
  const flight = useSharedValue<{ roll: SofaBallRoll; time: number } | undefined>(undefined);
  const attemptedSwat = useSharedValue('');
  const commitSwat = useCallback((key: string, roll: SofaBallRoll) => {
    if (release.current?.(key, roll)) flight.value = { roll, time: 0 };
  }, [flight]);
  const sendRelease = useMemo(() => Worklets.createRunOnJS(commitSwat), [commitSwat]);
  const initialTransform = useMemo(() => transformManager.createIdentityMatrix().scaling([object.scale, object.scale, object.scale]).rotate(object.heading, [0, 1, 0]).translate(object.position), [object, transformManager]);
  // Prepare the callback with the static plan when the room loads.
  // Only a boolean crosses the bridge on start. In particular, keep the
  // nested trajectory and book geometry out of per-frame shared proxies.
  const knockEnabled = !!knockPlan;
  // Contrast the trail vase with the pale table and front paws.
  // Use only material instances belonging to this DEV scene.
  const glaze=useMemo(()=>__DEV__ && !apartment && knockEnabled && asset?.isValid && object.modelId==='japaneseVase'
    ? ['Vase belly','Vase lip','Vase neck'].map(name=>{
      const part=asset.getFirstEntityByName(name);
      return part && renderableManager.getMaterialInstanceAt(part,0);
    }) : undefined,[apartment,knockEnabled,asset,object.modelId,renderableManager]);
  const knockActive = useMemo(() => knockEnabled ? Worklets.createSharedValue(false) : undefined, [knockEnabled]);
  // Keep the live value, not a copy of the original save. Moving furniture
  // can disable and re-enable a fall after someone has already tidied it.
  const [restored] = useState(() => knockPlan && savedFall
    ? Worklets.createSharedValue<TrailKnockState | null | undefined>(restoredFall(knockPlan, savedFall)) : undefined);
  const knock = useMemo(() => knockEnabled || knockRun !== undefined
    ? restored ?? Worklets.createSharedValue<TrailKnockState | null | undefined>(undefined) : undefined, [knockEnabled, knockRun, restored]);
  const volumes = useMemo(()=>asset?.isValid && object.modelId==='booksPile'
    ? ['Binding','Binding.001','Binding.002','Binding.003'].map(name=>{
      const node=asset.getFirstEntityByName(name);
      return node && {node,base:transformManager.getTransform(node)};
    }) : undefined,[asset,object.modelId,transformManager]);
  useWorkletEffect(()=>{
    'worklet';
    if(glaze && asset?.isValid)for(let i=0;i<glaze.length;i++)
      glaze[i]?.setFloat4Parameter('baseColorFactor',i===1 ? [.95,.50,.07,1] : [.018,.215,.29,1]);
    if (volumes && asset?.isValid && (!knock?.value?.fall || (!armed && !cleanup)))
      for (const book of volumes) if (book) transformManager.setTransform(book.node,book.base);
  });
  const sendHit = useMemo(() => __DEV__ && onTrailHit ? Worklets.createRunOnJS(onTrailHit) : undefined, [onTrailHit]);
  useWorkletEffect(() => {
    'worklet';
    if (!knockActive || !knock) return;
    knockActive.value = armed;
    if (!armed && (!cleanup || knock.value === null)) knock.value = undefined;
  });
  const previewIdentity = useMemo(() => transformManager.createIdentityMatrix(), [transformManager]);
  const appliedPreview = useSharedValue<number[]>([]);
  const appliedReset = useSharedValue(0);
  const mountedRise = useSharedValue(1);
  useEffect(() => { appliedPreview.value = []; }, [appliedPreview, entity]);
  useWorkletEffect(() => {
    'worklet';
    if (entity) {
      const preview = nativeRoomPreview(editingObject?.value, object.instanceId);
      const reset = previewReset?.value ?? 0;
      if (preview) {
        transformManager.setTransform(entity, previewIdentity.scaling([preview.scale, preview.scale, preview.scale])
          .rotate(preview.heading, [0, 1, 0]).translate(preview.position));
        appliedPreview.value = [preview.scale, preview.heading, ...preview.position];
        appliedReset.value = reset;
      } else if (!editingObject || reset !== appliedReset.value || !appliedPreview.value.length || nativeRoomPoseMatches(object, appliedPreview.value)) {
        const fall = knock?.value?.fall;
        if (!fall) transformManager.setTransform(entity, initialTransform);
        else if (fall.held && knockPlan) transformManager.setTransform(entity, fallenTransform(initialTransform, knockPlan, fall));
        mountedRise.value = 1;
        appliedPreview.value = [];
        appliedReset.value = reset;
      }
    }
    if (!bathroomMotion.value.runningWater) for (const part of bathroomParts) {
      if (part.name !== 'Toilet lid hinge' && !part.name.startsWith('Bath water glint'))
        transformManager.setTransform(part.entity, part.transform.scaling([0, 0, 0]));
    }
  });
  const chase = playingId === object.instanceId ? travel?.objectPath : undefined;
  const chaseTime = useSharedValue(0);
  const pushed = useSharedValue(-1);
  const pin = useSharedValue({ key: '', remaining: 0 });
  const [centerX, centerY, centerZ] = center;
  useEffect(() => { chaseTime.value = 0; body?.setKinematic(!!chase); }, [activityKey, body, chase, chaseTime]);
  useEffect(() => { clock.value = { time: 0, contact: false, reset: true, report: 0, screenX: Infinity, screenY: Infinity,
    mouseYaw: object.heading, mouseSize: 1, lastPosition: [centerX, centerY, centerZ], still: 0, settled: false }; }, [body, clock, centerX, centerY, centerZ, object.heading, object.scale]);
  const reportDragFrame = useMemo(() => Worklets.createRunOnJS(recordRoomDragFrame), []);
  const objectAnimationOn = !itemInteraction(object.modelId)?.open && (!isPoweredDecorationId(object.modelId) || object.poweredOn === true);
  const lampAnimationOn = !isLampDecorationId(object.modelId) || object.poweredOn === true;
  // A room pause should not serialize and reinstall every furniture worklet.
  const motionActive = active;
  const plaything = !!object.apartmentTarget && isPlaything(object.modelId);
  const mealBowl = isFoodBowlDecorationId(object.modelId);
  const lastBowlTime = useSharedValue(0);
  const hasClip = !!animator?.getAnimationCount();
  const televisionClip = hasClip && !!object.apartmentTarget && television(object.modelId);
  const animate = hasClip && !(worldClock && clockHands.length) && !object.bathroom && objectAnimationOn && lampAnimationOn
    && (!modelMetadata.wind || airflowStrength(center, airflow) > 0);
  const softSupport = support && cushionNames(support.modelId).length > 0;
  const compressed = useSharedValue(false);
  const wallAxis = object.wallAxis;
  // Most wall decorations only need one transform per change in wall height.
  // Their independent light, curtain and interaction callbacks stay live.
  const mount = useCallback(() => {
    'worklet';
    if (!entity || !wallRise || wallAxis === undefined) return;
    const rise = wallRise.value;
    if (rise === mountedRise.value) return;
    mountedRise.value = rise;
    const size = mountedScale(rise, wallAxis, centerY);
    transformManager.setTransform(entity, rise === 1 ? initialTransform :
      initialTransform.scaling([size, size, size])
        .translate([centerX * (1 - size), (centerY - .07) * (1 - size), centerZ * (1 - size)]));
  }, [entity, wallRise, mountedRise, wallAxis, centerX, centerY, centerZ, initialTransform, transformManager]);
  const render = useCallback(({ timestamp, timeSinceLastFrame }: {
    timestamp: number; timeSinceLastFrame: number;
  }) => {
    'worklet';
    if (!entity) return;
    const active = motionActive.value;
    const preview = nativeRoomPreview(editingObject?.value, object.instanceId);
    const reset = previewReset?.value ?? 0;
    if (softParts.length) {
      const resetParts = reduceMotion || !!preview || !catPresent;
      if (object.modelId === 'lampFloorArc') {
        const response = shadeSwing(resetParts ? STILL_SHADE : shade.value, object,
          resetParts ? [] : pawPositions.value, .18 * catRadius, active ? Math.min(1/15, timeSinceLastFrame) : 0);
        shade.value = response.motion;
        for (const part of softParts) {
          transformManager.setTransform(part.entity, part.transform.translate([-.72, -1.785, 0])
            .rotate(response.angle, [0, 0, 1]).translate([.72, 1.785, 0]));
        }
      } else {
        const load = resetParts ? undefined : pressure.value;
        const pressed = load?.id === object.instanceId;
        if (pressed || compressed.value) {
          compressed.value = pressed;
          const chair = isRockingChair(object.modelId);
          const base = chair ? .59 : .48, height = chair ? .10 : .22;
          for (const part of softParts) {
            const depth = pressed ? load.depths[part.index] ?? 0 : 0;
            transformManager.setTransform(part.entity, depth ? part.transform.translate([0, -base, 0])
              .scaling([1, 1 - depth / height, 1]).translate([0, base, 0]) : part.transform);
          }
        }
      }
    }
    if (preview) {
      flight.value = undefined;
      const prior = appliedPreview.value;
      if (prior[0] !== preview.scale || prior[1] !== preview.heading || prior[2] !== preview.position[0]
        || prior[3] !== preview.position[1] || prior[4] !== preview.position[2]) {
        transformManager.setTransform(entity, previewIdentity.scaling([preview.scale, preview.scale, preview.scale])
          .rotate(preview.heading, [0, 1, 0]).translate(preview.position));
        appliedPreview.value = [preview.scale, preview.heading, ...preview.position];
        const root = editingObject?.value as RoomDragPreview | undefined;
        if (__DEV__ && root?.instanceId === object.instanceId && root.dragSample) {
          reportDragFrame({ ...root.dragSample, appliedAt: Date.now() });
        }
      }
      appliedReset.value = reset;
      return;
    }
    const endingPreview = appliedPreview.value.length > 0;
    if (endingPreview) {
      if (editingObject && reset === appliedReset.value && !nativeRoomPoseMatches(object, appliedPreview.value)) return;
      transformManager.setTransform(entity, initialTransform);
      mountedRise.value = 1;
      appliedPreview.value = [];
      appliedReset.value = reset;
    }
    if (wallRise && object.wallAxis !== undefined) {
      mount();
      if (wallRise.value < 1) return;
    }
    if (bedCover) {
      const catCovered = travel?.bed?.instanceId === object.instanceId && travel.bed.phase !== 'uncover';
      const target = bedCoverScale(appliances.value, object.position, catCovered);
      const current = coverScale.value;
      if (target !== current) {
        const scale = reduceMotion || Math.abs(target - current) < .0001 ? target : current + (target - current)
          * (1 - Math.exp(-Math.min(1 / 15, active ? timeSinceLastFrame : 0) * 4));
        coverScale.value = scale;
        const anchor = bedCover.transform.translation;
        transformManager.setTransform(bedCover.entity, bedCover.transform.translate(anchor.map(v => -v) as Vec3)
          .scaling([1, scale, 1]).translate(anchor));
      }
    }
    if (bathroomParts.length) {
      const previous = bathroomMotion.value;
      const motion = advanceBathroomMotion(previous, object.instanceId, travel?.bathroom,
        timeSinceLastFrame, active, reduceMotion);
      const dry = !previous.runningWater && !motion.runningWater;
      bathroomMotion.value = motion;
      for (let i = 0; i < bathroomParts.length; i++) {
        const part = bathroomParts[i];
        if (part.name === 'Toilet lid hinge' ? motion.lid === previous.lid
          : dry && !part.name.startsWith('Bath water glint')) continue;
        const anchor = part.transform.translation;
        let local = part.transform;
        if (part.name === 'Toilet lid hinge') local = local.translate(anchor.map(v => -v) as Vec3)
          .rotate(-motion.lid, [1, 0, 0]).translate(anchor);
        else if (part.material) {
          const ripple = part.name.startsWith('Bathroom wash ripple');
          const detail = bathWaterDetailPose(Number(part.name.at(-1)) - 1,
            reduceMotion ? 0 : motion.surfaceTime, ripple);
          const visible = !ripple || motion.runningWater;
          local = visible ? local.translate(anchor.map(v => -v) as Vec3).scaling([detail.scale, 1, detail.scale])
            .translate(anchor).translate([detail.x, 0, detail.z]) : local.scaling([0, 0, 0]);
          part.material.setFloat4Parameter('baseColorFactor', [.552, .896, .839, visible ? detail.opacity : 0]);
        }
        else if (!motion.runningWater) local = local.scaling([0, 0, 0]);
        else if (part.name.startsWith('Bathroom water drop')) local = local.translate(anchor.map(v => -v) as Vec3)
          .scaling([1.6, 1, 1.6]).translate(anchor).translate([0,
            -((motion.time * 1.8 + i * .19) % Math.max(.01, sprayHeight)), 0]);
        transformManager.setTransform(part.entity, local);
      }
    }
    if (isRockingChair(object.modelId)) {
      const motion = rockingMotion.value;
      const chair = motion.chair;
      const transform = chair?.instanceId === object.instanceId
        ? initialTransform.translate(chair.pivot.map(v => -v) as Vec3).rotate(motion.angle, chair.axis)
          .translate([chair.pivot[0], chair.pivot[1] + motion.lift, chair.pivot[2]])
        : initialTransform;
      transformManager.setTransform(entity, transform);
      return;
    }
    if (mealBowl) {
      const phase = mealClock?.value;
      // Refill during the look-up only when another helping follows.
      // Otherwise hold the last portion through the camera pullback.
      const close = (careFocus?.value.scale ?? 1) > 1.10;
      const time = reduceMotion ? 0 : phase?.name === 'eating'
        ? travel?.refillBowl ? phase.time : Math.min(phase.time, bowlBeforeRefill)
        : close ? lastBowlTime.value : 0;
      if (time !== lastBowlTime.value && animator && animator.getAnimationCount() > 0) {
        animator.applyAnimation(0, time);
        animator.updateBoneMatrices();
        lastBowlTime.value = time;
      }
      return;
    }
    const plan = knockActive?.value || (cleanup && knock?.value?.fall) ? knockPlan : undefined;
    if (knock && plan) {
      const prior = knock.value;
      if (!active && !reduceMotion) return;
      if (prior?.fall?.settled && !cleanup) return;
      if (!catPresent && !prior?.fall) return;
      let next = prior?.fall?.settled ? prior : plan.resting ?? (!reduceMotion
        ? advanceTrailProp(plan, prior, knockFrame, timestamp, catPosition, trailContacts, catRadius, timeSinceLastFrame, lampLanes ? () => {
          const lanes = lampLanes.value;
          if (lanes.length < 3) return [];
          return [lanes[0], lanes[1], lanes[2], ...residentsAt(lanes, .35), ...residentsAt(lanes, .7)];
        } : undefined)
        : prior?.fall ? { ...prior, fall: { ...prior.fall, time: prior.fall.slide + 1.6 * prior.fall.flight, settled: true } }
        : plan.still);
      if (next === null && prior !== null) knock.value = null;
      if (!next) return;
      // Shared object writes can update the prior proxy in place.
      // Report the transition before publishing the next frame.
      if (sendHit && next.fall && (!prior?.fall || (next.fall.settled && !prior.fall.settled)) && !plan.resting) sendHit?.(object.instanceId, next);
      if (cleanup && readyKey && next.fall?.settled) {
        const updated = cleanupTrailProp(readyKey, plan, next, cleanup);
        if (!updated) {
          saveFall?.(readyKey);
          knock.value = undefined;
          transformManager.setTransform(entity, initialTransform);
          if (volumes) for (const book of volumes) if (book) transformManager.setTransform(book.node, book.base);
          return;
        }
        if (saveFall && !next.fall.held && updated.fall?.held) {
          const { exit, held } = updated.fall;
          saveFall(readyKey, { id: readyKey, from: [held[0], held[1], held[2]], dx: exit.x, dz: exit.z });
        }
        if (updated === prior && !endingPreview) return;
        next = updated;
      }
      knock.value = next;
      if (next.fall) {
        if (volumes && next.fall.exit.books) for (let i=0;i<volumes.length;i++) {
          const book=volumes[i];
          if (book) {
            const {spin,offset,tilt} = trailBookPose(next.fall,i);
            const pivot=book.base.translation;
            const volume=book.base.translate(pivot.map(v=>-v) as Vec3).rotate(spin,[0,1,0])
              .rotate(tilt,next.fall.exit.bookAxis!).translate(pivot).translate(offset);
            transformManager.setTransform(book.node,volume);
          }
        }
        transformManager.setTransform(entity, fallenTransform(initialTransform, plan, next.fall));
      }
      return;
    }
    if (!active) {
      if (reduceMotion && flight.value) {
        flight.value = undefined;
        transformManager.setTransform(entity, initialTransform);
      }
      return;
    }
    // Static furniture already has its transform from the mounting effect.
    const watching = televisionClip && appliances.value?.screen;
    const playingTV = watching && watching.room === object.apartmentTarget?.room && watching.id === object.apartmentTarget.id;
    if (!playingTV && !plaything && !object.movable && !softSupport && !hanging && !clockHands.length && !leaves.length
      && !flight.value && travel?.sofaBallRoll?.ballId !== object.instanceId && !animate) return;
    const s = { ...clock.value };
    s.time += Math.min(1 / 15, timeSinceLastFrame);
    let transform = initialTransform;
    const load = support ? pressure.value : undefined;
    const sink = load && support && load.id === support.instanceId
      ? load.depths[seatIndex(support, center, load.depths.length)] * support.scale : 0;
    if (sink) transform = transform.translate([0, -sink, 0]);
    const roll = travel?.sofaBallRoll;
    // A supported ball has no free body. Latch the first inward paw sweep,
    // then finish its roll even if the cat receives another command.
    if (roll?.ballId === object.instanceId && object.supportId === roll.sofaId && playingId === roll.ballId
      && playContact && catPresent && floorToy && !flight.value) {
      const start: Vec3 = [roll.start[0], roll.start[1] - sink, roll.start[2]];
      floorToy.value = { instanceId: roll.ballId, position: start, radius };
      const paws = pawPositions.value, prior = previousContact.value;
      const index = hangingToyContact(start,paws,radius+.075*catRadius/1.04,prior);
      if (activityKey && attemptedSwat.value !== activityKey && index >= 0
        && pawContactImpulse(start, paws[index], prior?.paws[index], timeSinceLastFrame, radius)) {
        attemptedSwat.value = activityKey;
        sendRelease(activityKey, offset ? { ...roll, start: translated(start, offset, -1),
          edge: translated(roll.edge, offset, -1), end: translated(roll.end, offset, -1) } : { ...roll, start });
      }
      previousContact.value = { ball: start, paws };
    }
    const rolling = flight.value;
    if (rolling && (object.supportId === rolling.roll.sofaId || !object.supportId && Math.hypot(...center.map((v,i)=>v-rolling.roll.end[i])) < .025)) {
      const time = Math.min(SOFA_BALL_ROLL_SECONDS, rolling.time + Math.min(1/15,timeSinceLastFrame));
      const point = sofaBallPosition(rolling.roll,time/SOFA_BALL_ROLL_SECONDS);
      const travelX = point[0]-rolling.roll.start[0], travelZ = point[2]-rolling.roll.start[2];
      const heading = Math.atan2(rolling.roll.end[0]-rolling.roll.start[0],rolling.roll.end[2]-rolling.roll.start[2]);
      transformManager.setTransform(entity, transformManager.createIdentityMatrix().translate(centerOffset)
        .scaling([object.scale,object.scale,object.scale]).rotate(object.heading,[0,1,0])
        .rotate(Math.hypot(travelX,travelZ)/radius,[Math.cos(heading),0,-Math.sin(heading)]).translate(point));
      if (floorToy && playingId === object.instanceId) floorToy.value = { instanceId: object.instanceId, position: point, radius };
      flight.value = time >= SOFA_BALL_ROLL_SECONDS && !object.supportId ? undefined : { roll: rolling.roll, time };
      if (time >= SOFA_BALL_ROLL_SECONDS && object.supportId && !roll) flight.value = undefined;
      return;
    } else if (rolling) flight.value = undefined;
    if (object.movable && body) {
      if (s.reset) {
        body.setPosition(...center);
        s.reset = false;
      }
      if (pin.value.remaining > 0) {
        const remaining = travel?.catchBall && activityKey === pin.value.key
          ? Math.max(0, pin.value.remaining - timeSinceLastFrame) : 0;
        if (!remaining) body.setDamping(.35, .45);
        pin.value = { key: pin.value.key, remaining };
      }
      const push = playingId === object.instanceId && !reduceMotion && !chase ? travel?.ballPush : undefined;
      if (push && pushed.value !== push.id) {
        pushed.value = push.id;
        body.applyCentralImpulse(...push.impulse);
        s.still = 0;
        s.settled = false;
        previousContact.value = undefined;
      }
      let mouseLift = 0;
      if (chase?.length) {
        chaseTime.value += Math.min(1 / 15, timeSinceLastFrame);
        const fraction = Math.min(1, chaseTime.value / Math.max(.01, travel?.objectDuration ?? 1));
        const progress = fraction * fraction * (3 - 2 * fraction);
        let total = 0;
        for (let i = 1; i < chase.length; i++)
          total += Math.hypot(chase[i][0] - chase[i - 1][0], chase[i][2] - chase[i - 1][2]);
        let distance = total * progress;
        let p = chase[chase.length - 1];
        for (let i = 1; i < chase.length; i++) {
          const a = chase[i - 1], b = chase[i], length = Math.hypot(b[0] - a[0], b[2] - a[2]);
          if ((distance <= length || i === chase.length - 1) && length > 0) {
            const t = Math.min(1, distance / length);
            // The nose points down local +Z. Turn through the short arc and
            // take quick, low bounds while the toy is moving.
            const yaw = Math.atan2(b[0]-a[0], b[2]-a[2]) - s.mouseYaw;
            s.mouseYaw += Math.atan2(Math.sin(yaw), Math.cos(yaw)) * (1 - Math.exp(-timeSinceLastFrame * 15));
            mouseLift = Math.sin(fraction * Math.PI) * Math.abs(Math.sin(progress * total * 14)) * .32 * radius;
            p = [a[0] + (b[0] - a[0]) * t, FLOOR_Y, a[2] + (b[2] - a[2]) * t];
            break;
          }
          distance -= length;
        }
        body.setPosition(p[0], FLOOR_Y + radius, p[2]);
      }
      transformManager.updateTransformByRigidBody(entity, body);
      let position = transformManager.getTransform(entity).translation;
      // Recover only to the nearest floor boundary, never to the original placement.
      const edge = Math.max(0, 2.4 - radius);
      const x = offset?.[0] ?? 0, z = offset?.[2] ?? 0;
      const contained: Vec3 = [Math.max(x-edge, Math.min(x+edge, position[0])),
        Math.max(FLOOR_Y + radius, position[1]), Math.max(z-edge, Math.min(z+edge, position[2]))];
      if (contained.some((v, i) => Math.abs(v - position[i]) > .001)) {
        body.setPosition(...contained);
        position = contained;
      }
      const bodyCenter = position;
      position = rollingToyPosition(bodyCenter, radius, rugs);
      const paws=catPresent?pawPositions.value:[];
      const prior=previousContact.value;
      const pawIndex=hangingToyContact(position,paws,radius+catRadius*.075/1.04,prior);
      const impulse=pawIndex>=0?pawContactImpulse(position,paws[pawIndex],
        prior && pawIndex<prior.paws.length?prior.paws[pawIndex]:undefined,
        Math.max(0,Math.min(1/15,timeSinceLastFrame)),radius):undefined;
      // Stop an actual catch for the duration of the first paw hold.
      // No magnetic snapping to a paw when the player gets away.
      if (travel?.catchBall && playingId === object.instanceId && activityKey && pawIndex >= 0
        && pin.value.key !== activityKey && !reduceMotion) {
        body.setDamping(1, 1);
        pin.value = { key: activityKey, remaining: .32 };
      }
      const swatted = !chase && !push && !pin.value.remaining && !s.contact && impulse;
      if (swatted) {
        body.applyCentralImpulse(...swatted);
        s.still=0;s.settled=false;
      }
      s.contact=pawIndex>=0 && (s.contact || !!impulse);
      previousContact.value={ball:position,paws};
      const matrix = transformManager.getTransform(entity).data;
      const { angle, axis } = nativeBodyRotation(matrix);
      const mouse = object.modelId === 'toy-mouse';
      if (mouse) {
        const emphasis = chase && travel?.watchToy ? 1.28 : 1;
        s.mouseSize += (emphasis - s.mouseSize) * (1 - Math.exp(-timeSinceLastFrame * 8));
      }
      if (mouse && !chase) {
        const turn = object.heading - s.mouseYaw;
        s.mouseYaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-timeSinceLastFrame * 12));
      }
      const size = mouse ? object.scale * s.mouseSize : object.scale;
      transform = transformManager.createIdentityMatrix().translate(centerOffset)
        .scaling([size, size, size]).rotate(mouse ? s.mouseYaw : object.heading, [0, 1, 0]).rotate(angle, axis)
        .translate(mouse ? [position[0], position[1] + mouseLift, position[2]] : position);
      const dt = Math.max(0, Math.min(1 / 15, timeSinceLastFrame));
      const moved = Math.hypot(position[0] - s.lastPosition[0], position[1] - s.lastPosition[1], position[2] - s.lastPosition[2]);
      if (moved > .005 * dt || chase) { s.still = 0; s.settled = false; }
      else s.still += dt;
      s.lastPosition = [position[0], position[1], position[2]];
      const landed = !chase && !s.settled && s.still >= .4;
      if (landed) s.settled = true;
      if (floorToy && playingId === object.instanceId) {
        const previous = floorToy.value;
        floorToy.value = { instanceId: object.instanceId, position, radius, settled: s.settled,
          contactKey: swatted ? travel?.contactKey ?? activityKey : previous?.instanceId === object.instanceId ? previous.contactKey : undefined };
      }
      s.report += timeSinceLastFrame;
      if (s.report > .1 || landed) {
        s.report = 0;
        const point = projectWorld(offset ? translated(position, offset, -1) : position, roomWidth);
        if (landed || Math.hypot(point.x - s.screenX, point.y - s.screenY) > .75) {
          s.screenX = point.x;
          s.screenY = point.y;
          notify(object.instanceId, point.x, point.y, offset ? translated(bodyCenter, offset, -1) : bodyCenter, landed);
        }
      }
    }
    if (plaything && playingId !== object.instanceId) {
      const toy = appliances.value?.toy;
      if (toy && toy.room === object.apartmentTarget?.room && toy.id === object.apartmentTarget?.id)
        transform = transform.translate(toy.offset);
    }
    if (plaything || object.movable || softSupport) transformManager.setTransform(entity, transform);
    if (hanging) {
      const anchor = hanging.transform.translation;
      const ball = transformManager.getWorldTransform(hanging.ball).translation;
      const paws = catPresent ? pawPositions.value : [];
      const contactRadius = .1 * object.scale + catRadius * HANGING_TOY_PAD_RADIUS / 1.04;
      const pawIndex = hangingToyContact(ball, paws, contactRadius, previousContact.value);
      const previous=previousContact.value;
      const impulse=pawIndex>=0?pawContactImpulse(ball,paws[pawIndex],
        previous && pawIndex<previous.paws.length?previous.paws[pawIndex]:undefined,
        Math.max(0,Math.min(1/15,timeSinceLastFrame)),contactRadius):undefined;
      const c=Math.cos(object.heading),sn=Math.sin(object.heading);
      const hit: Vec3 | undefined = impulse ? [(impulse[0]*c-impulse[2]*sn)*7,0,(impulse[2]*c+impulse[0]*sn)*7] : undefined;
      previousContact.value = { ball, paws };
      swing.value = containHangingToySwing(advanceHangingToy(swing.value,
        Math.max(0, Math.min(1 / 15, timeSinceLastFrame)), object.scale, hit), swing.value, object);
      const angle = Math.hypot(swing.value.x, swing.value.z);
      const axis: Vec3 = angle > .00001 ? [-swing.value.z / angle, 0, swing.value.x / angle] : [1, 0, 0];
      transformManager.setTransform(hanging.entity, hanging.transform.translate(anchor.map(v => -v) as Vec3).rotate(angle, axis).translate(anchor));
      if (catPresent && playingId === object.instanceId) hangingBall.value = transformManager.getWorldTransform(hanging.ball).translation;
    }
    if (worldClock && clockHands.length) {
      const angles = worldClockHandAngles(worldClock, Date.now());
      for (const hand of clockHands) {
        const z = hand.name === 'Hour hand' ? .08 : .085;
        transformManager.setTransform(hand.entity, hand.transform.translate([0, -.6, -z])
          .rotate(hand.name === 'Hour hand' ? angles.hour : angles.minute, [0, 0, 1]).translate([0, .6, z]));
      }
    }
    if (animator && (animate || playingTV)) {
      animator.applyAnimation(0, s.time);
      animator.updateBoneMatrices();
    }
    if (leaves.length) {
      // Distant plants at rest need no per-leaf matrix reads. Keep simulating
      // a touched plant until the last leaf has settled or grown back.
      const paws = catPresent ? pawPositions.value : [];
      const reach = .25 * object.scale + .18 * catRadius;
      let simulate = leavesMoving.value || airflow.length > 0 || playingId === object.instanceId;
      for (let i = 0; !simulate && i < paws.length; i++) {
        const paw = paws[i];
        simulate = Math.abs(paw[0] - center[0]) <= halfSize[0] + reach &&
          Math.abs(paw[2] - center[2]) <= halfSize[2] + reach;
      }
      if (!simulate) {
        if (previousLeaves.value) previousLeaves.value = undefined;
        clock.value = s;
        return;
      }
      const dt = Math.max(0, Math.min(1 / 15, timeSinceLastFrame));
      const states = [...leafStates.value];
      const bends = [...leafBends.value];
      leafCooldown.value = Math.max(0, leafCooldown.value - dt);
      const contact = leafTouch.value;
      if (contact) leafTouch.value = contact.age > .9 ? undefined : { ...contact, age: contact.age + dt };
      const edge = playingId === object.instanceId ? travel?.plantLeafIndex : undefined;
      const points = leaves.map((leaf, i) => i === edge
        ? movingLeafEdge(transformManager.getWorldTransform(leaf.entity).data)
        : transformManager.getWorldTransform(leaf.contact).translation);
      let target: Vec3 | undefined, nearest = Infinity;
      const cat = catPosition.value;
      for (let i = 0; i < leaves.length; i++) {
        const leaf = leaves[i], point = points[i];
        let state = states[i] ?? attachedPlantLeaf();
        let touch = 0;
        if (state.age < 0 && catPresent) {
          const distance = Math.hypot(point[0] - cat[0], point[1] - cat[1] - .79 * catRadius / 1.04, point[2] - cat[2]);
          if (playingId === object.instanceId && (edge === undefined || i === edge) && distance < nearest) { nearest = distance; target = point; }
          const prior = previousLeaves.value;
          const pawIndex = hangingToyContact(point, paws, (i === edge ? LEAF_EDGE_RADIUS : .20) * object.scale + .18 * catRadius,
            prior && prior.edge === edge && i < prior.points.length ? { ball: prior.points[i], paws: prior.paws } : undefined);
          if (pawIndex >= 0) {
            touch = .34;
            leafTouch.value = { index: i, age: 0 };
          } else if (contact && points[contact.index]) {
            // The touched leaf recoils first. Only nearby leaves share the motion.
            const local = i === contact.index;
            const age = Math.max(0, contact.age - (local ? 0 : .075));
            const separation = Math.hypot(...point.map((v,k) => v - points[contact.index][k]));
            const strength = local ? .34 : .16 * Math.max(0, 1 - separation / (.85 * object.scale));
            touch = strength * Math.exp(-5 * age) * (local ? Math.cos(12 * age) : Math.sin(12 * age));
          }
          const last = prior?.paws[pawIndex];
          const speed = last && dt > 0 ? Math.hypot(...last.map((v,k) => v - paws[pawIndex][k])) / dt : 0;
          if (playingId === object.instanceId && playContact && leafCooldown.value === 0 && speed > .42 * catRadius) {
            state = detachPlantLeaf(transformManager.getWorldTransform(leaf.entity).translation, paws[pawIndex], i);
            leafCooldown.value = .85;
            leafFall.value = { at: Date.now(), point };
          }
        }
        state = advancePlantLeaf(state, dt, FLOOR_Y + .08 * object.scale);
        states[i] = state;
        const anchor = leaf.transform.translation;
        const falling = state.age >= 0 && state.age < LEAF_REGROW_DELAY;
        const c = Math.cos(object.heading), sn = Math.sin(object.heading);
        const dx = state.position[0] - object.position[0], dz = state.position[2] - object.position[2];
        const location: Vec3 = falling ? [(dx * c - dz * sn) / object.scale,
          (state.position[1] - object.position[1]) / object.scale, (dx * sn + dz * c) / object.scale] : anchor;
        const wind = falling ? 0 : airflowStrength(point, airflow);
        // Bend across each leaf's radial direction while its petiole stays
        // attached to the stem, including leaves on the back of the plant.
        const radial = Math.hypot(anchor[0], anchor[2]);
        const bendAxis: Vec3 = radial > .001 ? [anchor[2] / radial, 0, -anchor[0] / radial] : [0, 0, 1];
        // A shared slow gust presses the leaves downward. Damping avoids rigid
        // flapping and lets them ease back when the draft stops or moves away.
        const gust = .22 + .14 * Math.sin(s.time * .9) + .06 * Math.sin(s.time * 1.4 + .4);
        const priorBend = i < bends.length ? bends[i] : 0;
        const eased = priorBend + (wind * gust + touch - priorBend) * (1 - Math.exp(-dt * (touch ? 22 : 6)));
        const bend = falling || Math.abs(eased) < .000001 ? 0 : eased;
        bends[i] = bend;
        if (!bend && state.age < 0) {
          transformManager.setTransform(leaf.entity, leaf.transform);
          continue;
        }
        const angle = falling ? state.angle : bend * .07 * Math.sin(s.time * 3 + i * .6);
        transformManager.setTransform(leaf.entity, leaf.transform.translate(anchor.map(v => -v) as Vec3)
          .scaling([state.scale, state.scale, state.scale]).rotate(angle, [1, 0, 0]).rotate(bend, bendAxis).translate(location));
      }
      leafStates.value = states;
      leafBends.value = bends;
      leavesMoving.value = !!leafTouch.value || states.some(state => state.age >= 0)
        || bends.some(bend => bend !== 0);
      previousLeaves.value = { points, paws, edge };
      if (playingId === object.instanceId) plantLeaf.value = target;
    }
    clock.value = s;
  }, [saveFall, cleanup, readyKey, volumes, knock, knockActive, knockPlan, sendHit, appliances, televisionClip, plaything, halfSize, leavesMoving, offset, wallRise, mount, mountedRise, compressed, softSupport, animate, activityKey, attemptedSwat, flight, sendRelease, reportDragFrame, motionActive, mealBowl, mealClock, careFocus, lastBowlTime, centerOffset, sprayHeight, editingObject, previewReset, appliedPreview, appliedReset, previewIdentity, reduceMotion, airflow, animator, bedCover, coverScale, bathroomParts, bathroomMotion, body, catPresent, catPosition, catRadius, center, chase, chaseTime, pushed, pin, clock, worldClock, clockHands, entity, hanging, hangingBall, floorToy, initialTransform, leafStates, leafBends, leafCooldown, leafTouch, leaves, notify, object, pawPositions, plantLeaf, leafFall, trailContacts, knockFrame, lampLanes, previousLeaves, playContact, playingId, radius, rockingMotion, roomWidth, previousContact, rugs, swing, softParts, shade, pressure, support, transformManager, travel]);
  // Select before crossing into Filament. Even entering the animation
  // worklet unpacks its captures for each object on every frame.
  const dynamic = entity && (knock || editingObject || televisionClip || plaything || object.movable || softSupport || hanging || bedCover ||
    clockHands.length || leaves.length || softParts.length || bathroomParts.length || mealBowl ||
    isRockingChair(object.modelId) || travel?.sofaBallRoll || animate);
  // The mounting effect already positioned stationary furniture. Only
  // articulated pieces, live edits and cutaway walls need a frame listener.
  const frame = dynamic ? render : mount;
  RenderCallbackContext.useRenderCallback(frame, [frame], !!entity && (!!dynamic || !!wallRise));
  const interaction = asset && (modelMetadata.interactionParts?.length || itemInteraction(object.modelId)?.power)
    ? <NativeItemInteraction detail={detail} appliances={appliances} asset={asset} object={object} active={lightingActive} reduceMotion={reduceMotion}/> : null;
  if (asset && tunnelChair)
    return <TrailChairVisibility asset={asset} center={object.position} cat={catPosition}/>;
  if (asset && object.modelId === 'livingFireplaceCream')
    return <NativeFireplace castShadows={castFireShadows} asset={asset} object={object} editingObject={editingObject} active={lightingActive} reduceMotion={reduceMotion}/>;
  if (asset && isFridgeDecorationId(object.modelId))
    return <NativeFridge detail={detail} appliances={appliances} asset={asset} object={object} editingObject={editingObject} active={lightingActive} reduceMotion={reduceMotion}/>;
  if (asset && isCurtainDecorationId(object.modelId))
    return <NativeCurtain asset={asset} object={object} windows={windows} clock={worldClock} progress={curtainProgress} lightning={lightning} active={lightingActive} reduceMotion={reduceMotion}/>;
  if (asset && isWallSpotlightDecorationId(object.modelId))
    return <><NativeSpotlightHead asset={asset} instanceId={object.instanceId} angle={object.spotlightAngle} swivel={object.spotlightSwivel} pose={spotlightPose}/><NativeLampGlow asset={asset} modelId={object.modelId} poweredOn={object.poweredOn === true}/></>;
  if (asset && knockPlan?.lamp && knock)
    return <>{interaction}<NativeLampGlow asset={asset} modelId={object.modelId} poweredOn={object.poweredOn === true}/>
      <NativeLampLight object={object} active={lightingActive} knock={knock} plan={knockPlan}/></>;
  if (asset && isLampDecorationId(object.modelId))
    return <>{interaction}<NativeLampGlow asset={asset} modelId={object.modelId} poweredOn={object.poweredOn === true}/></>;
  return asset && (worldClock || watchTarget) && isWindowLightSource(object.modelId)
    ? <>{interaction}{worldClock && <NativeWindowPane asset={asset} clock={worldClock} lightning={lightning} active={lightingActive}/>}
      <NativeWindowWeather viewport={viewport} lightning={lightning} watchTarget={watchTarget} object={object} editingObject={editingObject} clock={worldClock} active={lightingActive} reduceMotion={reduceMotion}/></> : interaction;
});

// Only these model children consume room lighting activity. Static furniture
// reads its shared motion flag without rerunning native model hooks.
function hasLightingUpdates(object: NativeRoomObject) {
  return object.modelId === 'livingFireplaceCream' || isFridgeDecorationId(object.modelId)
    || isCurtainDecorationId(object.modelId) || isWindowLightSource(object.modelId)
    || !!NATIVE_MODEL_CATALOG[object.modelId].interactionParts?.length || !!itemInteraction(object.modelId)?.power;
}
function Scene(props: Props) {
  'use no memo';
  const idleMotion = useUISharedValue<RoomDragMotion>(IDLE_ROOM_DRAG);
  const idleBase = useUISharedValue<RoomDragBase | undefined>(undefined);
  const nativeDragMotion = useFilamentSharedValue(props.dragMotion ?? idleMotion, IDLE_ROOM_DRAG);
  const nativeDragBase = useFilamentSharedValue(props.dragBase ?? idleBase, undefined);
  const appliedDrag = useSharedValue('');
  const dragTarget = props.editingObject;
  const editor = props.apartmentEditor;
  const projectedDrag = useSharedValue<NativeRoomObject | undefined>(undefined);
  const roomSlides = useSharedValue<RoomSlide[]>([]);
  // Direct previews without a gesture controller still write straight to the
  // model mailbox, including when a standalone room has no scene projection.
  const scenePreview = dragTarget && (editor || props.dragBase) ? projectedDrag : dragTarget;
  const { camera, view, scene, choreographer, engine, workletContext } = useFilamentContext();
  const homeRoomId = props.homeRoomId;
  useEffect(() => {
    if (!homeRoomId) return;
    const ids = props.surroundings ? PLAN_ROOMS.map(r => r.id) : [homeRoomId];
    const remove = ids.map(id => registerRoomModelWarmup(id, source => prepareModel(engine, workletContext, source)));
    return () => { remove.forEach(fn => fn()); clearPreparedModels(engine); };
  }, [engine, workletContext, homeRoomId, props.surroundings]);
  const pickEntities = useRef(new Map<number, string>());
  const registerPickEntities = useCallback((id: string, entities: { id: number }[]) => {
    const registry = pickEntities.current;
    for (const entity of entities) registry.set(entity.id, id);
    return () => { for (const entity of entities) if (registry.get(entity.id) === id) registry.delete(entity.id); };
  }, []);
  const { pickerRef } = props;
  useEffect(() => {
    if (!pickerRef) return;
    let mounted = true;
    const picker: NativeRoomPicker = { pick: async (x, y) => {
      const entity = await view.pickEntity(x, y);
      return mounted && entity ? pickEntities.current.get(entity.id) : undefined;
    } };
    pickerRef.current = picker;
    return () => { mounted = false; if (pickerRef.current === picker) pickerRef.current = undefined; };
  }, [pickerRef, view]);
  const [roomReady, setRoomReady] = useState(false);
  const curtainProgress = useSharedValue<CurtainProgress>({});
  const spotlightPose = useSharedValue<SpotlightAim | undefined>(undefined);
  const spotlightAim = props.spotlightAim;
  const wide = useUISharedValue<CareView>({ x: 0, y: 0, scale: 1 });
  const focus = useFilamentSharedValue<ApartmentLens>(props.careView ?? wide, { x: 0, y: 0, scale: 1 });
  const defaultScale = useUISharedValue(1);
  const manual = useFilamentSharedValue(props.manualScale ?? defaultScale, 1);
  const roomWidth = props.world.width;
  // Each native camera must receive its own initial projection, even at the same aspect.
  const roomCamera = useMemo(() => ({
    camera, projection: Worklets.createSharedValue<RoomProjection | undefined>(undefined),
  }), [camera]);
  const arrival = useSharedValue<ArrivalFrame | undefined>(undefined);
  const trailView = useSharedValue<TrailCamera | undefined>(undefined);
  const furniture = useSharedValue<{ current: FurnitureSnapshot }>({ current: { revision: 0, items: [] } });
  const simplified = useSharedValue(false);
  const culledAt = useSharedValue<RoomViewport | undefined>(undefined);
  const cullCache = useSharedValue<FurnitureCull | undefined>(undefined);
  const lastFocus = useSharedValue({ x: 0, y: 0, scale: 1, width: 0, height: 0, room: props.apartmentFocus,
    inkView: undefined as string | undefined, inkProgress: 1,
    apartment: false, followingCat: false, editing: false, reduceMotion: false, roomWeight: 1, chaseLift: 0, sideYaw: 0, topDown: false, sideFollow: false, settling: false, cutCount: 0 });
  const objects = props.apartmentObjects?.objects ?? props.world.objects;
  const geometry = apartmentGeometry(objects);
  const sideObstacles = useMemo(() => [...sideViewObstacles(geometry), ...TRAIL_CAMERA_WALLS], [geometry]);
  const turnLift = useSharedValue(0);
  const crossing = useSharedValue(0);
  const clearance = useSharedValue({ lift: 0, release: 0 });
  // Yield between batches on cold start. All models stay mounted when
  // changing focus, and startup remains covered until every model is ready.
  const [limit, setLimit] = useState(16);
  const batching = !!props.apartmentObjects && limit < objects.length;
  useEffect(() => {
    if (!batching) return;
    const frame = requestAnimationFrame(() => setLimit(count => count + 16));
    return () => cancelAnimationFrame(frame);
  }, [batching, limit]);
  const offset = props.apartmentObjects?.offset;
  // Keep the light and contact probes mounted when Start arms the props.
  // Removing a render callback copies the apartment's whole callback list.
  const prepared = props.trailKnock ?? props.preparedKnock;
  const contactPlans = useMemo(() => withSavedFalls(prepared, objects, props.fallenProps), [prepared, objects, props.fallenProps]);
  const travel = props.readTrail?.() ?? props.travel;
  const sceneTravel = useMemo(() => apartmentMotion(travel, offset), [travel, offset]);
  const departure = useMemo(() => props.trailCamera && travel && offset
    ? trailDeparture(travel, offset) : undefined, [props.trailCamera, travel, offset]);
  const trailRun = useMemo(() => departure && offset && travel?.legs?.[0]
    ? { path: travel.legs[0].path, offset } : undefined, [departure, offset, travel]);
  const catLanding = useMemo(() => {
    const target = catReservedLanding(sceneTravel);
    return target && offset ? translated(target, offset) : target;
  }, [sceneTravel, offset]);
  const drawWorld = useMemo(() => objects === props.world.objects ? props.world : { ...props.world, objects }, [objects, props.world]);
  const hasSurroundings = !!props.surroundings;
  const inhabited = !!props.apartmentObjects && hasSurroundings;
  // Both actors use the same navigation grids. Keep typed arrays out of
  // component props: React's development profiler expands each cell.
  const readFloor = useMemo(() => {
    if (!inhabited) return;
    const floor = householdFloor(geometry);
    return () => floor;
  }, [inhabited, geometry]);
  // Prop IDs change when a run ends in another room. The flood fill for
  // reachable pickups only changes when the floor does.
  const hasProps = !!prepared?.size;
  const canPickUp = useMemo(() => readFloor && hasProps ? pickupArea(readFloor()) : undefined,
    [readFloor, hasProps]);
  const fallPaths = useMemo(() => canPickUp && prepared
    ? reachableFalls(prepared, canPickUp) : prepared, [prepared, canPickUp]);
  const knockPlans = props.trailKnock && fallPaths;
  const rugs = useMemo(() => readFloor?.().rugs ?? buildRugSurfaces({ objects }), [readFloor, objects]);
  const windows = useMemo(() => objects.filter(object => isWindowLightSource(object.modelId)), [objects]);
  // Power only the screen, lamp or fire used by a resident. Keep the saved
  // switch and the collision layout independent of this temporary override.
  const [powered, setPowered] = useState<string[]>([]);
  const onPower = useCallback((ids: string[]) => {
    setPowered(previous => previous.length === ids.length && previous.every((id, i) => ids[i] === id) ? previous : ids);
  }, []);
  const litObjects = useMemo(() => !inhabited || !powered.length ? objects : objects.map(object => {
    const target = object.apartmentTarget;
    return target && !object.poweredOn && powered.includes(target.room + ':' + target.id)
      ? { ...object, poweredOn: true } : object;
  }), [objects, powered, inhabited]);
  const shadowLights = useMemo(() => shadowCastingLocalLightIds(litObjects), [litObjects]);
  const catPresent = props.catPresent !== false;
  const targets = props.apartmentObjects?.targets;
  const objectKey = (object: NativeRoomObject) => {
    const target = targets?.get(object.instanceId);
    return (target ? target.room + ':' + target.id : object.instanceId) + ':' + object.modelId;
  };
  const objectKeys = objects.map(objectKey);
  const actorEpoch = props.trailActorEpoch ?? props.trailRun;
  const catKey = `${props.roomId ?? 'room1'}:${catPresent ? props.skinId ?? 'orange' : 'empty'}${catPresent && props.entryId !== undefined ? `:${props.entryId}` : ''}`;
  const visualKey = `${catKey}:${objectKeys.join(',')}`;
  const [readyObjects, setReadyObjects] = useState<Record<string, true>>({});
  const handleObjectReady = useCallback((key: string) => {
    setReadyObjects(current => current[key] ? current : { ...current, [key]: true });
  }, []);
  const [catReadyFor, setCatReadyFor] = useState<string | null>(null);
  // Home publishes arrival before the scheduler publishes its first path.
  // Keep the prepared model hidden until that path can pose its first frame.
  const renderCat = catPresent && (!!props.apartmentObjects || props.entryId === undefined || !!travel || catReadyFor === catKey);
  const catModel = useCatModel(props.skinId, renderCat);
  const catAsset = renderCat && catModel.state === 'loaded' ? catModel.asset : undefined;
  const fur = useMemo(() => catAsset?.getFirstEntityByName?.('Short plush fur'), [catAsset]);
  const furState = useSharedValue<{ id: number; visible: boolean } | undefined>(undefined);
  // useModel adds the entire asset asynchronously, sometimes after the
  // first render callback. Reconcile again after its add-to-scene effect.
  useWorkletEffect(() => {
    'worklet';
    if (fur) furState.value = undefined;
  });
  const [drawn, setDrawn] = useState<{ key: string; frames: number }>();
  const [surroundingsReady, setSurroundingsReady] = useState(false);
  const [surroundingsLoaded, setSurroundingsLoaded] = useState(0);
  const markSurroundingsReady = useCallback(() => setSurroundingsReady(true), []);
  const ready = (hasSurroundings ? surroundingsReady : roomReady) && catModel.state === 'loaded' && objectKeys.every(key => readyObjects[key]) && (!catPresent || catReadyFor === catKey);
  const drawnFrames = drawn?.key === visualKey ? drawn.frames : 0;
  const painted = drawnFrames === 3;
  const { onLoadStage } = props;
  // The engine, individual walls and floors, furniture and the cat load independently.
  const stage = 1 + surroundingsLoaded + Object.keys(readyObjects).length
    + Number(hasSurroundings ? surroundingsReady : roomReady) + Number(catModel.state === 'loaded') + Number(ready) + drawnFrames;
  useEffect(() => {
    if (!painted) onLoadStage?.(stage);
  }, [painted, onLoadStage, stage]);
  const handleRoomReady = useCallback(() => setRoomReady(true), []);
  const warmup = useSharedValue({ key: '', frames: 0 });
  const finishWarmup = useCallback((key: string, frames: number) => setDrawn({ key, frames }), [setDrawn]);
  const { onInkView, onInkPan } = props;
  const reportInk = useMemo(() => onInkView && Worklets.createRunOnJS(onInkView), [onInkView]);
  const inkFrame = useSharedValue<{ view?: string; frames: number }>({ frames: 0 });
  const reportPan = useMemo(() => onInkPan && Worklets.createRunOnJS(onInkPan), [onInkPan]);
  const panStep = useSharedValue({ submitted: 0, reported: 0 });
  const reportPainted = useMemo(() => Worklets.createRunOnJS(finishWarmup), [finishWarmup]);
  const { onSceneReady } = props;
  // An already painted apartment can acknowledge a new focus immediately.
  const apartmentTransition = !!props.apartmentObjects && props.transitioning;
  useEffect(() => { if (painted) onSceneReady?.(); }, [painted, onSceneReady, apartmentTransition]);
  const { active, reduceMotion } = useAnimationActivity();
  const lightning = useSharedValue(0);
  const world = useWorld(0, -9.81, 0);
  const floorShape = useStaticPlaneShape(0, 1, 0, 0);
  useRigidBody({ id: 'floor', mass: 0, shape: floorShape, origin: [0, FLOOR_Y, 0], world, friction: .7 });
  const initial = props.initialCatPosition ?? props.world.home;
  const trafficLanes = useSharedValue<Vec3[]>([]);
  const catPosition = useSharedValue<Vec3>(offset ? translated(initial, offset) : initial);
  const catAnimationTime = useSharedValue({ name: 'idle', time: 0 });
  const pressure = useSharedValue<SeatPressure | undefined>(undefined);
  const rockingMotion = useSharedValue<RockingMotion>(STILL_ROCKING_MOTION);
  const pencil = useSharedValue<PencilMark | undefined>(undefined);
  const [drawnPages, setDrawnPages] = useState<string[]>([]);
  const onDraw = useCallback((id: string) => {
    setDrawnPages(ids => ids.includes(id) ? ids : [...ids, id]);
  }, []);
  const drawings = useMemo(() => !inhabited || !drawnPages.length ? [] : objects.flatMap(object => {
    const page = drawingPage(object);
    return page && drawnPages.includes(page.id) ? [{ page, instanceId: object.instanceId }] : [];
  }), [objects, drawnPages, inhabited]);
  const appliances = useSharedValue<Appliance | undefined>(undefined);
  const hangingBall = useSharedValue<Vec3>([0, 0, 0]);
  const floorToy = useSharedValue<PawObjectTarget | undefined>(undefined);
  const guidedFeatherPosition = useSharedValue<Vec3 | undefined>(undefined);
  const windowLeaf = useSharedValue<Vec3 | undefined>(undefined);
  const plantLeaf = useSharedValue<Vec3 | undefined>(undefined);
  const leafFall = useSharedValue<LeafFall | undefined>(undefined);
  const pawPositions = useSharedValue<Vec3[]>([]);
  const skidTrack = useSharedValue<Vec3 | undefined>(undefined);
  const skidContact = useSharedValue<SkidContact | undefined>(undefined);
  const trailContacts = useSharedValue<Vec3[]>([]);
  const approachingDoor = useSharedValue(0);
  const approachingFlag = useSharedValue<Vec3 | undefined>(undefined);
  const cleanup = props.cleanup;
  const saveFall = useMemo(() => props.saveFall && Worklets.createRunOnJS(props.saveFall), [props.saveFall]);
  // Send only centres to the drawing thread when the layout changes.
  const tidyTargets = useMemo(() => {
    if (!cleanup) return;
    const points: Record<string, Vec3> = {};
    for (const { min, max, modelId, apartmentTarget: target } of objects) {
      if (target) points[target.room + ':' + target.id + ':' + modelId] =
        [(min[0]+max[0])/2, (min[1]+max[1])/2, (min[2]+max[2])/2];
    }
    return points;
  }, [objects, cleanup]);
  useWorkletEffect(() => {
    'worklet';
    const jobs = cleanup?.value;
    if (!cleanup || !jobs?.length || !tidyTargets) return;
    let changed = false;
    const remaining: CleanupJob[] = [];
    for (let i = 0; i < jobs.length; i++) {
      const job = jobs[i], to = tidyTargets[job.id];
      if (!to) { saveFall?.(job.id); changed = true; continue; }
      if (Math.hypot(to[0]-job.to[0], to[1]-job.to[1], to[2]-job.to[2]) < .0001) remaining.push(job);
      else { remaining.push({ ...job, to }); changed = true; }
    }
    if (changed) cleanup.value = remaining;
  });
  const knockFrame = useSharedValue<TrailKnockFrame | undefined>(undefined);
  // Navigation includes head/tail clearance. Only the torso belongs in the
  // physics body; that larger navigation box pushed toys away before a swat.
  const catShape = useSphereShape(.40 * props.world.catScale);
  const catBody = useRigidBody({ id: 'cat', mass: 0, shape: catShape, origin: offset ? translated(props.world.home, offset) : props.world.home, world: catPresent ? world : undefined });
  useEffect(() => { catBody?.setKinematic(true); }, [catBody]);
  const airflow = useMemo(() => roomAirflowSources(geometry), [geometry]);
  const visible = active && !props.paused;
  // Keep the dust pool ready between strokes and replays. Rebinding
  // the contact on every Start/Finish recompiles the entire cat worklet.
  const skidEffects = renderCat && visible && !reduceMotion &&
    (props.trailCamera !== undefined || props.activityKey?.startsWith('trail-'));
  // Keep lighting current while preparing/sliding rooms, with motion paused.
  const lightingActive = active && (!props.paused || props.transitioning === true || !painted);
  const editing = props.editing === true;
  const objectMotion = useSharedValue(visible && !reduceMotion && !editing);
  useEffect(() => { objectMotion.value = visible && !reduceMotion && !editing; }, [objectMotion, visible, reduceMotion, editing]);
  const apartment = hasSurroundings || props.apartmentArea !== undefined;
  const slot = PLAN_ROOMS.find(room => room.id === props.homeRoomId);
  const partitionScale = useSharedValue(1);
  const cuts = useCutaways(hasSurroundings ? slot : undefined);
  useWorkletEffect(() => {
    'worklet';
    // A replacement shell can have the same number of walls. Apply
    // the current cutaway even if the replay camera is already parked.
    if (cuts.length) lastFocus.value = { ...lastFocus.value, cutCount: -1 };
  });
  const motion = useMemo<WallMotion | undefined>(() => {
    if (!hasSurroundings || !slot) return;
    return foregroundMotion(cuts, slot);
  }, [hasSurroundings, slot, cuts]);
  const { apartmentFocus, inkLens, inkPan } = props;
  const trailCamera: TrailCameraPhase | undefined = editing || props.trailCamera === false
    ? 'drawing' : props.trailCamera ? (travel?.duration ?? 'finished') : undefined;
  const sideBase = useMemo(() => {
    if (!props.trailCamera || !travel || !offset) return { lift: 0, yaw: 0, closeLoop: false };
    const loop = trailLoopAngle(travel.path);
    return { lift: trailSideBase(sideObstacles, travel.path, offset, travel.duration, loop.lift), yaw: loop.yaw,
      finishHeading: travel.legs?.at(-1)?.exitHeading,
      closeLoop: loop.lift > 0 && !!travel.legs?.every(leg => leg.kind === 'walk' && !leg.supportId && !leg.animation) };
  }, [props.trailCamera, travel, offset, sideObstacles]);
  const drawing = useSharedValue({ apartment, apartmentFocus, inkLens, trailCamera, sideBase, restHeading: props.initialCatHeading, ready, visualKey, visible, reduceMotion, editing, journey: props.journey, chair: sceneTravel?.rockingChair });
  // Publish with the ink's own commit. A passive effect can run a frame after
  // the pan was cleared, showing the old lens at its resting point.
  useLayoutEffect(() => { drawing.value = { apartment, apartmentFocus, inkLens, trailCamera, sideBase, restHeading: props.initialCatHeading, ready, visualKey, visible, reduceMotion, editing, journey: props.journey, chair: sceneTravel?.rockingChair }; }, [apartment, apartmentFocus, inkLens, trailCamera, sideBase, props.initialCatHeading, drawing, ready, visualKey, visible, reduceMotion, editing, props.journey, sceneTravel?.rockingChair]);
  useEffect(() => {
    if (!painted || lightingActive) { choreographer.start(); return; }
    if (!hasSurroundings || !active) { choreographer.stop(); return; }
    // A drag leaves the outgoing camera over its neighbor. Give the hidden
    // surface time to paint its parked camera before freezing the GPU clock.
    const park = setTimeout(() => choreographer.stop(), 160);
    return () => clearTimeout(park);
  }, [choreographer, painted, lightingActive, hasSurroundings, active]);
  const eatingFeeder = catPresent && travel?.hideEatingProps && props.playback.kind === 'segment'
    && props.playback.segment.assetKey === 'eating'
    ? objects.find(object => object.instanceId === props.playingId && isCatFeederDecorationId(object.modelId))
    : undefined;
  const catScale = props.world.catScale;
  const render = useCallback(({ timeSinceLastFrame }: { timeSinceLastFrame: number }) => {
      'worklet';
      // Filament invokes this before the object callbacks, so every model,
      // light and shadow observes the same pointer pose for this frame.
      const motion = nativeDragMotion.value, base = nativeDragBase.value;
      const released = (dragTarget?.value as RoomDragPreview | undefined)?.releaseSession === base?.session;
      if (dragTarget && base && !released) {
        const key = `${motion.session}:${motion.sequence}:${base.version}`;
        if (appliedDrag.value !== key) {
          const preview = roomDragPreview(base, motion);
          if (preview) { dragTarget.value = preview; appliedDrag.value = key; }
        }
      } else appliedDrag.value = '';
      if (dragTarget) {
        let pose = dragTarget.value;
        const shifts = !released && motion.active && base?.session === motion.session ? base.shifts : undefined;
        if (shifts?.length || roomSlides.value.length) {
          const frame = stepRoomSlides(roomSlides.value, shifts, pose, timeSinceLastFrame, drawing.value.reduceMotion);
          roomSlides.value = frame.active;
          pose = frame.preview;
        }
        const previous = projectedDrag.value;
        if (pose && editor) {
          const [x, y, z] = pose.position;
          if (!previous || previous.instanceId !== editor.prefix + pose.instanceId
              || x + editor.offset[0] !== previous.position[0] || y !== previous.position[1]
              || z + editor.offset[2] !== previous.position[2] || pose.scale !== previous.scale
              || pose.heading !== previous.heading || pose.editingChildren?.length || previous.editingChildren?.length)
            projectedDrag.value = apartmentPreview(pose, editor);
        } else if (pose || previous) projectedDrag.value = pose;
      }
      const current = drawing.value;
      const prior = spotlightPose.value;
      const aim = spotlightAim?.value;
      const next = advanceSpotlightAim(prior, aim && editor?.prefix ? { ...aim, instanceId: editor.prefix + aim.instanceId } : aim, timeSinceLastFrame, current.reduceMotion);
      if (prior?.instanceId !== next?.instanceId || prior?.angle !== next?.angle || prior?.swivel !== next?.swivel) spotlightPose.value = next;
      if (current.ready) {
        const frame = warmup.value;
        if (frame.key !== current.visualKey || frame.frames < 3) {
          const frames = frame.key === current.visualKey ? frame.frames + 1 : 1;
          // Slow GPU uploads still make progress. Only the third frame releases the cover.
          reportPainted(current.visualKey, frames);
          warmup.value = { key: current.visualKey, frames };
        }
      }
      const aspect = Math.max(.1, view.getAspectRatio());
      const previous = lastFocus.value;
      // A room selection and its ink must use one snapshot. A final pan
      // callback from the previous room can arrive after selection.
      const scrolled = current.inkLens && inkPan?.value;
      const lens = scrolled && scrolled.inkView === current.inkLens?.inkView ? scrolled : current.inkLens ?? focus.value;
      const following = current.trailCamera !== undefined && current.trailCamera !== 'drawing';
      const target = following ? undefined : apartmentFrameAt(lens, roomWidth, catPosition.value,
        current.reduceMotion ? undefined : current.journey, current.editing ? undefined : arrival.value);
      if (target?.held && current.journey) arrival.value = target.held;
      else if (!target?.held && arrival.value) arrival.value = undefined;
      const roomFrame = target?.frame ?? lens;
      const liveFrame = zoomApartmentFrame(roomFrame, lens.manual);
      let trail: TrailCamera | undefined;
      if (following || previous.roomWeight < 1) {
        const priorView = trailView.value;
        trail = trailCameraAt(priorView, current.trailCamera, following ? lens : liveFrame, catPosition.value,
          roomWidth, roomWidth / aspect, timeSinceLastFrame, current.reduceMotion,
          current.sideBase.closeLoop && !!lens.sideFollow);
        if (trail !== priorView) trailView.value = trail;
      }
      // Bring the walls and manual camera height back with the room lens.
      const roomWeight = trail ? trail.exit?.ease ?? 0 : 1;
      const topDown = !!lens.topDown;
      const sideFollow = trail?.exit ? previous.sideFollow : following && !!lens.sideFollow;
      const progress = trailCameraLift(trail);
      const wallScale = 1 - (1 - TRAIL_WALL_SCALE) * progress;
      if (partitionScale.value !== wallScale) partitionScale.value = wallScale;
      const lastTilt = clearance.value;
      const priorClearance = Number.isFinite(lastTilt.lift) ? lastTilt : { lift: 0, release: 0 };
      const tracking = following && sideFollow && !current.reduceMotion;
      // Keep the side chosen for the run at the flag. On exit blend back
      // with the chase zoom, even if React already released the path.
      const priorYaw = previous.sideYaw ?? 0;
      const turn = tracking && !trail?.finished ? turnLift.value : 0;
      const targetYaw = trail?.exit || (tracking && trail?.finished) ? priorYaw : tracking ? current.sideBase.yaw : 0;
      const sideYaw = progress === 1 && !current.reduceMotion
        ? followTurnYaw(priorYaw,targetYaw,trail?.closeLoop ? turn : 0,timeSinceLastFrame,
            tracking && trail?.closeLoop && !trail.finished ? trail : undefined,
            tracking && trail?.closeLoop ? approachingFlag.value : undefined,current.sideBase.finishHeading) : targetYaw;
      const yaw = sideYaw * progress;
      const restHeading = current.trailCamera === 'finished' ? current.restHeading : undefined;
      const tilt = tracking ? trackSideTilt(priorClearance,
        sideViewClearance(sideObstacles, catPosition.value, priorClearance.lift, timeSinceLastFrame, trail, current.sideBase.lift, trafficLanes.value, restHeading, Math.abs(turn), yaw, crossing.value), timeSinceLastFrame)
        : trail?.exit || !priorClearance.lift ? priorClearance : { lift: 0, release: 0 };
      if (tilt !== lastTilt) clearance.value = tilt;
      const goalLift = cameraLift(topDown, progress, sideFollow) + tilt.lift * progress;
      const inkMove = lens.inkView && !trail && !current.reduceMotion && scrolled?.inkView !== lens.inkView
        ? stepInkCamera(previous, liveFrame, goalLift, lens.inkView, timeSinceLastFrame) : undefined;
      const chaseLift = inkMove?.pitch ?? (!current.reduceMotion && previous.apartment && current.apartment &&
        (following || (!trail && current.trailCamera === undefined && !previous.editing))
        ? approachCameraPitch(previous.chaseLift, goalLift, timeSinceLastFrame) : goalLift);
      const frame = trail?.frame ?? inkMove?.frame ?? liveFrame;
      const browsing = current.apartment && roomFrame.scale <= APARTMENT_ZOOM + .001;
      const projection = roomCamera.projection.value;
      const cameraChanged = roomWeight !== previous.roomWeight || projection?.aspect !== aspect || previous.width !== roomWidth
        || sideYaw !== previous.sideYaw || chaseLift !== previous.chaseLift || topDown !== previous.topDown || sideFollow !== previous.sideFollow
        || previous.apartment !== current.apartment || previous.editing !== current.editing
        || previous.scale !== frame.scale || previous.x !== frame.x || previous.y !== frame.y;
      const followingCat = typeof current.trailCamera === 'number';
      if (cameraChanged || previous.inkView !== lens.inkView || previous.inkProgress !== (inkMove?.progress ?? 1)
          || previous.followingCat !== followingCat || previous.settling || previous.room !== current.apartmentFocus
          || previous.reduceMotion !== current.reduceMotion || previous.cutCount !== cuts.length) {
        let settling = false;
        // Hold the movable partitions down across doorways and reversals.
        // Once open, skip wall calculations until tracking ends.
        if (roomWeight || previous.roomWeight || previous.settling || previous.cutCount !== cuts.length) {
          // Zooming within the room must not move its cutaway walls.
          const ratio = APARTMENT_ZOOM / roomFrame.scale;
          const dx = roomFrame.x * ratio / Math.max(1, roomWidth);
          const dy = roomFrame.y * ratio / Math.max(1, roomWidth) - apartmentFrame(1, 1 / aspect).y;
          // As the apartment comes into view, expose the rooms behind the
          // same movable partitions used by the close-up camera.
          const overview = browsing && !current.editing ? Math.min(1, Math.max(0, (1 - roomFrame.scale / APARTMENT_ZOOM) * 2)) : 0;
          for (const cut of cuts) {
            const prior = cut.progress.value;
            const goal = cut.target === 'trail' ? roomWeight
              : roomWeight * (1 - overview) * wallProgressAt(cut, dx, dy, current.apartmentFocus, current.reduceMotion, browsing);
            if (goal === prior) continue;
            // A shared wall can start moving on snap, when the camera is already still.
            const step = (trail || cut.span || inkMove || (lens.inkView && previous.settling)) && !current.reduceMotion
              ? Math.max(0, timeSinceLastFrame) / .2 : 1;
            const height = Math.max(prior - step, Math.min(prior + step, goal));
            if (height !== goal) settling = true;
            cut.progress.value = height;
          }
        }
        lastFocus.value = { ...frame, width: roomWidth, height: roomWidth / aspect, room: current.apartmentFocus,
          inkView: lens.inkView, inkProgress: inkMove?.progress ?? 1,
          apartment: current.apartment, followingCat, editing: current.editing, reduceMotion: current.reduceMotion, roomWeight, chaseLift, sideYaw, topDown, sideFollow, settling, cutCount: cuts.length };
      }
      // The main camera and the shadow passes share this draw list. An
      // off-camera mesh would otherwise be redrawn by several window lights.
      // Separate thresholds avoid toggling tiny details on every pinch sample.
      const simplify = !current.editing && frame.scale * manual.value < (simplified.value ? .70 : .60);
      const snapshot = current.apartment && current.ready ? furniture.value.current : undefined;
      const cached = cullCache.value;
      const changed = snapshot && (snapshot.revision !== cached?.revision || simplified.value !== simplify);
      if (snapshot && (cameraChanged || changed)) {
        const viewport = { x: frame.x, y: frame.y, scale: frame.scale, sideYaw, width: roomWidth, height: roomWidth / aspect };
        if (changed || needsFurnitureCull(culledAt.value, viewport)) {
          simplified.value = simplify;
          culledAt.value = viewport;
          const nextCull = cullFurniture(scene, snapshot.items, viewport, simplify, cached, snapshot.revision);
          if (nextCull !== cached) cullCache.value = nextCull;
        }
      }
      // A prepared asset is added with all its renderables, including fur.
      // Detach only that primitive in the wide shot. The animated skin,
      // shadow settings, picker and skeleton stay on the same live model.
      if (fur) {
        const last = furState.value;
        const shown = last?.id === fur.id ? last.visible : undefined;
        const detailed = showCatFur(roomWidth, catScale, frame.scale * manual.value, shown);
        if (shown !== detailed) {
          if (detailed) scene.addEntity(fur);
          else scene.removeEntity(fur);
          furState.value = { id: fur.id, visible: detailed };
        }
      } else if (furState.value) furState.value = undefined;
      if (cameraChanged) {
        // Care zooms still target apartment coordinates. Switching to a local
        // camera here clips the cat and bowl in rooms far from the origin.
        const groundY = current.apartment ? (current.editing ? 0 : apartmentGroundY(roomWidth, roomWidth / aspect, frame.scale)) + roomWeight * (lens.manual?.y ?? 0) : undefined;
        const applied = configureRoomCamera(roomCamera.camera, aspect, frame, roomWidth, groundY, projection, chaseLift, yaw);
        if (applied !== projection) roomCamera.projection.value = applied;
      }
      if (reportPan) {
        const presented = advanceInkPan(panStep, scrolled && lens === scrolled ? scrolled.step : 0);
        if (presented) reportPan(presented, timeSinceLastFrame);
      }
      if (reportInk) {
        const previousInk = inkFrame.value;
        const ink = advanceInkFrame(previousInk, lens.inkView, !inkMove && chaseLift === goalLift);
        if (ink !== previousInk) {
          inkFrame.value = ink;
          if (!ink.view || ink.frames === 3) reportInk(ink.view);
        }
      }
      if (current.reduceMotion || current.editing || !catPresent) pressure.value = undefined;
      if (current.reduceMotion || current.editing) rockingMotion.value = STILL_ROCKING_MOTION;
      else if (current.visible) rockingMotion.value = advanceRockingChair(rockingMotion.value, current.chair, catPresent ? catPosition.value : undefined, timeSinceLastFrame);
      if (current.visible && !current.reduceMotion && !current.editing) {
        const position = catPosition.value;
        if (catPresent) catBody?.setPosition(position[0], position[1] + .55 * catScale, position[2]);
        world.stepSimulation(Math.min(1 / 15, Math.max(0, timeSinceLastFrame)), 4, 1 / 60);
      }

  }, [furniture, simplified, culledAt, cullCache, arrival, trailView, approachingFlag, inkPan, sideObstacles, trafficLanes, clearance, crossing, turnLift, partitionScale, cuts, scene, fur, furState, manual, nativeDragMotion, nativeDragBase, appliedDrag, dragTarget, editor, projectedDrag, roomSlides, roomCamera, catBody, catPosition, catPresent, catScale, drawing, reportPainted, reportInk, inkFrame, reportPan, panStep, pressure, rockingMotion, view, warmup, world, spotlightAim, spotlightPose, focus, lastFocus, roomWidth]);
  return <FilamentView style={StyleSheet.flatten(StyleSheet.absoluteFill)} enableTransparentRendering renderCallback={render}>
  <PartitionScaleContext.Provider value={partitionScale}>
  <CutawayContext.Provider value={cuts}>
  {props.worldClock && <NativeLightning clock={props.worldClock} flash={lightning} active={visible && (hasSurroundings || windows.length > 0)} reduceMotion={reduceMotion}/>}
  {props.worldClock ? <NativeWorldLighting overheadLight={props.overheadLight} viewport={hasSurroundings ? lastFocus : undefined} origin={hasSurroundings ? slot : undefined} rugs={rugs} reduceMotion={reduceMotion}
    lightning={lightning} curtainProgress={curtainProgress} clock={props.worldClock} objects={litObjects} editingObject={scenePreview} active={lightingActive}/> : <DefaultLight/>}
  {litObjects.filter(object => isLampDecorationId(object.modelId) && !contactPlans?.get(object.instanceId)?.lamp).map(object =>
    <NativeLampLight key={`lamp:${objectKey(object)}`} castShadows={!apartment && shadowLights.has(object.instanceId)} object={object} editingObject={scenePreview} spotlightPose={spotlightPose} active={lightingActive}/>)}
  {props.surroundings ? props.surroundings(markSurroundingsReady, setSurroundingsLoaded) : props.floorId && props.floorId !== (props.roomId ?? 'room1')
    ? <MixedRoom motion={motion} area={props.apartmentArea} wallId={props.roomId ?? 'room1'} floorId={props.floorId} onReady={handleRoomReady}/>
    : <RoomModel motion={motion} area={props.apartmentArea} id={props.roomId ?? 'room1'} onReady={handleRoomReady}/>}
  <NativeWallWeather viewport={apartment ? lastFocus : undefined} origin={hasSurroundings ? slot : undefined} showNeighbors={apartment} clock={props.worldClock} active={lightingActive} reduceMotion={reduceMotion}/>
  <NativeRoomColliders offset={offset} world={world} objects={objects}/>
  {(batching ? litObjects.slice(0, limit) : litObjects).map(object => {
    // A crossing path can contain hundreds of samples. Only send activity
    // data to the prop it actually animates, never to the entire apartment.
    const editable = !targets || targets.get(object.instanceId)?.room === apartmentFocus;
    const playing = props.playingId === object.instanceId;
    const involved = playing || sceneTravel?.bed?.instanceId === object.instanceId
      || sceneTravel?.bathroom?.instanceId === object.instanceId || sceneTravel?.sofaBallRoll?.ballId === object.instanceId;
    const canMove = object.movable || involved;
    const window = isWindowLightSource(object.modelId) || isCurtainDecorationId(object.modelId);
    const armed = knockPlans?.get(object.instanceId);
    const plan = armed ?? contactPlans?.get(object.instanceId);
    const key = objectKey(object);
    return <RoomObject savedFall={plan && props.fallenProps?.find(item => item.id === key)} saveFall={plan && saveFall} cleanup={plan && inhabited ? cleanup : undefined} knockRun={plan && !inhabited ? actorEpoch : undefined} knockPlan={plan} armed={!!armed} onTrailHit={plan ? props.onTrailHit : undefined} furniture={props.apartmentObjects && furniture} apartment={hasSurroundings} appliances={appliances} offset={canMove ? offset : undefined}
    viewport={window && hasSurroundings ? lastFocus : undefined}
    wallRise={object.wallAxis === undefined ? undefined : cutawayForWall(cuts,
      targets?.get(object.instanceId)?.room ?? homeRoomId, object.wallAxis === 0 ? 'W' : 'N')?.progress}
    rugs={object.movable ? rugs : NO_RUGS} support={object.supportId ? objects.find(o => o.instanceId === object.supportId) : undefined} castFireShadows={!apartment && object.modelId === 'livingFireplaceCream' && shadowLights.has(object.instanceId)} key={key} readyKey={key} watchTarget={travel?.watchingWindow === object.instanceId ? windowLeaf : undefined} careFocus={focus} mealClock={eatingFeeder === object ? catAnimationTime : undefined} curtainProgress={curtainProgress} lightning={lightning} windows={window ? windows : NO_WINDOWS} worldClock={window || object.modelId === 'officeClockAni' ? props.worldClock : undefined}
    editingObject={editable ? scenePreview : undefined} previewReset={editable ? props.previewReset : undefined} spotlightPose={spotlightPose} object={object} onReady={handleObjectReady} registerPickEntities={registerPickEntities} world={world} catPresent={catPresent} catPosition={catPosition} pressure={pressure} rockingMotion={rockingMotion} hangingBall={hangingBall} floorToy={floorToy} plantLeaf={plantLeaf} leafFall={leafFall} trailContacts={trailContacts} knockFrame={knockFrame} lampLanes={plan?.lamp ? trafficLanes : undefined} pawPositions={pawPositions} playingId={playing ? props.playingId : undefined} playContact={playing && props.playContact} active={objectMotion} lightingActive={lightingActive && hasLightingUpdates(object)} reduceMotion={reduceMotion} airflow={NATIVE_MODEL_CATALOG[object.modelId].wind || NATIVE_MODEL_CATALOG[object.modelId].leaves?.length ? airflow : NO_AIRFLOW}
    travel={involved ? sceneTravel : undefined} activityKey={involved ? props.activityKey : undefined}
    roomWidth={props.world.width} catRadius={props.world.radius}
    onPosition={canMove ? props.onObjectPosition : undefined} onReleaseBall={canMove ? props.onReleaseBall : undefined}/>;
  })}
  {objects.filter(o => isAirConditionerDecorationId(o.modelId) && o.poweredOn).map(o => <NativeAirflow key={objectKey(o)} object={o} editingObject={scenePreview} active={visible && !reduceMotion}/>)}
  {eatingFeeder && !reduceMotion && <NativeFoodSpill key={`${props.activityKey}:${eatingFeeder.instanceId}:${eatingFeeder.modelId}`} object={eatingFeeder} active={visible} animationTime={catAnimationTime}/>}
  {drawings.map(({ page, instanceId }) => <NativePageDrawing key={page.id} page={page} instanceId={instanceId}
    register={registerPickEntities} editingObject={scenePreview} mark={pencil}/>)}
  {readFloor && <NativeHousehold approachingDoor={props.trailCamera ? approachingDoor : undefined} approachingFlag={approachingFlag} cleanup={cleanup} pencil={pencil} onDraw={onDraw} onPower={onPower} controls={props.householdControls} registerPickEntities={registerPickEntities} catLanding={catLanding} departure={departure} trailRun={trailRun} leafFall={leafFall} viewport={lastFocus} invitations={props.invitations} onLine={props.onHouseholdLine} appliances={appliances} readFloor={readFloor} trafficLanes={trafficLanes} cat={catPosition} clock={props.worldClock}
    active={visible && painted && !editing} reduceMotion={reduceMotion}/>}
  {renderCat && props.featherTouch && <NativeGuidedFeather position={guidedFeatherPosition} scale={props.world.catScale}/>}
  {renderCat && <NativeCatActor approachingDoor={props.trailCamera ? approachingDoor : undefined} approachingFlag={approachingFlag} skidContact={skidContact} skidTrack={skidTrack} turnLift={props.trailCamera ? turnLift : undefined} crossing={props.trailCamera && sideBase.closeLoop ? crossing : undefined} stopTrail={props.stopTrail} trailAnchor={props.trailAnchor} viewport={hasSurroundings ? lastFocus : undefined} readFloor={readFloor} trafficLanes={trafficLanes} apartmentOffset={offset} petting={props.petting} featherTouch={props.featherTouch} featherPosition={guidedFeatherPosition} windowLeaf={windowLeaf} model={catModel} registerPickEntities={registerPickEntities} key={actorEpoch ? catKey + ":trail:" + actorEpoch : catKey} previewHeading={props.previewHeading} initialHeading={props.initialCatHeading} initialPosition={props.initialCatPosition} skinId={props.skinId} playback={props.playback} commandAttention={props.commandAttention} hungry={props.hungry} world={props.world} travel={props.travel} readTrail={props.readTrail} activityKey={props.activityKey} active={visible} reduceMotion={reduceMotion} positionValue={catPosition} pressure={pressure} rockingMotion={rockingMotion} animationTimeValue={catAnimationTime} hangingBall={hangingBall} floorToy={floorToy} plantLeaf={plantLeaf} trailContacts={trailContacts} captureTrailContacts={!!(props.onTrailHit || knockPlans?.size)} pawPositions={pawPositions} onReady={() => setCatReadyFor(catKey)} onPosition={props.onPosition} onTrailJoin={props.onTrailJoin} onContactPosition={props.onContactPosition} onRoomStepComplete={props.onRoomStepComplete} onAnimationComplete={props.onAnimationComplete} onStepComplete={props.onStepComplete}/>}
  {/* Read the current stride after the actor publishes its floor position. */}
  <NativeContactShadows targets={targets} playingId={props.playingId} floorToy={floorToy} catPosition={catPresent ? catPosition : undefined} world={drawWorld} editingObject={scenePreview} active={visible}/>
  {skidEffects && <NativeSkidDust contact={skidContact} track={skidTrack} pads={trailContacts} catPosition={catPosition} viewport={lastFocus} clock={props.worldClock}/>}
  </CutawayContext.Provider>
  </PartitionScaleContext.Provider>
 </FilamentView>;
}
// A steep tracking angle exposes the transparent space outside the shell.
// Match it to the night sky without refreshing the 3D scene on clock ticks.
function ApartmentBackdrop({ clock }: { clock: WorldClock }) {
  const now = useWorldClockNow(5000);
  const daylight = worldDaylight(clock, Math.max(now, clock.realMs));
  return daylight === 1 ? null : <View style={[StyleSheet.absoluteFill,
    { backgroundColor: '#303245', opacity: 1-daylight }]}/>;
}

export const NativeRoomSurface = memo(function NativeRoomSurface(props: Props) {
  if (props.world.width <= 0)
    return <View style={styles.loading}><ActivityIndicator color={GameColors.primary}/></View>;
  // At care zoom fine hairs can be thinner than a pixel. Limit temporal
  // filtering to those close-ups and favour new frames as the cat moves.
  const closeUp = !!props.petting || (props.playback?.kind === 'segment' && props.playback.segment.assetKey === 'eating');
  // Let Filament lower the pixel cost while following a trail on a
  // busy device. Restore full resolution for drawing and close-ups.
  const chase = !!props.trailCamera && !closeUp;
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill,
    { backgroundColor: chase && props.surroundings ? '#B7ACA2' : GameColors.background }]}>
    {props.worldClock && props.surroundings && <ApartmentBackdrop clock={props.worldClock}/>}
    <FilamentScene shadowing dynamicResolutionOptions={{ enabled: chase, homogeneousScaling: true,
      minScale: [.60, .60], maxScale: chase ? [.8, .8] : [1, 1] }} temporalAntiAliasingOptions={{ enabled: closeUp, feedback: .36, filterWidth: 1.05, lodBias: 0 }}
      ambientOcclusionOptions={{ enabled: true, radius: .3, intensity: 1, quality: chase ? 'LOW' : 'MEDIUM', lowPassFilter: 'MEDIUM' }}><Scene {...props}/></FilamentScene></View>;
});
function GuardedRoomSurface(props: Props) {
  const [ready, setReady] = useState(false);
  const [stage, setStage] = useState(0);
  // Filament initializes asynchronously between measurement and mounting Scene.
  // Keep the same hold through that gap until the first frame is painted.
  useStartupVisualReady(ready);
  const notifyReady = props.onSceneReady;
  const onReady = useCallback(() => { setReady(true); notifyReady?.(); }, [notifyReady]);
  return <SceneLoadGuard ready={ready} stage={stage} scope={`room:${props.roomId ?? 'room1'}`} onStall={enableSimpleGraphicsForSession}>
    <NativeRoomSurface {...props} onLoadStage={ready ? undefined : setStage} onSceneReady={onReady}/>
    {!ready && props.world.width > 0 && <View pointerEvents="none" style={styles.loading}>
      <ActivityIndicator color={GameColors.primary}/>
    </View>}
  </SceneLoadGuard>;
}
export const NativeRoomScene = memo(function NativeRoomScene(props: Props) {
  return <RecoveryBoundary scope={`room:${props.roomId ?? 'room1'}`} onError={enableSimpleGraphicsForSession}
    fallback={() => <View style={StyleSheet.absoluteFill}/> }>
    <GuardedRoomSurface {...props}/>
  </RecoveryBoundary>;
});
const styles = StyleSheet.create({ loading: { ...StyleSheet.flatten(StyleSheet.absoluteFill), alignItems: 'center', justifyContent: 'center' } });

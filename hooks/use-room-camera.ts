import { useCallback, useEffect, useMemo, useState } from 'react';
import { Gesture } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import { cancelAnimation, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { apartmentFrame, APARTMENT_ZOOM, clampApartmentFrame, dragApartment, nearestApartmentStop, type ApartmentStop, clampRoomCamera, pinchRoomCamera, WIDE_VIEW, type CareView } from '@/utils/room-camera';

const PAN_START_DISTANCE = 4;
export type BallHit = { id: string; x: number; y: number };
export type BallSwipe = (id: string, dx: number, dy: number, speed: number) => void;

/** Gestures live on the unscaled viewport so the artwork and its hit targets move together. */
export function useRoomCamera(width: number, height: number, enabled: boolean, reduceMotion: boolean, panEnabled = true, frameScale = 1, frameY = 0, careView?: SharedValue<CareView>, ball?: SharedValue<BallHit | undefined>, onSwipe?: BallSwipe,
  stops?: ApartmentStop[], onArrive?: (id: ApartmentStop['id']) => void, fit?: CareView) {
  const [zoom, setZoom] = useState(1);
  const x = useSharedValue(0), y = useSharedValue(0), scale = useSharedValue(1);
  const start = useSharedValue({ x: 0, y: 0, scale: 1, focalX: 0, focalY: 0 });
  const panStart = useSharedValue({ x: 0, y: 0 });
  const touchStart = useSharedValue({ x: 0, y: 0 });
  const panning = useSharedValue(false);
  const swiping = useSharedValue<string | undefined>(undefined);
  const traveling = useSharedValue(false);
  const pinchLens = useSharedValue<CareView | undefined>(undefined);
  const reset = useCallback(() => {
    const duration = reduceMotion ? 0 : 180;
    x.set(withTiming(0, { duration })); y.set(withTiming(0, { duration }));
    scale.set(withTiming(1, { duration })); setZoom(1);
  }, [reduceMotion, scale, x, y]);
  useEffect(() => { scheduleOnRN(reset); }, [width, height, reset]);
  const gesture = useMemo(() => {
    const resting = apartmentFrame(width, height);
    const canExplore = () => {
      'worklet';
      return !!stops && !!onArrive && !!careView && scale.get() <= 1.001
        && (fit ? careView.get().scale <= APARTMENT_ZOOM + .001 : Math.abs(careView.get().scale - APARTMENT_ZOOM) < .001);
    };
    const snap = (dx: number, dy: number) => {
      'worklet';
      if (!careView || !stops || !onArrive) return;
      const destination = nearestApartmentStop(stops, dx, dy);
      const target = { x: resting.x + destination.x, y: resting.y + destination.y, scale: resting.scale };
      careView.set(withTiming(target, { duration: reduceMotion ? 0 : 210 }, finished => {
        'worklet';
        if (finished && (destination.x || destination.y)) scheduleOnRN(onArrive, destination.id);
      }));
    };
    // A deliberate gesture takes control for the rest of this care action.
    const releaseFocus = () => {
      'worklet';
      if (careView && careView.get().scale > (stops ? APARTMENT_ZOOM : 1)) careView.set(withTiming(WIDE_VIEW, { duration: 280 }));
    };
    const pinch = Gesture.Pinch().enabled(enabled).onStart(event => {
      swiping.set(undefined);
      traveling.set(false);
      if (fit && careView && careView.get().scale <= APARTMENT_ZOOM + .001) {
        cancelAnimation(careView);
        pinchLens.set(careView.get());
      } else {
        pinchLens.set(undefined);
        releaseFocus();
      }
      cancelAnimation(x); cancelAnimation(y); cancelAnimation(scale);
      start.set({ x: x.get() / frameScale, y: y.get() / frameScale, scale: scale.get(), focalX: (event.focalX - width / 2) / frameScale, focalY: (event.focalY - height / 2 - frameY) / frameScale });
    }).onUpdate(event => {
      const initial = start.get(), lens = pinchLens.get();
      const fx = (event.focalX - width / 2) / frameScale, fy = (event.focalY - height / 2 - frameY) / frameScale;
      if (lens && fit && stops && careView) {
        // Below 1× widen the native camera. Shrinking the viewport itself
        // would reveal empty margins instead of the rest of the apartment.
        const total = lens.scale * initial.scale;
        const next = total * event.scale;
        if (next < resting.scale || lens.scale < resting.scale - .001) {
          const zoom = Math.min(resting.scale, Math.max(fit.scale, next));
          const ratio = zoom / total;
          careView.set(clampApartmentFrame({
            x: fx + (initial.x + lens.x * initial.scale - initial.focalX) * ratio,
            y: fy + (initial.y + lens.y * initial.scale - initial.focalY) * ratio,
            scale: zoom,
          }, fit, resting, stops));
          x.set(0); y.set(0); scale.set(1);
          return;
        }
        const frame = careView.get();
        if (frame.scale !== resting.scale || frame.x !== resting.x || frame.y !== resting.y) careView.set(resting);
      }
      const camera = pinchRoomCamera(initial, event.scale, fx, fy, width, height);
      x.set(camera.x * frameScale); y.set(camera.y * frameScale); scale.set(camera.scale);
    }).onFinalize(() => {
      const frame = careView?.get();
      if (pinchLens.get() && frame && frame.scale >= resting.scale - .001 && scale.get() === 1) {
        snap(frame.x - resting.x, frame.y - resting.y);
      }
      pinchLens.set(undefined);
      scheduleOnRN(setZoom, scale.get());
    });
    const pan = Gesture.Pan().enabled(enabled && panEnabled).minDistance(PAN_START_DISTANCE).maxPointers(1)
      .manualActivation(true).onTouchesDown((event, manager) => {
        panning.set(false);
        swiping.set(undefined);
        const touch = event.allTouches[0];
        const hit = ball?.get();
        if (hit && touch && event.allTouches.length === 1 && !reduceMotion && onSwipe) {
          const focus = careView?.get() ?? WIDE_VIEW;
          const dx = touch.x - width / 2 - x.get() - (focus.x + hit.x * focus.scale) * scale.get();
          const dy = touch.y - height / 2 - y.get() - (focus.y + hit.y * focus.scale) * scale.get();
          if (Math.hypot(dx, dy) <= 28) swiping.set(hit.id);
        }
        // Release native item buttons immediately at normal zoom, rather than
        // leaving a manual recognizer pending until the finger moves.
        if (!swiping.get() && !canExplore() && scale.get() <= 1.001) { manager.fail(); return; }
        if (touch) touchStart.set({ x: touch.x, y: touch.y });
      }).onTouchesMove((event, manager) => {
        // Re-activating an active iOS pan resets its native recognizer to Began.
        if (panning.get()) return;
        // At 1× the surrounding page owns scrolling. A tap never activates pan.
        if (!swiping.get() && !canExplore() && scale.get() <= 1.001) manager.fail();
        else if (event.numberOfTouches === 1) {
          const touch = event.allTouches[0];
          if (touch && Math.hypot(touch.x - touchStart.get().x, touch.y - touchStart.get().y) >= PAN_START_DISTANCE) {
            panning.set(true);
            manager.activate();
          }
        }
      }).onTouchesUp((_, manager) => {
        // A zoomed tap never became a pan. Resolve it on release so UIKit can
        // open the menu without waiting for this recognizer to time out.
        if (!panning.get()) manager.fail();
      }).onStart(() => {
        panning.set(true);
        if (swiping.get() || pinchLens.get()) return;
        if (canExplore() && careView) {
          cancelAnimation(careView);
          const frame = careView.get();
          panStart.set({ x: frame.x - resting.x, y: frame.y - resting.y });
          traveling.set(true);
          return;
        }
        releaseFocus();
        cancelAnimation(x); cancelAnimation(y);
        panStart.set({ x: x.get(), y: y.get() });
      }).onUpdate(event => {
        if (swiping.get() || pinchLens.get()) return;
        if (traveling.get() && stops && careView) {
          const zoom = careView.get().scale;
          if (fit && zoom < resting.scale - .001) {
            careView.set(clampApartmentFrame({ x: resting.x + panStart.get().x + event.translationX,
              y: resting.y + panStart.get().y + event.translationY, scale: zoom }, fit, resting, stops));
            return;
          }
          const offset = dragApartment(stops, panStart.get().x + event.translationX, panStart.get().y + event.translationY);
          careView.set({ x: resting.x + offset.x, y: resting.y + offset.y, scale: resting.scale });
          return;
        }
        const camera = clampRoomCamera(panStart.get().x + event.translationX, panStart.get().y + event.translationY, scale.get(), width, height);
        x.set(camera.x); y.set(camera.y);
      }).onFinalize((event, success) => {
        if (traveling.get() && stops && careView && onArrive) {
          traveling.set(false);
          const frame = careView.get();
          if (fit && frame.scale < resting.scale - .001) return;
          const dx = frame.x - resting.x, dy = frame.y - resting.y;
          // A short deliberate fling can finish the trip. A cancelled gesture
          // returns to the current room and never dispatches a visit.
          const coast = success && Math.hypot(dx, dy) > 22 ? Math.min(.13, width * .27 / Math.max(1, Math.hypot(event.velocityX, event.velocityY))) : 0;
          snap(success ? dx + event.velocityX * coast : 0, success ? dy + event.velocityY * coast : 0);
          return;
        }
        const id = swiping.get();
        if (success && id && onSwipe && ball?.get()?.id === id) {
          const dx = event.x - touchStart.get().x, dy = event.y - touchStart.get().y;
          if (Math.hypot(dx, dy) >= 9)
            scheduleOnRN(onSwipe, id, dx, dy, Math.hypot(event.velocityX, event.velocityY));
        }
        swiping.set(undefined);
        panning.set(false);
      });
    return Gesture.Simultaneous(pinch, pan);
  }, [stops, onArrive, fit, pinchLens, traveling, ball, careView, enabled, frameScale, frameY, height, onSwipe, panEnabled, panning, panStart, reduceMotion, scale, start, swiping, touchStart, width, x, y]);
  return { x, y, scale, zoom, reset, gesture };
}

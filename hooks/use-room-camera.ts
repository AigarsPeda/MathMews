import { useCallback, useEffect, useMemo, useState } from 'react';
import { Gesture } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import { cancelAnimation, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import {
  apartmentBoundary, apartmentCoast, apartmentFrame, apartmentRelease, APARTMENT_PAN_DISTANCE, APARTMENT_ZOOM, clampApartmentFrame,
  dragApartment, dragZoomedApartment, nearestApartmentStop, type ApartmentStop, clampRoomCamera, pinchRoomCamera, WIDE_VIEW, type CareView,
} from '@/utils/room-camera';

const PAN_START_DISTANCE = 4;

function panTime() {
  'worklet';
  return performance.now();
}

function coastEasing(t: number) {
  'worklet';
  return 1 - (1 - t) ** 2;
}

export type BallHit = { id: string; x: number; y: number };
export type BallSwipe = (id: string, dx: number, dy: number, speed: number) => void;

/** Gestures live on the unscaled viewport so the artwork and its hit targets move together. */
export function useRoomCamera(width: number, height: number, enabled: boolean, reduceMotion: boolean, panEnabled = true, frameScale = 1, frameY = 0, careView?: SharedValue<CareView>, ball?: SharedValue<BallHit | undefined>, onSwipe?: BallSwipe,
  stops?: ApartmentStop[], onArrive?: (id: ApartmentStop['id'], zoom: number) => void, fit?: CareView) {
  const [zoom, setZoom] = useState(1);
  const x = useSharedValue(0), y = useSharedValue(0), scale = useSharedValue(1);
  const start = useSharedValue({ x: 0, y: 0, scale: 1, focalX: 0, focalY: 0 });
  const panStart = useSharedValue({ x: 0, y: 0, manualX: 0, manualY: 0 });
  const touchStart = useSharedValue({ x: 0, y: 0 });
  const panning = useSharedValue(false);
  const swiping = useSharedValue<string | undefined>(undefined);
  const traveling = useSharedValue(false);
  const lastMove = useSharedValue({ x: 0, y: 0, at: 0, dx: 0, dy: 0 });
  const boundary = useMemo(() => stops ? apartmentBoundary(stops) : [], [stops]);
  const pinchLens = useSharedValue<CareView | undefined>(undefined);
  const centerAtZoom = useCallback((value: number) => {
    x.set(0); y.set(0); scale.set(value); setZoom(value);
  }, [scale, x, y]);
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
      return !!stops && !!onArrive && !!careView
        && (fit ? careView.get().scale <= APARTMENT_ZOOM + .001 : Math.abs(careView.get().scale - APARTMENT_ZOOM) < .001);
    };
    const snap = (destination: ApartmentStop, offset: { x: number; y: number } = destination, duration = 180, glide = 0) => {
      'worklet';
      if (!careView || !onArrive) return;
      const target = { x: resting.x + offset.x, y: resting.y + offset.y, scale: resting.scale };
      // Blend smoothstep with ease-out so a flick keeps moving at lift-off.
      const easing = (t: number) => {
        'worklet';
        return t * t * (3 - 2 * t) + 2 * glide * t * (1 - t) * (1 - t);
      };
      const timing = { duration: reduceMotion ? 0 : duration, easing };
      const changing = !!(destination.x || destination.y);
      if (changing && scale.get() > 1) {
        x.set(withTiming(0, timing)); y.set(withTiming(0, timing));
      }
      careView.set(withTiming(target, timing, finished => {
        'worklet';
        if (finished && changing) scheduleOnRN(onArrive, destination.id, scale.get());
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
          }, fit, resting, boundary));
          x.set(0); y.set(0); scale.set(1);
          return;
        }
        // A partial pan is part of the framing. Preserve it when switching
        // to detail zoom so the content under the fingers doesn't jump.
        if (careView.get().scale !== lens.scale) careView.set(lens);
      }
      const camera = pinchRoomCamera(initial, event.scale, fx, fy, width, height);
      x.set(camera.x * frameScale); y.set(camera.y * frameScale); scale.set(camera.scale);
    }).onFinalize(() => {
      const frame = careView?.get();
      const lens = pinchLens.get();
      if (lens && lens.scale < resting.scale - .001 && stops && frame && frame.scale >= resting.scale - .001 && scale.get() === 1) {
        snap(nearestApartmentStop(stops, frame.x - resting.x, frame.y - resting.y));
      }
      pinchLens.set(undefined);
      scheduleOnRN(setZoom, scale.get());
    });
    const moveApartment = (point: { x: number; y: number }) => {
      'worklet';
      if (!careView) return;
      // iOS can zero native translation at activation, losing most of a
      // short flick. The detector itself never moves, so use its coordinates.
      if (!traveling.get()) {
        cancelAnimation(careView);
        cancelAnimation(x); cancelAnimation(y);
        const frame = careView.get();
        panStart.set({ x: frame.x - resting.x, y: frame.y - resting.y, manualX: x.get(), manualY: y.get() });
        lastMove.set({ ...touchStart.get(), at: panTime(), dx: 0, dy: 0 });
        traveling.set(true);
      }
      const last = lastMove.get();
      if (last.x === point.x && last.y === point.y) return;
      const dx = point.x - last.x, dy = point.y - last.y;
      lastMove.set({ x: point.x, y: point.y, at: panTime(), dx, dy });
      // Discard overscroll at the edge so reversing direction works immediately.
      const frame = careView.get();
      if (fit && frame.scale < resting.scale - .001) {
        const next = clampApartmentFrame({ x: frame.x + dx, y: frame.y + dy, scale: frame.scale }, fit, resting, boundary);
        if (next.x !== frame.x || next.y !== frame.y || next.scale !== frame.scale) careView.set(next);
        return;
      }
      const zoom = scale.get(), padding = Math.min(16, width * .04);
      const current = { x: frame.x - resting.x, y: frame.y - resting.y };
      let offset;
      if (zoom > 1) {
        const { lens, detail } = dragZoomedApartment(boundary, current, panStart.get(),
          x.get() + dx, y.get() + dy, zoom, width, height, padding);
        offset = lens;
        x.set(detail.x); y.set(detail.y);
      } else offset = dragApartment(boundary, current.x + dx, current.y + dy, padding);
      // Manual pan or an outward pull at the boundary can leave the lens
      // stationary. Avoid waking the apartment overlays for the same frame.
      const nextX = resting.x + offset.x, nextY = resting.y + offset.y;
      if (frame.x !== nextX || frame.y !== nextY || frame.scale !== resting.scale)
        careView.set({ x: nextX, y: nextY, scale: resting.scale });
    };
    const pan = Gesture.Pan().enabled(enabled && panEnabled).minDistance(stops ? APARTMENT_PAN_DISTANCE : PAN_START_DISTANCE).maxPointers(1)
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
        if (event.numberOfTouches !== 1) return;
        const touch = event.allTouches[0], down = touchStart.get();
        if (panning.get()) {
          if (touch && traveling.get() && !pinchLens.get()) moveApartment(touch);
          return;
        }
        const explore = canExplore();
        const threshold = explore && !swiping.get() ? APARTMENT_PAN_DISTANCE : PAN_START_DISTANCE;
        if (!touch || Math.hypot(touch.x - down.x, touch.y - down.y) < threshold) return;
        if (!swiping.get() && !explore && scale.get() <= 1.001) { manager.fail(); return; }
        // Native activation can take another frame. Apply the first drag
        // now and request activation only once, even on a very fast swipe.
        panning.set(true);
        if (explore && !swiping.get() && !pinchLens.get()) moveApartment(touch);
        manager.activate();
      }).onTouchesUp((_, manager) => {
        // A zoomed tap never became a pan. Resolve it on release so UIKit can
        // open the menu without waiting for this recognizer to time out.
        if (!panning.get()) manager.fail();
      }).onStart(event => {
        panning.set(true);
        if (swiping.get() || pinchLens.get()) return;
        if (traveling.get()) return;
        if (canExplore()) return moveApartment(event);
        releaseFocus();
        cancelAnimation(x); cancelAnimation(y);
        panStart.set({ x: x.get(), y: y.get(), manualX: 0, manualY: 0 });
      }).onUpdate(event => {
        if (swiping.get() || pinchLens.get()) return;
        if (traveling.get()) return moveApartment(event);
        const camera = clampRoomCamera(panStart.get().x + event.translationX, panStart.get().y + event.translationY, scale.get(), width, height);
        x.set(camera.x); y.set(camera.y);
      }).onFinalize((event, success) => {
        panning.set(false);
        if (traveling.get()) {
          if (!stops || !careView || !onArrive) { traveling.set(false); return; }
          const idleMs = panTime() - lastMove.get().at;
          if (success) moveApartment(event);
          traveling.set(false);
          const frame = careView.get();
          if (!success) {
            if (frame.scale >= resting.scale - .001) {
              const prior = panStart.get();
              if (scale.get() > 1) {
                const duration = reduceMotion ? 0 : 140;
                x.set(withTiming(prior.manualX, { duration })); y.set(withTiming(prior.manualY, { duration }));
              }
              snap(nearestApartmentStop(stops, 0, 0), prior, 140);
            }
            return;
          }
          const down = touchStart.get();
          // Native velocity can still point the old way after a sharp turn.
          const last = lastMove.get();
          const aligned = last.dx * event.velocityX + last.dy * event.velocityY > 0;
          const coast = aligned ? apartmentCoast(width, Math.hypot(event.x - down.x, event.y - down.y),
            event.velocityX, event.velocityY, idleMs) : { x: 0, y: 0 };
          if (fit && frame.scale < resting.scale - .001) {
            if (!reduceMotion && (coast.x || coast.y)) {
              const next = clampApartmentFrame({ x: frame.x + coast.x, y: frame.y + coast.y, scale: frame.scale }, fit, resting, boundary);
              careView.set(withTiming(next, { duration: 180, easing: coastEasing }));
            }
            return;
          }
          const end = { x: frame.x - resting.x, y: frame.y - resting.y };
          const zoom = scale.get();
          const release = apartmentRelease(stops, width, end, { x: coast.x / zoom, y: coast.y / zoom }, boundary, zoom);
          snap(release.destination, release.target, release.duration, release.glide);
          return;
        }
        const id = swiping.get();
        if (success && id && onSwipe && ball?.get()?.id === id) {
          const dx = event.x - touchStart.get().x, dy = event.y - touchStart.get().y;
          if (Math.hypot(dx, dy) >= 9)
            scheduleOnRN(onSwipe, id, dx, dy, Math.hypot(event.velocityX, event.velocityY));
        }
        swiping.set(undefined);
      });
    return Gesture.Simultaneous(pinch, pan);
  }, [stops, boundary, lastMove, onArrive, fit, pinchLens, traveling, ball, careView, enabled, frameScale, frameY, height, onSwipe, panEnabled, panning, panStart, reduceMotion, scale, start, swiping, touchStart, width, x, y]);
  return { x, y, scale, zoom, reset, centerAtZoom, gesture };
}

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useAnimationActivity } from '@/hooks/use-animation-activity';
import { reportAppError } from '@/lib/app-diagnostics';

/** Only a foreground interval without a new loading milestone counts as a stall. */
export function useSceneLoadStalled(ready: boolean, stage: number, scope: string) {
  const [expiredWindow, setExpiredWindow] = useState<object>();
  const { active } = useAnimationActivity();
  // Each foreground visit gets its own deadline. A stale timer cannot fail a resumed scene.
  // Preparing an entire apartment can span multiple deadlines. Each
  // completed loading phase gets a fresh stall timer, ordinary renders do not.
  const loadingWindow = useMemo(() => ({ active, stage }), [active, stage]);
  useEffect(() => {
    if (ready || !active) return;
    const timer = setTimeout(() => setExpiredWindow(loadingWindow), 20000);
    return () => clearTimeout(timer);
  }, [active, loadingWindow, ready]);
  const stalled = active && expiredWindow === loadingWindow && !ready;
  useEffect(() => {
    if (stalled) reportAppError(scope, `No 3D loading progress for 20 seconds at stage ${stage}`);
  }, [scope, stage, stalled]);
  return stalled;
}

/** Release the pending scene and use its fallback. Native errors still reach RecoveryBoundary. */
export function SceneLoadGuard({ ready, children, stage, scope, onStall }: {
  ready: boolean; children: ReactNode; stage: number; scope: string; onStall: () => void;
}) {
  const stalled = useSceneLoadStalled(ready, stage, scope);
  useEffect(() => {
    if (stalled) onStall();
  }, [onStall, stalled]);
  return stalled ? null : children;
}

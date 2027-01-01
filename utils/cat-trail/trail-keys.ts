import { getWalletEnvironment } from '@/services/wallet/environment';

// Each route has a bounded record, even on Android with its per-row read limit.
// Fixed slots also let account deletion remove a damaged library without reading it.
export const TRAIL_LIMIT = 20;
export function trailKeys(userId: string | null, environment = getWalletEnvironment()) {
  const list = '@mathmews/cat-trails:' + environment + ':' + (userId ?? 'guest');
  return [list, ...Array.from({ length: TRAIL_LIMIT }, (_, slot) => list + '/' + slot)];
}

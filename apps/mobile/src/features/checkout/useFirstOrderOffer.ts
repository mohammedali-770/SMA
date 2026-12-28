import { useCallback, useEffect, useRef, useState } from 'react';

import { firstOrderGift } from '../../services/api';
import type { FirstOrderOffer } from './firstOrderGift';

/**
 * The first-order gift for the signed-in customer, or for a visitor. A failed
 * read keeps what is held; a changed account starts from nothing. `refresh`
 * answers what it read: null = no gift, undefined = could not be read.
 */
export function useFirstOrderOffer(userId: string | null) {
  const [held, setHeld] = useState<{ for: string | null; offer: FirstOrderOffer | null } | null>(null);
  // A late answer never overwrites a newer one, nor another account's.
  const seq = useRef(0);
  const refresh = useCallback(async () => {
    const mine = ++seq.current;
    const offer = await firstOrderGift.offer();
    if (offer !== undefined && mine === seq.current) setHeld({ for: userId, offer });
    return offer;
  }, [userId]);
  useEffect(() => {
    void refresh();
    return () => {
      seq.current += 1;
    };
  }, [refresh]);
  return { offer: held && held.for === userId ? held.offer : null, refresh };
}

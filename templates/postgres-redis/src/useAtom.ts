import { useState, useEffect } from "react";
import type { LiveValue, SubscriptionResult } from "@typhoon/client";

/**
 * React hook for subscribing to a typhoon LiveValue or Stream. Returns the
 * current SubscriptionResult, which includes `data`, `status`, and connection
 * state. The `liveValue` reference should be stable across renders.
 */
export function useLiveValue<T>(liveValue: LiveValue<T>): SubscriptionResult<T> {
  const [state, setState] = useState<SubscriptionResult<T>>(() =>
    liveValue.getSnapshot(),
  );

  useEffect(() => {
    const unsubscribe = liveValue.subscribe(setState);
    return unsubscribe;
  }, [liveValue]);

  return state;
}

// Convenience alias.
export const useAtom = useLiveValue;

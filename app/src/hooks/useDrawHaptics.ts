import { useEffect, useRef } from "react";
import type { DeviceStatus } from "./useDeviceStatus";

/** Short vibration cues on draw start/end (no-op where unsupported). */
export function useDrawHaptics(status: DeviceStatus | null) {
  const prevRef = useRef(false);

  useEffect(() => {
    const inProgress = status?.isHitInProgress ?? false;
    if (inProgress !== prevRef.current) {
      prevRef.current = inProgress;
      navigator.vibrate?.(inProgress ? 12 : 6);
    }
  }, [status?.isHitInProgress]);
}

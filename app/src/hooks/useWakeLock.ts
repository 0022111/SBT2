import { useState, useEffect, useCallback, useRef } from "react";

/** Keep the screen on while enabled (and re-acquire on tab refocus). */
export function useWakeLock() {
  const [enabled, setEnabled] = useState(false);
  const [active, setActive] = useState(false);
  const lockRef = useRef<WakeLockSentinel | null>(null);

  const supported =
    typeof navigator !== "undefined" && "wakeLock" in navigator;

  const acquire = useCallback(async () => {
    if (!supported) return;
    try {
      const lock = await navigator.wakeLock.request("screen");
      lockRef.current = lock;
      setActive(true);
      lock.addEventListener("release", () => setActive(false));
    } catch {
      setActive(false);
    }
  }, [supported]);

  useEffect(() => {
    if (!enabled) return;

    // setState inside acquire() happens after an await, not synchronously
    // eslint-disable-next-line react-hooks/set-state-in-effect
    acquire();
    const onVisible = () => {
      if (document.visibilityState === "visible") acquire();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      // the sentinel's "release" event resets `active`
      lockRef.current?.release().catch(() => {});
      lockRef.current = null;
    };
  }, [enabled, acquire]);

  return { supported, enabled, active, setEnabled };
}

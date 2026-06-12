import { useState, useEffect, useRef, useCallback } from "react";
import {
  SessionBuilder,
  loadSessions,
  saveSession,
  clearSessions,
  type SessionRecord,
} from "../core/sessions";
import type { DeviceStatus } from "./useDeviceStatus";

interface TrackerInput {
  status: DeviceStatus | null;
  effectiveTempC: number;
  deviceName: string;
  isDemo: boolean;
  connected: boolean;
}

/**
 * Converts the live status stream into persistent session records:
 * a session spans heater-on → heater-off, hits come from the hit detector.
 */
export function useSessionTracker({
  status,
  effectiveTempC,
  deviceName,
  isDemo,
  connected,
}: TrackerInput) {
  const [sessions, setSessions] = useState<SessionRecord[]>(loadSessions);
  const [liveSession, setLiveSession] = useState<{
    startedAt: number;
    hitCount: number;
    currentHitStart: number | null;
  } | null>(null);

  const builderRef = useRef<SessionBuilder | null>(null);

  const finalize = useCallback(() => {
    const builder = builderRef.current;
    builderRef.current = null;
    setLiveSession(null);
    if (!builder) return;
    const record = builder.finalize();
    if (record) setSessions(saveSession(record));
  }, []);

  // The status stream is an external event source; mirroring it into React
  // state from this effect is intentional.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (!connected || !status) {
      finalize();
      return;
    }

    if (status.isHeating) {
      if (!builderRef.current) {
        builderRef.current = new SessionBuilder(deviceName || "Device", isDemo);
      }
      builderRef.current.sample(status.isHitInProgress, effectiveTempC);
      setLiveSession({
        startedAt: builderRef.current.startedAt,
        hitCount: builderRef.current.hitCount,
        currentHitStart: builderRef.current.currentHitStart,
      });
    } else {
      finalize();
    }
  }, [status, connected, deviceName, isDemo, effectiveTempC, finalize]);
  /* eslint-enable react-hooks/set-state-in-effect */

  // Flush an in-flight session if the app unmounts mid-heat
  useEffect(() => finalize, [finalize]);

  const clearHistory = useCallback(() => {
    clearSessions();
    setSessions([]);
  }, []);

  return { sessions, liveSession, clearHistory };
}

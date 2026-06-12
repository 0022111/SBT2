import { useState, useEffect, useCallback, useRef } from "react";
import {
  freshBowl,
  accumulate,
  estimateHitsLeft,
  loadBowl,
  saveBowl,
  loadBowlHistory,
  archiveBowl,
  type BowlState,
  type BowlRecord,
  type BowlSize,
} from "../core/extraction";
import type { DeviceStatus } from "./useDeviceStatus";

const SAVE_EVERY_MS = 5_000;
const MIN_ARCHIVE_EXTRACTED = 0.05;

/**
 * Tracks the current bowl's extraction from the live status stream.
 * Demo sessions get an in-memory bowl and never touch the real one.
 */
export function useBowl(
  status: DeviceStatus | null,
  effectiveTempC: number,
  isDemo: boolean
) {
  const [bowl, setBowl] = useState<BowlState>(() =>
    isDemo ? freshBowl() : loadBowl()
  );
  const [bowlHistory, setBowlHistory] = useState<BowlRecord[]>(() =>
    isDemo ? [] : loadBowlHistory()
  );

  const lastSampleRef = useRef<number | null>(null);
  const prevDrawRef = useRef(false);
  const lastSavedRef = useRef(0);

  // Integrates the external status stream into the bowl estimate; the
  // synchronous setState is intentional.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (!status || !status.isHeating) {
      lastSampleRef.current = null;
      prevDrawRef.current = false;
      return;
    }

    const now = Date.now();
    const last = lastSampleRef.current;
    lastSampleRef.current = now;
    // clamp so a suspended tab doesn't dump phantom hours into the model
    const dtSec = last == null ? 0 : Math.min(2.5, (now - last) / 1000);
    const tempC = status.currentTemp ?? effectiveTempC;
    const drawStarted = status.isHitInProgress && !prevDrawRef.current;
    prevDrawRef.current = status.isHitInProgress;

    setBowl((prev) => {
      const next = accumulate(prev, dtSec, tempC, status.isHitInProgress);
      return drawStarted ? { ...next, hits: next.hits + 1 } : next;
    });
  }, [status, effectiveTempC]);
  /* eslint-enable react-hooks/set-state-in-effect */

  // throttled persistence
  useEffect(() => {
    if (isDemo) return;
    const now = Date.now();
    if (now - lastSavedRef.current < SAVE_EVERY_MS) return;
    lastSavedRef.current = now;
    saveBowl(bowl);
  }, [bowl, isDemo]);

  const newBowl = useCallback(() => {
    const finished = bowl;
    const next = freshBowl(finished.size);
    if (finished.extracted >= MIN_ARCHIVE_EXTRACTED) {
      const record: BowlRecord = {
        startedAt: finished.startedAt,
        endedAt: Date.now(),
        extracted: finished.extracted,
        hits: finished.hits,
        size: finished.size,
      };
      setBowlHistory(isDemo ? (h) => [...h, record] : archiveBowl(record));
    }
    setBowl(next);
    if (!isDemo) saveBowl(next);
    navigator.vibrate?.(8);
  }, [bowl, isDemo]);

  const setBowlSize = useCallback(
    (size: BowlSize) => {
      setBowl((prev) => {
        const next = { ...prev, size };
        if (!isDemo) saveBowl(next);
        return next;
      });
    },
    [isDemo]
  );

  const estHitsLeft = estimateHitsLeft(bowl, effectiveTempC);

  return { bowl, bowlHistory, estHitsLeft, newBowl, setBowlSize };
}

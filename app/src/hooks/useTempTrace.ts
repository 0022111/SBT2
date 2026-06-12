import { useState, useEffect } from "react";
import type { DeviceStatus } from "./useDeviceStatus";

export interface TracePoint {
  t: number;
  currentC: number | null;
  targetC: number;
}

const MAX_POINTS = 400; // ~3.3 min at the 500ms poll rate

/**
 * Rolling buffer of recent temperature samples (for the trace chart and
 * the heat-rate/ETA estimate).
 */
export function useTempTrace(
  status: DeviceStatus | null,
  effectiveTempC: number
) {
  const [trace, setTrace] = useState<TracePoint[]>([]);

  // Mirrors the external status stream into the buffer; the synchronous
  // setState is intentional.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (!status) {
      setTrace([]);
      return;
    }
    const point: TracePoint = {
      t: Date.now(),
      currentC: status.currentTemp,
      targetC: effectiveTempC,
    };
    setTrace((prev) => [...prev.slice(-(MAX_POINTS - 1)), point]);
  }, [status, effectiveTempC]);
  /* eslint-enable react-hooks/set-state-in-effect */

  /** °C per second over the last few seconds; null when unknown/flat. */
  const heatRate = (() => {
    const last = trace[trace.length - 1];
    if (!last || last.currentC == null) return null;
    // window anchored to the newest sample, so this stays pure per render
    const recent = trace.filter(
      (p) => p.currentC != null && last.t - p.t < 7000
    );
    if (recent.length < 4) return null;
    const first = recent[0];
    const dt = (last.t - first.t) / 1000;
    if (dt < 2) return null;
    return (last.currentC - first.currentC!) / dt;
  })();

  /** Seconds until the chamber reaches the setpoint; null when n/a. */
  const etaSeconds = (() => {
    if (!status?.isHeating || status.setpointReached) return null;
    if (status.currentTemp == null || heatRate == null || heatRate < 0.3)
      return null;
    const remaining = effectiveTempC - status.currentTemp;
    if (remaining <= 0) return null;
    return Math.round(remaining / heatRate);
  })();

  return { trace, heatRate, etaSeconds };
}

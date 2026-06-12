import { useState, useEffect, useCallback, useRef } from "react";
import {
  BUILTIN_FLOWS,
  flowTempForHits,
  flowProgress,
  loadCustomFlow,
  saveCustomFlow,
  type FlowPlan,
} from "../core/flow";
import { HeaterMode } from "../core/protocol";
import type { DeviceStatus } from "./useDeviceStatus";

interface FlowInput {
  status: DeviceStatus | null;
  liveSession: { hitCount: number; currentHitStart: number | null } | null;
  setTargetTemp: (c: number) => Promise<void>;
  setHeaterMode: (mode: number) => Promise<void>;
}

/** Hits that have fully completed (the in-progress one doesn't count yet). */
const completedHits = (
  s: { hitCount: number; currentHitStart: number | null } | null
): number => (s ? s.hitCount - (s.currentHitStart !== null ? 1 : 0) : 0);

/**
 * Runs a guided temperature flow: when active, watches completed hits and
 * pushes the prescribed setpoint to the device at each step boundary.
 */
export function useFlow({
  status,
  liveSession,
  setTargetTemp,
  setHeaterMode,
}: FlowInput) {
  const [activeFlow, setActiveFlow] = useState<FlowPlan | null>(null);
  const [customFlow, setCustomFlow] = useState<FlowPlan>(loadCustomFlow);
  const [startHits, setStartHits] = useState(0);
  const lastAppliedRef = useRef<number | null>(null);

  const startFlow = useCallback(
    (plan: FlowPlan) => {
      setStartHits(completedHits(liveSession));
      lastAppliedRef.current = plan.startC;
      setActiveFlow(plan);
      setTargetTemp(plan.startC);
      if (!status?.isHeating) setHeaterMode(HeaterMode.ON);
    },
    [liveSession, status?.isHeating, setTargetTemp, setHeaterMode]
  );

  const stopFlow = useCallback(() => setActiveFlow(null), []);

  const updateCustomFlow = useCallback((patch: Partial<FlowPlan>) => {
    const next = saveCustomFlow(patch);
    setCustomFlow(next);
    // keep a running custom flow in sync with its new shape
    setActiveFlow((active) => (active?.id === "custom" ? next : active));
  }, []);

  const hitsSinceStart = activeFlow
    ? Math.max(0, completedHits(liveSession) - startHits)
    : 0;

  // advance the setpoint at step boundaries
  useEffect(() => {
    if (!activeFlow || !status?.isHeating) return;
    const temp = flowTempForHits(activeFlow, hitsSinceStart);
    if (temp !== lastAppliedRef.current) {
      lastAppliedRef.current = temp;
      setTargetTemp(temp);
      navigator.vibrate?.([15, 70, 15]); // step-up cue
    }
  }, [activeFlow, hitsSinceStart, status?.isHeating, setTargetTemp]);

  // Flows end with the session; mirroring the heater stream into state
  // synchronously here is intentional.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (activeFlow && status && !status.isHeating) setActiveFlow(null);
  }, [activeFlow, status]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const progress = activeFlow ? flowProgress(activeFlow, hitsSinceStart) : null;

  return {
    flows: [...BUILTIN_FLOWS, customFlow],
    activeFlow,
    flowProgress: progress,
    flowHits: hitsSinceStart,
    startFlow,
    stopFlow,
    customFlow,
    updateCustomFlow,
  };
}

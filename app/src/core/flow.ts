/**
 * Session flows — guided temperature stepping.
 *
 * A flow starts at a base temperature and raises the setpoint by a fixed
 * step every N hits, capped at a max. The classic way to ride one bowl
 * through its full flavor-to-clouds range without touching the dial.
 */

import { clampTempC } from "./protocol";

export interface FlowPlan {
  id: string;
  name: string;
  /** short human description, e.g. "175 → 200 · +5° / 2 hits" */
  startC: number;
  stepC: number;
  everyHits: number;
  maxC: number;
}

export const BUILTIN_FLOWS: FlowPlan[] = [
  { id: "stairway", name: "Stairway", startC: 175, stepC: 5, everyHits: 2, maxC: 200 },
  { id: "slow-burn", name: "Slow Burn", startC: 168, stepC: 3, everyHits: 1, maxC: 192 },
  { id: "send-it", name: "Send It", startC: 185, stepC: 7, everyHits: 1, maxC: 210 },
];

/** Setpoint a flow prescribes after `hitsSinceStart` completed hits. */
export function flowTempForHits(plan: FlowPlan, hitsSinceStart: number): number {
  const steps = Math.floor(Math.max(0, hitsSinceStart) / plan.everyHits);
  return clampTempC(Math.min(plan.maxC, plan.startC + steps * plan.stepC));
}

export function flowStepCount(plan: FlowPlan): number {
  return Math.ceil((plan.maxC - plan.startC) / plan.stepC);
}

/** 1-based step currently active; total in `flowStepCount` + 1 levels. */
export function flowProgress(
  plan: FlowPlan,
  hitsSinceStart: number
): { level: number; levels: number; hitsToNext: number | null; atMax: boolean } {
  const levels = flowStepCount(plan) + 1;
  const temp = flowTempForHits(plan, hitsSinceStart);
  const level = Math.min(
    levels,
    Math.floor((temp - plan.startC) / plan.stepC) + 1
  );
  const atMax = temp >= plan.maxC;
  const hitsToNext = atMax
    ? null
    : plan.everyHits - (hitsSinceStart % plan.everyHits);
  return { level, levels, hitsToNext, atMax };
}

/* ── custom flow persistence ── */

const STORAGE_KEY = "sbt2.v2.customFlow";

export const DEFAULT_CUSTOM_FLOW: FlowPlan = {
  id: "custom",
  name: "Custom",
  startC: 180,
  stepC: 5,
  everyHits: 2,
  maxC: 205,
};

export function loadCustomFlow(): FlowPlan {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_CUSTOM_FLOW;
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_CUSTOM_FLOW,
      ...parsed,
      id: "custom",
      name: "Custom",
    };
  } catch {
    return DEFAULT_CUSTOM_FLOW;
  }
}

export function saveCustomFlow(plan: Partial<FlowPlan>): FlowPlan {
  const next: FlowPlan = {
    ...loadCustomFlow(),
    ...plan,
    id: "custom",
    name: "Custom",
  };
  next.startC = clampTempC(next.startC);
  next.maxC = clampTempC(Math.max(next.startC, next.maxC));
  next.stepC = Math.min(20, Math.max(1, Math.round(next.stepC)));
  next.everyHits = Math.min(10, Math.max(1, Math.round(next.everyHits)));
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

import { describe, it, expect, beforeEach } from "vitest";
import {
  flowTempForHits,
  flowProgress,
  flowStepCount,
  loadCustomFlow,
  saveCustomFlow,
  DEFAULT_CUSTOM_FLOW,
  type FlowPlan,
} from "../flow";

const plan: FlowPlan = {
  id: "t",
  name: "Test",
  startC: 175,
  stepC: 5,
  everyHits: 2,
  maxC: 200,
};

describe("flowTempForHits", () => {
  it("starts at the base temperature", () => {
    expect(flowTempForHits(plan, 0)).toBe(175);
    expect(flowTempForHits(plan, 1)).toBe(175);
  });

  it("steps up every N hits", () => {
    expect(flowTempForHits(plan, 2)).toBe(180);
    expect(flowTempForHits(plan, 3)).toBe(180);
    expect(flowTempForHits(plan, 4)).toBe(185);
    expect(flowTempForHits(plan, 6)).toBe(190);
  });

  it("caps at the plan max", () => {
    expect(flowTempForHits(plan, 10)).toBe(200);
    expect(flowTempForHits(plan, 100)).toBe(200);
  });

  it("never exceeds the device range", () => {
    const hot: FlowPlan = { ...plan, startC: 200, stepC: 20, maxC: 260 };
    expect(flowTempForHits(hot, 50)).toBe(210);
  });

  it("tolerates negative input", () => {
    expect(flowTempForHits(plan, -3)).toBe(175);
  });
});

describe("flowProgress", () => {
  it("reports level, total levels and hits to next step", () => {
    expect(flowStepCount(plan)).toBe(5);
    expect(flowProgress(plan, 0)).toEqual({
      level: 1,
      levels: 6,
      hitsToNext: 2,
      atMax: false,
    });
    expect(flowProgress(plan, 1).hitsToNext).toBe(1);
    expect(flowProgress(plan, 2).level).toBe(2);
  });

  it("flags the final level with no next step", () => {
    const p = flowProgress(plan, 10);
    expect(p.atMax).toBe(true);
    expect(p.hitsToNext).toBeNull();
    expect(p.level).toBe(p.levels);
  });
});

describe("custom flow persistence", () => {
  beforeEach(() => localStorage.removeItem("sbt2.v2.customFlow"));

  it("falls back to the default plan", () => {
    expect(loadCustomFlow()).toEqual(DEFAULT_CUSTOM_FLOW);
  });

  it("round-trips saved values", () => {
    saveCustomFlow({ startC: 170, stepC: 4, everyHits: 3, maxC: 198 });
    const loaded = loadCustomFlow();
    expect(loaded.startC).toBe(170);
    expect(loaded.stepC).toBe(4);
    expect(loaded.everyHits).toBe(3);
    expect(loaded.maxC).toBe(198);
  });

  it("sanitizes out-of-range values", () => {
    const saved = saveCustomFlow({ startC: 10, maxC: 400, stepC: 0, everyHits: 99 });
    expect(saved.startC).toBe(40);
    expect(saved.maxC).toBe(210);
    expect(saved.stepC).toBe(1);
    expect(saved.everyHits).toBe(10);
  });

  it("survives corrupt storage", () => {
    localStorage.setItem("sbt2.v2.customFlow", "{nope");
    expect(loadCustomFlow()).toEqual(DEFAULT_CUSTOM_FLOW);
  });
});

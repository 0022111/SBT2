import { describe, it, expect, beforeEach } from "vitest";
import {
  SessionBuilder,
  loadSessions,
  saveSession,
  clearSessions,
  computeStats,
  type SessionRecord,
} from "../sessions";

const T0 = new Date("2026-06-12T18:00:00").getTime();

function makeSession(
  startedAt: number,
  hitTemps: number[],
  hitDurMs = 4000
): SessionRecord {
  return {
    id: `s-${startedAt}`,
    deviceName: "VENTY",
    demo: false,
    startedAt,
    endedAt: startedAt + 5 * 60_000,
    hits: hitTemps.map((tempC, i) => ({
      start: startedAt + i * 30_000,
      durationMs: hitDurMs,
      tempC,
    })),
    peakTempC: Math.max(0, ...hitTemps),
  };
}

beforeEach(() => clearSessions());

describe("SessionBuilder", () => {
  it("records hits from hit-in-progress transitions", () => {
    const b = new SessionBuilder("VENTY", false, T0);
    b.sample(false, 185, T0 + 1000);
    b.sample(true, 190, T0 + 2000); // hit starts (boost active → 190)
    b.sample(true, 190, T0 + 4000);
    b.sample(false, 185, T0 + 6500); // hit ends
    const rec = b.finalize(T0 + 30_000)!;

    expect(rec.hits).toHaveLength(1);
    expect(rec.hits[0].tempC).toBe(190);
    expect(rec.hits[0].durationMs).toBe(4500);
    expect(rec.peakTempC).toBe(190);
  });

  it("closes a hit still open at finalize time", () => {
    const b = new SessionBuilder("VENTY", false, T0);
    b.sample(true, 200, T0 + 1000);
    expect(b.hitCount).toBe(1);
    const rec = b.finalize(T0 + 5000)!;
    expect(rec.hits).toHaveLength(1);
    expect(rec.hits[0].durationMs).toBe(4000);
  });

  it("discards trivial sessions (no hits, under 20s)", () => {
    const b = new SessionBuilder("VENTY", false, T0);
    b.sample(false, 185, T0 + 5000);
    expect(b.finalize(T0 + 8000)).toBeNull();
  });

  it("keeps hit-less sessions that lasted a while", () => {
    const b = new SessionBuilder("VENTY", false, T0);
    b.sample(false, 185, T0 + 25_000);
    expect(b.finalize(T0 + 25_000)).not.toBeNull();
  });
});

describe("session store", () => {
  it("persists and reloads sessions in start order", () => {
    saveSession(makeSession(T0 + 1000, [185]));
    saveSession(makeSession(T0, [190]));
    const loaded = loadSessions();
    expect(loaded).toHaveLength(2);
    expect(loaded[0].startedAt).toBe(T0);
  });

  it("survives corrupt storage", () => {
    localStorage.setItem("sbt2.v2.sessions", "{not json");
    expect(loadSessions()).toEqual([]);
  });
});

describe("computeStats", () => {
  it("computes totals, today counts, averages and favorite temp", () => {
    const yesterday = T0 - 86_400_000;
    saveSession(makeSession(yesterday, [185, 185], 6000));
    saveSession(makeSession(T0, [185, 195, 195, 195], 3000));

    const stats = computeStats(loadSessions(), T0 + 60 * 60_000);
    expect(stats.totalSessions).toBe(2);
    expect(stats.totalHits).toBe(6);
    expect(stats.hitsToday).toBe(4);
    expect(stats.sessionsToday).toBe(1);
    expect(stats.avgHitSeconds).toBeCloseTo(4); // (2×6s + 4×3s)/6
    expect(stats.favoriteTempC).toBe(195);
    expect(stats.avgHitsPerSession).toBe(3);
  });

  it("builds a 7-day series ending today", () => {
    saveSession(makeSession(T0 - 6 * 86_400_000, [185]));
    saveSession(makeSession(T0, [185, 185]));
    const stats = computeStats(loadSessions(), T0);
    expect(stats.dailyHits).toHaveLength(7);
    expect(stats.dailyHits[0].count).toBe(1);
    expect(stats.dailyHits[6].count).toBe(2);
  });

  it("handles empty history", () => {
    const stats = computeStats([], T0);
    expect(stats.totalHits).toBe(0);
    expect(stats.favoriteTempC).toBeNull();
    expect(stats.avgHitSeconds).toBe(0);
  });
});

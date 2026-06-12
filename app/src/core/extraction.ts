/**
 * Bowl extraction model — the app's answer to "how much is left in this
 * chamber?".
 *
 * Heuristic, not lab science, and labeled as such in the UI: vaporization
 * meaningfully starts around 157°C and accelerates toward 210°C; active
 * draws pull far more out than passive convection at temperature. We
 * integrate that over the session into a 0..1 "spent" estimate per bowl,
 * decomposed by temperature zone (flavor / balanced / potent).
 */

export const EXTRACTION_START_C = 157;
const FULL_RATE_C = 210;
const DRAW_MULT = 7; // active draw vs…
const IDLE_MULT = 0.25; // …passive cooking at temperature
const TYPICAL_DRAW_S = 4;
const TYPICAL_GAP_S = 12;

export type BowlSize = "S" | "M" | "L";

/** Capacity in rate-seconds; tuned so a ~200°C bowl lasts ~7-8 draws (M). */
export const BOWL_CAPACITY: Record<BowlSize, number> = {
  S: 120,
  M: 170,
  L: 240,
};

/** Relative extraction rate at a chamber temperature, 0..1. */
export function extractionRate(tempC: number): number {
  if (tempC <= EXTRACTION_START_C) return 0;
  const f = Math.min(
    1,
    (tempC - EXTRACTION_START_C) / (FULL_RATE_C - EXTRACTION_START_C)
  );
  return Math.pow(f, 1.6);
}

/* ── temperature zones ── */

export type ZoneId = "flavor" | "balanced" | "potent";

export interface TempZoneInfo {
  id: ZoneId;
  name: string;
  blurb: string;
}

export function tempZone(tempC: number): TempZoneInfo {
  if (tempC < 178)
    return { id: "flavor", name: "Flavor", blurb: "bright taste, lighter effect" };
  if (tempC < 193)
    return { id: "balanced", name: "Balanced", blurb: "flavor and effect" };
  return { id: "potent", name: "Potent", blurb: "heavy vapor, finisher" };
}

export const ZONE_BOUNDARIES_C = [178, 193] as const;

/* ── bowl state ── */

export interface BowlState {
  startedAt: number;
  /** total spent fraction 0..1 (sum of zones, capped) */
  extracted: number;
  /** spent fraction attributed to each zone */
  zones: Record<ZoneId, number>;
  hits: number;
  size: BowlSize;
}

export interface BowlRecord {
  startedAt: number;
  endedAt: number;
  extracted: number;
  hits: number;
  size: BowlSize;
}

export function freshBowl(size: BowlSize = "M", now = Date.now()): BowlState {
  return {
    startedAt: now,
    extracted: 0,
    zones: { flavor: 0, balanced: 0, potent: 0 },
    hits: 0,
    size,
  };
}

/**
 * Advance the bowl by one status sample: `dtSec` at `tempC`, drawing or
 * not. Pure — returns a new state.
 */
export function accumulate(
  bowl: BowlState,
  dtSec: number,
  tempC: number,
  drawing: boolean
): BowlState {
  const rate = extractionRate(tempC);
  if (rate <= 0 || dtSec <= 0 || bowl.extracted >= 1) return bowl;

  const mult = drawing ? DRAW_MULT : IDLE_MULT;
  const d = Math.min(
    1 - bowl.extracted,
    (rate * dtSec * mult) / BOWL_CAPACITY[bowl.size]
  );
  const zone = tempZone(tempC).id;
  return {
    ...bowl,
    extracted: bowl.extracted + d,
    zones: { ...bowl.zones, [zone]: bowl.zones[zone] + d },
  };
}

/** Estimated draws left at a given temperature; null below the threshold. */
export function estimateHitsLeft(
  bowl: BowlState,
  tempC: number
): number | null {
  const rate = extractionRate(tempC);
  if (rate <= 0) return null;
  const perHit =
    (rate * (DRAW_MULT * TYPICAL_DRAW_S + IDLE_MULT * TYPICAL_GAP_S)) /
    BOWL_CAPACITY[bowl.size];
  return Math.max(0, Math.ceil((1 - bowl.extracted) / perHit));
}

export const BOWL_SPENT_THRESHOLD = 0.9;

/* ── persistence ── */

const BOWL_KEY = "sbt2.v2.bowl";
const HISTORY_KEY = "sbt2.v2.bowls";
const MAX_HISTORY = 200;

export function loadBowl(): BowlState {
  try {
    const raw = localStorage.getItem(BOWL_KEY);
    if (!raw) return freshBowl();
    const parsed = JSON.parse(raw);
    const base = freshBowl(parsed.size === "S" || parsed.size === "L" ? parsed.size : "M");
    return {
      ...base,
      ...parsed,
      zones: { ...base.zones, ...(parsed.zones ?? {}) },
      extracted: Math.min(1, Math.max(0, Number(parsed.extracted) || 0)),
    };
  } catch {
    return freshBowl();
  }
}

export function saveBowl(bowl: BowlState): void {
  try {
    localStorage.setItem(BOWL_KEY, JSON.stringify(bowl));
  } catch {
    // ignore
  }
}

export function loadBowlHistory(): BowlRecord[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function archiveBowl(record: BowlRecord): BowlRecord[] {
  const history = [...loadBowlHistory(), record].slice(-MAX_HISTORY);
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
  } catch {
    // ignore
  }
  return history;
}

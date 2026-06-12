import { describe, it, expect, beforeEach } from "vitest";
import {
  extractionRate,
  tempZone,
  freshBowl,
  accumulate,
  estimateHitsLeft,
  loadBowl,
  saveBowl,
  loadBowlHistory,
  archiveBowl,
  EXTRACTION_START_C,
  type BowlState,
} from "../extraction";

/** Run a simulated session against a bowl: draws + idle gaps at a temp. */
function session(
  bowl: BowlState,
  tempC: number,
  draws: number,
  drawSec = 4,
  gapSec = 12
): BowlState {
  let b = bowl;
  for (let i = 0; i < draws; i++) {
    b = accumulate(b, gapSec, tempC, false);
    b = accumulate(b, drawSec, tempC, true);
  }
  return b;
}

describe("extractionRate", () => {
  it("is zero at and below the vaporization threshold", () => {
    expect(extractionRate(EXTRACTION_START_C)).toBe(0);
    expect(extractionRate(40)).toBe(0);
  });

  it("rises monotonically with temperature and caps at 210", () => {
    expect(extractionRate(170)).toBeGreaterThan(0);
    expect(extractionRate(185)).toBeGreaterThan(extractionRate(170));
    expect(extractionRate(205)).toBeGreaterThan(extractionRate(185));
    expect(extractionRate(210)).toBe(1);
    expect(extractionRate(250)).toBe(1);
  });
});

describe("tempZone", () => {
  it("maps temperatures to flavor / balanced / potent", () => {
    expect(tempZone(170).id).toBe("flavor");
    expect(tempZone(178).id).toBe("balanced");
    expect(tempZone(192).id).toBe("balanced");
    expect(tempZone(193).id).toBe("potent");
    expect(tempZone(210).id).toBe("potent");
  });
});

describe("accumulate", () => {
  it("does nothing below the threshold or with no time", () => {
    const b = freshBowl("M", 0);
    expect(accumulate(b, 10, 150, true)).toBe(b);
    expect(accumulate(b, 0, 200, true)).toBe(b);
  });

  it("draws extract much faster than idle time", () => {
    const idle = accumulate(freshBowl("M", 0), 4, 190, false);
    const draw = accumulate(freshBowl("M", 0), 4, 190, true);
    expect(draw.extracted).toBeGreaterThan(idle.extracted * 5);
  });

  it("attributes extraction to the active temperature zone", () => {
    let b = freshBowl("M", 0);
    b = accumulate(b, 4, 170, true);
    b = accumulate(b, 4, 200, true);
    expect(b.zones.flavor).toBeGreaterThan(0);
    expect(b.zones.potent).toBeGreaterThan(b.zones.flavor); // hotter = faster
    expect(b.zones.balanced).toBe(0);
    expect(b.zones.flavor + b.zones.potent).toBeCloseTo(b.extracted);
  });

  it("caps at fully spent", () => {
    let b = freshBowl("S", 0);
    for (let i = 0; i < 500; i++) b = accumulate(b, 4, 210, true);
    expect(b.extracted).toBe(1);
    expect(b.zones.potent).toBeCloseTo(1);
  });

  it("a realistic 200° session spends most of a medium bowl", () => {
    const b = session(freshBowl("M", 0), 200, 8);
    expect(b.extracted).toBeGreaterThan(0.6);
    expect(b.extracted).toBeLessThanOrEqual(1);
  });

  it("low-temperature sessions extract gently", () => {
    const b = session(freshBowl("M", 0), 168, 4);
    expect(b.extracted).toBeGreaterThan(0.02);
    expect(b.extracted).toBeLessThan(0.3);
  });

  it("bigger bowls last longer", () => {
    const small = session(freshBowl("S", 0), 195, 6);
    const large = session(freshBowl("L", 0), 195, 6);
    expect(large.extracted).toBeLessThan(small.extracted);
  });
});

describe("estimateHitsLeft", () => {
  it("is null below the vaporization threshold", () => {
    expect(estimateHitsLeft(freshBowl(), 150)).toBeNull();
  });

  it("shrinks as the bowl is spent and with hotter temps", () => {
    const fresh = freshBowl("M", 0);
    const used = session(fresh, 195, 4);
    expect(estimateHitsLeft(used, 195)!).toBeLessThan(
      estimateHitsLeft(fresh, 195)!
    );
    expect(estimateHitsLeft(fresh, 205)!).toBeLessThan(
      estimateHitsLeft(fresh, 175)!
    );
  });

  it("gives a plausible bowl length at a typical temperature", () => {
    const hits = estimateHitsLeft(freshBowl("M", 0), 195)!;
    expect(hits).toBeGreaterThanOrEqual(6);
    expect(hits).toBeLessThanOrEqual(18);
  });

  it("reaches zero on a spent bowl", () => {
    let b = freshBowl("S", 0);
    for (let i = 0; i < 500; i++) b = accumulate(b, 4, 210, true);
    expect(estimateHitsLeft(b, 200)).toBe(0);
  });
});

describe("bowl persistence", () => {
  beforeEach(() => {
    localStorage.removeItem("sbt2.v2.bowl");
    localStorage.removeItem("sbt2.v2.bowls");
  });

  it("round-trips the current bowl", () => {
    const b = session(freshBowl("L", 123), 195, 3);
    saveBowl({ ...b, hits: 3 });
    const loaded = loadBowl();
    expect(loaded.extracted).toBeCloseTo(b.extracted);
    expect(loaded.size).toBe("L");
    expect(loaded.hits).toBe(3);
  });

  it("falls back to a fresh bowl on corrupt storage", () => {
    localStorage.setItem("sbt2.v2.bowl", "{bad");
    expect(loadBowl().extracted).toBe(0);
  });

  it("archives finished bowls in order, capped", () => {
    archiveBowl({ startedAt: 1, endedAt: 2, extracted: 0.8, hits: 7, size: "M" });
    archiveBowl({ startedAt: 3, endedAt: 4, extracted: 0.5, hits: 4, size: "M" });
    const history = loadBowlHistory();
    expect(history).toHaveLength(2);
    expect(history[0].startedAt).toBe(1);
  });
});

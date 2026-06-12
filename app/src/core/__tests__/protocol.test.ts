import { describe, it, expect } from "vitest";
import {
  parseVentyStatus,
  buildWrite,
  writes,
  HitDetector,
  heatHue,
  celsiusToF,
  deltaCtoF,
  clampTempC,
  PAYLOAD_LENGTH,
} from "../protocol";

function statusPayload(fields: Partial<Record<number, number>>): DataView {
  const buf = new ArrayBuffer(PAYLOAD_LENGTH);
  const dv = new DataView(buf);
  dv.setUint8(0, 1);
  for (const [offset, value] of Object.entries(fields)) {
    dv.setUint8(Number(offset), value!);
  }
  return dv;
}

describe("parseVentyStatus", () => {
  it("parses a typical heating status", () => {
    // current 184.2°C, target 185.0°C, boost 5, superboost 15, battery 78,
    // shutdown 90s, mode boost, charging, settings: setpoint reached + eco voltage
    const dv = statusPayload({
      2: 1842 & 0xff,
      3: 1842 >> 8,
      4: 1850 & 0xff,
      5: 1850 >> 8,
      6: 5,
      7: 15,
      8: 78,
      9: 90,
      10: 0,
      11: 2,
      13: 1,
      14: 0x02 | 0x20,
      16: 0x01,
    });

    const s = parseVentyStatus(dv)!;
    expect(s.currentTemp).toBeCloseTo(184.2);
    expect(s.targetTemp).toBe(185);
    expect(s.boostTemp).toBe(5);
    expect(s.superBoostTemp).toBe(15);
    expect(s.batteryLevel).toBe(78);
    expect(s.autoShutdownTimer).toBe(90);
    expect(s.heaterMode).toBe(2);
    expect(s.isHeating).toBe(true);
    expect(s.isCharging).toBe(true);
    expect(s.isCelsius).toBe(true);
    expect(s.setpointReached).toBe(true);
    expect(s.chargeVoltageLimit).toBe(true);
    expect(s.chargeCurrentOptimization).toBe(false);
    expect(s.permanentBluetooth).toBe(true);
  });

  it("reads auto-shutdown as little-endian uint16 (v1 summed the bytes)", () => {
    const dv = statusPayload({ 9: 600 & 0xff, 10: 600 >> 8 });
    expect(parseVentyStatus(dv)!.autoShutdownTimer).toBe(600);
  });

  it("nulls out implausible current-temperature readings", () => {
    expect(parseVentyStatus(statusPayload({ 2: 0, 3: 0 }))!.currentTemp).toBeNull();
    // 6000 = 600.0°C — out of range
    const hot = statusPayload({ 2: 6000 & 0xff, 3: 6000 >> 8 });
    expect(parseVentyStatus(hot)!.currentTemp).toBeNull();
  });

  it("rejects short payloads", () => {
    expect(parseVentyStatus(new DataView(new ArrayBuffer(10)))).toBeNull();
  });

  it("inverts boost visualization on Veazy", () => {
    const dv = statusPayload({ 14: 0x40 });
    expect(parseVentyStatus(dv, false)!.boostVisualization).toBe(true);
    expect(parseVentyStatus(dv, true)!.boostVisualization).toBe(false);
  });
});

describe("writes", () => {
  const view = (b: ArrayBuffer) => new DataView(b);

  it("encodes target temperature ×10 little-endian with mask 2", () => {
    const dv = view(writes.targetTemp(185));
    expect(dv.getUint8(0)).toBe(1);
    expect(dv.getUint8(1)).toBe(2);
    expect(dv.getUint8(4) + dv.getUint8(5) * 256).toBe(1850);
    expect(dv.byteLength).toBe(PAYLOAD_LENGTH);
  });

  it("write → parse round-trips through a status payload", () => {
    const w = view(writes.targetTemp(204));
    const status = statusPayload({ 4: w.getUint8(4), 5: w.getUint8(5) });
    expect(parseVentyStatus(status)!.targetTemp).toBe(204);
  });

  it("encodes auto-shutdown over one byte boundary", () => {
    const dv = view(writes.autoShutdown(360));
    expect(dv.getUint8(1)).toBe(16);
    expect(dv.getUint8(9) + dv.getUint8(10) * 256).toBe(360);
  });

  it("encodes settings writes with their field mask byte", () => {
    const f = view(writes.isCelsius(false));
    expect(f.getUint8(1)).toBe(128);
    expect(f.getUint8(14)).toBe(1);
    expect(f.getUint8(15)).toBe(1);

    const bt = view(writes.permanentBluetooth(true));
    expect(bt.getUint8(16)).toBe(1);
    expect(bt.getUint8(17)).toBe(1);
  });

  it("status request is command 1 with empty mask", () => {
    const dv = view(writes.statusRequest());
    expect(dv.getUint8(0)).toBe(1);
    expect(dv.getUint8(1)).toBe(0);
  });

  it("buildWrite leaves untouched bytes zeroed", () => {
    const dv = view(buildWrite(32, { 11: 3 }));
    for (let i = 2; i < PAYLOAD_LENGTH; i++) {
      if (i !== 11) expect(dv.getUint8(i)).toBe(0);
    }
  });
});

describe("HitDetector", () => {
  it("flags a hit when the countdown jumps up, clears when it ticks down", () => {
    const d = new HitDetector();
    expect(d.update(true, 60)).toBe(false);
    expect(d.update(true, 59)).toBe(false);
    expect(d.update(true, 58)).toBe(false);
    // draw taken → device resets countdown
    expect(d.update(true, 90)).toBe(true);
    // countdown holds during the draw
    expect(d.update(true, 90)).toBe(true);
    // ticking down again → hit over
    expect(d.update(true, 89)).toBe(false);
  });

  it("resets when the heater turns off", () => {
    const d = new HitDetector();
    d.update(true, 60);
    d.update(true, 90); // hit
    expect(d.isHitInProgress).toBe(true);
    expect(d.update(false, 0)).toBe(false);
    // heater back on: first sample must not trigger from stale state
    expect(d.update(true, 90)).toBe(false);
  });
});

describe("temperature helpers", () => {
  it("converts absolute and delta temperatures", () => {
    expect(celsiusToF(185)).toBe(365);
    expect(deltaCtoF(5)).toBe(9);
  });

  it("clamps to the device range", () => {
    expect(clampTempC(20)).toBe(40);
    expect(clampTempC(500)).toBe(210);
    expect(clampTempC(185.4)).toBe(185);
  });

  it("maps temperature to a cool→ember hue", () => {
    expect(heatHue(40)).toBe(205);
    expect(heatHue(210)).toBe(10);
    expect(heatHue(125)).toBeGreaterThan(10);
    expect(heatHue(125)).toBeLessThan(205);
  });
});

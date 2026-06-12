import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { DemoControlCharacteristic } from "../demoDevice";
import { parseVentyStatus, writes, HitDetector } from "../protocol";

/**
 * The simulator speaks the same byte protocol as the hardware, so these
 * tests exercise the full encode → device → decode loop.
 */

let demo: DemoControlCharacteristic;

async function poll(): Promise<ReturnType<typeof parseVentyStatus>> {
  let captured: DataView | null = null;
  const handler = (e: Event) => {
    captured = (e.target as DemoControlCharacteristic).value;
  };
  demo.addEventListener("characteristicvaluechanged", handler);
  await demo.writeValue(writes.statusRequest());
  demo.removeEventListener("characteristicvaluechanged", handler);
  expect(captured).not.toBeNull();
  return parseVentyStatus(captured!);
}

beforeEach(() => {
  vi.useFakeTimers();
  demo = new DemoControlCharacteristic();
  demo.startNotifications();
});

afterEach(() => {
  demo.destroy();
  vi.useRealTimers();
});

describe("DemoControlCharacteristic", () => {
  it("answers a status poll with a parseable payload", async () => {
    const s = (await poll())!;
    expect(s.isHeating).toBe(false);
    expect(s.targetTemp).toBe(185);
    expect(s.currentTemp).toBeGreaterThan(20);
    expect(s.batteryLevel).toBeGreaterThan(0);
  });

  it("applies masked writes: temperature, boosts, heater, settings", async () => {
    await demo.writeValue(writes.targetTemp(199));
    await demo.writeValue(writes.boostTemp(7));
    await demo.writeValue(writes.superBoostTemp(20));
    await demo.writeValue(writes.heaterMode(1));
    await demo.writeValue(writes.isCelsius(false));
    await demo.writeValue(writes.permanentBluetooth(true));

    const s = (await poll())!;
    expect(s.targetTemp).toBe(199);
    expect(s.boostTemp).toBe(7);
    expect(s.superBoostTemp).toBe(20);
    expect(s.isHeating).toBe(true);
    expect(s.isCelsius).toBe(false);
    expect(s.permanentBluetooth).toBe(true);
  });

  it("heats toward the setpoint and reports setpointReached", async () => {
    await demo.writeValue(writes.heaterMode(1));
    const cold = (await poll())!;
    expect(cold.setpointReached).toBe(false);

    vi.advanceTimersByTime(90_000); // plenty of time to reach 185°C
    // a simulated draw may be sagging the temperature at any one instant,
    // so sample over a window rather than asserting a single moment
    let reached = false;
    let peakTemp = 0;
    for (let i = 0; i < 20 && !reached; i++) {
      vi.advanceTimersByTime(1000);
      const s = (await poll())!;
      peakTemp = Math.max(peakTemp, s.currentTemp ?? 0);
      reached = s.setpointReached;
    }
    expect(peakTemp).toBeGreaterThan(175);
    expect(reached).toBe(true);
  });

  it("cools back down once the heater is off", async () => {
    await demo.writeValue(writes.heaterMode(1));
    vi.advanceTimersByTime(90_000);
    await demo.writeValue(writes.heaterMode(0));
    const hot = (await poll())!;
    vi.advanceTimersByTime(60_000);
    const cooler = (await poll())!;
    expect(cooler.currentTemp!).toBeLessThan(hot.currentTemp!);
  });

  it("simulates draws that the HitDetector recognizes", async () => {
    await demo.writeValue(writes.heaterMode(1));
    const detector = new HitDetector();

    let sawHit = false;
    // Sample once per second for two minutes of sim time.
    for (let t = 0; t < 120 && !sawHit; t++) {
      vi.advanceTimersByTime(1000);
      const s = (await poll())!;
      if (detector.update(s.isHeating, s.autoShutdownTimer)) sawHit = true;
      if (!s.isHeating) break;
    }
    expect(sawHit).toBe(true);
  });

  it("auto-shuts down when the countdown expires", async () => {
    await demo.writeValue(writes.autoShutdown(30));
    await demo.writeValue(writes.heaterMode(1));
    // Draws keep resetting the countdown, but they only happen at setpoint;
    // keep it cold by setting an unreachable-in-time target? Simpler: run
    // long enough that even with resets the heater eventually idles out —
    // instead verify directly with no draws possible (target far away).
    await demo.writeValue(writes.targetTemp(210));
    vi.advanceTimersByTime(8_000); // not yet at setpoint, countdown running
    await demo.writeValue(writes.autoShutdown(5));
    vi.advanceTimersByTime(6_000);
    const s = (await poll())!;
    expect(s.isHeating).toBe(false);
  });
});

/**
 * Venty/Veazy BLE byte protocol — pure functions, no browser APIs.
 *
 * Status payload (notification on the control characteristic, cmd echo 0x01):
 *   byte 0      command echo (0x01)
 *   byte 1      write mask (0 on plain status reads)
 *   bytes 2-3   current temperature ×10, little-endian
 *   bytes 4-5   target temperature ×10, little-endian
 *   byte 6      boost offset (°C)
 *   byte 7      super boost offset (°C)
 *   byte 8      battery level (%)
 *   bytes 9-10  auto-shutdown countdown (seconds), little-endian
 *   byte 11     heater mode (0 off, 1 on, 2 boost, 3 super boost)
 *   byte 13     charger connected
 *   byte 14     settings bits (unit, setpoint reached, eco, …)
 *   byte 16     settings2 bits (permanent bluetooth)
 */

export const PAYLOAD_LENGTH = 20;

export const HeaterMode = {
  OFF: 0,
  ON: 1,
  BOOST: 2,
  SUPER_BOOST: 3,
} as const;
export type HeaterMode = (typeof HeaterMode)[keyof typeof HeaterMode];

export interface VentyStatus {
  /** Live chamber temperature in °C, null when the reading is implausible. */
  currentTemp: number | null;
  targetTemp: number;
  boostTemp: number;
  superBoostTemp: number;
  batteryLevel: number;
  autoShutdownTimer: number;
  heaterMode: number;
  isHeating: boolean;
  isCharging: boolean;
  isCelsius: boolean;
  setpointReached: boolean;
  chargeCurrentOptimization: boolean;
  chargeVoltageLimit: boolean;
  boostVisualization: boolean;
  permanentBluetooth: boolean;
}

export function parseVentyStatus(
  value: DataView,
  isVeazy = false
): VentyStatus | null {
  if (value.byteLength < 15) return null;

  const rawCurrent = (value.getUint8(2) + value.getUint8(3) * 256) / 10;
  const currentTemp =
    rawCurrent > 0 && rawCurrent <= 250 ? Math.round(rawCurrent * 10) / 10 : null;

  const targetTemp = Math.round(
    (value.getUint8(4) + value.getUint8(5) * 256) / 10
  );
  const settings = value.getUint8(14);
  const heaterMode = value.getUint8(11);
  const autoShutdownTimer = value.getUint8(9) + value.getUint8(10) * 256;
  const permanentBluetooth =
    value.byteLength > 16 ? !!(value.getUint8(16) & 0x01) : false;

  return {
    currentTemp,
    targetTemp,
    boostTemp: value.getUint8(6),
    superBoostTemp: value.getUint8(7),
    batteryLevel: value.getUint8(8),
    autoShutdownTimer,
    heaterMode,
    isHeating: heaterMode > 0,
    isCharging: value.getUint8(13) > 0,
    isCelsius: !(settings & 0x01),
    setpointReached: !!(settings & 0x02),
    chargeCurrentOptimization: !!(settings & 0x08),
    chargeVoltageLimit: !!(settings & 0x20),
    boostVisualization: isVeazy ? !(settings & 0x40) : !!(settings & 0x40),
    permanentBluetooth,
  };
}

/** Build a 20-byte command-1 write: mask selects which fields apply. */
export function buildWrite(
  mask: number,
  byteMap: Record<number, number>
): ArrayBuffer {
  const buffer = new ArrayBuffer(PAYLOAD_LENGTH);
  const dv = new DataView(buffer);
  dv.setUint8(0, 1);
  dv.setUint8(1, mask);
  for (const [offset, byte] of Object.entries(byteMap)) {
    dv.setUint8(Number(offset), byte);
  }
  return buffer;
}

export const writes = {
  statusRequest: (): ArrayBuffer => buildWrite(0, {}),
  targetTemp: (celsius: number): ArrayBuffer => {
    const t = Math.round(celsius * 10);
    return buildWrite(2, { 4: t & 0xff, 5: (t >> 8) & 0xff });
  },
  boostTemp: (celsius: number): ArrayBuffer => buildWrite(4, { 6: celsius }),
  superBoostTemp: (celsius: number): ArrayBuffer =>
    buildWrite(8, { 7: celsius }),
  autoShutdown: (seconds: number): ArrayBuffer =>
    buildWrite(16, { 9: seconds & 0xff, 10: (seconds >> 8) & 0xff }),
  heaterMode: (mode: number): ArrayBuffer => buildWrite(32, { 11: mode }),
  isCelsius: (celsius: boolean): ArrayBuffer =>
    buildWrite(128, { 14: celsius ? 0 : 1, 15: 1 }),
  chargeCurrentOptimization: (on: boolean): ArrayBuffer =>
    buildWrite(128, { 14: on ? 0x08 : 0x00, 15: 8 }),
  chargeVoltageLimit: (on: boolean): ArrayBuffer =>
    buildWrite(128, { 14: on ? 0x20 : 0x00, 15: 32 }),
  permanentBluetooth: (on: boolean): ArrayBuffer =>
    buildWrite(128, { 16: on ? 0x01 : 0x00, 17: 1 }),
} as const;

/**
 * Hit detection — pure timer model carried over from v1.
 *
 * The device resets its auto-shutdown countdown whenever a draw is taken,
 * so a countdown that jumps *up* while the heater is on marks the start of
 * a hit; the hit ends once the countdown resumes ticking down.
 */
export class HitDetector {
  private prevShutdownSecs = -1;
  private inProgress = false;

  update(heaterOn: boolean, shutdownSecs: number): boolean {
    if (!heaterOn) {
      this.inProgress = false;
      this.prevShutdownSecs = -1;
      return false;
    }

    const prev = this.prevShutdownSecs;
    if (prev !== -1 && shutdownSecs > prev) {
      this.inProgress = true;
    } else if (this.inProgress && prev !== -1 && shutdownSecs < prev) {
      this.inProgress = false;
    }

    this.prevShutdownSecs = shutdownSecs;
    return this.inProgress;
  }

  get isHitInProgress(): boolean {
    return this.inProgress;
  }
}

/* ── Temperature helpers ── */

export const TEMP_MIN_C = 40;
export const TEMP_MAX_C = 210;

export const celsiusToF = (c: number): number => Math.round(c * 1.8 + 32);
export const fahrenheitToC = (f: number): number => Math.round((f - 32) / 1.8);
/** Convert a temperature *delta* (boost offset) — scale only, no +32. */
export const deltaCtoF = (c: number): number => Math.round(c * 1.8);

export const clampTempC = (c: number): number =>
  Math.min(TEMP_MAX_C, Math.max(TEMP_MIN_C, Math.round(c)));

/**
 * Temperature-reactive hue for the UI: cool slate-blue at the bottom of the
 * range through amber into ember red at the top.
 */
export function heatHue(tempC: number): number {
  const f = Math.max(0, Math.min(1, (tempC - TEMP_MIN_C) / (TEMP_MAX_C - TEMP_MIN_C)));
  return Math.round(205 - f * 195); // 205 (cool) → 10 (ember)
}

/**
 * Demo device — an in-memory Venty that speaks the real byte protocol.
 *
 * Implements the subset of BluetoothRemoteGATTCharacteristic the app uses
 * (writeValue / notifications / .value), so every layer above it — polling,
 * parsing, hit detection, session tracking — runs unmodified against it.
 */

import { PAYLOAD_LENGTH, HeaterMode } from "./protocol";

const TICK_MS = 250;
const HEAT_RATE_C_PER_S = 3.2; // heat-up speed
const COOL_RATE_C_PER_S = 0.45; // passive cooldown
const AMBIENT_C = 23;

interface SimState {
  currentTempC: number;
  targetTempC: number;
  boostC: number;
  superBoostC: number;
  battery: number;
  heaterMode: number;
  autoShutdownSetting: number; // seconds, what the countdown resets to
  autoShutdownRemaining: number;
  isCelsius: boolean;
  ecoCurrent: boolean;
  ecoVoltage: boolean;
  permanentBluetooth: boolean;
  charging: boolean;
}

export class DemoControlCharacteristic extends EventTarget {
  value: DataView | null = null;

  private state: SimState = {
    currentTempC: AMBIENT_C,
    targetTempC: 185,
    boostC: 5,
    superBoostC: 15,
    battery: 86,
    heaterMode: HeaterMode.OFF,
    autoShutdownSetting: 90,
    autoShutdownRemaining: 90,
    isCelsius: true,
    ecoCurrent: false,
    ecoVoltage: true,
    permanentBluetooth: false,
    charging: false,
  };

  private timer: ReturnType<typeof setInterval> | null = null;
  private hitUntil = 0; // sim clock ms; >now means a draw is in progress
  private nextHitAt = 0;
  private batteryAccumulator = 0;

  async startNotifications(): Promise<this> {
    if (!this.timer) {
      this.timer = setInterval(() => this.tick(), TICK_MS);
    }
    return this;
  }

  async stopNotifications(): Promise<this> {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    return this;
  }

  async writeValue(buffer: ArrayBuffer): Promise<void> {
    const dv = new DataView(buffer);
    const cmd = dv.getUint8(0);
    if (cmd !== 1) return; // init handshake bytes (0x02/0x1d/0x04) — ignore

    const mask = dv.getUint8(1);
    const s = this.state;

    if (mask & 2) s.targetTempC = (dv.getUint8(4) + dv.getUint8(5) * 256) / 10;
    if (mask & 4) s.boostC = dv.getUint8(6);
    if (mask & 8) s.superBoostC = dv.getUint8(7);
    if (mask & 16) {
      s.autoShutdownSetting = dv.getUint8(9) + dv.getUint8(10) * 256;
      s.autoShutdownRemaining = s.autoShutdownSetting;
    }
    if (mask & 32) {
      const mode = dv.getUint8(11);
      if (mode > 0 && s.heaterMode === 0) {
        s.autoShutdownRemaining = s.autoShutdownSetting;
        this.scheduleNextHit();
      }
      s.heaterMode = mode;
    }
    if (mask & 128) {
      const settingsMask = dv.getUint8(15);
      const settingsValue = dv.getUint8(14);
      if (settingsMask & 1) s.isCelsius = !(settingsValue & 0x01);
      if (settingsMask & 8) s.ecoCurrent = !!(settingsValue & 0x08);
      if (settingsMask & 32) s.ecoVoltage = !!(settingsValue & 0x20);
      const settings2Mask = dv.getUint8(17);
      if (settings2Mask & 1)
        s.permanentBluetooth = !!(dv.getUint8(16) & 0x01);
    }

    // Every command-1 write (including plain status polls) answers with status.
    this.emitStatus();
  }

  destroy(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /* ── simulation loop ── */

  private effectiveTargetC(): number {
    const s = this.state;
    if (s.heaterMode === HeaterMode.BOOST) return s.targetTempC + s.boostC;
    if (s.heaterMode === HeaterMode.SUPER_BOOST)
      return s.targetTempC + s.superBoostC;
    return s.targetTempC;
  }

  private scheduleNextHit(): void {
    this.nextHitAt = Date.now() + 9000 + Math.random() * 9000;
  }

  private tick(): void {
    const s = this.state;
    const dt = TICK_MS / 1000;
    const now = Date.now();
    const heating = s.heaterMode > 0;
    const hitActive = now < this.hitUntil;

    if (heating) {
      // Thermal model: approach setpoint, sag a little while drawing.
      const target = this.effectiveTargetC() - (hitActive ? 4 : 0);
      const delta = target - s.currentTempC;
      const rate =
        delta > 0
          ? Math.min(Math.abs(delta), HEAT_RATE_C_PER_S)
          : -Math.min(Math.abs(delta), 1.2);
      s.currentTempC += rate * dt * (0.9 + Math.random() * 0.2);

      // Simulated draws: once at setpoint, the user takes a 3–6s hit every
      // 9–18s. The device expresses a hit as the countdown snapping back up.
      const atSetpoint = Math.abs(this.effectiveTargetC() - s.currentTempC) < 3;
      if (!hitActive && atSetpoint && now >= this.nextHitAt) {
        this.hitUntil = now + 3000 + Math.random() * 3000;
        this.scheduleNextHit();
        s.autoShutdownRemaining = s.autoShutdownSetting;
      }

      if (!hitActive) {
        s.autoShutdownRemaining = Math.max(0, s.autoShutdownRemaining - dt);
        if (s.autoShutdownRemaining <= 0) {
          s.heaterMode = HeaterMode.OFF; // device auto-shutdown
        }
      }

      // Battery drain ≈ 1% every 20s while heating
      this.batteryAccumulator += dt;
      if (this.batteryAccumulator >= 20) {
        this.batteryAccumulator = 0;
        s.battery = Math.max(0, s.battery - 1);
        if (s.battery === 0) s.heaterMode = HeaterMode.OFF;
      }
    } else {
      s.currentTempC = Math.max(
        AMBIENT_C,
        s.currentTempC - COOL_RATE_C_PER_S * dt * 4
      );
    }
  }

  private emitStatus(): void {
    const s = this.state;
    const buffer = new ArrayBuffer(PAYLOAD_LENGTH);
    const dv = new DataView(buffer);

    const current = Math.round(s.currentTempC * 10);
    const target = Math.round(s.targetTempC * 10);
    const shutdown = Math.round(s.autoShutdownRemaining);

    dv.setUint8(0, 1);
    dv.setUint8(2, current & 0xff);
    dv.setUint8(3, (current >> 8) & 0xff);
    dv.setUint8(4, target & 0xff);
    dv.setUint8(5, (target >> 8) & 0xff);
    dv.setUint8(6, s.boostC);
    dv.setUint8(7, s.superBoostC);
    dv.setUint8(8, s.battery);
    dv.setUint8(9, shutdown & 0xff);
    dv.setUint8(10, (shutdown >> 8) & 0xff);
    dv.setUint8(11, s.heaterMode);
    dv.setUint8(13, s.charging ? 1 : 0);

    let settings = 0;
    if (!s.isCelsius) settings |= 0x01;
    const atSetpoint =
      s.heaterMode > 0 &&
      s.currentTempC >= this.effectiveTargetC() - 3;
    if (atSetpoint) settings |= 0x02;
    if (s.ecoCurrent) settings |= 0x08;
    if (s.ecoVoltage) settings |= 0x20;
    dv.setUint8(14, settings);
    dv.setUint8(16, s.permanentBluetooth ? 0x01 : 0x00);

    this.value = dv;
    this.dispatchEvent(new Event("characteristicvaluechanged"));
  }
}

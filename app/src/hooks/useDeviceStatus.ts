import { useState, useEffect, useCallback, useRef } from "react";
import { useBluetooth } from "../providers/bluetoothContext";
import { bluetoothQueue } from "../utils/bluetoothQueue";
import { ConnectionState, DeviceType } from "../utils/uuids";
import { savePersistedData } from "../utils/storage";
import {
  parseVentyStatus,
  writes,
  HitDetector,
  HeaterMode,
  celsiusToF,
  deltaCtoF,
  clampTempC,
  type VentyStatus,
} from "../core/protocol";

export interface DeviceStatus extends VentyStatus {
  isHitInProgress: boolean;
}

export function useDeviceStatus(pollInterval = 500) {
  const { characteristics, deviceInfo, connectionState, isDemo } =
    useBluetooth();
  const [status, setStatus] = useState<DeviceStatus | null>(null);
  const hitDetectorRef = useRef(new HitDetector());

  const requestStatus = useCallback(async () => {
    const control = characteristics.control;
    if (!control) return;
    try {
      await bluetoothQueue.add(() =>
        control.writeValue(writes.statusRequest())
      );
    } catch {
      // device may have disconnected mid-poll
    }
  }, [characteristics.control]);

  const handleStatus = useCallback(
    (event: Event) => {
      const value = (event.target as BluetoothRemoteGATTCharacteristic).value;
      if (!value || value.getUint8(0) !== 1) return;

      const parsed = parseVentyStatus(value, deviceInfo.type === DeviceType.VEAZY);
      if (!parsed) return;

      const isHitInProgress = hitDetectorRef.current.update(
        parsed.isHeating,
        parsed.autoShutdownTimer
      );

      if (!isDemo) {
        savePersistedData({
          lastBatteryLevel: parsed.batteryLevel,
          lastBatteryTimestamp: Date.now(),
          lastTargetTemp: parsed.targetTemp,
        });
      }

      setStatus({ ...parsed, isHitInProgress });
    },
    [deviceInfo.type, isDemo]
  );

  /* ── write helpers (optimistic local update + queued BLE write) ── */

  const writeCommand = useCallback(
    async (buffer: ArrayBuffer) => {
      const control = characteristics.control;
      if (control) await bluetoothQueue.add(() => control.writeValue(buffer));
    },
    [characteristics.control]
  );

  const setTargetTemp = useCallback(
    async (celsius: number) => {
      const val = clampTempC(celsius);
      setStatus((prev) => (prev ? { ...prev, targetTemp: val } : prev));
      await writeCommand(writes.targetTemp(val));
    },
    [writeCommand]
  );

  const setBoostTemp = useCallback(
    async (val: number) => {
      setStatus((prev) => (prev ? { ...prev, boostTemp: val } : prev));
      await writeCommand(writes.boostTemp(val));
    },
    [writeCommand]
  );

  const setSuperBoostTemp = useCallback(
    async (val: number) => {
      setStatus((prev) => (prev ? { ...prev, superBoostTemp: val } : prev));
      await writeCommand(writes.superBoostTemp(val));
    },
    [writeCommand]
  );

  const setHeaterMode = useCallback(
    async (mode: number) => {
      setStatus((prev) =>
        prev ? { ...prev, heaterMode: mode, isHeating: mode > 0 } : prev
      );
      await writeCommand(writes.heaterMode(mode));
    },
    [writeCommand]
  );

  const setIsCelsius = useCallback(
    async (val: boolean) => {
      setStatus((prev) => (prev ? { ...prev, isCelsius: val } : prev));
      await writeCommand(writes.isCelsius(val));
    },
    [writeCommand]
  );

  const setAutoShutdownTimer = useCallback(
    async (val: number) => {
      setStatus((prev) =>
        prev ? { ...prev, autoShutdownTimer: val } : prev
      );
      await writeCommand(writes.autoShutdown(val));
    },
    [writeCommand]
  );

  const setChargeCurrentOptimization = useCallback(
    async (val: boolean) => {
      setStatus((prev) =>
        prev ? { ...prev, chargeCurrentOptimization: val } : prev
      );
      await writeCommand(writes.chargeCurrentOptimization(val));
    },
    [writeCommand]
  );

  const setChargeVoltageLimit = useCallback(
    async (val: boolean) => {
      setStatus((prev) =>
        prev ? { ...prev, chargeVoltageLimit: val } : prev
      );
      await writeCommand(writes.chargeVoltageLimit(val));
    },
    [writeCommand]
  );

  const setPermanentBluetooth = useCallback(
    async (val: boolean) => {
      setStatus((prev) =>
        prev ? { ...prev, permanentBluetooth: val } : prev
      );
      await writeCommand(writes.permanentBluetooth(val));
    },
    [writeCommand]
  );

  /* ── polling loop ── */

  useEffect(() => {
    const control = characteristics.control;
    if (!control || connectionState !== ConnectionState.CONNECTED) return;

    hitDetectorRef.current = new HitDetector();
    control.addEventListener("characteristicvaluechanged", handleStatus);
    const interval = setInterval(requestStatus, pollInterval);
    requestStatus();

    return () => {
      control.removeEventListener("characteristicvaluechanged", handleStatus);
      clearInterval(interval);
    };
  }, [
    characteristics.control,
    connectionState,
    handleStatus,
    requestStatus,
    pollInterval,
  ]);

  /* ── derived display values ── */

  const isCelsius = status?.isCelsius ?? true;
  const toDisplay = (c: number) => (isCelsius ? Math.round(c) : celsiusToF(c));

  const displayTargetTemp = status ? toDisplay(status.targetTemp) : 0;
  const displayCurrentTemp =
    status?.currentTemp != null ? toDisplay(status.currentTemp) : null;
  const displayBoostDelta = status
    ? isCelsius
      ? status.boostTemp
      : deltaCtoF(status.boostTemp)
    : 0;
  const displaySuperBoostDelta = status
    ? isCelsius
      ? status.superBoostTemp
      : deltaCtoF(status.superBoostTemp)
    : 0;

  const effectiveTempC = (() => {
    if (!status) return 0;
    if (status.heaterMode === HeaterMode.BOOST)
      return status.targetTemp + status.boostTemp;
    if (status.heaterMode === HeaterMode.SUPER_BOOST)
      return status.targetTemp + status.superBoostTemp;
    return status.targetTemp;
  })();

  const effectiveTemp = status ? toDisplay(effectiveTempC) : 0;

  return {
    status,
    isCelsius,
    displayTargetTemp,
    displayCurrentTemp,
    displayBoostDelta,
    displaySuperBoostDelta,
    effectiveTemp,
    effectiveTempC,
    setTargetTemp,
    setBoostTemp,
    setSuperBoostTemp,
    setHeaterMode,
    setIsCelsius,
    setAutoShutdownTimer,
    setChargeCurrentOptimization,
    setChargeVoltageLimit,
    setPermanentBluetooth,
  };
}

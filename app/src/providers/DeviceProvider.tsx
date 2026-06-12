import React, { useCallback } from "react";
import { useDeviceStatus } from "../hooks/useDeviceStatus";
import { useSessionTracker } from "../hooks/useSessionTracker";
import { useFlow } from "../hooks/useFlow";
import { useTempTrace } from "../hooks/useTempTrace";
import { useBowl } from "../hooks/useBowl";
import { useDrawHaptics } from "../hooks/useDrawHaptics";
import { useBluetooth } from "./bluetoothContext";
import { DeviceContext } from "./deviceContext";
import { ConnectionState } from "../utils/uuids";

/**
 * Owns the single status-polling loop plus everything derived from it —
 * session tracking, guided flows, the temperature trace — so every screen
 * shares one live view of the device.
 */
export function DeviceProvider({ children }: { children: React.ReactNode }) {
  const { deviceInfo, isDemo, connectionState } = useBluetooth();
  const device = useDeviceStatus();
  const tracker = useSessionTracker({
    status: device.status,
    effectiveTempC: device.effectiveTempC,
    deviceName: deviceInfo.name,
    isDemo,
    connected: connectionState === ConnectionState.CONNECTED,
  });
  const flow = useFlow({
    status: device.status,
    liveSession: tracker.liveSession,
    setTargetTemp: device.setTargetTemp,
    setHeaterMode: device.setHeaterMode,
  });
  const tempTrace = useTempTrace(device.status, device.effectiveTempC);
  const bowl = useBowl(device.status, device.effectiveTempC, isDemo);
  useDrawHaptics(device.status);

  // a manual setpoint change (dial, ± buttons, presets) cancels a running
  // flow — the flow itself writes through the unwrapped setter above
  const { stopFlow } = flow;
  const { setTargetTemp: rawSetTargetTemp } = device;
  const setTargetTemp = useCallback(
    async (celsius: number) => {
      stopFlow();
      await rawSetTargetTemp(celsius);
    },
    [stopFlow, rawSetTargetTemp]
  );

  return (
    <DeviceContext.Provider
      value={{ ...device, ...tracker, ...flow, ...tempTrace, ...bowl, setTargetTemp }}
    >
      {children}
    </DeviceContext.Provider>
  );
}

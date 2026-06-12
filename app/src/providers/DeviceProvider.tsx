import React from "react";
import { useDeviceStatus } from "../hooks/useDeviceStatus";
import { useSessionTracker } from "../hooks/useSessionTracker";
import { useBluetooth } from "./bluetoothContext";
import { DeviceContext } from "./deviceContext";
import { ConnectionState } from "../utils/uuids";

/**
 * Owns the single status-polling loop and the session tracker so every
 * screen shares one live view of the device.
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

  return (
    <DeviceContext.Provider value={{ ...device, ...tracker }}>
      {children}
    </DeviceContext.Provider>
  );
}

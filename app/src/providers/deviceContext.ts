import { createContext, useContext } from "react";
import type { useDeviceStatus } from "../hooks/useDeviceStatus";
import type { useSessionTracker } from "../hooks/useSessionTracker";

export type DeviceContextValue = ReturnType<typeof useDeviceStatus> &
  ReturnType<typeof useSessionTracker>;

export const DeviceContext = createContext<DeviceContextValue | null>(null);

export function useDevice(): DeviceContextValue {
  const ctx = useContext(DeviceContext);
  if (!ctx) throw new Error("useDevice must be used within DeviceProvider");
  return ctx;
}

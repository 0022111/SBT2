import { createContext, useContext } from "react";
import type { useDeviceStatus } from "../hooks/useDeviceStatus";
import type { useSessionTracker } from "../hooks/useSessionTracker";
import type { useFlow } from "../hooks/useFlow";
import type { useTempTrace } from "../hooks/useTempTrace";
import type { useBowl } from "../hooks/useBowl";

export type DeviceContextValue = ReturnType<typeof useDeviceStatus> &
  ReturnType<typeof useSessionTracker> &
  ReturnType<typeof useFlow> &
  ReturnType<typeof useTempTrace> &
  ReturnType<typeof useBowl>;

export const DeviceContext = createContext<DeviceContextValue | null>(null);

export function useDevice(): DeviceContextValue {
  const ctx = useContext(DeviceContext);
  if (!ctx) throw new Error("useDevice must be used within DeviceProvider");
  return ctx;
}

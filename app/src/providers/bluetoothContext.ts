import { createContext, useContext } from "react";
import { ConnectionState, DeviceType } from "../utils/uuids";

export type DeviceInfo = {
  type: DeviceType;
  name: string;
  serialNumber?: string;
  firmwareVersion?: string;
};

export type DeviceCharacteristics = Record<
  string,
  BluetoothRemoteGATTCharacteristic | undefined
>;

export interface BluetoothContextValue {
  connect: () => Promise<void>;
  connectDemo: () => void;
  disconnect: () => Promise<void>;
  connectionState: ConnectionState;
  deviceInfo: DeviceInfo;
  isDemo: boolean;
  characteristics: DeviceCharacteristics;
  services: {
    volcanoState?: BluetoothRemoteGATTService;
    volcanoControl?: BluetoothRemoteGATTService;
    ventyVeazy?: BluetoothRemoteGATTService;
    crafty1?: BluetoothRemoteGATTService;
    crafty2?: BluetoothRemoteGATTService;
    crafty3?: BluetoothRemoteGATTService;
  };
}

export const BluetoothContext = createContext<BluetoothContextValue | null>(
  null
);

export function useBluetooth(): BluetoothContextValue {
  const ctx = useContext(BluetoothContext);
  if (!ctx)
    throw new Error("useBluetooth must be used within BluetoothProvider");
  return ctx;
}

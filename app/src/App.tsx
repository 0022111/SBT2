import { useBluetooth } from "./providers/bluetoothContext";
import { DeviceProvider } from "./providers/DeviceProvider";
import { ConnectionState } from "./utils/uuids";
import { ConnectScreen } from "./components/ConnectScreen";
import { Shell } from "./components/Shell";

function App() {
  const { connectionState } = useBluetooth();

  if (connectionState === ConnectionState.CONNECTED) {
    return (
      <DeviceProvider>
        <Shell />
      </DeviceProvider>
    );
  }

  return <ConnectScreen />;
}

export default App;

import { useBluetooth } from "../providers/bluetoothContext";
import { ConnectionState } from "../utils/uuids";
import { loadPersistedData } from "../utils/storage";
import { BluetoothIcon, BatteryIcon, AlertIcon, FlameIcon } from "./Icons";
import "./ConnectScreen.css";

function formatTimeAgo(timestamp: number): string {
  const mins = Math.floor((Date.now() - timestamp) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export function ConnectScreen() {
  const { connect, connectDemo, connectionState } = useBluetooth();
  const persisted = loadPersistedData();
  const isConnecting = connectionState === ConnectionState.CONNECTING;
  const isFailed = connectionState === ConnectionState.CONNECTION_FAILED;
  const hasBluetooth = !!navigator.bluetooth;

  return (
    <div className="connect">
      <div className="connect__brand">
        <span className="connect__logo">SBT2</span>
        <span className="connect__version">GEN 2</span>
      </div>
      <p className="connect__tagline">Session companion for Storz &amp; Bickel</p>

      {/* ember orb */}
      <div className={`connect__orb ${isConnecting ? "connect__orb--busy" : ""}`}>
        <div className="connect__orb-ring" />
        <div className="connect__orb-ring connect__orb-ring--2" />
        <div className="connect__orb-core">
          <FlameIcon size={42} className="connect__orb-flame" />
        </div>
      </div>

      {persisted.lastDeviceName && (
        <div className="card connect__last">
          <span className="connect__last-label">Last session</span>
          <span className="connect__last-name">{persisted.lastDeviceName}</span>
          <span className="connect__last-meta">
            {persisted.lastBatteryLevel != null && (
              <span className="pill">
                <BatteryIcon size={14} level={persisted.lastBatteryLevel} />
                {persisted.lastBatteryLevel}%
              </span>
            )}
            {persisted.lastTargetTemp != null && (
              <span className="pill">{persisted.lastTargetTemp}°C</span>
            )}
            {persisted.lastBatteryTimestamp != null && (
              <span className="connect__last-ago">
                {formatTimeAgo(persisted.lastBatteryTimestamp)}
              </span>
            )}
          </span>
        </div>
      )}

      <div className="connect__actions">
        <button
          className="btn btn--primary connect__btn"
          onClick={connect}
          disabled={isConnecting || !hasBluetooth}
        >
          {isConnecting ? (
            <>
              <span className="connect__spinner" />
              Connecting…
            </>
          ) : (
            <>
              <BluetoothIcon size={18} />
              Connect device
            </>
          )}
        </button>
        <button className="btn btn--ghost connect__btn" onClick={connectDemo}>
          Try demo mode
        </button>
      </div>

      {isFailed && (
        <div className="connect__error">
          <AlertIcon size={16} />
          <span>Connection failed — is the device awake and in range?</span>
        </div>
      )}

      {!hasBluetooth && (
        <div className="connect__warning">
          Web Bluetooth isn't available in this browser. Use Chrome or Edge on
          Android or desktop — or explore in demo mode.
        </div>
      )}

      <span className="connect__supported">Venty · Veazy · Volcano · Crafty</span>
    </div>
  );
}

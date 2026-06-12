import { useDevice } from "../providers/deviceContext";
import { useBluetooth } from "../providers/bluetoothContext";
import { useWakeLock } from "../hooks/useWakeLock";
import { PowerIcon, EyeIcon } from "./Icons";
import "./SettingsScreen.css";

function Toggle({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (val: boolean) => void;
}) {
  return (
    <button
      className={`toggle ${checked ? "toggle--on" : ""}`}
      onClick={() => onChange(!checked)}
      role="switch"
      aria-checked={checked}
      type="button"
    >
      <span className="toggle__knob" />
    </button>
  );
}

export function SettingsScreen() {
  const { deviceInfo, isDemo, disconnect } = useBluetooth();
  const {
    status,
    bowl,
    setBowlSize,
    setIsCelsius,
    setAutoShutdownTimer,
    setChargeCurrentOptimization,
    setChargeVoltageLimit,
    setPermanentBluetooth,
  } = useDevice();
  const wakeLock = useWakeLock();

  if (!status) return null;

  return (
    <div className="settings">
      {/* device */}
      <div className="card settings__group">
        <h3 className="settings__group-title">Device</h3>

        <div className="settings__row">
          <div className="settings__row-text">
            <span>Temperature unit</span>
            <span className="settings__row-sub">Shown everywhere in the app and on the device</span>
          </div>
          <div className="seg settings__unit-seg">
            <button
              className={`seg__opt ${status.isCelsius ? "seg__opt--active" : ""}`}
              onClick={() => setIsCelsius(true)}
            >
              °C
            </button>
            <button
              className={`seg__opt ${!status.isCelsius ? "seg__opt--active" : ""}`}
              onClick={() => setIsCelsius(false)}
            >
              °F
            </button>
          </div>
        </div>

        <div className="settings__row settings__row--column">
          <div className="settings__row-text">
            <span>Auto-shutdown</span>
            <span className="settings__row-sub">
              {status.isHeating
                ? `${status.autoShutdownTimer}s left — resets on every draw`
                : `after ${status.autoShutdownTimer}s of inactivity`}
            </span>
          </div>
          <input
            className="range-slider"
            type="range"
            min={30}
            max={600}
            step={30}
            defaultValue={status.autoShutdownTimer}
            onMouseUp={(e) =>
              setAutoShutdownTimer(Number((e.target as HTMLInputElement).value))
            }
            onTouchEnd={(e) =>
              setAutoShutdownTimer(Number((e.target as HTMLInputElement).value))
            }
          />
        </div>

        <div className="settings__row">
          <div className="settings__row-text">
            <span>Permanent Bluetooth</span>
            <span className="settings__row-sub">Keep BLE on after the device sleeps</span>
          </div>
          <Toggle
            checked={status.permanentBluetooth}
            onChange={setPermanentBluetooth}
          />
        </div>
      </div>

      {/* battery */}
      <div className="card settings__group">
        <h3 className="settings__group-title">Battery care</h3>

        <div className="settings__row">
          <div className="settings__row-text">
            <span>Eco charge current</span>
            <span className="settings__row-sub">Slower, gentler charging</span>
          </div>
          <Toggle
            checked={status.chargeCurrentOptimization}
            onChange={setChargeCurrentOptimization}
          />
        </div>

        <div className="settings__row">
          <div className="settings__row-text">
            <span>Eco charge voltage</span>
            <span className="settings__row-sub">Cap charge at ~90% for battery life</span>
          </div>
          <Toggle
            checked={status.chargeVoltageLimit}
            onChange={setChargeVoltageLimit}
          />
        </div>
      </div>

      {/* app */}
      <div className="card settings__group">
        <h3 className="settings__group-title">App</h3>

        <div className="settings__row">
          <div className="settings__row-text">
            <span>Bowl size</span>
            <span className="settings__row-sub">
              Calibrates the extraction estimate to how much you pack
            </span>
          </div>
          <div className="seg settings__unit-seg">
            {(["S", "M", "L"] as const).map((size) => (
              <button
                key={size}
                className={`seg__opt ${bowl.size === size ? "seg__opt--active" : ""}`}
                onClick={() => setBowlSize(size)}
              >
                {size}
              </button>
            ))}
          </div>
        </div>

        {wakeLock.supported && (
          <div className="settings__row">
            <div className="settings__row-text">
              <span className="settings__row-with-icon">
                <EyeIcon size={15} /> Keep screen awake
              </span>
              <span className="settings__row-sub">
                {wakeLock.enabled
                  ? wakeLock.active
                    ? "Screen will stay on"
                    : "Re-engages when app is visible"
                  : "Useful during sessions"}
              </span>
            </div>
            <Toggle checked={wakeLock.enabled} onChange={wakeLock.setEnabled} />
          </div>
        )}

        <div className="settings__row">
          <div className="settings__row-text">
            <span>Connected to</span>
            <span className="settings__row-sub">
              {deviceInfo.name || "—"}
              {isDemo ? " (simulated device)" : ""}
            </span>
          </div>
        </div>

        <div className="settings__row">
          <div className="settings__row-text">
            <span>SBT2</span>
            <span className="settings__row-sub">
              v2.0 · sessions stay on this device, nothing leaves your browser
            </span>
          </div>
        </div>
      </div>

      <button className="btn btn--danger settings__disconnect" onClick={disconnect}>
        <PowerIcon size={17} />
        Disconnect
      </button>
    </div>
  );
}

import { useState } from "react";
import { useBluetooth } from "../providers/bluetoothContext";
import { useDevice } from "../providers/deviceContext";
import { SessionScreen } from "./SessionScreen";
import { PresetsScreen } from "./PresetsScreen";
import { StatsScreen } from "./StatsScreen";
import { SettingsScreen } from "./SettingsScreen";
import {
  FlameIcon,
  LayersIcon,
  ChartIcon,
  GearIcon,
  BatteryIcon,
  BoltIcon,
  PowerIcon,
} from "./Icons";
import "./Shell.css";

type Tab = "session" | "presets" | "stats" | "settings";

const TABS: { id: Tab; label: string; Icon: typeof FlameIcon }[] = [
  { id: "session", label: "Session", Icon: FlameIcon },
  { id: "presets", label: "Presets", Icon: LayersIcon },
  { id: "stats", label: "Stats", Icon: ChartIcon },
  { id: "settings", label: "Settings", Icon: GearIcon },
];

function batteryClass(level: number): string {
  if (level > 60) return "pill--good";
  if (level > 20) return "pill--warn";
  return "pill--bad";
}

export function Shell() {
  const { deviceInfo, isDemo, disconnect } = useBluetooth();
  const { status } = useDevice();
  const [tab, setTab] = useState<Tab>("session");

  const battery = status?.batteryLevel ?? null;

  return (
    <div className="shell">
      <header className="shell__header">
        <div className="shell__device">
          <span className="shell__device-dot" />
          <span className="shell__device-name">{deviceInfo.name || "Device"}</span>
          {isDemo && <span className="pill pill--ember shell__demo-pill">DEMO</span>}
        </div>
        <div className="shell__header-right">
          {battery != null && (
            <span className={`pill ${batteryClass(battery)}`}>
              {status?.isCharging && <BoltIcon size={12} />}
              <BatteryIcon size={15} level={battery} />
              {battery}%
            </span>
          )}
          <button
            className="btn btn--icon"
            onClick={disconnect}
            aria-label="Disconnect"
          >
            <PowerIcon size={17} />
          </button>
        </div>
      </header>

      <main className="shell__content">
        {tab === "session" && <SessionScreen />}
        {tab === "presets" && <PresetsScreen />}
        {tab === "stats" && <StatsScreen />}
        {tab === "settings" && <SettingsScreen />}
      </main>

      <nav className="shell__tabbar">
        {TABS.map(({ id, label, Icon }) => (
          <button
            key={id}
            className={`shell__tab ${tab === id ? "shell__tab--active" : ""}`}
            onClick={() => setTab(id)}
            aria-current={tab === id ? "page" : undefined}
          >
            <Icon size={21} />
            <span>{label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}

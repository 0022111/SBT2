import { useEffect, useState } from "react";
import { useDevice } from "../providers/deviceContext";
import { HeaterMode, heatHue } from "../core/protocol";
import { TempDial } from "./TempDial";
import { TempTrace } from "./TempTrace";
import { FlowPanel } from "./FlowPanel";
import { BowlMeter } from "./BowlMeter";
import {
  PowerIcon,
  PlusIcon,
  MinusIcon,
  ClockIcon,
  WindIcon,
} from "./Icons";
import "./SessionScreen.css";

/** Re-render every `ms` while `active` (for live elapsed displays). */
function useNow(ms: number, active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms, active]);
  return now;
}

const fmtClock = (totalSeconds: number): string => {
  const m = Math.floor(totalSeconds / 60);
  const s = Math.floor(totalSeconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
};

export function SessionScreen() {
  const {
    status,
    isCelsius,
    displayBoostDelta,
    displaySuperBoostDelta,
    effectiveTemp,
    liveSession,
    trace,
    etaSeconds,
    setTargetTemp,
    setBoostTemp,
    setSuperBoostTemp,
    setHeaterMode,
  } = useDevice();

  const now = useNow(500, !!liveSession);

  if (!status) {
    return (
      <div className="session-loading">
        <div className="session-loading__spinner" />
        <span>Waiting for device data…</span>
      </div>
    );
  }

  const mode = status.heaterMode;
  // hue follows the chamber while heating (cold blue → ember), the
  // setpoint preview when idle
  const hue = heatHue(
    status.isHeating && status.currentTemp != null
      ? status.currentTemp
      : status.targetTemp
  );

  const modeLabel =
    mode === HeaterMode.BOOST
      ? `Boost +${displayBoostDelta}°`
      : mode === HeaterMode.SUPER_BOOST
        ? `Super +${displaySuperBoostDelta}°`
        : undefined;

  const hitElapsed = liveSession?.currentHitStart
    ? Math.max(0, now - liveSession.currentHitStart) / 1000
    : null;
  const sessionElapsed = liveSession
    ? Math.max(0, now - liveSession.startedAt) / 1000
    : null;

  const selectMode = (m: number) => {
    // tapping the active boost drops back to standard; any mode while
    // the heater is off switches it on in that mode
    if (status.isHeating && mode === m) setHeaterMode(HeaterMode.ON);
    else setHeaterMode(m);
  };

  return (
    <div
      className="session"
      style={{ "--heat-hue": hue } as React.CSSProperties}
    >
      <TempDial
        targetTempC={status.targetTemp}
        currentTempC={status.currentTemp}
        isCelsius={isCelsius}
        isHeating={status.isHeating}
        setpointReached={status.setpointReached}
        isHitInProgress={status.isHitInProgress}
        modeLabel={modeLabel}
        effectiveTempDisplay={effectiveTemp}
        etaSeconds={etaSeconds}
        onCommit={setTargetTemp}
      />

      {/* fine adjust */}
      <div className="session__fine">
        <button
          className="btn btn--icon"
          onClick={() => setTargetTemp(status.targetTemp - 1)}
          aria-label="Decrease temperature"
        >
          <MinusIcon size={18} />
        </button>
        <button
          className={`session__power ${status.isHeating ? "session__power--on" : ""}`}
          onClick={() => setHeaterMode(status.isHeating ? HeaterMode.OFF : HeaterMode.ON)}
        >
          <PowerIcon size={26} />
          <span>{status.isHeating ? "ON" : "OFF"}</span>
        </button>
        <button
          className="btn btn--icon"
          onClick={() => setTargetTemp(status.targetTemp + 1)}
          aria-label="Increase temperature"
        >
          <PlusIcon size={18} />
        </button>
      </div>

      {/* live session strip */}
      <div className="card session__live">
        {liveSession ? (
          <>
            <div className="session__live-item">
              <ClockIcon size={15} />
              <span>{fmtClock(sessionElapsed ?? 0)}</span>
              <span className="session__live-label">session</span>
            </div>
            <div className="session__live-item">
              <WindIcon size={15} />
              <span>{liveSession.hitCount}</span>
              <span className="session__live-label">
                {liveSession.hitCount === 1 ? "hit" : "hits"}
              </span>
            </div>
            {hitElapsed != null ? (
              <div className="session__live-item session__live-item--hit">
                <span className="session__live-dot" />
                <span>{hitElapsed.toFixed(1)}s</span>
                <span className="session__live-label">drawing</span>
              </div>
            ) : (
              <div className="session__live-item">
                <span>{fmtClock(status.autoShutdownTimer)}</span>
                <span className="session__live-label">auto-off</span>
              </div>
            )}
          </>
        ) : (
          <span className="session__live-idle">
            Heater off — session stats start when you heat up
          </span>
        )}
      </div>

      {/* bowl extraction estimate */}
      <BowlMeter />

      {/* temperature trace */}
      {status.isHeating && <TempTrace trace={trace} isCelsius={isCelsius} />}

      {/* boost modes */}
      <div className="session__modes">
        {(
          [
            {
              m: HeaterMode.BOOST,
              name: "Boost",
              delta: displayBoostDelta,
              raw: status.boostTemp,
              set: setBoostTemp,
            },
            {
              m: HeaterMode.SUPER_BOOST,
              name: "Super Boost",
              delta: displaySuperBoostDelta,
              raw: status.superBoostTemp,
              set: setSuperBoostTemp,
            },
          ] as const
        ).map(({ m, name, delta, raw, set }) => {
          const active = mode === m;
          return (
            <div
              key={m}
              className={`card session__mode ${active ? "session__mode--active" : ""}`}
              onClick={() => selectMode(m)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === "Enter" && selectMode(m)}
            >
              <div className="session__mode-name">{name}</div>
              <div className="session__mode-delta">+{delta}°{isCelsius ? "C" : "F"}</div>
              <div className="session__mode-adjust">
                <button
                  className="session__mode-btn"
                  aria-label={`Decrease ${name}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    set(Math.max(0, raw - 1));
                  }}
                >
                  <MinusIcon size={14} />
                </button>
                <button
                  className="session__mode-btn"
                  aria-label={`Increase ${name}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    set(Math.min(30, raw + 1));
                  }}
                >
                  <PlusIcon size={14} />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* guided flows */}
      <FlowPanel />
    </div>
  );
}

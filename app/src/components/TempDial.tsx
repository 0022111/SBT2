import { useRef, useState, useCallback } from "react";
import {
  TEMP_MIN_C,
  TEMP_MAX_C,
  celsiusToF,
  clampTempC,
} from "../core/protocol";
import { tempZone, ZONE_BOUNDARIES_C } from "../core/extraction";
import "./TempDial.css";

/**
 * Draggable 270° temperature dial.
 *
 * Works in °C internally (device range 40–210), renders in the display
 * unit. The arc fill tracks the live chamber temperature; the handle marks
 * the setpoint and can be dragged anywhere along the arc.
 */

const SIZE = 300;
const CX = SIZE / 2;
const CY = SIZE / 2;
const RADIUS = 124;
const START_DEG = 135; // bottom-left
const SWEEP_DEG = 270; // clockwise to bottom-right

const polar = (deg: number, r = RADIUS) => {
  const rad = (deg * Math.PI) / 180;
  return { x: CX + r * Math.cos(rad), y: CY + r * Math.sin(rad) };
};

const arcPath = (fromDeg: number, toDeg: number, r = RADIUS) => {
  const s = polar(fromDeg, r);
  const e = polar(toDeg, r);
  const large = toDeg - fromDeg > 180 ? 1 : 0;
  return `M ${s.x} ${s.y} A ${r} ${r} 0 ${large} 1 ${e.x} ${e.y}`;
};

const tempToFrac = (c: number) =>
  Math.max(0, Math.min(1, (c - TEMP_MIN_C) / (TEMP_MAX_C - TEMP_MIN_C)));

interface TempDialProps {
  targetTempC: number;
  currentTempC: number | null;
  isCelsius: boolean;
  isHeating: boolean;
  setpointReached: boolean;
  isHitInProgress: boolean;
  /** label under the temperature, e.g. "Boost +5°" */
  modeLabel?: string;
  effectiveTempDisplay?: number;
  /** estimated seconds until setpoint, shown while heating */
  etaSeconds?: number | null;
  onCommit: (tempC: number) => void;
}

export function TempDial({
  targetTempC,
  currentTempC,
  isCelsius,
  isHeating,
  setpointReached,
  isHitInProgress,
  modeLabel,
  effectiveTempDisplay,
  etaSeconds,
  onCommit,
}: TempDialProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [dragTempC, setDragTempC] = useState<number | null>(null);
  const lastHapticRef = useRef(0);

  const shownTargetC = dragTempC ?? targetTempC;
  const toDisplay = (c: number) => (isCelsius ? Math.round(c) : celsiusToF(c));

  const targetFrac = tempToFrac(shownTargetC);
  const currentFrac = currentTempC != null ? tempToFrac(currentTempC) : 0;
  const handleDeg = START_DEG + SWEEP_DEG * targetFrac;
  const handlePos = polar(handleDeg);

  /* ── drag handling ── */

  const tempFromPointer = useCallback((clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * SIZE - CX;
    const y = ((clientY - rect.top) / rect.height) * SIZE - CY;
    const deg = (Math.atan2(y, x) * 180) / Math.PI;
    let rel = (deg - START_DEG + 360) % 360;
    if (rel > SWEEP_DEG) {
      // pointer is in the bottom gap — snap to the nearer end
      rel = rel - SWEEP_DEG < (360 - SWEEP_DEG) / 2 ? SWEEP_DEG : 0;
    }
    return clampTempC(TEMP_MIN_C + (rel / SWEEP_DEG) * (TEMP_MAX_C - TEMP_MIN_C));
  }, []);

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const temp = tempFromPointer(e.clientX, e.clientY);
    if (temp == null) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragTempC(temp);
  };

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (dragTempC == null) return;
    const temp = tempFromPointer(e.clientX, e.clientY);
    if (temp == null || temp === dragTempC) return;
    setDragTempC(temp);
    const now = performance.now();
    if (now - lastHapticRef.current > 40) {
      lastHapticRef.current = now;
      navigator.vibrate?.(3);
    }
  };

  const onPointerUp = () => {
    if (dragTempC == null) return;
    onCommit(dragTempC);
    setDragTempC(null);
  };

  const onKeyDown = (e: React.KeyboardEvent<SVGSVGElement>) => {
    const steps: Record<string, number> = {
      ArrowUp: 1,
      ArrowRight: 1,
      ArrowDown: -1,
      ArrowLeft: -1,
      PageUp: 5,
      PageDown: -5,
    };
    let next: number | null = null;
    if (e.key in steps) next = clampTempC(shownTargetC + steps[e.key]);
    else if (e.key === "Home") next = TEMP_MIN_C;
    else if (e.key === "End") next = TEMP_MAX_C;
    if (next != null) {
      e.preventDefault();
      onCommit(next);
    }
  };

  /* ── ticks ── */
  const ticks = Array.from({ length: 28 }, (_, i) => {
    const deg = START_DEG + (SWEEP_DEG / 27) * i;
    const major = i % 9 === 0;
    const r1 = RADIUS + 18;
    const r2 = major ? RADIUS + 26 : RADIUS + 23;
    return { p1: polar(deg, r1), p2: polar(deg, r2), major, key: i };
  });

  const stateClass = [
    "dial",
    isHeating ? "dial--heating" : "",
    setpointReached ? "dial--ready" : "",
    isHitInProgress ? "dial--hit" : "",
    dragTempC != null ? "dial--dragging" : "",
  ]
    .filter(Boolean)
    .join(" ");

  const bigNumber =
    isHeating && currentTempC != null && dragTempC == null
      ? toDisplay(currentTempC)
      : toDisplay(shownTargetC);
  const zone = tempZone(shownTargetC);
  const subline =
    isHeating && currentTempC != null && dragTempC == null
      ? `set ${effectiveTempDisplay ?? toDisplay(shownTargetC)}°` +
        (!setpointReached && etaSeconds != null && etaSeconds > 2
          ? ` · ~${etaSeconds}s`
          : "")
      : `${zone.name} — ${zone.blurb}`;

  return (
    <div className={stateClass}>
      <svg
        ref={svgRef}
        className="dial__svg"
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onKeyDown={onKeyDown}
        tabIndex={0}
        role="slider"
        aria-label="Target temperature"
        aria-valuemin={toDisplay(TEMP_MIN_C)}
        aria-valuemax={toDisplay(TEMP_MAX_C)}
        aria-valuenow={toDisplay(shownTargetC)}
      >
        {/* ticks */}
        {ticks.map((t) => (
          <line
            key={t.key}
            x1={t.p1.x}
            y1={t.p1.y}
            x2={t.p2.x}
            y2={t.p2.y}
            className={`dial__tick ${t.major ? "dial__tick--major" : ""}`}
          />
        ))}

        {/* track */}
        <path className="dial__track" d={arcPath(START_DEG, START_DEG + SWEEP_DEG)} />

        {/* live temperature fill */}
        {currentTempC != null && currentFrac > 0.005 && (
          <path
            className="dial__fill"
            d={arcPath(START_DEG, START_DEG + SWEEP_DEG * currentFrac)}
          />
        )}

        {/* temperature zone boundaries (flavor / balanced / potent) */}
        {ZONE_BOUNDARIES_C.map((c) => {
          const deg = START_DEG + SWEEP_DEG * tempToFrac(c);
          const p = polar(deg);
          return <circle key={c} className="dial__zone-dot" cx={p.x} cy={p.y} r="2.5" />;
        })}

        {/* setpoint marker line */}
        <line
          className="dial__target-mark"
          x1={polar(handleDeg, RADIUS - 13).x}
          y1={polar(handleDeg, RADIUS - 13).y}
          x2={polar(handleDeg, RADIUS + 13).x}
          y2={polar(handleDeg, RADIUS + 13).y}
        />

        {/* drag handle */}
        <circle className="dial__handle-halo" cx={handlePos.x} cy={handlePos.y} r="20" />
        <circle className="dial__handle" cx={handlePos.x} cy={handlePos.y} r="11" />

        {/* min/max labels */}
        <text className="dial__range-label" x={polar(START_DEG, RADIUS - 28).x} y={polar(START_DEG, RADIUS - 28).y + 4} textAnchor="middle">
          {toDisplay(TEMP_MIN_C)}°
        </text>
        <text className="dial__range-label" x={polar(START_DEG + SWEEP_DEG, RADIUS - 28).x} y={polar(START_DEG + SWEEP_DEG, RADIUS - 28).y + 4} textAnchor="middle">
          {toDisplay(TEMP_MAX_C)}°
        </text>
      </svg>

      <div className="dial__center">
        <div className="dial__value-row">
          <span className="dial__value">{bigNumber}</span>
          <span className="dial__unit">°{isCelsius ? "C" : "F"}</span>
        </div>
        <span className="dial__subline">{subline}</span>
        {modeLabel && <span className="dial__mode">{modeLabel}</span>}
        {isHitInProgress ? (
          <span className="dial__badge dial__badge--hit">DRAW</span>
        ) : setpointReached ? (
          <span className="dial__badge dial__badge--ready">READY</span>
        ) : isHeating ? (
          <span className="dial__badge dial__badge--heating">HEATING</span>
        ) : null}
      </div>
    </div>
  );
}

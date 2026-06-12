import { celsiusToF } from "../core/protocol";
import type { TracePoint } from "../hooks/useTempTrace";
import "./TempTrace.css";

const W = 320;
const H = 64;
const PAD = 4;
const WINDOW_MS = 3 * 60_000;

/** Rolling chart: live chamber temp vs the moving setpoint. The window
 * starts at 30s so early data fills the width, then grows to 3 minutes. */
export function TempTrace({
  trace,
  isCelsius,
}: {
  trace: TracePoint[];
  isCelsius: boolean;
}) {
  // right edge of the chart is the newest sample, not wall-clock time
  const now = trace.length ? trace[trace.length - 1].t : 0;
  const elapsed = trace.length ? now - trace[0].t : 0;
  const span = Math.min(WINDOW_MS, Math.max(30_000, elapsed));
  const points = trace.filter((p) => now - p.t <= span);
  const temps = points.flatMap((p) =>
    p.currentC != null ? [p.currentC, p.targetC] : [p.targetC]
  );
  if (points.length < 4 || temps.length === 0) return null;

  const lo = Math.min(...temps) - 4;
  const hi = Math.max(...temps) + 4;
  const x = (t: number) => PAD + ((t - (now - span)) / span) * (W - 2 * PAD);
  const y = (c: number) => H - PAD - ((c - lo) / (hi - lo)) * (H - 2 * PAD);

  const path = (pick: (p: TracePoint) => number | null): string =>
    points
      .map((p, i) => {
        const v = pick(p);
        if (v == null) return "";
        return `${i === 0 ? "M" : "L"}${x(p.t).toFixed(1)},${y(v).toFixed(1)}`;
      })
      .filter(Boolean)
      .join(" ");

  const last = points[points.length - 1];
  const toDisplay = (c: number) => (isCelsius ? Math.round(c) : celsiusToF(c));

  return (
    <div className="trace card">
      <svg viewBox={`0 0 ${W} ${H}`} className="trace__svg" preserveAspectRatio="none">
        <path className="trace__target" d={path((p) => p.targetC)} />
        <path className="trace__current" d={path((p) => p.currentC)} />
        {last.currentC != null && (
          <circle className="trace__dot" cx={x(last.t)} cy={y(last.currentC)} r="3" />
        )}
      </svg>
      <div className="trace__legend">
        <span className="trace__legend-item trace__legend-item--current">
          chamber {last.currentC != null ? `${toDisplay(last.currentC)}°` : "—"}
        </span>
        <span className="trace__legend-item">set {toDisplay(last.targetC)}°</span>
        <span className="trace__legend-window">
          {span < 60_000 ? `${Math.round(span / 1000)}s` : `${Math.round(span / 60_000)} min`}
        </span>
      </div>
    </div>
  );
}

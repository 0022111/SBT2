import { useMemo, useState } from "react";
import { useDevice } from "../providers/deviceContext";
import { computeStats, type SessionRecord } from "../core/sessions";
import { celsiusToF } from "../core/protocol";
import { TrashIcon, SaveIcon } from "./Icons";
import "./StatsScreen.css";

function exportSessions(sessions: SessionRecord[]) {
  const blob = new Blob(
    [JSON.stringify({ app: "SBT2", version: 2, sessions }, null, 2)],
    { type: "application/json" }
  );
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `sbt2-sessions-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

const fmtDuration = (ms: number): string => {
  const mins = Math.round(ms / 60000);
  if (mins < 1) return "<1 min";
  if (mins < 60) return `${mins} min`;
  return `${Math.floor(mins / 60)}h ${mins % 60}m`;
};

const fmtWhen = (t: number): string => {
  const d = new Date(t);
  const today = new Date();
  const sameDay = d.toDateString() === today.toDateString();
  const time = d.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
  if (sameDay) return `Today ${time}`;
  return `${d.toLocaleDateString(undefined, { month: "short", day: "numeric" })} ${time}`;
};

function BarChart({
  data,
  labelOf,
}: {
  data: { label: string; count: number }[];
  labelOf?: (d: { label: string; count: number }) => string;
}) {
  const max = Math.max(1, ...data.map((d) => d.count));
  return (
    <div className="stats__chart">
      {data.map((d, i) => (
        <div key={i} className="stats__bar-col">
          <span className="stats__bar-count">{d.count > 0 ? d.count : ""}</span>
          <div className="stats__bar-track">
            <div
              className="stats__bar"
              style={{ height: `${Math.max(d.count > 0 ? 8 : 2, (d.count / max) * 100)}%` }}
            />
          </div>
          <span className="stats__bar-label">{labelOf ? labelOf(d) : d.label}</span>
        </div>
      ))}
    </div>
  );
}

export function StatsScreen() {
  const { sessions, isCelsius, clearHistory, bowl, bowlHistory } = useDevice();
  const [confirmClear, setConfirmClear] = useState(false);

  const stats = useMemo(() => computeStats(sessions), [sessions]);
  const fmtTemp = (c: number) => (isCelsius ? c : celsiusToF(c));

  const today = new Date().toDateString();
  const bowlsToday =
    bowlHistory.filter((b) => new Date(b.endedAt).toDateString() === today)
      .length + (bowl.extracted >= 0.05 ? 1 : 0);

  const recent = useMemo(
    () => [...sessions].sort((a, b) => b.startedAt - a.startedAt).slice(0, 8),
    [sessions]
  );

  if (sessions.length === 0) {
    return (
      <div className="stats stats--empty">
        <span className="stats__empty-icon">📈</span>
        <h2>No sessions yet</h2>
        <p>
          Heat up and take a draw — sessions and hits are detected
          automatically and tracked here, on this device only.
        </p>
      </div>
    );
  }

  return (
    <div className="stats">
      {/* tiles */}
      <div className="stats__tiles">
        <div className="card stats__tile">
          <span className="stats__tile-value">{stats.hitsToday}</span>
          <span className="stats__tile-label">hits today</span>
        </div>
        <div className="card stats__tile">
          <span className="stats__tile-value">
            {stats.avgHitSeconds.toFixed(1)}s
          </span>
          <span className="stats__tile-label">avg draw</span>
        </div>
        <div className="card stats__tile">
          <span className="stats__tile-value">{bowlsToday}</span>
          <span className="stats__tile-label">
            {bowlsToday === 1 ? "bowl today" : "bowls today"}
          </span>
        </div>
        <div className="card stats__tile">
          <span className="stats__tile-value">{stats.totalSessions}</span>
          <span className="stats__tile-label">sessions</span>
        </div>
      </div>

      {stats.favoriteTempC != null && (
        <div className="card stats__favorite">
          Your sweet spot is{" "}
          <strong>
            {fmtTemp(stats.favoriteTempC)}°{isCelsius ? "C" : "F"}
          </strong>{" "}
          — {stats.avgHitsPerSession.toFixed(1)} hits per session on average.
        </div>
      )}

      {/* 7-day chart */}
      <div className="card stats__section">
        <h3 className="stats__section-title">Hits — last 7 days</h3>
        <BarChart data={stats.dailyHits} />
      </div>

      {/* temp histogram */}
      {stats.tempHistogram.length > 0 && (
        <div className="card stats__section">
          <h3 className="stats__section-title">Hits by temperature</h3>
          <BarChart
            data={stats.tempHistogram.map((b) => ({
              label: `${fmtTemp(b.tempC)}°`,
              count: b.count,
            }))}
          />
        </div>
      )}

      {/* recent sessions */}
      <div className="card stats__section">
        <h3 className="stats__section-title">Recent sessions</h3>
        <div className="stats__sessions">
          {recent.map((s: SessionRecord) => (
            <div key={s.id} className="stats__session-row">
              <div className="stats__session-main">
                <span className="stats__session-when">{fmtWhen(s.startedAt)}</span>
                <span className="stats__session-meta">
                  {fmtDuration(s.endedAt - s.startedAt)} ·{" "}
                  {s.hits.length} {s.hits.length === 1 ? "hit" : "hits"}
                  {s.demo ? " · demo" : ""}
                </span>
              </div>
              <span className="stats__session-temp">
                {fmtTemp(Math.round(s.peakTempC))}°
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="stats__actions">
        <button
          className="btn btn--ghost stats__action-btn"
          onClick={() => exportSessions(sessions)}
        >
          <SaveIcon size={16} />
          Export JSON
        </button>
        <button
          className={`btn ${confirmClear ? "btn--danger" : "btn--ghost"} stats__action-btn`}
          onClick={() => {
            if (confirmClear) {
              clearHistory();
              setConfirmClear(false);
            } else {
              setConfirmClear(true);
              setTimeout(() => setConfirmClear(false), 3000);
            }
          }}
        >
          <TrashIcon size={16} />
          {confirmClear ? "Tap again to erase" : "Clear history"}
        </button>
      </div>
    </div>
  );
}

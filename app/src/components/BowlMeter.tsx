import { useDevice } from "../providers/deviceContext";
import { BOWL_SPENT_THRESHOLD, type ZoneId } from "../core/extraction";
import "./BowlMeter.css";

const ZONE_ORDER: ZoneId[] = ["flavor", "balanced", "potent"];
const ZONE_LABEL: Record<ZoneId, string> = {
  flavor: "flavor",
  balanced: "balanced",
  potent: "potent",
};

/**
 * "How much is left in this chamber?" — the bowl extraction estimate.
 * The fill decomposes into which temperature zones did the extracting.
 */
export function BowlMeter() {
  const { bowl, estHitsLeft, newBowl, status } = useDevice();

  const pct = Math.round(bowl.extracted * 100);
  const spent = bowl.extracted >= BOWL_SPENT_THRESHOLD;
  const fresh = bowl.extracted < 0.02;

  const statusText = fresh
    ? "fresh"
    : spent
      ? "spent — pack fresh"
      : `${pct}% spent`;

  // only quote a count when it's close enough to be actionable — "~30
  // hits left" at flavor temps is honest but reads like noise
  const hitsText =
    !fresh && !spent && status?.isHeating && estHitsLeft != null && estHitsLeft <= 12
      ? ` · ~${estHitsLeft} ${estHitsLeft === 1 ? "hit" : "hits"} left`
      : "";

  return (
    <div className={`card bowl ${spent ? "bowl--spent" : ""}`}>
      <div className="bowl__row">
        <span className="bowl__title">Bowl</span>
        <span className="bowl__status">
          {statusText}
          {hitsText}
        </span>
        <button className="bowl__new" onClick={newBowl}>
          New bowl
        </button>
      </div>
      <div
        className="bowl__bar"
        role="meter"
        aria-label="Bowl extraction estimate"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        title="Estimate from time-at-temperature and draws — not a measurement"
      >
        {ZONE_ORDER.map((zone) => {
          const width = bowl.zones[zone] * 100;
          if (width < 0.5) return null;
          return (
            <div
              key={zone}
              className={`bowl__seg bowl__seg--${zone}`}
              style={{ width: `${width}%` }}
              title={`${ZONE_LABEL[zone]} ${Math.round(width)}%`}
            />
          );
        })}
      </div>
    </div>
  );
}

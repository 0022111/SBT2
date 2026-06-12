import { useState } from "react";
import { useDevice } from "../providers/deviceContext";
import {
  BUILTIN_PRESETS,
  loadCustomPresets,
  addCustomPreset,
  removeCustomPreset,
  type Preset,
} from "../core/presets";
import { celsiusToF, deltaCtoF } from "../core/protocol";
import { PlusIcon, XIcon, SaveIcon } from "./Icons";
import "./PresetsScreen.css";

export function PresetsScreen() {
  const {
    status,
    isCelsius,
    setTargetTemp,
    setBoostTemp,
    setSuperBoostTemp,
  } = useDevice();

  const [custom, setCustom] = useState<Preset[]>(loadCustomPresets);
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [appliedId, setAppliedId] = useState<string | null>(null);

  const presets = [...BUILTIN_PRESETS, ...custom];

  const fmtTemp = (c: number) => (isCelsius ? c : celsiusToF(c));
  const fmtDelta = (c: number) => (isCelsius ? c : deltaCtoF(c));

  const isActive = (p: Preset) =>
    status != null &&
    status.targetTemp === p.tempC &&
    status.boostTemp === p.boostC &&
    status.superBoostTemp === p.superBoostC;

  const apply = async (p: Preset) => {
    await setTargetTemp(p.tempC);
    await setBoostTemp(p.boostC);
    await setSuperBoostTemp(p.superBoostC);
    setAppliedId(p.id);
    navigator.vibrate?.(8);
    setTimeout(() => setAppliedId(null), 1200);
  };

  const saveCurrent = () => {
    if (!status || !name.trim()) return;
    setCustom(
      addCustomPreset({
        name: name.trim().slice(0, 24),
        icon: "★",
        tempC: status.targetTemp,
        boostC: status.boostTemp,
        superBoostC: status.superBoostTemp,
      })
    );
    setName("");
    setShowForm(false);
  };

  const remove = (id: string) => setCustom(removeCustomPreset(id));

  return (
    <div className="presets">
      <p className="presets__hint">
        Tap a preset to send its temperature and boost offsets to the device.
      </p>

      <div className="presets__grid">
        {presets.map((p) => {
          const active = isActive(p);
          const justApplied = appliedId === p.id;
          return (
            <div
              key={p.id}
              className={`card preset ${active ? "preset--active" : ""}`}
              onClick={() => apply(p)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === "Enter" && apply(p)}
            >
              {!p.builtin && (
                <button
                  className="preset__remove"
                  aria-label={`Delete ${p.name}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    remove(p.id);
                  }}
                >
                  <XIcon size={13} />
                </button>
              )}
              <span className="preset__icon">{p.icon}</span>
              <span className="preset__name">{p.name}</span>
              <span className="preset__temp">
                {fmtTemp(p.tempC)}°{isCelsius ? "C" : "F"}
              </span>
              <span className="preset__deltas">
                boost +{fmtDelta(p.boostC)}° · super +{fmtDelta(p.superBoostC)}°
              </span>
              {(active || justApplied) && (
                <span className="preset__applied">
                  {justApplied ? "sent ✓" : "active"}
                </span>
              )}
            </div>
          );
        })}

        {/* save-current card */}
        {!showForm ? (
          <button
            className="card preset preset--add"
            onClick={() => setShowForm(true)}
            disabled={!status}
          >
            <PlusIcon size={22} />
            <span className="preset__name">Save current</span>
            {status && (
              <span className="preset__deltas">
                {fmtTemp(status.targetTemp)}° / +{fmtDelta(status.boostTemp)}° / +
                {fmtDelta(status.superBoostTemp)}°
              </span>
            )}
          </button>
        ) : (
          <div className="card preset preset--form">
            <input
              className="preset__input"
              placeholder="Preset name"
              value={name}
              maxLength={24}
              autoFocus
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && saveCurrent()}
            />
            <div className="preset__form-actions">
              <button
                className="btn btn--ghost preset__form-btn"
                onClick={() => setShowForm(false)}
              >
                Cancel
              </button>
              <button
                className="btn btn--primary preset__form-btn"
                onClick={saveCurrent}
                disabled={!name.trim()}
              >
                <SaveIcon size={15} />
                Save
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

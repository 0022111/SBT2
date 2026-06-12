import { useState } from "react";
import { useDevice } from "../providers/deviceContext";
import type { FlowPlan } from "../core/flow";
import { celsiusToF, deltaCtoF } from "../core/protocol";
import { GearIcon, XIcon } from "./Icons";
import "./FlowPanel.css";

function Stepper({
  label,
  value,
  display,
  onChange,
  step = 1,
}: {
  label: string;
  value: number;
  display?: string;
  onChange: (v: number) => void;
  step?: number;
}) {
  return (
    <div className="flow-stepper">
      <span className="flow-stepper__label">{label}</span>
      <div className="flow-stepper__controls">
        <button onClick={() => onChange(value - step)} aria-label={`Decrease ${label}`}>−</button>
        <span className="flow-stepper__value">{display ?? value}</span>
        <button onClick={() => onChange(value + step)} aria-label={`Increase ${label}`}>+</button>
      </div>
    </div>
  );
}

/**
 * Guided flows: pick a plan and the app walks the setpoint up
 * automatically as you take hits.
 */
export function FlowPanel() {
  const {
    flows,
    activeFlow,
    flowProgress,
    startFlow,
    stopFlow,
    customFlow,
    updateCustomFlow,
    isCelsius,
  } = useDevice();
  const [editing, setEditing] = useState(false);

  const fmt = (c: number) => (isCelsius ? c : celsiusToF(c));
  const fmtDelta = (c: number) => (isCelsius ? c : deltaCtoF(c));
  const describe = (p: FlowPlan) =>
    `${fmt(p.startC)}→${fmt(p.maxC)}° · +${fmtDelta(p.stepC)}° / ${p.everyHits} ${
      p.everyHits === 1 ? "hit" : "hits"
    }`;

  const toggleFlow = (plan: FlowPlan) => {
    if (activeFlow?.id === plan.id) stopFlow();
    else startFlow(plan);
  };

  return (
    <div className="card flow">
      <div className="flow__header">
        <span className="flow__title">Flow</span>
        <span className="flow__hint">
          {activeFlow ? "auto-stepping the temperature" : "guided temp stepping"}
        </span>
      </div>

      <div className="flow__chips">
        {flows.map((plan) => {
          const active = activeFlow?.id === plan.id;
          return (
            <button
              key={plan.id}
              className={`flow__chip ${active ? "flow__chip--active" : ""}`}
              onClick={() => toggleFlow(plan)}
            >
              <span className="flow__chip-name">{plan.name}</span>
              <span className="flow__chip-desc">{describe(plan)}</span>
            </button>
          );
        })}
        <button
          className={`flow__chip flow__chip--gear ${editing ? "flow__chip--active" : ""}`}
          onClick={() => setEditing(!editing)}
          aria-label="Edit custom flow"
        >
          <GearIcon size={16} />
        </button>
      </div>

      {editing && (
        <div className="flow__editor">
          <Stepper
            label="Start"
            value={customFlow.startC}
            display={`${fmt(customFlow.startC)}°`}
            onChange={(v) => updateCustomFlow({ startC: v })}
          />
          <Stepper
            label="Step"
            value={customFlow.stepC}
            display={`+${fmtDelta(customFlow.stepC)}°`}
            onChange={(v) => updateCustomFlow({ stepC: v })}
          />
          <Stepper
            label="Every"
            value={customFlow.everyHits}
            display={`${customFlow.everyHits} hit${customFlow.everyHits > 1 ? "s" : ""}`}
            onChange={(v) => updateCustomFlow({ everyHits: v })}
          />
          <Stepper
            label="Max"
            value={customFlow.maxC}
            display={`${fmt(customFlow.maxC)}°`}
            onChange={(v) => updateCustomFlow({ maxC: v })}
          />
        </div>
      )}

      {activeFlow && flowProgress && (
        <div className="flow__status">
          <div className="flow__levels">
            {Array.from({ length: flowProgress.levels }, (_, i) => (
              <span
                key={i}
                className={`flow__level ${i < flowProgress.level ? "flow__level--done" : ""}`}
              />
            ))}
          </div>
          <span className="flow__status-text">
            {flowProgress.atMax
              ? `at max ${fmt(activeFlow.maxC)}°`
              : `level ${flowProgress.level}/${flowProgress.levels} · +${fmtDelta(
                  activeFlow.stepC
                )}° in ${flowProgress.hitsToNext} ${flowProgress.hitsToNext === 1 ? "hit" : "hits"}`}
          </span>
          <button className="flow__stop" onClick={stopFlow} aria-label="Stop flow">
            <XIcon size={14} />
          </button>
        </div>
      )}
    </div>
  );
}

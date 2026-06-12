/**
 * Temperature presets — built-in starting points plus user-defined ones
 * persisted to localStorage. Temperatures are always stored in °C.
 */

export interface Preset {
  id: string;
  name: string;
  icon: string;
  tempC: number;
  boostC: number;
  superBoostC: number;
  builtin?: boolean;
}

export const BUILTIN_PRESETS: Preset[] = [
  { id: "flavor", name: "Flavor", icon: "🌿", tempC: 168, boostC: 4, superBoostC: 10, builtin: true },
  { id: "balanced", name: "Balanced", icon: "⚖️", tempC: 185, boostC: 5, superBoostC: 12, builtin: true },
  { id: "clouds", name: "Clouds", icon: "☁️", tempC: 196, boostC: 6, superBoostC: 12, builtin: true },
  { id: "finisher", name: "Finisher", icon: "🔥", tempC: 205, boostC: 5, superBoostC: 5, builtin: true },
];

const STORAGE_KEY = "sbt2.v2.presets";

export function loadCustomPresets(): Preset[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomPresets(presets: Preset[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(presets));
  } catch {
    // ignore
  }
}

export function addCustomPreset(
  preset: Omit<Preset, "id" | "builtin">
): Preset[] {
  const next = [
    ...loadCustomPresets(),
    { ...preset, id: `u-${Date.now().toString(36)}` },
  ];
  saveCustomPresets(next);
  return next;
}

export function removeCustomPreset(id: string): Preset[] {
  const next = loadCustomPresets().filter((p) => p.id !== id);
  saveCustomPresets(next);
  return next;
}

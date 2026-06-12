/**
 * Session history — records of heater-on periods and the hits taken during
 * them, persisted to localStorage, plus the pure stats derived from them.
 */

export interface HitRecord {
  /** epoch ms when the draw started */
  start: number;
  durationMs: number;
  /** effective temperature (target + active boost) in °C at draw start */
  tempC: number;
}

export interface SessionRecord {
  id: string;
  deviceName: string;
  demo: boolean;
  startedAt: number;
  endedAt: number;
  hits: HitRecord[];
  peakTempC: number;
}

const STORAGE_KEY = "sbt2.v2.sessions";
const MAX_SESSIONS = 300;

export function loadSessions(): SessionRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveSession(session: SessionRecord): SessionRecord[] {
  const sessions = [...loadSessions(), session]
    .sort((a, b) => a.startedAt - b.startedAt)
    .slice(-MAX_SESSIONS);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
  } catch {
    // storage full/unavailable — stats are best-effort
  }
  return sessions;
}

export function clearSessions(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}

/* ── Live session builder ── */

export class SessionBuilder {
  private session: SessionRecord;
  private hitStart: number | null = null;
  private hitStartTempC = 0;

  constructor(deviceName: string, demo: boolean, now = Date.now()) {
    this.session = {
      id: `${now.toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      deviceName,
      demo,
      startedAt: now,
      endedAt: now,
      hits: [],
      peakTempC: 0,
    };
  }

  /** Feed one status sample. */
  sample(
    hitInProgress: boolean,
    effectiveTempC: number,
    now = Date.now()
  ): void {
    this.session.endedAt = now;
    this.session.peakTempC = Math.max(this.session.peakTempC, effectiveTempC);

    if (hitInProgress && this.hitStart === null) {
      this.hitStart = now;
      this.hitStartTempC = effectiveTempC;
    } else if (!hitInProgress && this.hitStart !== null) {
      this.session.hits.push({
        start: this.hitStart,
        durationMs: now - this.hitStart,
        tempC: this.hitStartTempC,
      });
      this.hitStart = null;
    }
  }

  get hitCount(): number {
    return this.session.hits.length + (this.hitStart !== null ? 1 : 0);
  }

  get startedAt(): number {
    return this.session.startedAt;
  }

  get currentHitStart(): number | null {
    return this.hitStart;
  }

  /** Close the session; returns it when worth keeping, else null. */
  finalize(now = Date.now()): SessionRecord | null {
    this.sample(false, 0, now); // closes any open hit
    const duration = this.session.endedAt - this.session.startedAt;
    if (this.session.hits.length === 0 && duration < 20_000) return null;
    return this.session;
  }
}

/* ── Stats ── */

export interface SessionStats {
  totalSessions: number;
  totalHits: number;
  hitsToday: number;
  sessionsToday: number;
  avgHitSeconds: number;
  avgHitsPerSession: number;
  /** most used 5°C temperature bucket, e.g. 185 */
  favoriteTempC: number | null;
  /** last 7 calendar days, oldest first */
  dailyHits: { label: string; count: number }[];
  /** hit counts per 5°C bucket across all history */
  tempHistogram: { tempC: number; count: number }[];
}

const dayKey = (t: number): string => {
  const d = new Date(t);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};

export function computeStats(
  sessions: SessionRecord[],
  now = Date.now()
): SessionStats {
  const hits = sessions.flatMap((s) => s.hits);
  const todayKey = dayKey(now);

  const hitsToday = hits.filter((h) => dayKey(h.start) === todayKey).length;
  const sessionsToday = sessions.filter(
    (s) => dayKey(s.startedAt) === todayKey
  ).length;

  const avgHitSeconds =
    hits.length > 0
      ? hits.reduce((sum, h) => sum + h.durationMs, 0) / hits.length / 1000
      : 0;

  const buckets = new Map<number, number>();
  for (const h of hits) {
    const bucket = Math.round(h.tempC / 5) * 5;
    buckets.set(bucket, (buckets.get(bucket) ?? 0) + 1);
  }
  let favoriteTempC: number | null = null;
  let best = 0;
  for (const [temp, count] of buckets) {
    if (count > best || (count === best && favoriteTempC !== null && temp > favoriteTempC)) {
      best = count;
      favoriteTempC = temp;
    }
  }

  const dailyHits: { label: string; count: number }[] = [];
  for (let i = 6; i >= 0; i--) {
    const day = new Date(now - i * 86_400_000);
    const key = dayKey(day.getTime());
    const count = hits.filter((h) => dayKey(h.start) === key).length;
    dailyHits.push({
      label: day.toLocaleDateString(undefined, { weekday: "narrow" }),
      count,
    });
  }

  const tempHistogram = [...buckets.entries()]
    .map(([tempC, count]) => ({ tempC, count }))
    .sort((a, b) => a.tempC - b.tempC);

  return {
    totalSessions: sessions.length,
    totalHits: hits.length,
    hitsToday,
    sessionsToday,
    avgHitSeconds,
    avgHitsPerSession: sessions.length ? hits.length / sessions.length : 0,
    favoriteTempC,
    dailyHits,
    tempHistogram,
  };
}

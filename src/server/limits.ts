export interface LimitsState {
  hour: string;
  hourCount: number;
  day: string;
  dayCount: number;
}

export interface LimitSettings {
  narudzbiPoSatu: number;
  ponudaDnevno: number;
}

// Counts the order being saved; an order over either limit is held instead of sent to Solo.
export function nextLimits(
  state: LimitsState | null,
  now: { hour: string; day: string },
  settings: LimitSettings,
): { state: LimitsState; hold: boolean } {
  const hourCount = (state?.hour === now.hour ? state.hourCount : 0) + 1;
  const dayCount = (state?.day === now.day ? state.dayCount : 0) + 1;
  return {
    state: { hour: now.hour, hourCount, day: now.day, dayCount },
    hold: hourCount > settings.narudzbiPoSatu || dayCount > settings.ponudaDnevno,
  };
}

export function parseLimits(raw: string | null): LimitsState | null {
  if (raw === null) return null;
  try {
    const v: unknown = JSON.parse(raw);
    if (typeof v !== 'object' || v === null) return null;
    const o = v as Record<string, unknown>;
    if (
      typeof o['hour'] === 'string' &&
      typeof o['day'] === 'string' &&
      Number.isInteger(o['hourCount']) &&
      Number.isInteger(o['dayCount'])
    ) {
      return { hour: o['hour'], hourCount: o['hourCount'] as number, day: o['day'], dayCount: o['dayCount'] as number };
    }
  } catch {
    // An unreadable counter starts again from zero.
  }
  return null;
}

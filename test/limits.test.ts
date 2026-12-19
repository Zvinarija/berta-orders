import { describe, expect, it } from 'vitest';
import { nextLimits, parseLimits } from '../src/server/limits';

const settings = { narudzbiPoSatu: 2, ponudaDnevno: 3 };
const now = { hour: '2026121810', day: '20261218' };

describe('nextLimits', () => {
  it('starts from zero and counts the saved order', () => {
    expect(nextLimits(null, now, settings)).toEqual({
      state: { hour: now.hour, hourCount: 1, day: now.day, dayCount: 1 },
      hold: false,
    });
  });

  it('holds above the hourly limit', () => {
    const s = { hour: now.hour, hourCount: 2, day: now.day, dayCount: 2 };
    expect(nextLimits(s, now, settings).hold).toBe(true);
  });

  it('rolls the hour but keeps the day', () => {
    const s = { hour: '2026121809', hourCount: 2, day: now.day, dayCount: 2 };
    const r = nextLimits(s, now, settings);
    expect(r.state).toEqual({ hour: now.hour, hourCount: 1, day: now.day, dayCount: 3 });
    expect(r.hold).toBe(false);
  });

  it('holds above the daily limit and rolls the day', () => {
    const s = { hour: '2026121809', hourCount: 1, day: now.day, dayCount: 3 };
    expect(nextLimits(s, now, settings).hold).toBe(true);
    const next = nextLimits(s, { hour: '2026121910', day: '20261219' }, settings);
    expect(next.state.dayCount).toBe(1);
    expect(next.hold).toBe(false);
  });
});

describe('parseLimits', () => {
  it('reads stored state and ignores garbage', () => {
    const s = { hour: 'h', hourCount: 1, day: 'd', dayCount: 2 };
    expect(parseLimits(JSON.stringify(s))).toEqual(s);
    expect(parseLimits(null)).toBeNull();
    expect(parseLimits('x')).toBeNull();
    expect(parseLimits('{"hour":1}')).toBeNull();
  });
});

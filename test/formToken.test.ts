import { describe, expect, it } from 'vitest';
import { issueToken, safeEqual, verifyToken } from '../src/server/formToken';

const sign = (s: string): string => `sig-${s}`;
const T0 = 1_700_000_000_000;

describe('verifyToken', () => {
  const token = issueToken(T0, sign);

  it('accepts a token at 4 s and rejects it at 3.9 s', () => {
    expect(verifyToken(token, T0 + 4000, sign)).toBe('ok');
    expect(verifyToken(token, T0 + 3900, sign)).toBe('too-fast');
  });

  it('expires after 24 hours', () => {
    expect(verifyToken(token, T0 + 24 * 3600 * 1000, sign)).toBe('ok');
    expect(verifyToken(token, T0 + 24 * 3600 * 1000 + 1, sign)).toBe('expired');
  });

  it('rejects a tampered time or signature', () => {
    expect(verifyToken(`${String(T0 - 100000)}.${token.split('.')[1]!}`, T0 + 5000, sign)).toBe('invalid');
    expect(verifyToken(`${String(T0)}.sig-other`, T0 + 5000, sign)).toBe('invalid');
  });

  it('rejects non-strings and malformed tokens', () => {
    for (const bad of [undefined, null, 5, {}, '', 'abc', '.sig', `${String(T0)}.`]) {
      expect(verifyToken(bad, T0 + 5000, sign)).toBe('invalid');
    }
  });
});

describe('safeEqual', () => {
  it('compares whole strings including length', () => {
    expect(safeEqual('abc', 'abc')).toBe(true);
    expect(safeEqual('abc', 'abd')).toBe(false);
    expect(safeEqual('abc', 'abcd')).toBe(false);
    expect(safeEqual('', '')).toBe(true);
  });
});

import { describe, expect, it } from 'vitest';
import { interpretResult } from '../src/page/submit';

describe('interpretResult poslano', () => {
  const base = { ok: true, broj: 3, ukupnoCenti: 1000, email: 'a@b.hr' };
  it('is true only for the boolean true', () => {
    expect(interpretResult({ ...base, poslano: true })).toMatchObject({ kind: 'ok', poslano: true });
  });
  it('is false when missing', () => {
    expect(interpretResult(base)).toMatchObject({ kind: 'ok', poslano: false });
  });
  it('is false for the string "true"', () => {
    expect(interpretResult({ ...base, poslano: 'true' })).toMatchObject({ kind: 'ok', poslano: false });
  });
});

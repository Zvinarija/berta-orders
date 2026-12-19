import { describe, expect, it } from 'vitest';
import { formatAmount, formatEur } from '../src/shared/money';

describe('formatAmount', () => {
  it.each([
    [0, '0,00'],
    [5, '0,05'],
    [950, '9,50'],
    [4350, '43,50'],
    [123456, '1.234,56'],
    [100000000, '1.000.000,00'],
    [1234550, '12.345,50'],
  ])('formats %i cents as %s', (cents, expected) => {
    expect(formatAmount(cents)).toBe(expected);
  });

  it('throws on negative input', () => {
    expect(() => formatAmount(-1)).toThrow(/Invalid amount/);
  });

  it('throws on fractional input', () => {
    expect(() => formatAmount(1.5)).toThrow(/Invalid amount/);
  });
});

describe('formatEur', () => {
  it('appends the euro sign after a no-break space', () => {
    expect(formatEur(4350)).toBe('43,50 €');
  });

  it('throws on negative input', () => {
    expect(() => formatEur(-100)).toThrow(/Invalid amount/);
  });
});

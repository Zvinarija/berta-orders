import { describe, expect, it } from 'vitest';
import { isStillDue, planRetry } from '../src/server/retryPlan';
import { quote } from '../src/shared/pricing';
import type { Order } from '../src/shared/validation';
import { PRODUCTS, SETTINGS } from './fixtures';

const order: Order = {
  kolicine: { M01: 2 },
  ime: 'Ana Anić',
  ulica: 'Ulica 1',
  postanskiBroj: '10000',
  mjesto: 'Zagreb',
  drzava: 'Hrvatska',
  telefon: '091 234 5678',
  email: 'ana@example.com',
  nacinPlacanja: 'uplata',
};
const total = quote(PRODUCTS, SETTINGS, order.kolicine, 'uplata', 'Hrvatska').ukupnoCenti;
const now = new Date('2026-12-18T15:00:00Z');
const minutesAgo = (m: number, s = 0): Date => new Date(now.getTime() - (m * 60 + s) * 1000);
const row = (extra: Partial<{ status: string; vrijeme: Date; podaci: string; ukupnoCenti: number }> = {}) => ({
  status: 'Čeka ponovni pokušaj',
  vrijeme: minutesAgo(1),
  podaci: JSON.stringify(order),
  ukupnoCenti: total,
  ...extra,
});
const plan = (r: ReturnType<typeof row>, mode: 'trigger' | 'menu' = 'trigger', products = PRODUCTS) =>
  planRetry(r, products, SETTINGS, now, mode);

describe('planRetry', () => {
  it('creates an offer for a waiting row', () => {
    const action = plan(row());
    expect(action.kind).toBe('create');
    if (action.kind === 'create') {
      expect(action.order).toEqual(order);
      expect(action.quote.ukupnoCenti).toBe(total);
    }
  });

  it('plans an order saved without a country as Hrvatska', () => {
    const legacy: Record<string, unknown> = { ...order };
    delete legacy['drzava'];
    const action = plan(row({ podaci: JSON.stringify(legacy) }));
    expect(action.kind).toBe('create');
    if (action.kind === 'create') expect(action.order).toEqual(order);
  });

  it.each(['Ponuda izrađena', 'Greška', 'Provjeri u Solu', ''])('skips status "%s"', (status) => {
    expect(plan(row({ status }), 'menu')).toEqual({ kind: 'skip' });
  });

  it('handles Zadržano only from the menu', () => {
    expect(plan(row({ status: 'Zadržano' }), 'trigger')).toEqual({ kind: 'skip' });
    expect(plan(row({ status: 'Zadržano' }), 'menu').kind).toBe('create');
  });

  it('leaves a recent Nova row alone and flags one older than 15 minutes', () => {
    expect(plan(row({ status: 'Nova', vrijeme: minutesAgo(14, 59) }))).toEqual({ kind: 'skip' });
    expect(plan(row({ status: 'Nova', vrijeme: minutesAgo(15, 1) }))).toEqual({ kind: 'stuck' });
  });

  it('flags a Nova row with an unreadable time as stuck', () => {
    expect(plan(row({ status: 'Nova', vrijeme: new Date('x') }))).toEqual({ kind: 'stuck' });
  });

  it('never creates an offer for a stuck row, in either mode', () => {
    expect(plan(row({ status: 'Nova', vrijeme: minutesAgo(60) }), 'menu')).toEqual({ kind: 'stuck' });
  });

  it('reports data that is not JSON', () => {
    expect(plan(row({ podaci: '{nope' }))).toEqual({ kind: 'invalid', poruka: 'Podaci narudžbe nisu čitljivi.' });
  });

  it('reports data that no longer validates', () => {
    const action = plan(row({ podaci: JSON.stringify({ ...order, email: 'x' }) }));
    expect(action.kind).toBe('invalid');
  });

  it('reports a product deactivated since the order', () => {
    const products = PRODUCTS.map((p) => (p.sifra === 'M01' ? { ...p, aktivno: false } : p));
    expect(plan(row(), 'trigger', products).kind).toBe('invalid');
  });

  it('reports a price change with both amounts', () => {
    const products = PRODUCTS.map((p) => (p.sifra === 'M01' ? { ...p, cijenaCenti: 1300 } : p));
    expect(plan(row(), 'trigger', products)).toEqual({ kind: 'price-changed', savedCenti: total, nowCenti: total + 100 });
  });
});

describe('isStillDue', () => {
  const read = { status: 'Čeka ponovni pokušaj', pokusaji: 2 };
  it('is true when status and attempts are unchanged', () => {
    expect(isStillDue({ ...read }, read)).toBe(true);
  });
  it('is false when the status, the attempts or the row changed', () => {
    expect(isStillDue({ status: 'Provjeri u Solu', pokusaji: 2 }, read)).toBe(false);
    expect(isStillDue({ status: read.status, pokusaji: 3 }, read)).toBe(false);
    expect(isStillDue(null, read)).toBe(false);
  });
});

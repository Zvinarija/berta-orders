import type { Product, Settings } from '../shared/catalogue';
import { formatEur } from '../shared/money';
import { quote } from '../shared/pricing';
import type { Quote } from '../shared/pricing';
import { validateOrder, withDefaultCountry } from '../shared/validation';
import type { Order } from '../shared/validation';
import { STATUS } from './sheetSchema';

export type RetryAction =
  | { kind: 'skip' }
  | { kind: 'stuck' }
  | { kind: 'invalid'; poruka: string }
  | { kind: 'price-changed'; savedCenti: number; nowCenti: number }
  | { kind: 'create'; order: Order; quote: Quote };

export const STUCK_AFTER_MS = 15 * 60 * 1000;

export function priceChangedMessage(savedCenti: number, nowCenti: number): string {
  return `Cijene su se promijenile od narudžbe (${formatEur(savedCenti)} → ${formatEur(nowCenti)}). Provjerite s kupcem.`;
}

export function planRetry(
  row: { status: string; vrijeme: Date; podaci: string; ukupnoCenti: number },
  products: Product[],
  settings: Settings,
  now: Date,
  mode: 'trigger' | 'menu',
): RetryAction {
  if (row.status === STATUS.nova) {
    // An unreadable time counts as old: the safe outcome is a manual check, never a second offer.
    const age = now.getTime() - row.vrijeme.getTime();
    return Number.isNaN(age) || age >= STUCK_AFTER_MS ? { kind: 'stuck' } : { kind: 'skip' };
  }
  const handled = row.status === STATUS.cekaPonovniPokusaj || (mode === 'menu' && row.status === STATUS.zadrzano);
  if (!handled) return { kind: 'skip' };

  let parsed: unknown;
  try {
    parsed = JSON.parse(row.podaci);
  } catch {
    return { kind: 'invalid', poruka: 'Podaci narudžbe nisu čitljivi.' };
  }
  const checked = validateOrder(withDefaultCountry(parsed), products, settings);
  if (!checked.ok) {
    return { kind: 'invalid', poruka: `Narudžba više nije ispravna: ${checked.errors.map((e) => e.poruka).join(' ')}` };
  }
  const q = quote(products, settings, checked.order.kolicine, checked.order.nacinPlacanja, checked.order.drzava);
  if (q.ukupnoCenti !== row.ukupnoCenti) {
    return { kind: 'price-changed', savedCenti: row.ukupnoCenti, nowCenti: q.ukupnoCenti };
  }
  return { kind: 'create', order: checked.order, quote: q };
}

// A row is still due when nobody changed its status or attempt count since it was read.
export function isStillDue(
  now: { status: string; pokusaji: number } | null,
  read: { status: string; pokusaji: number },
): boolean {
  return now !== null && now.status === read.status && now.pokusaji === read.pokusaji;
}

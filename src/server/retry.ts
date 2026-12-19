import type { Product } from '../shared/catalogue';
import type { Quote } from '../shared/pricing';
import type { Order } from '../shared/validation';
import { withScriptLock } from './lock';
import { notifyOwner } from './notify';
import { outcomePatch } from './outcome';
import type { RowPatch } from './outcome';
import { isStillDue, planRetry, priceChangedMessage } from './retryPlan';
import type { RetryAction } from './retryPlan';
import { STATUS } from './sheetSchema';
import { clearCache, getCatalogue, getOrderState, getSettings, listOrderRows, updateOrder } from './sheets';
import type { OrderRow } from './sheets';
import type { ServerSettings } from './sheetParse';
import { createOffer } from './solo';
import { buildOfferPayload } from './soloPayload';
import type { SoloResult } from './soloResponse';
import { firstThisHour } from './throttle';

const TIMEZONE = 'Europe/Zagreb';
// Apps Script stops an execution at 6 minutes; one row can take its lock wait plus the Solo call and its 5 s spacing.
const TIME_BUDGET_MS = 3 * 60 * 1000;
const STUCK_TEXT = 'Nije poznato je li ponuda izrađena. Provjerite u Solu.';

export function zagreb(pattern: string): string {
  return Utilities.formatDate(new Date(), TIMEZONE, pattern);
}

export function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export interface OfferJob {
  broj: number;
  order: Order;
  q: Quote;
  products: Product[];
  settings: ServerSettings;
  pokusaji: number;
  // True for a repeated attempt: the row is marked Provjeri u Solu before Solo is called, and the attempt is
  // counted whatever the outcome. A repeated attempt that never got the lock writes nothing.
  retry: boolean;
  // Checked under the lock; false means another run already dealt with the row.
  stillDue?: () => boolean;
}

// Stays on the row if the run dies during the Solo call, so it must stay true then.
const IN_PROGRESS = 'Ponuda se izrađivala; ako ovaj tekst ostane, provjerite u Solu je li izrađena.';

export type OfferResult =
  | { kind: 'status'; status: string }
  // The script lock was not obtained; the row is untouched and due again on the next run.
  | { kind: 'busy' }
  // Another run changed the row first.
  | { kind: 'handled' }
  // An error before Solo was called; the row is untouched.
  | { kind: 'untouched' };

// Creates the Solo offer for a saved order and writes the outcome to its row. Returns the row's new status,
// or why nothing was written. Never throws for a Solo or sheet failure: those end up on the row.
export function createAndRecordOffer(job: OfferJob): OfferResult {
  const { broj, order, q, products, settings } = job;
  const counted = (patch: RowPatch): RowPatch =>
    job.retry && patch.Pokušaji === undefined ? { ...patch, Pokušaji: job.pokusaji + 1 } : patch;
  const state: { solo?: SoloResult; entered: boolean; skipped: boolean; marked: boolean; status: string } = {
    entered: false,
    skipped: false,
    marked: false,
    status: '',
  };
  try {
    const message = withScriptLock(() => {
      state.entered = true;
      if (job.stillDue && !job.stillDue()) {
        state.skipped = true;
        return null;
      }
      // If the script dies during the Solo call the row must not look retryable.
      if (job.retry) {
        updateOrder(broj, { Status: STATUS.provjeriUSolu, Greška: IN_PROGRESS });
        state.marked = true;
      }
      const answer = createOffer((token) =>
        buildOfferPayload(order, q, products, settings, token, { brojNarudzbe: broj, datum: zagreb('yyyy-MM-dd') }),
      );
      state.solo = answer;
      const { patch, notify } = outcomePatch(answer, q.ukupnoCenti, job.pokusaji);
      const full = counted(patch);
      updateOrder(broj, full);
      state.status = String(full.Status);
      return notify;
    });
    if (state.skipped) return { kind: 'handled' };
    if (message !== null) notifyOwner(`narudžba ${String(broj)} treba pažnju`, message, broj);
    return { kind: 'status', status: state.status };
  } catch (error) {
    const message = errorText(error);
    console.error(`Offer for order ${String(broj)}: ${message}`);
    if (job.retry && !state.entered) return { kind: 'busy' };
    if (job.retry && !state.marked) {
      notifyOwner(`narudžba ${String(broj)}: greška`, `Ponuda nije izrađena, redak narudžbe nije promijenjen. ${message}`, broj);
      return { kind: 'untouched' };
    }
    const answered = state.solo;
    let patch: RowPatch | null;
    let alert: string | null = message;
    if (answered?.ok) {
      const outcome = outcomePatch(answered, q.ukupnoCenti, job.pokusaji);
      const mismatch = answered.ukupnoCenti === q.ukupnoCenti ? '' : ` ${String(outcome.patch.Greška)}`;
      patch = {
        Status: STATUS.provjeriUSolu,
        'Broj ponude': answered.brojPonude,
        'ID ponude': answered.id,
        PDF: answered.pdf,
        Greška: `Ponuda ${answered.brojPonude} je izrađena u Solu, ali zapis nije spremljen: ${message}${mismatch}`,
      };
      alert = `Ponuda ${answered.brojPonude} je izrađena u Solu, ali podaci nisu upisani u tablicu. ${message}${mismatch}`;
    } else if (answered) {
      const outcome = outcomePatch(answered, q.ukupnoCenti, job.pokusaji);
      patch = { ...outcome.patch, Greška: `${String(outcome.patch.Greška ?? '')} (zapis nije spremljen: ${message})` };
      alert = outcome.notify === null ? null : `${outcome.notify} (zapis nije spremljen: ${message})`;
    } else if (!state.entered) {
      patch = { Status: STATUS.cekaPonovniPokusaj, Greška: message };
      alert = null;
    } else {
      patch = { Status: STATUS.greska, Greška: message };
    }
    if (job.retry) {
      // The row already says Provjeri u Solu, which is the safe state; a second write could fail the same way.
      patch = null;
      let actual: string = STATUS.provjeriUSolu;
      try {
        actual = getOrderState(broj)?.status ?? actual;
      } catch {
        // The sheet is the likely reason for the failure; the safe status is assumed.
      }
      state.status = actual;
      alert = `${alert ?? message} Redak narudžbe ima status ${actual}.`;
    } else if (state.entered) {
      patch = counted(patch);
    }
    if (patch !== null) {
      const row = patch;
      try {
        withScriptLock(() => {
          updateOrder(broj, row);
        });
      } catch (inner) {
        console.error(`Row ${String(broj)} not marked: ${errorText(inner)}`);
        alert = `${alert ?? message} Redak narudžbe može ostati sa statusom Nova.`;
      }
    }
    if (alert !== null) notifyOwner(`narudžba ${String(broj)}: greška`, alert, broj);
    return { kind: 'status', status: job.retry ? state.status : String(patch?.Status) };
  }
}

export interface RetrySummary {
  created: number;
  waiting: number;
  check: number;
  failed: number;
  left: number;
  busy: number;
  handled: number;
  // Rows that needed an offer while no Solo token is stored.
  noToken: number;
}

function markRow(row: OrderRow, patch: RowPatch, text: string): 'written' | 'handled' | 'busy' {
  let entered = false;
  let written: boolean;
  try {
    written = withScriptLock(() => {
      entered = true;
      if (!isStillDue(getOrderState(row.broj), row)) return false;
      updateOrder(row.broj, patch);
      return true;
    });
  } catch (error) {
    if (entered) throw error;
    return 'busy';
  }
  if (!written) return 'handled';
  notifyOwner(`narudžba ${String(row.broj)} treba pažnju`, text, row.broj);
  return 'written';
}

export function runRetries(mode: 'trigger' | 'menu'): RetrySummary {
  const started = Date.now();
  clearCache();
  const products = getCatalogue();
  const settings = getSettings();
  const now = new Date();
  const summary: RetrySummary = { created: 0, waiting: 0, check: 0, failed: 0, left: 0, noToken: 0, busy: 0, handled: 0 };

  const planned: Array<{ row: OrderRow; action: RetryAction }> = [];
  for (const row of listOrderRows()) {
    const action = planRetry(row, products, settings, now, mode);
    if (action.kind !== 'skip') planned.push({ row, action });
  }
  const hasToken = Boolean(PropertiesService.getScriptProperties().getProperty('SOLO_TOKEN'));

  const count = (outcome: 'written' | 'handled' | 'busy', as: 'check' | 'failed'): void => {
    if (outcome === 'written') summary[as]++;
    else summary[outcome]++;
  };

  for (const { row, action } of planned) {
    if (Date.now() - started > TIME_BUDGET_MS) {
      summary.left++;
      continue;
    }
    if (action.kind === 'create' && !hasToken) {
      summary.noToken++;
      continue;
    }
    try {
      switch (action.kind) {
        case 'stuck':
          count(markRow(row, { Status: STATUS.provjeriUSolu, Greška: STUCK_TEXT }, STUCK_TEXT), 'check');
          break;
        case 'invalid':
          count(markRow(row, { Status: STATUS.greska, Greška: action.poruka }, action.poruka), 'failed');
          break;
        case 'price-changed': {
          const text = priceChangedMessage(action.savedCenti, action.nowCenti);
          count(markRow(row, { Status: STATUS.greska, Greška: text }, text), 'failed');
          break;
        }
        case 'create': {
          const result = createAndRecordOffer({
            broj: row.broj,
            order: action.order,
            q: action.quote,
            products,
            settings,
            pokusaji: row.pokusaji,
            retry: true,
            stillDue: () => isStillDue(getOrderState(row.broj), row),
          });
          if (result.kind === 'status') {
            if (result.status === STATUS.ponudaIzradena) summary.created++;
            else if (result.status === STATUS.cekaPonovniPokusaj) summary.waiting++;
            else if (result.status === STATUS.provjeriUSolu) summary.check++;
            else summary.failed++;
          } else if (result.kind === 'untouched') summary.failed++;
          else count(result.kind, 'failed');
          break;
        }
        case 'skip':
          break;
      }
    } catch (error) {
      summary.failed++;
      console.error(`Retry of order ${String(row.broj)}: ${errorText(error)}`);
    }
  }
  return summary;
}

// Time-driven trigger, every 15 minutes.
export function retryFailed(): void {
  try {
    const summary = runRetries('trigger');
    if (summary.noToken > 0 && firstThisHour('no-token', zagreb('yyyyMMddHH'))) {
      notifyOwner('Solo API token nije upisan', 'Ponude se ne izrađuju jer Solo API token nije upisan. Upišite ga u Narudžbe › Postavi tablicu.');
    }
  } catch (error) {
    console.error(`retryFailed: ${errorText(error)}`);
    if (firstThisHour('retry-error', zagreb('yyyyMMddHH'))) {
      notifyOwner('automatski ponovni pokušaji ne rade', errorText(error));
    }
  }
}

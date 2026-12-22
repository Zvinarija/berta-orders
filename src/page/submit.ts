import type { FieldError, Order } from '../shared/validation';

export const GENERIC_MESSAGE =
  'Narudžbu trenutno ne možemo poslati. Vaši podaci su sačuvani na ovoj stranici; pokušajte ponovno za minutu ili nam pišite na WhatsApp.';

export type SubmitPayload = Order & { token: string; kljuc: string; web: string };

export type Outcome =
  | { kind: 'ok'; broj: number; ukupnoCenti: number; email: string; poslano: boolean }
  | { kind: 'errors'; errors: FieldError[] }
  | { kind: 'message'; text: string };

interface ScriptRunner {
  withSuccessHandler(handler: (result: unknown) => void): ScriptRunner;
  withFailureHandler(handler: (error: unknown) => void): ScriptRunner;
  submitOrder(payload: SubmitPayload): void;
}

declare const google: { script: { run: ScriptRunner } } | undefined;

export function buildPayload(order: Order, token: string, kljuc: string, web: string): SubmitPayload {
  return { ...order, token, kljuc, web };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFieldError(value: unknown): value is FieldError {
  return isRecord(value) && typeof value['polje'] === 'string' && typeof value['poruka'] === 'string';
}

export function interpretResult(raw: unknown): Outcome {
  if (!isRecord(raw)) return { kind: 'message', text: GENERIC_MESSAGE };
  if (raw['ok'] === true) {
    const broj = raw['broj'];
    const ukupno = raw['ukupnoCenti'];
    const email = raw['email'];
    return {
      kind: 'ok',
      broj: typeof broj === 'number' ? broj : 0,
      ukupnoCenti: typeof ukupno === 'number' ? ukupno : 0,
      email: typeof email === 'string' ? email : '',
      poslano: raw['poslano'] === true,
    };
  }
  const errors = raw['errors'];
  if (Array.isArray(errors) && errors.length > 0 && errors.every(isFieldError)) return { kind: 'errors', errors };
  const poruka = raw['poruka'];
  return { kind: 'message', text: typeof poruka === 'string' && poruka !== '' ? poruka : GENERIC_MESSAGE };
}

// Calls the handler exactly once, whichever of the success and failure paths Apps Script takes.
export function sendOrder(payload: SubmitPayload, done: (outcome: Outcome) => void): void {
  let finished = false;
  const finish = (outcome: Outcome): void => {
    if (finished) return;
    finished = true;
    done(outcome);
  };
  try {
    if (typeof google === 'undefined') throw new Error('google.script.run is not available');
    google.script.run
      .withSuccessHandler((result) => {
        finish(interpretResult(result));
      })
      .withFailureHandler(() => {
        finish({ kind: 'message', text: GENERIC_MESSAGE });
      })
      .submitOrder(payload);
  } catch {
    finish({ kind: 'message', text: GENERIC_MESSAGE });
  }
}

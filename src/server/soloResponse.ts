import { eurosToCents } from './sheetParse';

// 'check': Solo may already have created the offer, so only a person looking in Solo can decide.
export type SoloRetry = 'wait' | 'later' | 'never' | 'check';

export type SoloResult =
  | { ok: true; id: string; brojPonude: string; pdf: string; ukupnoCenti: number }
  | { ok: false; code: number | null; message: string; retry: SoloRetry };

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function failure(code: number | null, retry: SoloRetry, solo: string | null, fallback: string): SoloResult {
  return { ok: false, code, message: solo ?? fallback, retry };
}

function statusCode(v: unknown): number | null {
  if (typeof v === 'number' && Number.isInteger(v)) return v;
  if (typeof v === 'string' && /^\d+$/.test(v.trim())) return Number(v.trim());
  return null;
}

export function parseSoloResponse(httpStatus: number, body: string): SoloResult {
  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    json = undefined;
  }
  const obj = isRecord(json) ? json : null;
  const code = obj ? statusCode(obj['status']) : null;
  const solo = obj && typeof obj['message'] === 'string' && obj['message'].trim() !== '' ? obj['message'].trim() : null;
  const http = `HTTP ${String(httpStatus)}`;

  if (obj !== null && code === 0) {
    const ponuda = obj['ponuda'];
    if (isRecord(ponuda)) {
      const { id, broj_ponude: broj, pdf, bruto_suma: bruto } = ponuda;
      const cents = eurosToCents(bruto);
      if (
        typeof id === 'string' &&
        id !== '' &&
        (typeof broj === 'string' || typeof broj === 'number') &&
        typeof pdf === 'string' &&
        cents !== null
      ) {
        return { ok: true, id, brojPonude: String(broj), pdf, ukupnoCenti: cents };
      }
    }
    return failure(0, 'check', solo, `Solo reported success without a usable offer (${http}).`);
  }

  if (code === 100) return failure(code, 'wait', solo, `Solo asks to wait between calls (${http}).`);
  if (code !== null && code >= 101 && code <= 127) {
    return failure(code, 'never', solo, `Solo rejected the request with code ${String(code)} (${http}).`);
  }
  if (code !== null) return failure(code, httpStatus >= 500 ? 'check' : 'later', solo, `Solo returned an unknown code ${String(code)} (${http}).`);

  if (httpStatus === 429) return failure(null, 'later', solo, `Solo rate limit reached (${http}).`);
  return failure(null, 'check', solo, `Solo returned no readable result (${http}).`);
}

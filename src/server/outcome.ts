import { formatEur } from '../shared/money';
import type { SoloResult } from './soloResponse';
import { STATUS } from './sheetSchema';

export type RowPatch = Partial<
  Record<
    'Status' | 'Broj ponude' | 'PDF' | 'Greška' | 'Pokušaji' | 'ID ponude' | 'Slanje kupcu' | 'Pokušaji slanja',
    string | number
  >
>;

const MAX_ATTEMPTS = 5;

const NEVER_MESSAGES: Record<number, string> = {
  101: 'Solo ne prihvaća API token. Upišite novi u Narudžbe › Postavi tablicu.',
  102: 'Potrošen je mjesečni broj ponuda u Solu.',
};

export function outcomePatch(
  r: SoloResult,
  ukupnoCenti: number,
  pokusaji: number,
): { patch: RowPatch; notify: string | null } {
  if (r.ok) {
    const ids = { 'Broj ponude': r.brojPonude, PDF: r.pdf, 'ID ponude': r.id };
    if (r.ukupnoCenti === ukupnoCenti) {
      return { patch: { Status: STATUS.ponudaIzradena, ...ids, Greška: '' }, notify: null };
    }
    const message = `Iznos ponude u Solu (${formatEur(r.ukupnoCenti)}) razlikuje se od narudžbe (${formatEur(ukupnoCenti)}). Provjerite ponudu prije slanja.`;
    return { patch: { Status: STATUS.greska, ...ids, Greška: message }, notify: message };
  }

  switch (r.retry) {
    case 'wait':
    case 'later': {
      const attempts = pokusaji + 1;
      if (attempts >= MAX_ATTEMPTS) {
        const message = `Ponuda nije izrađena nakon ${String(attempts)} pokušaja: ${r.message}`;
        return { patch: { Status: STATUS.greska, Pokušaji: attempts, Greška: message }, notify: message };
      }
      return {
        patch: { Status: STATUS.cekaPonovniPokusaj, Pokušaji: attempts, Greška: r.message },
        notify: null,
      };
    }
    case 'check': {
      const message = `Nije sigurno je li ponuda izrađena. Provjerite u Solu prije ponovnog pokušaja. ${r.message}`;
      return { patch: { Status: STATUS.provjeriUSolu, Greška: message }, notify: message };
    }
    case 'never': {
      const message = (r.code !== null ? NEVER_MESSAGES[r.code] : undefined) ?? r.message;
      return { patch: { Status: STATUS.greska, Greška: message }, notify: message };
    }
  }
}

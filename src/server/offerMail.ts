import type { NacinPlacanja } from '../shared/catalogue';
import { formatEur } from '../shared/money';
import { SLANJE, STATUS } from './sheetSchema';

export const SHOP_NAME = 'ANTI-VITRIOL';
export const MAX_SEND_ATTEMPTS = 3;
export const SEND_AFTER_MS = 5 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
export const MAX_PDF_BYTES = 5 * 1024 * 1024;

export interface OfferMailInput {
  ime: string;
  broj: number;
  brojPonude: string;
  ukupnoCenti: number;
  nacinPlacanja: NacinPlacanja;
  rokDana: number;
}

function validity(rokDana: number): string {
  if (rokDana <= 0) return '';
  return rokDana === 1 ? 'Ponuda vrijedi 1 dan.' : `Ponuda vrijedi ${String(rokDana)} dana.`;
}

export function buildOfferMail(m: OfferMailInput): { subject: string; body: string } {
  const lead =
    m.nacinPlacanja === 'uplata'
      ? 'Podaci za plaćanje (IBAN i poziv na broj) nalaze se u ponudi. Narudžbu šaljemo kad uplata stigne.'
      : 'Plaćate pouzećem pri preuzimanju paketa. Narudžbu šaljemo u sljedećih nekoliko dana.';
  const payment = [lead, validity(m.rokDana)].filter((s) => s !== '').join(' ');
  const body = [
    `Poštovani/a ${m.ime},`,
    `hvala na narudžbi br. ${String(m.broj)}. U privitku je ponuda br. ${m.brojPonude} na iznos ${formatEur(m.ukupnoCenti)}.`,
    payment,
    'Ako želite nešto promijeniti, odgovorite na ovu poruku ili nam pišite na WhatsApp ili Messenger.',
    SHOP_NAME,
  ].join('\n\n');
  return { subject: `Ponuda za narudžbu br. ${String(m.broj)} – ${SHOP_NAME}`, body };
}

export interface SendRow {
  status: string;
  slanje: string;
  pokusajiSlanja: number;
  vrijeme: Date;
}

// What the trigger or the menu does with a row: send the offer, leave the row, or mark it expired.
export function sendAction(row: SendRow, now: Date, enabled: boolean, rokDana: number): 'skip' | 'send' | 'expired' {
  if (!enabled || row.status !== STATUS.ponudaIzradena || row.slanje !== SLANJE.ceka) return 'skip';
  if (row.pokusajiSlanja >= MAX_SEND_ATTEMPTS) return 'skip';
  const age = now.getTime() - row.vrijeme.getTime();
  // An unreadable time sends: the row needs no manual check, the offer's own date is in Solo.
  if (Number.isNaN(age)) return 'send';
  if (age < SEND_AFTER_MS) return 'skip';
  return rokDana > 0 && age > rokDana * DAY_MS ? 'expired' : 'send';
}

export type SendResult = { ok: true; vrijeme: string } | { ok: false; razlog: string };

export function sendPatch(
  r: SendResult,
  pokusajiSlanja: number,
): { patch: Partial<Record<'Status' | 'Slanje kupcu' | 'Pokušaji slanja', string | number>>; notify: string | null } {
  const attempts = pokusajiSlanja + 1;
  if (r.ok) {
    return {
      patch: { Status: STATUS.ponudaPoslana, 'Slanje kupcu': `${SLANJE.poslano} ${r.vrijeme}`, 'Pokušaji slanja': attempts },
      notify: null,
    };
  }
  if (attempts < MAX_SEND_ATTEMPTS) {
    return { patch: { 'Slanje kupcu': SLANJE.ceka, 'Pokušaji slanja': attempts }, notify: null };
  }
  return {
    patch: { 'Slanje kupcu': `${SLANJE.nijePoslano}: ${r.razlog}`, 'Pokušaji slanja': attempts },
    notify: `Ponuda nije poslana kupcu nakon ${String(attempts)} pokušaja: ${r.razlog} Pošaljite je iz Sola.`,
  };
}

export function attachmentName(brojPonude: string): string {
  return `Ponuda-${brojPonude.replace(/[^A-Za-z0-9-]/g, '-')}.pdf`;
}

// Why a fetched answer is not a usable offer PDF, or null when it is.
export function pdfProblem(code: number, bytes: ArrayLike<number>): string | null {
  if (code !== 200) return `Solo nije vratio PDF (HTTP ${String(code)}).`;
  const magic = [0x25, 0x50, 0x44, 0x46];
  if (bytes.length < magic.length || magic.some((b, i) => bytes[i] !== b)) return 'Solo nije vratio PDF.';
  if (bytes.length > MAX_PDF_BYTES) return 'PDF je prevelik.';
  return null;
}

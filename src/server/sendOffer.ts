import type { Order } from '../shared/validation';
import { withScriptLock } from './lock';
import { notifyOwner } from './notify';
import { attachmentName, buildOfferMail, MAX_SEND_ATTEMPTS, pdfProblem, sendPatch, SHOP_NAME } from './offerMail';
import type { SendResult } from './offerMail';
import { SLANJE, STATUS } from './sheetSchema';
import { getMailJob, updateOrder } from './sheets';
import type { ServerSettings } from './sheetParse';
import { firstToday } from './throttle';

const MIN_QUOTA = 5;
const UNRECORDED =
  'Ponuda je poslana kupcu, ali zapis u tablici nije spremljen. Skripta je može poslati još jednom; upišite u "Slanje kupcu" Poslano da to spriječite.';
const EXPIRED = 'ponuda je istekla.';
const UNREADABLE = 'Podaci narudžbe nisu čitljivi.';

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function parseOrder(podaci: string): Order | null {
  try {
    const o: unknown = JSON.parse(podaci);
    if (typeof o !== 'object' || o === null) return null;
    const r = o as Record<string, unknown>;
    const ok = [r['email'], r['ime'], r['nacinPlacanja']].every((v) => typeof v === 'string' && v !== '');
    return ok ? (o as Order) : null;
  } catch {
    return null;
  }
}

function fetchPdf(link: string): { ok: true; blob: GoogleAppsScript.Base.Blob } | { ok: false; razlog: string } {
  if (link === '') return { ok: false, razlog: 'Nema poveznice na PDF.' };
  try {
    const answer = UrlFetchApp.fetch(link, { muteHttpExceptions: true, followRedirects: true });
    const blob = answer.getBlob();
    const problem = pdfProblem(answer.getResponseCode(), blob.getBytes());
    return problem === null ? { ok: true, blob } : { ok: false, razlog: problem };
  } catch (error) {
    return { ok: false, razlog: `PDF nije dohvaćen: ${message(error)}` };
  }
}

// Sends the offer of one order if its row is still Čeka. Never throws. Returns true when the row is now Ponuda poslana.
export function deliverOffer(broj: number, settings: ServerSettings): boolean {
  let sent = false;
  let notify: string | null = null;
  let quotaLow = false;
  let unrecorded = false;
  try {
    withScriptLock(() => {
      const job = getMailJob(broj);
      if (
        !job ||
        job.status !== STATUS.ponudaIzradena ||
        job.slanje !== SLANJE.ceka ||
        job.pokusajiSlanja >= MAX_SEND_ATTEMPTS ||
        !settings.slanjePonuda
      ) {
        return;
      }
      const order = parseOrder(job.podaci);
      if (order && MailApp.getRemainingDailyQuota() < MIN_QUOTA) {
        quotaLow = true;
        return;
      }
      let result: SendResult;
      if (!order) {
        result = { ok: false, razlog: UNREADABLE };
      } else {
        const pdf = fetchPdf(job.pdf);
        if (!pdf.ok) {
          result = pdf;
        } else {
          const mail = buildOfferMail({
            ime: order.ime,
            broj,
            brojPonude: job.brojPonude,
            ukupnoCenti: job.ukupnoCenti,
            nacinPlacanja: order.nacinPlacanja,
            rokDana: settings.rokDana,
          });
          try {
            MailApp.sendEmail({
              to: order.email,
              subject: mail.subject,
              body: mail.body,
              name: SHOP_NAME,
              attachments: [pdf.blob.setName(attachmentName(job.brojPonude))],
            });
            result = { ok: true, vrijeme: Utilities.formatDate(new Date(), 'Europe/Zagreb', 'dd.MM.yyyy. HH:mm') };
          } catch (error) {
            result = { ok: false, razlog: `E-pošta nije poslana: ${message(error)}` };
          }
        }
      }
      const planned = sendPatch(result, job.pokusajiSlanja);
      try {
        updateOrder(broj, planned.patch);
        sent = result.ok;
        notify = planned.notify;
      } catch (error) {
        console.error(`Offer mail for order ${String(broj)}: row not written: ${message(error)}`);
        if (result.ok) {
          unrecorded = true;
          notify = UNRECORDED;
        } else {
          notify = planned.notify;
        }
      }
    });
  } catch (error) {
    console.error(`Offer mail for order ${String(broj)}: ${message(error)}`);
    return false;
  }
  try {
    if (quotaLow && firstToday('mail-quota')) {
      notifyOwner('dnevni limit e-pošte', 'Gmail je potrošio dnevni broj poruka; ponude se šalju kupcima sutra.');
    }
    if (notify !== null) {
      const subject = unrecorded ? 'ponuda poslana, zapis nije spremljen' : 'ponuda nije poslana';
      notifyOwner(`narudžba ${String(broj)}: ${subject}`, notify, broj);
    }
  } catch (error) {
    console.warn(`Offer mail alert failed: ${message(error)}`);
  }
  return sent;
}

// Marks a row that is still Čeka as expired and alerts once. Never throws. Returns true when the row was marked.
export function expireOffer(broj: number): boolean {
  let marked = false;
  try {
    withScriptLock(() => {
      const job = getMailJob(broj);
      if (!job || job.status !== STATUS.ponudaIzradena || job.slanje !== SLANJE.ceka) return;
      updateOrder(broj, { 'Slanje kupcu': `${SLANJE.nijePoslano}: ${EXPIRED}` });
      marked = true;
    });
  } catch (error) {
    console.error(`Offer expiry for order ${String(broj)}: ${message(error)}`);
    return false;
  }
  if (marked) {
    notifyOwner(
      `narudžba ${String(broj)}: ponuda nije poslana`,
      'Ponuda nije poslana kupcu jer je istekla (rok_dana). Pošaljite novu iz Sola ako kupac još želi narudžbu.',
      broj,
    );
  }
  return marked;
}

import type { Product } from '../shared/catalogue';
import { quote as makeQuote } from '../shared/pricing';
import { validateOrder, withDefaultCountry } from '../shared/validation';
import type { FieldError } from '../shared/validation';
import { issueToken, verifyToken } from './formToken';
import { formSecret } from './formSecret';
import { withScriptLock } from './lock';
import { notifyOwner } from './notify';
import { nextLimits, parseLimits } from './limits';
import { buildPageData, jsonForHtml } from './pageData';
import type { PageData } from './pageData';
import { createAndRecordOffer, errorText, zagreb } from './retry';
import { STATUS } from './sheetSchema';
import { appendOrder, findOrderByKey, getCatalogue, getSettings } from './sheets';
import type { ServerSettings } from './sheetParse';
import { firstThisHour, isRecentDuplicate, markSubmitted } from './throttle';

export { onOpen, postaviTablicu, osvjeziCjenik, izveziKatalog, ponoviNeuspjele, ukljuciAutomatskePonude } from './menu';
export { retryFailed } from './retry';

export type SubmitResult =
  | { ok: true; broj: number; ukupnoCenti: number; email: string; poslano?: boolean }
  | { ok: false; poruka: string; errors?: FieldError[] };

const GENERIC =
  'Narudžbu trenutno ne možemo poslati. Vaši podaci su sačuvani na ovoj stranici; pokušajte ponovno za minutu ili nam pišite na WhatsApp.';
const EXPIRED = 'Stranica je istekla. Osvježite je i pošaljite narudžbu ponovno.';
const BUSY = 'Trenutno je velika gužva. Pokušajte ponovno za minutu.';
const DUPLICATE =
  'Narudžbu s istim podacima upravo smo zaprimili. Ako želite nešto promijeniti, pišite nam na WhatsApp ili Messenger.';
const LIMITS_KEY = 'LIMITS';
const KEY_PATTERN = /^[A-Za-z0-9-]{16,64}$/;

function signer(): (s: string) => string {
  const secret = formSecret();
  return (s) => Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(s, secret));
}

export function doGet(): GoogleAppsScript.HTML.HtmlOutput {
  let data: PageData;
  try {
    data = buildPageData(getCatalogue(), getSettings(), issueToken(Date.now(), signer()));
  } catch (error) {
    data = {
      proizvodi: [],
      postavke: { drzave: [], pouzeceCenti: 0, maxKolicina: 0 },
      token: '',
      greska: true,
    };
    try {
      console.error(`Stranica se učitava bez cjenika: ${errorText(error)}`);
      if (firstThisHour('page-error', zagreb('yyyyMMddHH'))) {
        notifyOwner('stranica ne može učitati cjenik', `Stranica za narudžbe prikazuje poruku o grešci. ${errorText(error)}`);
      }
    } catch {
      // The page is rendered whatever happens to the alert.
    }
  }
  const template = HtmlService.createTemplateFromFile('Index');
  template['podaci'] = jsonForHtml(data);
  // Meta tags inside the HTML file are ignored by HtmlService, so the viewport is set here.
  return template
    .evaluate()
    .setTitle('ANTI-VITRIOL – narudžba')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export function submitOrder(input: unknown): SubmitResult {
  if (!isRecord(input)) return { ok: false, poruka: GENERIC };

  const web = input['web'];
  if (web !== undefined && web !== null && web !== '') {
    console.log('Honeypot field filled; order ignored.');
    return { ok: true, broj: 0, ukupnoCenti: 0, email: '' };
  }

  let products: Product[];
  let settings: ServerSettings;
  let kljuc: string;
  try {
    const state = verifyToken(input['token'], Date.now(), signer());
    if (state === 'invalid' || state === 'expired') return { ok: false, poruka: EXPIRED };
    if (state === 'too-fast') return { ok: false, poruka: GENERIC };

    const key = input['kljuc'];
    if (typeof key !== 'string' || !KEY_PATTERN.test(key)) return { ok: false, poruka: GENERIC };
    kljuc = key;
    const earlier = findOrderByKey(kljuc);
    if (earlier) {
      return {
        ok: true,
        broj: earlier.broj,
        ukupnoCenti: earlier.ukupnoCenti,
        email: earlier.email,
        poslano: earlier.status === STATUS.ponudaPoslana,
      };
    }

    products = getCatalogue();
    settings = getSettings();
  } catch (error) {
    console.error(`submitOrder: ${errorText(error)}`);
    return { ok: false, poruka: GENERIC };
  }

  const checked = validateOrder(withDefaultCountry(input), products, settings);
  if (!checked.ok) return { ok: false, poruka: 'Provjerite označena polja.', errors: checked.errors };
  const order = checked.order;
  const q = makeQuote(products, settings, order.kolicine, order.nacinPlacanja, order.drzava);

  type Saved =
    | { kind: 'existing'; broj: number; ukupnoCenti: number; email: string; poslano: boolean }
    | { kind: 'duplicate' }
    | { kind: 'new'; broj: number; hold: boolean };
  let saved: Saved | undefined;
  let entered = false;
  try {
    // 90 s: this section queues behind the Solo sections of other requests.
    withScriptLock(() => {
      entered = true;
      const existing = findOrderByKey(kljuc);
      if (existing) {
        saved = {
          kind: 'existing',
          broj: existing.broj,
          ukupnoCenti: existing.ukupnoCenti,
          email: existing.email,
          poslano: existing.status === STATUS.ponudaPoslana,
        };
        return;
      }
      if (isRecentDuplicate(order.email, order.telefon, kljuc)) {
        saved = { kind: 'duplicate' };
        return;
      }
      const props = PropertiesService.getScriptProperties();
      const next = nextLimits(
        parseLimits(props.getProperty(LIMITS_KEY)),
        { hour: zagreb('yyyyMMddHH'), day: zagreb('yyyyMMdd') },
        settings,
      );
      const number = appendOrder({
        vrijeme: new Date(),
        status: next.hold ? STATUS.zadrzano : STATUS.nova,
        order,
        quote: q,
        products,
        kljuc,
      });
      saved = { kind: 'new', broj: number, hold: next.hold };
      try {
        props.setProperty(LIMITS_KEY, JSON.stringify(next.state));
      } catch (error) {
        console.warn(`submitOrder: limits not recorded: ${errorText(error)}`);
      }
      try {
        markSubmitted(order.email, order.telefon, kljuc);
      } catch (error) {
        console.warn(`submitOrder: duplicate marker not written: ${errorText(error)}`);
      }
    }, 90000);
  } catch (error) {
    console.error(`submitOrder: ${errorText(error)}`);
    return { ok: false, poruka: entered ? GENERIC : BUSY };
  }
  const result = saved as Saved | undefined;
  if (!result) return { ok: false, poruka: GENERIC };
  if (result.kind === 'existing') {
    return { ok: true, broj: result.broj, ukupnoCenti: result.ukupnoCenti, email: result.email, poslano: result.poslano };
  }
  if (result.kind === 'duplicate') return { ok: false, poruka: DUPLICATE };
  const { broj, hold } = result;

  if (hold) {
    try {
      if (firstThisHour('hold', zagreb('yyyyMMddHH'))) {
        notifyOwner(
          'narudžbe čekaju',
          'Dosegnuto je ograničenje broja narudžbi pa neke čekaju sa statusom Zadržano. Izradite ponude u Narudžbe › Ponovi neuspjele.',
          broj,
        );
      }
    } catch (error) {
      console.warn(`submitOrder: hold alert failed: ${errorText(error)}`);
    }
    return { ok: true, broj, ukupnoCenti: q.ukupnoCenti, email: order.email, poslano: false };
  }

  const offer = createAndRecordOffer({ broj, order, q, products, settings, pokusaji: 0, retry: false });
  const poslano = offer.kind === 'status' && offer.status === STATUS.ponudaPoslana;

  return { ok: true, broj, ukupnoCenti: q.ukupnoCenti, email: order.email, poslano };
}

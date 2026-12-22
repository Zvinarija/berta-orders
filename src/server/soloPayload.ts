import { HRVATSKA, MAX_SOLO_STAVKI } from '../shared/catalogue';
import type { Product, Settings } from '../shared/catalogue';
import { formatAmount } from '../shared/money';
import type { Quote } from '../shared/pricing';
import { replaceLoneSurrogates } from '../shared/text';
import type { Order } from '../shared/validation';

export interface OfferContext {
  brojNarudzbe: number;
  datum: string;
}

const NOTE_MAX = 1000;

function parseIso(isoDate: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!m) throw new RangeError(`Invalid date: ${isoDate}`);
  const time = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (new Date(time).toISOString().slice(0, 10) !== isoDate) throw new RangeError(`Invalid date: ${isoDate}`);
  return time;
}

export function addDays(isoDate: string, days: number): string {
  if (!Number.isInteger(days)) throw new RangeError(`Invalid number of days: ${String(days)}`);
  return new Date(parseIso(isoDate) + days * 86_400_000).toISOString().slice(0, 10);
}

function displayDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-');
  return `${d ?? ''}.${m ?? ''}.${y ?? ''}`;
}

function encode(value: string): string {
  return encodeURIComponent(replaceLoneSurrogates(value));
}

function shorten(text: string, max: number): string {
  if (text.length <= max) return text;
  let cut = text.slice(0, Math.max(0, max - 1));
  const last = cut.charCodeAt(cut.length - 1);
  if (last >= 0xd800 && last <= 0xdbff) cut = cut.slice(0, -1);
  return `${cut}…`;
}

export function buildOfferPayload(
  order: Order,
  q: Quote,
  products: Product[],
  settings: Settings,
  token: string,
  ctx: OfferContext,
): string {
  if (q.stavke.length === 0) throw new Error('Offer has no product lines');
  const extra = (q.dostavaCenti > 0 ? 1 : 0) + (q.pouzeceCenti > 0 ? 1 : 0);
  if (q.stavke.length + extra > MAX_SOLO_STAVKI) throw new Error('Offer has too many lines');

  if ((q.pouzeceCenti > 0) !== (order.nacinPlacanja === 'pouzece')) {
    throw new Error('Quote does not match the payment method');
  }
  const ordered = Object.entries(order.kolicine);
  if (
    ordered.length !== q.stavke.length ||
    q.stavke.some((l) => l.sifra === null || order.kolicine[l.sifra] !== l.kolicina)
  ) {
    throw new Error('Quote does not match the ordered quantities');
  }

  const pairs: [string, string][] = [];
  const add = (key: string, value: string | number): void => {
    pairs.push([key, String(value)]);
  };

  add('token', token);
  add('tip_usluge', settings.tipUsluge);
  add('tip_kupca', 1);
  add('kupac_naziv', order.ime);
  const adresa = `${order.ulica}, ${order.postanskiBroj} ${order.mjesto}`;
  add('kupac_adresa', order.drzava === HRVATSKA ? adresa : `${adresa}, ${order.drzava}`);

  let i = 0;
  const addLine = (opis: string, jedMjera: number, cijenaCenti: number, kolicina: number): void => {
    i += 1;
    add('usluga', i);
    add(`opis_usluge_${String(i)}`, opis);
    add(`jed_mjera_${String(i)}`, jedMjera);
    add(`cijena_${String(i)}`, formatAmount(cijenaCenti));
    add(`kolicina_${String(i)}`, kolicina);
    add(`popust_${String(i)}`, 0);
    add(`porez_stopa_${String(i)}`, 0);
  };

  for (const line of q.stavke) {
    const product = products.find((p) => p.sifra === line.sifra);
    const vrsta = product?.trebaVrstu && order.vrstaMeda ? ` (vrsta: ${order.vrstaMeda})` : '';
    addLine(line.opis + vrsta, product?.jedMjera ?? settings.jedMjeraUsluga, line.cijenaCenti, line.kolicina);
  }
  if (q.dostavaCenti > 0) addLine('Dostava', settings.jedMjeraUsluga, q.dostavaCenti, 1);
  if (q.pouzeceCenti > 0) addLine('Naknada za pouzeće', settings.jedMjeraUsluga, q.pouzeceCenti, 1);

  const rok = addDays(ctx.datum, settings.rokDana);
  add('nacin_placanja', order.nacinPlacanja === 'uplata' ? 1 : 2);
  add('rok_placanja', rok);

  const head = [`Narudžba br. ${String(ctx.brojNarudzbe)}.`];
  if (q.besplatnaDostava) head.push('Dostava besplatna.');
  head.push(order.nacinPlacanja === 'uplata' ? 'Plaćanje: uplata na račun.' : 'Plaćanje: pouzeće.');
  head.push(`Ponuda vrijedi do ${displayDate(rok)}.`);
  head.push(`Telefon: ${order.telefon}. E-adresa: ${order.email}.`);
  let note = head.join('\n');
  if (note.length > NOTE_MAX) throw new Error('Offer note header is too long');
  if (order.napomena) {
    const prefix = 'Napomena kupca: ';
    const room = NOTE_MAX - note.length - 1 - prefix.length;
    if (room < 1) throw new Error('Offer note header leaves no room for the customer note');
    note += `\n${prefix}${shorten(order.napomena, room)}`;
  }
  add('napomene', note);

  return pairs.map(([k, v]) => `${encode(k)}=${encode(v)}`).join('&');
}

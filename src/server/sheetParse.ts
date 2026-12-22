import { HRVATSKA } from '../shared/catalogue';
import type { Drzava, Product, Settings } from '../shared/catalogue';
import { lineLabel } from '../shared/pricing';
import type { Quote } from '../shared/pricing';
import type { Order } from '../shared/validation';
import { CATALOGUE_HEADERS, CATALOGUE_REQUIRED, ORDER_HEADERS, SETTINGS_HEADERS, SHIPPING_HEADERS } from './sheetSchema';

export type ServerSettings = Settings & {
  narudzbiPoSatu: number;
  ponudaDnevno: number;
  emailObavijesti: string;
  slanjePonuda: boolean;
};

const CENT_TOLERANCE = 1e-6;
// Solo's opis_usluge holds 500 characters; the rest is the longest " (vrsta: …)" suffix (9 + 50 + 1).
const MAX_LABEL_LENGTH = 500 - 60;

function fromNumber(v: number): number | null {
  if (!Number.isFinite(v) || v < 0) return null;
  const cents = v * 100;
  const rounded = Math.round(cents);
  if (Math.abs(cents - rounded) > CENT_TOLERANCE || !Number.isSafeInteger(rounded)) return null;
  return rounded;
}

export function eurosToCents(v: unknown): number | null {
  if (typeof v === 'number') return fromNumber(v);
  if (typeof v !== 'string') return null;
  const s = v.trim();
  let normalized: string;
  if (s.includes(',')) {
    if (!/^(\d+|\d{1,3}(\.\d{3})+),\d{1,3}$/.test(s)) return null;
    // "1,230" is 1,23 or 1230 depending on who typed it, like "1.230".
    if (/^\d+,\d{3}$/.test(s)) return null;
    normalized = s.replace(/\./g, '').replace(',', '.');
  } else {
    // "1.230" reads as 1,23 or as 1230 depending on who typed it, so it is refused.
    if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
    normalized = s;
  }
  return fromNumber(Number(normalized));
}

function cellText(v: unknown): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'string') return v.trim();
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  return '';
}

function isEmptyRow(row: unknown[]): boolean {
  return row.every((c) => cellText(c) === '');
}

function headerIndex(headerRow: unknown[] | undefined): Map<string, number> {
  const map = new Map<string, number>();
  (headerRow ?? []).forEach((h, i) => {
    const name = cellText(h);
    if (name !== '' && !map.has(name)) map.set(name, i);
  });
  return map;
}

function parseBool(v: unknown): boolean | null {
  if (typeof v === 'boolean') return v;
  const s = cellText(v).toLowerCase();
  if (s === '' || s === 'false' || s === 'ne') return false;
  if (s === 'true' || s === 'da') return true;
  return null;
}

function parseIntValue(v: unknown): number | null {
  if (typeof v === 'number') return Number.isSafeInteger(v) ? v : null;
  const s = cellText(v);
  return /^\d+$/.test(s) && Number.isSafeInteger(Number(s)) ? Number(s) : null;
}

const MAX_UPUTE_LENGTH = 3000;

// Line breaks inside the cell are kept for the page, so only their form and surplus are normalised.
function uputeText(v: unknown): string {
  if (typeof v !== 'string') return cellText(v);
  return v
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/\s+$/, ''))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export type ImageLink = { ok: true; url: string } | { ok: false; razlog: string };

const NOT_HTTPS = 'poveznica slike mora počinjati s https://.';
const DRIVE_FILE_ID = /^[A-Za-z0-9_-]{10,}$/;

export function imageUrl(text: string): ImageLink {
  if (!/^https:\/\/\S+$/i.test(text)) return { ok: false, razlog: NOT_HTTPS };
  // The Apps Script V8 runtime has no URL global, so the link is split by hand.
  const parts = /^https:\/\/([^/?#]+)([^?#]*)(?:\?([^#]*))?/i.exec(text);
  if (!parts?.[1]) return { ok: false, razlog: NOT_HTTPS };
  const host = parts[1].toLowerCase();
  const pathname = parts[2] ?? '';
  const query = (key: string): string =>
    (parts[3] ?? '').split('&').find((pair) => pair.startsWith(`${key}=`))?.slice(key.length + 1) ?? '';
  const queryId = query('id');
  // A Drive share link opens a Drive page, not the image; thumbnail?id=... serves the image of a file shared as "Anyone with the link".
  // drive.usercontent.google.com/download is where a uc link lands in the browser, so it gets copied too.
  if (host === 'drive.google.com' || host === 'docs.google.com' || (host === 'drive.usercontent.google.com' && pathname === '/download')) {
    const inPath = /\/file\/d\/([A-Za-z0-9_-]{10,})/.exec(pathname)?.[1];
    const id = inPath ?? (/^\/(open|uc|thumbnail|download)$/.test(pathname) && DRIVE_FILE_ID.test(queryId) ? queryId : undefined);
    // Files shared before 2021 may need their resource key to be visible.
    const key = query('resourcekey');
    const suffix = /^[A-Za-z0-9_-]+$/.test(key) ? `&resourcekey=${key}` : '';
    if (id !== undefined) return { ok: true, url: `https://drive.google.com/thumbnail?id=${id}&sz=w400${suffix}` };
    if (pathname.includes('/folders/')) return { ok: false, razlog: 'poveznica vodi na mapu, a ne na sliku.' };
    return { ok: false, razlog: 'poveznica s Google Diska nije poveznica na datoteku.' };
  }
  return { ok: true, url: text };
}

export function parseCatalogue(values: unknown[][]): { products: Product[]; errors: string[] } {
  const errors: string[] = [];
  const idx = headerIndex(values[0]);
  const missing = CATALOGUE_REQUIRED.filter((h) => !idx.has(h));
  if (missing.length > 0) {
    return { products: [], errors: [`Cjenik: nedostaje stupac ${missing.map((h) => `"${h}"`).join(', ')}.`] };
  }

  const get = (row: unknown[], header: string): unknown => {
    const i = idx.get(header);
    return i === undefined ? undefined : row[i];
  };

  const products: Product[] = [];
  const seen = new Set<string>();
  for (let r = 1; r < values.length; r++) {
    const row = values[r];
    if (!row || isEmptyRow(row)) continue;
    const where = `Cjenik, redak ${String(r + 1)}`;
    const rowErrors: string[] = [];

    const sifra = cellText(get(row, CATALOGUE_HEADERS.sifra));
    if (sifra === '') rowErrors.push(`${where}: nedostaje šifra.`);
    else if (seen.has(sifra)) rowErrors.push(`${where}: šifra "${sifra}" se ponavlja.`);

    const cijenaCenti = eurosToCents(get(row, CATALOGUE_HEADERS.cijena));
    if (cijenaCenti === null) rowErrors.push(`${where}: cijena nije ispravna.`);

    for (const h of [CATALOGUE_HEADERS.kategorija, CATALOGUE_HEADERS.naziv, CATALOGUE_HEADERS.pakiranje]) {
      if (cellText(get(row, h)) === '') rowErrors.push(`${where}: nedostaje ${h.toLowerCase()}.`);
    }
    const labelLength = cellText(get(row, CATALOGUE_HEADERS.naziv)).length + 1 + cellText(get(row, CATALOGUE_HEADERS.pakiranje)).length;
    if (labelLength > MAX_LABEL_LENGTH) rowErrors.push(`${where}: naziv i pakiranje su predugi.`);

    const slikaText = cellText(get(row, CATALOGUE_HEADERS.slika));
    let slika = '';
    if (slikaText !== '') {
      const link = imageUrl(slikaText);
      if (link.ok) slika = link.url;
      else rowErrors.push(`${where}: ${link.razlog}`);
    }

    const upute = uputeText(get(row, CATALOGUE_HEADERS.upute));
    if (upute.length > MAX_UPUTE_LENGTH) rowErrors.push(`${where}: upute su preduge (najviše ${String(MAX_UPUTE_LENGTH)} znakova).`);

    const aktivno = parseBool(get(row, CATALOGUE_HEADERS.aktivno));
    const trebaVrstu = parseBool(get(row, CATALOGUE_HEADERS.trebaVrstu));
    if (aktivno === null || trebaVrstu === null) rowErrors.push(`${where}: kvačica mora biti true/false ili da/ne.`);

    const jedRaw = get(row, CATALOGUE_HEADERS.jedMjera);
    let jedMjera = 2;
    if (cellText(jedRaw) !== '') {
      const parsed = parseIntValue(jedRaw);
      if (parsed === null || parsed < 1) rowErrors.push(`${where}: Solo jed. mjera mora biti cijeli broj.`);
      else jedMjera = parsed;
    }

    if (rowErrors.length > 0 || cijenaCenti === null || aktivno === null || trebaVrstu === null) {
      errors.push(...rowErrors);
      continue;
    }

    seen.add(sifra);
    const product: Product = {
      sifra,
      kategorija: cellText(get(row, CATALOGUE_HEADERS.kategorija)),
      naziv: cellText(get(row, CATALOGUE_HEADERS.naziv)),
      pakiranje: cellText(get(row, CATALOGUE_HEADERS.pakiranje)),
      cijenaCenti,
      trebaVrstu,
      aktivno,
      jedMjera,
    };
    const opis = cellText(get(row, CATALOGUE_HEADERS.opis));
    if (opis !== '') product.opis = opis;
    if (upute !== '') product.upute = upute;
    if (slika !== '') product.slika = slika;
    products.push(product);
  }
  return { products, errors };
}

const SHIPPING_REQUIRED: readonly string[] = [SHIPPING_HEADERS.drzava, SHIPPING_HEADERS.cijena, SHIPPING_HEADERS.aktivno];

export function parseShipping(values: unknown[][]): { drzave: Drzava[]; errors: string[] } {
  const errors: string[] = [];
  const idx = headerIndex(values[0]);
  const missing = SHIPPING_REQUIRED.filter((h) => !idx.has(h));
  if (missing.length > 0) {
    return { drzave: [], errors: [`Dostava: nedostaje stupac ${missing.map((h) => `"${h}"`).join(', ')}.`] };
  }

  const get = (row: unknown[], header: string): unknown => {
    const i = idx.get(header);
    return i === undefined ? undefined : row[i];
  };

  const drzave: Drzava[] = [];
  const seen = new Set<string>();
  for (let r = 1; r < values.length; r++) {
    const row = values[r];
    if (!row || isEmptyRow(row)) continue;
    const where = `Dostava, redak ${String(r + 1)}`;
    const rowErrors: string[] = [];

    const typed = cellText(get(row, SHIPPING_HEADERS.drzava));
    const key = typed.toLocaleLowerCase('hr');
    // The code compares against HRVATSKA exactly (pouzeće, postal code, Solo address), so its spelling is fixed here.
    const naziv = key === HRVATSKA.toLocaleLowerCase('hr') ? HRVATSKA : typed;
    if (naziv === '') rowErrors.push(`${where}: nedostaje država.`);
    else if (naziv.length > 50) rowErrors.push(`${where}: naziv države je predug.`);
    else if (seen.has(key)) rowErrors.push(`${where}: država "${typed}" se ponavlja.`);

    const dostavaCenti = eurosToCents(get(row, SHIPPING_HEADERS.cijena));
    if (dostavaCenti === null) rowErrors.push(`${where}: cijena dostave nije ispravna.`);

    const besplatnoRaw = get(row, SHIPPING_HEADERS.besplatnoOd);
    let besplatnaDostavaOdCenti: number | null = null;
    let besplatnoValid = true;
    if (cellText(besplatnoRaw) !== '') {
      besplatnaDostavaOdCenti = eurosToCents(besplatnoRaw);
      if (besplatnaDostavaOdCenti === null) {
        besplatnoValid = false;
        rowErrors.push(`${where}: iznos za besplatnu dostavu nije ispravan.`);
      }
    }

    const aktivno = parseBool(get(row, SHIPPING_HEADERS.aktivno));
    if (aktivno === null) rowErrors.push(`${where}: kvačica mora biti true/false ili da/ne.`);

    if (rowErrors.length > 0 || dostavaCenti === null || aktivno === null || !besplatnoValid) {
      errors.push(...rowErrors);
      continue;
    }

    seen.add(key);
    if (aktivno) drzave.push({ naziv, dostavaCenti, besplatnaDostavaOdCenti });
  }
  if (drzave.length === 0 && errors.length === 0) errors.push('Dostava: nema nijedne aktivne države.');
  return { drzave, errors };
}

export function parseSettings(values: unknown[][]): { settings: Omit<ServerSettings, 'drzave'>; errors: string[] } {
  const errors: string[] = [];
  const idx = headerIndex(values[0]);
  const keyCol = idx.get(SETTINGS_HEADERS.kljuc);
  const valueCol = idx.get(SETTINGS_HEADERS.vrijednost);
  const settings: Omit<ServerSettings, 'drzave'> = {
    pouzeceCenti: 100,
    rokDana: 7,
    tipUsluge: 0,
    jedMjeraUsluga: 1,
    maxKolicina: 20,
    narudzbiPoSatu: 20,
    ponudaDnevno: 30,
    emailObavijesti: '',
    slanjePonuda: true,
  };
  if (keyCol === undefined || valueCol === undefined) {
    const names = [
      keyCol === undefined ? `"${SETTINGS_HEADERS.kljuc}"` : null,
      valueCol === undefined ? `"${SETTINGS_HEADERS.vrijednost}"` : null,
    ].filter((n) => n !== null);
    return { settings, errors: [`Postavke: nedostaje stupac ${names.join(', ')}.`] };
  }

  const raw = new Map<string, unknown>();
  for (let r = 1; r < values.length; r++) {
    const row = values[r];
    if (!row) continue;
    const key = cellText(row[keyCol]);
    if (key !== '' && !raw.has(key)) raw.set(key, row[valueCol]);
  }
  const present = (key: string): boolean => cellText(raw.get(key)) !== '';

  const euro = (key: string, set: (cents: number) => void): void => {
    if (!present(key)) return;
    const cents = eurosToCents(raw.get(key));
    if (cents === null) errors.push(`Postavke: "${key}" mora biti iznos u eurima.`);
    else set(cents);
  };
  const integer = (key: string, min: number, set: (n: number) => void, required = false): void => {
    if (!present(key)) {
      if (required) errors.push(`Postavke: nedostaje "${key}".`);
      return;
    }
    const n = parseIntValue(raw.get(key));
    if (n === null || n < min) errors.push(`Postavke: "${key}" mora biti cijeli broj od ${String(min)}.`);
    else set(n);
  };

  euro('pouzece', (c) => (settings.pouzeceCenti = c));
  integer('rok_dana', 0, (n) => (settings.rokDana = n));
  integer('tip_usluge', 1, (n) => (settings.tipUsluge = n), true);
  integer('jed_mjera_usluga', 1, (n) => (settings.jedMjeraUsluga = n));
  integer('max_kolicina', 1, (n) => (settings.maxKolicina = n));
  integer('narudzbi_po_satu', 1, (n) => (settings.narudzbiPoSatu = n));
  integer('ponuda_dnevno', 1, (n) => (settings.ponudaDnevno = n));

  const slanje = raw.get('slanje_ponuda');
  if (typeof slanje === 'boolean') settings.slanjePonuda = slanje;
  else if (present('slanje_ponuda')) {
    const s = cellText(slanje).toLowerCase();
    if (s === 'da') settings.slanjePonuda = true;
    else if (s === 'ne') settings.slanjePonuda = false;
    else errors.push('Postavke: "slanje_ponuda" mora biti da ili ne.');
  }

  const email = cellText(raw.get('email_obavijesti'));
  if (email === '') errors.push('Postavke: nedostaje "email_obavijesti".');
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.push('Postavke: "email_obavijesti" nije ispravna e-adresa.');
  else settings.emailObavijesti = email;

  return { settings, errors };
}

// Sheets converts a string written with setValues (a leading zero, "0001-2026", "(0911…)", "=…"); the
// leading apostrophe keeps it as typed text. An empty string stays empty.
export function textCell(s: string): string {
  return s === '' ? '' : `'${s}`;
}

function itemsText(quote: Quote, order: Order, products: Product[]): string {
  return quote.stavke
    .map((l) => {
      const product = products.find((p) => p.sifra === l.sifra);
      const vrsta = product?.trebaVrstu && order.vrstaMeda ? ` (vrsta: ${order.vrstaMeda})` : '';
      return `${String(l.kolicina)} × ${l.sifra === null || !product ? l.opis : lineLabel(product)}${vrsta}`;
    })
    .join('; ');
}

export function orderRow(
  headers: string[],
  o: {
    broj: number;
    vrijeme: Date;
    status: string;
    order: Order;
    quote: Quote;
    products: Product[];
    kljuc: string;
  },
): unknown[] {
  const { order, quote } = o;
  const euros = (cents: number): number => cents / 100;
  const byHeader: Record<(typeof ORDER_HEADERS)[number], unknown> = {
    Broj: o.broj,
    Vrijeme: o.vrijeme,
    Status: textCell(o.status),
    'Ime i prezime': textCell(order.ime),
    'Ulica i kućni broj primatelja': textCell(order.ulica),
    'Poštanski broj': textCell(order.postanskiBroj),
    'Mjesto primatelja': textCell(order.mjesto),
    'Telefon primatelja': textCell(order.telefon),
    'E-adresa': textCell(order.email),
    Država: textCell(order.drzava),
    Plaćanje: textCell(order.nacinPlacanja === 'uplata' ? 'Uplata' : 'Pouzeće'),
    Stavke: textCell(itemsText(quote, order, o.products)),
    Proizvodi: euros(quote.proizvodiCenti),
    Dostava: euros(quote.dostavaCenti),
    Pouzeće: euros(quote.pouzeceCenti),
    'Ukupno s pouzećem': order.nacinPlacanja === 'pouzece' ? euros(quote.ukupnoCenti) : '',
    Napomena: textCell(order.napomena ?? ''),
    'Broj ponude': '',
    PDF: '',
    Greška: '',
    Pokušaji: 0,
    'ID ponude': '',
    Ključ: textCell(o.kljuc),
    Podaci: textCell(JSON.stringify(order)),
    'Slanje kupcu': '',
    'Pokušaji slanja': 0,
  };
  return headers.map((h) => (Object.prototype.hasOwnProperty.call(byHeader, h) ? byHeader[h as keyof typeof byHeader] : ''));
}

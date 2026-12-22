import { HRVATSKA, MAX_SOLO_STAVKI } from './catalogue';
import type { NacinPlacanja, Product, Settings } from './catalogue';
import { replaceLoneSurrogates } from './text';

export interface OrderInput {
  kolicine: Record<string, number>;
  vrstaMeda?: string;
  ime: string;
  ulica: string;
  postanskiBroj: string;
  mjesto: string;
  drzava: string;
  telefon: string;
  email: string;
  nacinPlacanja: NacinPlacanja;
  napomena?: string;
}

export type Order = OrderInput;

export interface FieldError {
  polje: keyof OrderInput | 'stavke';
  poruka: string;
}

export type ValidationResult = { ok: true; order: Order } | { ok: false; errors: FieldError[] };

const MSG = {
  unreadable: 'Narudžbu nije moguće pročitati. Osvježite stranicu i pokušajte ponovno.',
  noProducts: 'Odaberite barem jedan proizvod.',
  unavailable: 'Neki proizvod više nije dostupan. Osvježite stranicu.',
  tooMany: 'Previše različitih proizvoda u jednoj narudžbi.',
  vrstaMeda: 'Upišite vrstu meda u tubi.',
  ime: 'Upišite ime i prezime.',
  ulica: 'Upišite ulicu i kućni broj.',
  postanskiBroj: 'Upišite poštanski broj od 5 znamenki.',
  postanskiBrojInozemstvo: 'Upišite poštanski broj.',
  mjesto: 'Upišite mjesto.',
  drzava: 'Odaberite državu.',
  pouzeceInozemstvo: 'Pouzeće je moguće samo za dostavu u Hrvatskoj.',
  telefon: 'Upišite broj telefona.',
  emailEmpty: 'Upišite e-adresu na koju šaljemo ponudu.',
  emailInvalid: 'Provjerite e-adresu.',
  nacinPlacanja: 'Odaberite način plaćanja.',
  napomena: 'Napomena može imati najviše 500 znakova.',
};

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const proto: unknown = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function text(value: unknown): string {
  return typeof value === 'string' ? replaceLoneSurrogates(value).trim() : '';
}

function singleLine(value: unknown): string {
  return text(value).replace(/\s+/g, ' ');
}

function between(s: string, min: number, max: number): boolean {
  return s.length >= min && s.length <= max;
}

function validateQuantities(
  raw: unknown,
  products: Product[],
  settings: Settings,
): { kolicine: Record<string, number>; errors: FieldError[] } {
  const errors: FieldError[] = [];
  const kolicine: Record<string, number> = {};
  const messages = new Set<string>();
  const report = (poruka: string): void => {
    if (messages.has(poruka)) return;
    messages.add(poruka);
    errors.push({ polje: 'stavke', poruka });
  };

  if (!isPlainObject(raw)) {
    report(MSG.noProducts);
    return { kolicine, errors };
  }

  const active = new Set(products.filter((p) => p.aktivno).map((p) => p.sifra));
  const kept: [string, number][] = [];
  let badQuantity = false;
  let unknownKey = false;
  for (const [sifra, value] of Object.entries(raw)) {
    if (value === 0) continue;
    if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > settings.maxKolicina) {
      badQuantity = true;
      continue;
    }
    if (!active.has(sifra)) {
      unknownKey = true;
      continue;
    }
    kept.push([sifra, value]);
  }

  if (kept.length === 0 && !badQuantity && !unknownKey) report(MSG.noProducts);
  if (badQuantity) report(`Količina mora biti od 1 do ${String(settings.maxKolicina)}.`);
  if (unknownKey) report(MSG.unavailable);
  if (kept.length > MAX_SOLO_STAVKI - 2) report(MSG.tooMany);
  for (const [sifra, value] of kept) kolicine[sifra] = value;
  return { kolicine, errors };
}

// Orders saved, and pages loaded, before countries existed carry no drzava; they were all Croatian.
export function withDefaultCountry(input: unknown): unknown {
  return isPlainObject(input) && !('drzava' in input) ? { ...input, drzava: HRVATSKA } : input;
}

export function validateOrder(input: unknown, products: Product[], settings: Settings): ValidationResult {
  if (!isPlainObject(input)) {
    return { ok: false, errors: [{ polje: 'stavke', poruka: MSG.unreadable }] };
  }

  const errors: FieldError[] = [];
  const fail = (polje: FieldError['polje'], poruka: string): void => {
    errors.push({ polje, poruka });
  };

  const q = validateQuantities(input['kolicine'], products, settings);
  errors.push(...q.errors);

  const needsVrsta = products.some((p) => p.trebaVrstu && Object.prototype.hasOwnProperty.call(q.kolicine, p.sifra));
  const vrstaMeda = singleLine(input['vrstaMeda']);
  if (needsVrsta && !between(vrstaMeda, 2, 50)) fail('vrstaMeda', MSG.vrstaMeda);

  const ime = singleLine(input['ime']);
  if (!between(ime, 2, 100)) fail('ime', MSG.ime);

  const ulica = singleLine(input['ulica']);
  if (!between(ulica, 3, 150)) fail('ulica', MSG.ulica);

  const drzava = singleLine(input['drzava']);
  const drzavaValid = settings.drzave.some((d) => d.naziv === drzava);

  const postanskiBroj = singleLine(input['postanskiBroj']);
  if (drzava === HRVATSKA) {
    if (!/^\d{5}$/.test(postanskiBroj)) fail('postanskiBroj', MSG.postanskiBroj);
  } else if (!/^[A-Za-z0-9][A-Za-z0-9 -]{1,9}$/.test(postanskiBroj)) {
    fail('postanskiBroj', MSG.postanskiBrojInozemstvo);
  }

  const mjesto = singleLine(input['mjesto']);
  if (!between(mjesto, 2, 60)) fail('mjesto', MSG.mjesto);
  if (!drzavaValid) fail('drzava', MSG.drzava);

  const telefon = singleLine(input['telefon']);
  const digits = telefon.replace(/\D/g, '').length;
  if (telefon.length > 30 || !/^[\d\s+/()-]+$/.test(telefon) || digits < 8 || digits > 15) fail('telefon', MSG.telefon);

  const email = singleLine(input['email']);
  if (email === '') fail('email', MSG.emailEmpty);
  else if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail('email', MSG.emailInvalid);

  const placanje = input['nacinPlacanja'];
  if (placanje !== 'uplata' && placanje !== 'pouzece') fail('nacinPlacanja', MSG.nacinPlacanja);
  else if (placanje === 'pouzece' && drzavaValid && drzava !== HRVATSKA) fail('nacinPlacanja', MSG.pouzeceInozemstvo);

  const napomena = text(input['napomena']);
  if (napomena.length > 500) fail('napomena', MSG.napomena);

  if (errors.length > 0 || (placanje !== 'uplata' && placanje !== 'pouzece')) {
    return { ok: false, errors };
  }

  const order: Order = {
    kolicine: q.kolicine,
    ime,
    ulica,
    postanskiBroj,
    mjesto,
    drzava,
    telefon,
    email,
    nacinPlacanja: placanje,
  };
  if (needsVrsta) order.vrstaMeda = vrstaMeda;
  if (napomena !== '') order.napomena = napomena;
  return { ok: true, order };
}

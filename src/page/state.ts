import { HRVATSKA } from '../shared/catalogue';
import type { NacinPlacanja, Product, Settings } from '../shared/catalogue';
import { quote } from '../shared/pricing';
import type { Quote } from '../shared/pricing';
import type { PageData, PublicProduct } from '../server/pageData';

export interface Fields {
  ime: string;
  ulica: string;
  postanskiBroj: string;
  mjesto: string;
  drzava: string;
  telefon: string;
  email: string;
  napomena: string;
  vrstaMeda: string;
}

export type FieldKey = keyof Fields;

export interface FormState {
  kolicine: Record<string, number>;
  polja: Fields;
  nacinPlacanja: NacinPlacanja | null;
  kljuc: string;
}

export function emptyFields(): Fields {
  return { ime: '', ulica: '', postanskiBroj: '', mjesto: '', drzava: '', telefon: '', email: '', napomena: '', vrstaMeda: '' };
}

// The key lets the server recognise a retry of the same order, so it is made once per page load and
// again only after a finished order.
export function makeKey(fill: (bytes: Uint8Array<ArrayBuffer>) => unknown): string {
  const bytes = new Uint8Array(16);
  fill(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function createState(kljuc: string, drzava: string): FormState {
  return { kolicine: {}, polja: { ...emptyFields(), drzava }, nacinPlacanja: null, kljuc };
}

export function resetState(newKey: () => string, drzava: string): FormState {
  return createState(newKey(), drzava);
}

export function clampQuantity(n: number, max: number): number {
  if (!Number.isFinite(n) || n < 1) return 0;
  return Math.min(Math.floor(n), max);
}

export function parseQuantity(text: string, max: number): number {
  const trimmed = text.trim();
  if (!/^\d{1,6}$/.test(trimmed)) return 0;
  return clampQuantity(Number(trimmed), max);
}

export function quantityOf(state: FormState, sifra: string): number {
  return state.kolicine[sifra] ?? 0;
}

export function setQuantity(state: FormState, sifra: string, n: number, max: number): FormState {
  const kolicine = { ...state.kolicine };
  const value = clampQuantity(n, max);
  if (value === 0) delete kolicine[sifra];
  else kolicine[sifra] = value;
  return { ...state, kolicine };
}

export function step(state: FormState, sifra: string, delta: number, max: number): FormState {
  return setQuantity(state, sifra, quantityOf(state, sifra) + delta, max);
}

export function setField(state: FormState, key: FieldKey, value: string): FormState {
  return { ...state, polja: { ...state.polja, [key]: value } };
}

// Pouzeće is offered in Hrvatska only, so a choice made there is dropped when the country changes.
export function setCountry(state: FormState, drzava: string): FormState {
  const polja = { ...state.polja, drzava };
  const nacinPlacanja = drzava !== HRVATSKA && state.nacinPlacanja === 'pouzece' ? null : state.nacinPlacanja;
  return { ...state, polja, nacinPlacanja };
}

export function setPayment(state: FormState, nacinPlacanja: NacinPlacanja): FormState {
  return { ...state, nacinPlacanja };
}

export function needsVrsta(state: FormState, products: Product[]): boolean {
  return products.some((p) => p.trebaVrstu && quantityOf(state, p.sifra) > 0);
}

export function toProducts(pub: PublicProduct[]): Product[] {
  return pub.map((p) => ({ ...p, aktivno: true, jedMjera: 0 }));
}

export function toSettings(postavke: PageData['postavke']): Settings {
  return { ...postavke, rokDana: 0, tipUsluge: 0, jedMjeraUsluga: 0 };
}

export function quoteFor(state: FormState, products: Product[], settings: Settings): Quote {
  return quote(products, settings, state.kolicine, state.nacinPlacanja, state.polja.drzava);
}

// The object handed to validateOrder: only what the form holds, nothing the visitor didn't see.
export function orderInput(state: FormState, products: Product[]): Record<string, unknown> {
  const input: Record<string, unknown> = {
    kolicine: state.kolicine,
    ime: state.polja.ime,
    ulica: state.polja.ulica,
    postanskiBroj: state.polja.postanskiBroj,
    mjesto: state.polja.mjesto,
    drzava: state.polja.drzava,
    telefon: state.polja.telefon,
    email: state.polja.email,
    nacinPlacanja: state.nacinPlacanja,
    napomena: state.polja.napomena,
  };
  if (needsVrsta(state, products)) input['vrstaMeda'] = state.polja.vrstaMeda;
  return input;
}

export function pluralProizvoda(n: number): string {
  const one = n % 10 === 1 && n % 100 !== 11;
  return `${String(n)} ${one ? 'proizvod' : 'proizvoda'}`;
}

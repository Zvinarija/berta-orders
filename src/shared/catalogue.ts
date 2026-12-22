export interface Product {
  sifra: string;
  kategorija: string;
  naziv: string;
  pakiranje: string;
  cijenaCenti: number;
  opis?: string;
  upute?: string;
  slika?: string;
  trebaVrstu: boolean;
  aktivno: boolean;
  jedMjera: number;
}

export const HRVATSKA = 'Hrvatska';

export interface Drzava {
  naziv: string;
  dostavaCenti: number;
  besplatnaDostavaOdCenti: number | null; // null: delivery is never free
}

export interface Settings {
  drzave: Drzava[]; // active countries only, in the Dostava tab's row order
  pouzeceCenti: number;
  rokDana: number;
  tipUsluge: number;
  jedMjeraUsluga: number;
  maxKolicina: number;
}

export function defaultDrzava(drzave: Drzava[]): string {
  if (drzave.some((d) => d.naziv === HRVATSKA)) return HRVATSKA;
  return drzave[0]?.naziv ?? '';
}

export type NacinPlacanja = 'uplata' | 'pouzece';

export const MAX_SOLO_STAVKI = 36;

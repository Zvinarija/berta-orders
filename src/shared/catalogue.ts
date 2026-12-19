export interface Product {
  sifra: string;
  kategorija: string;
  naziv: string;
  pakiranje: string;
  cijenaCenti: number;
  opis?: string;
  slika?: string;
  trebaVrstu: boolean;
  aktivno: boolean;
  jedMjera: number;
}

export interface Settings {
  dostavaCenti: number;
  besplatnaDostavaOdCenti: number;
  pouzeceCenti: number;
  rokDana: number;
  tipUsluge: number;
  jedMjeraUsluga: number;
  maxKolicina: number;
}

export type NacinPlacanja = 'uplata' | 'pouzece';

export const MAX_SOLO_STAVKI = 36;

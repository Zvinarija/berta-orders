import { HRVATSKA } from './catalogue';
import type { NacinPlacanja, Product, Settings } from './catalogue';

export interface Line {
  sifra: string | null;
  opis: string;
  kolicina: number;
  cijenaCenti: number;
  iznosCenti: number;
}

export interface Quote {
  stavke: Line[];
  proizvodiCenti: number;
  dostavaCenti: number;
  besplatnaDostava: boolean;
  pouzeceCenti: number;
  ukupnoCenti: number;
  doBesplatneCenti: number;
  brojKomada: number;
}

export function lineLabel(p: Product): string {
  return `${p.naziv} ${p.pakiranje}`;
}

export function quote(
  products: Product[],
  settings: Settings,
  kolicine: Record<string, number>,
  placanje: NacinPlacanja | null,
  drzava: string,
): Quote {
  const stavke: Line[] = [];
  let proizvodiCenti = 0;
  let brojKomada = 0;

  for (const p of products) {
    if (!p.aktivno || !Object.prototype.hasOwnProperty.call(kolicine, p.sifra)) continue;
    const kolicina = kolicine[p.sifra];
    if (typeof kolicina !== 'number' || !Number.isInteger(kolicina) || kolicina < 1) continue;
    const iznosCenti = kolicina * p.cijenaCenti;
    stavke.push({ sifra: p.sifra, opis: lineLabel(p), kolicina, cijenaCenti: p.cijenaCenti, iznosCenti });
    proizvodiCenti += iznosCenti;
    brojKomada += kolicina;
  }

  const hasProducts = stavke.length > 0;
  const country = settings.drzave.find((d) => d.naziv === drzava);
  const threshold = country?.besplatnaDostavaOdCenti ?? null;
  const besplatnaDostava = hasProducts && threshold !== null && proizvodiCenti >= threshold;
  const dostavaCenti = hasProducts && country && !besplatnaDostava ? country.dostavaCenti : 0;
  const pouzeceCenti = hasProducts && placanje === 'pouzece' && drzava === HRVATSKA ? settings.pouzeceCenti : 0;
  const doBesplatneCenti = hasProducts && threshold !== null && !besplatnaDostava ? threshold - proizvodiCenti : 0;

  return {
    stavke,
    proizvodiCenti,
    dostavaCenti,
    besplatnaDostava,
    pouzeceCenti,
    ukupnoCenti: proizvodiCenti + dostavaCenti + pouzeceCenti,
    doBesplatneCenti,
    brojKomada,
  };
}

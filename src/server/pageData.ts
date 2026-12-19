import type { Product, Settings } from '../shared/catalogue';

export interface PublicProduct {
  sifra: string;
  kategorija: string;
  naziv: string;
  pakiranje: string;
  cijenaCenti: number;
  opis?: string;
  slika?: string;
  trebaVrstu: boolean;
}

export interface PageData {
  proizvodi: PublicProduct[];
  postavke: Pick<Settings, 'dostavaCenti' | 'besplatnaDostavaOdCenti' | 'pouzeceCenti' | 'maxKolicina'>;
  token: string;
  greska?: boolean;
}

export function buildPageData(products: Product[], settings: Settings, token: string): PageData {
  const proizvodi: PublicProduct[] = [];
  for (const p of products) {
    if (!p.aktivno) continue;
    const pub: PublicProduct = {
      sifra: p.sifra,
      kategorija: p.kategorija,
      naziv: p.naziv,
      pakiranje: p.pakiranje,
      cijenaCenti: p.cijenaCenti,
      trebaVrstu: p.trebaVrstu,
    };
    if (p.opis !== undefined) pub.opis = p.opis;
    if (p.slika !== undefined) pub.slika = p.slika;
    proizvodi.push(pub);
  }
  return {
    proizvodi,
    postavke: {
      dostavaCenti: settings.dostavaCenti,
      besplatnaDostavaOdCenti: settings.besplatnaDostavaOdCenti,
      pouzeceCenti: settings.pouzeceCenti,
      maxKolicina: settings.maxKolicina,
    },
    token,
  };
}

// The JSON sits inside a <script> element, so nothing in it may end the element or open a comment;
// U+2028 and U+2029 are escaped because they were line terminators in JavaScript string literals.
export function jsonForHtml(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

import { describe, expect, it } from 'vitest';
import { lineLabel, quote } from '../src/shared/pricing';
import { defaultDrzava } from '../src/shared/catalogue';
import type { Drzava, Settings } from '../src/shared/catalogue';
import { PRODUCTS, SETTINGS } from './fixtures';

const q = (kolicine: Record<string, number>, placanje: 'uplata' | 'pouzece' | null = 'uplata', drzava = 'Hrvatska') =>
  quote(PRODUCTS, SETTINGS, kolicine, placanje, drzava);

const withCountry = (extra: Partial<Drzava>): Settings => ({
  ...SETTINGS,
  drzave: [{ ...SETTINGS.drzave[0]!, ...extra }],
});

const ABROAD: Settings = {
  ...SETTINGS,
  drzave: [
    ...SETTINGS.drzave,
    { naziv: 'Slovenija', dostavaCenti: 900, besplatnaDostavaOdCenti: 8000 },
    { naziv: 'Njemačka', dostavaCenti: 1500, besplatnaDostavaOdCenti: null },
  ],
};
const abroad = (kolicine: Record<string, number>, drzava: string, placanje: 'uplata' | 'pouzece' | null = 'uplata') =>
  quote(PRODUCTS, ABROAD, kolicine, placanje, drzava);

describe('quote', () => {
  it('is all zero for an empty cart', () => {
    expect(q({})).toEqual({
      stavke: [],
      proizvodiCenti: 0,
      dostavaCenti: 0,
      besplatnaDostava: false,
      pouzeceCenti: 0,
      ukupnoCenti: 0,
      doBesplatneCenti: 0,
      brojKomada: 0,
    });
  });

  it('charges delivery below the threshold and reports the gap', () => {
    const r = q({ M01: 2, M03: 1 });
    expect(r.proizvodiCenti).toBe(3850);
    expect(r.dostavaCenti).toBe(500);
    expect(r.ukupnoCenti).toBe(4350);
    expect(r.doBesplatneCenti).toBe(1150);
    expect(r.besplatnaDostava).toBe(false);
    expect(r.brojKomada).toBe(3);
  });

  it('makes delivery free and adds the cash-on-delivery fee', () => {
    const r = q({ X03: 2 }, 'pouzece');
    expect(r.proizvodiCenti).toBe(5100);
    expect(r.dostavaCenti).toBe(0);
    expect(r.besplatnaDostava).toBe(true);
    expect(r.pouzeceCenti).toBe(100);
    expect(r.ukupnoCenti).toBe(5200);
    expect(r.doBesplatneCenti).toBe(0);
  });

  it('treats exactly the threshold as free delivery', () => {
    const r = q({ M04: 5 });
    expect(r.proizvodiCenti).toBe(5000);
    expect(r.besplatnaDostava).toBe(true);
    expect(r.dostavaCenti).toBe(0);
  });

  it('charges delivery one cent below the threshold', () => {
    const r = quote(PRODUCTS, withCountry({ besplatnaDostavaOdCenti: 5001 }), { M04: 5 }, 'uplata', 'Hrvatska');
    expect(r.dostavaCenti).toBe(500);
    expect(r.doBesplatneCenti).toBe(1);
  });

  it('charges no cash-on-delivery fee without products', () => {
    expect(q({}, 'pouzece').pouzeceCenti).toBe(0);
    expect(q({}, 'pouzece').ukupnoCenti).toBe(0);
  });

  it('charges no cash-on-delivery fee for bank transfer or no choice', () => {
    expect(q({ M01: 1 }, 'uplata').pouzeceCenti).toBe(0);
    expect(q({ M01: 1 }, null).pouzeceCenti).toBe(0);
  });

  it.each([
    ['unknown code', { ZZZ: 2 }],
    ['zero', { M01: 0 }],
    ['negative', { M01: -1 }],
    ['fraction', { M01: 1.5 }],
    ['NaN', { M01: NaN }],
    ['string', { M01: '2' as unknown as number }],
  ])('ignores %s quantities', (_name, kolicine) => {
    expect(q(kolicine)).toEqual(q({}));
  });

  it('ignores inactive products', () => {
    const inactive = PRODUCTS.map((p) => (p.sifra === 'M01' ? { ...p, aktivno: false } : p));
    expect(quote(inactive, SETTINGS, { M01: 2 }, 'uplata', 'Hrvatska').stavke).toEqual([]);
  });

  it('treats a cart with only a free product as having products', () => {
    const free = PRODUCTS.map((p) => (p.sifra === 'M01' ? { ...p, cijenaCenti: 0 } : p));
    const r = quote(free, SETTINGS, { M01: 1 }, 'pouzece', 'Hrvatska');
    expect(r.stavke).toHaveLength(1);
    expect(r.dostavaCenti).toBe(500);
    expect(r.pouzeceCenti).toBe(100);
    expect(r.doBesplatneCenti).toBe(5000);
    expect(r.ukupnoCenti).toBe(600);
  });

  it('orders lines by catalogue, not by input', () => {
    const r = q({ S01: 1, M03: 1, M01: 1 });
    expect(r.stavke.map((l) => l.sifra)).toEqual(['M01', 'M03', 'S01']);
  });

  it('labels a line with name and pack', () => {
    const r = q({ M01: 2 });
    expect(r.stavke[0]).toEqual({
      sifra: 'M01',
      opis: 'Bagremov med 900 g',
      kolicina: 2,
      cijenaCenti: 1250,
      iznosCenti: 2500,
    });
  });
});

describe('quote per country', () => {
  it('charges each country its own delivery price', () => {
    expect(abroad({ M01: 1 }, 'Hrvatska').dostavaCenti).toBe(500);
    expect(abroad({ M01: 1 }, 'Slovenija').dostavaCenti).toBe(900);
    expect(abroad({ M01: 1 }, 'Njemačka').dostavaCenti).toBe(1500);
  });

  it('makes delivery free from each country\'s own threshold', () => {
    const hr = abroad({ M04: 5 }, 'Hrvatska');
    expect(hr.besplatnaDostava).toBe(true);
    const si = abroad({ M04: 5 }, 'Slovenija');
    expect(si.besplatnaDostava).toBe(false);
    expect(si.dostavaCenti).toBe(900);
    expect(si.doBesplatneCenti).toBe(3000);
    expect(abroad({ M04: 8 }, 'Slovenija').besplatnaDostava).toBe(true);
  });

  it('never makes delivery free without a threshold', () => {
    const r = abroad({ P03: 3 }, 'Njemačka');
    expect(r.proizvodiCenti).toBe(22500);
    expect(r.besplatnaDostava).toBe(false);
    expect(r.dostavaCenti).toBe(1500);
    expect(r.doBesplatneCenti).toBe(0);
  });

  it('charges the cash-on-delivery fee in Hrvatska only', () => {
    expect(abroad({ M01: 1 }, 'Hrvatska', 'pouzece').pouzeceCenti).toBe(100);
    expect(abroad({ M01: 1 }, 'Slovenija', 'pouzece').pouzeceCenti).toBe(0);
  });

  it('gives no delivery for an unknown country', () => {
    const r = abroad({ M01: 1 }, 'Atlantida', 'pouzece');
    expect(r.dostavaCenti).toBe(0);
    expect(r.besplatnaDostava).toBe(false);
    expect(r.doBesplatneCenti).toBe(0);
    expect(r.pouzeceCenti).toBe(0);
  });
});

describe('lineLabel', () => {
  it('joins name and pack', () => {
    expect(lineLabel(PRODUCTS[0]!)).toBe('Bagremov med 900 g');
  });
});

describe('defaultDrzava', () => {
  const d = (naziv: string): Drzava => ({ naziv, dostavaCenti: 500, besplatnaDostavaOdCenti: null });

  it('prefers Hrvatska wherever it is in the list', () => {
    expect(defaultDrzava([d('Slovenija'), d('Hrvatska')])).toBe('Hrvatska');
  });

  it('falls back to the first country without Hrvatska', () => {
    expect(defaultDrzava([d('Slovenija'), d('Austrija')])).toBe('Slovenija');
  });

  it('is empty for no countries', () => {
    expect(defaultDrzava([])).toBe('');
  });
});

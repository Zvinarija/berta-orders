import { describe, expect, it } from 'vitest';
import { buildPageData, jsonForHtml } from '../src/server/pageData';
import { PRODUCTS, SETTINGS } from './fixtures';

describe('buildPageData', () => {
  it('lists active products in catalogue order and leaves out server-only fields', () => {
    const products = [...PRODUCTS, { ...PRODUCTS[0]!, sifra: 'Z99', aktivno: false }];
    const data = buildPageData(products, SETTINGS, 'tok');
    expect(data.proizvodi.map((p) => p.sifra)).toEqual(PRODUCTS.map((p) => p.sifra));
    const json = JSON.stringify(data);
    for (const hidden of ['jedMjera', 'aktivno', 'tipUsluge', 'rokDana', 'jedMjeraUsluga']) {
      expect(json).not.toContain(hidden);
    }
    expect(data.postavke).toEqual({
      dostavaCenti: SETTINGS.dostavaCenti,
      besplatnaDostavaOdCenti: SETTINGS.besplatnaDostavaOdCenti,
      pouzeceCenti: SETTINGS.pouzeceCenti,
      maxKolicina: SETTINGS.maxKolicina,
    });
    expect(data.token).toBe('tok');
  });

  it('keeps the optional description', () => {
    const mega = buildPageData(PRODUCTS, SETTINGS, 't').proizvodi.find((p) => p.sifra === 'S02');
    expect(mega?.opis).toBe('tri staklenke Imunobombe od 900 g');
  });
});

describe('jsonForHtml', () => {
  it('escapes script-ending and line-terminator characters', () => {
    const out = jsonForHtml({ a: '</script><!-- & \u2028 \u2029' });
    expect(out).not.toMatch(/[<>&\u2028\u2029]/);
    expect(JSON.parse(out)).toEqual({ a: '</script><!-- & \u2028 \u2029' });
  });
});

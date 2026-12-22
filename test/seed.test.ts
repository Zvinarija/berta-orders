import { describe, expect, it } from 'vitest';
import { CJENIK_HEADERS, POSTAVKE_HEADERS, defaultSettingsRows, seedCatalogueRows } from '../src/server/seed';
import { parseCatalogue, parseSettings } from '../src/server/sheetParse';
import { PRODUCTS } from './fixtures';

describe('seed', () => {
  it('parses to the 26 fixture products without errors', () => {
    const { products, errors } = parseCatalogue([CJENIK_HEADERS, ...seedCatalogueRows()]);
    expect(errors).toEqual([]);
    expect(products).toHaveLength(26);
    expect(products).toEqual(PRODUCTS);
  });

  it('gives every catalogue row one cell per header', () => {
    for (const row of seedCatalogueRows()) expect(row).toHaveLength(CJENIK_HEADERS.length);
  });

  it('writes each cell under its header', () => {
    const at = CJENIK_HEADERS.indexOf('Upute za korištenje');
    expect(CJENIK_HEADERS.slice(at - 1, at + 2)).toEqual(['Opis', 'Upute za korištenje', 'Slika']);
    const filled = seedCatalogueRows().filter((row) => row[at] !== '');
    expect(filled.map((row) => row[0]).sort()).toEqual(['P04', 'P05', 'X01']);
    for (const row of filled) expect(String(row[at]).startsWith('Primjer:')).toBe(true);
  });

  it('default settings only miss the service type and the notification address', () => {
    const { errors } = parseSettings([POSTAVKE_HEADERS, ...defaultSettingsRows()]);
    expect(errors).toEqual(['Postavke: nedostaje "tip_usluge".', 'Postavke: nedostaje "email_obavijesti".']);
  });

  it('has a description for every setting', () => {
    for (const row of defaultSettingsRows()) expect(String(row[2])).not.toBe('');
  });
});

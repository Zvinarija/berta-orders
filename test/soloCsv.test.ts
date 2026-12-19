import { describe, expect, it } from 'vitest';
import { soloCatalogueCsv } from '../src/server/soloCsv';
import { PRODUCTS } from './fixtures';

const product = (extra: Record<string, unknown>) => ({ ...PRODUCTS[0]!, ...extra });

describe('soloCatalogueCsv', () => {
  it('starts with the exact Solo header', () => {
    const first = soloCatalogueCsv([]).split('\r\n')[0];
    expect(first).toBe('"KPD oznaka";"Interna šifra";"Naziv usluge";"Jed. mjera";"Količina";"Cijena";"Popust";"Porez"');
  });

  it('writes one quoted row per product', () => {
    const lines = soloCatalogueCsv([PRODUCTS[0]!]).split('\r\n');
    expect(lines[1]).toBe('"";"M01";"Bagremov med 900 g";"kom";"1";"12,50";"0";"0"');
  });

  it('doubles quotes inside a field', () => {
    const csv = soloCatalogueCsv([product({ naziv: 'Med "Zlatni"' })]);
    expect(csv).toContain('"Med ""Zlatni"" 900 g"');
  });

  it.each([
    [1, '-'],
    [2, 'kom'],
    [7, 'kg'],
    [19, 'ml'],
    [24, 'set'],
    [25, 'pak'],
    [38, 'g'],
    [999, 'kom'],
  ])('maps unit ID %i to %s', (id, text) => {
    expect(soloCatalogueCsv([product({ jedMjera: id })]).split('\r\n')[1]).toContain(`;"${text}";`);
  });

  it.each([
    [1250, '12,50'],
    [123450, '1234,50'],
    [5, '0,05'],
    [700, '7,00'],
  ])('formats %i cents as %s', (cents, text) => {
    expect(soloCatalogueCsv([product({ cijenaCenti: cents })]).split('\r\n')[1]).toContain(`;"${text}";`);
  });

  it('ends lines with CRLF only and has no BOM', () => {
    const csv = soloCatalogueCsv(PRODUCTS.slice(0, 2));
    expect(csv.charCodeAt(0)).toBe('"'.charCodeAt(0));
    expect(csv.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/);
    expect(csv.split('\r\n')).toHaveLength(4);
  });
});

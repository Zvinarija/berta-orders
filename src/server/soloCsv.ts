import type { Product } from '../shared/catalogue';
import { lineLabel } from '../shared/pricing';

// The API takes numeric unit IDs, the CSV import wants the abbreviation.
const UNITS: Record<number, string> = { 1: '-', 2: 'kom', 7: 'kg', 19: 'ml', 24: 'set', 25: 'pak', 38: 'g' };

const HEADER = ['KPD oznaka', 'Interna šifra', 'Naziv usluge', 'Jed. mjera', 'Količina', 'Cijena', 'Popust', 'Porez'];

function field(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

function price(cents: number): string {
  return `${String(Math.floor(cents / 100))},${String(cents % 100).padStart(2, '0')}`;
}

export function soloCatalogueCsv(products: Product[]): string {
  const rows = [HEADER, ...products.map((p) => ['', p.sifra, lineLabel(p), UNITS[p.jedMjera] ?? 'kom', '1', price(p.cijenaCenti), '0', '0'])];
  return rows.map((row) => row.map(field).join(';')).join('\r\n') + '\r\n';
}

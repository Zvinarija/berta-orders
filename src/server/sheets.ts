import type { Product } from '../shared/catalogue';
import { orderRow, parseCatalogue, parseSettings, parseShipping, eurosToCents, textCell } from './sheetParse';
import type { ServerSettings } from './sheetParse';
import { ORDER_HEADERS, TAB_CATALOGUE, TAB_ORDERS, TAB_SETTINGS, TAB_SHIPPING } from './sheetSchema';

const CACHE_SECONDS = 600;
const CATALOGUE_KEY = 'catalogue';
const SETTINGS_KEY = 'settings';

type OrderPatch = Partial<
  Record<
    'Status' | 'Broj ponude' | 'PDF' | 'Greška' | 'Pokušaji' | 'ID ponude' | 'Slanje kupcu' | 'Pokušaji slanja',
    unknown
  >
>;

function sheet(name: string): GoogleAppsScript.Spreadsheet.Sheet {
  const s = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
  if (!s) throw new Error(`Nedostaje tab "${name}".`);
  return s;
}

function readCached<T>(key: string, load: () => T): T {
  const cache = CacheService.getScriptCache();
  const hit = cache.get(key);
  if (hit !== null) return JSON.parse(hit) as T;
  const value = load();
  try {
    cache.put(key, JSON.stringify(value), CACHE_SECONDS);
  } catch {
    // A value over the cache size limit is simply read from the sheet every time.
  }
  return value;
}

export function getCatalogue(): Product[] {
  return readCached<Product[]>(CATALOGUE_KEY, () => {
    const { products, errors } = parseCatalogue(sheet(TAB_CATALOGUE).getDataRange().getValues());
    for (const e of errors) console.warn(e);
    return products;
  });
}

export function getSettings(): ServerSettings {
  return readCached<ServerSettings>(SETTINGS_KEY, () => {
    const parsed = parseSettings(sheet(TAB_SETTINGS).getDataRange().getValues());
    const shipping = parseShipping(sheet(TAB_SHIPPING).getDataRange().getValues());
    const errors = [...parsed.errors, ...shipping.errors];
    if (errors.length > 0) throw new Error(errors.join(' '));
    return { ...parsed.settings, drzave: shipping.drzave };
  });
}

export function clearCache(): void {
  CacheService.getScriptCache().removeAll([CATALOGUE_KEY, SETTINGS_KEY]);
}

function orderColumns(headerRow: unknown[]): Map<string, number> {
  const map = new Map<string, number>();
  headerRow.forEach((h, i) => {
    if (typeof h === 'string' && !map.has(h.trim())) map.set(h.trim(), i);
  });
  const missing = ORDER_HEADERS.filter((h) => !map.has(h));
  if (missing.length > 0) {
    throw new Error(`Narudžbe: nedostaje stupac ${missing.map((h) => `"${h}"`).join(', ')}.`);
  }
  return map;
}

function readOrders(): { sh: GoogleAppsScript.Spreadsheet.Sheet; cols: Map<string, number>; rows: unknown[][] } {
  const sh = sheet(TAB_ORDERS);
  const values = sh.getDataRange().getValues();
  const cols = orderColumns(values[0] ?? []);
  return { sh, cols, rows: values.slice(1) };
}

function col(cols: Map<string, number>, header: string): number {
  const i = cols.get(header);
  if (i === undefined) throw new Error(`Narudžbe: nedostaje stupac "${header}".`);
  return i;
}

function rowHasContent(range: GoogleAppsScript.Spreadsheet.Range): boolean {
  const filled = (v: unknown): boolean => v !== '' && v !== null && v !== undefined;
  return (range.getValues()[0] ?? []).some(filled) || (range.getFormulas()[0] ?? []).some(filled);
}

// The caller holds the script lock, so two orders cannot take the same number.
export function appendOrder(o: Omit<Parameters<typeof orderRow>[1], 'broj'>): number {
  const { sh, cols, rows } = readOrders();
  const brojCol = col(cols, 'Broj');
  let max = 0;
  let lastFilled = 1;
  rows.forEach((row, i) => {
    const n = row[brojCol];
    if (typeof n === 'number' && n > max) max = n;
    if (typeof n === 'number') lastFilled = i + 2;
  });
  const broj = max + 1;
  const width = Math.min(sh.getMaxColumns(), Math.max(sh.getLastColumn(), Math.max(...cols.values()) + 1));
  const headers: string[] = new Array<string>(width).fill('');
  for (const [name, i] of cols) if (i < width) headers[i] = name;
  const target = lastFilled + 1;
  // A SUM row or notes under the orders are pushed down, never overwritten.
  if (target > sh.getMaxRows()) {
    sh.insertRowsAfter(sh.getMaxRows(), 1);
  } else if (rowHasContent(sh.getRange(target, 1, 1, width))) {
    sh.insertRowsAfter(lastFilled, 1);
  }
  const row = orderRow(headers, { ...o, broj });
  sh.getRange(target, 1, 1, width).setValues([row]);
  return broj;
}

export function updateOrder(broj: number, patch: OrderPatch): void {
  const { sh, cols, rows } = readOrders();
  const brojCol = col(cols, 'Broj');
  const at = rows.findIndex((r) => r[brojCol] === broj);
  if (at < 0) throw new Error(`Narudžba ${String(broj)} nije pronađena.`);
  // One cell at a time: rewriting the whole row would turn stored text such as "+385 91…" into a number or formula.
  for (const [header, value] of Object.entries(patch)) {
    if (value === undefined) continue;
    const cell = typeof value === 'string' ? textCell(value) : value;
    sh.getRange(at + 2, col(cols, header) + 1).setValue(cell);
  }
}

// The 'Ukupno s pouzećem' cell is empty for uplata, so the total is the sum of its parts. An emptied
// Dostava or Pouzeće cell reads as 0: on an uplata row a 0 there looks safe to delete.
function rowTotal(row: unknown[], cols: Map<string, number>): number | null {
  const parts = ['Proizvodi', 'Dostava', 'Pouzeće'].map((h) => {
    const v = row[col(cols, h)];
    const empty = v === null || v === undefined || (typeof v === 'string' && v.trim() === '');
    return h !== 'Proizvodi' && empty ? 0 : eurosToCents(v);
  });
  return parts.some((c) => c === null) ? null : parts.reduce<number>((sum, c) => sum + (c ?? 0), 0);
}

export function findOrderByKey(
  kljuc: string,
): { broj: number; status: string; ukupnoCenti: number; email: string } | null {
  const { cols, rows } = readOrders();
  const kljucCol = col(cols, 'Ključ');
  const row = rows.find((r) => String(r[kljucCol]) === kljuc);
  if (!row) return null;
  const broj = row[col(cols, 'Broj')];
  const ukupno = rowTotal(row, cols);
  if (typeof broj !== 'number' || ukupno === null) throw new Error('Narudžba s tim ključem ima neispravne podatke.');
  return {
    broj,
    status: String(row[col(cols, 'Status')]),
    ukupnoCenti: ukupno,
    email: String(row[col(cols, 'E-adresa')] ?? ''),
  };
}

export interface OrderRow {
  broj: number;
  status: string;
  vrijeme: Date;
  podaci: string;
  ukupnoCenti: number;
  pokusaji: number;
  slanje: string;
  pokusajiSlanja: number;
}

export function listOrderRows(): OrderRow[] {
  const { cols, rows } = readOrders();
  const result: OrderRow[] = [];
  for (const row of rows) {
    const broj = row[col(cols, 'Broj')];
    if (typeof broj !== 'number') continue;
    const vrijeme = row[col(cols, 'Vrijeme')];
    const pokusaji = row[col(cols, 'Pokušaji')];
    const pokusajiSlanja = row[col(cols, 'Pokušaji slanja')];
    result.push({
      broj,
      status: String(row[col(cols, 'Status')] ?? ''),
      vrijeme: vrijeme instanceof Date ? vrijeme : new Date(Number.NaN),
      podaci: String(row[col(cols, 'Podaci')] ?? ''),
      ukupnoCenti: rowTotal(row, cols) ?? 0,
      pokusaji: typeof pokusaji === 'number' ? pokusaji : 0,
      slanje: String(row[col(cols, 'Slanje kupcu')] ?? '').trim(),
      pokusajiSlanja: typeof pokusajiSlanja === 'number' ? pokusajiSlanja : 0,
    });
  }
  return result;
}

export function getOrderState(broj: number): { status: string; pokusaji: number } | null {
  const { cols, rows } = readOrders();
  const row = rows.find((r) => r[col(cols, 'Broj')] === broj);
  if (!row) return null;
  const pokusaji = row[col(cols, 'Pokušaji')];
  return { status: String(row[col(cols, 'Status')] ?? ''), pokusaji: typeof pokusaji === 'number' ? pokusaji : 0 };
}

export interface MailJob {
  status: string;
  slanje: string;
  pokusajiSlanja: number;
  brojPonude: string;
  pdf: string;
  ukupnoCenti: number;
  podaci: string;
}

export function getMailJob(broj: number): MailJob | null {
  const { cols, rows } = readOrders();
  const row = rows.find((r) => r[col(cols, 'Broj')] === broj);
  if (!row) return null;
  const text = (header: string): string => String(row[col(cols, header)] ?? '').trim();
  const pokusajiSlanja = row[col(cols, 'Pokušaji slanja')];
  return {
    status: text('Status'),
    slanje: text('Slanje kupcu'),
    pokusajiSlanja: typeof pokusajiSlanja === 'number' ? pokusajiSlanja : 0,
    brojPonude: text('Broj ponude'),
    pdf: text('PDF'),
    ukupnoCenti: rowTotal(row, cols) ?? 0,
    podaci: String(row[col(cols, 'Podaci')] ?? ''),
  };
}

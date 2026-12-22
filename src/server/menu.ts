import { formSecret } from './formSecret';
import { runRetries } from './retry';
import { CJENIK_HEADERS, DOSTAVA_HEADERS, POSTAVKE_HEADERS, defaultSettingsRows, defaultShippingRows, seedCatalogueRows } from './seed';
import { ORDER_HEADERS, TAB_CATALOGUE, TAB_ORDERS, TAB_SETTINGS, TAB_SHIPPING } from './sheetSchema';
import { clearCache } from './sheets';
import { parseCatalogue, parseSettings, parseShipping } from './sheetParse';
import { soloCatalogueCsv } from './soloCsv';

const SOLO_TOKEN = 'SOLO_TOKEN';
const OWNER_EMAIL = 'OWNER_EMAIL';
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const AMOUNT_COLUMNS = ['Proizvodi', 'Dostava', 'Pouzeće', 'Ukupno s pouzećem'];

type Sheet = GoogleAppsScript.Spreadsheet.Sheet;

function guarded(fn: () => void): void {
  try {
    fn();
  } catch (error) {
    SpreadsheetApp.getUi().alert('Greška', error instanceof Error ? error.message : String(error), SpreadsheetApp.getUi().ButtonSet.OK);
  }
}

export function onOpen(): void {
  SpreadsheetApp.getUi()
    .createMenu('Narudžbe')
    .addItem('Postavi tablicu', 'postaviTablicu')
    .addItem('Osvježi cjenik na stranici', 'osvjeziCjenik')
    .addItem('Izvezi katalog za Solo', 'izveziKatalog')
    .addItem('Ponovi neuspjele', 'ponoviNeuspjele')
    .addItem('Uključi automatske ponude', 'ukljuciAutomatskePonude')
    .addToUi();
}

// Returns the tab with its header row complete, appending headers that are missing after the existing ones.
function ensureTab(name: string, headers: readonly string[], report: string[]): { sheet: Sheet; cols: Map<string, number> } {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    report.push(`Izrađen tab "${name}".`);
  }
  const width = sheet.getLastColumn();
  const existing = width > 0 ? sheet.getRange(1, 1, 1, width).getValues()[0] ?? [] : [];
  const cols = new Map<string, number>();
  existing.forEach((h, i) => {
    const text = typeof h === 'string' ? h.trim() : '';
    if (text !== '' && !cols.has(text)) cols.set(text, i + 1);
  });
  const absent = headers.filter((h) => !cols.has(h)).length;
  const shortage = width + absent - sheet.getMaxColumns();
  if (shortage > 0) sheet.insertColumnsAfter(sheet.getMaxColumns(), shortage);
  let next = width + 1;
  const added: string[] = [];
  for (const h of headers) {
    if (cols.has(h)) continue;
    sheet.getRange(1, next).setValue(h);
    cols.set(h, next);
    added.push(h);
    next++;
  }
  if (added.length > 0 && width > 0) report.push(`Tab "${name}": dodani stupci ${added.join(', ')}.`);
  sheet.setFrozenRows(1);
  sheet.getRange(1, 1, 1, Math.max(width, next - 1)).setFontWeight('bold');
  return { sheet, cols };
}

// Writes each header's column on its own, so a column the setup doesn't know about is never touched.
function placeRows(sheet: Sheet, cols: Map<string, number>, headers: readonly string[], rows: unknown[][], startRow: number): void {
  headers.forEach((h, i) => {
    const c = cols.get(h);
    if (c !== undefined) sheet.getRange(startRow, c, rows.length, 1).setValues(rows.map((row) => [row[i]]));
  });
}

function setupCatalogue(report: string[]): void {
  const { sheet, cols } = ensureTab(TAB_CATALOGUE, CJENIK_HEADERS, report);
  if (sheet.getLastRow() > 1) return;
  const rows = seedCatalogueRows();
  placeRows(sheet, cols, CJENIK_HEADERS, rows, 2);
  // Validation, not insertCheckboxes(), which would reset the values just written.
  const checkbox = SpreadsheetApp.newDataValidation().requireCheckbox().build();
  for (const h of ['Treba vrstu', 'Aktivno']) sheet.getRange(2, cols.get(h) ?? 1, rows.length, 1).setDataValidation(checkbox);
  sheet.getRange(2, cols.get('Cijena') ?? 1, rows.length, 1).setNumberFormat('0.00');
  report.push(`Cjenik: upisano ${String(rows.length)} proizvoda.`);
}

function setupShipping(report: string[]): void {
  const { sheet, cols } = ensureTab(TAB_SHIPPING, DOSTAVA_HEADERS, report);
  if (sheet.getLastRow() > 1) return;
  const rows = defaultShippingRows();
  placeRows(sheet, cols, DOSTAVA_HEADERS, rows, 2);
  const checkbox = SpreadsheetApp.newDataValidation().requireCheckbox().build();
  sheet.getRange(2, cols.get('Aktivno') ?? 1, rows.length, 1).setDataValidation(checkbox);
  for (const h of ['Cijena dostave', 'Besplatna dostava od']) sheet.getRange(2, cols.get(h) ?? 1, rows.length, 1).setNumberFormat('0.00');
  report.push('Dostava: upisana Hrvatska.');
}

function setupSettings(report: string[]): void {
  const { sheet, cols } = ensureTab(TAB_SETTINGS, POSTAVKE_HEADERS, report);
  const keyCol = cols.get('Ključ') ?? 1;
  const present = new Set<string>();
  const values = sheet.getLastRow() > 1 ? sheet.getRange(2, keyCol, sheet.getLastRow() - 1, 1).getValues() : [];
  for (const [v] of values) if (typeof v === 'string' && v.trim() !== '') present.add(v.trim());
  const missing = defaultSettingsRows().filter((r) => !present.has(String(r[0])));
  if (missing.length === 0) return;
  const start = sheet.getLastRow() + 1;
  placeRows(sheet, cols, POSTAVKE_HEADERS, missing, start);
  report.push(`Postavke: dodano ${String(missing.length)} postavki.`);
}

// Runs before any other setup step, so a refused run leaves the spreadsheet untouched.
function refuseOldOrdersLayout(): void {
  const existing = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(TAB_ORDERS);
  if (!existing || existing.getLastColumn() === 0) return;
  const head = existing.getRange(1, 1, 1, existing.getLastColumn()).getValues()[0] ?? [];
  if (head.some((h) => typeof h === 'string' && h.trim() === 'Adresa')) {
    throw new Error('Tab Narudžbe ima stari raspored. Preimenujte ga (npr. Narudžbe staro) i pokrenite Postavi tablicu ponovno.');
  }
}

function setupOrders(report: string[]): void {
  const { sheet, cols } = ensureTab(TAB_ORDERS, ORDER_HEADERS, report);
  const rows = Math.max(1, sheet.getMaxRows() - 1);
  const format = (header: string, pattern: string): void => {
    const c = cols.get(header);
    if (c !== undefined) sheet.getRange(2, c, rows, 1).setNumberFormat(pattern);
  };
  for (const h of AMOUNT_COLUMNS) format(h, '0.00');
  format('Vrijeme', 'dd.MM.yyyy HH:mm');
}

// The row of a settings key and the column of its value, or null when the key is missing.
function findSetting(key: string): { sheet: Sheet; row: number; valueCol: number; value: string } | null {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(TAB_SETTINGS);
  if (!sheet || sheet.getLastRow() < 1) return null;
  const head = (sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0] ?? []).map((h) => String(h).trim());
  const keyCol = head.indexOf('Ključ') + 1;
  const valueCol = head.indexOf('Vrijednost') + 1;
  if (keyCol === 0 || valueCol === 0 || sheet.getLastRow() < 2) return null;
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).getValues();
  const at = rows.findIndex((r) => String(r[keyCol - 1]).trim() === key);
  if (at < 0) return null;
  return { sheet, row: at + 2, valueCol, value: String(rows[at]?.[valueCol - 1] ?? '').trim() };
}

function ask(message: string, check: (text: string) => string | null): string | null {
  const ui = SpreadsheetApp.getUi();
  let prefix = '';
  for (;;) {
    const answer = ui.prompt('Postavi tablicu', `${prefix}${message}`, ui.ButtonSet.OK_CANCEL);
    if (answer.getSelectedButton() !== ui.Button.OK) return null;
    const text = answer.getResponseText().trim();
    const problem = check(text);
    if (problem === null) return text;
    prefix = `${problem}\n\n`;
  }
}

function askToken(report: string[], missing: string[]): void {
  const ui = SpreadsheetApp.getUi();
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty(SOLO_TOKEN)) {
    const replace = ui.alert('Postavi tablicu', 'Solo API token je već upisan. Zamijeniti ga?', ui.ButtonSet.YES_NO);
    if (replace !== ui.Button.YES) return;
  }
  const token = ask('Upišite Solo API token (Moj profil › API u Solu).', (t) => (t === '' ? 'Token ne smije biti prazan.' : null));
  if (token !== null) {
    props.setProperty(SOLO_TOKEN, token);
    report.push('Solo API token je spremljen.');
  }
  if (!props.getProperty(SOLO_TOKEN)) missing.push('Solo API token');
}

function askServiceType(report: string[], missing: string[]): void {
  const setting = findSetting('tip_usluge');
  if (!setting) return;
  if (setting.value === '') {
    const text = ask('Upišite ID tipa usluge iz Sola (Usluge › Tipovi usluga).', (t) =>
      /^[1-9]\d*$/.test(t) ? null : 'ID mora biti cijeli broj veći od 0.',
    );
    if (text !== null) {
      setting.sheet.getRange(setting.row, setting.valueCol).setValue(Number(text));
      report.push('Postavke: upisan tip_usluge.');
      return;
    }
    missing.push('tip_usluge u Postavkama');
  }
}

function askEmail(report: string[], missing: string[]): void {
  const setting = findSetting('email_obavijesti');
  if (!setting) return;
  let email = setting.value;
  if (email === '') {
    const text = ask('Na koju e-adresu slati obavijesti o greškama?', (t) =>
      EMAIL_PATTERN.test(t) ? null : 'E-adresa nije ispravna.',
    );
    if (text !== null) {
      email = text;
      setting.sheet.getRange(setting.row, setting.valueCol).setValue(email);
      report.push('Postavke: upisan email_obavijesti.');
    }
  }
  if (email === '') missing.push('email_obavijesti u Postavkama');
  else PropertiesService.getScriptProperties().setProperty(OWNER_EMAIL, email);
}

export function postaviTablicu(): void {
  guarded(() => {
    const report: string[] = [];
    const missing: string[] = [];
    refuseOldOrdersLayout();
    setupCatalogue(report);
    setupSettings(report);
    setupShipping(report);
    setupOrders(report);
    askToken(report, missing);
    askServiceType(report, missing);
    askEmail(report, missing);
    formSecret();
    clearCache();
    const ui = SpreadsheetApp.getUi();
    const done = report.length > 0 ? report.join('\n') : 'Tablica je već postavljena.';
    const todo = missing.length > 0 ? `\n\nJoš nedostaje: ${missing.join(', ')}. Pokrenite Postavi tablicu ponovno.` : '';
    ui.alert('Postavi tablicu', done + todo, ui.ButtonSet.OK);
  });
}

function readSheet(name: string): unknown[][] {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
  if (!sheet) throw new Error(`Nedostaje tab "${name}". Pokrenite Narudžbe › Postavi tablicu.`);
  return sheet.getDataRange().getValues();
}

export function osvjeziCjenik(): void {
  guarded(() => {
    clearCache();
    const catalogue = parseCatalogue(readSheet(TAB_CATALOGUE));
    const settings = parseSettings(readSheet(TAB_SETTINGS));
    const shipping = parseShipping(readSheet(TAB_SHIPPING));
    const lines = [
      `Cjenik je učitan: ${String(catalogue.products.length)} proizvoda.`,
      `Države za dostavu: ${String(shipping.drzave.length)}.`,
      ...catalogue.errors,
      ...settings.errors,
      ...shipping.errors,
    ];
    const ui = SpreadsheetApp.getUi();
    ui.alert('Osvježi cjenik', lines.join('\n'), ui.ButtonSet.OK);
  });
}

export function izveziKatalog(): void {
  guarded(() => {
    const { products, errors } = parseCatalogue(readSheet(TAB_CATALOGUE));
    const ui = SpreadsheetApp.getUi();
    if (errors.length > 0) {
      ui.alert('Izvezi katalog za Solo', `Ispravite cjenik prije izvoza:\n${errors.join('\n')}`, ui.ButtonSet.OK);
      return;
    }
    const active = products.filter((p) => p.aktivno);
    if (active.length === 0) throw new Error('Cjenik nema aktivnih proizvoda.');
    const template = HtmlService.createTemplateFromFile('exportDialog');
    template['csv'] = soloCatalogueCsv(active);
    ui.showModalDialog(template.evaluate().setWidth(640).setHeight(460), 'Izvoz kataloga za Solo');
  });
}

export function ponoviNeuspjele(): void {
  guarded(() => {
    const s = runRetries('menu');
    const ui = SpreadsheetApp.getUi();
    const total = s.created + s.waiting + s.check + s.failed + s.left + s.noToken + s.busy + s.handled + s.sent + s.expired;
    if (total === 0) {
      ui.alert('Ponovi neuspjele', 'Nema narudžbi za ponovni pokušaj.', ui.ButtonSet.OK);
      return;
    }
    const lines = [
      `Ponuda izrađeno: ${String(s.created)}`,
      `Čeka ponovni pokušaj: ${String(s.waiting)}`,
      `Provjeri u Solu: ${String(s.check)}`,
      `Greška: ${String(s.failed)}`,
    ];
    if (s.sent > 0) lines.push(`Poslano kupcima: ${String(s.sent)}`);
    if (s.expired > 0) lines.push(`Ponuda istekla, nije poslana kupcu: ${String(s.expired)}`);
    if (s.busy > 0) lines.push(`Preskočeno (zauzeto, pokušajte ponovno): ${String(s.busy)}`);
    if (s.handled > 0) lines.push(`Već obrađeno drugim pokretanjem: ${String(s.handled)}`);
    if (s.noToken > 0) lines.push(`Solo API token nije upisan, preskočeno narudžbi: ${String(s.noToken)}`);
    if (s.left > 0) lines.push(`Nije stiglo na red (isteklo vrijeme, pokrenite ponovno): ${String(s.left)}`);
    ui.alert('Ponovi neuspjele', lines.join('\n'), ui.ButtonSet.OK);
  });
}

export function ukljuciAutomatskePonude(): void {
  guarded(() => {
    for (const trigger of ScriptApp.getProjectTriggers()) {
      if (trigger.getHandlerFunction() === 'retryFailed') ScriptApp.deleteTrigger(trigger);
    }
    ScriptApp.newTrigger('retryFailed').timeBased().everyMinutes(15).create();
    const ui = SpreadsheetApp.getUi();
    ui.alert('Automatske ponude', 'Automatski ponovni pokušaji su uključeni (svakih 15 minuta).', ui.ButtonSet.OK);
  });
}

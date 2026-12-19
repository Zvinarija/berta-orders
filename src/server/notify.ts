import { getSettings } from './sheets';

// Failures to send must never break an order that is already saved.
export function notifyOwner(subject: string, body: string, broj?: number): void {
  try {
    let to = '';
    try {
      to = getSettings().emailObavijesti;
    } catch {
      // The settings tab is the likely reason for the alert, so fall back to the stored owner address.
    }
    if (to === '') to = PropertiesService.getScriptProperties().getProperty('OWNER_EMAIL') ?? '';
    if (to === '') {
      console.warn('Obavijest nije poslana: nema adrese za obavijesti.');
      return;
    }
    const lines = [body];
    if (broj !== undefined) lines.push(`Narudžba br. ${String(broj)}.`);
    lines.push(`Tablica: ${SpreadsheetApp.getActiveSpreadsheet().getUrl()}`);
    MailApp.sendEmail(to, `Narudžbe: ${subject}`, lines.join('\n\n'));
  } catch (error) {
    console.warn(`Obavijest nije poslana: ${error instanceof Error ? error.message : String(error)}`);
  }
}

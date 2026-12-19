import { parseSoloResponse } from './soloResponse';
import type { SoloResult } from './soloResponse';

const SOLO_URL = 'https://api.solo.com.hr/ponuda';
const SPACING_MS = 5500;
const LAST_CALL = 'SOLO_LAST_CALL_MS';

function waitForSlot(props: GoogleAppsScript.Properties.Properties): void {
  const last = Number(props.getProperty(LAST_CALL) ?? '0');
  const wait = last + SPACING_MS - Date.now();
  if (wait > 0) Utilities.sleep(Math.min(wait, SPACING_MS));
}

function post(props: GoogleAppsScript.Properties.Properties, payload: string): SoloResult {
  waitForSlot(props);
  props.setProperty(LAST_CALL, String(Date.now()));
  let result: SoloResult;
  try {
    const response = UrlFetchApp.fetch(SOLO_URL, {
      method: 'post',
      contentType: 'application/x-www-form-urlencoded',
      payload,
      muteHttpExceptions: true,
    });
    result = parseSoloResponse(response.getResponseCode(), response.getContentText());
  } catch {
    result = { ok: false, code: null, message: 'Solo could not be reached.', retry: 'check' };
  }
  try {
    props.setProperty(LAST_CALL, String(Date.now()));
  } catch {
    console.warn('Could not record the time of the last Solo call.');
  }
  if (!result.ok) console.log(`Solo error ${String(result.code)}: ${result.message}`);
  return result;
}

// The caller holds the script lock, which also serialises the 5 s spacing Solo requires.
export function createOffer(payloadWithoutToken: (token: string) => string): SoloResult {
  const props = PropertiesService.getScriptProperties();
  const token = props.getProperty('SOLO_TOKEN');
  if (!token) throw new Error('Script property SOLO_TOKEN is not set.');
  const payload = payloadWithoutToken(token);
  const first = post(props, payload);
  if (first.ok || first.retry !== 'wait') return first;
  Utilities.sleep(SPACING_MS);
  try {
    return post(props, payload);
  } catch (error) {
    // post only throws before the request is sent (the spacing wait or the timestamp write), so the first answer still stands.
    console.warn(`Second Solo call not made: ${error instanceof Error ? error.message : String(error)}`);
    return first;
  }
}

import { describe, expect, it } from 'vitest';
import { parseSoloResponse } from '../src/server/soloResponse';

const ID = 'a'.repeat(64);

function success(extra: Record<string, unknown> = {}): string {
  return JSON.stringify({
    status: 0,
    ponuda: { id: ID, broj_ponude: '12/1/1', pdf: `https://solo.com.hr/download/${ID}`, bruto_suma: '43,50', ...extra },
    message: 'Ponuda je kreirana.',
  });
}

describe('parseSoloResponse', () => {
  it('reads a successful offer', () => {
    expect(parseSoloResponse(200, success())).toEqual({
      ok: true,
      id: ID,
      brojPonude: '12/1/1',
      pdf: `https://solo.com.hr/download/${ID}`,
      ukupnoCenti: 4350,
    });
  });

  it('reads a thousands separator and a numeric offer number', () => {
    expect(parseSoloResponse(200, success({ bruto_suma: '1.234,50', broj_ponude: 12 }))).toMatchObject({
      ok: true,
      brojPonude: '12',
      ukupnoCenti: 123450,
    });
  });

  it('accepts the status as the string "0"', () => {
    const body = JSON.stringify({ status: '0', ponuda: JSON.parse(success()).ponuda });
    expect(parseSoloResponse(200, body)).toMatchObject({ ok: true, ukupnoCenti: 4350 });
  });

  it('accepts a success body whatever the HTTP status', () => {
    expect(parseSoloResponse(502, success())).toMatchObject({ ok: true });
    expect(parseSoloResponse(500, success())).toMatchObject({ ok: true });
  });

  it.each([
    ['no id', { id: '' }],
    ['no pdf', { pdf: undefined }],
    ['a bad total', { bruto_suma: 'abc' }],
    ['no offer number', { broj_ponude: undefined }],
  ])('needs a check when a success has no usable offer (%s)', (_name, extra) => {
    expect(parseSoloResponse(200, success(extra))).toMatchObject({ ok: false, code: 0, retry: 'check' });
  });

  it('needs a check on a success without a ponuda object', () => {
    expect(parseSoloResponse(200, JSON.stringify({ status: 0 }))).toMatchObject({ ok: false, retry: 'check' });
  });

  it('asks to wait on code 100 and keeps Solo’s message', () => {
    expect(parseSoloResponse(200, JSON.stringify({ status: 100, message: 'Pričekaj barem 5 sekundi' }))).toEqual({
      ok: false,
      code: 100,
      message: 'Pričekaj barem 5 sekundi',
      retry: 'wait',
    });
  });

  it.each([101, 102, 103, 109, 110, 115, 127])('never retries code %i', (code) => {
    expect(parseSoloResponse(200, JSON.stringify({ status: code, message: 'Greška' }))).toEqual({
      ok: false,
      code,
      message: 'Greška',
      retry: 'never',
    });
  });

  it('describes a final code without a message', () => {
    const r = parseSoloResponse(400, JSON.stringify({ status: 101 }));
    expect(r).toMatchObject({ ok: false, code: 101, retry: 'never' });
    expect(r.ok ? '' : r.message).toContain('HTTP 400');
  });

  it('classifies a documented error code by the code even on HTTP 5xx', () => {
    expect(parseSoloResponse(503, JSON.stringify({ status: 101 }))).toMatchObject({ code: 101, retry: 'never' });
  });

  it('retries later on HTTP 429 without a Solo code', () => {
    const r = parseSoloResponse(429, 'Too many requests');
    expect(r).toMatchObject({ ok: false, code: null, retry: 'later' });
    expect(r.ok ? '' : r.message).toContain('HTTP 429');
  });

  it.each([500, 502, 503])('needs a check on HTTP %i with an unreadable body', (http) => {
    const r = parseSoloResponse(http, '<html>oops</html>');
    expect(r).toMatchObject({ ok: false, code: null, retry: 'check' });
    expect(r.ok ? '' : r.message).toContain(`HTTP ${String(http)}`);
  });

  it('needs a check on a 200 with a PHP notice before the JSON', () => {
    expect(parseSoloResponse(200, `<br />Notice: x\n${success()}`)).toMatchObject({ ok: false, retry: 'check' });
  });

  it.each([[''], ['[1,2]'], ['"text"'], ['null'], ['{}']])('needs a check on the body %j', (body) => {
    const r = parseSoloResponse(200, body);
    expect(r).toMatchObject({ ok: false, code: null, retry: 'check' });
    expect(r.ok ? '' : r.message).toContain('HTTP 200');
  });

  it('needs a check on an unknown code with HTTP 5xx', () => {
    expect(parseSoloResponse(502, JSON.stringify({ status: 999 }))).toMatchObject({ code: 999, retry: 'check' });
  });

  it.each([1, 99, 128, 429, 999])('retries later on the unknown code %i', (code) => {
    expect(parseSoloResponse(200, JSON.stringify({ status: code }))).toMatchObject({ ok: false, code, retry: 'later' });
  });
});

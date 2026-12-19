import { describe, expect, it } from 'vitest';
import { outcomePatch } from '../src/server/outcome';
import type { SoloResult } from '../src/server/soloResponse';

const ok = (ukupnoCenti: number): SoloResult => ({ ok: true, id: 'id1', brojPonude: '12/2026', pdf: 'https://x/p.pdf', ukupnoCenti });
const fail = (retry: 'wait' | 'later' | 'never' | 'check', code: number | null, message = 'poruka'): SoloResult => ({
  ok: false,
  code,
  message,
  retry,
});

describe('outcomePatch', () => {
  it('marks a matching offer as made', () => {
    expect(outcomePatch(ok(1500), 1500, 0)).toEqual({
      patch: { Status: 'Ponuda izrađena', 'Broj ponude': '12/2026', PDF: 'https://x/p.pdf', 'ID ponude': 'id1', Greška: '' },
      notify: null,
    });
  });

  it('flags a total that differs but keeps the ids', () => {
    const r = outcomePatch(ok(1600), 1500, 0);
    expect(r.patch.Status).toBe('Greška');
    expect(r.patch['Broj ponude']).toBe('12/2026');
    expect(r.patch.PDF).toBe('https://x/p.pdf');
    expect(r.patch['ID ponude']).toBe('id1');
    expect(r.patch.Greška).toBe(
      'Iznos ponude u Solu (16,00 €) razlikuje se od narudžbe (15,00 €). Provjerite ponudu prije slanja.',
    );
    expect(r.notify).toBe(r.patch.Greška);
  });

  it.each(['wait', 'later'] as const)('retries after %s without notifying until the fifth attempt', (retry) => {
    expect(outcomePatch(fail(retry, 100), 1, 0)).toEqual({
      patch: { Status: 'Čeka ponovni pokušaj', Pokušaji: 1, Greška: 'poruka' },
      notify: null,
    });
    expect(outcomePatch(fail(retry, 100), 1, 3).notify).toBeNull();
    const last = outcomePatch(fail(retry, 100), 1, 4);
    expect(last.patch.Status).toBe('Greška');
    expect(last.patch.Pokušaji).toBe(5);
    expect(last.notify).not.toBeNull();
  });

  it('asks for a check in Solo and notifies', () => {
    const r = outcomePatch(fail('check', null, 'timeout'), 1, 2);
    expect(r.patch.Status).toBe('Provjeri u Solu');
    expect(r.patch.Greška).toBe(
      'Nije sigurno je li ponuda izrađena. Provjerite u Solu prije ponovnog pokušaja. timeout',
    );
    expect(r.notify).not.toBeNull();
  });

  it('reports permanent failures with the specific message', () => {
    expect(outcomePatch(fail('never', 101), 1, 0).patch.Greška).toBe(
      'Solo ne prihvaća API token. Upišite novi u Narudžbe › Postavi tablicu.',
    );
    expect(outcomePatch(fail('never', 102), 1, 0).patch.Greška).toBe('Potrošen je mjesečni broj ponuda u Solu.');
    const other = outcomePatch(fail('never', 105, 'Solova poruka'), 1, 0);
    expect(other.patch).toEqual({ Status: 'Greška', Greška: 'Solova poruka' });
    expect(other.notify).toBe('Solova poruka');
  });
});

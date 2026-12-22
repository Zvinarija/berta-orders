import { describe, expect, it } from 'vitest';
import { attachmentName, buildOfferMail, pdfProblem, sendAction, sendPatch } from '../src/server/offerMail';
import type { OfferMailInput, SendRow } from '../src/server/offerMail';

const input: OfferMailInput = {
  ime: 'Lucija Horvat',
  broj: 12,
  brojPonude: '0012-2026',
  ukupnoCenti: 3650,
  nacinPlacanja: 'uplata',
  rokDana: 7,
};

describe('buildOfferMail', () => {
  it('writes the subject with an en dash and the amount with a no-break space', () => {
    const { subject, body } = buildOfferMail(input);
    expect(subject).toBe('Ponuda za narudžbu br. 12 – ANTI-VITRIOL');
    expect(body).toContain('na iznos 36,50 €.');
  });

  it('writes the whole body for a bank transfer', () => {
    expect(buildOfferMail(input).body).toBe(
      [
        'Poštovani/a Lucija Horvat,',
        'hvala na narudžbi br. 12. U privitku je ponuda br. 0012-2026 na iznos 36,50 €.',
        'Podaci za plaćanje (IBAN i poziv na broj) nalaze se u ponudi. Narudžbu šaljemo kad uplata stigne. Ponuda vrijedi 7 dana.',
        'Ako želite nešto promijeniti, odgovorite na ovu poruku ili nam pišite na WhatsApp ili Messenger.',
        'ANTI-VITRIOL',
      ].join('\n\n'),
    );
  });

  it('writes the cash-on-delivery paragraph', () => {
    expect(buildOfferMail({ ...input, nacinPlacanja: 'pouzece' }).body).toContain(
      'Plaćate pouzećem pri preuzimanju paketa. Narudžbu šaljemo u sljedećih nekoliko dana. Ponuda vrijedi 7 dana.',
    );
  });

  it('words the validity for 0, 1 and 7 days', () => {
    expect(buildOfferMail({ ...input, rokDana: 0 }).body).not.toContain('Ponuda vrijedi');
    expect(buildOfferMail({ ...input, rokDana: 0 }).body).toContain('uplata stigne.\n\n');
    expect(buildOfferMail({ ...input, rokDana: 1 }).body).toContain('Ponuda vrijedi 1 dan.');
    expect(buildOfferMail({ ...input, rokDana: 7 }).body).toContain('Ponuda vrijedi 7 dana.');
  });
});

describe('sendAction', () => {
  const now = new Date('2026-12-19T10:05:00Z');
  const due: SendRow = {
    status: 'Ponuda izrađena',
    slanje: 'Čeka',
    pokusajiSlanja: 0,
    vrijeme: new Date('2026-12-19T09:50:00Z'),
  };

  it('sends when every condition holds', () => {
    expect(sendAction(due, now, true, 7)).toBe('send');
  });

  it('skips when sending is off', () => {
    expect(sendAction(due, now, false, 7)).toBe('skip');
  });

  it('skips another status', () => {
    expect(sendAction({ ...due, status: 'Ponuda poslana' }, now, true, 7)).toBe('skip');
    expect(sendAction({ ...due, status: 'Nova' }, now, true, 7)).toBe('skip');
  });

  it('skips unless the cell says Čeka', () => {
    expect(sendAction({ ...due, slanje: '' }, now, true, 7)).toBe('skip');
    expect(sendAction({ ...due, slanje: 'Poslano 19.12.2026. 11:05' }, now, true, 7)).toBe('skip');
    expect(sendAction({ ...due, slanje: 'Nije poslano: x' }, now, true, 7)).toBe('skip');
  });

  it('skips after three attempts', () => {
    expect(sendAction({ ...due, pokusajiSlanja: 2 }, now, true, 7)).toBe('send');
    expect(sendAction({ ...due, pokusajiSlanja: 3 }, now, true, 7)).toBe('skip');
  });

  it('waits five minutes after the order', () => {
    expect(sendAction({ ...due, vrijeme: new Date('2026-12-19T10:00:00Z') }, now, true, 7)).toBe('send');
    expect(sendAction({ ...due, vrijeme: new Date('2026-12-19T10:00:01Z') }, now, true, 7)).toBe('skip');
  });

  it('marks an order older than rokDana days as expired', () => {
    expect(sendAction({ ...due, vrijeme: new Date('2026-12-12T10:05:00Z') }, now, true, 7)).toBe('send');
    expect(sendAction({ ...due, vrijeme: new Date('2026-12-12T10:04:59Z') }, now, true, 7)).toBe('expired');
  });

  it('never expires when rokDana is 0', () => {
    expect(sendAction({ ...due, vrijeme: new Date('2026-01-01T10:00:00Z') }, now, true, 0)).toBe('send');
  });

  it('sends when the order time is unreadable', () => {
    expect(sendAction({ ...due, vrijeme: new Date('nonsense') }, now, true, 7)).toBe('send');
  });
});

describe('sendPatch', () => {
  it('marks a sent offer', () => {
    expect(sendPatch({ ok: true, vrijeme: '19.12.2026. 11:05' }, 0)).toEqual({
      patch: {
        Status: 'Ponuda poslana',
        'Slanje kupcu': 'Poslano 19.12.2026. 11:05',
        'Pokušaji slanja': 1,
      },
      notify: null,
    });
  });

  it('keeps waiting after a failure that is not the last', () => {
    expect(sendPatch({ ok: false, razlog: 'x' }, 1)).toEqual({
      patch: { 'Slanje kupcu': 'Čeka', 'Pokušaji slanja': 2 },
      notify: null,
    });
  });

  it('gives up on the last failure and notifies', () => {
    expect(sendPatch({ ok: false, razlog: 'Nema adrese.' }, 2)).toEqual({
      patch: {
        'Slanje kupcu': 'Nije poslano: Nema adrese.',
        'Pokušaji slanja': 3,
      },
      notify: 'Ponuda nije poslana kupcu nakon 3 pokušaja: Nema adrese. Pošaljite je iz Sola.',
    });
  });
});

describe('attachmentName', () => {
  it('replaces characters outside letters, digits and hyphen', () => {
    expect(attachmentName('12/2026')).toBe('Ponuda-12-2026.pdf');
    expect(attachmentName('A-1')).toBe('Ponuda-A-1.pdf');
  });
});

describe('pdfProblem', () => {
  const pdf = [0x25, 0x50, 0x44, 0x46, 0x2d];
  it('accepts a PDF answered with 200', () => {
    expect(pdfProblem(200, pdf)).toBeNull();
  });
  it('names a non-200 code', () => {
    expect(pdfProblem(404, pdf)).toBe('Solo nije vratio PDF (HTTP 404).');
  });
  it('rejects bytes that are not a PDF', () => {
    expect(pdfProblem(200, [0x3c, 0x68, 0x74, 0x6d, 0x6c])).toBe('Solo nije vratio PDF.');
    expect(pdfProblem(200, [])).toBe('Solo nije vratio PDF.');
  });
  it('rejects a PDF over 5 MB', () => {
    const big = new Uint8Array(5 * 1024 * 1024 + 1);
    big.set(pdf);
    expect(pdfProblem(200, big)).toBe('PDF je prevelik.');
  });
});

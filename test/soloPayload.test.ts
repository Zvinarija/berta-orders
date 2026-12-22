import { describe, expect, it } from 'vitest';
import { addDays, buildOfferPayload } from '../src/server/soloPayload';
import type { NacinPlacanja } from '../src/shared/catalogue';
import { quote } from '../src/shared/pricing';
import type { Order } from '../src/shared/validation';
import { PRODUCTS, SETTINGS } from './fixtures';

const ctx = { brojNarudzbe: 27, datum: '2026-12-18' };

function order(extra: Partial<Order> = {}): Order {
  return {
    kolicine: { M01: 2, M03: 1 },
    ime: 'Lucija Horvat',
    ulica: 'Ilica 10',
    postanskiBroj: '10000',
    mjesto: 'Zagreb',
    drzava: 'Hrvatska',
    telefon: '091 234 5678',
    email: 'lucija@example.com',
    nacinPlacanja: 'uplata',
    ...extra,
  };
}

function build(o: Order, placanje: NacinPlacanja = o.nacinPlacanja, c = ctx): URLSearchParams {
  const q = quote(PRODUCTS, SETTINGS, o.kolicine, placanje, o.drzava);
  return new URLSearchParams(buildOfferPayload(o, q, PRODUCTS, SETTINGS, 'secret-token', c));
}

describe('buildOfferPayload', () => {
  it('writes the address without the country for Hrvatska', () => {
    expect(build(order()).get('kupac_adresa')).toBe('Ilica 10, 10000 Zagreb');
  });

  it('appends the country to an address abroad', () => {
    const settings = { ...SETTINGS, drzave: [...SETTINGS.drzave, { naziv: 'Slovenija', dostavaCenti: 900, besplatnaDostavaOdCenti: null }] };
    const o = order({ drzava: 'Slovenija', postanskiBroj: '1000', mjesto: 'Ljubljana' });
    const q = quote(PRODUCTS, settings, o.kolicine, 'uplata', 'Slovenija');
    const params = new URLSearchParams(buildOfferPayload(o, q, PRODUCTS, settings, 't', ctx));
    expect(params.get('kupac_adresa')).toBe('Ilica 10, 1000 Ljubljana, Slovenija');
  });

  it('builds the customer block and numbered lines', () => {
    const p = build(order());
    expect(p.get('token')).toBe('secret-token');
    expect(p.get('tip_usluge')).toBe('1');
    expect(p.get('tip_kupca')).toBe('1');
    expect(p.get('kupac_naziv')).toBe('Lucija Horvat');
    expect(p.get('kupac_adresa')).toBe('Ilica 10, 10000 Zagreb');
    expect(p.getAll('usluga')).toEqual(['1', '2', '3']);
    expect(p.get('opis_usluge_1')).toBe('Bagremov med 900 g');
    expect(p.get('opis_usluge_2')).toBe('Šumski med 900 g');
    expect(p.get('opis_usluge_3')).toBe('Dostava');
    expect(p.get('cijena_1')).toBe('12,50');
    expect(p.get('cijena_2')).toBe('13,50');
    expect(p.get('cijena_3')).toBe('5,00');
    expect(p.get('kolicina_1')).toBe('2');
    expect(p.get('kolicina_3')).toBe('1');
    expect(p.get('jed_mjera_1')).toBe('2');
    expect(p.get('jed_mjera_3')).toBe('1');
  });

  it('emits the keys of a product line in order', () => {
    const body = buildOfferPayload(
      order({ kolicine: { M01: 2 } }),
      quote(PRODUCTS, SETTINGS, { M01: 2 }, 'uplata', 'Hrvatska'),
      PRODUCTS,
      SETTINGS,
      't',
      ctx,
    );
    const keys = body.split('&').map((kv) => kv.split('=')[0]);
    const start = keys.indexOf('usluga');
    expect(keys.slice(start, start + 7)).toEqual([
      'usluga',
      'opis_usluge_1',
      'jed_mjera_1',
      'cijena_1',
      'kolicina_1',
      'popust_1',
      'porez_stopa_1',
    ]);
  });

  it('sets discount and tax to zero on every line', () => {
    const p = build(order());
    for (const i of [1, 2, 3]) {
      expect(p.get(`popust_${String(i)}`)).toBe('0');
      expect(p.get(`porez_stopa_${String(i)}`)).toBe('0');
    }
  });

  it('emits keys in the documented order', () => {
    const body = buildOfferPayload(
      order({ kolicine: { M01: 1 } }),
      quote(PRODUCTS, SETTINGS, { M01: 1 }, 'uplata', 'Hrvatska'),
      PRODUCTS,
      SETTINGS,
      't',
      ctx,
    );
    const keys = body.split('&').map((kv) => kv.split('=')[0]);
    expect(keys.slice(0, 5)).toEqual(['token', 'tip_usluge', 'tip_kupca', 'kupac_naziv', 'kupac_adresa']);
    expect(keys.slice(-3)).toEqual(['nacin_placanja', 'rok_placanja', 'napomene']);
  });

  it('adds a cash-on-delivery line and payment method 2', () => {
    const p = build(order({ nacinPlacanja: 'pouzece' }));
    expect(p.get('nacin_placanja')).toBe('2');
    expect(p.get('opis_usluge_4')).toBe('Naknada za pouzeće');
    expect(p.get('cijena_4')).toBe('1,00');
    expect(p.get('napomene')).toContain('Plaćanje: pouzeće.');
  });

  it('uses payment method 1 for bank transfer', () => {
    const p = build(order());
    expect(p.get('nacin_placanja')).toBe('1');
    expect(p.get('napomene')).toContain('Plaćanje: uplata na račun.');
  });

  it('leaves out the delivery line and says so in the note when delivery is free', () => {
    const p = build(order({ kolicine: { X03: 2 } }));
    expect(p.getAll('usluga')).toEqual(['1']);
    expect(p.getAll('opis_usluge_2')).toEqual([]);
    expect(p.get('napomene')?.split('\n')).toContain('Dostava besplatna.');
  });

  it('computes the due date across month and year end', () => {
    const p = build(order(), 'uplata', { brojNarudzbe: 1, datum: '2026-12-28' });
    expect(p.get('rok_placanja')).toBe('2027-01-04');
    expect(p.get('napomene')).toContain('Ponuda vrijedi do 04.01.2027.');
  });

  it('writes the note lines in order', () => {
    const p = build(order({ napomena: 'Zvonite dvaput' }));
    expect(p.get('napomene')).toBe(
      [
        'Narudžba br. 27.',
        'Plaćanje: uplata na račun.',
        'Ponuda vrijedi do 25.12.2026.',
        'Telefon: 091 234 5678. E-adresa: lucija@example.com.',
        'Napomena kupca: Zvonite dvaput',
      ].join('\n'),
    );
  });

  it('adds the honey kind to the Med u tubi line', () => {
    const p = build(order({ kolicine: { M08: 3 }, vrstaMeda: 'bagremov' }));
    expect(p.get('opis_usluge_1')).toBe('Med u tubi 350 g (vrsta: bagremov)');
  });

  it('shortens only the customer note so the whole note fits in 1000 characters', () => {
    const email = `${'e'.repeat(240)}@example.com`;
    const p = build(order({ email, napomena: 'x'.repeat(700) }));
    const note = p.get('napomene') ?? '';
    expect(note.length).toBe(1000);
    expect(note.endsWith('…')).toBe(true);
    expect(note).toContain('Telefon: 091 234 5678.');
    expect(note).toContain(email);
  });

  it('does not split a surrogate pair at the cut point', () => {
    const headLength = (build(order()).get('napomene') ?? '').length;
    const room = 1000 - headLength - 1 - 'Napomena kupca: '.length;
    const napomena = `${'x'.repeat(room - 2)}\u{1F600}${'y'.repeat(50)}`;
    const note = build(order({ napomena })).get('napomene') ?? '';
    expect(note.endsWith(`${'x'.repeat(room - 2)}…`)).toBe(true);
    expect(note.length).toBeLessThanOrEqual(1000);
  });

  it('keeps a customer note that fits', () => {
    const p = build(order({ napomena: 'x'.repeat(500) }));
    expect(p.get('napomene')?.endsWith('x'.repeat(500))).toBe(true);
  });

  it('survives special characters in a round trip', () => {
    const ime = 'Ćiro & Šime = Žana + Đuro';
    const napomena = 'Ulaz: a&b=c+d\nčćšžđ';
    const p = build(order({ ime, napomena }));
    expect(p.get('kupac_naziv')).toBe(ime);
    expect(p.get('napomene')).toContain(`Napomena kupca: ${napomena}`);
  });

  it('percent-encodes every value', () => {
    const body = buildOfferPayload(
      order({ ime: 'A&B=C', kolicine: { M01: 1 } }),
      quote(PRODUCTS, SETTINGS, { M01: 1 }, 'uplata', 'Hrvatska'),
      PRODUCTS,
      SETTINGS,
      't',
      ctx,
    );
    expect(body).toContain('kupac_naziv=A%26B%3DC');
  });

  it('does not throw on lone surrogates and encodes them as U+FFFD', () => {
    const body = buildOfferPayload(
      order({ ime: 'A\ud800B', napomena: 'x\ud800y' }),
      quote(PRODUCTS, SETTINGS, { M01: 2, M03: 1 }, 'uplata', 'Hrvatska'),
      PRODUCTS,
      SETTINGS,
      't',
      ctx,
    );
    expect(body).toContain('kupac_naziv=A%EF%BF%BDB');
    expect(body).toContain('x%EF%BF%BDy');
  });

  it('throws when the note header alone exceeds 1000 characters', () => {
    expect(() => build(order({ telefon: '1'.repeat(1000) }))).toThrow(/header is too long/);
  });

  it('throws when the header leaves no room for a customer note', () => {
    expect(() => build(order({ telefon: '1'.repeat(880), napomena: 'abc' }))).toThrow(/no room for the customer note/);
  });

  it('accepts a customer note when exactly one character of room is left and throws at none', () => {
    const headLength = (build(order()).get('napomene') ?? '').length;
    const prefixLength = 1 + 'Napomena kupca: '.length;
    const phoneLength = (n: number): string => '1'.repeat(n);
    const base = '091 234 5678'.length;
    const fitting = order({ telefon: phoneLength(base + (1000 - prefixLength - 1 - headLength)), napomena: 'abc' });
    const note = build(fitting).get('napomene') ?? '';
    expect(note.length).toBe(1000);
    expect(note.endsWith('…')).toBe(true);
    const full = order({ telefon: phoneLength(base + (1000 - prefixLength - headLength)), napomena: 'abc' });
    expect(() => build(full)).toThrow(/no room for the customer note/);
  });

  it('throws when the quote and the payment method disagree', () => {
    const o = order({ nacinPlacanja: 'pouzece' });
    const q = quote(PRODUCTS, SETTINGS, o.kolicine, 'uplata', 'Hrvatska');
    expect(() => buildOfferPayload(o, q, PRODUCTS, SETTINGS, 't', ctx)).toThrow(/payment method/);
    const o2 = order({ nacinPlacanja: 'uplata' });
    const q2 = quote(PRODUCTS, SETTINGS, o2.kolicine, 'pouzece', 'Hrvatska');
    expect(() => buildOfferPayload(o2, q2, PRODUCTS, SETTINGS, 't', ctx)).toThrow(/payment method/);
  });

  it('throws when the quote lines differ from the ordered quantities', () => {
    const q = quote(PRODUCTS, SETTINGS, { M01: 2, M03: 1 }, 'uplata', 'Hrvatska');
    expect(() => buildOfferPayload(order({ kolicine: { M01: 3, M03: 1 } }), q, PRODUCTS, SETTINGS, 't', ctx)).toThrow(/ordered quantities/);
    expect(() => buildOfferPayload(order({ kolicine: { M01: 2 } }), q, PRODUCTS, SETTINGS, 't', ctx)).toThrow(/ordered quantities/);
    expect(() => buildOfferPayload(order({ kolicine: { M01: 2, M02: 1 } }), q, PRODUCTS, SETTINGS, 't', ctx)).toThrow(/ordered quantities/);
  });

  it('throws without product lines', () => {
    const q = quote(PRODUCTS, SETTINGS, {}, 'uplata', 'Hrvatska');
    expect(() => buildOfferPayload(order({ kolicine: {} }), q, PRODUCTS, SETTINGS, 't', ctx)).toThrow(/no product lines/);
  });

  it('throws when the lines exceed the Solo limit', () => {
    const many = Array.from({ length: 36 }, (_, i) => ({ ...PRODUCTS[0]!, sifra: `T${String(i)}`, cijenaCenti: 10 }));
    const kolicine = Object.fromEntries(many.map((p) => [p.sifra, 1]));
    const q = quote(many, SETTINGS, kolicine, 'uplata', 'Hrvatska');
    expect(() => buildOfferPayload(order({ kolicine }), q, many, SETTINGS, 't', ctx)).toThrow(/too many lines/);
  });
});

describe('addDays', () => {
  it.each([
    ['2026-12-28', 7, '2027-01-04'],
    ['2026-02-25', 7, '2026-03-04'],
    ['2028-02-25', 7, '2028-03-03'],
    ['2026-12-18', 0, '2026-12-18'],
  ])('%s + %i days is %s', (date, days, expected) => {
    expect(addDays(date, days)).toBe(expected);
  });
});

describe('addDays validation', () => {
  it.each(['2026-02-31', '2026-13-01', '2026-1-01', 'x', ''])('throws on invalid date %j', (date) => {
    expect(() => addDays(date, 1)).toThrow(/Invalid date/);
  });

  it.each([1.5, NaN, Infinity])('throws on days = %s', (days) => {
    expect(() => addDays('2026-12-18', days)).toThrow(/Invalid number of days/);
  });
});

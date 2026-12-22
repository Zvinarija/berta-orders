import { describe, expect, it } from 'vitest';
import { validateOrder, withDefaultCountry } from '../src/shared/validation';
import type { FieldError } from '../src/shared/validation';
import { PRODUCTS, SETTINGS } from './fixtures';

const valid = () => ({
  kolicine: { M01: 2, M03: 1 } as Record<string, number>,
  ime: 'Lucija Horvat',
  ulica: 'Ilica 10',
  postanskiBroj: '10000',
  mjesto: 'Zagreb',
  drzava: 'Hrvatska',
  telefon: '091 234 5678',
  email: 'lucija@example.com',
  nacinPlacanja: 'uplata',
});

const WITH_ABROAD = {
  ...SETTINGS,
  drzave: [...SETTINGS.drzave, { naziv: 'Slovenija', dostavaCenti: 900, besplatnaDostavaOdCenti: null }],
};
const run = (input: unknown) => validateOrder(input, PRODUCTS, WITH_ABROAD);

function errorsOf(input: unknown): FieldError[] {
  const r = run(input);
  if (r.ok) throw new Error('expected validation errors');
  return r.errors;
}

describe('validateOrder', () => {
  it('accepts a valid order', () => {
    const r = run(valid());
    expect(r).toEqual({ ok: true, order: valid() });
  });

  it('trims strings and collapses inner whitespace in single-line fields', () => {
    const r = run({ ...valid(), ime: '  Lucija   Horvat ', mjesto: ' Zagreb ', napomena: '  Zvonite dvaput  ' });
    expect(r.ok && r.order.ime).toBe('Lucija Horvat');
    expect(r.ok && r.order.mjesto).toBe('Zagreb');
    expect(r.ok && r.order.napomena).toBe('Zvonite dvaput');
  });

  it('keeps line breaks in the note', () => {
    const r = run({ ...valid(), napomena: 'a\n\nb' });
    expect(r.ok && r.order.napomena).toBe('a\n\nb');
  });

  it('removes zero quantities', () => {
    const r = run({ ...valid(), kolicine: { M01: 2, M02: 0 } });
    expect(r.ok && r.order.kolicine).toEqual({ M01: 2 });
  });

  it('drops extra properties', () => {
    const r = run({ ...valid(), admin: true });
    expect(r.ok && 'admin' in r.order).toBe(false);
  });

  it('rejects input that is not a plain object', () => {
    for (const input of [null, undefined, 'x', 5, [], [valid()]]) {
      expect(errorsOf(input)).toEqual([
        { polje: 'stavke', poruka: 'Narudžbu nije moguće pročitati. Osvježite stranicu i pokušajte ponovno.' },
      ]);
    }
  });

  describe('stavke', () => {
    it('requires at least one product', () => {
      for (const kolicine of [{}, { M01: 0 }, null, 'x']) {
        expect(errorsOf({ ...valid(), kolicine })).toEqual([
          { polje: 'stavke', poruka: 'Odaberite barem jedan proizvod.' },
        ]);
      }
    });

    it.each([21, -1, 1.5, '2', NaN])('rejects quantity %s', (value) => {
      expect(errorsOf({ ...valid(), kolicine: { M01: value } })).toEqual([
        { polje: 'stavke', poruka: 'Količina mora biti od 1 do 20.' },
      ]);
    });

    it('accepts the maximum quantity', () => {
      expect(run({ ...valid(), kolicine: { M01: 20 } }).ok).toBe(true);
    });

    it('rejects Infinity and huge quantities', () => {
      for (const value of [Infinity, 1e20]) {
        expect(errorsOf({ ...valid(), kolicine: { M01: value } })).toEqual([
          { polje: 'stavke', poruka: 'Količina mora biti od 1 do 20.' },
        ]);
      }
    });

    it('treats prototype-named keys from parsed JSON as unavailable products', () => {
      const input: unknown = JSON.parse(
        '{"kolicine":{"__proto__":1,"constructor":1,"M01":1},"ime":"Lucija Horvat","ulica":"Ilica 10",' +
          '"postanskiBroj":"10000","mjesto":"Zagreb","drzava":"Hrvatska","telefon":"091 234 5678","email":"l@example.com",' +
          '"nacinPlacanja":"uplata"}',
      );
      expect(errorsOf(input)).toEqual([
        { polje: 'stavke', poruka: 'Neki proizvod više nije dostupan. Osvježite stranicu.' },
      ]);
      expect(Object.getPrototypeOf({})).toBe(Object.prototype);
      expect(({} as Record<string, unknown>)['M01']).toBeUndefined();
    });

    it('rejects unknown and inactive products', () => {
      const inactive = PRODUCTS.map((p) => (p.sifra === 'M02' ? { ...p, aktivno: false } : p));
      const unavailable = { polje: 'stavke', poruka: 'Neki proizvod više nije dostupan. Osvježite stranicu.' };
      expect(errorsOf({ ...valid(), kolicine: { M01: 1, ZZZ: 1 } })).toEqual([unavailable]);
      const r = validateOrder({ ...valid(), kolicine: { M02: 1 } }, inactive, SETTINGS);
      expect(r).toEqual({ ok: false, errors: [unavailable] });
    });

    it('rejects more product lines than Solo can take', () => {
      const many = Array.from({ length: 35 }, (_, i) => ({
        ...PRODUCTS[0]!,
        sifra: `T${String(i)}`,
        trebaVrstu: false,
      }));
      const kolicine = Object.fromEntries(many.map((p) => [p.sifra, 1]));
      const r = validateOrder({ ...valid(), kolicine }, many, SETTINGS);
      expect(r).toEqual({
        ok: false,
        errors: [{ polje: 'stavke', poruka: 'Previše različitih proizvoda u jednoj narudžbi.' }],
      });
    });
  });

  describe('vrstaMeda', () => {
    const tube = { ...valid(), kolicine: { M08: 1 } };

    it('is required with Med u tubi', () => {
      expect(errorsOf(tube)).toEqual([{ polje: 'vrstaMeda', poruka: 'Upišite vrstu meda u tubi.' }]);
      expect(errorsOf({ ...tube, vrstaMeda: 'a' })).toHaveLength(1);
      expect(errorsOf({ ...tube, vrstaMeda: 'x'.repeat(51) })).toHaveLength(1);
    });

    it('is kept when needed', () => {
      const r = run({ ...tube, vrstaMeda: ' bagremov ' });
      expect(r.ok && r.order.vrstaMeda).toBe('bagremov');
    });

    it('is dropped when no ordered product needs it', () => {
      const r = run({ ...valid(), vrstaMeda: 'bagremov' });
      expect(r.ok && 'vrstaMeda' in r.order).toBe(false);
    });
  });

  describe('fields', () => {
    it.each([
      ['ime', 'A', 'Upišite ime i prezime.'],
      ['ime', 'x'.repeat(101), 'Upišite ime i prezime.'],
      ['ime', '   ', 'Upišite ime i prezime.'],
      ['ulica', 'Ab', 'Upišite ulicu i kućni broj.'],
      ['ulica', 'x'.repeat(151), 'Upišite ulicu i kućni broj.'],
      ['postanskiBroj', '100', 'Upišite poštanski broj od 5 znamenki.'],
      ['postanskiBroj', '100000', 'Upišite poštanski broj od 5 znamenki.'],
      ['postanskiBroj', '1000a', 'Upišite poštanski broj od 5 znamenki.'],
      ['mjesto', 'Z', 'Upišite mjesto.'],
      ['mjesto', 'x'.repeat(61), 'Upišite mjesto.'],
      ['telefon', '1234567', 'Upišite broj telefona.'],
      ['telefon', '1'.repeat(16), 'Upišite broj telefona.'],
      ['telefon', '091 abc 5678', 'Upišite broj telefona.'],
      ['telefon', '0-9-1-/-2-3-4-/-5-6-7-8-(-)-(-)', 'Upišite broj telefona.'],
      ['email', '', 'Upišite e-adresu na koju šaljemo ponudu.'],
      ['email', 'lucija@example', 'Provjerite e-adresu.'],
      ['email', 'lu cija@example.com', 'Provjerite e-adresu.'],
      ['email', `${'x'.repeat(250)}@a.hr`, 'Provjerite e-adresu.'],
      ['nacinPlacanja', 'kartica', 'Odaberite način plaćanja.'],
      ['nacinPlacanja', undefined, 'Odaberite način plaćanja.'],
      ['napomena', 'x'.repeat(501), 'Napomena može imati najviše 500 znakova.'],
    ])('reports %s = %j', (polje, value, poruka) => {
      expect(errorsOf({ ...valid(), [polje]: value })).toEqual([{ polje, poruka }]);
    });

    it('has a telefon over 30 characters with 8 to 15 digits and no whitespace', () => {
      const value = '0-9-1-/-2-3-4-/-5-6-7-8-(-)-(-)';
      const digits = value.replace(/\D/g, '').length;
      expect(value.length).toBeGreaterThan(30);
      expect(digits).toBeGreaterThanOrEqual(8);
      expect(digits).toBeLessThanOrEqual(15);
      expect(value).not.toMatch(/\s/);
    });

    it('accepts phone formats with punctuation', () => {
      expect(run({ ...valid(), telefon: '+385 (91) 234-5678' }).ok).toBe(true);
      expect(run({ ...valid(), telefon: '01/234-5678' }).ok).toBe(true);
    });

    it('accepts a note of exactly 500 characters', () => {
      expect(run({ ...valid(), napomena: 'x'.repeat(500) }).ok).toBe(true);
    });

    it('replaces lone surrogates with U+FFFD in every string field', () => {
      const r = run({
        ...valid(),
        kolicine: { M08: 1 },
        vrstaMeda: 'ba\ud800gram',
        ime: 'Lu\udc00cija',
        napomena: 'a\ud800b\ud83d\ude00',
      });
      expect(r.ok && r.order.vrstaMeda).toBe('ba\uFFFDgram');
      expect(r.ok && r.order.ime).toBe('Lu\uFFFDcija');
      expect(r.ok && r.order.napomena).toBe('a\uFFFDb\ud83d\ude00');
    });

    it('treats non-string fields as empty', () => {
      expect(errorsOf({ ...valid(), ime: 5 })).toEqual([{ polje: 'ime', poruka: 'Upišite ime i prezime.' }]);
    });
  });

  describe('drzava', () => {
    it('is kept in the returned order', () => {
      const r = run({ ...valid(), drzava: ' Slovenija ', postanskiBroj: '1000' });
      expect(r.ok && r.order.drzava).toBe('Slovenija');
    });

    it.each([['Atlantida'], [''], [undefined], [5], ['hrvatska']])('rejects %j', (drzava) => {
      expect(errorsOf({ ...valid(), drzava })).toEqual([{ polje: 'drzava', poruka: 'Odaberite državu.' }]);
    });

    it('requires 5 digits for Hrvatska', () => {
      expect(errorsOf({ ...valid(), postanskiBroj: 'A-1010' })).toEqual([
        { polje: 'postanskiBroj', poruka: 'Upišite poštanski broj od 5 znamenki.' },
      ]);
    });

    it.each([['1000'], ['A-1010'], ['SW1A 1AA']])('accepts the postal code %j abroad', (postanskiBroj) => {
      expect(run({ ...valid(), drzava: 'Slovenija', postanskiBroj }).ok).toBe(true);
    });

    it.each([['-1'], ['x'], ['12345678901']])('rejects the postal code %j abroad', (postanskiBroj) => {
      expect(errorsOf({ ...valid(), drzava: 'Slovenija', postanskiBroj })).toEqual([
        { polje: 'postanskiBroj', poruka: 'Upišite poštanski broj.' },
      ]);
    });

    it('reports only the country when cash on delivery comes with an unknown country', () => {
      expect(errorsOf({ ...valid(), drzava: 'Atlantida', nacinPlacanja: 'pouzece' })).toEqual([
        { polje: 'drzava', poruka: 'Odaberite državu.' },
      ]);
    });

    it('rejects cash on delivery abroad on the payment field', () => {
      expect(errorsOf({ ...valid(), drzava: 'Slovenija', postanskiBroj: '1000', nacinPlacanja: 'pouzece' })).toEqual([
        { polje: 'nacinPlacanja', poruka: 'Pouzeće je moguće samo za dostavu u Hrvatskoj.' },
      ]);
    });

    it('accepts cash on delivery in Hrvatska', () => {
      expect(run({ ...valid(), nacinPlacanja: 'pouzece' }).ok).toBe(true);
    });
  });

  it('returns all errors in page order', () => {
    const errors = errorsOf({
      kolicine: {},
      ime: '',
      ulica: '',
      postanskiBroj: '',
      mjesto: '',
      drzava: '',
      telefon: '',
      email: '',
      nacinPlacanja: '',
      napomena: 'x'.repeat(501),
    });
    expect(errors.map((e) => e.polje)).toEqual([
      'stavke',
      'ime',
      'ulica',
      'postanskiBroj',
      'mjesto',
      'drzava',
      'telefon',
      'email',
      'nacinPlacanja',
      'napomena',
    ]);
  });

  it('puts vrstaMeda between stavke and ime', () => {
    const errors = errorsOf({ ...valid(), kolicine: { M08: 1 }, ime: '' });
    expect(errors.map((e) => e.polje)).toEqual(['vrstaMeda', 'ime']);
  });

  it('reports exactly the two errors of the mockup error state', () => {
    expect(errorsOf({ ...valid(), postanskiBroj: '100', email: '' })).toEqual([
      { polje: 'postanskiBroj', poruka: 'Upišite poštanski broj od 5 znamenki.' },
      { polje: 'email', poruka: 'Upišite e-adresu na koju šaljemo ponudu.' },
    ]);
  });
});

describe('withDefaultCountry', () => {
  it('adds Hrvatska to an order without a country', () => {
    const legacy: Record<string, unknown> = valid();
    delete legacy['drzava'];
    expect(withDefaultCountry(legacy)).toEqual({ ...legacy, drzava: 'Hrvatska' });
  });

  it('keeps a country that is present, even an empty one', () => {
    expect(withDefaultCountry({ ...valid(), drzava: 'Slovenija' })).toHaveProperty('drzava', 'Slovenija');
    expect(withDefaultCountry({ ...valid(), drzava: '' })).toHaveProperty('drzava', '');
  });

  it.each([[null], ['text'], [[1, 2]]])('returns %j unchanged', (input) => {
    expect(withDefaultCountry(input)).toBe(input);
  });
});

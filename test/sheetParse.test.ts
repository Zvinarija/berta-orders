import { describe, expect, it } from 'vitest';
import { ORDER_HEADERS } from '../src/server/sheetSchema';
import { eurosToCents, imageUrl, orderRow, parseCatalogue, parseSettings, parseShipping, textCell } from '../src/server/sheetParse';
import { quote } from '../src/shared/pricing';
import type { Order } from '../src/shared/validation';
import { PRODUCTS, SETTINGS } from './fixtures';

describe('eurosToCents', () => {
  it.each([
    [12.5, 1250],
    ['12,50', 1250],
    ['1.234,50', 123450],
    ['12.5', 1250],
    [9.95, 995],
    [0.1 + 0.2, 30],
    [0, 0],
    ['0,5', 50],
    ['1.230,00', 123000],
    ['1.230,5', 123050],
  ])('reads %j as %i cents', (input, cents) => {
    expect(eurosToCents(input)).toBe(cents);
  });

  it.each([-1, Number.NaN, Infinity, 12.505, '12,505', '12,5005', '1.2345', '1.230', '12.500', '1,230', '12,500', 'abc', '', ' ', '12 €', '1,234.50', null, undefined, true, {}])(
    'rejects %j',
    (input) => {
      expect(eurosToCents(input)).toBeNull();
    },
  );
});

const HEADER = ['Šifra', 'Kategorija', 'Naziv', 'Pakiranje', 'Cijena', 'Opis', 'Upute za korištenje', 'Slika', 'Treba vrstu', 'Aktivno', 'Solo jed. mjera'];

describe('parseCatalogue', () => {
  it('parses rows, keeps first-appearance order and trims', () => {
    const { products, errors } = parseCatalogue([
      HEADER,
      [' M01 ', 'Med', ' Bagremov med ', '900 g', 12.5, '', '', '', false, true, ''],
      ['M08', 'Med', 'Med u tubi', '350 g', '5,50', 'Tuba', '', 'https://example.com/a.jpg', 'da', 'DA', 3],
      ['X01', 'Imuno', 'Imunobomba', '265 g', 9.5, '', '', '', 'ne', false, 2],
    ]);
    expect(errors).toEqual([]);
    expect(products.map((p) => p.sifra)).toEqual(['M01', 'M08', 'X01']);
    expect(products[0]).toEqual({
      sifra: 'M01',
      kategorija: 'Med',
      naziv: 'Bagremov med',
      pakiranje: '900 g',
      cijenaCenti: 1250,
      trebaVrstu: false,
      aktivno: true,
      jedMjera: 2,
    });
    expect(products[1]).toMatchObject({ cijenaCenti: 550, opis: 'Tuba', slika: 'https://example.com/a.jpg', trebaVrstu: true, jedMjera: 3 });
    expect(products[2]?.aktivno).toBe(false);
  });

  it('finds columns by header text, in any order, and ignores extra columns', () => {
    const { products, errors } = parseCatalogue([
      ['Bilješka', 'Aktivno', 'Cijena', 'Pakiranje', 'Naziv', 'Kategorija', 'Šifra'],
      ['x', true, 3, '1 kom', 'Svijeća', 'Ostalo', 'O1'],
    ]);
    expect(errors).toEqual([]);
    expect(products).toHaveLength(1);
    expect(products[0]).toMatchObject({ sifra: 'O1', cijenaCenti: 300, jedMjera: 2, trebaVrstu: false });
  });

  it('names a missing required header and loads nothing', () => {
    const { products, errors } = parseCatalogue([['Šifra', 'Naziv'], ['A', 'B']]);
    expect(products).toEqual([]);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('"Cijena"');
    expect(errors[0]).toContain('"Aktivno"');
  });

  it('skips empty rows and reports bad rows in Croatian with the row number while loading the rest', () => {
    const { products, errors } = parseCatalogue([
      HEADER,
      ['', '', '', '', '', '', '', '', '', '', ''],
      ['', 'Med', 'Bez šifre', '1', 5, '', '', '', false, true, ''],
      ['A', 'Med', 'Dobar', '1', 5, '', '', '', false, true, ''],
      ['A', 'Med', 'Duplikat', '1', 5, '', '', '', false, true, ''],
      ['B', 'Med', 'Cijena', '1', 'besplatno', '', '', '', false, true, ''],
      ['C', 'Med', 'Slika', '1', 5, '', '', 'http://example.com/a.jpg', false, true, ''],
      ['D', 'Med', 'Kvačica', '1', 5, '', '', '', 'možda', true, ''],
      ['E', 'Med', 'Mjera', '1', 5, '', '', '', false, true, 'x'],
      ['F', 'Med', 'Dobar 2', '1', 5, '', '', '', false, true, ''],
      ['G', '', 'Bez kategorije', '1', 5, '', '', '', false, true, ''],
      ['H', 'Med', '', '1', 5, '', '', '', false, true, ''],
      ['I', 'Med', 'Bez pakiranja', ' ', 5, '', '', '', false, true, ''],
      ['J', 'Med', 'n'.repeat(430), 'p'.repeat(10), 5, '', '', '', false, true, ''],
      ['K', 'Med', 'n'.repeat(430), 'p'.repeat(9), 5, '', '', '', false, true, ''],
    ]);
    expect(products.map((p) => p.sifra)).toEqual(['A', 'F', 'K']);
    expect(errors).toEqual([
      'Cjenik, redak 3: nedostaje šifra.',
      'Cjenik, redak 5: šifra "A" se ponavlja.',
      'Cjenik, redak 6: cijena nije ispravna.',
      'Cjenik, redak 7: poveznica slike mora počinjati s https://.',
      'Cjenik, redak 8: kvačica mora biti true/false ili da/ne.',
      'Cjenik, redak 9: Solo jed. mjera mora biti cijeli broj.',
      'Cjenik, redak 11: nedostaje kategorija.',
      'Cjenik, redak 12: nedostaje naziv.',
      'Cjenik, redak 13: nedostaje pakiranje.',
      'Cjenik, redak 14: naziv i pakiranje su predugi.',
    ]);
  });
});

const FILE_ID = '1AbCdEfGhIjKlMnOp_-q';
const THUMB = `https://drive.google.com/thumbnail?id=${FILE_ID}&sz=w400`;

describe('imageUrl', () => {
  it.each([
    `https://drive.google.com/file/d/${FILE_ID}/view?usp=sharing`,
    `https://drive.google.com/file/d/${FILE_ID}/view?usp=drive_link`,
    `https://drive.google.com/file/d/${FILE_ID}/edit`,
    `https://drive.google.com/file/d/${FILE_ID}/preview`,
    `https://drive.google.com/file/d/${FILE_ID}`,
    `https://drive.google.com/u/0/file/d/${FILE_ID}/view`,
    `https://drive.google.com/open?id=${FILE_ID}`,
    `https://drive.google.com/uc?export=view&id=${FILE_ID}`,
    `https://drive.google.com/thumbnail?id=${FILE_ID}&sz=w1000`,
    `HTTPS://Drive.Google.com/open?id=${FILE_ID}`,
    `https://drive.google.com/file/d/${FILE_ID}/view?usp=drivesdk#heading`,
    `https://docs.google.com/file/d/${FILE_ID}/edit`,
    `https://drive.google.com/a/example.com/file/d/${FILE_ID}/view`,
    `https://drive.usercontent.google.com/download?id=${FILE_ID}&export=view`,
  ])('converts %s to a thumbnail link', (link) => {
    expect(imageUrl(link)).toEqual({ ok: true, url: THUMB });
  });

  it('keeps a resource key', () => {
    expect(imageUrl(`https://drive.google.com/file/d/${FILE_ID}/view?usp=sharing&resourcekey=0-AbC_d`)).toEqual({
      ok: true,
      url: `${THUMB}&resourcekey=0-AbC_d`,
    });
  });

  it('drops a resource key with unexpected characters', () => {
    expect(imageUrl(`https://drive.google.com/file/d/${FILE_ID}/view?resourcekey=a%22b`)).toEqual({ ok: true, url: THUMB });
  });

  it.each([`https://drive.google.com/drive/u/0/folders/${FILE_ID}`])('rejects the folder link %s', (link) => {
    expect(imageUrl(link)).toEqual({ ok: false, razlog: 'poveznica vodi na mapu, a ne na sliku.' });
  });

  it('rejects a folder link', () => {
    expect(imageUrl(`https://drive.google.com/drive/folders/${FILE_ID}?usp=sharing`)).toEqual({
      ok: false,
      razlog: 'poveznica vodi na mapu, a ne na sliku.',
    });
  });

  it.each(['https://drive.google.com/drive/my-drive', 'https://drive.google.com/open?id=short', 'https://docs.google.com/document/d/'])(
    'rejects %s as not a file link',
    (link) => {
      expect(imageUrl(link)).toEqual({ ok: false, razlog: 'poveznica s Google Diska nije poveznica na datoteku.' });
    },
  );

  it.each(['https://example.com/med.jpg', 'https://i.imgur.com/abc.png', 'https://EXAMPLE.com/Med.JPG'])('keeps %s', (link) => {
    expect(imageUrl(link)).toEqual({ ok: true, url: link });
  });

  it.each(['http://example.com/a.jpg', 'www.example.com/a.jpg', 'https://'])('rejects %s without https', (link) => {
    expect(imageUrl(link)).toEqual({ ok: false, razlog: 'poveznica slike mora počinjati s https://.' });
  });
});

describe('parseCatalogue image links', () => {
  it('stores the thumbnail URL for a Drive share link', () => {
    const { products, errors } = parseCatalogue([HEADER, ['M08', 'Med', 'Med u tubi', '350 g', 5, '', '', `https://drive.google.com/file/d/${FILE_ID}/view`, true, true, '']]);
    expect(errors).toEqual([]);
    expect(products[0]?.slika).toBe(THUMB);
  });

  it('reports a folder link with its row number', () => {
    const { errors } = parseCatalogue([HEADER, ['M08', 'Med', 'Med u tubi', '350 g', 5, '', '', `https://drive.google.com/drive/folders/${FILE_ID}`, true, true, '']]);
    expect(errors).toEqual(['Cjenik, redak 2: poveznica vodi na mapu, a ne na sliku.']);
  });
});

describe('parseCatalogue Upute za korištenje', () => {
  const upute = (cell: unknown): ReturnType<typeof parseCatalogue> =>
    parseCatalogue([HEADER, ['A', 'Med', 'Med', '1', 5, '', cell, '', false, true, '']]);

  it('leaves upute out when the column is absent', () => {
    const { products, errors } = parseCatalogue([
      ['Šifra', 'Kategorija', 'Naziv', 'Pakiranje', 'Cijena', 'Aktivno'],
      ['A', 'Med', 'Med', '1', 5, true],
    ]);
    expect(errors).toEqual([]);
    expect(products[0]).not.toHaveProperty('upute');
  });

  it('leaves upute out when the cell is empty', () => {
    expect(upute('  \n ').products[0]).not.toHaveProperty('upute');
  });

  it('normalises line breaks, trailing spaces and blank runs', () => {
    expect(upute('  Prvi red  \r\nDrugi red \r\r\r\rTreći\n\n\n\nČetvrti  ').products[0]?.upute).toBe(
      'Prvi red\nDrugi red\n\nTreći\n\nČetvrti',
    );
  });

  it('accepts 3000 characters', () => {
    const { products, errors } = upute('u'.repeat(3000));
    expect(errors).toEqual([]);
    expect(products[0]?.upute).toHaveLength(3000);
  });

  it('rejects 3001 characters with the row number', () => {
    const { products, errors } = upute('u'.repeat(3001));
    expect(products).toEqual([]);
    expect(errors).toEqual(['Cjenik, redak 2: upute su preduge (najviše 3000 znakova).']);
  });
});

const SETTINGS_HEAD = ['Ključ', 'Vrijednost', 'Opis'];

describe('parseSettings', () => {
  it('applies defaults when only the required keys are present', () => {
    const { settings, errors } = parseSettings([
      SETTINGS_HEAD,
      ['tip_usluge', 3, ''],
      ['email_obavijesti', 'berta@example.com', ''],
    ]);
    expect(errors).toEqual([]);
    expect(settings).toEqual({
      pouzeceCenti: 100,
      rokDana: 7,
      tipUsluge: 3,
      jedMjeraUsluga: 1,
      maxKolicina: 20,
      narudzbiPoSatu: 20,
      ponudaDnevno: 30,
      emailObavijesti: 'berta@example.com',
      slanjePonuda: true,
    });
  });

  it('reads slanje_ponuda as da/ne text or a checkbox', () => {
    const read = (v: unknown): { on: boolean; errors: string[] } => {
      const { settings, errors } = parseSettings([
        SETTINGS_HEAD,
        ['tip_usluge', 3, ''],
        ['email_obavijesti', 'berta@example.com', ''],
        ['slanje_ponuda', v, ''],
      ]);
      return { on: settings.slanjePonuda, errors };
    };
    expect(read('')).toEqual({ on: true, errors: [] });
    expect(read('da')).toEqual({ on: true, errors: [] });
    expect(read(' NE ')).toEqual({ on: false, errors: [] });
    expect(read(true)).toEqual({ on: true, errors: [] });
    expect(read(false)).toEqual({ on: false, errors: [] });
    expect(read('možda')).toEqual({ on: true, errors: ['Postavke: "slanje_ponuda" mora biti da ili ne.'] });
  });

  it('reads euro values, integers (as numbers or text), ignores unknown keys and allows rok_dana 0', () => {
    const { settings, errors } = parseSettings([
      SETTINGS_HEAD,
      ['dostava', '4,90', ''],
      ['besplatna_dostava_od', 60, ''],
      ['pouzece', 1.5, ''],
      ['rok_dana', 0, ''],
      ['tip_usluge', '2', ''],
      ['jed_mjera_usluga', 1, ''],
      ['max_kolicina', 10, ''],
      ['narudzbi_po_satu', '5', ''],
      ['ponuda_dnevno', '12', ''],
      ['nesto_drugo', 'x', ''],
      ['email_obavijesti', ' berta@example.com ', ''],
    ]);
    expect(errors).toEqual([]);
    expect(settings).toMatchObject({
      pouzeceCenti: 150,
      rokDana: 0,
      tipUsluge: 2,
      maxKolicina: 10,
      narudzbiPoSatu: 5,
      ponudaDnevno: 12,
      emailObavijesti: 'berta@example.com',
    });
  });

  it('ignores the former delivery keys without an error', () => {
    const { settings, errors } = parseSettings([
      SETTINGS_HEAD,
      ['dostava', 'puno', ''],
      ['besplatna_dostava_od', 'x', ''],
      ['tip_usluge', 3, ''],
      ['email_obavijesti', 'berta@example.com', ''],
    ]);
    expect(errors).toEqual([]);
    expect(settings).not.toHaveProperty('dostavaCenti');
    expect(settings).not.toHaveProperty('besplatnaDostavaOdCenti');
  });

  it('reports missing required keys', () => {
    const { errors } = parseSettings([SETTINGS_HEAD]);
    expect(errors).toEqual(['Postavke: nedostaje "tip_usluge".', 'Postavke: nedostaje "email_obavijesti".']);
  });

  it('reports bad values by key', () => {
    const { errors } = parseSettings([
      SETTINGS_HEAD,
      ['pouzece', 'puno', ''],
      ['rok_dana', -1, ''],
      ['max_kolicina', 0, ''],
      ['narudzbi_po_satu', 2.5, ''],
      ['tip_usluge', 1, ''],
      ['email_obavijesti', 'nije-adresa', ''],
    ]);
    expect(errors).toEqual([
      'Postavke: "pouzece" mora biti iznos u eurima.',
      'Postavke: "rok_dana" mora biti cijeli broj od 0.',
      'Postavke: "max_kolicina" mora biti cijeli broj od 1.',
      'Postavke: "narudzbi_po_satu" mora biti cijeli broj od 1.',
      'Postavke: "email_obavijesti" nije ispravna e-adresa.',
    ]);
  });

  it('names a missing header', () => {
    expect(parseSettings([['Ključ'], ['a']]).errors[0]).toContain('"Vrijednost"');
  });
});

const SHIPPING_HEAD = ['Država', 'Cijena dostave', 'Besplatna dostava od', 'Aktivno'];

describe('parseShipping', () => {
  it.each([['hrvatska'], ['HRVATSKA'], ['  Hrvatska ']])('spells %j as Hrvatska', (typed) => {
    const { drzave, errors } = parseShipping([SHIPPING_HEAD, [typed, 5, 50, true]]);
    expect(errors).toEqual([]);
    expect(drzave[0]?.naziv).toBe('Hrvatska');
  });

  it('reads active countries in row order', () => {
    const { drzave, errors } = parseShipping([
      SHIPPING_HEAD,
      ['Hrvatska', 5, 50, true],
      ['Slovenija', '9,50', '80', 'da'],
      ['Njemačka', 15, '', true],
    ]);
    expect(errors).toEqual([]);
    expect(drzave).toEqual([
      { naziv: 'Hrvatska', dostavaCenti: 500, besplatnaDostavaOdCenti: 5000 },
      { naziv: 'Slovenija', dostavaCenti: 950, besplatnaDostavaOdCenti: 8000 },
      { naziv: 'Njemačka', dostavaCenti: 1500, besplatnaDostavaOdCenti: null },
    ]);
  });

  it('finds columns in any order', () => {
    const { drzave, errors } = parseShipping([
      ['Aktivno', 'Besplatna dostava od', 'Država', 'Cijena dostave'],
      [true, 40, 'Austrija', 12],
    ]);
    expect(errors).toEqual([]);
    expect(drzave).toEqual([{ naziv: 'Austrija', dostavaCenti: 1200, besplatnaDostavaOdCenti: 4000 }]);
  });

  it('leaves out inactive rows and skips empty rows', () => {
    const { drzave, errors } = parseShipping([
      SHIPPING_HEAD,
      ['Hrvatska', 5, 50, true],
      ['', '', '', ''],
      ['Slovenija', 9, 80, false],
    ]);
    expect(errors).toEqual([]);
    expect(drzave.map((d) => d.naziv)).toEqual(['Hrvatska']);
  });

  it('reports each bad row with its row number and skips it', () => {
    const { drzave, errors } = parseShipping([
      SHIPPING_HEAD,
      ['Hrvatska', 5, 50, true],
      ['', 5, 50, true],
      ['x'.repeat(51), 5, 50, true],
      ['Slovenija', 'puno', 50, true],
      ['Austrija', 5, 'puno', true],
      ['Italija', 5, 50, 'možda'],
      ['hrvatska', 5, 50, true],
    ]);
    expect(drzave.map((d) => d.naziv)).toEqual(['Hrvatska']);
    expect(errors).toEqual([
      'Dostava, redak 3: nedostaje država.',
      'Dostava, redak 4: naziv države je predug.',
      'Dostava, redak 5: cijena dostave nije ispravna.',
      'Dostava, redak 6: iznos za besplatnu dostavu nije ispravan.',
      'Dostava, redak 7: kvačica mora biti true/false ili da/ne.',
      'Dostava, redak 8: država "hrvatska" se ponavlja.',
    ]);
  });

  it('compares duplicate names case-insensitively in Croatian', () => {
    const { errors } = parseShipping([SHIPPING_HEAD, ['Čile', 5, '', true], ['ČILE', 5, '', true]]);
    expect(errors).toEqual(['Dostava, redak 3: država "ČILE" se ponavlja.']);
  });

  it('reports a tab without an active country', () => {
    expect(parseShipping([SHIPPING_HEAD, ['Hrvatska', 5, 50, false]]).errors).toEqual(['Dostava: nema nijedne aktivne države.']);
    expect(parseShipping([SHIPPING_HEAD]).errors).toEqual(['Dostava: nema nijedne aktivne države.']);
  });

  it('names the missing required headers', () => {
    expect(parseShipping([['Država', 'Besplatna dostava od'], ['Hrvatska', 50]])).toEqual({
      drzave: [],
      errors: ['Dostava: nedostaje stupac "Cijena dostave", "Aktivno".'],
    });
  });
});

describe('textCell', () => {
  it('always prefixes an apostrophe so Sheets keeps the text as typed', () => {
    expect(textCell('=SUM(A1)')).toBe("'=SUM(A1)");
    expect(textCell('+385 91 234 5678')).toBe("'+385 91 234 5678");
    expect(textCell('0911234567')).toBe("'0911234567");
    expect(textCell('(0911234567)')).toBe("'(0911234567)");
    expect(textCell('0001-2026')).toBe("'0001-2026");
    expect(textCell('Ivan')).toBe("'Ivan");
  });

  it('leaves an empty string empty', () => {
    expect(textCell('')).toBe('');
  });
});

describe('orderRow', () => {
  const order: Order = {
    kolicine: { M01: 2, M08: 1 },
    vrstaMeda: 'bagremov',
    ime: 'Lucija Horvat',
    ulica: 'Ilica 10',
    postanskiBroj: '10000',
    mjesto: 'Zagreb',
    drzava: 'Hrvatska',
    telefon: '+385 91 234 5678',
    email: 'lucija@example.com',
    nacinPlacanja: 'pouzece',
    napomena: '=1+1',
  };
  const q = quote(PRODUCTS, SETTINGS, order.kolicine, 'pouzece', 'Hrvatska');
  const when = new Date('2026-12-18T10:00:00Z');
  const base = { broj: 7, vrijeme: when, status: 'Nova', order, quote: q, products: PRODUCTS, kljuc: 'key-1' };
  const headers: string[] = [...ORDER_HEADERS];

  function row(extra: Record<string, unknown> = {}): Record<string, unknown> {
    const values = orderRow(headers, { ...base, ...extra });
    return Object.fromEntries(headers.map((h, i) => [h, values[i]]));
  }

  it('fills every column by header with euro amounts as numbers', () => {
    const r = row();
    expect(r['Broj']).toBe(7);
    expect(r['Vrijeme']).toBe(when);
    expect(r['Status']).toBe("'Nova");
    expect(r['Ime i prezime']).toBe("'Lucija Horvat");
    expect(r['Ulica i kućni broj primatelja']).toBe("'Ilica 10");
    expect(r['Poštanski broj']).toBe("'10000");
    expect(r['Mjesto primatelja']).toBe("'Zagreb");
    expect(r['Država']).toBe("'Hrvatska");
    expect(r['Plaćanje']).toBe("'Pouzeće");
    expect(r['Stavke']).toBe("'2 × Bagremov med 900 g; 1 × Med u tubi 350 g (vrsta: bagremov)");
    expect(r['Proizvodi']).toBe(30.5);
    expect(r['Dostava']).toBe(5);
    expect(r['Pouzeće']).toBe(1);
    expect(r['Ukupno s pouzećem']).toBe(36.5);
    expect(r['Broj ponude']).toBe('');
    expect(r['Pokušaji']).toBe(0);
    expect(r['Slanje kupcu']).toBe('');
    expect(r['Pokušaji slanja']).toBe(0);
    expect(r['Ključ']).toBe("'key-1");
    expect(JSON.parse((r['Podaci'] as string).slice(1))).toEqual(order);
  });

  it('keeps customer text and a numeric key as text', () => {
    const r = row({ kljuc: '0001', order: { ...order, telefon: '0911234567' } });
    expect(r['Telefon primatelja']).toBe("'0911234567");
    expect(r['Napomena']).toBe("'=1+1");
    expect(r['Ključ']).toBe("'0001");
    expect(r['E-adresa']).toBe("'lucija@example.com");
  });

  it('leaves an absent note empty', () => {
    const withoutNote: Order = { ...order };
    delete withoutNote.napomena;
    expect(row({ order: withoutNote })['Napomena']).toBe('');
  });

  it('follows the header order of the sheet and leaves unknown columns empty', () => {
    const values = orderRow(['Ukupno s pouzećem', 'Bilješka', 'Broj'], base);
    expect(values).toEqual([36.5, '', 7]);
  });

  it('writes the payment label for a bank transfer', () => {
    const o: Order = { ...order, nacinPlacanja: 'uplata' };
    const r = Object.fromEntries(
      headers.map((h, i) => [h, orderRow(headers, { ...base, order: o, quote: quote(PRODUCTS, SETTINGS, o.kolicine, 'uplata', 'Hrvatska') })[i]]),
    );
    expect(r['Plaćanje']).toBe("'Uplata");
    expect(r['Pouzeće']).toBe(0);
    expect(r['Ukupno s pouzećem']).toBe('');
  });
});

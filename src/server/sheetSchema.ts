export const TAB_CATALOGUE = 'Cjenik';
export const TAB_SETTINGS = 'Postavke';
export const TAB_ORDERS = 'Narudžbe';

export const CATALOGUE_HEADERS = {
  sifra: 'Šifra',
  kategorija: 'Kategorija',
  naziv: 'Naziv',
  pakiranje: 'Pakiranje',
  cijena: 'Cijena',
  opis: 'Opis',
  slika: 'Slika',
  trebaVrstu: 'Treba vrstu',
  aktivno: 'Aktivno',
  jedMjera: 'Solo jed. mjera',
} as const;

export const CATALOGUE_REQUIRED: readonly string[] = [
  CATALOGUE_HEADERS.sifra,
  CATALOGUE_HEADERS.kategorija,
  CATALOGUE_HEADERS.naziv,
  CATALOGUE_HEADERS.pakiranje,
  CATALOGUE_HEADERS.cijena,
  CATALOGUE_HEADERS.aktivno,
];

export const SETTINGS_HEADERS = { kljuc: 'Ključ', vrijednost: 'Vrijednost', opis: 'Opis' } as const;

export const ORDER_HEADERS = [
  'Broj',
  'Vrijeme',
  'Status',
  'Ime i prezime',
  'Adresa',
  'Telefon',
  'E-adresa',
  'Plaćanje',
  'Stavke',
  'Proizvodi',
  'Dostava',
  'Pouzeće',
  'Ukupno',
  'Napomena',
  'Broj ponude',
  'PDF',
  'Greška',
  'Pokušaji',
  'ID ponude',
  'Ključ',
  'Podaci',
  'Slanje kupcu',
  'Pokušaji slanja',
] as const;

export const STATUS = {
  nova: 'Nova',
  ponudaIzradena: 'Ponuda izrađena',
  ponudaPoslana: 'Ponuda poslana',
  cekaPonovniPokusaj: 'Čeka ponovni pokušaj',
  zadrzano: 'Zadržano',
  greska: 'Greška',
  provjeriUSolu: 'Provjeri u Solu',
} as const;

export const SLANJE = { ceka: 'Čeka', poslano: 'Poslano', nijePoslano: 'Nije poslano' } as const;

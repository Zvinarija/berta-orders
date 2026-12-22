import { CATALOGUE_HEADERS, SETTINGS_HEADERS, SHIPPING_HEADERS } from './sheetSchema';

export const CJENIK_HEADERS: string[] = Object.values(CATALOGUE_HEADERS);
export const POSTAVKE_HEADERS: string[] = Object.values(SETTINGS_HEADERS);
export const DOSTAVA_HEADERS: string[] = Object.values(SHIPPING_HEADERS);

const MED = 'Čisti med';
const IMUNO = 'Imuno & mixevi';
const OSTALO = 'Ostali pčelinji proizvodi';
const POSEBNO = 'Posebna ponuda';

// [šifra, kategorija, naziv, pakiranje, cijena u eurima, opis, treba vrstu, upute]
const PRODUCTS: Array<[string, string, string, string, number, string, boolean, string?]> = [
  ['M01', MED, 'Bagremov med', '900 g', 12.5, '', false],
  ['M02', MED, 'Cvjetni med', '900 g', 9.5, '', false],
  ['M03', MED, 'Šumski med', '900 g', 13.5, '', false],
  ['M04', MED, 'Lipov med', '900 g', 10, '', false],
  ['M05', MED, 'Kestenov med', '900 g', 13.5, '', false],
  ['M06', MED, 'Livadni med', '900 g', 11, '', false],
  ['M07', MED, 'Med od repice', '900 g', 9.5, '', false],
  ['M08', MED, 'Med u tubi', '350 g', 5.5, '', true],
  ['X01', IMUNO, 'Imunobomba', '265 g', 9.5, '', false, 'Primjer: Odrasli 1 žličica ujutro natašte, djeca od 3 godine pola žličice.\nNe zagrijavati iznad 40 °C.\n\nČuvati na suhom i tamnom mjestu.'],
  ['X02', IMUNO, 'Imunobomba', '450 g', 15, '', false],
  ['X03', IMUNO, 'Imunobomba', '900 g', 25.5, '', false],
  ['X04', IMUNO, 'Đumbirko', '265 g', 8, '', false],
  ['X05', IMUNO, 'Đumbirko', '450 g', 11, '', false],
  ['X06', IMUNO, 'Kremasti med s aronijom', '265 g', 8, '', false],
  ['X07', IMUNO, 'Kremasti med s aronijom', '450 g', 11, '', false],
  ['X08', IMUNO, 'Čoko legendica', '265 g', 8, '', false],
  ['X09', IMUNO, 'Čoko legendica', '450 g', 11, '', false],
  ['P01', OSTALO, 'Pelud', '200 g', 6, '', false],
  ['P02', OSTALO, 'Perga', '25 g', 25, '', false],
  ['P03', OSTALO, 'Perga', '80 g', 75, '', false],
  ['P04', OSTALO, 'Matična mliječ', '10 g', 21.5, '', false, 'Primjer: Pola žličice ispod jezika ujutro natašte.\n\nČuvati u hladnjaku.'],
  ['P05', OSTALO, 'Propolis kapi', '10 ml', 4.5, '', false, 'Primjer: 10–15 kapi na žličicu meda ili u malo vode, dva puta dnevno.\nNije za djecu mlađu od 3 godine.'],
  ['P06', OSTALO, 'Propolis kapi', '20 ml', 6.5, '', false],
  ['P07', OSTALO, 'Propolis u spreju', '20 ml', 7.5, '', false],
  ['S01', POSEBNO, 'Bagrem u saću', '900 g', 18.5, '', false],
  ['S02', POSEBNO, 'Megaimunobomba', '2700 g', 64, 'tri staklenke Imunobombe od 900 g', false],
];

// Rows follow CJENIK_HEADERS.
export function seedCatalogueRows(): unknown[][] {
  return PRODUCTS.map(([sifra, kategorija, naziv, pakiranje, cijena, opis, trebaVrstu, upute]) => [
    sifra,
    kategorija,
    naziv,
    pakiranje,
    cijena,
    opis,
    upute ?? '',
    '',
    trebaVrstu,
    true,
    2,
  ]);
}

// Rows follow DOSTAVA_HEADERS: država, cijena dostave, besplatna dostava od, aktivno.
export function defaultShippingRows(): unknown[][] {
  return [['Hrvatska', 5, 50, true]];
}

// Rows follow POSTAVKE_HEADERS: key, value, description. Empty values are the ones the owner must fill in
// (tip_usluge, email_obavijesti) or that fall back to a built-in default (ponuda_dnevno).
export function defaultSettingsRows(): unknown[][] {
  return [
    ['pouzece', 1, 'Naknada za plaćanje pouzećem u eurima'],
    ['rok_dana', 7, 'Rok valjanosti ponude u danima'],
    ['slanje_ponuda', 'da', 'Šalje li skripta ponudu kupcu e-poštom (da/ne)'],
    ['tip_usluge', '', 'ID tipa usluge iz Sola (Usluge › Tipovi usluga)'],
    ['jed_mjera_usluga', 1, 'ID jedinice mjere u Solu za dostavu i pouzeće'],
    ['max_kolicina', 20, 'Najveća količina jednog proizvoda u narudžbi'],
    ['narudzbi_po_satu', 20, 'Najviše narudžbi na sat; ostale dobiju status Zadržano'],
    ['ponuda_dnevno', '', 'Najviše ponuda na dan; prazno znači 30'],
    ['email_obavijesti', '', 'E-adresa na koju stižu obavijesti o greškama'],
  ];
}

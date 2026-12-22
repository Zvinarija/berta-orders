import type { Product, Settings } from '../src/shared/catalogue';

function p(
  sifra: string,
  kategorija: string,
  naziv: string,
  pakiranje: string,
  cijenaCenti: number,
  extra: Partial<Product> = {},
): Product {
  return { sifra, kategorija, naziv, pakiranje, cijenaCenti, trebaVrstu: false, aktivno: true, jedMjera: 2, ...extra };
}

const MED = 'Čisti med';
const IMUNO = 'Imuno & mixevi';
const OSTALO = 'Ostali pčelinji proizvodi';
const POSEBNO = 'Posebna ponuda';

export const PRODUCTS: Product[] = [
  p('M01', MED, 'Bagremov med', '900 g', 1250),
  p('M02', MED, 'Cvjetni med', '900 g', 950),
  p('M03', MED, 'Šumski med', '900 g', 1350),
  p('M04', MED, 'Lipov med', '900 g', 1000),
  p('M05', MED, 'Kestenov med', '900 g', 1350),
  p('M06', MED, 'Livadni med', '900 g', 1100),
  p('M07', MED, 'Med od repice', '900 g', 950),
  p('M08', MED, 'Med u tubi', '350 g', 550, { trebaVrstu: true }),
  p('X01', IMUNO, 'Imunobomba', '265 g', 950, {
    upute: 'Primjer: Odrasli 1 žličica ujutro natašte, djeca od 3 godine pola žličice.\nNe zagrijavati iznad 40 °C.\n\nČuvati na suhom i tamnom mjestu.',
  }),
  p('X02', IMUNO, 'Imunobomba', '450 g', 1500),
  p('X03', IMUNO, 'Imunobomba', '900 g', 2550),
  p('X04', IMUNO, 'Đumbirko', '265 g', 800),
  p('X05', IMUNO, 'Đumbirko', '450 g', 1100),
  p('X06', IMUNO, 'Kremasti med s aronijom', '265 g', 800),
  p('X07', IMUNO, 'Kremasti med s aronijom', '450 g', 1100),
  p('X08', IMUNO, 'Čoko legendica', '265 g', 800),
  p('X09', IMUNO, 'Čoko legendica', '450 g', 1100),
  p('P01', OSTALO, 'Pelud', '200 g', 600),
  p('P02', OSTALO, 'Perga', '25 g', 2500),
  p('P03', OSTALO, 'Perga', '80 g', 7500),
  p('P04', OSTALO, 'Matična mliječ', '10 g', 2150, {
    upute: 'Primjer: Pola žličice ispod jezika ujutro natašte.\n\nČuvati u hladnjaku.',
  }),
  p('P05', OSTALO, 'Propolis kapi', '10 ml', 450, {
    upute: 'Primjer: 10–15 kapi na žličicu meda ili u malo vode, dva puta dnevno.\nNije za djecu mlađu od 3 godine.',
  }),
  p('P06', OSTALO, 'Propolis kapi', '20 ml', 650),
  p('P07', OSTALO, 'Propolis u spreju', '20 ml', 750),
  p('S01', POSEBNO, 'Bagrem u saću', '900 g', 1850),
  p('S02', POSEBNO, 'Megaimunobomba', '2700 g', 6400, { opis: 'tri staklenke Imunobombe od 900 g' }),
];

export const SETTINGS: Settings = {
  drzave: [{ naziv: 'Hrvatska', dostavaCenti: 500, besplatnaDostavaOdCenti: 5000 }],
  pouzeceCenti: 100,
  rokDana: 7,
  tipUsluge: 1,
  jedMjeraUsluga: 1,
  maxKolicina: 20,
};

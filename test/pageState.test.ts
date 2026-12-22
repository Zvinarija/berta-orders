import { describe, expect, it } from 'vitest';
import { quote } from '../src/shared/pricing';
import {
  createState,
  makeKey,
  needsVrsta,
  orderInput,
  parseQuantity,
  pluralProizvoda,
  quantityOf,
  quoteFor,
  resetState,
  setCountry,
  setField,
  setPayment,
  setQuantity,
  step,
  toProducts,
  toSettings,
} from '../src/page/state';
import { buildPageData } from '../src/server/pageData';
import { PRODUCTS, SETTINGS } from './fixtures';

const MAX = SETTINGS.maxKolicina;
const data = buildPageData(PRODUCTS, SETTINGS, 't');
const products = toProducts(data.proizvodi);
const settings = toSettings(data.postavke);
const fresh = () => createState('k'.repeat(32), 'Hrvatska');

describe('quantities', () => {
  it('steps up and down', () => {
    let s = step(fresh(), 'M01', 1, MAX);
    s = step(s, 'M01', 1, MAX);
    expect(quantityOf(s, 'M01')).toBe(2);
    s = step(s, 'M01', -1, MAX);
    expect(quantityOf(s, 'M01')).toBe(1);
  });

  it('does not go below 0 and drops the key at 0', () => {
    const s = step(step(fresh(), 'M01', 1, MAX), 'M01', -5, MAX);
    expect(quantityOf(s, 'M01')).toBe(0);
    expect(s.kolicine).toEqual({});
    expect(step(fresh(), 'M01', -1, MAX).kolicine).toEqual({});
  });

  it('does not go above the maximum', () => {
    const s = setQuantity(fresh(), 'M01', MAX, MAX);
    expect(quantityOf(step(s, 'M01', 1, MAX), 'M01')).toBe(MAX);
    expect(quantityOf(setQuantity(fresh(), 'M01', 500, MAX), 'M01')).toBe(MAX);
  });

  it('does not change the previous state', () => {
    const before = fresh();
    step(before, 'M01', 1, MAX);
    expect(before.kolicine).toEqual({});
  });

  it('reads typed text as a count and anything invalid as 0', () => {
    expect(parseQuantity('3', MAX)).toBe(3);
    expect(parseQuantity(' 4 ', MAX)).toBe(4);
    expect(parseQuantity('0', MAX)).toBe(0);
    expect(parseQuantity('99', MAX)).toBe(MAX);
    for (const text of ['', 'abc', '-3', '3.5', '1e2', '2x', '+2']) expect(parseQuantity(text, MAX)).toBe(0);
  });
});

describe('Vrsta meda field', () => {
  it('is needed only while Med u tubi is above 0', () => {
    expect(needsVrsta(fresh(), products)).toBe(false);
    const tube = step(fresh(), 'M08', 1, MAX);
    expect(needsVrsta(tube, products)).toBe(true);
    expect(needsVrsta(step(tube, 'M08', -1, MAX), products)).toBe(false);
    expect(needsVrsta(step(fresh(), 'M01', 1, MAX), products)).toBe(false);
  });

  it('goes into the order input only when needed', () => {
    const typed = setField(step(fresh(), 'M01', 1, MAX), 'vrstaMeda', 'bagremov');
    expect(orderInput(typed, products)).not.toHaveProperty('vrstaMeda');
    expect(orderInput(step(typed, 'M08', 1, MAX), products)).toHaveProperty('vrstaMeda', 'bagremov');
  });
});

describe('country', () => {
  it('is set by createState and included in the order input', () => {
    const s = createState('k', 'Slovenija');
    expect(s.polja.drzava).toBe('Slovenija');
    expect(orderInput(s, products)).toHaveProperty('drzava', 'Slovenija');
  });

  it('drops cash on delivery when going abroad', () => {
    const s = setCountry(setPayment(fresh(), 'pouzece'), 'Slovenija');
    expect(s.polja.drzava).toBe('Slovenija');
    expect(s.nacinPlacanja).toBeNull();
  });

  it('keeps bank transfer when going abroad', () => {
    expect(setCountry(setPayment(fresh(), 'uplata'), 'Slovenija').nacinPlacanja).toBe('uplata');
  });

  it('keeps cash on delivery while staying in Hrvatska', () => {
    expect(setCountry(setPayment(fresh(), 'pouzece'), 'Hrvatska').nacinPlacanja).toBe('pouzece');
  });
});

describe('quote', () => {
  it('matches the shared quote after changes', () => {
    let s = step(step(fresh(), 'M01', 2, MAX), 'X03', 1, MAX);
    expect(quoteFor(s, products, settings)).toEqual(quote(products, settings, { M01: 2, X03: 1 }, null, 'Hrvatska'));
    s = setPayment(s, 'pouzece');
    expect(quoteFor(s, products, settings)).toEqual(quote(products, settings, { M01: 2, X03: 1 }, 'pouzece', 'Hrvatska'));
    expect(quoteFor(s, products, settings).pouzeceCenti).toBe(SETTINGS.pouzeceCenti);
  });
});

describe('keys and reset', () => {
  it('makes a 32 character hex key', () => {
    const key = makeKey((bytes) => {
      bytes.forEach((_, i) => {
        bytes[i] = i * 17;
      });
    });
    expect(key).toMatch(/^[0-9a-f]{32}$/);
  });

  it('reset clears everything and uses a new key each time', () => {
    let n = 0;
    const newKey = () => `key${String(++n)}`;
    const first = resetState(newKey, 'Hrvatska');
    expect(first).toEqual({ ...fresh(), kljuc: 'key1' });
    expect(resetState(newKey, 'Hrvatska').kljuc).toBe('key2');
  });
});

describe('pluralProizvoda', () => {
  it.each([
    [0, '0 proizvoda'],
    [1, '1 proizvod'],
    [2, '2 proizvoda'],
    [4, '4 proizvoda'],
    [5, '5 proizvoda'],
    [11, '11 proizvoda'],
    [14, '14 proizvoda'],
    [21, '21 proizvod'],
    [22, '22 proizvoda'],
    [25, '25 proizvoda'],
    [101, '101 proizvod'],
  ])('%i -> %s', (n, expected) => {
    expect(pluralProizvoda(n)).toBe(expected);
  });
});

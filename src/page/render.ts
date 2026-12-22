import { HRVATSKA } from '../shared/catalogue';
import type { NacinPlacanja, Product, Settings } from '../shared/catalogue';
import { formatEur } from '../shared/money';
import type { Quote } from '../shared/pricing';
import type { FieldError } from '../shared/validation';
import type { PublicProduct } from '../server/pageData';
import { pluralProizvoda, quantityOf, quoteFor } from './state';
import type { FieldKey, FormState } from './state';

export interface Handlers {
  onStep(sifra: string, delta: number): void;
  onQuantityText(sifra: string, text: string, final: boolean): void;
  onField(key: FieldKey, value: string): void;
  onCountry(drzava: string): void;
  onPayment(nacin: NacinPlacanja): void;
  onSubmit(): void;
  onNewOrder(): void;
}

export interface Confirmation {
  broj: number;
  ukupnoCenti: number;
  email: string;
  poslano?: boolean;
}

export interface View {
  sync(state: FormState, force: boolean): void;
  writeFields(state: FormState): void;
  showErrors(errors: FieldError[]): void;
  setSending(sending: boolean): void;
  setServerMessage(text: string | null): void;
  honeypot(): string;
  showConfirmation(done: Confirmation): void;
  showForm(): void;
  focusServerMessage(): void;
}

type Attrs = Record<string, string | boolean | undefined>;

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Attrs = {},
  ...kids: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) {
    if (value === undefined || value === false) continue;
    node.setAttribute(name, value === true ? '' : value);
  }
  node.append(...kids);
  return node;
}

function svg(path: string, size: number, stroke: string, width: string, viewBox: string): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const root = document.createElementNS(ns, 'svg');
  root.setAttribute('viewBox', viewBox);
  root.setAttribute('width', String(size));
  root.setAttribute('height', String(size));
  root.setAttribute('fill', 'none');
  root.setAttribute('stroke', stroke);
  root.setAttribute('stroke-width', width);
  root.setAttribute('stroke-linecap', 'round');
  root.setAttribute('stroke-linejoin', 'round');
  root.setAttribute('aria-hidden', 'true');
  const shape = document.createElementNS(ns, 'path');
  shape.setAttribute('d', path);
  root.append(shape);
  return root;
}

const CHEVRON_UP = 'M7 17l7-7 7 7';
const CHEVRON_DOWN = 'M7 11l7 7 7-7';

const NOT_ABROAD = 'Pouzeće je moguće samo za dostavu u Hrvatskoj.';

const GENERIC_UNAVAILABLE = 'Narudžbe trenutno nisu dostupne. Pišite nam na WhatsApp ili Messenger.';

export function renderUnavailable(root: HTMLElement): void {
  root.replaceChildren(
    el('div', { class: 'wrap' }, el('div', { class: 'srv unavailable', role: 'alert' }, el('p', {}, GENERIC_UNAVAILABLE))),
  );
}

interface SummaryView {
  root: HTMLElement;
  update(q: Quote): void;
}

function createSummary(live: boolean): SummaryView {
  const body = el('div');
  const total = el('span', live ? { 'aria-live': 'polite' } : {});
  const hint = el('p', { class: 'hint', hidden: true });
  const root = el('div', { class: 'sum' }, body, el('div', { class: 'l tot' }, el('span', {}, 'Ukupno'), total), hint);
  const line = (label: string, amount: number, cls = ''): HTMLElement =>
    el('div', { class: `l ${cls}`.trim() }, el('span', {}, label), el('span', {}, formatEur(amount)));
  return {
    root,
    update(q) {
      if (q.stavke.length === 0) {
        body.replaceChildren(el('p', { class: 'none' }, 'Još nema odabranih proizvoda.'));
      } else {
        const rows: HTMLElement[] = q.stavke.map((s) => line(`${String(s.kolicina)} × ${s.opis}`, s.iznosCenti, 'it'));
        rows.push(el('div', { class: 'rule' }));
        rows.push(line('Proizvodi', q.proizvodiCenti));
        rows.push(line(q.besplatnaDostava ? 'Dostava besplatna' : 'Dostava', q.dostavaCenti));
        if (q.pouzeceCenti > 0) rows.push(line('Pouzeće', q.pouzeceCenti));
        body.replaceChildren(...rows);
      }
      const text = formatEur(q.ukupnoCenti);
      if (total.textContent !== text) total.textContent = text;
      const showHint = q.stavke.length > 0 && q.doBesplatneCenti > 0;
      hint.hidden = !showHint;
      hint.textContent = showHint ? `Još ${formatEur(q.doBesplatneCenti)} do besplatne dostave` : '';
    },
  };
}

interface RowRefs {
  product: PublicProduct;
  row: HTMLElement;
  sub: HTMLElement | null;
  vrsta: HTMLInputElement | null;
  minus: HTMLButtonElement;
  plus: HTMLButtonElement;
  count: HTMLInputElement;
}

interface FieldSpec {
  key: Exclude<FieldKey, 'vrstaMeda' | 'napomena'>;
  label: string;
  type: 'text' | 'email' | 'tel';
  autocomplete: string;
  inputmode?: string;
  help?: string;
}

const FIELDS: FieldSpec[] = [
  { key: 'ime', label: 'Ime i prezime', type: 'text', autocomplete: 'name' },
  { key: 'ulica', label: 'Ulica i kućni broj', type: 'text', autocomplete: 'street-address' },
  { key: 'postanskiBroj', label: 'Poštanski broj', type: 'text', autocomplete: 'postal-code', inputmode: 'numeric' },
  { key: 'mjesto', label: 'Mjesto', type: 'text', autocomplete: 'address-level2' },
  { key: 'telefon', label: 'Telefon', type: 'tel', autocomplete: 'tel' },
  { key: 'email', label: 'E-adresa', type: 'email', autocomplete: 'email', help: 'Na ovu adresu šaljemo ponudu.' },
];

interface ErrorTarget {
  set(message: string | null): void;
  focusTarget(): HTMLElement | null;
}

function setControlError(
  wrap: HTMLElement,
  describedBy: HTMLElement,
  invalidOn: HTMLElement | null,
  errorId: string,
  helpId: string | null,
  message: string | null,
): void {
  let error = wrap.querySelector<HTMLElement>(`#${errorId}`);
  if (message === null) {
    error?.remove();
    wrap.classList.remove('bad');
    invalidOn?.removeAttribute('aria-invalid');
    if (helpId) describedBy.setAttribute('aria-describedby', helpId);
    else describedBy.removeAttribute('aria-describedby');
    return;
  }
  if (!error) {
    error = el('p', { class: 'err', id: errorId });
    wrap.append(error);
  }
  error.textContent = message;
  wrap.classList.add('bad');
  invalidOn?.setAttribute('aria-invalid', 'true');
  describedBy.setAttribute('aria-describedby', helpId ? `${helpId} ${errorId}` : errorId);
}

const PAYMENT: { value: NacinPlacanja; title: string }[] = [
  { value: 'uplata', title: 'Uplata na račun' },
  { value: 'pouzece', title: 'Pouzeće' },
];

export function createView(
  root: HTMLElement,
  head: HTMLElement,
  pub: PublicProduct[],
  products: Product[],
  settings: Settings,
  handlers: Handlers,
): View {
  const rows = new Map<string, RowRefs>();
  const active = new Map<string, string[]>();
  const targets = new Map<string, ErrorTarget>();
  let sending = false;
  let hasItems = false;
  let barLabelTotal = '';

  const stavkeBox = el('div', { class: 'srv', id: 'stavke-err', role: 'alert', tabindex: '-1', hidden: true });
  const formError = el('p', { class: 'formerr', role: 'alert', hidden: true }, 'Provjerite označena polja.');
  const serverBox = el('div', { class: 'srv', role: 'alert', tabindex: '-1', hidden: true });

  function clearError(key: string): void {
    if (!active.delete(key)) return;
    if (key === 'stavke') {
      stavkeBox.hidden = true;
      stavkeBox.replaceChildren();
    } else {
      targets.get(key)?.set(null);
    }
    formError.hidden = active.size === 0;
  }

  function productsSection(): HTMLElement {
    const section = el('div');
    const groups = new Map<string, PublicProduct[]>();
    for (const p of pub) {
      const list = groups.get(p.kategorija);
      if (list) list.push(p);
      else groups.set(p.kategorija, [p]);
    }
    for (const [category, list] of groups) {
      section.append(el('h2', { class: 'cat' }, category));
      for (const p of list) section.append(...buildRow(p));
    }
    return section;
  }

  function photo(slika: string | undefined): HTMLElement {
    const box = el('div', { class: 'ph', 'aria-hidden': 'true' });
    const none = (): void => {
      box.className = 'ph none';
      box.replaceChildren();
    };
    if (!slika) {
      none();
      return box;
    }
    const img = el('img', { src: slika, alt: '', loading: 'lazy', width: '56', height: '56' });
    img.addEventListener('error', none);
    box.append(img);
    return box;
  }

  const infoIds = new Set<string>();

  function infoId(sifra: string): string {
    const base = `info-${sifra.replace(/[^A-Za-z0-9_-]/g, '_')}`;
    let id = base;
    for (let n = 2; infoIds.has(id); n++) id = `${base}-${String(n)}`;
    infoIds.add(id);
    return id;
  }

  function buildRow(p: PublicProduct): HTMLElement[] {
    const label = `${p.naziv} ${p.pakiranje}`;
    const detail = `${p.pakiranje} · ${formatEur(p.cijenaCenti)}${p.opis ? ` · ${p.opis}` : ''}`;
    const minus = el('button', { class: 'sb', type: 'button', 'aria-label': `Smanji: ${label}`, disabled: true }, '−');
    const plus = el('button', { class: 'sb plus', type: 'button', 'aria-label': `Povećaj: ${label}` }, '+');
    const count = el('input', {
      class: 'cnt zero',
      type: 'text',
      inputmode: 'numeric',
      pattern: '[0-9]*',
      autocomplete: 'off',
      'aria-label': `Količina: ${label}`,
      value: '0',
    });
    const name = el('div', { class: 'nm' }, el('b', {}, p.naziv), el('span', {}, detail));
    let info: HTMLElement | null = null;
    if (p.upute) {
      const id = infoId(p.sifra);
      const toggle = el(
        'button',
        { class: 'utog', type: 'button', 'aria-expanded': 'false', 'aria-controls': id, 'aria-label': `Upute za korištenje: ${label}` },
        'Upute za korištenje',
      );
      info = el('div', { class: 'info', id, hidden: true }, el('div', {}, p.upute));
      const panel = info;
      toggle.addEventListener('click', () => {
        const open = panel.hidden;
        panel.hidden = !open;
        toggle.setAttribute('aria-expanded', String(open));
      });
      name.append(toggle);
    }
    const row = el('div', { class: 'row' }, photo(p.slika), name, el('div', { class: 'st' }, minus, count, plus));
    minus.addEventListener('click', () => {
      clearError('stavke');
      handlers.onStep(p.sifra, -1);
    });
    plus.addEventListener('click', () => {
      clearError('stavke');
      handlers.onStep(p.sifra, 1);
    });
    count.addEventListener('focus', () => {
      count.select();
    });
    count.addEventListener('input', () => {
      clearError('stavke');
      handlers.onQuantityText(p.sifra, count.value, false);
    });
    count.addEventListener('blur', () => {
      handlers.onQuantityText(p.sifra, count.value, true);
    });
    count.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        count.blur();
      }
    });

    let sub: HTMLElement | null = null;
    let vrsta: HTMLInputElement | null = null;
    if (p.trebaVrstu) {
      const id = `vrsta-${p.sifra}`;
      vrsta = el('input', { id, type: 'text', autocomplete: 'off' });
      sub = el('div', { class: 'sub', hidden: true }, el('label', { for: id }, 'Vrsta meda (npr. bagremov, cvjetni)'), vrsta);
      const input = vrsta;
      const onVrsta = (): void => {
        clearError('vrstaMeda');
        for (const other of rows.values()) if (other.vrsta && other.vrsta !== input) other.vrsta.value = input.value;
        handlers.onField('vrstaMeda', input.value);
      };
      input.addEventListener('input', onVrsta);
      input.addEventListener('change', onVrsta);
    }
    rows.set(p.sifra, { product: p, row, sub, vrsta, minus, plus, count });
    const out: HTMLElement[] = [row];
    if (sub) out.push(sub);
    if (info) out.push(info);
    return out;
  }

  function visibleVrsta(): RowRefs | null {
    for (const r of rows.values()) if (r.sub && !r.sub.hidden) return r;
    return null;
  }

  targets.set('vrstaMeda', {
    set(message) {
      const r = visibleVrsta();
      const target = r ?? [...rows.values()].find((x) => x.sub);
      if (!target?.sub || !target.vrsta) return;
      setControlError(target.sub, target.vrsta, target.vrsta, 'vrsta-err', null, message);
    },
    focusTarget: () => visibleVrsta()?.vrsta ?? null,
  });

  const fieldInputs = new Map<FieldKey, HTMLInputElement | HTMLTextAreaElement>();

  function textField(spec: FieldSpec): HTMLElement {
    const id = `f-${spec.key}`;
    const helpId = spec.help ? `${id}-h` : null;
    const input = el('input', { id, type: spec.type, autocomplete: spec.autocomplete, inputmode: spec.inputmode });
    const wrap = el('div', { class: 'fld' }, el('label', { for: id }, spec.label), input);
    if (spec.help && helpId) {
      wrap.append(el('p', { class: 'help', id: helpId }, spec.help));
      input.setAttribute('aria-describedby', helpId);
    }
    const onInput = (): void => {
      clearError(spec.key);
      handlers.onField(spec.key, input.value);
    };
    input.addEventListener('input', onInput);
    input.addEventListener('change', onInput);
    fieldInputs.set(spec.key, input);
    targets.set(spec.key, {
      set: (message) => {
        setControlError(wrap, input, input, `${id}-e`, helpId, message);
      },
      focusTarget: () => input,
    });
    return wrap;
  }

  let drzavaSelect: HTMLSelectElement | null = null;

  function countryField(): HTMLElement {
    const id = 'f-drzava';
    const select = el(
      'select',
      { id, autocomplete: 'country-name' },
      ...settings.drzave.map((d) => el('option', { value: d.naziv }, d.naziv)),
    );
    const wrap = el('div', { class: 'fld' }, el('label', { for: id }, 'Država'), select);
    select.addEventListener('change', () => {
      clearError('drzava');
      clearError('nacinPlacanja');
      clearError('postanskiBroj');
      handlers.onCountry(select.value);
    });
    drzavaSelect = select;
    targets.set('drzava', {
      set: (message) => {
        setControlError(wrap, select, select, `${id}-e`, null, message);
      },
      focusTarget: () => select,
    });
    return wrap;
  }

  function noteField(): HTMLElement {
    const id = 'f-napomena';
    const area = el('textarea', { id, rows: '3', autocomplete: 'off' });
    const wrap = el('div', { class: 'fld' }, el('label', { for: id }, 'Napomena (nije obavezno)'), area);
    const onInput = (): void => {
      clearError('napomena');
      handlers.onField('napomena', area.value);
    };
    area.addEventListener('input', onInput);
    area.addEventListener('change', onInput);
    fieldInputs.set('napomena', area);
    targets.set('napomena', {
      set: (message) => {
        setControlError(wrap, area, area, `${id}-e`, null, message);
      },
      focusTarget: () => area,
    });
    return wrap;
  }

  const pouzeceText =
    settings.pouzeceCenti > 0 ? `Plaćate dostavljaču, +${formatEur(settings.pouzeceCenti)}.` : 'Plaćate dostavljaču.';
  const radios = new Map<NacinPlacanja, HTMLInputElement>();
  let pouzeceNote: HTMLElement | null = null;

  function paymentField(): HTMLElement {
    const legend = el('legend', {}, 'Način plaćanja');
    const set = el('fieldset', { class: 'fld' }, legend);
    for (const option of PAYMENT) {
      const input = el('input', { type: 'radio', name: 'nacinPlacanja', value: option.value });
      const small = option.value === 'uplata' ? 'Barkod za plaćanje je na ponudi.' : pouzeceText;
      const note = el('small', {}, small);
      if (option.value === 'pouzece') pouzeceNote = note;
      const card = el('label', { class: 'pay' }, input, el('span', {}, el('b', {}, option.title), note));
      input.addEventListener('change', () => {
        clearError('nacinPlacanja');
        handlers.onPayment(option.value);
      });
      input.addEventListener('focus', () => {
        let visible = true;
        try {
          visible = input.matches(':focus-visible');
        } catch {
          // No :focus-visible support: treat every focus as keyboard focus.
        }
        card.classList.toggle('focus', visible);
      });
      input.addEventListener('blur', () => {
        card.classList.remove('focus');
      });
      radios.set(option.value, input);
      set.append(card);
    }
    targets.set('nacinPlacanja', {
      set: (message) => {
        setControlError(set, set, null, 'f-nacinPlacanja-e', null, message);
      },
      focusTarget: () => radios.get('uplata') ?? null,
    });
    return set;
  }

  const hpInput = el('input', {
    id: 'f-web',
    type: 'text',
    name: 'web',
    tabindex: '-1',
    autocomplete: 'off',
    'aria-hidden': 'true',
  });
  const honeypot = el('div', { class: 'hp', 'aria-hidden': 'true' }, el('label', { for: 'f-web' }, 'Web stranica'), hpInput);

  const inlineSummary = createSummary(true);
  const sheetSummary = createSummary(false);
  const sendButton = el('button', { class: 'btn', type: 'submit', disabled: true }, 'Pošalji narudžbu');

  const fields = FIELDS.map(textField);
  fields.splice(FIELDS.findIndex((f) => f.key === 'mjesto') + 1, 0, countryField());
  const g2 = el('div', { class: 'g2' }, ...fields);
  const main = el(
    'div',
    { class: 'main' },
    stavkeBox,
    productsSection(),
    el('h2', { class: 'cat sec-h' }, 'Dostava i plaćanje'),
    g2,
    paymentField(),
    noteField(),
    honeypot,
  );
  targets.set('stavke', { set: () => undefined, focusTarget: () => stavkeBox });
  const side = el(
    'aside',
    { class: 'side' },
    inlineSummary.root,
    formError,
    serverBox,
    sendButton,
    el('p', { class: 'fine' }, 'Slanjem narudžbe ništa ne plaćate: prvo stiže ponuda.'),
  );
  const lock = el('fieldset', { class: 'lock' }, el('div', { class: 'cols' }, main, side));
  const form = el('form', { novalidate: true }, lock);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    handlers.onSubmit();
  });
  const formWrap = el(
    'div',
    { class: 'wrap' },
    el('p', { class: 'intro' }, 'Odaberite proizvode i količine. Ukupni iznos vidite odmah, a ponudu s podacima za plaćanje šaljemo vam e-poštom.'),
    form,
    el('div', { class: 'foot' }, 'Pitanja? Pišite nam na WhatsApp ili Messenger.'),
  );
  const done = el('div', { class: 'done', hidden: true });
  root.replaceChildren(formWrap, done);

  // Bottom bar and sheet (phone only; CSS hides both from 900 px).
  const barTotal = el('span', { class: 'bt' });
  const barCount = el('span', { class: 'bc' });
  const chevron = el('span', { 'aria-hidden': 'true' });
  const bar = el(
    'button',
    { class: 'bar', type: 'button', 'aria-expanded': 'false', 'aria-controls': 'sheet' },
    el('span', {}, barTotal, barCount),
    chevron,
  );
  const closeButton = el('button', { class: 'tbtn', type: 'button' }, 'Zatvori');
  const scrim = el('div', { class: 'scrim' });
  const sheet = el(
    'div',
    { class: 'sheet', id: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Sažetak narudžbe' },
    el('div', { class: 'grab' }),
    el('div', { class: 'body' }, closeButton, sheetSummary.root),
  );
  const sheetWrap = el('div', { hidden: true }, scrim, sheet);
  document.body.append(sheetWrap, bar);

  let open = false;

  function updateBar(count: number, total: string): void {
    barTotal.textContent = `Ukupno ${total}`;
    const countText = count > 0 ? pluralProizvoda(count) : 'Odaberite proizvode';
    barCount.textContent = countText;
    barLabelTotal = `Ukupno ${total}, ${countText}`;
    bar.setAttribute('aria-label', `${open ? 'Sakrij' : 'Prikaži'} sažetak narudžbe. ${barLabelTotal}`);
    chevron.replaceChildren(svg(open ? CHEVRON_DOWN : CHEVRON_UP, 28, '#fff', '2.5', '0 0 28 28'));
  }

  function onSheetKey(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      closeSheet(true);
      return;
    }
    if (event.key !== 'Tab') return;
    // The close button is the only control in the dialog.
    event.preventDefault();
    closeButton.focus();
  }

  function openSheet(): void {
    open = true;
    document.documentElement.style.setProperty('--bar-h', `${String(bar.offsetHeight)}px`);
    sheetWrap.hidden = false;
    document.body.classList.add('locked');
    // The bar stays tappable but leaves the tab order and the accessibility tree, so the dialog holds the only focusable control.
    bar.setAttribute('aria-hidden', 'true');
    bar.tabIndex = -1;
    bar.setAttribute('aria-expanded', 'true');
    bar.setAttribute('aria-label', `Sakrij sažetak narudžbe. ${barLabelTotal}`);
    chevron.replaceChildren(svg(CHEVRON_DOWN, 28, '#fff', '2.5', '0 0 28 28'));
    document.addEventListener('keydown', onSheetKey);
    closeButton.focus();
  }

  function closeSheet(restoreFocus: boolean): void {
    if (!open) return;
    open = false;
    sheetWrap.hidden = true;
    document.body.classList.remove('locked');
    bar.removeAttribute('aria-hidden');
    bar.removeAttribute('tabindex');
    bar.setAttribute('aria-expanded', 'false');
    bar.setAttribute('aria-label', `Prikaži sažetak narudžbe. ${barLabelTotal}`);
    chevron.replaceChildren(svg(CHEVRON_UP, 28, '#fff', '2.5', '0 0 28 28'));
    document.removeEventListener('keydown', onSheetKey);
    if (restoreFocus) bar.focus();
  }

  bar.addEventListener('click', () => {
    if (open) closeSheet(true);
    else openSheet();
  });
  closeButton.addEventListener('click', () => {
    closeSheet(true);
  });
  scrim.addEventListener('click', () => {
    closeSheet(true);
  });
  window.matchMedia('(min-width: 900px)').addEventListener('change', (event) => {
    if (event.matches) closeSheet(false);
  });

  function updateButton(): void {
    sendButton.disabled = sending || !hasItems;
    if (sending) {
      sendButton.setAttribute('aria-busy', 'true');
      sendButton.replaceChildren(el('span', { class: 'spin', 'aria-hidden': 'true' }), el('span', {}, 'Šaljem…'));
    } else {
      sendButton.removeAttribute('aria-busy');
      sendButton.replaceChildren('Pošalji narudžbu');
    }
  }

  function writeValue(input: HTMLInputElement | HTMLTextAreaElement, value: string, force: boolean): void {
    if (input.value === value) return;
    if (!force && document.activeElement === input) return;
    input.value = value;
  }

  return {
    sync(state, force) {
      const max = settings.maxKolicina;
      for (const [sifra, r] of rows) {
        const n = quantityOf(state, sifra);
        r.row.classList.toggle('on', n > 0);
        r.count.classList.toggle('zero', n === 0);
        writeValue(r.count, String(n), force);
        r.minus.disabled = n === 0;
        r.plus.disabled = n >= max;
        if (r.sub) r.sub.hidden = n === 0;
      }
      if (active.has('vrstaMeda') && !visibleVrsta()) clearError('vrstaMeda');
      for (const [value, input] of radios) {
        input.checked = state.nacinPlacanja === value;
        input.parentElement?.classList.toggle('on', input.checked);
      }
      const home = state.polja.drzava === HRVATSKA;
      if (drzavaSelect) drzavaSelect.value = state.polja.drzava;
      const postal = fieldInputs.get('postanskiBroj');
      if (home) postal?.setAttribute('inputmode', 'numeric');
      else postal?.removeAttribute('inputmode');
      const pouzece = radios.get('pouzece');
      if (pouzece) {
        pouzece.disabled = !home;
        pouzece.parentElement?.classList.toggle('off', !home);
      }
      if (pouzeceNote) pouzeceNote.textContent = home ? pouzeceText : NOT_ABROAD;
      const q = quoteFor(state, products, settings);
      inlineSummary.update(q);
      sheetSummary.update(q);
      updateBar(q.brojKomada, formatEur(q.ukupnoCenti));
      hasItems = q.stavke.length > 0;
      updateButton();
    },

    writeFields(state) {
      for (const r of rows.values()) if (r.vrsta) r.vrsta.value = state.polja.vrstaMeda;
      for (const [key, input] of fieldInputs) input.value = state.polja[key];
      if (drzavaSelect) drzavaSelect.value = state.polja.drzava;
    },

    showErrors(errors) {
      for (const key of [...active.keys()]) clearError(key);
      const stavke: string[] = [];
      for (const e of errors) {
        if (e.polje === 'stavke' || !targets.has(e.polje) || (e.polje === 'vrstaMeda' && !visibleVrsta())) {
          stavke.push(e.poruka);
        } else if (!active.has(e.polje)) {
          active.set(e.polje, [e.poruka]);
          targets.get(e.polje)?.set(e.poruka);
        }
      }
      if (stavke.length > 0) {
        active.set('stavke', stavke);
        stavkeBox.replaceChildren(...stavke.map((m) => el('p', {}, m)));
        stavkeBox.hidden = false;
      }
      formError.hidden = active.size === 0;
      const candidates: HTMLElement[] = [];
      for (const key of active.keys()) {
        const node = targets.get(key)?.focusTarget();
        if (node) candidates.push(node);
      }
      candidates.sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
      const first = candidates[0];
      if (first) {
        first.scrollIntoView({ block: 'center' });
        first.focus({ preventScroll: true });
      }
    },

    setSending(value) {
      sending = value;
      lock.disabled = value;
      updateButton();
    },

    setServerMessage(text) {
      serverBox.replaceChildren(...(text === null ? [] : [el('p', {}, text)]));
      serverBox.hidden = text === null;
    },

    honeypot: () => hpInput.value,

    focusServerMessage() {
      serverBox.scrollIntoView({ block: 'center' });
      serverBox.focus({ preventScroll: true });
    },

    showConfirmation(result) {
      closeSheet(false);
      const hasTotal = Number.isSafeInteger(result.ukupnoCenti) && result.ukupnoCenti > 0;
      const heading = el(
        'h1',
        { tabindex: '-1' },
        result.broj > 0 ? `Hvala, narudžba br. ${String(result.broj)} je zaprimljena!` : 'Hvala, narudžba je zaprimljena!',
      );
      const where = result.email === '' ? 'vam e-poštom' : `na ${result.email}`;
      const text = result.poslano
        ? `Ponudu s podacima za plaćanje poslali smo ${where}. Ako je ne vidite za nekoliko minuta, provjerite i neželjenu poštu. Ako imate pitanja, pišite nam na WhatsApp ili Messenger.`
        : `Ponudu s podacima za plaćanje poslat ćemo ${where}, obično isti dan. Ako imate pitanja, pišite nam na WhatsApp ili Messenger.`;
      done.replaceChildren(
        el('div', { class: 'ck' }, svg('M9 21l8 8 14-17', 40, '#3b2412', '4.5', '0 0 40 40')),
        heading,
        ...(hasTotal ? [el('p', { class: 'tt' }, `Ukupno ${formatEur(result.ukupnoCenti)}`)] : []),
        el('p', {}, text),
        (() => {
          const again = el('button', { class: 'tbtn', type: 'button' }, 'Nova narudžba');
          again.addEventListener('click', () => {
            handlers.onNewOrder();
          });
          return again;
        })(),
      );
      formWrap.hidden = true;
      head.hidden = true;
      bar.hidden = true;
      done.hidden = false;
      window.scrollTo(0, 0);
      heading.focus();
    },

    showForm() {
      for (const key of [...active.keys()]) clearError(key);
      hpInput.value = '';
      serverBox.hidden = true;
      done.hidden = true;
      done.replaceChildren();
      formWrap.hidden = false;
      head.hidden = false;
      bar.hidden = false;
      window.scrollTo(0, 0);
      head.querySelector<HTMLElement>('h1')?.focus();
    },
  };
}

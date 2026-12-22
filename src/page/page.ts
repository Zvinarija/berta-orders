import { defaultDrzava } from '../shared/catalogue';
import { validateOrder } from '../shared/validation';
import type { PageData } from '../server/pageData';
import { createView, renderUnavailable } from './render';
import {
  createState,
  makeKey,
  orderInput,
  parseQuantity,
  resetState,
  setCountry,
  setField,
  setPayment,
  setQuantity,
  step,
  toProducts,
  toSettings,
} from './state';
import { buildPayload, sendOrder } from './submit';

function readData(): PageData | null {
  try {
    const node = document.getElementById('podaci');
    return node?.textContent ? (JSON.parse(node.textContent) as PageData) : null;
  } catch {
    return null;
  }
}

const app = document.getElementById('app');
const head = document.getElementById('head');
const data = readData();

if (app && head) {
  if (!data || data.greska === true || !Array.isArray(data.proizvodi) || data.proizvodi.length === 0) {
    renderUnavailable(app);
  } else {
    start(app, head, data);
  }
}

function start(app: HTMLElement, head: HTMLElement, data: PageData): void {
  const products = toProducts(data.proizvodi);
  const settings = toSettings(data.postavke);
  const max = settings.maxKolicina;
  const newKey = (): string => makeKey((bytes) => crypto.getRandomValues(bytes));
  const pocetna = defaultDrzava(settings.drzave);
  let state = createState(newKey(), pocetna);
  let sending = false;

  const view = createView(app, head, data.proizvodi, products, settings, {
    onStep(sifra, delta) {
      state = step(state, sifra, delta, max);
      view.sync(state, true);
    },
    onQuantityText(sifra, text, final) {
      state = setQuantity(state, sifra, parseQuantity(text, max), max);
      view.sync(state, final);
    },
    onField(key, value) {
      state = setField(state, key, value);
    },
    onCountry(drzava) {
      state = setCountry(state, drzava);
      view.sync(state, false);
    },
    onPayment(nacin) {
      state = setPayment(state, nacin);
      view.sync(state, false);
    },
    onSubmit() {
      if (sending) return;
      const checked = validateOrder(orderInput(state, products), products, settings);
      if (!checked.ok) {
        view.showErrors(checked.errors);
        return;
      }
      view.showErrors([]);
      view.setServerMessage(null);
      sending = true;
      view.setSending(true);
      sendOrder(buildPayload(checked.order, data.token, state.kljuc, view.honeypot()), (outcome) => {
        sending = false;
        view.setSending(false);
        if (outcome.kind === 'ok') {
          view.showConfirmation(outcome);
        } else if (outcome.kind === 'errors') {
          view.showErrors(outcome.errors);
        } else {
          view.setServerMessage(outcome.text);
          view.focusServerMessage();
        }
      });
    },
    onNewOrder() {
      state = resetState(newKey, pocetna);
      view.writeFields(state);
      view.sync(state, true);
      view.showForm();
    },
  });
  view.writeFields(state);
  view.sync(state, true);
}

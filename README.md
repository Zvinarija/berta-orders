# berta-orders

An order page for a honey shop and a script that creates Solo offers from the orders. Both run as a
Google Apps Script project in the seller's Google account, bound to the order spreadsheet.

## Requirements

- Node 22 or newer
- A Google account with the Apps Script API enabled at https://script.google.com/home/usersettings

## Develop

```sh
npm ci
npm run check   # lint, typecheck, tests, build
```

`npm run build` writes the Apps Script project to `dist/`: `Code.js` (server bundle plus top-level
function forwarders), `Index.html` (page with CSS and JS inlined) and `appsscript.json`.

## Preview the page locally

```sh
npm run preview   # http://127.0.0.1:4390/
```

It builds the project, then serves `dist/Index.html` with the products in `preview/fixture.json` and a stub
`google.script.run` that answers after one second (the stub is added to the served copy only). The order
succeeds with number 27, except when "Ime i prezime" is exactly `greška` (the request fails) or `poruka`
(the server answers with the expired-page message). The confirmation says the offer was sent, except when the name is
`čeka`, which shows the text for an offer that is still to be sent. The page is rebuilt on every reload.

## First setup

```sh
npx clasp login
# new spreadsheet with a bound script:
npx clasp create --type sheets --title "Narudžbe" --rootDir dist
```

For an existing spreadsheet, open Extensions > Apps Script, copy the script ID from Project Settings
and write `.clasp.json` from `.clasp.json.example`.

```sh
npm run push
```

Then:

1. Open the spreadsheet and reload it, so the menu "Narudžbe" appears.
2. Narudžbe › Postavi tablicu, and authorize the scopes. It creates the tabs `Cjenik`, `Postavke` and
   `Narudžbe`, fills an empty `Cjenik` and `Postavke` with the defaults and asks for three values: the
   Solo API token (kept in Script Properties only), `tip_usluge` (the service type ID from Solo) and
   `email_obavijesti` (where error alerts go). It is safe to run again; it never overwrites data.
3. Narudžbe › Uključi automatske ponude, which starts the 15-minute retry trigger.
4. Deploy > New deployment > Web app, Execute as "Me", Who has access "Anyone".
5. Note the deployment ID.
6. Open the `/exec` URL in a private window.

## Daily use

Changes to `Cjenik` or `Postavke` reach the page after at most 10 minutes; Narudžbe › Osvježi cjenik na
stranici applies them at once and lists errors in the sheet. Narudžbe › Izvezi katalog za Solo gives the
active products as a CSV for Solo's Import/export usluga (paid plan).

The `Status` column of `Narudžbe`:

| Status | Meaning | What Berta does |
| --- | --- | --- |
| Nova | The order is saved and the offer is being made. A row older than 15 minutes becomes Provjeri u Solu. | Nothing. |
| Ponuda izrađena | The offer exists in Solo. With `slanje_ponuda` on, the script e-mails it to the customer at once (`Slanje kupcu` = Čeka, then Poslano). With it off, or for a row set by hand, nothing is sent. | With `slanje_ponuda` off or for a row set by hand: checks and sends the offer from Solo. Otherwise nothing. |
| Ponuda poslana | The customer has the offer by e-mail (`Slanje kupcu` shows when). | Nothing; the invoice when the payment or the parcel goes. |
| Čeka ponovni pokušaj | Solo was busy or unreachable. The 15-minute trigger tries again, up to 5 attempts in total, then the row becomes Greška. | Nothing. |
| Zadržano | The hourly or daily order limit was reached. Only Narudžbe › Ponovi neuspjele makes these offers. | Runs Ponovi neuspjele when the limit is no longer a concern. |
| Provjeri u Solu | It is not known whether Solo made the offer. No offer is created again automatically. | Looks in Solo. If the offer exists he writes its number in `Broj ponude`, otherwise he makes it by hand; then he changes the status. |
| Greška | The offer was not made (see `Greška`: wrong token, price changed since the order, order data no longer valid, monthly offer limit). | Reads `Greška`, fixes the cause, makes the offer by hand or with the customer. |

A `Nije poslano: …` in `Slanje kupcu` after 3 attempts comes with an alert e-mail; Berta sends that offer from Solo.
The setting `slanje_ponuda` (da/ne) in `Postavke` turns the automatic e-mail on or off. Rows already Čeka when the
switch goes off are sent when it is on again, unless the offer has expired; those rows become Nije poslano with an alert.

An alert e-mail goes to `email_obavijesti` for every row that needs attention.

## Update the live page

```sh
DEPLOYMENT_ID=<id> npm run deploy
```

When `ORDER_HEADERS` or the settings change, run `npm run push`, then Narudžbe › Postavi tablicu, then
`DEPLOYMENT_ID=<id> npm run deploy`, because a push changes the trigger's code at once.

This pushes the build and moves the existing deployment to a new version. A new deployment would
change the URL that customers have. A change to `oauthScopes` in `appsscript.json` has to be
authorized before deploying: run `npm run push`, run any function in the editor and authorize, then
`DEPLOYMENT_ID=<id> npm run deploy`.

## Layout

```
appsscript.json     Apps Script manifest (time zone, web app access, OAuth scopes)
build.mjs           esbuild build into dist/
src/server/         server code, plus exportDialog.html (the CSV dialog, copied to dist); exports listed in SERVER_GLOBALS in build.mjs become top-level functions
src/page/           the order page: HTML shell, TypeScript, CSS
src/shared/         pure code used by the page and the server: money, catalogue, pricing, validation
test/               Vitest tests and fixtures (Berta's 26 products, default settings)
dist/               build output, pushed by clasp (git-ignored)
```

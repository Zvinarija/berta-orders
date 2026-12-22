# Vodič za vlasnika

Ovaj vodič objašnjava kako postaviti, koristiti i obnoviti stranicu za narudžbe i tablicu `Narudžbe`.
Slijedite korake redom i ne preskačite provjere ("Trebali biste vidjeti").

## Sadržaj

1. [Što je ovo](#1-što-je-ovo)
2. [Prvo postavljanje](#2-prvo-postavljanje)
3. [Svakodnevni rad](#3-svakodnevni-rad)
4. [Nova verzija](#4-nova-verzija)
5. [Kad nešto ne radi](#5-kad-nešto-ne-radi)
6. [Važno](#6-važno)

## 1. Što je ovo

Kupci naručuju na web stranici s vašim cjenikom, a stranica je dio vaše Google tablice. Svaka narudžba
upiše se kao novi redak u tab `Narudžbe`. Skripta zatim u Solu izradi ponudu za tu narudžbu. Ako je
postavka `slanje_ponuda` uključena, skripta ponudu kupcu sama pošalje e-poštom, s PDF-om u privitku. Cjenik,
dostavu i postavke mijenjate sami u tablici, bez programiranja.

## 2. Prvo postavljanje

Ovo radite jednom. Trebat će vam otprilike sat vremena.

### Što vam treba

- Google račun u kojem će biti tablica. To je račun s kojeg se šalje e-pošta kupcima.
- Solo račun i Solo API token (Moj profil › API u Solu).
- Windows računalo s internetom.

### Korak 1: instalirajte Node.js

1. Otvorite https://nodejs.org i preuzmite verziju **LTS**.
2. Pokrenite preuzetu datoteku i u svakom koraku kliknite **Next**, a na kraju **Install**. Na koraku s
   licencom prvo označite kvačicu **I accept the terms in the License Agreement**, inače **Next** ne radi. Ništa
   drugo ne mijenjajte.
3. Kad završi, **ponovno** otvorite naredbeni redak (sljedeći korak). Ako je bio otvoren tijekom
   instalacije, ne vidi Node.js.

### Korak 2: otvorite naredbeni redak

Naredbeni redak je crni prozor u koji upisujete naredbe.

1. Pritisnite tipku Windows, upišite `cmd` i pritisnite Enter.
2. Otvorit će se prozor **Command Prompt**.

Provjerite instalaciju:

```cmd
node -v
```

Trebali biste vidjeti broj verzije, na primjer `v22.11.0`. Mora počinjati s `v22` ili većim brojem. Ako
piše da naredba nije prepoznata, Node.js nije instaliran ili ste prozor otvorili prije instalacije. Zatvorite
prozor, otvorite novi i probajte ponovno. Ako ne uspije, ponovite Korak 1.

### Korak 3: preuzmite projekt

1. U Exploreru uključite prikaz nastavaka imena datoteka: **View › Show › File name extensions** (Prikaz ›
   Prikaži › Nastavci naziva datoteka). Bez toga se datoteke iz ovog vodiča krivo prikazuju i lako ih je krivo
   spremiti.
2. Na stranici repozitorija kliknite **Code › Download ZIP**.
3. Desni klik na preuzetu ZIP datoteku › **Extract All**. U polje za odredište upišite `C:\` i kliknite
   **Extract**. Ne raspakirajte u `Dokumenti` ni na radnu površinu: te mape Windows često sinkronizira s
   OneDriveom, a tada instalacija u Koraku 4 zna biti spora ili ne uspjeti.
4. Na disku `C:` pojavit će se mapa `berta-orders-main`. Preimenujte je u `berta-orders`, tako da put bude
   `C:\berta-orders`. U toj mapi morate odmah vidjeti datoteke kao što su `package.json` i `VODIC.md`. Ako u njoj
   vidite samo još jednu mapu, premjestite tu unutarnju mapu na `C:\`, preimenujte je u `berta-orders` i
   obrišite praznu vanjsku.
5. Otvorite mapu `C:\berta-orders`, kliknite na adresnu traku na vrhu prozora Explorera, upišite `cmd` i
   pritisnite Enter. Otvorit će se naredbeni redak već u toj mapi.

Naredbe u ostatku vodiča uvijek pokrećete u tom prozoru, u mapi `C:\berta-orders` (mapa projekta).

### Korak 4: instalirajte potrebne dijelove

```cmd
npm ci
```

Trebali biste vidjeti nekoliko redaka i na kraju nešto poput `added 200 packages`. Može potrajati minutu-dvije.
Upozorenja (`npm warn`) možete zanemariti. Ako piše da `npm` nije prepoznat (`is not recognized`), pogledajte
[Kad nešto ne radi](#5-kad-nešto-ne-radi).

### Korak 5: uključite Apps Script API

1. Otvorite https://script.google.com/home/usersettings (prijavljeni na pravi Google račun).
2. Uključite prekidač **Google Apps Script API**, tako da bude **On (Uključeno)**.

### Korak 6: prijavite se u Google iz naredbenog retka

```cmd
npx clasp login
```

Trebali biste vidjeti da se otvara internetski preglednik. Odaberite pravi Google račun. Ako Google prikaže
popis dopuštenja s kvačicama, označite **Select all (Odaberi sve)**, pa kliknite **Continue (Nastavi)** ili
**Allow (Dopusti)**. U pregledniku piše "Logged in! You may close this page.", a u naredbenom retku
`You are logged in as …` s vašom e-adresom.

Ako se preglednik ne otvori, u naredbenom retku se ispisuje dugi link. Kopirajte ga u preglednik.

### Korak 7: izradite tablicu

Odaberite jednu od dvije mogućnosti.

**A) Nova tablica (preporučeno).**

```cmd
npx clasp create --type sheets --title "Narudžbe" --rootDir dist
```

Trebali biste vidjeti retke koji kažu da su izrađeni tablica i skripta, s linkovima. U vašem Google Disku
pojavit će se tablica **Narudžbe**. Link koji `clasp` ispiše otvara upravo tu tablicu.

**B) Već imate tablicu.**

1. Otvorite tablicu pa **Extensions (Proširenja) › Apps Script**.
2. U lijevom izborniku kliknite **Project Settings (Postavke projekta)** (ikona zupčanika).
3. U odjeljku **IDs** kopirajte **Script ID** (kopirajte ikonom pored).
4. U mapi projekta nalazi se datoteka `.clasp.json.example`. Napravite njezinu kopiju pod imenom
   `.clasp.json`: otvorite **Notepad**, otvorite `.clasp.json.example` (**File › Open**, pored naziva datoteke
   postavite **All files**), zamijenite tekst `<script id of the order sheet's bound script>` svojim
   Script ID-om (zadržite navodnike) i spremite kao `.clasp.json` (**File › Save as**, **Save as type: All
   files**, ime `.clasp.json`).

Sadržaj datoteke treba izgledati ovako:

```
{ "scriptId": "ovdje-vaš-script-id", "rootDir": "dist" }
```

### Korak 8: pošaljite skriptu u tablicu

```cmd
npm run push
```

Trebali biste vidjeti popis datoteka koje se šalju (`Code.js`, `Index.html`, `exportDialog.html`,
`appsscript.json`) i na kraju poruku `Pushed 4 files at …`. Ako piše `User has not enabled the Apps Script API`, vratite se na Korak 5.

### Korak 9: postavite tablicu

1. Otvorite tablicu **Narudžbe** u Google Disku i **ponovno učitajte** stranicu (F5).
2. Nakon nekoliko sekundi u traci izbornika pojavit će se izbornik **Narudžbe**.
3. Kliknite **Narudžbe › Postavi tablicu**.
4. Google traži dopuštenje. Kliknite **Continue (Nastavi)** i odaberite svoj račun.
5. Pojavit će se poruka "Google hasn't verified this app". To je očekivano: skripta je vaša i nije
   objavljena u Googleovoj trgovini, pa je Google ne poznaje. Kliknite **Advanced (Napredno)**, zatim **Go to
   … (unsafe)** pri dnu. Ako se prikažu kvačice za pojedina dopuštenja, označite **Select all (Odaberi sve)**.
   Zatim kliknite **Continue (Nastavi)** ili **Allow (Dopusti)**.
6. Ponovno kliknite **Narudžbe › Postavi tablicu**. Skripta sada izrađuje tabove `Cjenik`, `Postavke`,
   `Dostava` i `Narudžbe` i upisuje početne vrijednosti. Pitat će vas tri stvari:

| Pitanje | Odgovor |
| --- | --- |
| Upišite Solo API token (Moj profil › API u Solu). | Token iz Sola. Čuva se samo u skripti, ne u tablici. |
| Upišite ID tipa usluge iz Sola (Usluge › Tipovi usluga). | Cijeli broj veći od 0: tip usluge s kojim skripta izrađuje ponude u Solu. |
| Na koju e-adresu slati obavijesti o greškama? | Vaša e-adresa, na koju stižu upozorenja. |

7. Na kraju se prikazuje poruka sa sažetkom. Ako piše "Još nedostaje: …", pokrenite **Narudžbe › Postavi
   tablicu** ponovno i odgovorite na ono što nedostaje. Ponovno pokretanje je sigurno: ništa ne briše.

### Korak 10: uključite automatske ponude

Kliknite **Narudžbe › Uključi automatske ponude**. Trebali biste vidjeti poruku "Automatski ponovni pokušaji
su uključeni (svakih 15 minuta)." Time skripta svakih 15 minuta sama nastavlja narudžbe koje se nisu odmah
obradile.

### Korak 11: objavite stranicu

1. U tablici kliknite **Extensions (Proširenja) › Apps Script**.
2. Kliknite **Deploy (Implementiraj)** (gore desno) › **New deployment (Nova implementacija)**.
3. Kliknite ikonu zupčanika pored **Select type** i odaberite **Web app (Web-aplikacija)**.
4. Namjestite: **Execute as (Izvrši kao)**: **Me (Ja)**; **Who has access (Tko ima pristup)**: **Anyone
   (Svatko)**.
5. Kliknite **Deploy (Implementiraj)**. Ako Google opet traži dopuštenje, odobrite kao u Koraku 9.
6. Prikazat će se dvije vrijednosti. Kopirajte ih negdje:
   - **Deployment ID** (ID implementacije): dugi niz slova i brojeva.
   - **Web app URL**: adresa koja završava na `/exec`. To je link koji dajete kupcima.

Link na stranicu je uvijek ta `/exec` adresa. Nemojte stvarati novu implementaciju kad kasnije mijenjate
stranicu (pogledajte [Nova verzija](#4-nova-verzija)), jer bi se link promijenio.

### Korak 12: spremite ID implementacije

ID treba kasnije za ažuriranje. Spremite ga u datoteku `deployment-id.txt` u mapi projekta:

1. U Windowsima otvorite **Notepad**.
2. Zalijepite Deployment ID (samo ID, bez razmaka i bez navodnika) na prvi redak.
3. Kliknite **File › Save as**.
4. U polju **Save as type** odaberite **All files (\*.\*)**. Tako Notepad ne dodaje drugi nastavak.
5. U polje **File name** upišite `deployment-id.txt`.
6. Idite u mapu `C:\berta-orders` (onu u kojoj je `package.json`) i kliknite **Save**.

Pazite da datoteka ne postane `deployment-id.txt.txt` (zato ste u Koraku 3 uključili nastavke imena).

Provjera:

```cmd
npm run deploy -- --dry-run
```

Trebali biste vidjeti dva retka koji počinju s `[dry-run]`; drugi sadrži vaš ID. Ako piše "Nedostaje ID
implementacije (deployment ID).", datoteka nije u pravoj mapi ili ima krivo ime.

### Korak 13: isprobajte pravom narudžbom

1. Otvorite `/exec` adresu u privatnom prozoru preglednika (Ctrl+Shift+N u Chromeu).
2. Naručite jedan proizvod sa svojom e-adresom.
3. U tablici, u tabu `Narudžbe`, trebao bi se pojaviti novi redak sa statusom `Nova`, a unutar nekoliko
   sekundi `Ponuda izrađena` ili `Ponuda poslana`.
4. U Solu bi trebala postojati ponuda.
5. U e-pošti bi trebala stići ponuda s PDF-om. Provjerite i neželjenu poštu.

Ako nešto od toga izostane, pogledajte [Kad nešto ne radi](#5-kad-nešto-ne-radi). Probnu narudžbu
obrišite iz Sola, a u tablici je ostavite ili obrišite redak.

## 3. Svakodnevni rad

Sve se mijenja u tablici. Promjene u tabovima `Cjenik`, `Postavke` i `Dostava` stižu na stranicu za najviše
10 minuta. Da se promjene odmah prikažu, kliknite **Narudžbe › Osvježi cjenik na stranici**. Ta naredba istodobno provjerava
tablicu i prikazuje popis grešaka, ako ih ima, na primjer "Cjenik, redak 5: cijena nije ispravna."
Proizvod s greškom u retku se **ne prikazuje** na stranici, a obavijest e-poštom za to ne stiže. Zato nakon
svake promjene cjenika kliknite **Osvježi cjenik na stranici** i provjerite da nema grešaka.

Nemojte preimenovati tabove ni naslove stupaca (prvi redak) i ne brišite ih.

### Tab `Cjenik`

Jedan redak je jedan proizvod.

| Stupac | Što upisati |
| --- | --- |
| `Šifra` | Jedinstvena oznaka proizvoda, npr. `M01`. Ne smije se ponavljati. |
| `Kategorija` | Naslov grupe na stranici, npr. `Čisti med`. |
| `Naziv` | Naziv proizvoda. |
| `Pakiranje` | Npr. `900 g`. |
| `Cijena` | Cijena u eurima, npr. `12,50`. |
| `Opis` | Kratki opis uz proizvod (neobavezno). |
| `Upute za korištenje` | Tekst koji se prikazuje ispod proizvoda (neobavezno). Novi redak u ćeliji dobijete s Ctrl+Enter. Najviše 3000 znakova. |
| `Slika` | Fotografija proizvoda (neobavezno), pogledajte ispod. |
| `Treba vrstu` | Kvačica: kupac mora upisati vrstu meda uz taj proizvod. |
| `Aktivno` | Kvačica: proizvod je na stranici. Bez kvačice je skriven, ali ostaje u tablici. |
| `Solo jed. mjera` | Cijeli broj: ID jedinice mjere u Solu. Prazno znači 2. |

Novi proizvod dodajete u prvi prazan redak ispod zadnjeg. Obavezni stupci su `Šifra`, `Kategorija`,
`Naziv`, `Pakiranje`, `Cijena` i `Aktivno`.

#### Slika

Slike stavljate u Google Disk, a u `Slika` lijepite uobičajeni Driveov link.

1. U Google Disku izradite mapu, na primjer **Slike proizvoda**.
2. Podijelite mapu: desni klik na mapu › **Share (Dijeli)** › **General access (Opći pristup)**: **Anyone
   with the link (Bilo tko s poveznicom)**, uloga **Viewer (Preglednik)**. Sada su sve fotografije u toj mapi
   vidljive kupcima.
3. Prenesite fotografije u mapu. Kvadratne fotografije izgledaju najbolje: stranica ih prikazuje kao male
   kvadrate, izrezane iz sredine.
4. Desni klik na fotografiju › **Share (Dijeli)** › **Copy link (Kopiraj poveznicu)**, i zalijepite link u ćeliju
   `Slika` tog proizvoda.
5. Kliknite **Narudžbe › Osvježi cjenik na stranici** pa otvorite stranicu.

Ako se umjesto fotografije vidi siv kvadrat, link je pogrešan, fotografija nije podijeljena ili je obrisana.
Siv kvadrat bez poruke o grešci dobit ćete i za link mape u starijem obliku (`…/open?id=…`): skripta ga ne
može razlikovati od linka fotografije. Kopirajte link same fotografije.
Greške koje **Osvježi cjenik na stranici** može pokazati za redak sa slikom:

| Poruka | Što znači |
| --- | --- |
| `poveznica vodi na mapu, a ne na sliku.` | Zalijepili ste link mape. Otvorite fotografiju i kopirajte njezin link. |
| `poveznica s Google Diska nije poveznica na datoteku.` | Link je s Google Diska, ali nije link na datoteku. Kopirajte link fotografije. |
| `poveznica slike mora počinjati s https://.` | U ćeliji je nešto što nije internetska adresa. |

Radi i bilo koja druga `https://` adresa izravno na sliku.

### Tab `Dostava`

Jedan redak je jedna država u koju dostavljate.

| Stupac | Što upisati |
| --- | --- |
| `Država` | Naziv države, kako ga kupci vide u izborniku. |
| `Cijena dostave` | Cijena dostave u eurima. |
| `Besplatna dostava od` | Iznos narudžbe od kojeg je dostava besplatna. Prazno znači da nikad nije besplatna. |
| `Aktivno` | Kvačica: država je u izborniku na stranici. |

Novu državu dodajete novim retkom. Početno je upisana `Hrvatska` (5 €, besplatno od 50 €). Pouzeće se nudi
samo za `Hrvatska`; u drugim državama kupci plaćaju uplatom.

### Tab `Postavke`

Svaki redak je jedna postavka: `Ključ` (ime), `Vrijednost` i `Opis`. Mijenjate samo stupac `Vrijednost`.

| Ključ | Značenje |
| --- | --- |
| `pouzece` | Naknada za plaćanje pouzećem u eurima. |
| `rok_dana` | Rok valjanosti ponude u danima. |
| `slanje_ponuda` | `da` ili `ne`: šalje li skripta ponudu kupcu e-poštom. |
| `tip_usluge` | ID tipa usluge iz Sola. |
| `jed_mjera_usluga` | ID jedinice mjere u Solu za dostavu i pouzeće. |
| `max_kolicina` | Najveća količina jednog proizvoda u narudžbi. |
| `narudzbi_po_satu` | Najviše narudžbi na sat; ostale dobiju status `Zadržano`. |
| `ponuda_dnevno` | Najviše ponuda na dan; prazno znači 30. |
| `email_obavijesti` | E-adresa na koju stižu obavijesti o greškama. |

### Tab `Narudžbe`

Skripta upisuje retke sama. Vi ih samo čitate, a status mijenjate samo kad vam to ovaj vodič kaže. Stupci
koje najčešće trebate:

| Stupac | Značenje |
| --- | --- |
| `Status` | Stanje narudžbe (tablica ispod). |
| `Broj` | Broj narudžbe. |
| `Ime i prezime`, `Ulica i kućni broj primatelja`, `Poštanski broj`, `Mjesto primatelja`, `Država`, `Telefon primatelja`, `E-adresa` | Podaci kupca. |
| `Stavke` | Što je naručeno. |
| `Plaćanje` | `Uplata` ili `Pouzeće`. |
| `Ukupno s pouzećem` | Puni iznos koji dostavljač naplaćuje. Prazno je kod uplate. |
| `Broj ponude`, `PDF` | Broj ponude u Solu i poveznica na PDF. |
| `Greška` | Razlog zašto ponuda nije izrađena. |
| `Slanje kupcu` | `Čeka`, `Poslano` (s vremenom) ili `Nije poslano: …`. |

Stupci `Pokušaji`, `ID ponude`, `Ključ`, `Podaci` i `Pokušaji slanja` služe skripti. Ne mijenjajte ih.

#### Statusi i što vi radite

| Status | Značenje | Što radite |
| --- | --- | --- |
| `Nova` | Narudžba je spremljena, ponuda se izrađuje. Ako redak ostane `Nova` dulje od 15 minuta, postaje `Provjeri u Solu`. | Ništa. |
| `Ponuda izrađena` | Ponuda postoji u Solu. Kad je `slanje_ponuda` uključeno, skripta je odmah šalje kupcu (`Slanje kupcu` je `Čeka`, pa `Poslano`). | Ništa. Ako je `slanje_ponuda` isključeno, ponudu pošaljite iz Sola. |
| `Ponuda poslana` | Kupac je dobio ponudu e-poštom (u `Slanje kupcu` piše kada). | Ništa; račun izdajete kad stigne uplata ili kad paket ode. |
| `Čeka ponovni pokušaj` | Solo je bio zauzet ili nedostupan. Skripta pokušava svakih 15 minuta, najviše 5 puta, zatim redak postaje `Greška`. | Ništa. |
| `Zadržano` | Dosegnut je satni ili dnevni limit narudžbi. Takve ponude izrađuje samo **Narudžbe › Ponovi neuspjele**. | Kliknite **Narudžbe › Ponovi neuspjele** kad vam limit više nije problem. |
| `Provjeri u Solu` | Nije poznato je li Solo izradio ponudu. Skripta je nikad sama ne izrađuje ponovno, da ne nastane dvostruka ponuda. | Pogledajte u Solu. Ako ponuda postoji, upišite njezin broj u `Broj ponude`, a inače je izradite ručno. Zatim status promijenite u `Ponuda poslana` ako ste ponudu poslali kupcu, inače u `Ponuda izrađena`. |
| `Greška` | Ponuda nije izrađena. Razlog piše u stupcu `Greška`: krivi token, cijena promijenjena od narudžbe, podaci narudžbe više nisu valjani ili mjesečni limit ponuda. | Pročitajte `Greška`, uklonite uzrok, ponudu izradite ručno ili se javite kupcu. |

Ako je u `Slanje kupcu` upisano `Nije poslano: …`, ponuda nije stigla kupcu nakon 3 pokušaja. Stiže vam i
obavijest e-poštom. Ponudu pošaljite iz Sola.

Postavka `slanje_ponuda` pali i gasi automatsko slanje. Retci koji su bili `Čeka` kad se isključi, šalju se
kad se opet uključi, osim ako je ponuda istekla. Tada postaju `Nije poslano` i stiže obavijest.

### Obavijesti e-poštom

Za svaki redak koji traži vašu pažnju stiže e-poruka na adresu iz `email_obavijesti`. Predmet počinje s
"Narudžbe:", na primjer "Narudžbe: narudžba 12: ponuda nije poslana". U poruci su razlog, broj narudžbe i link na
tablicu. Otvorite tablicu, pogledajte redak i postupite prema tablici statusa.

### Ponovi neuspjele

**Narudžbe › Ponovi neuspjele** odmah pokreće ono što skripta inače radi svakih 15 minuta. Prikazuje
sažetak, na primjer "Ponuda izrađeno: 2" i "Provjeri u Solu: 1". Koristite je za narudžbe sa statusom
`Zadržano`. Ako piše "Preskočeno (zauzeto, pokušajte ponovno)", pričekajte minutu i pokušajte opet.

### Izvezi katalog za Solo

**Narudžbe › Izvezi katalog za Solo** prikazuje popis aktivnih proizvoda kao CSV za Soloov uvoz
(Import/export usluga, dostupno u plaćenom paketu). Ako cjenik ima greške, prvo ih ispravite.

## 4. Nova verzija

Kad dobijete novu verziju projekta, stranica se ažurira ovako. Link za kupce se ne mijenja.

1. Preuzmite novi ZIP kao u Koraku 3 i raspakirajte ga u `C:\`. Novu mapu preimenujte u `berta-orders-novo`
   (provjerite da su u njoj odmah `package.json` i `VODIC.md`).
2. Iz stare mape `C:\berta-orders` kopirajte u novu dvije datoteke: `.clasp.json` i `deployment-id.txt`.
3. Staru mapu preimenujte u `berta-orders-staro`, a novu u `berta-orders`. Staru obrišite kad nova verzija
   radi.
4. U mapi `C:\berta-orders` otvorite naredbeni redak (upišite `cmd` u adresnu traku) i pokrenite:

```cmd
npm ci
```

5. Ako novu verziju prati napomena da se promijenio raspored tablice `Narudžbe`, umjesto koraka 6–8
   slijedite [Promjena rasporeda `Narudžbe`](#promjena-rasporeda-narudžbe).
6. Pošaljite novu verziju u tablicu:

```cmd
npm run push
```

Trebali biste vidjeti poruku `Pushed 4 files at …`.

7. U tablici kliknite **Narudžbe › Postavi tablicu**. Ništa ne briše. Dodaje samo ono što nedostaje.
8. Objavite novu verziju stranice:

```cmd
npm run deploy
```

Trebali biste vidjeti na kraju "Stranica je ažurirana (deployment …)". Ako piše "Nedostaje ID implementacije",
provjerite je li `deployment-id.txt` u mapi `C:\berta-orders`.

Ovo ne mijenja `/exec` adresu. Nikad ne stvarajte novu implementaciju.

Ako uz novu verziju piše da traži **nova dopuštenja**, odobrite ih prije `npm run deploy`: nakon
`npm run push` kliknite u tablici **Narudžbe › Postavi tablicu**. Google će tražiti dopuštenje kao u Koraku 9;
odobrite ga, pa tek onda pokrenite `npm run deploy`.

### Promjena rasporeda `Narudžbe`

Samo kad nova verzija mijenja stupce u tabu `Narudžbe`:

1. **Prije** `npm run push` dovršite retke koji još čekaju u starom tabu: kliknite **Narudžbe › Ponovi
   neuspjele** i pošaljite ponude koje još treba poslati. Nakon pusha skripta ne može čitati stari tab.
2. `npm run push`.
3. Preimenujte stari tab u `Narudžbe staro`. Dok je raspored star, **Postavi tablicu** javlja "Tab Narudžbe
   ima stari raspored. Preimenujte ga (npr. Narudžbe staro) i pokrenite Postavi tablicu ponovno."
4. **Narudžbe › Postavi tablicu**, pa `npm run deploy`.
5. U tabu `Postavke` obrišite retke `dostava` i `besplatna_dostava_od`, ako postoje.

Brojevi narudžbi u novom tabu počinju ponovno od 1.

## 5. Kad nešto ne radi

| Što vidite | Uzrok | Što učiniti |
| --- | --- | --- |
| Stranica kaže "Narudžbe trenutno nisu dostupne. Pišite nam na WhatsApp ili Messenger." | Greška u `Postavke` ili `Dostava`, nedostaje tab ili stupac, ili u `Cjenik` nema nijednog ispravnog aktivnog proizvoda. Za greške u `Postavke`, `Dostava` i tab koji nedostaje stiže i obavijest e-poštom. | Kliknite **Narudžbe › Osvježi cjenik na stranici** i ispravite ono što piše. Ako piše "Nedostaje tab …", kliknite **Narudžbe › Postavi tablicu**. |
| Kupac vidi "Stranica je istekla. Osvježite je i pošaljite narudžbu ponovno." | Stranica je predugo bila otvorena. | Kupac osvježi stranicu. |
| Redak `Narudžbe` sa statusom `Greška` | Ponuda nije izrađena. | Pročitajte stupac `Greška`. Ako piše "Solo ne prihvaća API token. Upišite novi u Narudžbe › Postavi tablicu.", pokrenite **Postavi tablicu** i odgovorite "Yes (Da)" na zamjenu tokena. Ako piše "Cijene su se promijenile od narudžbe …", javite se kupcu. |
| Redak `Provjeri u Solu` | Nije poznato je li ponuda izrađena ("Nije poznato je li ponuda izrađena. Provjerite u Solu."). | Pogledajte u Solu. Ako ponuda postoji, upišite broj u `Broj ponude`. Ako ne, izradite je ručno. |
| Redak `Zadržano` | Dosegnut je satni ili dnevni limit narudžbi. | **Narudžbe › Ponovi neuspjele**. Po potrebi povećajte `narudzbi_po_satu` ili `ponuda_dnevno` u `Postavke`. |
| `Slanje kupcu`: "Nije poslano: …" | Ponuda nije stigla kupcu nakon 3 pokušaja (npr. PDF nije dohvaćen, e-adresa je neispravna, ponuda je istekla). | Pošaljite ponudu iz Sola. |
| Poruka "Solo API token nije upisan" e-poštom | Token nije upisan. | **Narudžbe › Postavi tablicu**, upišite token. |
| Poruka "Gmail je potrošio dnevni broj poruka …" | Dnevni limit e-pošte je iscrpljen. | Ništa; ponude se šalju sutra. |
| `clasp`: "User has not enabled the Apps Script API" | API nije uključen. | Napravite Korak 5. Pričekajte nekoliko minuta pa probajte ponovno. |
| `clasp` traži prijavu ili javlja da je prijava istekla | Prijava je istekla. | `npx clasp login`, pa ponovite naredbu. |
| `'npm' is not recognized as an internal or external command` (ili `node`) | Node.js nije instaliran ili je naredbeni redak otvoren prije instalacije. | Instalirajte Node.js (Korak 1), zatvorite naredbeni redak i otvorite novi. |
| Siv kvadrat umjesto fotografije | Pogrešan link, fotografija nije podijeljena ili je obrisana. | Odjeljak [Slika](#slika). Provjerite da je mapa podijeljena kao "Anyone with the link". |
| `npm run deploy`: "Nedostaje ID implementacije (deployment ID)." | Nema datoteke `deployment-id.txt` ili je u krivoj mapi. | Pogledajte Korak 12. Možete i izravno: `npm run deploy -- <ID>`. |
| `npm run deploy`: "ID implementacije … nije ispravan" | U `deployment-id.txt` je krivi tekst. | Zalijepite samo ID implementacije, bez navodnika. |
| `Cjenik: nedostaje stupac "…"` ili `Dostava: nedostaje stupac "…"` | Naslov stupca je promijenjen ili obrisan. | Ako ste naslov promijenili, vratite ga točno kako je bio (pogledajte tablice u poglavlju 3). **Postavi tablicu** pokrenite samo ako je stupac obrisan: ona dodaje prazan stupac na kraj, a ne vraća podatke. |
| `Postavke: nedostaje "tip_usluge"` ili `Postavke: nedostaje "email_obavijesti"` | Vrijednost nije upisana. | Upišite je u `Postavke`, ili pokrenite **Postavi tablicu**. |
| `Dostava: nema nijedne aktivne države.` | Nijedna država nema kvačicu `Aktivno`. | Uključite barem jednu. |
| Poruka "Nedostaje tab "…"" | Tab je preimenovan ili obrisan. | Ako je preimenovan, vratite mu točno ime. **Postavi tablicu** pokrenite samo ako je tab obrisan: ona izrađuje novi, prazan tab (`Cjenik` s početnim proizvodima i cijenama, `Narudžbe` s brojevima od 1). |

Ako ništa od ovoga ne pomaže, zapišite točan tekst poruke (snimka zaslona je dovoljna) i javite se
programeru.

## 6. Važno

- **Nikad ne stvarajte novu implementaciju.** Nova implementacija ima novi link i kupci ostaju sa starim.
  Za ažuriranje uvijek koristite `npm run deploy`.
- Solo API token čuva se samo u skripti. Nemojte ga upisivati u tablicu, slati e-poštom ni nikome davati.
- Tablica mora ostati u vlasništvu računa kojim ste je postavili: s tog se računa šalje e-pošta kupcima i
  obavijesti.
- Ne preimenujte tabove (`Cjenik`, `Postavke`, `Dostava`, `Narudžbe`) i ne mijenjajte naslove stupaca.
- Ne brišite ni ne mijenjajte stupce `Pokušaji`, `ID ponude`, `Ključ`, `Podaci` i `Pokušaji slanja` u tabu
  `Narudžbe`.
- Ne brišite retke u `Narudžbe` dok imaju status `Nova`, `Čeka ponovni pokušaj`, `Zadržano` ili
  `Provjeri u Solu`.
- Datoteke `.clasp.json` i `deployment-id.txt` čuvajte; trebaju vam za svako ažuriranje.
- Prije većih promjena cjenika, napravite kopiju tablice (**File › Make a copy**).

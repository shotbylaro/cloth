# mine & clothes: What is Roman wearing today?

Statický web bez databáze a bez frameworků. Veřejný je jen dnešní fit. Všechno ostatní je v soukromém repu a v šatně za tokenem.

- `index.html`: veřejná stránka, klidné „studio“. Kreslený Roman v dnešním fitu a datum, nic víc: žádné názvy kusů, praní, počty ani historie.
  Po půlnoci fit zmizí a Roman zůstane v bílých trenkách (jsou součástí `img/telo.svg`, nahý nikdy). Obličej je kresba `img/roman-hlava.svg`.
- `satna.html`: soukromá šatna, odemyká se GitHub tokenem. Ráno vybereš barvy, picker složí outfit z čistých věcí podle trendů a dáš „Dnes nosím tohle“.
  Barvy jdou max 3 naráz (čtvrtá vyhodí první), „Zrušit barvy“ je zruší všechny. Ruční výběr ukazuje kusy jako obrázky po kategoriích. Při stejné shodě vyhrávají oblíbené kusy.
  Dál tipy (rada ke dni, zapomenuté kusy s „Vzít dnes“, šatník v číslech), deník s celou historií a poznámkou ke dni, koš na praní, šatník s kódy kusů, vkus a nastavení.
  Přepínač „Skutečné fotky“ vymění kresby za fotky bez pozadí v seznamech, postava zůstane kreslená (fotky na tělo nesednou).
- `shared.js`: společná logika (výběr outfitu, počítání nošení, pračky). Kontrola: `node tools/test.mjs`.
- `tools/web.mjs`: postaví veřejný web, tedy kód a dnešní fit. Spouští ho GitHub Actions (`.github/workflows/web.yml`).
- `tools/kalendar.gs`: denní zápis fitu do Google Tabulky, volitelně i do Google Kalendáře (Google Apps Script).

## Kde jsou data

- `shotbylaro/cloth` (veřejné): jen kód. Web z něj nasazuje GitHub Actions na GitHub Pages.
- `shotbylaro/cloth-data` (soukromé): `obleceni.json` (karty kusů), `denik.json` (co jsem kdy nosil, poznámky, praní), `styl.json` (trendy a looky z pinů) a `img/` (fotky kusů).
  Lokálně je to složka `data/`, která je v `.gitignore` veřejného repa.

Jak se fit dostane na web:

1. V šatně dáš „Dnes nosím tohle“. Šatna zapíše den do soukromého deníku a pošle do repa `cloth` signál `web`.
2. GitHub Actions stáhne soukromá data a `tools/web.mjs` z nich vezme jen dnešní kusy: typ a obrázek pod jménem z hashe. Pak web nasadí. Trvá to asi minutu.
3. Po půlnoci Apps Script pustí nasazení znovu a fit z webu zmizí.

Fit se nezapisuje do veřejného repa ani do jeho historie. Artefakt s webem se po nasazení hned smaže.

Lokálně: šatna na `localhost` bez tokenu čte složku `data/`, ať jde zkoušet. Zapisovat pak nejde.

## Nové oblečení

1. Fotky dej do složky `OBLECENI/`. Ta je v `.gitignore`, protože fotky z mobilu mají v EXIFu GPS.
   Ke každému kusu dvě fotky: `mikina-cerna.jpg` (celý kus, nejlíp rozložený na kontrastním podkladu) a `mikina-cerna-cedulka.jpg` (prací symboly).
2. Vyříznutí pozadí (macOS, nic se nestahuje): `swift tools/vyrez.swift OBLECENI data/img`. Z každé fotky vznikne `<jméno>-foto.png` bez metadat:
   skutečná fotka bez pozadí, kterou uvidíš jen v šatně (klik na kus nebo přepínač „Skutečné fotky“).
   Když Vision kus uřízne (třeba rukávy jiné barvy), Claude ho vyřízne po částech.
3. Kresba: v kartě `kresba` (střih, doplňková barva, vzor, potisk nebo nápis), pak `node tools/kresba.mjs data`.
   Vznikne `img/<id>.svg` ze společné šablony střihu, takže všechny kusy mají stejný tvar a rukávy. Kresbu vidí postava, šatník i veřejná stránka.
   Střihy a vzory jsou popsané nahoře v `tools/kresba.mjs`.
4. Karta do `data/obleceni.json`. Tohle udělá Claude podle seznamu (číslo kusu v kategorii, teplota praní, B bavlna, S syntetika):

```json
{ "id": "mikina-01", "kod": "MI1", "typ": "mikina", "kategorie": "mikiny-top", "vrstva": "top", "nazev": "Černá mikina", "barva": "cerna",
  "material": "bavlna", "obrazek": "img/mikina-01.svg", "foto": "img/mikina-01-foto.png", "zdroj": "P1437361",
  "prani": { "teplota": 40, "susicka": false, "zehleni": null, "narub": true, "skupina": "tmave" },
  "pocasi": { "min": -30, "max": 20, "dest": true },
  "kresba": { "strih": "kapuce", "doplnek": "cervena", "potisk": "maly" } }
```

- `id`: typ a pořadové číslo (`triko-07`, `mikina-06`, `kalhoty-08`, `kosile-03`, `bunda-12`). `kategorie` ze seznamu: `tricka`, `tricka-fav` (`"oblibene": true`), `mikiny-top`, `mikiny-mid` (`vrstva`), `kalhoty`, `kosile`, `bundy`.
- `kod`: krátký kód do kalendáře, stejné číslo jako v id: TR triko, MI mikina, KA kalhoty, KO košile, BU bunda, BO boty.
  Jednou daný kód se nemění, ať staré přehledy v kalendáři sedí.
- `znacka` (když jde poznat z loga) a `popis`: jak kus vypadá, ukáže se po kliknutí na kus v šatně.
- `zdroj`: původní fotka v `OBLECENI/`. Kde se praní ze seznamu nedalo přiřadit, je 30 °C (to nic nezkazí).
- `typ`: `triko` (i košile), `mikina`, `bunda`, `kalhoty` nebo `boty`. Podle něj vybírá picker.
- `barva`: klíč z `BARVY` v `shared.js`. Neutrální barvy jdou ke všemu, výrazná smí být v outfitu jen jedna.
- `pocasi`: kus se nabízí, jen když je denní teplota mezi `min` a `max`. Při dešti jen kusy s `"dest": true`.
- `limit`: počet nošení do koše. Nepovinné, výchozí hodnoty: triko a košile 3, mikina 4, kalhoty 8, bunda 30, boty se neperou.
  Dřív to jde ručně: klik na kus v šatně → „Do koše“ (zapíše `denik.json → dokose`, „Vypráno“ ho smaže).
- `zehleni`: `ne`, `nizka`, `stredni` nebo `vysoka`. `skupina`: `svetle` nebo `tmave`.

5. `node tools/test.mjs` zkontroluje typy, barvy, jedinečné kódy a kresby. Pak commit a push ve složce `data/`.

V `data/` je skutečný šatník: 127 kusů z prosince 2026 (boty zatím nejsou). Testy logiky běží na ukázkovém šatníku v `tools/ukazka/`, skutečná data jen kontrolují.

## Trendy a vkus z Pinterestu

`styl.json → trendy` jsou barevné vzorce outfitů. Pět je z Pinterestu (Men's Trend Report 2026, 9. 9. 2026, a Pinterest Predicts 2026, 9. 12. 2025),
čtyři jsou stálice, které fungují vždycky. Každý trend říká, jaké barvy sedí na který typ, a `musi` barvy, bez kterých to ten trend není:

```json
{ "id": "pink-pop-pins", "nazev": "Pink, Pop, Pins", "zdroj": "Pinterest Men's Trend Report 2026", "data": "„pink shirt outfit men aesthetic“ +338 %",
  "popis": "Jeden růžový kus a kolem něj klid…", "musi": ["ruzova"], "kusy": { "mikina": ["ruzova", "seda"], "kalhoty": ["bezova", "denim"] } }
```

Při stejné shodě vyhrává trend, který je v seznamu dřív, takže konkrétní trendy jsou nahoře a obecné stálice dole.

Nástěnka s tipy na Pinterestu je v `styl.json → pinterest` (soukromě, šatna na ni odkazuje). Vlastní vkus: uložené piny (fotky outfitů, které se ti líbí) dej do složky `PINTEREST/`. Ta je v `.gitignore`, protože jsou to cizí fotky.
Claude z nich vyčte barvy po kusech a zapíše je do `styl.json → looky` ve stejném tvaru, jen s jednou barvou na typ.
Look z pinu může mít `odkaz` na ten pin a trend má `hledani` (dotaz na Pinterest). Karta trendu v šatně pak ukáže „Předlohy na Pinterestu“ a barvy trendu. Obrázky z Pinterestu se nestahují.
Piny mají při stejné shodě přednost před trendy. Šatna ukáže, co z pinů ve skříni chybí a na které trendy nic nemáš.

## Pravidla pickeru

- Pod 5 °C: bunda, mikina, triko, dlouhé kalhoty.
- 5–20 °C: mikina a triko. Když prší a je pod 15 °C, přidá i bundu.
- Nad 20 °C: jen triko.
- Teplota je průměr předpovědi mezi 8 a 20 h. Prší, když je někdy přes den pravděpodobnost aspoň 50 % nebo aspoň 0,5 mm za hodinu.
- Nabízí jen čisté kusy a v outfitu je max jedna výrazná barva. Výběr jde přepsat ručně, zámek drží kus i přes „Znovu“.
- Zkusí všechny kombinace a seřadí je: nejdřív kolik vybraných barev obsahují, pak shoda s trendem nebo pinem, pak trend z Pinterestu před stálicí.
  „Znovu“ jde po tomhle pořadí a vybrané barvy drží.

## Zprovoznění

1. **Soukromé repo:** GitHub → New repository → název `cloth-data`, *Private*, bez README. Potom `git -C data push -u origin main` (nebo to řekni Claudovi).
2. **Token pro šatnu a kalendář:** GitHub → Settings → Developer settings → Fine-grained tokens → Generate.
   Repository access: *Only select repositories* → `cloth` a `cloth-data`. Permissions: *Contents: Read and write*.
   Vlož ho v šatně a ulož si ho do správce hesel.
3. **Token pro web:** další fine-grained token, jen repo `cloth-data`, *Contents: Read-only*.
   V repu `cloth` → Settings → Secrets and variables → Actions → New repository secret, jméno `DATA_TOKEN`.
4. **GitHub Pages:** `cloth` → Settings → Pages → Source: *GitHub Actions*.
5. **Doména:** v DNS u `shotbylaro.eu` přidej záznam `CNAME outfit → shotbylaro.github.io`. Potom v Settings → Pages vyplň Custom domain `outfit.shotbylaro.eu` a zapni Enforce HTTPS.
   Vlastní doména je důležitá i kvůli bezpečnosti: na `shotbylaro.github.io` by token v localStorage viděly i ostatní tvoje Pages weby.
6. **Tabulka (a kalendář):** [script.google.com](https://script.google.com) → Nový projekt → vlož celý obsah `tools/kalendar.gs`.
   - Nastavení projektu: časové pásmo *(GMT+01:00) Praha*. Vlastnosti skriptu: `GITHUB_TOKEN` = token z bodu 2.
   - V editoru vyber funkci `nastav` a spusť ji. Povol přístup k Tabulkám, Kalendáři a externím službám.
   - Skript si v Google Disku založí tabulku „Šatna – deník“ (odkaz vypíše v Protokolu provádění). Každý den ve 23 h do ní přidá řádek: datum, den, kódy, názvy kusů, teplota, déšť, poznámka.
   - Staré dny z deníku tam dostaneš jednou funkcí `doplnTabulku`.
   - Kalendář je vypnutý. Chceš-li i celodenní událost v kalendáři „Šatna“, nastav nahoře `DO_KALENDARE = true`.
   - Po půlnoci skript pustí nasazení webu, takže včerejší fit zmizí.

Tokeny vyprší (nejpozději za rok). Šatna pak sama požádá o nový. Vyměň ho i v Apps Scriptu a `DATA_TOKEN` v Actions.

## Soukromí

- Veřejně je jen obrázek dnešního fitu a datum. Fit je vidět hned po „Dnes nosím tohle“ (rozhodnutí z 1. 12. 2026), takže tě podle něj někdo může ten den poznat venku.
- Karty, deník, poznámky, praní a fotky všech kusů jsou jen v soukromém repu. Šatna je bez tokenu zamčená.
- Poloha se ukládá jen v prohlížeči (zaokrouhlená na ~1 km) a posílá se jen do Open-Meteo. V repu ani na webu není.
- Fotky jdou do repa jen jako vyříznutá PNG bez metadat.
- V kalendáři jsou kódy kusů, ne názvy. Názvy najdeš v šatně.
- Historie veřejného repa obsahuje jen ukázková data z doby, kdy bylo všechno v něm.

Počasí: [Open-Meteo.com](https://open-meteo.com/) (CC BY 4.0).

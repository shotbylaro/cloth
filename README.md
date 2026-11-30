# What is Roman wearing today?

Statický web bez databáze a bez frameworků.

- `index.html`: veřejná stránka. Dnešní outfit jako postavička, počasí, komentář, Create your own Roman, archiv a statistiky.
- `satna.html`: soukromá šatna. Picker podle počasí, deník nošení, koš na praní. Bez tokenu nic nezapíše.
- `obleceni.json`: karty kusů. `denik.json`: co jsem kdy nosil a kdy se co vypralo.
- `shared.js`: společná logika (výběr outfitu, počítání nošení, pračky, komentáře). Kontrola: `node tools/test.mjs`.

Teď jsou v repu ukázková data (`"ukazka": true`, obrázky v `img/ukazka/`). Ukázkový deník se smaže sám při prvním ostrém zápisu ze šatny.

## Nové oblečení

1. Fotky dej do složky `OBLECENI/`. Ta je v `.gitignore`, protože fotky z mobilu mají v EXIFu GPS.
   Ke každému kusu dvě fotky: `mikina-cerna.jpg` (celý kus, nejlíp rozložený na kontrastním podkladu) a `mikina-cerna-cedulka.jpg` (prací symboly).
2. Vyříznutí pozadí (macOS, nic se nestahuje): `swift tools/vyrez.swift OBLECENI img`. Výsledné PNG nemá žádná metadata.
3. Karta do `obleceni.json`. Tohle udělá Claude z fotek cedulek:

```json
{ "id": "mikina-cerna", "typ": "mikina", "nazev": "Černá mikina", "barva": "cerna", "barvaHex": "#26262a",
  "material": "100 % bavlna", "obrazek": "img/mikina-cerna.png",
  "prani": { "teplota": 30, "susicka": false, "zehleni": "ne", "narub": true, "skupina": "tmave" },
  "pocasi": { "min": -30, "max": 20, "dest": true }, "limit": 4 }
```

- `typ`: `triko`, `mikina`, `bunda`, `kalhoty` nebo `boty`.
- `barva`: klíč z `BARVY` v `shared.js`. Neutrální barvy jdou ke všemu, výrazná smí být v outfitu jen jedna.
- `pocasi`: kus se nabízí, jen když je denní teplota mezi `min` a `max`. Při dešti jen kusy s `"dest": true`.
- `limit`: počet nošení do koše. Nepovinné, výchozí hodnoty: triko 1, mikina 4, kalhoty 8, bunda 30, boty se neperou.
- `zehleni`: `ne`, `nizka`, `stredni` nebo `vysoka`. `skupina`: `svetle` nebo `tmave`.

## Pravidla pickeru

- Pod 5 °C: bunda, mikina, triko, dlouhé kalhoty.
- 5–20 °C: mikina a triko. Když prší a je pod 15 °C, přidá i bundu.
- Nad 20 °C: jen triko.
- Teplota je průměr předpovědi mezi 8 a 20 h. Prší, když je někdy přes den pravděpodobnost aspoň 50 % nebo aspoň 0,5 mm za hodinu.
- Nabízí jen čisté kusy. Výběr jde přepsat ručně, zámek drží kus i přes „Znovu“.

## Zprovoznění

1. **GitHub Pages:** repo → Settings → Pages → Source: *Deploy from a branch*, větev `main`, složka `/ (root)`.
2. **Doména:** v DNS u `shotbylaro.eu` přidej záznam `CNAME outfit → shotbylaro.github.io`. Potom v Settings → Pages vyplň Custom domain `outfit.shotbylaro.eu` a zapni Enforce HTTPS.
   Vlastní doména je důležitá i kvůli bezpečnosti: na `shotbylaro.github.io` by token v localStorage viděly i ostatní tvoje Pages weby.
3. **Token:** GitHub → Settings → Developer settings → Fine-grained tokens → Generate.
   Repository access: *Only select repositories* → `cloth`. Permissions: *Contents: Read and write*. Token vlož v šatně do Nastavení.

## Soukromí

- Poloha se ukládá jen v prohlížeči (zaokrouhlená na ~1 km) a posílá se jen do Open-Meteo. V repu ani na webu není.
- „Dnes nosím tohle“ čeká v prohlížeči. Do veřejného `denik.json` se zapíše až po 20:00 nebo při otevření šatny další den.
  Záznam, který ještě čeká, je jen v tom prohlížeči, kde vznikl.
- Fotky jdou do repa jen jako vyříznutá PNG bez metadat.

Počasí: [Open-Meteo.com](https://open-meteo.com/) (CC BY 4.0).

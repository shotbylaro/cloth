// Denní zápis fitu do Google Tabulky (a volitelně do Google Kalendáře) a úklid webu po půlnoci. Běží v Google Apps Script, návod je v README.
// Vlastnost skriptu GITHUB_TOKEN = stejný token jako v šatně (repa cloth a cloth-data, Contents: Read and write).
const DATA = 'shotbylaro/cloth-data';
const WEB = 'shotbylaro/cloth';
const SATNA = 'https://outfit.shotbylaro.eu/satna.html';
const KALENDAR = 'Šatna';
const ZONA = 'Europe/Prague';
const DO_TABULKY = true; // každý den řádek v tabulce „Šatna – deník“ (skript si ji sám založí v tvém Google Disku)
const DO_KALENDARE = false; // true = navíc celodenní událost v kalendáři Šatna

// Spusť jednou ručně. Nastaví oba spouštěče a hned zapíše dnešní přehled.
function nastav() {
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('prehled').timeBased().everyDays(1).atHour(23).inTimezone(ZONA).create();
  ScriptApp.newTrigger('pulnoc').timeBased().everyDays(1).atHour(0).inTimezone(ZONA).create();
  prehled();
  if (DO_TABULKY) Logger.log(`Tabulka: ${tabulka().getParent().getUrl()}`);
}

function github(cesta, moznosti = {}) {
  const token = PropertiesService.getScriptProperties().getProperty('GITHUB_TOKEN');
  return UrlFetchApp.fetch(`https://api.github.com/repos/${cesta}`,
    { ...moznosti, headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github.raw+json' } });
}
const soubor = jmeno => JSON.parse(github(`${DATA}/contents/${jmeno}`).getContentText());

// Celodenní událost v kalendáři Šatna. V názvu kódy kusů (třeba „👕 MI2 KA1 BO1“, kódy jsou v šatníku),
// v popisu počasí, poznámka ze šatny, co jsi ten den měl v ostatních kalendářích (čas, název, místo) a odkaz na den v šatně.
function prehled() {
  const dnes = new Date();
  const datum = Utilities.formatDate(dnes, ZONA, 'yyyy-MM-dd');
  const den = soubor('denik.json').dny.find(d => d.datum === datum) ?? { kusy: [] };
  const obleceni = soubor('obleceni.json');
  if (DO_TABULKY && den.kusy.length) zapisRadky([{ datum, ...den }], obleceni);
  if (DO_KALENDARE) doKalendare(dnes, datum, den, obleceni);
}

function doKalendare(dnes, datum, den, obleceni) {
  const kody = Object.fromEntries(obleceni.map(k => [k.id, k.kod ?? k.id]));
  const kal = CalendarApp.getCalendarsByName(KALENDAR)[0] ?? CalendarApp.createCalendar(KALENDAR);
  const akce = CalendarApp.getAllOwnedCalendars().filter(c => c.getId() !== kal.getId())
    .flatMap(c => c.getEventsForDay(dnes))
    .sort((a, b) => a.getStartTime() - b.getStartTime())
    .map(e => `${e.isAllDayEvent() ? 'celý den' : Utilities.formatDate(e.getStartTime(), ZONA, 'H:mm')} ${e.getTitle()}`
      + (e.getLocation() ? ` (${e.getLocation()})` : ''));
  if (!den.kusy.length && !den.poznamka && !akce.length) return; // prázdný den se nezapisuje

  const p = den.pocasi;
  const popis = [
    p && `Počasí: ${p.t} °C${p.dest ? ', pršelo' : ''}`,
    den.poznamka && `Co jsem dělal: ${den.poznamka}`,
    akce.length && `V kalendáři:\n${akce.join('\n')}`,
    den.kusy.length && `Celý outfit v šatně: ${SATNA}#d-${datum}`,
  ].filter(Boolean).join('\n\n');
  kal.getEventsForDay(dnes).forEach(e => e.deleteEvent()); // znovu spuštěný přehled přepíše ten starý
  kal.createAllDayEvent(den.kusy.length ? `👕 ${den.kusy.map(id => kody[id] ?? id).join(' ')}` : '👕 bez fitu', dnes, { description: popis });
}

// ---------- Google Tabulka ----------
// Jeden řádek na den: datum, den v týdnu, kódy, názvy kusů, teplota, déšť, poznámka. Znovu spuštěný den přepíše svůj řádek.
const HLAVICKA = ['Datum', 'Den', 'Kódy', 'Co jsem měl na sobě', 'Teplota °C', 'Déšť', 'Poznámka'];
function tabulka() {
  const vlastnosti = PropertiesService.getScriptProperties();
  const id = vlastnosti.getProperty('TABULKA_ID');
  if (id) return SpreadsheetApp.openById(id).getSheets()[0];
  const nova = SpreadsheetApp.create('Šatna – deník');
  vlastnosti.setProperty('TABULKA_ID', nova.getId());
  const list = nova.getSheets()[0];
  list.setName('Deník').appendRow(HLAVICKA);
  list.getRange(1, 1, 1, HLAVICKA.length).setFontWeight('bold');
  list.setFrozenRows(1);
  return list;
}
function zapisRadky(dny, obleceni) {
  const mapa = Object.fromEntries(obleceni.map(k => [k.id, k]));
  const list = tabulka();
  const datumy = list.getRange(1, 1, list.getLastRow(), 1).getDisplayValues().map(r => r[0]);
  for (const d of dny) {
    const kusy = d.kusy.map(id => mapa[id]).filter(Boolean);
    const den = Utilities.formatDate(new Date(`${d.datum}T12:00:00`), ZONA, 'EEEE');
    const radek = [d.datum, den, kusy.map(k => k.kod ?? k.id).join(' '), kusy.map(k => k.nazev).join(', '),
      d.pocasi?.t ?? '', d.pocasi ? (d.pocasi.dest ? 'ano' : 'ne') : '', d.poznamka ?? ''];
    const i = datumy.indexOf(d.datum);
    if (i > 0) list.getRange(i + 1, 1, 1, radek.length).setValues([radek]);
    else { list.appendRow(radek); datumy.push(d.datum); }
  }
  list.getRange('A:A').setNumberFormat('@'); // datum jako text, ať ho Tabulky nepřevádějí
}
// Spusť ručně jednou: do tabulky zapíše všechny dny, co už v deníku jsou.
function doplnTabulku() {
  zapisRadky(soubor('denik.json').dny.filter(d => d.kusy.length), soubor('obleceni.json'));
  Logger.log(tabulka().getParent().getUrl());
}

// Po půlnoci nasadí web znovu, takže včerejší fit z webu zmizí úplně (i z dnes.json).
function pulnoc() {
  github(`${WEB}/dispatches`, { method: 'post', contentType: 'application/json', payload: JSON.stringify({ event_type: 'web' }) });
}

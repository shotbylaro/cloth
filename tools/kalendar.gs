// Denní přehled v Google Kalendáři a úklid webu po půlnoci. Běží v Google Apps Script, návod je v README.
// Vlastnost skriptu GITHUB_TOKEN = stejný token jako v šatně (repa cloth a cloth-data, Contents: Read and write).
const DATA = 'shotbylaro/cloth-data';
const WEB = 'shotbylaro/cloth';
const SATNA = 'https://outfit.shotbylaro.eu/satna.html';
const KALENDAR = 'Šatna';
const ZONA = 'Europe/Prague';

// Spusť jednou ručně. Nastaví oba spouštěče a hned zapíše dnešní přehled.
function nastav() {
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('prehled').timeBased().everyDays(1).atHour(23).inTimezone(ZONA).create();
  ScriptApp.newTrigger('pulnoc').timeBased().everyDays(1).atHour(0).inTimezone(ZONA).create();
  prehled();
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
  const kody = Object.fromEntries(soubor('obleceni.json').map(k => [k.id, k.kod ?? k.id]));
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

// Po půlnoci nasadí web znovu, takže včerejší fit z webu zmizí úplně (i z dnes.json).
function pulnoc() {
  github(`${WEB}/dispatches`, { method: 'post', contentType: 'application/json', payload: JSON.stringify({ event_type: 'web' }) });
}

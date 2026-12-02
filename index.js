// Veřejná stránka: jen dnešní fit. dnes.json a obrázky v f/ připraví při nasazení tools/web.mjs, nic dalšího tu není.
import { nactiJSON, postava } from './shared.js';

const $ = id => document.getElementById(id);
const PRAHA = { timeZone: 'Europe/Prague' };

const fit = await nactiJSON('dnes.json').catch(() => null);
// Fit platí jen ten den, pro který vyšel. Po půlnoci ho nasazení z webu smaže, do té doby ho schová tahle kontrola.
// Bez fitu stojí Roman v bílých trenkách (jsou součástí těla), nahý nikdy.
const dnesni = fit?.datum === new Date().toLocaleDateString('sv-SE', PRAHA);
// Instagram, kam se píše (zpráva se nedá předvyplnit, proto se zkopíruje a v chatu stačí vložit)
const IG = 'laromcino';
const TEN = { bunda: 'tu bundu', mikina: 'tu mikinu', triko: 'to triko', kalhoty: 'ty kalhoty' };
const KUS = { bunda: 'ta bunda', mikina: 'ta mikina', triko: 'to triko', kalhoty: 'ty kalhoty' };
const okno = $('ig-okno');
let odkryjDalsi = null;
function naKus(typ, dalsi) {
  const zprava = `Ahoj Romane! Koukám na tvůj dnešní fit na outfit.shotbylaro.eu. Kde máš ${TEN[typ]}? 👀`;
  $('ig-nadpis').textContent = `Líbí se ti ${KUS[typ]}?`;
  $('ig-zprava').textContent = zprava;
  $('ig-stav').textContent = '';
  $('ig-pod').hidden = !dalsi;
  odkryjDalsi = dalsi;
  okno.showModal();
}
$('ig-odkaz').href = `https://ig.me/m/${IG}`;
$('ig-odkaz').onclick = () => {
  navigator.clipboard?.writeText($('ig-zprava').textContent).then(() => ($('ig-stav').textContent = 'Zpráva je zkopírovaná, v chatu ji jen vlož.'), () => {});
};
$('ig-pod').onclick = () => { odkryjDalsi?.(); okno.close(); };
$('ig-zavrit').onclick = () => okno.close();
okno.addEventListener('click', e => { if (e.target === okno) okno.close(); }); // klik vedle okna ho zavře

$('fit').append(postava(dnesni ? fit.kusy : [], { naKus }));
$('cisla').textContent = new Date().toLocaleDateString('cs-CZ', { ...PRAHA, day: '2-digit', month: '2-digit', year: '2-digit' }).replace(/\. ?/g, '/').replace(/\/$/, '');
$('datum').textContent = new Date().toLocaleDateString('cs-CZ', { ...PRAHA, weekday: 'long', day: 'numeric', month: 'long' });


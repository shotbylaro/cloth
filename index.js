// Veřejná stránka: jen dnešní fit. dnes.json a obrázky v f/ připraví při nasazení tools/web.mjs, nic dalšího tu není.
import { nactiJSON, postava } from './shared.js';

const $ = id => document.getElementById(id);
const PRAHA = { timeZone: 'Europe/Prague' };

const fit = await nactiJSON('dnes.json').catch(() => null);
// Fit platí jen ten den, pro který vyšel. Po půlnoci ho nasazení z webu smaže, do té doby ho schová tahle kontrola.
// Bez fitu stojí Roman v bílých trenkách (jsou součástí těla), nahý nikdy.
const dnesni = fit?.datum === new Date().toLocaleDateString('sv-SE', PRAHA);
$('fit').append(postava(dnesni ? fit.kusy : []));
$('datum').textContent = new Date().toLocaleDateString('cs-CZ', { ...PRAHA, weekday: 'long', day: 'numeric', month: 'long' });


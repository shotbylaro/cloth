// Veřejná stránka: jen dnešní fit. dnes.json a obrázky v f/ připraví při nasazení tools/web.mjs, nic dalšího tu není.
import { nactiJSON, postava } from './shared.js';

const $ = id => document.getElementById(id);
const PRAHA = { timeZone: 'Europe/Prague' };
const klidne = matchMedia('(prefers-reduced-motion: reduce)').matches;
// deterministická náhoda, ať titul vypadá při každém načtení stejně
const rng = seed => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

ransom($('logo'));
const fit = await nactiJSON('dnes.json').catch(() => null);
// Fit platí jen ten den, pro který vyšel. Po půlnoci ho nasazení z webu smaže, do té doby ho schová tahle kontrola.
const dnesni = fit?.datum === new Date().toLocaleDateString('sv-SE', PRAHA);
$('fit').append(postava(dnesni ? fit.kusy : []));
$('bublina').hidden = dnesni;
$('datum').textContent = new Date().toLocaleDateString('cs-CZ', { ...PRAHA, weekday: 'long', day: 'numeric', month: 'long' });

// Titul z vystřižených písmen: každé jiný font, papír a natočení.
function ransom(el) {
  const text = el.textContent.trim();
  const r = rng(11);
  const FONTY = ['f-anton', 'f-abril', 'f-mono', 'f-fix', 'f-franklin'];
  const PAPIR = [['#fff', '#000'], ['#000', '#fff'], ['#ffe500', '#000'], ['#59c3f0', '#000'], ['#e8e6e1', '#000'], ['#ff3d7f', '#000']];
  el.innerHTML = `<span class="sr">${text}</span>`;
  let f = 0, p = 0, i = 0;
  for (const slovo of text.split(' ')) {
    const w = document.createElement('span');
    w.className = 'slovo';
    w.setAttribute('aria-hidden', 'true');
    for (const ch of slovo) {
      f = (f + 1 + Math.floor(r() * (FONTY.length - 1))) % FONTY.length;
      p = (p + 1 + Math.floor(r() * (PAPIR.length - 1))) % PAPIR.length;
      const c = document.createElement('span');
      c.className = `pismeno ${FONTY[f]}`;
      c.textContent = r() < 0.3 ? ch.toLocaleUpperCase('cs') : ch;
      const j = () => (r() * 9).toFixed(1);
      c.style.cssText = `--bg: ${PAPIR[p][0]}; --fg: ${PAPIR[p][1]}; --r: ${(r() * 14 - 7).toFixed(1)}deg; --y: ${(r() * .14 - .07).toFixed(2)}em;`
        + `--s: ${(0.88 + r() * 0.24).toFixed(2)}; --d: ${klidne ? 0 : i++ * 26}ms;`
        + `clip-path: polygon(${j()}% ${j()}%, ${100 - j()}% ${j()}%, ${100 - j()}% ${100 - j()}%, ${j()}% ${100 - j()}%)`;
      w.append(c);
    }
    el.append(w, ' ');
  }
}

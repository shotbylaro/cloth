import { REPO, DATA, TYPY, PRACKA_KG, BARVY, BARVA_HEX, nactiJSON, postava, pocasiText, ikonaPocasi, dnes, navrhy, barvyNaDnes, davky, noseno,
  limit, jeSpinavy, nejlepsiLook, trendKarta, coChybi, rozlozeno, cip, prekresli } from './shared.js';

const $ = id => document.getElementById(id);
// localStorage: token a poloha {lat, lon}. Nic z toho neodchází do repa.
const ls = {
  get: k => JSON.parse(localStorage.getItem(`satna.${k}`) ?? 'null'),
  set: (k, v) => (v == null ? localStorage.removeItem(`satna.${k}`) : localStorage.setItem(`satna.${k}`, JSON.stringify(v))),
};
const hlaska = text => {
  $('hlaska').textContent = text;
  clearTimeout(hlaska.t);
  hlaska.t = setTimeout(() => ($('hlaska').textContent = ''), 6000);
};
const chyba = e => hlaska(`⚠️ ${e.message}`);
const fmt = d => new Date(`${d}T12:00`).toLocaleDateString('cs-CZ', { weekday: 'short', day: 'numeric', month: 'numeric' });
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const ZEHLENI = { nizka: 'žehlit na •', stredni: 'žehlit na ••', vysoka: 'žehlit na •••' };

// ---------- GitHub API ----------
// Karty, deník, vkus i fotky jsou v soukromém repu DATA a šatna je čte i zapisuje tokenem.
// Bez tokenu na localhostu čte složku data/ (klon soukromého repa), ať jde šatna zkoušet. Zapisovat pak nejde.
const LOKALNE = ['localhost', '127.0.0.1'].includes(location.hostname) && !ls.get('token');
const api = (repo, cesta) => `https://api.github.com/repos/${repo}/${cesta}`;
const hlavicky = (accept = 'application/vnd.github+json') =>
  ({ Authorization: `Bearer ${ls.get('token')}`, Accept: accept, 'Content-Type': 'application/json' });
const z64 = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), c => c.charCodeAt(0)));
const do64 = s => { let b = ''; for (const x of new TextEncoder().encode(s)) b += String.fromCharCode(x); return btoa(b); };
class Zamceno extends Error {} // token chybí, vypršel nebo nemá přístup k repu

async function stahni(soubor) {
  if (LOKALNE) return { data: await nactiJSON(`data/${soubor}`), sha: null };
  const r = await fetch(api(DATA, `contents/${soubor}`), { headers: hlavicky(), cache: 'no-store' });
  if ([401, 403, 404].includes(r.status)) throw new Zamceno(`GitHub ${r.status}`); // k soukromému repu bez přístupu vrací 404
  if (!r.ok) throw new Error(`GitHub ${r.status}`);
  const j = await r.json();
  return { data: JSON.parse(z64(j.content)), sha: j.sha };
}

// Fotky kusů jsou soukromé, takže se stahují s tokenem a ukazují přes blob URL.
async function nactiObrazky(kusy) {
  await Promise.all(kusy.map(async k => {
    if (LOKALNE) return (k.obrazek = `data/${k.obrazek}`);
    const r = await fetch(api(DATA, `contents/${k.obrazek}`), { headers: hlavicky('application/vnd.github.raw+json') });
    // svg se v <img> ukáže jen se správným typem, png pozná prohlížeč i bez něj
    if (r.ok) k.obrazek = URL.createObjectURL(new Blob([await r.arrayBuffer()], { type: k.obrazek.endsWith('.svg') ? 'image/svg+xml' : 'image/png' }));
  }));
}

// Stáhne čerstvý deník, upraví ho a zapíše. Při souběžném zápisu (409) to zkusí znovu.
async function uprav(zmena, zprava) {
  if (!ls.get('token')) throw new Error('Bez tokenu se nic nezapíše.');
  for (let pokus = 0; pokus < 3; pokus++) {
    const { data, sha } = await stahni('denik.json');
    if (data.ukazka) { data.dny = []; data.vyprano = {}; delete data.ukazka; } // první ostrý zápis smaže ukázková data
    zmena(data);
    data.dny.sort((a, b) => a.datum.localeCompare(b.datum));
    const r = await fetch(api(DATA, 'contents/denik.json'), {
      method: 'PUT',
      headers: hlavicky(),
      body: JSON.stringify({ message: zprava, content: do64(JSON.stringify(data, null, 1) + '\n'), sha }),
    });
    if (r.ok) return data;
    if (r.status !== 409) throw new Error(`GitHub ${r.status} při zápisu`);
  }
  throw new Error('GitHub: souběžný zápis, zkus to znovu.');
}

// Spustí nasazení webu (GitHub Actions v repu cloth). To si ze soukromého repa vezme jen dnešní fit.
async function zverejni() {
  const r = await fetch(api(REPO, 'dispatches'), { method: 'POST', headers: hlavicky(), body: JSON.stringify({ event_type: 'web' }) });
  if (!r.ok) throw new Error(`V deníku to je, ale web se nespustil (GitHub ${r.status}). Token potřebuje přístup i k repu cloth.`);
}

async function vyprano(kusy) {
  denik = await uprav(data => {
    data.vyprano ??= {};
    for (const k of kusy) data.vyprano[k.id] = dnes();
  }, `vypráno: ${kusy.map(k => k.id).join(', ')}`);
  hlaska('Čisťoučké ✨');
  vykresli();
}

// ---------- stav ----------
let obleceni = [], mapa = {}, styl = {};
let piny = []; // looky z vlastních pinů
let looky = []; // při stejné shodě mají přednost vlastní piny
let denik = { dny: [], vyprano: {} };
let pocasi = null;
let outfit = {};
const zamcene = {};
let barvy = []; // barvy, na které mám dnes chuť
let nabidka = [], poradi = -1; // seřazené návrhy, po kterých jde „Znovu“
const NAHRADNI = { t: 10, dest: false };
const klic = o => Object.keys(TYPY).map(t => o[t]?.id ?? '').join();
const outfitDne = d => Object.fromEntries(d.kusy.map(id => mapa[id]).filter(Boolean).map(k => [k.typ, k]));

// ---------- počasí (Open-Meteo, bez klíče) ----------
async function nactiPocasi() {
  const p = ls.get('poloha');
  if (!p) return null;
  const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${p.lat}&longitude=${p.lon}`
    + '&hourly=temperature_2m,precipitation_probability,precipitation&daily=weather_code,temperature_2m_min,temperature_2m_max&timezone=auto&forecast_days=1');
  if (!r.ok) throw new Error(`Open-Meteo ${r.status}`);
  const { hourly: h, daily: d } = await r.json();
  const den = pole => pole.slice(8, 21); // 8–20 h, kdy jsem venku
  const teploty = den(h.temperature_2m);
  return {
    t: Math.round(teploty.reduce((a, b) => a + b, 0) / teploty.length),
    min: Math.round(d.temperature_2m_min[0]),
    max: Math.round(d.temperature_2m_max[0]),
    dest: den(h.precipitation_probability).some(x => x >= 50) || den(h.precipitation).some(x => x >= 0.5),
    kod: d.weather_code[0],
  };
}

// ---------- vykreslení ----------
function vykresliPocasi() {
  $('pocasi').innerHTML = pocasi
    ? `${ikonaPocasi(pocasi.kod)}<b>${pocasi.t} °C</b><span>${pocasiText(pocasi.kod)[1]}, přes den ${pocasi.min} až ${pocasi.max} °C${pocasi.dest ? ', <strong>bude pršet</strong>' : ''}. Průměr 8–20 h.</span>`
    : 'Bez polohy počítám s 10 °C a bez deště. Polohu nastavíš dole v Nastavení.';
}

// Nový výběr podle počasí, barev a zámků. Ukáže nejlepší návrh.
function vylosuj() {
  prepocitej();
  poradi = 0;
  outfit = { ...nabidka[0].outfit };
  vykresliPicker();
}
// Po ruční změně se návrhy přepočítají se zámky, ale ukázaný outfit zůstane.
function prepocitej() {
  nabidka = navrhy(obleceni, denik, pocasi ?? NAHRADNI, { zamcene, looky, barvy });
  poradi = -1;
}

const vzorky = kusy => Object.entries(kusy).map(([typ, barva]) =>
  `<span class="vzorek" style="background: ${BARVA_HEX[barva] ?? '#999'}" title="${TYPY[typ]?.nazev ?? typ}: ${BARVY[barva] ?? barva}"></span>`).join('');

// Trendy (co na ně máš), vlastní piny a co z pinů ve skříni chybí (typ + barva, kterou nemáš).
function vykresliVkus() {
  const maBarvu = b => obleceni.some(k => k.barva === b);
  $('vkus-trendy').innerHTML = (styl.trendy ?? []).map(t => `<li><b>${t.nazev}</b>${t.zdroj === 'stálice' ? ', stálice' : ` (${t.zdroj})`}: `
    + `${!t.musi || t.musi.some(maBarvu) ? 'na tohle šatník máš' : `nic na to nemáš (${t.musi.map(b => BARVY[b] ?? b).join(', ')})`}</li>`).join('');
  const chybi = {};
  for (const l of piny) {
    for (const [typ, barva] of Object.entries(l.kusy)) {
      if (!obleceni.some(k => k.typ === typ && k.barva === barva)) chybi[`${typ}|${barva}`] = (chybi[`${typ}|${barva}`] ?? 0) + 1;
    }
  }
  $('vkus-looky').innerHTML = piny.length
    ? piny.map(l => `<li>${vzorky(l.kusy)} ${l.popis}</li>`).join('')
    : '<li>Zatím žádné. Ulož fotky outfitů, co se ti líbí, do složky PINTEREST/ a Claude z nich udělá looky. Do té doby vybírám podle trendů.</li>';
  $('vkus-chybi').innerHTML = !piny.length ? '<li>Ukážu, až budou piny.</li>'
    : Object.entries(chybi).sort((a, b) => b[1] - a[1]).map(([k, n]) => {
      const [typ, barva] = k.split('|');
      return `<li>${vzorky({ [typ]: barva })} ${TYPY[typ]?.nazev ?? typ}, ${BARVY[barva] ?? barva}: na Pinterestu ${n}×, ve skříni nic takového</li>`;
    }).join('') || '<li>Všechno z pinů už ve skříni máš.</li>';
}

function vykresliPicker() {
  $('picker-postava').replaceChildren(postava(Object.values(outfit)));
  prekresli($('cipy'), [...new Set([...barvyNaDnes(obleceni, denik, pocasi ?? NAHRADNI), ...barvy])].map(b => cip(b, barvy.includes(b))).join(''));
  $('trend').innerHTML = trendKarta(nejlepsiLook(outfit, looky), 'Nic z trendů. Zkus Znovu nebo jinou barvu.');
  $('kusy').innerHTML = rozlozeno(outfit);
  $('chybi').textContent = coChybi(outfit, barvy, zamcene);
  $('sloty').replaceChildren(...Object.keys(TYPY).map(typ => {
    const zamceno = typ in zamcene;
    const li = document.createElement('li');
    li.innerHTML = `<span class="typ">${TYPY[typ].nazev}</span>`;
    const sel = document.createElement('select');
    sel.setAttribute('aria-label', TYPY[typ].nazev);
    sel.innerHTML = '<option value="">— nic —</option>' + obleceni.filter(k => k.typ === typ).map(k =>
      `<option value="${k.id}"${outfit[typ]?.id === k.id ? ' selected' : ''}>${k.nazev}${jeSpinavy(k, denik) ? ' (v koši)' : ''}</option>`).join('');
    sel.onchange = () => { outfit[typ] = zamcene[typ] = mapa[sel.value] ?? null; prepocitej(); vykresliPicker(); };
    const b = document.createElement('button');
    b.className = 'zamek';
    b.textContent = zamceno ? '🔒' : '🔓';
    b.setAttribute('aria-pressed', zamceno);
    b.setAttribute('aria-label', `${zamceno ? 'Odemknout' : 'Zamknout'}: ${TYPY[typ].nazev}`);
    b.onclick = () => { if (zamceno) delete zamcene[typ]; else zamcene[typ] = outfit[typ] ?? null; prepocitej(); vykresliPicker(); };
    li.append(sel, b);
    return li;
  }));
}

const poznamky = ({ prani: p }) =>
  [p.narub && 'naruby', p.susicka ? 'sušička OK' : 'nesušit v sušičce', ZEHLENI[p.zehleni]].filter(Boolean).join(', ');

function vykresliKos() {
  const seznam = davky(obleceni, denik);
  if (!seznam.length) { $('kos').innerHTML = '<p>Koš je prázdný. Zázrak.</p>'; return; }
  $('kos').replaceChildren(...seznam.map(dv => {
    const svetle = dv.skupina === 'svetle';
    const el = document.createElement('div');
    el.className = 'davka';
    el.innerHTML = `<span class="dymo${svetle ? ' svetle' : ''}">${dv.teplota} °C, ${svetle ? 'světlé' : 'tmavé'}</span>
      <div class="bar"><i style="width: ${Math.min(100, (dv.kg / PRACKA_KG) * 100)}%"></i></div>
      <p>${dv.kg.toFixed(1)} z ${PRACKA_KG} kg. ${dv.kg >= PRACKA_KG ? '<b>Plná pračka, jdi na to!</b>' : 'Na plnou pračku to ještě nestačí.'}</p>
      <ul>${dv.kusy.map(k => `<li><img src="${k.obrazek}" alt=""><span>${k.nazev}</span><small>${poznamky(k)}</small></li>`).join('')}</ul>`;
    const b = document.createElement('button');
    b.className = 'tag';
    b.style.setProperty('--c', 'var(--zelena)');
    b.textContent = 'Vypráno';
    b.onclick = () => vyprano(dv.kusy).catch(chyba);
    el.append(b);
    return el;
  }), Object.assign(document.createElement('p'), { textContent: 'Věci na 60 °C klidně přihoď do 40 °C pračky.' }));
}

// Celá historie od nejnovějšího dne. id="d-YYYY-MM-DD" je cíl odkazu z přehledu v kalendáři.
function vykresliDenik() {
  $('denik').innerHTML = denik.dny.length ? [...denik.dny].reverse().map(d => `<li id="d-${d.datum}"><b>${fmt(d.datum)}</b>
    ${d.poznamka ? `<p>${esc(d.poznamka)}</p>` : ''}${rozlozeno(outfitDne(d))}</li>`).join('') : '<li>Zatím prázdný.</li>';
}

function vykresliSatnik() {
  $('satnik').innerHTML = obleceni.map(k => {
    const l = limit(k);
    const stav = l == null ? 'nepere se' : jeSpinavy(k, denik) ? '<span class="v-kosi">v koši</span>' : `${noseno(k, denik)}/${l}× od praní`;
    return `<li><img src="${k.obrazek}" alt=""><span>${k.kod ? `<b>${k.kod}</b> ` : ''}${k.nazev}</span><small>${stav}</small></li>`;
  }).join('');
}

const vykresli = () => { vykresliKos(); vykresliDenik(); vykresliSatnik(); };

// ---------- ovládání ----------
$('b-znovu').onclick = () => {
  const ted = klic(outfit);
  const dalsi = [...nabidka.slice(poradi + 1), ...nabidka.slice(0, poradi + 1)].find(n => klic(n.outfit) !== ted);
  if (!dalsi) return hlaska('Jiná možnost z čistých věcí není.');
  poradi = nabidka.indexOf(dalsi);
  outfit = { ...dalsi.outfit };
  vykresliPicker();
};
$('cipy').addEventListener('click', e => {
  const b = e.target.closest('.cip');
  if (!b) return;
  barvy = barvy.includes(b.dataset.k) ? barvy.filter(x => x !== b.dataset.k) : [...barvy, b.dataset.k];
  vylosuj();
});
// Zapíše dnešek do soukromého deníku a hned pustí nasazení webu. Poznámka ke dni zůstane.
$('b-nosim').onclick = async () => {
  const kusy = Object.values(outfit).filter(Boolean).map(k => k.id);
  if (!kusy.length) return hlaska('Nahatý ven nepůjdeš.');
  try {
    denik = await uprav(data => {
      const den = data.dny.find(d => d.datum === dnes());
      data.dny = [...data.dny.filter(d => d.datum !== dnes()), { ...den, datum: dnes(), kusy, pocasi }];
    }, `deník: ${dnes()}`);
    vykresli();
    await zverejni();
    hlaska('Zapsáno. Na webu to bude asi za minutu ✔');
  } catch (e) { chyba(e); }
};
$('f-poznamka').onsubmit = async e => {
  e.preventDefault();
  const text = $('poznamka').value.trim();
  try {
    denik = await uprav(data => {
      const den = data.dny.find(d => d.datum === dnes());
      if (den) den.poznamka = text || undefined; // prázdná poznámka se smaže
      else if (text) data.dny.push({ datum: dnes(), kusy: [], poznamka: text });
    }, `deník: poznámka ${dnes()}`);
    hlaska('Poznámka uložená ✔');
    vykresliDenik();
  } catch (err) { chyba(err); }
};

async function ulozPolohu(lat, lon) {
  ls.set('poloha', { lat: +lat.toFixed(2), lon: +lon.toFixed(2) }); // ~1 km přesnost na počasí stačí
  $('poloha').value = '';
  $('poloha-stav').textContent = 'Poloha uložená ✓';
  pocasi = await nactiPocasi().catch(e => (chyba(e), null));
  vykresliPocasi();
  vylosuj();
}
$('b-poloha').onclick = () => navigator.geolocation.getCurrentPosition(
  p => ulozPolohu(p.coords.latitude, p.coords.longitude),
  e => hlaska(`Polohu nemám: ${e.message}`));
$('b-poloha-ulozit').onclick = () => {
  const [lat, lon] = $('poloha').value.split(',').map(Number);
  if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) return hlaska('Zadej to jako „50.08, 14.42“.');
  ulozPolohu(lat, lon);
};
$('poloha-stav').textContent = ls.get('poloha') ? 'Poloha uložená ✓' : 'Poloha není nastavená.';

// ---------- zámek ----------
function zamkni(text = '') {
  $('obsah').hidden = true;
  $('prihlaseni').hidden = false;
  $('token-stav').textContent = text;
  $('token').focus();
}
$('f-prihlaseni').onsubmit = e => {
  e.preventDefault();
  ls.set('token', $('token').value.trim());
  otevri().catch(chyba);
};
$('b-zamknout').onclick = () => { ls.set('token', null); location.reload(); };

async function otevri() {
  try {
    const [o, d, s] = await Promise.all([stahni('obleceni.json'), stahni('denik.json'), stahni('styl.json').catch(() => ({ data: {} }))]);
    obleceni = o.data;
    denik = d.data;
    styl = s.data;
  } catch (e) {
    if (!(e instanceof Zamceno)) throw e;
    ls.set('token', null);
    return zamkni(`Token nesedí, vypršel, nebo nemá přístup k repu ${DATA} (${e.message}).`);
  }
  mapa = Object.fromEntries(obleceni.map(k => [k.id, k]));
  piny = styl.looky ?? [];
  looky = [...piny, ...(styl.trendy ?? [])];
  await nactiObrazky(obleceni);
  $('prihlaseni').hidden = true;
  $('obsah').hidden = false;
  $('poznamka').value = denik.dny.find(d => d.datum === dnes())?.poznamka ?? '';
  pocasi = await nactiPocasi().catch(e => (chyba(e), null));
  vykresliPocasi();
  vylosuj();
  vykresli();
  vykresliVkus();
  // den z odkazu v kalendáři (:target na prvek vložený až po načtení nesedí, proto třída)
  const cil = location.hash && document.getElementById(location.hash.slice(1));
  if (cil) { cil.classList.add('cil'); cil.scrollIntoView(); }
}

// ---------- start ----------
if (ls.get('token') || LOKALNE) otevri().catch(chyba);
else zamkni();

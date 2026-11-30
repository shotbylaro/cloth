import { REPO, TYPY, PRACKA_KG, nactiJSON, postava, pocasiText, dnes, vyber, davky, noseno, limit, jeSpinavy } from './shared.js';

const $ = id => document.getElementById(id);
// localStorage: token, poloha {lat, lon}, cekajici [den] – nic z toho neodchází do repa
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
const ZEHLENI = { nizka: 'žehlit na •', stredni: 'žehlit na ••', vysoka: 'žehlit na •••' };

// ---------- GitHub API (zápis denik.json) ----------
const API = `https://api.github.com/repos/${REPO}/contents/denik.json`;
const hlavicky = () => ({ Authorization: `Bearer ${ls.get('token')}`, Accept: 'application/vnd.github+json' });
const z64 = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), c => c.charCodeAt(0)));
const do64 = s => { let b = ''; for (const x of new TextEncoder().encode(s)) b += String.fromCharCode(x); return btoa(b); };

async function stahni() {
  const r = await fetch(API, { headers: hlavicky(), cache: 'no-store' });
  if (!r.ok) throw new Error(`GitHub ${r.status}${r.status === 401 ? ': špatný token' : ''}`);
  const j = await r.json();
  return { data: JSON.parse(z64(j.content)), sha: j.sha };
}

// Stáhne čerstvý deník, upraví ho a zapíše. Při souběžném zápisu (409) to zkusí znovu.
async function uprav(zmena, zprava) {
  if (!ls.get('token')) throw new Error('Chybí GitHub token (Nastavení dole).');
  for (let pokus = 0; pokus < 3; pokus++) {
    const { data, sha } = await stahni();
    if (data.ukazka) { data.dny = []; data.vyprano = {}; delete data.ukazka; } // první ostrý zápis smaže ukázková data
    zmena(data);
    const r = await fetch(API, {
      method: 'PUT',
      headers: hlavicky(),
      body: JSON.stringify({ message: zprava, content: do64(JSON.stringify(data, null, 1) + '\n'), sha }),
    });
    if (r.ok) return data;
    if (r.status !== 409) throw new Error(`GitHub ${r.status} při zápisu`);
  }
  throw new Error('GitHub: souběžný zápis, zkus to znovu.');
}

// ---------- stav ----------
const obleceni = await nactiJSON('obleceni.json').catch(e => (chyba(e), []));
const mapa = Object.fromEntries(obleceni.map(k => [k.id, k]));
let denik = { dny: [], vyprano: {} };
let pocasi = null;
let outfit = {};
const zamcene = {};
const NAHRADNI = { t: 10, dest: false };

// Záznam „dnes nosím“ čeká v prohlížeči a do veřejného repa jde až ve 20:00 nebo další den.
const cekajici = () => ls.get('cekajici') ?? [];
const muzeVen = d => d.datum < dnes() || new Date().getHours() >= 20;
const vse = () => {
  const c = cekajici();
  const dny = [...denik.dny.filter(d => !c.some(x => x.datum === d.datum)), ...c];
  return { ...denik, dny: dny.sort((a, b) => a.datum.localeCompare(b.datum)) };
};

async function zverejni(hned = false) {
  const fronta = cekajici().filter(d => hned || muzeVen(d));
  if (!fronta.length || !ls.get('token')) return;
  denik = await uprav(data => {
    data.dny = data.dny.filter(d => !fronta.some(f => f.datum === d.datum)).concat(fronta)
      .sort((a, b) => a.datum.localeCompare(b.datum));
  }, `deník: ${fronta.map(d => d.datum).join(', ')}`);
  ls.set('cekajici', cekajici().filter(d => !fronta.some(f => f.datum === d.datum)));
  hlaska('Zveřejněno na webu ✔');
  vykresli();
}

async function vyprano(kusy) {
  denik = await uprav(data => {
    data.vyprano ??= {};
    for (const k of kusy) data.vyprano[k.id] = dnes();
  }, `vypráno: ${kusy.map(k => k.id).join(', ')}`);
  hlaska('Čisťoučké ✨');
  vykresli();
}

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
  if (!pocasi) { $('pocasi').innerHTML = '<p>Nastav polohu dole. Zatím počítám s 10 °C bez deště.</p>'; return; }
  const [ikona, popis] = pocasiText(pocasi.kod);
  $('pocasi').innerHTML = `<div class="velke">${pocasi.t} °C</div>
    <p>${ikona} ${popis} · ${pocasi.min} až ${pocasi.max} °C${pocasi.dest ? ' · <b>bude pršet</b>' : ''}</p>
    <p>Průměr přes den (8–20 h).</p>`;
}

function vylosuj() {
  outfit = vyber(obleceni, vse(), pocasi ?? NAHRADNI, zamcene);
  vykresliPicker();
}

function vykresliPicker() {
  const d = vse();
  $('picker-postava').replaceChildren(postava(Object.values(outfit)));
  $('sloty').replaceChildren(...Object.keys(TYPY).map(typ => {
    const zamceno = typ in zamcene;
    const li = document.createElement('li');
    li.innerHTML = `<span class="typ">${TYPY[typ].nazev}</span>`;
    const sel = document.createElement('select');
    sel.setAttribute('aria-label', TYPY[typ].nazev);
    sel.innerHTML = '<option value="">— nic —</option>' + obleceni.filter(k => k.typ === typ).map(k =>
      `<option value="${k.id}"${outfit[typ]?.id === k.id ? ' selected' : ''}>${k.nazev}${jeSpinavy(k, d) ? ' (v koši)' : ''}</option>`).join('');
    sel.onchange = () => { outfit[typ] = zamcene[typ] = mapa[sel.value] ?? null; vykresliPicker(); };
    const b = document.createElement('button');
    b.className = 'zamek';
    b.textContent = zamceno ? '🔒' : '🔓';
    b.setAttribute('aria-pressed', zamceno);
    b.setAttribute('aria-label', `${zamceno ? 'Odemknout' : 'Zamknout'}: ${TYPY[typ].nazev}`);
    b.onclick = () => { if (zamceno) delete zamcene[typ]; else zamcene[typ] = outfit[typ] ?? null; vykresliPicker(); };
    li.append(sel, b);
    return li;
  }));
}

function vykresliStav() {
  const c = cekajici().map(d => fmt(d.datum)).join(', ');
  $('stav').textContent = !c ? '' : ls.get('token')
    ? `⏳ Čeká na zveřejnění: ${c}. Na web to půjde ve 20:00 nebo při dalším otevření šatny.`
    : `⏳ Zapsáno jen v tomhle prohlížeči (${c}). Bez tokenu se to na web nedostane.`;
}

const poznamky = ({ prani: p }) =>
  [p.narub && 'naruby', p.susicka ? 'sušička OK' : 'nesušit v sušičce', ZEHLENI[p.zehleni]].filter(Boolean).join(' · ');

function vykresliKos() {
  const seznam = davky(obleceni, vse());
  if (!seznam.length) { $('kos').innerHTML = '<p>Koš je prázdný. Zázrak.</p>'; return; }
  $('kos').replaceChildren(...seznam.map(dv => {
    const svetle = dv.skupina === 'svetle';
    const el = document.createElement('div');
    el.className = 'davka';
    el.innerHTML = `<span class="stitek" style="--c: ${svetle ? 'var(--paper)' : 'var(--ink)'}; --t: ${svetle ? 'var(--ink)' : 'var(--yellow)'}">${dv.teplota} °C · ${svetle ? 'světlé' : 'tmavé'}</span>
      <div class="bar"><i style="width: ${Math.min(100, (dv.kg / PRACKA_KG) * 100)}%"></i></div>
      <p>${dv.kg.toFixed(1)} / ${PRACKA_KG} kg · ${dv.kg >= PRACKA_KG ? '<b>plná pračka, jdi na to!</b>' : 'na plnou pračku to ještě nestačí'}</p>
      <ul>${dv.kusy.map(k => `<li><img src="${k.obrazek}" alt=""><span>${k.nazev}</span><small>${poznamky(k)}</small></li>`).join('')}</ul>`;
    const b = document.createElement('button');
    b.className = 'stitek';
    b.style.setProperty('--c', 'var(--green)');
    b.textContent = 'Vypráno ✓';
    b.onclick = () => vyprano(dv.kusy).catch(chyba);
    el.append(b);
    return el;
  }), Object.assign(document.createElement('p'), { textContent: 'Věci na 60 °C klidně přihoď do 40 °C pračky.' }));
}

function vykresliDenik() {
  const c = cekajici();
  const dny = vse().dny.slice(-14).reverse();
  $('denik').innerHTML = dny.length ? dny.map(d => `<li><b>${fmt(d.datum)}</b>${c.some(x => x.datum === d.datum) ? ' <span class="cekani">čeká</span>' : ''}<br>
    ${d.kusy.map(id => mapa[id]?.nazev ?? id).join(', ')}</li>`).join('') : '<li>Zatím prázdný.</li>';
}

function vykresliSatnik() {
  const d = vse();
  $('satnik').innerHTML = obleceni.map(k => {
    const l = limit(k);
    const stav = l == null ? 'nepere se' : jeSpinavy(k, d) ? '<span class="v-kosi">v koši</span>' : `${noseno(k, d)}/${l}× od praní`;
    return `<li><img src="${k.obrazek}" alt=""><span>${k.nazev}</span><small>${stav}</small></li>`;
  }).join('');
}

const vykresli = () => { vykresliStav(); vykresliKos(); vykresliDenik(); vykresliSatnik(); };

// ---------- ovládání ----------
$('b-znovu').onclick = vylosuj;
$('b-nosim').onclick = () => {
  const kusy = Object.values(outfit).filter(Boolean).map(k => k.id);
  if (!kusy.length) return hlaska('Nahatý ven nepůjdeš.');
  ls.set('cekajici', [...cekajici().filter(d => d.datum !== dnes()), { datum: dnes(), kusy, pocasi }]);
  hlaska('Zapsáno ✔');
  vykresli();
  zverejni().catch(chyba);
};
$('b-zverejnit').onclick = () => zverejni(true).catch(chyba);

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

$('b-token').onclick = async () => {
  const t = $('token').value.trim();
  if (!t) return;
  ls.set('token', t);
  $('token').value = '';
  try {
    denik = (await stahni()).data;
    $('token-stav').textContent = 'Token funguje ✓';
    vykresli();
    await zverejni();
  } catch (e) {
    $('token-stav').textContent = `Token nefunguje: ${e.message}`;
  }
};
$('b-token-smazat').onclick = () => { ls.set('token', null); $('token-stav').textContent = 'Token smazán.'; vykresliStav(); };
$('token-stav').textContent = ls.get('token') ? 'Token uložený ✓' : 'Token chybí, bez něj se nic nezapíše.';

// ---------- start ----------
if (ls.get('token')) {
  try { denik = (await stahni()).data; } catch (e) { chyba(e); denik = await nactiJSON('denik.json').catch(() => denik); }
} else {
  denik = await nactiJSON('denik.json').catch(e => (chyba(e), denik));
}
pocasi = await nactiPocasi().catch(e => (chyba(e), null));
vykresliPocasi();
vylosuj();
vykresli();
zverejni().catch(chyba);
setInterval(() => zverejni().catch(chyba), 60_000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') zverejni().catch(chyba); });

import { nahledFitu, REPO, DATA, TYPY, PRACKA_KG, BARVY, BARVA_HEX, vrstvyNavic, nactiJSON, postava, pocasiText, ikonaPocasi, dnes, navrhy, barvyNaDnes, davky, noseno,
  potrebneTypy, sedi, limit, jeSpinavy, nejlepsiLook, trendKarta, coChybi, rozlozeno, cip, prekresli } from './shared.js';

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
const KATEGORIE = { spodni: 'spodní vrstva', tricka: 'triko', 'tricka-fav': 'oblíbené triko', 'mikiny-top': 'mikina top', 'mikiny-mid': 'mikina mid', kalhoty: 'kalhoty', kosile: 'košile', bundy: 'bunda' };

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
async function blobUrl(cesta) {
  if (LOKALNE) return `data/${cesta}`;
  const r = await fetch(api(DATA, `contents/${cesta}`), { headers: hlavicky('application/vnd.github.raw+json') });
  if (!r.ok) throw new Error(`GitHub ${r.status}: ${cesta}`);
  // svg se v <img> ukáže jen se správným typem, png pozná prohlížeč i bez něj
  return URL.createObjectURL(new Blob([await r.arrayBuffer()], { type: cesta.endsWith('.svg') ? 'image/svg+xml' : 'image/png' }));
}
// Všechny svg kusů jedním GraphQL dotazem místo stovky REST požadavků. Co nevyjde (nebo není svg), dojde po jednom.
async function nactiSvg(cesty) {
  if (LOKALNE || !cesty.length) return {};
  const [vlastnik, jmeno] = DATA.split('/');
  const pole = cesty.map((c, i) => `f${i}: object(expression: ${JSON.stringify('HEAD:' + c)}) { ... on Blob { text } }`).join('\n');
  const r = await fetch('https://api.github.com/graphql', { method: 'POST', headers: hlavicky(), body: JSON.stringify({ query: `{ repository(owner: "${vlastnik}", name: "${jmeno}") { ${pole} } }` }) });
  const repo = r.ok ? (await r.json()).data?.repository : null;
  return Object.fromEntries(cesty.map((c, i) => [c, repo?.[`f${i}`]?.text]).filter(([, t]) => t)
    .map(([c, t]) => [c, URL.createObjectURL(new Blob([t], { type: 'image/svg+xml' }))]));
}
async function nactiObrazky(kusy) {
  const hotove = await nactiSvg([...new Set(kusy.map(k => k.obrazek).filter(c => c.endsWith('.svg')))]).catch(() => ({}));
  await Promise.all(kusy.map(async k => { k.obrazek = hotove[k.obrazek] ?? await blobUrl(k.obrazek).catch(() => k.obrazek); }));
}

// Stáhne čerstvý soubor (výchozí deník), upraví ho a zapíše. Při souběžném zápisu (409) to zkusí znovu.
async function uprav(zmena, zprava, soubor = 'denik.json') {
  if (!ls.get('token')) throw new Error('Bez tokenu se nic nezapíše.');
  for (let pokus = 0; pokus < 3; pokus++) {
    const { data, sha } = await stahni(soubor);
    if (soubor === 'denik.json') {
      if (data.ukazka) { data.dny = []; data.vyprano = {}; delete data.ukazka; } // první ostrý zápis smaže ukázková data
      zmena(data);
      data.dny.sort((a, b) => a.datum.localeCompare(b.datum));
    } else zmena(data);
    // obleceni.json je řádek na kartu, ať zůstane čitelný diff
    const text = soubor === 'obleceni.json' ? '[\n' + data.map(k => '  ' + JSON.stringify(k)).join(',\n') + '\n]\n' : JSON.stringify(data, null, 1) + '\n';
    const r = await fetch(api(DATA, `contents/${soubor}`), {
      method: 'PUT',
      headers: hlavicky(),
      body: JSON.stringify({ message: zprava, content: do64(text), sha }),
    });
    if (r.ok) return data;
    if (r.status !== 409) throw new Error(`GitHub ${r.status} při zápisu`);
  }
  throw new Error('GitHub: souběžný zápis, zkus to znovu.');
}

// Náhled odkazu (og:image): obrázek dnešního fitu do og/dnes.png. Web ho vezme, jen když má den og: true.
async function nahrajNahled(kusy) {
  const png = (await nahledFitu(kusy)).toDataURL('image/png').split(',')[1];
  const url = api(DATA, 'contents/og/dnes.png');
  const r = await fetch(url, { headers: hlavicky(), cache: 'no-store' });
  const sha = r.ok ? (await r.json()).sha : undefined;
  const w = await fetch(url, { method: 'PUT', headers: hlavicky(), body: JSON.stringify({ message: `náhled: ${dnes()}`, content: png, sha }) });
  if (!w.ok) throw new Error(`GitHub ${w.status} při zápisu náhledu`);
}

// Spustí nasazení webu (GitHub Actions v repu cloth). To si ze soukromého repa vezme jen dnešní fit.
async function zverejni() {
  const r = await fetch(api(REPO, 'dispatches'), { method: 'POST', headers: hlavicky(), body: JSON.stringify({ event_type: 'web' }) });
  if (!r.ok) throw new Error(`V deníku to je, ale web se nespustil (GitHub ${r.status}). Token potřebuje přístup i k repu cloth.`);
}

async function vyprano(kusy) {
  denik = await uprav(data => {
    data.vyprano ??= {};
    for (const k of kusy) { data.vyprano[k.id] = dnes(); delete data.dokose?.[k.id]; }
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
const MAX_BAREV = 3;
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
  $('vkus-odkaz').innerHTML = styl.pinterest ? `Nástěnka s tipy: <a href="${styl.pinterest}" target="_blank" rel="noopener">Pinterest</a>. Co tam přidáš, Claude přepíše do looků.` : '';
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
  $('b-bez-barev').hidden = !barvy.length;
  $('trend').innerHTML = trendKarta(nejlepsiLook(outfit, looky), 'Nic z trendů. Zkus Znovu nebo jinou barvu.');
  // nákupní seznam: u každého kusu zámek (zůstane při „Znovu“) a „jiný“ (vymění jen tenhle kus, ostatní nechá)
  $('kusy').innerHTML = `<ul class="seznam-fitu">${Object.keys(TYPY).filter(typ => typ in outfit && obleceni.some(k => k.typ === typ)).map(typ => {
    const k = outfit[typ], z = typ in zamcene;
    return `<li>${k ? `<button type="button" class="ukaz" data-id="${k.id}"><img src="${k.obrazek}" data-id="${k.id}" alt=""><span><b>${k.kod}</b> ${k.nazev}</span></button>` : `<span class="bez-kusu">${TYPY[typ].nazev}: nic</span>`}
      <button type="button" class="zamek" data-zamek-fit="${typ}" aria-pressed="${z}" aria-label="${z ? 'Odemknout' : 'Zamknout'}: ${TYPY[typ].nazev}">${z ? '🔒' : '🔓'}</button>
      <button type="button" class="jiny" data-jiny="${typ}">jiný</button>
      <button type="button" class="jiny" data-rucne="${typ}" aria-expanded="${rucne === typ}">ručně</button>
      ${rucne === typ ? `<div class="pas-kusu rucne-pas">${obleceni.filter(x => x.typ === typ).map(x => `<button type="button" class="volba${jeSpinavy(x, denik) ? ' v-kosi-kus' : ''}" data-vyber-fit="${x.id}"
        aria-pressed="${k?.id === x.id}" title="${x.nazev}"><img src="${x.obrazek}" data-id="${x.id}" alt=""><b>${x.kod}</b></button>`).join('')}</div>` : ''}</li>`;
  }).join('')}</ul>`;
  const navic = vrstvyNavic(obleceni, denik, pocasi ?? NAHRADNI, outfit);
  $('vrstvy').innerHTML = navic.length ? `<h3>Vrstvy navíc</h3><ul>${navic.map(v => `<li>${v}</li>`).join('')}</ul>` : '';
  // typ, který ve skříni vůbec není (třeba boty bez fotek), se nehlásí jako chybějící
  const nemam = Object.fromEntries(Object.keys(TYPY).filter(t => !obleceni.some(k => k.typ === t)).map(t => [t, null]));
  $('chybi').textContent = coChybi(outfit, barvy, { ...nemam, ...zamcene });
  vykresliSloty();
  vykresliChecklist();
}

// Ruční výběr: kusy po kategoriích jako obrázky (text je u 127 kusů nerozeznatelný). Klik vybere a zamkne kus.
const PORADI_KAT = ['bundy', 'mikiny-top', 'mikiny-mid', 'tricka-fav', 'tricka', 'kosile', 'kalhoty'];
function vykresliSloty() {
  const posun = Object.fromEntries([...$('sloty').querySelectorAll('.pas-kusu')].map(p => [p.dataset.kat, p.scrollLeft]));
  $('sloty').innerHTML = Object.keys(TYPY).filter(typ => obleceni.some(k => k.typ === typ)).map(typ => {
    const zamceno = typ in zamcene;
    const skupiny = Object.entries(Object.groupBy(obleceni.filter(k => k.typ === typ), k => k.kategorie ?? typ))
      .sort(([a], [b]) => (PORADI_KAT.indexOf(a) + 1 || 99) - (PORADI_KAT.indexOf(b) + 1 || 99));
    return `<section class="slot"><div class="slot-hlava"><h3>${TYPY[typ].nazev}</h3>
      <button type="button" class="zamek" data-zamek="${typ}" aria-pressed="${zamceno}" aria-label="${zamceno ? 'Odemknout' : 'Zamknout'}: ${TYPY[typ].nazev}">${zamceno ? '🔒' : '🔓'}</button>
      <button type="button" class="volba-nic" data-typ="${typ}" aria-pressed="${outfit[typ] === null}">bez ${TYPY[typ].nazev.toLowerCase()}</button></div>`
      + skupiny.map(([kat, kusy]) => `<p class="slot-kat">${KATEGORIE[kat] ?? TYPY[typ].nazev} <small>${kusy.length}</small></p>
      <div class="pas-kusu" data-kat="${kat}">${kusy.map(k => `<button type="button" class="volba${jeSpinavy(k, denik) ? ' v-kosi-kus' : ''}" data-typ="${typ}" data-vyber="${k.id}"
        aria-pressed="${outfit[typ]?.id === k.id}" title="${k.nazev}${jeSpinavy(k, denik) ? ' (v koši)' : ''}"><img src="${k.obrazek}" data-id="${k.id}" alt=""><b>${k.kod}</b></button>`).join('')}</div>`).join('')
      + '</section>';
  }).join('');
  for (const p of $('sloty').querySelectorAll('.pas-kusu')) p.scrollLeft = posun[p.dataset.kat] ?? 0;
}
$('sloty').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.zamek) {
    const typ = b.dataset.zamek;
    if (typ in zamcene) delete zamcene[typ]; else zamcene[typ] = outfit[typ] ?? null;
  } else {
    const typ = b.dataset.typ;
    outfit[typ] = zamcene[typ] = mapa[b.dataset.vyber] ?? null;
  }
  prepocitej();
  vykresliPicker();
});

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
      <ul>${dv.kusy.map(k => `<li><img src="${k.obrazek}" data-id="${k.id}" alt=""><span>${k.nazev}</span><small>${poznamky(k)}</small></li>`).join('')}</ul>`;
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

// Šatník: všechno v jednom seznamu, nebo tlačítkem rozdělené podle typu (pamatuje si prohlížeč).
function vykresliSatnik() {
  const rozdelit = !!ls.get('rozdelit');
  $('b-rozdelit').setAttribute('aria-pressed', rozdelit);
  $('b-rozdelit').textContent = rozdelit ? 'Všechno dohromady' : 'Rozdělit podle typu';
  const polozka = k => {
    const l = limit(k);
    const stav = l == null ? 'nepere se' : jeSpinavy(k, denik) ? '<span class="v-kosi">v koši</span>' : `${noseno(k, denik)}/${l}× od praní`;
    return `<li><button type="button" class="ukaz" data-id="${k.id}" aria-label="Skutečná fotka: ${k.nazev}"><img src="${k.obrazek}" data-id="${k.id}" alt=""></button>`
      + `<span>${k.kod ? `<b>${k.kod}</b> ` : ''}${k.znacka ? `${k.znacka} ` : ''}${k.nazev}</span><small>${KATEGORIE[k.kategorie] ?? TYPY[k.typ].nazev}, ${stav}</small></li>`;
  };
  $('satnik').innerHTML = rozdelit
    ? Object.keys(TYPY).filter(typ => obleceni.some(k => k.typ === typ)).map(typ => {
      const skupiny = Object.entries(Object.groupBy(obleceni.filter(k => k.typ === typ), k => k.kategorie ?? typ));
      return skupiny.map(([kat, kusy]) => `<li class="satnik-nadpis">${KATEGORIE[kat] ?? TYPY[typ].nazev} <small>${kusy.length}</small></li>${kusy.map(polozka).join('')}`).join('');
    }).join('')
    : obleceni.map(polozka).join('');
}
$('b-rozdelit').onclick = () => { ls.set('rozdelit', !ls.get('rozdelit') || null); vykresliSatnik(); };

// Tipy: rada ke dni, zapomenuté kusy (střídají se každý den) a pár čísel. Všechno jen tady, na web nic z toho nejde.
const losDne = id => [...(id + dnes())].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const posledni = id => denik.dny.findLast(d => d.kusy.includes(id))?.datum ?? '';
function serie() {
  const zapsane = new Set(denik.dny.filter(d => d.kusy.length).map(d => d.datum));
  const den = new Date();
  if (!zapsane.has(dnes(den))) den.setDate(den.getDate() - 1);
  let n = 0;
  while (zapsane.has(dnes(den))) { n++; den.setDate(den.getDate() - 1); }
  return n;
}
function vykresliTipy() {
  const p = pocasi ?? NAHRADNI;
  const tipy = [
    p.dest && 'Bude pršet: bunda s kapucí a tmavé kalhoty, cákance na nich nejsou vidět.',
    p.t < 0 && 'Mrzne. Vrstvi: triko, mikina mid a navrch bunda.',
    p.t > 20 && 'Teplo: světlé triko a světlé kalhoty, tmavé se na slunci pečou.',
    davky(obleceni, denik).some(d => d.kg >= PRACKA_KG) && 'Máš na plnou pračku, mrkni do koše.',
    serie() >= 2 && `Zapisuješ ${serie()} dní v řadě. Drž to.`,
  ].filter(Boolean);
  $('tip-dne').innerHTML = (tipy.length ? tipy : ['Nic extra. Vyber barvu, na kterou máš chuť, a jdi.']).map(t => `<li>${t}</li>`).join('');
  const zapomenute = obleceni.filter(k => potrebneTypy(p.t, p.dest).includes(k.typ) && sedi(k, p) && !jeSpinavy(k, denik))
    .sort((a, b) => posledni(a.id).localeCompare(posledni(b.id)) || !!b.oblibene - !!a.oblibene || losDne(a.id) - losDne(b.id)).slice(0, 5);
  $('tip-zapomenute').innerHTML = zapomenute.map(k => `<li>${rozlozeno({ [k.typ]: k })}<small>${posledni(k.id) ? `naposledy ${fmt(posledni(k.id))}` : 'ještě nikdy'}</small>`
    + `<button type="button" class="vzit" data-vzit="${k.id}">Vzít dnes</button></li>`).join('') || '<li>Všechno čisté už nedávno bylo venku.</li>';
  const od30 = dnes(new Date(Date.now() - 30 * 864e5));
  const pocty = {};
  for (const d of denik.dny.filter(d => d.datum >= od30)) for (const id of d.kusy) pocty[id] = (pocty[id] ?? 0) + 1;
  const top = Object.entries(pocty).filter(([id]) => mapa[id]).sort((a, b) => b[1] - a[1]).slice(0, 3);
  const kategorie = Object.entries(Object.groupBy(obleceni, k => KATEGORIE[k.kategorie] ?? TYPY[k.typ].nazev)).map(([n, s]) => `${n} ${s.length}`).join(', ');
  $('tip-cisla').innerHTML = [
    `${obleceni.length} kusů: ${kategorie}.`,
    `V koši ${obleceni.filter(k => jeSpinavy(k, denik)).length}, oblíbených triček ${obleceni.filter(k => k.oblibene).length}.`,
    top.length ? `Nejvíc za 30 dní: ${top.map(([id, n]) => `<b>${mapa[id].kod}</b> ${mapa[id].nazev} ${n}×`).join(', ')}.` : 'Nejnošenější kusy ukážu, až bude deník plnější.',
    `Nikdy nenošených: ${obleceni.filter(k => !posledni(k.id)).length}.`,
  ].map(t => `<li>${t}</li>`).join('');
}
$('tip-zapomenute').addEventListener('click', e => {
  const k = mapa[e.target.closest('.vzit')?.dataset.vzit];
  if (!k) return;
  outfit[k.typ] = zamcene[k.typ] = k;
  prepocitej();
  vykresliPicker();
  document.querySelector('.k-rano').scrollIntoView();
  hlaska(`${k.kod} ${k.nazev} je zamčený v outfitu 🔒`);
});

const vykresli = () => { vykresliGalerie(); vykresliKos(); vykresliDenik(); vykresliSatnik(); vykresliTipy(); };

// Skutečné fotky bez pozadí jsou jen tady v šatně, všude jinde je kresba. Fotka je velká (~1 MB), stahuje se až když je potřeba.
const fotoUrl = async k => (k.fotoUrl ??= k.foto ? await blobUrl(k.foto) : k.obrazek);

// Přepínač „Skutečné fotky“: kresba se vymění za fotku, až když je obrázek na obrazovce. Bez obnovení stránky, fit zůstane.
// Platí i pro postavu, fotky na ní sedí jen přibližně (každý kus je nafocený v jiné poloze).
const vidim = new IntersectionObserver(zaznamy => zaznamy.forEach(async z => {
  if (!z.isIntersecting) return;
  vidim.unobserve(z.target);
  const k = mapa[z.target.dataset.id];
  const url = k && await fotoUrl(k).catch(() => null);
  if (url && ls.get('fotky')) { z.target.src = url; z.target.dataset.foto = '1'; }
}), { rootMargin: '300px' });
const sleduj = () => { if (ls.get('fotky')) $('obsah').querySelectorAll('img[data-id]:not([data-foto])').forEach(i => vidim.observe(i)); };
new MutationObserver(sleduj).observe($('obsah'), { childList: true, subtree: true });
$('b-fotky').checked = !!ls.get('fotky');
// na mobilu je stejný přepínač i dole v liště, ať se nemusí jezdit nahoru
const fotkyDole = () => $('b-fotky-dole').setAttribute('aria-pressed', $('b-fotky').checked);
fotkyDole();
$('b-fotky').addEventListener('change', fotkyDole);
$('b-fotky-dole').onclick = () => { $('b-fotky').checked = !$('b-fotky').checked; $('b-fotky').dispatchEvent(new Event('change')); };
$('b-fotky').onchange = () => {
  ls.set('fotky', $('b-fotky').checked || null);
  if ($('b-fotky').checked) return sleduj();
  vidim.disconnect();
  for (const i of $('obsah').querySelectorAll('img[data-foto]')) { i.src = mapa[i.dataset.id]?.obrazek ?? i.src; delete i.dataset.foto; }
};

// Klik na kus ukáže skutečnou fotku i bez přepínače.
$('obsah').addEventListener('click', async e => {
  const k = mapa[e.target.closest('.ukaz')?.dataset.id];
  if (!k) return;
  try {
    $('foto-img').src = await fotoUrl(k);
    $('foto-popis').innerHTML = `<b>${k.kod}</b> ${k.znacka ? `${k.znacka} ` : ''}${k.nazev}${k.popis ? `<span class="popis-kusu">${k.popis}</span>` : ''}<small>${KATEGORIE[k.kategorie] ?? TYPY[k.typ].nazev}`
      + `${k.material ? `, ${k.material}` : ''}, praní ${k.prani.teplota} °C</small>`;
    $('b-do-kose').dataset.id = k.id;
    $('b-do-kose').disabled = jeSpinavy(k, denik);
    $('b-do-kose').textContent = jeSpinavy(k, denik) ? 'Je v koši' : 'Do koše';
    $('b-spodni').dataset.id = k.id;
    $('b-spodni').hidden = !['triko', 'spodni'].includes(k.typ) || k.kategorie === 'kosile';
    $('b-spodni').textContent = k.typ === 'spodni' ? 'Zpátky mezi trička' : 'Dát do spodní vrstvy';
    $('foto').showModal();
  } catch (err) { chyba(err); }
});

// Ruční „Do koše“ (třeba propocené triko dřív, než vyprší limit).
$('b-do-kose').onclick = async () => {
  const k = mapa[$('b-do-kose').dataset.id];
  try {
    denik = await uprav(data => { (data.dokose ??= {})[k.id] = dnes(); }, `do koše: ${k.id}`);
    $('foto').close();
    hlaska(`${k.kod} ${k.nazev} je v koši 🧺`);
    vykresli();
    prepocitej();
    vykresliPicker();
  } catch (e) { chyba(e); }
};

// Spodní (nultá) vrstva: kus se přesune z trik do vlastní skupiny a picker ho dává pod triko, když je zima.
$('b-spodni').onclick = async () => {
  const k = mapa[$('b-spodni').dataset.id];
  const doSpodni = k.typ === 'triko';
  const prepni = c => {
    if (doSpodni) Object.assign(c, { typ: 'spodni', kategoriePuvodni: c.kategorie, kategorie: 'spodni' });
    else { Object.assign(c, { typ: 'triko', kategorie: c.kategoriePuvodni ?? 'tricka' }); delete c.kategoriePuvodni; }
  };
  try {
    await uprav(data => { const c = data.find(x => x.id === k.id); if (c) prepni(c); }, `${k.id}: ${doSpodni ? 'spodní vrstva' : 'zpátky mezi trička'}`, 'obleceni.json');
    prepni(k);
    for (const t of Object.keys(TYPY)) if (outfit[t]?.id === k.id || zamcene[t]?.id === k.id) { delete outfit[t]; delete zamcene[t]; }
    $('foto').close();
    hlaska(doSpodni ? `${k.kod} je teď spodní vrstva 🩲` : `${k.kod} je zase mezi tričky`);
    vykresli();
    prepocitej();
    vykresliPicker();
  } catch (e) { chyba(e); }
};

// Zámek, „jiný“ a „ručně“ (výběr jen toho kusu, vybraný se zamkne) přímo v seznamu fitu.
let rucne = null; // typ, u kterého je otevřený ruční výběr
$('kusy').addEventListener('click', e => {
  const z = e.target.closest('[data-zamek-fit]')?.dataset.zamekFit;
  if (z) {
    if (z in zamcene) delete zamcene[z]; else zamcene[z] = outfit[z] ?? null;
    prepocitej();
    return vykresliPicker();
  }
  const r = e.target.closest('[data-rucne]')?.dataset.rucne;
  if (r) { rucne = rucne === r ? null : r; return vykresliPicker(); }
  const vyber = mapa[e.target.closest('[data-vyber-fit]')?.dataset.vyberFit];
  if (vyber) { outfit[vyber.typ] = zamcene[vyber.typ] = vyber; rucne = null; prepocitej(); return vykresliPicker(); }
  const typ = e.target.closest('[data-jiny]')?.dataset.jiny;
  if (!typ) return;
  // ostatní kusy dočasně zamknout, ať se mění jen tenhle; vybere nejlepší jinou kombinaci podle barev a trendů
  const drz = Object.fromEntries(Object.keys(outfit).filter(t => t !== typ).map(t => [t, outfit[t]]));
  const jine = navrhy(obleceni, denik, pocasi ?? NAHRADNI, { zamcene: drz, looky, barvy }).filter(n => n.outfit[typ]?.id !== outfit[typ]?.id);
  if (!jine.length) return hlaska(`Jiný ${TYPY[typ].nazev.toLowerCase()} z čistých věcí k tomu není.`);
  outfit[typ] = jine[Math.floor(Math.random() * Math.min(3, jine.length))].outfit[typ];
  if (typ in zamcene) zamcene[typ] = outfit[typ];
  prepocitej();
  vykresliPicker();
});

// Na počítači je karta trendu plovoucí okno: chytneš ji za lištu a přesuneš, „–“ ji zmenší. Pozice se pamatuje.
{
  const okno = $('trend-okno');
  const pozice = ls.get('okno');
  if (pozice) Object.assign(okno.style, { left: `${pozice.x}px`, top: `${pozice.y}px`, right: 'auto', bottom: 'auto' });
  okno.classList.toggle('zmensene', !!ls.get('okno-mini'));
  $('okno-lista').addEventListener('pointerdown', e => {
    if (e.target.closest('button') || !matchMedia('(min-width: 861px)').matches) return;
    const r = okno.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
    const tah = m => {
      const x = Math.max(0, Math.min(innerWidth - r.width, m.clientX - dx)), y = Math.max(0, Math.min(innerHeight - 40, m.clientY - dy));
      Object.assign(okno.style, { left: `${x}px`, top: `${y}px`, right: 'auto', bottom: 'auto' });
    };
    const pust = () => { removeEventListener('pointermove', tah); const q = okno.getBoundingClientRect(); ls.set('okno', { x: q.left, y: q.top }); };
    addEventListener('pointermove', tah);
    addEventListener('pointerup', pust, { once: true });
  });
  $('b-okno-mini').onclick = () => { ls.set('okno-mini', !ls.get('okno-mini') || null); okno.classList.toggle('zmensene', !!ls.get('okno-mini')); };
}

// ---------- ranní checklist ----------
// Kusy dnešního fitu a věci s sebou. Odškrtnutí platí jen dnes (satna.check), vlastní věci se pamatují (satna.veci).
const ZAKLAD = ['Klíče', 'Peněženka', 'Mobil', 'Sluchátka'];
const hotovo = () => { const c = ls.get('check'); return c?.datum === dnes() ? c.hotovo : []; };
function vykresliChecklist() {
  const p = pocasi ?? NAHRADNI;
  const vlastni = ls.get('veci') ?? [];
  const veci = [...ZAKLAD, ...vlastni, p.dest && 'Deštník', p.t < 3 && 'Rukavice a čepice', p.kod === 0 && p.t > 18 && 'Sluneční brýle'].filter(Boolean);
  const h = hotovo();
  const radek = (klic, text) => `<label><input type="checkbox" data-check="${esc(klic)}"${h.includes(klic) ? ' checked' : ''}> ${text}</label>`;
  $('check-fit').innerHTML = Object.keys(TYPY).map(t => outfit[t]).filter(Boolean)
    .map(k => `<li>${radek(k.id, `<b>${k.kod}</b> ${k.nazev}`)}<button type="button" class="vymenit" data-typ="${k.typ}">vyměnit</button></li>`).join('');
  $('check-veci').innerHTML = veci.map(v => `<li>${radek(v, esc(v))}`
    + `${vlastni.includes(v) ? `<button type="button" class="smazat-vec" data-vec="${esc(v)}" aria-label="Smazat: ${esc(v)}">✕</button>` : ''}</li>`).join('');
}
$('checklist').addEventListener('change', e => {
  const k = e.target.dataset.check;
  if (k == null) return;
  const h = hotovo().filter(x => x !== k);
  if (e.target.checked) h.push(k);
  ls.set('check', { datum: dnes(), hotovo: h });
  if ([...$('checklist').querySelectorAll('input[type=checkbox]')].every(i => i.checked)) hlaska('Všechno máš, můžeš vyrazit ✔');
});
$('checklist').addEventListener('click', e => {
  const typ = e.target.closest('.vymenit')?.dataset.typ;
  if (typ) {
    document.querySelector('details.upravit').open = true;
    $('sloty').querySelector(`[data-zamek="${typ}"]`)?.closest('.slot').scrollIntoView({ block: 'start' });
    return;
  }
  const vec = e.target.closest('.smazat-vec')?.dataset.vec;
  if (vec) { ls.set('veci', (ls.get('veci') ?? []).filter(v => v !== vec)); vykresliChecklist(); }
});
$('f-vec').onsubmit = e => {
  e.preventDefault();
  const v = $('nova-vec').value.trim();
  if (!v) return;
  ls.set('veci', [...new Set([...(ls.get('veci') ?? []), v])]);
  $('nova-vec').value = '';
  vykresliChecklist();
};

// ---------- galerie outfitů ----------
// Uložené outfity jsou v deníku (denik.outfity): s „na“ je to fit připravený na ten den, s „oblibeny“ trvalý oblíbený.
// Web z deníku bere jen dnešní den, takže galerie zůstává soukromá.
const zitra = () => { const d = new Date(); d.setDate(d.getDate() + 1); return dnes(d); };
const kusyFitu = () => Object.values(outfit).filter(Boolean).map(k => k.id);
const pripraveny = datum => (denik.outfity ?? []).find(o => o.na === datum);

function vykresliGalerie() {
  // staré připravené, které nejsou oblíbené, už nejsou potřeba
  const fity = (denik.outfity ?? []).filter(o => o.oblibeny || (o.na ?? '') >= dnes())
    .sort((a, b) => (a.na ?? '9').localeCompare(b.na ?? '9'));
  const el = $('galerie');
  if (!fity.length) { el.innerHTML = '<li class="drobne">Zatím prázdno. Slož fit nahoře a dej „Na zítra“ nebo ♥.</li>'; return; }
  el.replaceChildren(...fity.map(o => {
    const li = document.createElement('li');
    const kusy = o.kusy.map(id => mapa[id]).filter(Boolean);
    const spinave = kusy.filter(k => jeSpinavy(k, denik));
    li.append(postava(kusy));
    li.insertAdjacentHTML('beforeend', `<p><b>${o.na ? (o.na === dnes() ? 'na dnešek' : `na ${fmt(o.na)}`) : 'oblíbený'}</b>
      ${kusy.map(k => k.kod).join(' ')}${spinave.length ? `<br><span class="spinave">v koši: ${spinave.map(k => k.kod).join(' ')}</span>` : ''}</p>
      <div class="radek">
        <button type="button" data-oblect="${o.id}">Obléct</button>
        <button type="button" data-srdce="${o.id}" aria-pressed="${!!o.oblibeny}" aria-label="Oblíbený">♥</button>
        <button type="button" data-smazat="${o.id}" aria-label="Smazat outfit">✕</button>
      </div>`);
    return li;
  }));
}

// Načte uložený fit do pickeru a zamkne ho, ať ho Znovu nepřepíše.
function oblect(o) {
  for (const t of Object.keys(TYPY)) { delete zamcene[t]; delete outfit[t]; }
  for (const k of o.kusy.map(id => mapa[id]).filter(Boolean)) outfit[k.typ] = zamcene[k.typ] = k;
  prepocitej();
  vykresliPicker();
  $('picker-postava').scrollIntoView({ behavior: 'smooth', block: 'center' });
}

async function ulozFit(zmena, zprava, text) {
  try {
    denik = await uprav(data => { data.outfity ??= []; zmena(data.outfity, data); }, zprava);
    vykresliGalerie();
    hlaska(text);
  } catch (e) { chyba(e); }
}
$('b-na-zitra').onclick = () => {
  const kusy = kusyFitu(), na = zitra();
  if (!kusy.length) return hlaska('Nejdřív něco vyber.');
  ulozFit((fity, data) => {
    // na jeden den jen jeden připravený fit, dřívější (když není oblíbený) zmizí
    data.outfity = fity.flatMap(o => o.na !== na ? [o] : o.oblibeny ? [{ ...o, na: undefined }] : []);
    data.outfity.push({ id: `${Date.now()}`, kusy, na });
  }, `outfit na ${na}`, `Připraveno na ${fmt(na)}. Ráno ho tu najdeš ✔`);
};
$('b-do-galerie').onclick = () => {
  const kusy = kusyFitu();
  if (!kusy.length) return hlaska('Nejdřív něco vyber.');
  const k = kusy.join();
  if ((denik.outfity ?? []).some(o => o.oblibeny && o.kusy.join() === k)) return hlaska('Tenhle už v oblíbených je ♥');
  ulozFit(fity => fity.push({ id: `${Date.now()}`, kusy, oblibeny: true }), 'oblíbený outfit', 'Uloženo mezi oblíbené ♥');
};
$('galerie').addEventListener('click', e => {
  const b = e.target.closest('button');
  const id = b?.dataset.oblect ?? b?.dataset.srdce ?? b?.dataset.smazat;
  const o = id && denik.outfity?.find(x => x.id === id);
  if (!o) return;
  if (b.dataset.oblect) return oblect(o);
  if (b.dataset.srdce) return ulozFit(fity => { const x = fity.find(f => f.id === id); if (x) x.oblibeny = !x.oblibeny || undefined; },
    'oblíbený outfit', o.oblibeny ? 'Z oblíbených pryč' : 'Uloženo mezi oblíbené ♥');
  ulozFit((fity, data) => { data.outfity = fity.filter(f => f.id !== id); }, 'smazaný outfit', 'Smazáno');
});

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
  // nejvýš MAX_BAREV, čtvrtá vybraná vyhodí tu nejstarší
  barvy = barvy.includes(b.dataset.k) ? barvy.filter(x => x !== b.dataset.k) : [...barvy, b.dataset.k].slice(-MAX_BAREV);
  vylosuj();
});
$('b-bez-barev').onclick = () => { barvy = []; vylosuj(); $('cipy').querySelector('.cip')?.focus(); };
// Zapíše dnešek do soukromého deníku a hned pustí nasazení webu. Poznámka ke dni zůstane.
$('b-nosim').onclick = async () => {
  const kusy = Object.values(outfit).filter(Boolean).map(k => k.id);
  if (!kusy.length) return hlaska('Nahatý ven nepůjdeš.');
  try {
    // náhled je bonus: když se nepovede, web ukáže výchozí obrázek
    let chybaNahledu = '';
    const og = await nahrajNahled(Object.values(outfit).filter(Boolean)).then(() => true, e => { chybaNahledu = ` Náhled odkazu se nenahrál (${e.message}).`; return undefined; });
    denik = await uprav(data => {
      const den = data.dny.find(d => d.datum === dnes());
      data.dny = [...data.dny.filter(d => d.datum !== dnes()), { ...den, datum: dnes(), kusy, pocasi, og }];
    }, `deník: ${dnes()}`);
    vykresli();
    await zverejni();
    hlaska('Zapsáno. Na webu to bude asi za minutu ✔' + chybaNahledu);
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

// Nová poloha: zelený text s krátkým bliknutím, ať je vidět, že se opravdu uložila.
function potvrdPolohu(text) {
  const el = $('poloha-stav');
  el.textContent = text;
  el.classList.remove('potvrzeno');
  void el.offsetWidth; // restart animace i při druhém uložení za sebou
  el.classList.add('potvrzeno');
}
async function ulozPolohu(lat, lon) {
  ls.set('poloha', { lat: +lat.toFixed(2), lon: +lon.toFixed(2) }); // ~1 km přesnost na počasí stačí
  $('poloha').value = '';
  potvrdPolohu('Poloha uložená ✓');
  pocasi = await nactiPocasi().catch(e => (chyba(e), null));
  vykresliPocasi();
  vylosuj();
  vykresliTipy();
}
$('b-poloha').onclick = () => navigator.geolocation.getCurrentPosition(
  p => ulozPolohu(p.coords.latitude, p.coords.longitude),
  e => hlaska(`Polohu nemám: ${e.message}`));
// Poloha: souřadnice, nebo název místa („Jihlava“, „Praha 5“). Název se dohledá přes geokódování Open-Meteo.
async function najdiMisto(text) {
  for (const dotaz of [text, text.replace(/[\s\d-]+$/, '')]) {
    if (!dotaz) continue;
    const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(dotaz)}&count=1&language=cs&format=json`);
    const m = r.ok ? (await r.json()).results?.[0] : null;
    if (m) return m;
  }
  return null;
}
$('b-poloha-ulozit').onclick = async () => {
  const text = $('poloha').value.trim();
  const [lat, lon] = text.split(',').map(Number);
  if (Math.abs(lat) <= 90 && Math.abs(lon) <= 180) return ulozPolohu(lat, lon);
  if (!text) return hlaska('Napiš město, třeba Jihlava, nebo souřadnice „50.08, 14.42“.');
  try {
    const m = await najdiMisto(text);
    if (!m) return hlaska(`„${text}“ jsem nenašel. Zkus jen město, třeba Praha.`);
    await ulozPolohu(m.latitude, m.longitude);
    potvrdPolohu(`Poloha uložená ✓ (${m.name}${m.admin1 ? `, ${m.admin1}` : ''})`);
  } catch (e) { chyba(e); }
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
  // počasí a obrázky najednou, ne po sobě
  const p = nactiPocasi().catch(e => (chyba(e), null));
  await nactiObrazky(obleceni);
  $('prihlaseni').hidden = true;
  $('obsah').hidden = false;
  $('poznamka').value = denik.dny.find(d => d.datum === dnes())?.poznamka ?? '';
  pocasi = await p;
  vykresliPocasi();
  vylosuj();
  // fit připravený od včera má přednost před losováním
  const pripr = pripraveny(dnes());
  if (pripr) { oblect(pripr); window.scrollTo(0, 0); hlaska('Tohle sis připravil včera. Sedí? Dej „Dnes nosím tohle“.'); }
  vykresli();
  vykresliVkus();
  // den z odkazu v kalendáři (:target na prvek vložený až po načtení nesedí, proto třída)
  const cil = location.hash && document.getElementById(location.hash.slice(1));
  if (cil) { cil.classList.add('cil'); cil.scrollIntoView(); }
}

// ---------- start ----------
if (ls.get('token') || LOKALNE) otevri().catch(chyba);
else zamkni();

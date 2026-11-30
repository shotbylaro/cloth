// Sdílená logika pro veřejnou stránku i šatnu. Při importu nesahá na DOM, takže jde testovat v Node.

export const REPO = 'shotbylaro/cloth';
export const HLAVA = 'img/roman-hlava.svg'; // až bude fotka hlavy, přepiš na img/roman-hlava.png

// Pořadí klíčů = pořadí typů v UI. limit = kolikrát obléct, než jde kus do koše.
export const TYPY = {
  bunda:   { nazev: 'Bunda',   limit: 30,   kg: 1.2 },
  mikina:  { nazev: 'Mikina',  limit: 4,    kg: 0.6 },
  triko:   { nazev: 'Triko',   limit: 1,    kg: 0.2 },
  kalhoty: { nazev: 'Kalhoty', limit: 8,    kg: 0.7 },
  boty:    { nazev: 'Boty',    limit: null, kg: 0 }, // boty se neperou
};
export const PRACKA_KG = 4; // od kolika kg suchého prádla to je „plná pračka“
// Světle modrá (oxfordka) se v pánském šatníku chová jako neutrální.
export const NEUTRALNI = ['bila', 'cerna', 'seda', 'bezova', 'tmave-modra', 'svetle-modra', 'denim', 'hneda', 'khaki', 'olivova'];
export const BARVY = { bila: 'bílá', cerna: 'černá', seda: 'šedá', bezova: 'béžová', 'tmave-modra': 'tmavě modrá',
  'svetle-modra': 'světle modrá', denim: 'denim', hneda: 'hnědá', khaki: 'khaki', olivova: 'olivová', zluta: 'žlutá',
  ruzova: 'růžová', cervena: 'červená', zelena: 'zelená', modra: 'modrá', oranzova: 'oranžová', fialova: 'fialová' };
// Odstín pro barvy, které nemají vlastní kus (trendy, looky z Pinterestu, výběr barev).
export const BARVA_HEX = { bila: '#f4f2ec', cerna: '#1d1d1f', seda: '#9a9ca3', bezova: '#d9c4a0', 'tmave-modra': '#2b2f4a',
  'svetle-modra': '#a8c8ea', denim: '#4f74a8', hneda: '#7a4e2d', khaki: '#a89f6a', olivova: '#6b7041', zluta: '#ffd21f',
  ruzova: '#ff7eb6', cervena: '#e0322b', zelena: '#2fa84f', modra: '#2f6fe0', oranzova: '#ff8a1f', fialova: '#8a5cd6' };

export const dnes = (d = new Date()) => d.toLocaleDateString('sv-SE'); // sv-SE = YYYY-MM-DD v místním čase

export async function nactiJSON(cesta) {
  const r = await fetch(`${cesta}?t=${Date.now()}`, { cache: 'no-store' });
  if (!r.ok) throw new Error(`${cesta}: HTTP ${r.status}`);
  return r.json();
}

export const limit = k => k.limit ?? TYPY[k.typ].limit;

// Kolikrát byl kus oblečen od posledního praní.
export function noseno(kus, denik) {
  const od = denik.vyprano?.[kus.id] ?? '';
  return denik.dny.filter(d => d.datum > od && d.kusy.includes(kus.id)).length;
}

export const jeSpinavy = (kus, denik) => limit(kus) != null && noseno(kus, denik) >= limit(kus);

export function potrebneTypy(t, dest) {
  const typy = ['triko', 'kalhoty', 'boty'];
  if (t <= 20) typy.push('mikina'); // 15–20 °C zadání neřeší, bereme lehkou mikinu
  if (t < 5 || (dest && t < 15)) typy.push('bunda');
  return typy;
}

export const sedi = (kus, { t, dest }) =>
  t >= kus.pocasi.min && t <= kus.pocasi.max && (!dest || kus.pocasi.dest);

// Neutrální barvy jdou ke všemu, výrazná smí být v outfitu jen jedna.
export const barvySedi = kusy => new Set(kusy.filter(k => !NEUTRALNI.includes(k.barva)).map(k => k.barva)).size <= 1;

// Vkus. Trendy (styl.json → trendy) i looky z vlastních pinů (styl.json → looky) mají stejný tvar:
// { id, nazev?, popis, zdroj?, data?, musi?: [barvy], kusy: { typ: barva | [barvy] } }.
// Porovnávají se jen typy, které outfit má. Sedí barva = 1 bod, barva z palety looku, ale u jiného typu = 0,25.
// Když look nějakou barvu vyžaduje (musi) a outfit žádnou z nich nemá, shoda je 0.
export function shoda(outfit, look) {
  if (look.musi && !Object.values(outfit).some(k => k && look.musi.includes(k.barva))) return 0;
  const paleta = new Set(Object.values(look.kusy).flat());
  let body = 0, max = 0;
  for (const [typ, barvy] of Object.entries(look.kusy)) {
    if (!(typ in outfit)) continue;
    max += 1;
    const k = outfit[typ];
    if (k && [].concat(barvy).includes(k.barva)) body += 1;
    else if (k && paleta.has(k.barva)) body += 0.25;
  }
  return max ? body / max : 0;
}

// Při stejné shodě vyhrává dřívější look, proto jsou v styl.json nejdřív konkrétní trendy a obecné stálice až na konci.
export const nejlepsiLook = (outfit, looky = []) => looky.reduce((a, look) => {
  const s = shoda(outfit, look);
  return s > a.shoda ? { look, shoda: s } : a;
}, { look: null, shoda: 0 });

// Všechny outfity z čistých kusů, které sedí na počasí a mají max jednu výraznou barvu, od nejlepšího:
// nejvíc vybraných barev (na co mám chuť), pak nejvyšší shoda s trendem nebo pinem, pak trend z Pinterestu před stálicí.
// Stejně dobré jsou v náhodném pořadí, takže „Znovu“ jde po seznamu a pokaždé ukáže něco jiného.
// Vrací jen outfity s největším možným počtem vybraných barev, aby „Znovu“ na barvy nezapomnělo.
// zamcene: { typ: kus | null } – zamčený kus zůstane i mimo počasí, null znamená „tenhle typ dnes nechci“.
// shortcut: zkouší všechny kombinace; do ~100 tisíc (20 trik × 10 mikin × 5 bund × 10 kalhot × 5 bot) je to chvilka, větší šatník losovat.
export function navrhy(obleceni, denik, pocasi, { zamcene = {}, looky = [], barvy = [], rnd = Math.random } = {}) {
  let kombinace = [{}];
  for (const typ of new Set([...potrebneTypy(pocasi.t, pocasi.dest), ...Object.keys(zamcene)])) {
    const m = typ in zamcene ? [zamcene[typ]] : obleceni.filter(k => k.typ === typ && sedi(k, pocasi) && !jeSpinavy(k, denik));
    kombinace = kombinace.flatMap(o => (m.length ? m : [null]).map(k => ({ ...o, [typ]: k })));
  }
  const sedici = kombinace.filter(o => barvySedi(Object.values(o).filter(Boolean)));
  const serazene = (sedici.length ? sedici : kombinace.slice(0, 1)).map(outfit => {
    const ma = new Set(Object.values(outfit).filter(Boolean).map(k => k.barva));
    const nej = nejlepsiLook(outfit, looky);
    return { outfit, ...nej, barvy: barvy.filter(b => ma.has(b)).length, pinterest: !!nej.look && nej.look.zdroj !== 'stálice', los: rnd() };
  }).sort((a, b) => b.barvy - a.barvy || b.shoda - a.shoda || b.pinterest - a.pinterest || a.los - b.los);
  return serazene.filter(n => n.barvy === serazene[0].barvy);
}

// Barvy, ze kterých jde dnes vybírat: čisté kusy, které sedí na počasí a jejich typ je dnes potřeba. V pořadí BARVY.
export function barvyNaDnes(obleceni, denik, pocasi) {
  const typy = potrebneTypy(pocasi.t, pocasi.dest);
  const ma = new Set(obleceni.filter(k => typy.includes(k.typ) && sedi(k, pocasi) && !jeSpinavy(k, denik)).map(k => k.barva));
  return Object.keys(BARVY).filter(b => ma.has(b));
}

export const teplotaPracky = t => (t >= 60 ? 60 : t >= 40 ? 40 : 30);

// Špinavé kusy rozdělené na pračky podle teploty a světlé/tmavé.
export function davky(obleceni, denik) {
  const mapa = {};
  for (const k of obleceni.filter(k => k.prani && jeSpinavy(k, denik))) {
    const teplota = teplotaPracky(k.prani.teplota);
    const d = (mapa[`${teplota}-${k.prani.skupina}`] ??= { teplota, skupina: k.prani.skupina, kusy: [], kg: 0 });
    d.kusy.push(k);
    d.kg += k.vaha ?? TYPY[k.typ].kg;
  }
  return Object.values(mapa).sort((a, b) => b.kg - a.kg);
}

export function pocasiText(kod) {
  if (kod == null) return ['', ''];
  if (kod === 0) return ['☀️', 'jasno'];
  if (kod <= 2) return ['🌤', 'polojasno'];
  if (kod === 3) return ['☁️', 'zataženo'];
  if (kod <= 48) return ['🌫', 'mlha'];
  if (kod <= 57) return ['🌦', 'mrholení'];
  if (kod <= 67) return ['🌧', 'déšť'];
  if (kod <= 77) return ['❄️', 'sníh'];
  if (kod <= 82) return ['🌦', 'přeháňky'];
  if (kod <= 86) return ['🌨', 'sněhové přeháňky'];
  return ['⛈', 'bouřka'];
}

const hash = s => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
export const podleDne = (pole, datum) => pole[hash(datum) % pole.length];

const OBECNE = [
  'Outfit schválen komisí pro dobrý vkus (Roman, jednomyslně).',
  'Algoritmus navrhl, Roman poslechl.',
  'Při tvorbě tohoto outfitu nebyla zraněna žádná ponožka.',
  'Módní policie byla informována. Zatím bez zásahu.',
  'Nic extra, nic hrozného. Prostě Roman.',
];

// Vtipný komentář ke dni. dny = celý deník seřazený podle data.
export function komentar(den, mapa, dny) {
  const { t, dest } = den.pocasi ?? {};
  const kusy = den.kusy.map(id => mapa[id]).filter(Boolean);
  const ma = typ => kusy.find(k => k.typ === typ);
  const k = [];
  const i = dny.findIndex(d => d.datum === den.datum);
  for (const kus of kusy) {
    if (kus.typ === 'boty') continue;
    let n = 1;
    while (i - n >= 0 && dny[i - n].kusy.includes(kus.id)) n++;
    if (n >= 3) k.push(`${kus.nazev} už ${n}. den v řadě. Tohle už není outfit, to je vztah.`);
  }
  if (t < 0) k.push('Pod nulou. Roman se obléká jako cibule: ve vrstvách a se slzami v očích.');
  else if (t < 5) k.push(ma('bunda') ? 'Bunda vytažena, důstojnost zachována.' : 'Pod pět stupňů a bez bundy. Buď otužilec, nebo zapomněl.');
  if (dest) k.push('Prší. Outfit to přežije, účes možná ne.');
  if (t > 25) k.push('Vedro. Triko a modlitba.');
  const kalhoty = ma('kalhoty');
  if (kalhoty && kalhoty.pocasi.min >= 15 && t < 18) k.push(`Kraťasy při ${t} °C. Odvaha, nebo došly kalhoty?`);
  if (kusy.length >= 3 && kusy.every(x => x.barva === 'cerna')) k.push('Celý v černém. Buď smutek, nebo kreativní ředitel.');
  const vyrazny = kusy.find(x => !NEUTRALNI.includes(x.barva));
  if (vyrazny) k.push(`${vyrazny.nazev}. Dneska se Roman nebojí být vidět.`);
  if (t >= 5 && t <= 15 && ma('mikina')) k.push(`Typické mikinové počasí. ${ma('mikina').nazev} má dneska směnu.`);
  return podleDne(k.length ? k : OBECNE, den.datum);
}

export const kusu = n => (n === 1 ? 'kus' : n >= 2 && n <= 4 ? 'kusy' : 'kusů');
const pomnozne = k => ['kalhoty', 'boty'].includes(k.typ); // džíny, kraťasy, boty: „jsou“, ne „je“

// Čísla pro sekci statistik. Měsíc = aktuální, nebo poslední, ve kterém je záznam.
export function statistiky(dny, mapa, obleceni, dnesek = dnes()) {
  const pocty = seznam => {
    const p = {};
    for (const d of seznam) for (const id of d.kusy) if (mapa[id]) p[id] = (p[id] ?? 0) + 1;
    return p;
  };
  let mesic = dnesek.slice(0, 7);
  if (dny.length && !dny.some(d => d.datum.startsWith(mesic))) mesic = dny.at(-1).datum.slice(0, 7);
  const top = Object.entries(pocty(dny.filter(d => d.datum.startsWith(mesic))))
    .map(([id, n]) => ({ kus: mapa[id], n })).filter(x => x.kus.typ !== 'boty').sort((a, b) => b.n - a.n);
  const pb = {};
  for (const d of dny) for (const id of d.kusy) if (mapa[id]) pb[mapa[id].barva] = (pb[mapa[id].barva] ?? 0) + 1;
  const barvy = Object.entries(pb).sort((a, b) => b[1] - a[1])
    .map(([barva, n]) => ({ barva, n, hex: obleceni.find(k => k.barva === barva)?.barvaHex ?? BARVA_HEX[barva] ?? '#999' }));
  const zima = dny.filter(d => d.pocasi).reduce((a, d) => (!a || d.pocasi.t < a.pocasi.t ? d : a), null);
  const od30 = dnes(new Date(new Date(`${dnesek}T12:00`) - 30 * 864e5));
  const p30 = pocty(dny.filter(d => d.datum >= od30));
  const nuda = obleceni.filter(k => k.typ !== 'boty').map(k => ({ kus: k, n: p30[k.id] ?? 0 })).sort((a, b) => a.n - b.n)[0] ?? null;
  let serie = null;
  for (const k of obleceni) {
    if (k.typ === 'boty') continue;
    let n = 0;
    for (const d of dny) {
      n = d.kusy.includes(k.id) ? n + 1 : 0;
      if (n > (serie?.n ?? 1)) serie = { kus: k, n, datum: d.datum };
    }
  }
  const vrstvy = dny.reduce((a, d) => (!a || d.kusy.length > a.kusy.length ? d : a), null);
  const nazevMesice = new Date(`${mesic}-15T12:00`).toLocaleDateString('cs-CZ', { month: 'long' });
  return { mesic, nazevMesice, top, barvy, zima, nuda, serie, vrstvy, pocetDni: dny.length };
}

// Bulvární titulek ke dni. Bere první věc, která stojí za zprávu.
export function titulek(den, mapa, dny) {
  const i = dny.findIndex(d => d.datum === den.datum);
  const pred = dny.slice(0, Math.max(i, 0));
  const kusy = den.kusy.map(id => mapa[id]).filter(Boolean);
  const { t, dest } = den.pocasi ?? {};
  const ma = typ => kusy.find(k => k.typ === typ);
  for (const k of kusy) {
    if (k.typ === 'boty') continue;
    let n = 1;
    while (i - n >= 0 && dny[i - n].kusy.includes(k.id)) n++;
    if (n >= 3) return { kicker: 'Šok', text: `${k.nazev} útočí už ${n}. den v řadě!` };
  }
  const novy = pred.length && kusy.find(k => k.typ !== 'boty' && !pred.some(d => d.kusy.includes(k.id)));
  if (novy) return { kicker: 'Premiéra', text: `Poprvé v historii: ${novy.nazev}!` };
  const navrat = kusy.find(k => {
    const posl = pred.findLast(d => d.kusy.includes(k.id));
    return posl && (new Date(den.datum) - new Date(posl.datum)) / 864e5 >= 10;
  });
  if (navrat) return { kicker: 'Velký návrat', text: `${navrat.nazev} ${pomnozne(navrat) ? 'jsou' : 'je'} zpět!` };
  if (t < 0) return { kicker: 'Mrazivé odhalení', text: `${t} °C a ${ma('bunda')?.nazev.toLowerCase() ?? 'žádná bunda'}!` };
  if (dest) return { kicker: 'Počasí', text: ma('boty') ? `Prší! ${ma('boty').nazev} to vydrží?` : 'Prší a Roman je bos!' };
  if (kusy.length >= 3 && kusy.every(k => k.barva === 'cerna')) return { kicker: 'Záhada', text: 'Roman celý v černém. Co skrývá?' };
  const vyrazny = kusy.find(k => !NEUTRALNI.includes(k.barva));
  if (vyrazny) return { kicker: 'Barevná bomba', text: `${vyrazny.nazev}! Roman se přestal bát barev` };
  return { kicker: 'Exkluzivně', text: podleDne(['Odhaleno: tohle měl Roman na sobě', 'Módní policie mlčí', 'Roman oblečen, svědci potvrzují'], den.datum) };
}

// Ikony počasí místo emoji: tah currentColor, 32×32.
const MRAK = 'M9 22h14a5 5 0 0 0 .6-9.96A7.5 7.5 0 0 0 9.2 10.1 6 6 0 0 0 9 22z';
export function ikonaPocasi(kod) {
  let d;
  if (kod == null) return '';
  if (kod === 0) d = '<circle cx="16" cy="16" r="6"/><path d="M16 3v4M16 25v4M3 16h4M25 16h4M6.8 6.8l2.8 2.8M22.4 22.4l2.8 2.8M6.8 25.2l2.8-2.8M22.4 9.6l2.8-2.8"/>';
  else if (kod <= 2) d = '<circle cx="11" cy="11" r="4.5"/><path d="M11 2.5v2M2.5 11h2M5 5l1.4 1.4M17 5l-1.4 1.4"/><path d="M12 27h12a4.5 4.5 0 0 0 .5-8.97A6.5 6.5 0 0 0 12.3 16.5 5.3 5.3 0 0 0 12 27z"/>';
  else if (kod === 3) d = `<path d="${MRAK}" transform="translate(0 2)"/>`;
  else if (kod <= 48) d = '<path d="M5 11h22M8 16h18M5 21h22M9 26h14"/>';
  else if (kod <= 67 || (kod >= 80 && kod <= 82)) d = `<path d="${MRAK}" transform="translate(0 -3)"/><path d="M11 24l-1.5 4M16 24l-1.5 4M21 24l-1.5 4"/>`;
  else if (kod <= 86) d = `<path d="${MRAK}" transform="translate(0 -3)"/><path d="M11 25h.01M16 28h.01M21 25h.01M13.5 30h.01M18.5 30h.01" stroke-width="3"/>`;
  else d = `<path d="${MRAK}" transform="translate(0 -3)"/><path d="M17 21l-3 5h4l-2 4"/>`;
  return `<svg class="ikona" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
}

// Karta „v trendu“ k outfitu (HTML). mimo = text, když nic nesedí aspoň z poloviny.
export function trendKarta({ look, shoda }, mimo) {
  if (!look || shoda < 0.5) return `<p class="trend-kdo">Mimo trendy</p><p class="trend-popis">${mimo}</p>`;
  const pinterest = look.zdroj?.startsWith('Pinterest');
  return `<p class="trend-kdo">${!look.zdroj ? 'Podle pinu z Pinterestu' : pinterest ? 'Trend z Pinterestu' : 'Stálice, která nezklame'}</p>
    <p class="trend-nazev">${look.nazev ?? look.popis}</p><p class="trend-shoda"><b>${Math.round(shoda * 100)} %</b> shoda</p>
    ${look.nazev ? `<p class="trend-popis">${look.popis}</p>` : ''}${pinterest ? `<p class="trend-zdroj">${look.zdroj}: ${look.data}</p>` : ''}`;
}

// Co se do outfitu nevešlo: vybrané barvy a typy bez čistého kusu. Prázdný řetězec, když nic.
export function coChybi(outfit, barvy = [], zamcene = {}) {
  const ma = new Set(Object.values(outfit).filter(Boolean).map(k => k.barva));
  const bez = barvy.filter(b => !ma.has(b));
  const prazdne = Object.keys(TYPY).filter(typ => typ in outfit && !outfit[typ] && !(typ in zamcene)).map(typ => TYPY[typ].nazev.toLowerCase());
  return [
    bez.length && `Nevešlo se: ${bez.map(b => BARVY[b] ?? b).join(', ')}.${barvy.filter(b => !NEUTRALNI.includes(b)).length > 1 ? ' Dvě výrazné barvy naráz ne.' : ''}`,
    prazdne.length && `Chybí ${prazdne.join(', ')}: nic čistého, co sedí na počasí.`,
  ].filter(Boolean).join(' ');
}

// Kusy outfitu vedle sebe v pořadí TYPY (HTML), ať je vidět i to, co je pod bundou.
export const rozlozeno = outfit => `<ul class="rozlozeno">${Object.keys(TYPY).map(typ => outfit[typ]).filter(Boolean)
  .map(k => `<li><img src="${k.obrazek}" alt=""><span>${k.nazev}</span></li>`).join('')}</ul>`;

// Přepínací čip s barvou. data-k je klíč, podle kterého prekresli() vrátí fokus.
export const cip = (barva, vybrano) =>
  `<button type="button" class="cip" data-k="${barva}" aria-pressed="${vybrano}"><i style="background: ${BARVA_HEX[barva] ?? '#999'}"></i>${BARVY[barva] ?? barva}</button>`;

// ---- DOM (volá se až ze stránek) ----

// Přepíše obsah a vrátí fokus na stejný čip, ať se při ovládání klávesnicí neztratí.
export function prekresli(el, html) {
  const k = el.contains(document.activeElement) ? document.activeElement.dataset.k : null;
  el.innerHTML = html;
  if (k) el.querySelector(`[data-k="${CSS.escape(k)}"]`)?.focus();
}

export function obrazek(k) {
  const img = new Image();
  img.src = k.obrazek;
  img.alt = k.nazev;
  img.className = 'vrstva';
  img.draggable = false;
  img.dataset.id = k.id;
  img.dataset.typ = k.typ;
  return img;
}

export function postava(kusy) {
  const el = document.createElement('div');
  el.className = 'postava';
  el.innerHTML = `<img class="telo" src="img/telo.svg" alt=""><img class="hlava" src="${HLAVA}" alt="">`
    + Object.keys(TYPY).map(t => `<div class="z z-${t}"></div>`).join('');
  for (const k of kusy) if (k) el.querySelector(`.z-${k.typ}`).append(obrazek(k));
  return el;
}

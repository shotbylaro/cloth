// Sdílená logika pro veřejnou stránku i šatnu. Při importu nesahá na DOM, takže jde testovat v Node.

export const REPO = 'shotbylaro/cloth'; // veřejné: jen kód webu
export const DATA = 'shotbylaro/cloth-data'; // soukromé: karty kusů, deník, vkus a fotky
export const HLAVA = 'img/roman-hlava.svg';
export const HLAVA_BEZ_BRYLI = 'img/roman-hlava-bez-bryli.svg'; // easter egg v postava()

// Pořadí klíčů = pořadí typů v UI. limit = kolikrát obléct, než jde kus do koše.
export const TYPY = {
  bunda:   { nazev: 'Bunda',   limit: 30,   kg: 1.2 },
  mikina:  { nazev: 'Mikina',  limit: 4,    kg: 0.6 },
  triko:   { nazev: 'Triko',   limit: 3,    kg: 0.2 }, // triko i košile vydrží 2–3 dny
  spodni:  { nazev: 'Spodní vrstva', limit: 2, kg: 0.15 }, // nultá vrstva pod triko (tílko, tenké triko), v šatně se do ní kus přesune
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

// Do koše jde po limitu nošení, nebo ručně („Do koše“ v šatně zapíše denik.dokose[id], „Vypráno“ ho smaže).
export const jeSpinavy = (kus, denik) => !!denik.dokose?.[kus.id] || (limit(kus) != null && noseno(kus, denik) >= limit(kus));

export function potrebneTypy(t, dest) {
  const typy = ['triko', 'kalhoty', 'boty'];
  if (t <= 20) typy.push('mikina'); // 15–20 °C zadání neřeší, bereme lehkou mikinu
  if (t < 5 || (dest && t < 15)) typy.push('bunda');
  if (t < 5) typy.push('spodni');
  return typy;
}

export const sedi = (kus, { t, dest }) =>
  t >= kus.pocasi.min && t <= kus.pocasi.max && (!dest || kus.pocasi.dest);

// Neutrální barvy jdou ke všemu, výrazná smí být v outfitu jen jedna.
// Spodní vrstva skoro není vidět, do barev se nepočítá.
export const barvySedi = kusy => new Set(kusy.filter(k => k.typ !== 'spodni' && !NEUTRALNI.includes(k.barva)).map(k => k.barva)).size <= 1;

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
// nejvíc vybraných barev (na co mám chuť), pak nejvyšší shoda s trendem nebo pinem, pak trend z Pinterestu před stálicí,
// pak víc oblíbených kusů (oblibene: true).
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
    const oblibene = Object.values(outfit).filter(k => k?.oblibene).length;
    return { outfit, ...nej, barvy: barvy.filter(b => ma.has(b)).length, pinterest: !!nej.look && nej.look.zdroj !== 'stálice', oblibene, los: rnd() };
  }).sort((a, b) => b.barvy - a.barvy || b.shoda - a.shoda || b.pinterest - a.pinterest || b.oblibene - a.oblibene || a.los - b.los);
  return serazene.filter(n => n.barvy === serazene[0].barvy);
}

// Barvy, ze kterých jde dnes vybírat: čisté kusy, které sedí na počasí a jejich typ je dnes potřeba. V pořadí BARVY.
export function barvyNaDnes(obleceni, denik, pocasi) {
  const typy = potrebneTypy(pocasi.t, pocasi.dest);
  const ma = new Set(obleceni.filter(k => typy.includes(k.typ) && sedi(k, pocasi) && !jeSpinavy(k, denik)).map(k => k.barva));
  return Object.keys(BARVY).filter(b => ma.has(b));
}

// Vrstvy navíc podle počasí, které šatník nemá jako vlastní typ: spodní triko, podvlékačky, čepice.
// Na spodní vrstvu doporučí čisté obyčejné triko ze skříně (neutrální, bez potisku a vzoru).
export function vrstvyNavic(obleceni, denik, { t, dest }, outfit = {}) {
  const r = [];
  if (t < 5 && !outfit.spodni) {
    const spodni = obleceni.find(k => k.typ === 'triko' && k.kategorie !== 'kosile' && ['bila', 'cerna', 'seda'].includes(k.barva)
      && !k.kresba?.potisk && !k.kresba?.text && !k.kresba?.vzor && k.id !== outfit.triko?.id && !jeSpinavy(k, denik));
    r.push(spodni ? `Pod triko ještě ${spodni.kod} ${spodni.nazev.toLowerCase()} jako spodní vrstvu.` : 'Pod triko ještě jedno tenké triko jako spodní vrstvu.');
  }
  if (t < 2) r.push('Pod kalhoty podvlékačky nebo punčocháče.');
  if (t < -3) r.push('Čepice a rukavice, jinak ti upadnou uši.');
  if (dest) r.push('Prší: kapuci nahoru, nebo vezmi deštník.');
  return r;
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
    ${look.nazev ? `<p class="trend-popis">${look.popis}</p>` : ''}${pinterest ? `<p class="trend-zdroj">${look.zdroj}: ${look.data}</p>` : ''}
    <div class="trend-predloha">${moodboard(look)}${predloha(look) ? `<a class="tag" href="${predloha(look)}" target="_blank" rel="noopener">Předlohy na Pinterestu</a>` : ''}</div>`;
}

// Předloha, podle které se outfit inspiroval: vlastní pin (odkaz), jinak vyhledávání trendu na Pinterestu.
// Obrázky se sem nestahují (cizí autorská práva, Pinterest je do cizích stránek nepustí), jen odkaz.
export const predloha = look => look.odkaz
  ?? (look.hledani ? `https://www.pinterest.com/search/pins/?q=${encodeURIComponent(look.hledani)}` : null);
// Moodboard trendu: barvy po kusech, ať je vidět, jak má outfit vypadat.
const moodboard = look => `<ul class="moodboard" aria-label="Barvy trendu">${Object.entries(look.kusy).map(([typ, b]) =>
  `<li><span>${TYPY[typ]?.nazev ?? typ}</span>${[].concat(b).slice(0, 4).map(x => `<i style="background: ${BARVA_HEX[x] ?? '#999'}" title="${BARVY[x] ?? x}"></i>`).join('')}</li>`).join('')}</ul>`;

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

// Kusy outfitu vedle sebe v pořadí TYPY (HTML), ať je vidět i to, co je pod bundou. Kód kusu je ten z kalendáře.
// Tlačítko .ukaz s data-id otevře v šatně skutečnou fotku kusu.
export const rozlozeno = outfit => `<ul class="rozlozeno">${Object.keys(TYPY).map(typ => outfit[typ]).filter(Boolean)
  .map(k => `<li><button type="button" class="ukaz" data-id="${k.id}"><img src="${k.obrazek}" data-id="${k.id}" alt=""><span>${k.kod ? `<b>${k.kod}</b> ` : ''}${k.nazev}</span></button></li>`).join('')}</ul>`;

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

// Kus na postavě. Veřejná stránka kusy nepojmenovává, tak má obrázek prázdný alt.
export function obrazek(k) {
  const img = new Image();
  img.src = k.obrazek;
  img.alt = k.nazev ?? '';
  img.className = 'vrstva';
  if (k.id) img.dataset.id = k.id; // šatna podle něj umí vyměnit kresbu za skutečnou fotku
  return img;
}

// kusy: [{ typ, obrazek, nazev? }]
// Dvě bosá chodidla zepředu, s prsty. Barva kůže jako img/telo.svg.
const prsty = (x0, smer) => [0, 1, 2, 3, 4].map(i => {
  const rr = [11, 9, 8.5, 7.5, 6.5][i], x = x0 + smer * [0, 20, 36, 50, 62][i], y = 34 + [0, 3, 7, 12, 18][i];
  return `<ellipse cx="${x}" cy="${y}" rx="${rr}" ry="${rr * 1.15}"/>`;
}).join('');
const CHODIDLA = `<g fill="#f0c6a8" stroke="#1b1b1b" stroke-width="3" stroke-linejoin="round">
  <path d="M30 60 C30 40 90 38 100 56 L102 116 C102 124 30 124 28 116 Z"/><path d="M190 60 C190 40 130 38 120 56 L118 116 C118 124 190 124 192 116 Z"/>
  ${prsty(92, -1)}${prsty(128, 1)}</g>
  <g fill="#fff" opacity=".55">${[92, 128].map(x => `<ellipse cx="${x}" cy="30" rx="4" ry="2.5"/>`).join('')}</g>`;

// Zvuk olíznutí: šum přes pásmový filtr, který jede nahoru (3×), pak mlasknutí (krátké „pop“). Web Audio, bez souborů.
function zvukLizani() {
  const AC = window.AudioContext ?? window.webkitAudioContext;
  if (!AC) return;
  const ac = zvukLizani.ac ??= new AC();
  ac.resume?.();
  const sum = ac.createBuffer(1, ac.sampleRate * 0.4, ac.sampleRate);
  const d = sum.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const t0 = ac.currentTime + 0.25;
  for (const [i, t] of [0, 0.5, 1.0].entries()) {
    const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    src.buffer = sum; f.type = 'bandpass'; f.Q.value = 3;
    f.frequency.setValueAtTime(600 + i * 150, t0 + t); f.frequency.exponentialRampToValueAtTime(2800, t0 + t + 0.32);
    g.gain.setValueAtTime(0, t0 + t); g.gain.linearRampToValueAtTime(0.5, t0 + t + 0.05); g.gain.exponentialRampToValueAtTime(0.001, t0 + t + 0.35);
    src.connect(f).connect(g).connect(ac.destination);
    src.start(t0 + t); src.stop(t0 + t + 0.4);
  }
  const tm = t0 + 1.55, o = ac.createOscillator(), g = ac.createGain();
  o.frequency.setValueAtTime(420, tm); o.frequency.exponentialRampToValueAtTime(70, tm + 0.09);
  g.gain.setValueAtTime(0.6, tm); g.gain.exponentialRampToValueAtTime(0.001, tm + 0.12);
  o.connect(g).connect(ac.destination); o.start(tm); o.stop(tm + 0.15);
}

export function postava(kusy) {
  const el = document.createElement('div');
  el.className = 'postava';
  el.innerHTML = `<img class="telo" src="img/telo.svg" alt=""><div class="krk"></div><img class="hlava" src="${HLAVA}" alt="">`
    + Object.keys(TYPY).map(t => `<div class="z z-${t}"></div>`).join('');
  for (const k of kusy) if (k) el.querySelector(`.z-${k.typ}`).append(obrazek(k));
  // Easter egg: klik kolem očí sundá brýle, další klik je zase nasadí.
  const hlava = el.querySelector('.hlava');
  hlava.addEventListener('click', e => {
    const r = hlava.getBoundingClientRect();
    const y = (e.clientY - r.top) / r.height;
    if (y > 0.4 && y < 0.68) hlava.src = hlava.src.endsWith(HLAVA) ? HLAVA_BEZ_BRYLI : HLAVA;
  });
  // Svlékání: najetí na tělo odsune bundu, blíž ke středu i mikinu. Triko a kalhoty zůstanou vždycky.
  // Na dotyku se to přepíná klepnutím na trup (nic → bez bundy → bez bundy i mikiny → zpátky).
  const vrstvy = (x, y) => (x < 0.15 || x > 0.85 || y < 0.17 || y > 0.62 ? 0 : x > 0.3 && x < 0.7 && y > 0.22 && y < 0.52 ? 2 : 1);
  const odkryj = n => { el.classList.toggle('odkryt1', n >= 1); el.classList.toggle('odkryt2', n >= 2); el.dataset.odkryto = n; };
  const kde = e => { const r = el.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
  el.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') odkryj(vrstvy(...kde(e))); });
  el.addEventListener('pointerleave', () => odkryj(0));
  el.addEventListener('click', e => {
    if (e.pointerType === 'mouse' || !vrstvy(...kde(e))) return;
    odkryj((+(el.dataset.odkryto ?? 0) + 1) % 3);
  });
  // Klik na chodidla: přiblížená chodidla, pes je třikrát olízne a mlaskne. Zvuk je syntetizovaný (žádný soubor). ~3,4 s.
  el.addEventListener('click', e => {
    const r = el.getBoundingClientRect();
    if ((e.clientY - r.top) / r.height < 0.88 || document.querySelector('.liz')) return;
    document.body.insertAdjacentHTML('beforeend', `<div class="liz" role="status" aria-label="Pes olizuje nohy">
      <svg class="liz-nohy" viewBox="0 0 220 130" aria-hidden="true">${CHODIDLA}</svg>
      <span class="liz-pes" aria-hidden="true">🐶</span>
      <svg class="liz-jazyk" viewBox="0 0 40 70" aria-hidden="true"><path d="M6 0 L34 0 L34 44 C34 62 26 68 20 68 C14 68 6 62 6 44 Z" fill="#ff6f91" stroke="#1d1d1f" stroke-width="2.5"/><path d="M20 8 L20 48" stroke="#c94f6d" stroke-width="2.5" stroke-linecap="round"/></svg>
      <span class="liz-pusa" aria-hidden="true">👄</span>
      <span class="liz-text t1">slurp!</span><span class="liz-text t2">slurrp!</span><span class="liz-text t3" lang="en">why are you touching my toes?!</span>
    </div>`);
    zvukLizani();
    const ov = document.querySelector('.liz');
    const pryc = () => ov.remove();
    ov.addEventListener('click', pryc);
    setTimeout(pryc, 3400);
  });
  return el;
}

// ---------- náhled odkazu (og:image) ----------
// Plakát 1200 × 630 jako veřejná stránka: nadpis vlevo, Roman v dnešním fitu na červeném bloku vpravo.
// Šatna ho nakreslí při „Dnes nosím tohle“ a uloží do soukromých dat, web ho pak dá do <meta property="og:image">.
// datum null = výchozí náhled bez data (Roman v trenkách), ten je v img/og.png.
// Rozložení postavy kopíruje CSS (.postava 2 : 5, zóny v procentech), viditelnost vrstev taky: zakrytá vrstva se nekreslí.
const ZONY = { spodni: [0, 8, 100, 48], kalhoty: [20, 47, 60, 43], boty: [12, 88, 76, 12], triko: [0, 8, 100, 48], mikina: [0, 8, 100, 48], bunda: [0, 8, 100, 48] };
const nacti = src => new Promise((ok, chyba) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => chyba(new Error(`obrázek ${src}`)); i.src = src; });
function vlozit(ctx, img, x, y, w, h, dole = false, stred = false) {
  const s = Math.min(w / img.naturalWidth, h / img.naturalHeight), iw = img.naturalWidth * s, ih = img.naturalHeight * s;
  ctx.drawImage(img, x + (w - iw) / 2, dole ? y + h - ih : stred ? y + (h - ih) / 2 : y, iw, ih);
}
export async function nahledFitu(kusy, datum = new Date()) {
  const c = document.createElement('canvas');
  c.width = 1200; c.height = 630;
  const ctx = c.getContext('2d');
  await document.fonts?.load('500 120px "Inter Tight"').catch(() => {});
  const font = (vaha, px) => `${vaha} ${px}px "Inter Tight", "Helvetica Neue", Arial, sans-serif`;
  ctx.fillStyle = '#f5f5f2'; ctx.fillRect(0, 0, 1200, 630);
  ctx.fillStyle = '#141414';
  ctx.font = font(500, 24);
  ctx.fillText(datum ? datum.toLocaleDateString('cs-CZ', { day: '2-digit', month: '2-digit', year: '2-digit' }).replace(/\. ?/g, '/').replace(/\/$/, '') : 'Dnešní fit', 48, 64);
  ctx.fillRect(48, 82, 544, 3);
  ctx.font = font(500, 112);
  ctx.letterSpacing = '-6px';
  ['What is', 'Roman', 'wearing', 'today?'].forEach((r, i) => ctx.fillText(r, 44, 190 + i * 100));
  ctx.letterSpacing = '0px';
  ctx.fillRect(48, 540, 544, 3);
  ctx.font = font(700, 26);
  const den = datum?.toLocaleDateString('cs-CZ', { weekday: 'long', day: 'numeric', month: 'long' });
  ctx.fillText(den ? den[0].toUpperCase() + den.slice(1) : 'outfit.shotbylaro.eu', 48, 584);
  // červený blok s postavou (240 × 600 jednotek CSS → výška 520 px)
  ctx.fillStyle = '#e5262d'; ctx.fillRect(640, 40, 512, 550);
  const W = 208, H = 520, X = 640 + (512 - W) / 2, Y = 56;
  const st = ctx.createRadialGradient(X + W / 2, Y + H, 4, X + W / 2, Y + H, W * 0.55);
  st.addColorStop(0, 'rgba(0,0,0,.28)'); st.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = st; ctx.fillRect(X - 40, Y + H - 14, W + 80, 28);
  const ma = Object.fromEntries(kusy.filter(Boolean).map(k => [k.typ, k]));
  const skryte = new Set([...(ma.mikina || ma.bunda ? ['triko'] : []), ...(ma.bunda ? ['mikina'] : [])]);
  const zona = (typ, img) => { const [l, t, w, h] = ZONY[typ]; vlozit(ctx, img, X + W * l / 100, Y + H * t / 100, W * w / 100, H * h / 100, typ === 'boty'); };
  ctx.drawImage(await nacti('img/telo.svg'), X, Y, W, H);
  for (const typ of ['spodni', 'kalhoty', 'boty', 'triko', 'mikina', 'bunda']) {
    if (!ma[typ] || skryte.has(typ)) continue;
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.14)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 4;
    zona(typ, await nacti(ma[typ].obrazek));
    ctx.restore();
  }
  // krk přes vrstvy (jako .postava > .krk), pak hlava
  const kx = X + W * 0.4325, kw = W * 0.135, ky = Y + H * 0.112, kh = H * 0.092, okraj = W * 0.015;
  ctx.fillStyle = '#1b1b1b'; ctx.beginPath(); ctx.roundRect(kx, ky, kw, kh, [0, 0, kw / 2, kw / 2]); ctx.fill();
  ctx.fillStyle = '#f0c6a8'; ctx.beginPath(); ctx.roundRect(kx + okraj, ky, kw - 2 * okraj, kh, [0, 0, kw / 2, kw / 2]); ctx.fill();
  vlozit(ctx, await nacti(HLAVA), X + W * 0.3, Y, W * 0.4, H * 0.19, false, true);
  return c;
}

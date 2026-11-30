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
export const NEUTRALNI = ['bila', 'cerna', 'seda', 'bezova', 'tmave-modra', 'denim', 'hneda', 'khaki', 'olivova'];
export const BARVY = { bila: 'bílá', cerna: 'černá', seda: 'šedá', bezova: 'béžová', 'tmave-modra': 'tmavě modrá', denim: 'denim',
  hneda: 'hnědá', khaki: 'khaki', olivova: 'olivová', zluta: 'žlutá', ruzova: 'růžová', cervena: 'červená', zelena: 'zelená',
  modra: 'modrá', oranzova: 'oranžová', fialova: 'fialová' };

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

// zamcene: { typ: kus | null } – null znamená „tenhle typ dnes nechci“.
export function vyber(obleceni, denik, pocasi, zamcene = {}, rnd = Math.random) {
  const typy = new Set([...potrebneTypy(pocasi.t, pocasi.dest), ...Object.keys(zamcene)]);
  const moznosti = {};
  for (const typ of typy) moznosti[typ] = obleceni.filter(k => k.typ === typ && sedi(k, pocasi) && !jeSpinavy(k, denik));
  let outfit;
  for (let i = 0; i < 200; i++) {
    outfit = {};
    for (const typ of typy) {
      const m = moznosti[typ];
      outfit[typ] = typ in zamcene ? zamcene[typ] : m.length ? m[Math.floor(rnd() * m.length)] : null;
    }
    if (barvySedi(Object.values(outfit).filter(Boolean))) break;
  }
  return outfit;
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

// ---- DOM (volá se až ze stránek) ----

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

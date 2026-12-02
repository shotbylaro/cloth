// Nakreslený obrázek kusu (SVG) ze společné šablony střihu, ať mají všechny kusy stejný tvar, rukávy i velikost.
// Skutečná fotka zůstává v kartě jako `foto` a vidí ji jen šatna.
// Karta: "kresba": { "strih": "kapuce", "doplnek": "ruzova", "vzor": "pruhy", "potisk": "velky", "text": "EAT PUSSY!", "barva": "#d9a93f" }
//   strih   triko, dlouhy, tilko, polo, polo-dlouhy, svetr, mikina, kapuce, kapuce-zip, zip, ctvrtzip,
//           kosile, kosile-kratka, bunda, bunda-kapuce, vesta | kalhoty: rovne, siroke, cargo
//   vzor    pruhy, svisle, kostka, fleky, pulka, rukavy, lampasy, prosivani (barvou doplnek)
//   potisk  maly (logo na prsou), velky (potisk přes hruď); text = nápis přes hruď
//   barva   odstín místo výchozího z BARVA_HEX podle barvy karty
// Použití: node tools/kresba.mjs data   (zapíše data/img/<id>.svg a v kartě přepne obrazek na SVG)
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BARVA_HEX } from '../shared.js';

// krátký rukáv visí přes celou horní paži těla (paže v kresbě je x 34–58), ať u ramen nekouká kůže
const T = 'M76 22 C86 34 114 34 124 22 L154 30 L176 56 L180 112 L148 108 L148 190 L52 190 L52 108 L20 112 L24 56 L46 30 Z';
const D = 'M76 22 C86 34 114 34 124 22 L152 30 L174 72 L190 152 L166 158 L150 92 L148 190 L52 190 L50 92 L34 158 L10 152 L26 72 L48 30 Z';
const S = 'M74 20 C86 32 114 32 126 20 L156 28 L178 70 L194 156 L168 162 L152 96 L152 190 L48 190 L48 96 L32 162 L6 156 L22 70 L44 28 Z';
const TILKO = 'M74 16 L86 16 C90 52 110 52 114 16 L126 16 C128 50 142 62 150 70 L150 190 L50 190 L50 70 C58 62 72 50 74 16 Z';
const VESTA = 'M72 18 L90 22 L100 40 L110 22 L128 18 C132 48 148 58 154 64 L154 190 L46 190 L46 64 C52 58 68 48 72 18 Z';
// tvar, okraj rukávů (x), konec rukávu pro lampasy [x1 y1 x2 y2] vlevo, manžety
const TVARY = {
  kratky: { d: T, bok: 52, lampas: [46, 32, 22, 110], manzety: [] },
  dlouhy: { d: D, bok: 50, lampas: [48, 32, 22, 154], manzety: [[10, 152, 34, 158], [166, 158, 190, 152]] },
  siroky: { d: S, bok: 48, lampas: [44, 30, 19, 158], manzety: [[6, 156, 32, 162], [168, 162, 194, 156]] },
  tilko: { d: TILKO, bok: 0, lampas: null, manzety: [] },
  vesta: { d: VESTA, bok: 0, lampas: null, manzety: [] },
};
const HORNI = {
  triko: 'kratky', dlouhy: 'dlouhy', tilko: 'tilko', polo: 'kratky', 'polo-dlouhy': 'dlouhy', svetr: 'dlouhy', mikina: 'siroky',
  kapuce: 'siroky', 'kapuce-zip': 'siroky', zip: 'siroky', ctvrtzip: 'siroky', kosile: 'dlouhy', 'kosile-kratka': 'kratky',
  bunda: 'siroky', 'bunda-kapuce': 'siroky', vesta: 'vesta',
};
const KALHOTY = {
  rovne: 'M14 4 L106 4 L110 210 L66 210 L60 72 L54 210 L10 210 Z',
  siroke: 'M14 4 L106 4 L118 210 L64 210 L60 78 L56 210 L2 210 Z',
  cargo: 'M14 4 L106 4 L106 194 L68 194 L60 72 L52 194 L14 194 Z',
};

const hex = v => (v?.startsWith('#') ? v : BARVA_HEX[v] ?? '#999999');
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const smichej = (h, s, t) => '#' + rgb(h).map((x, i) => Math.round(x + (s[i] - x) * t).toString(16).padStart(2, '0')).join('');
const jas = h => { const [r, g, b] = rgb(h); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };
// odstín na lemy a detaily: na tmavé látce světlejší, jinak tmavší
const detail = h => (jas(h) < 0.22 ? smichej(h, [255, 255, 255], 0.22) : smichej(h, [0, 0, 0], 0.24));
const OBRYS = 'stroke="#1b1b1b" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const cara = (d, barva, w = 4, pruhlednost = 1) =>
  `<path d="${d}" fill="none" stroke="${barva}" stroke-width="${w}" stroke-opacity="${pruhlednost}" stroke-linecap="round" stroke-linejoin="round"/>`;

function vzor(v, dop, sirka, vyska, tvar) {
  const r = [];
  if (v === 'pruhy') for (let y = 40; y < vyska; y += 22) r.push(`<rect x="0" y="${y}" width="${sirka}" height="8" fill="${dop}"/>`);
  if (v === 'svisle') for (let x = 4; x < sirka; x += 16) r.push(`<rect x="${x}" y="0" width="5" height="${vyska}" fill="${dop}"/>`);
  if (v === 'kostka') {
    for (let x = 6; x < sirka; x += 26) r.push(`<rect x="${x}" y="0" width="9" height="${vyska}" fill="${dop}" opacity=".55"/>`);
    for (let y = 10; y < vyska; y += 26) r.push(`<rect x="0" y="${y}" width="${sirka}" height="9" fill="${dop}" opacity=".55"/>`);
  }
  if (v === 'fleky') for (const [x, y, rr] of [[70, 60, 12], [128, 92, 15], [84, 140, 13], [140, 160, 10], [40, 120, 9], [168, 120, 9], [104, 182, 9], [112, 44, 8], [58, 176, 10]])
    r.push(`<circle cx="${x * sirka / 200}" cy="${y * vyska / 200}" r="${rr}" fill="${dop}" opacity=".85"/>`);
  if (v === 'pulka') r.push(`<rect x="0" y="${vyska * 0.56}" width="${sirka}" height="${vyska}" fill="${dop}"/>`);
  if (v === 'rukavy' && tvar?.bok) r.push(`<rect x="0" y="0" width="${tvar.bok}" height="${vyska}" fill="${dop}"/><rect x="${200 - tvar.bok}" y="0" width="${tvar.bok}" height="${vyska}" fill="${dop}"/>`);
  if (v === 'lampasy' && tvar?.lampas) {
    const [x1, y1, x2, y2] = tvar.lampas;
    r.push(cara(`M${x1} ${y1} L${x2} ${y2}`, dop, 7), cara(`M${200 - x1} ${y1} L${200 - x2} ${y2}`, dop, 7));
  }
  if (v === 'lampasy' && !tvar) r.push(`<rect x="14" y="4" width="6" height="${vyska}" fill="${dop}"/><rect x="${sirka - 20}" y="4" width="6" height="${vyska}" fill="${dop}"/>`);
  if (v === 'prosivani') for (let y = 30; y < vyska; y += 20) r.push(cara(`M0 ${y} L${sirka} ${y}`, detail(dop), 2.5));
  return r.join('');
}

function potisk(k, dop) {
  if (k.text) {
    const delka = Math.min(96, k.text.length * 11);
    return `<text x="100" y="98" text-anchor="middle" font-family="Impact, 'Arial Black', sans-serif" font-size="24" fill="${dop}" textLength="${delka}" lengthAdjust="spacingAndGlyphs">${esc(k.text)}</text>`;
  }
  if (k.potisk === 'maly') return `<circle cx="124" cy="62" r="9" fill="${dop}" stroke="#1b1b1b" stroke-width="1.5"/>`;
  if (k.potisk === 'velky') return `<rect x="70" y="60" width="60" height="52" rx="12" fill="${dop}" stroke="#1b1b1b" stroke-width="1.5"/>`;
  return '';
}

// Detaily přes látku (oříznuté tvarem): výstřih, lemy, kapsy, šňůrky, zipy.
function naLatce(strih, dt) {
  const r = [];
  if (['svetr', 'mikina', 'kapuce', 'kapuce-zip', 'ctvrtzip', 'zip', 'bunda', 'bunda-kapuce'].includes(strih)) r.push(`<rect x="0" y="178" width="200" height="14" fill="${dt}"/>`);
  if (['triko', 'dlouhy', 'svetr', 'tilko'].includes(strih)) r.push(cara('M76 22 C86 34 114 34 124 22', dt, 6));
  if (strih === 'mikina') r.push(cara('M74 20 C86 34 114 34 126 20', dt, 7));
  if (['kapuce', 'kapuce-zip', 'bunda-kapuce'].includes(strih)) r.push(cara('M78 22 C82 48 118 48 122 22', '#1b1b1b', 3.5));
  if (['kapuce', 'kapuce-zip'].includes(strih)) r.push(cara('M92 40 L90 74', '#f2f2f2', 3), cara('M108 40 L110 74', '#f2f2f2', 3));
  if (strih === 'kapuce') r.push(`<path d="M66 132 L134 132 L144 176 L56 176 Z" fill="none" stroke="${dt}" stroke-width="3.5" stroke-linejoin="round"/>`);
  if (strih === 'kapuce-zip') r.push(cara('M62 140 L72 172', dt, 3.5), cara('M138 140 L128 172', dt, 3.5));
  if (['kapuce-zip', 'zip', 'bunda', 'bunda-kapuce', 'vesta'].includes(strih)) r.push(cara(`M100 ${strih === 'zip' || strih === 'bunda' ? 12 : 42} L100 190`, dt, 4));
  if (strih === 'ctvrtzip') r.push(cara('M100 12 L100 76', dt, 4));
  if (strih === 'bunda' || strih === 'bunda-kapuce') r.push(cara('M60 128 L86 128', dt, 4), cara('M114 128 L140 128', dt, 4));
  if (['kosile', 'kosile-kratka'].includes(strih)) r.push(cara('M100 34 L100 190', dt, 2.5), ...[0, 1, 2, 3, 4].map(i => `<circle cx="100" cy="${52 + i * 26}" r="2.8" fill="${dt}"/>`));
  if (['polo', 'polo-dlouhy'].includes(strih)) r.push(cara('M100 38 L100 70', dt, 2.5), `<circle cx="100" cy="50" r="2.8" fill="${dt}"/><circle cx="100" cy="64" r="2.8" fill="${dt}"/>`);
  return r.join('');
}

// Límce a stojáky přesahují tvar, kreslí se nad ním.
function nadLatkou(strih, h, dt) {
  if (['kosile', 'kosile-kratka'].includes(strih)) return `<path d="M100 34 L78 15 L70 34 Z" fill="${h}" ${OBRYS}/><path d="M100 34 L122 15 L130 34 Z" fill="${h}" ${OBRYS}/>`;
  if (['polo', 'polo-dlouhy'].includes(strih)) return `<path d="M80 20 L100 38 L90 48 Z" fill="${dt}" ${OBRYS}/><path d="M120 20 L100 38 L110 48 Z" fill="${dt}" ${OBRYS}/>`;
  if (['zip', 'ctvrtzip', 'bunda'].includes(strih)) return `<path d="M76 10 L124 10 L128 30 L72 30 Z" fill="${h}" ${OBRYS}/>` + cara('M100 10 L100 30', dt, 4);
  return '';
}

export function kresba(karta) {
  const k = karta.kresba;
  const h = hex(k.barva ?? karta.barva);
  const dop = k.doplnek ? hex(k.doplnek) : detail(h);
  const dt = detail(h);
  const svetlo = d => cara(d, '#fff', 12, 0.16);
  if (KALHOTY[k.strih]) {
    const d = KALHOTY[k.strih];
    const cargo = k.strih === 'cargo';
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 215" width="120" height="215">`
      + `<defs><clipPath id="o"><path d="${d}"/></clipPath></defs><path d="${d}" fill="${h}"/>`
      + `<g clip-path="url(#o)">${vzor(k.vzor, dop, 120, 215, null)}<rect x="0" y="4" width="120" height="13" fill="${dt}"/>${svetlo('M30 30 C28 90 30 150 32 200')}</g>`
      + cara('M60 17 L60 58', dt, 2.5) + cara('M20 17 C28 32 36 32 42 17', dt, 2.5) + cara('M100 17 C92 32 84 32 78 17', dt, 2.5)
      + (cargo ? `<rect x="16" y="92" width="20" height="30" rx="3" fill="none" stroke="${dt}" stroke-width="3"/><rect x="84" y="92" width="20" height="30" rx="3" fill="none" stroke="${dt}" stroke-width="3"/>`
        + `<rect x="14" y="192" width="38" height="14" rx="3" fill="${dt}" ${OBRYS}/><rect x="68" y="192" width="38" height="14" rx="3" fill="${dt}" ${OBRYS}/>` : '')
      + `<path d="${d}" fill="none" ${OBRYS}/></svg>`;
  }
  const tvar = TVARY[HORNI[k.strih]];
  if (!tvar) throw new Error(`${karta.id}: neznámý střih ${k.strih}`);
  // Vršky se kreslí přímo v souřadnicích img/telo.svg (200 × 500), výřez y 40–280: rukávy sedí na pažích, trup na trupu.
  // Každá další vrstva je o kus širší a delší (triko 0, mikina 4, bunda 8), ať horní kryje spodní.
  const o = { triko: 0, mikina: 4, bunda: 8 }[karta.typ] ?? 0;
  const lem = 252 + o;
  // Detaily (kapsy, potisk, zipy, límce, kapuce) zůstaly kreslené pro trup 200 × 200 (výstřih y 22, lem y 190), transformace je posadí na tělo.
  const sy = (lem - 96) / 168;
  const T = `transform="translate(0 ${(96 - 22 * sy).toFixed(2)}) scale(1 ${sy.toFixed(4)})"`;
  const rukav = { kratky: 'kratky', dlouhy: 'dlouhy', siroky: 'dlouhy' }[HORNI[k.strih]] ?? null;
  const levy = rukav === 'dlouhy'
    ? [[56 - o / 2, 101 - o / 2], [40 - o, 114], [33 - o, 150], [26 - o, 242], [48 - o / 2, 248], [52 - o, 172], [52 - o, lem]]
    : [[56 - o / 2, 101 - o / 2], [40 - o, 114], [31 - o, 158], [54, 153], [52 - o, 162], [52 - o, lem]];
  const bod = ([x, y]) => `${+x.toFixed(1)} ${+y.toFixed(1)}`;
  const obrys = rukav
    ? `M76 96 L${levy.map(bod).join(' L')} L${[...levy].reverse().map(([x, y]) => bod([200 - x, y])).join(' L')} L124 96 C114 108 86 108 76 96 Z`
    : null;
  // tílko a vesta nemají rukávy, jejich tvar je pořád ve starých souřadnicích
  const tvarEl = obrys ? `<path d="${obrys}"/>` : `<path d="${tvar.d}" ${T}/>`;
  const plocha = barva => tvarEl.replace('/>', ` fill="${barva}"/>`);
  const cary = tvarEl.replace('/>', ` fill="none" ${OBRYS}/>`);
  const kapuce = ['kapuce', 'kapuce-zip', 'bunda-kapuce'].includes(k.strih)
    ? `<g ${T}><path d="M54 34 C40 8 54 -24 100 -26 C146 -24 160 8 146 34 Z" fill="${dt}" ${OBRYS}/>${cara('M66 30 C58 8 70 -12 100 -14 C130 -12 142 8 134 30', '#000', 5, 0.18)}</g>`
      // krk těla (x 88–112) by kapuce zakryla, proto se znovu nakreslí před ni
      + `<path d="M88 56 L112 56 L112 100 L88 100 Z" fill="#f0c6a8"/>${cara('M88 56 L88 100', '#1b1b1b', 3)}${cara('M112 56 L112 100', '#1b1b1b', 3)}` : '';
  const zrcadlo = d => d.replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, x, y) => `${+(200 - x).toFixed(1)} ${y}`);
  const obeStrany = (d, ...args) => cara(d, ...args) + cara(zrcadlo(d), ...args);
  const lampas = rukav === 'dlouhy' ? `M${48 - o} 108 L${29 - o} 238` : `M${48 - o} 108 L${36 - o} 154`;
  const rukavy = rukav === 'dlouhy'
    ? obeStrany(`M${26 - o} 242 L${48 - o / 2} 248`, dt, 9) + obeStrany(`M${48 - o / 2} 244 L${54 - o} 170`, '#1b1b1b', 3)
    : rukav ? obeStrany(`M${54 - o} 152 L${54 - o} 168`, '#1b1b1b', 2.5, 0.5) : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 40 200 240" width="200" height="240">`
    + `<defs><clipPath id="o">${tvarEl}</clipPath></defs>${kapuce}${plocha(h)}`
    + `<g clip-path="url(#o)"><g ${T}>${vzor(k.vzor, dop, 200, 220, { ...tvar, bok: 52 - o, lampas: null })}${svetlo('M64 58 C60 100 62 140 66 182')}`
    + `${cara('M138 70 C142 110 140 150 136 182', '#000', 8, 0.1)}${naLatce(k.strih, dt)}</g>`
    + `${k.vzor === 'lampasy' && rukav ? obeStrany(lampas, dop, 7) : ''}</g>`
    + `${rukavy}<g ${T}>${potisk(k, dop)}</g>${cary}<g ${T}>${nadLatkou(k.strih, h, dt)}</g></svg>`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const data = process.argv[2];
  if (!data) throw new Error('Použití: node tools/kresba.mjs <data>');
  const soubor = join(data, 'obleceni.json');
  const karty = JSON.parse(readFileSync(soubor, 'utf8'));
  let n = 0;
  for (const k of karty.filter(k => k.kresba)) {
    writeFileSync(join(data, 'img', `${k.id}.svg`), kresba(k));
    k.obrazek = `img/${k.id}.svg`;
    n++;
  }
  writeFileSync(soubor, '[\n' + karty.map(k => '  ' + JSON.stringify(k)).join(',\n') + '\n]\n');
  console.log(`Nakresleno ${n} kusů.`);
}

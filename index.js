// Romanoviny, veřejná stránka. Jen čte obleceni.json, denik.json a styl.json, nic nezapisuje.
import { BARVY, nactiJSON, postava, komentar, pocasiText, ikonaPocasi, dnes, statistiky, titulek, kusu, jeSpinavy, noseno, limit,
  navrhy, barvyNaDnes, nejlepsiLook, trendKarta, coChybi, rozlozeno, cip, prekresli } from './shared.js';
import { oblekacka } from './builder.js';

const $ = id => document.getElementById(id);
const fmt = (d, o) => new Date(`${d}T12:00`).toLocaleDateString('cs-CZ', o);
const male = s => s[0].toLowerCase() + s.slice(1);
const vyjmenuj = s => (s.length > 1 ? `${s.slice(0, -1).join(', ')} a ${s.at(-1)}` : s[0] ?? '');
const dni = n => (n === 1 ? 'den' : n >= 2 && n <= 4 ? 'dny' : 'dní');
const klidne = matchMedia('(prefers-reduced-motion: reduce)').matches;
const uzky = matchMedia('(max-width: 860px)'); // na mobilu jsou poznámky v řádku a bez šipek
// deterministická náhoda, ať koláž vypadá při každém načtení stejně
const rng = seed => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const CISTE = { triko: 'Čisté triko', mikina: 'Čistá mikina', bunda: 'Čistá bunda', kalhoty: 'Čisté kalhoty' };
const POCASI = [['Mráz', -3], ['Zima', 3], ['Přechod', 11], ['Teplo', 23]]; // předvolby v poradně
const FIX = '<defs><filter id="fix"><feTurbulence baseFrequency=".05" numOctaves="2" seed="4"/><feDisplacementMap in="SourceGraphic" scale="2.6"/></filter></defs>';
const outfitDne = (d, mapa) => Object.fromEntries(d.kusy.map(id => mapa[id]).filter(Boolean).map(k => [k.typ, k]));

let D = null; // data z repa
let vydani = -1, fig = null, cile = [], hlavni = null; // titulka: které vydání, postava, poznámky se šipkami, kus z titulku

ransom($('logo'));

try {
  const [obleceni, denik, styl] = await Promise.all([nactiJSON('obleceni.json'), nactiJSON('denik.json'), nactiJSON('styl.json').catch(() => ({}))]);
  const mapa = Object.fromEntries(obleceni.map(k => [k.id, k]));
  const dny = [...denik.dny].sort((a, b) => a.datum.localeCompare(b.datum));
  D = { obleceni, denik, mapa, dny, looky: [...(styl.looky ?? []), ...(styl.trendy ?? [])], st: statistiky(dny, mapa, obleceni) };
  ovladaniTitulky();
  titulka(dny.length - 1, true);
  inzerce();
  poradna();
  soutez();
  archiv();
  cisla();
} catch (e) {
  $('titulek').textContent = 'Redakce má výpadek';
  $('komentar').textContent = `Šatník se nenačetl: ${e.message}`;
  console.error(e);
}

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

// ---------- titulní strana: jedno vydání = jeden den deníku ----------
function ovladaniTitulky() {
  $('b-starsi').onclick = () => titulka(vydani - 1);
  $('b-novejsi').onclick = () => titulka(vydani + 1);
  const otevri = e => {
    const img = e.target.closest('.z img');
    if (!img || (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    karta(D.mapa[img.dataset.id]);
  };
  $('figura').addEventListener('click', otevri);
  $('figura').addEventListener('keydown', otevri);
  $('karta-zavrit').onclick = () => $('karta').close();
  $('karta').addEventListener('click', e => { if (e.target === $('karta')) $('karta').close(); }); // klik vedle karty
  new ResizeObserver(() => sipky()).observe($('scena'));
}

function titulka(i, prvni = false) {
  const { dny, mapa, looky } = D;
  const den = dny[i];
  vydani = i;
  $('udaje').innerHTML = [['Ročník', '1'], ['Číslo', String(i + 1)], ['Vydání', fmt(den?.datum ?? dnes(), { weekday: 'long', day: 'numeric', month: 'long' })], ['Cena', '0 Kč']]
    .map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');
  $('b-starsi').disabled = i <= 0;
  $('b-novejsi').disabled = i >= dny.length - 1;
  for (const id of ['pozn-l', 'pozn-r', 'figura']) $(id).replaceChildren();
  cile = [];
  hlavni = null;
  for (const id of ['trend', 'datum', 'popisek']) $(id).hidden = !den;
  if (!den) {
    $('kicker').textContent = 'Ticho před bouří';
    $('titulek').textContent = 'Roman se ještě neoblékl';
    $('komentar').textContent = 'Nebo to zatím nepřiznal. První vydání vyjde večer.';
    fig = postava([]);
    $('figura').append(fig);
    $('pocasi').hidden = true;
    burza([]);
    return;
  }
  const kusy = den.kusy.map(id => mapa[id]).filter(Boolean);
  const t = titulek(den, mapa, dny);
  $('kicker').textContent = t.kicker;
  $('titulek').textContent = t.text;
  $('komentar').textContent = komentar(den, mapa, dny);
  fig = postava(kusy);
  for (const img of fig.querySelectorAll('.z img')) {
    img.tabIndex = 0;
    img.setAttribute('role', 'button');
    img.setAttribute('aria-label', `${img.alt}: karta kusu`);
  }
  $('figura').append(fig);

  const vcera = dnes(new Date(Date.now() - 864e5));
  const kdy = den.datum === dnes() ? 'dnes' : den.datum === vcera ? 'včera' : fmt(den.datum, { weekday: 'long' });
  $('datum').textContent = `${kdy} ${fmt(den.datum, { day: 'numeric', month: 'numeric' })}`;
  $('popisek').innerHTML = `<b>Roman, ${kdy}.</b> Svědci popisují: ${vyjmenuj(kusy.map(k => male(k.nazev)))}. Na kus ťukni a dozvíš se víc. Foto: redakce`;
  pocasi(den, kusy);
  $('trend').innerHTML = trendKarta(nejlepsiLook(outfitDne(den, mapa), looky), 'Roman si dnes jde vlastní cestou. Odvaha, nebo nehoda?');
  burza(dny.slice(0, i + 1));
  poznamky(kusy, i);
  hlavni = kusy.find(k => t.text.includes(k.nazev)) ?? kusy.find(k => k.typ === 'bunda') ?? kusy[0];
  document.fonts.ready.then(() => kresli(prvni ? '.9s' : '0s'));
}

function pocasi(den, kusy) {
  const p = den.pocasi;
  $('pocasi').hidden = !p;
  if (!p) return;
  const venku = kusy.find(k => k.typ === 'bunda') ?? kusy.find(k => k.typ === 'mikina') ?? kusy[0];
  $('pocasi').innerHTML = `<span class="paska"></span><span class="paska druha"></span><div class="papir">
    <p class="rubrika">Počasí</p><div class="stupne">${p.t}<small>°C</small></div>
    <p class="popis">${ikonaPocasi(p.kod)} ${pocasiText(p.kod)[1]}${p.dest ? ', prší' : ''}</p>
    <p class="drobne">Přes den od ${p.min} do ${p.max} °C.${venku ? ` Roman nasadil: ${male(venku.nazev)}.` : ''}</p></div>`;
}

// Poznámky fixem: kam šipka míří (podíl šířky a výšky postavy) a co se k tomu napíše. Ťuknutí otevře kartu kusu.
function poznamky(kusy, i) {
  const { dny } = D;
  const ma = typ => kusy.some(k => k.typ === typ);
  cile = kusy.map(k => {
    const zakryto = (k.typ === 'triko' && (ma('mikina') || ma('bunda'))) || (k.typ === 'mikina' && ma('bunda'));
    const bod = { bunda: [0.14, 0.33], mikina: zakryto ? [0.58, 0.19] : [0.82, 0.36], triko: zakryto ? [0.6, 0.2] : [0.2, 0.3],
      kalhoty: [0.34, 0.68], boty: [0.76, 0.95] }[k.typ];
    let n = 1;
    while (i - n >= 0 && dny[i - n].kusy.includes(k.id)) n++;
    const poprve = i > 0 && !dny.slice(0, i).some(d => d.kusy.includes(k.id));
    const text = k.typ !== 'boty' && n >= 2 ? `${male(k.nazev)}, už ${n}. den v kuse`
      : zakryto ? `pod tím ${male(k.nazev)}` : poprve ? `${male(k.nazev)}, poprvé!` : male(k.nazev);
    return { k, bod, text };
  }).sort((a, b) => a.bod[1] - b.bod[1]);
  for (const c of cile) {
    const li = document.createElement('li');
    li.innerHTML = `<button type="button" class="fix">${c.text}</button>`;
    li.firstChild.onclick = () => karta(c.k);
    c.li = li;
    $(c.bod[0] < 0.5 ? 'pozn-l' : 'pozn-r').append(li);
    const zona = fig.querySelector(`.z-${c.k.typ}`);
    li.addEventListener('pointerenter', () => zona.classList.add('zvednout'));
    li.addEventListener('pointerleave', () => zona.classList.remove('zvednout'));
  }
}

// Šipky od poznámek ke kusům a červený kroužek kolem kusu z titulku.
function sipky() {
  const svg = $('sipky');
  if (!fig) return;
  const S = $('scena').getBoundingClientRect(), F = fig.getBoundingClientRect();
  svg.setAttribute('viewBox', `0 0 ${S.width} ${S.height}`);
  const cary = uzky.matches ? [] : cile.map((c, i) => {
    const r = c.li.getBoundingClientRect(), vlevo = c.bod[0] < 0.5;
    const sx = (vlevo ? r.right + 10 : r.left - 10) - S.left, sy = r.top + r.height / 2 - S.top;
    const ex = F.left - S.left + F.width * c.bod[0], ey = F.top - S.top + F.height * c.bod[1];
    const mx = (sx + ex) / 2, smer = ex > mx ? 0 : Math.PI;
    const hrot = u => `${(ex - 15 * Math.cos(smer + u)).toFixed(1)} ${(ey - 15 * Math.sin(smer + u)).toFixed(1)}`;
    return `<path class="cara" style="--i: ${i}" d="M${sx.toFixed(1)} ${sy.toFixed(1)} C${mx.toFixed(1)} ${(sy - 20).toFixed(1)} ${mx.toFixed(1)} ${ey.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)} M${hrot(0.55)} L${ex.toFixed(1)} ${ey.toFixed(1)} L${hrot(-0.55)}"/>`;
  });
  let kruh = '';
  if (hlavni) {
    const Z = fig.querySelector(`.z-${hlavni.typ}`).getBoundingClientRect();
    const cx = Z.left - S.left + Z.width / 2, cy = Z.top - S.top + Z.height / 2;
    const rx = Math.max(Z.width * 0.62, 50), ry = Math.max(Z.height * 0.6, 34);
    // ručně tažená elipsa: o kousek přetažená a mírně roztřesená
    const body = Array.from({ length: 41 }, (_, j) => {
      const a = -0.5 + (j / 40) * Math.PI * 2.15, q = 1 + Math.sin(j * 0.8) * 0.03;
      return `${(cx + rx * q * Math.cos(a)).toFixed(1)} ${(cy + ry * q * Math.sin(a)).toFixed(1)}`;
    });
    kruh = ['kruh-pod', 'kruh'].map(c => `<path class="${c}" style="--i: ${cary.length}" d="M${body.join(' L')}"/>`).join('');
  }
  svg.innerHTML = FIX + cary.join('') + kruh;
  svg.querySelectorAll('path').forEach(p => p.style.setProperty('--l', Math.ceil(p.getTotalLength())));
}

function kresli(start) {
  sipky();
  if (klidne) return;
  const svg = $('sipky');
  svg.style.setProperty('--start', start);
  svg.classList.remove('kresli');
  void svg.getBoundingClientRect(); // restart animace
  svg.classList.add('kresli');
  clearTimeout(kresli.t);
  kresli.t = setTimeout(() => svg.classList.remove('kresli'), 3000);
}

// Kolikrát kus Roman nosil 7 dní před vydáním proti týdnu předtím.
function burza(dny) {
  $('burza').closest('section').hidden = !dny.length;
  if (!dny.length) return;
  const konec = new Date(`${dny.at(-1).datum}T12:00`);
  const hranice = n => dnes(new Date(konec - n * 864e5));
  const tyden = dny.filter(d => d.datum > hranice(7)), minuly = dny.filter(d => d.datum > hranice(14) && d.datum <= hranice(7));
  const pocet = (seznam, id) => seznam.filter(d => d.kusy.includes(id)).length;
  const radky = D.obleceni.filter(k => k.typ !== 'boty')
    .map(k => ({ k, ted: pocet(tyden, k.id), pred: pocet(minuly, k.id) }))
    .filter(r => r.ted || r.pred).sort((a, b) => b.ted - a.ted || a.pred - b.pred).slice(0, 6);
  $('burza').innerHTML = '<thead><tr><th>Kus</th><th>Týden</th><th>Změna</th></tr></thead><tbody>' + radky.map(({ k, ted, pred }) => {
    const z = ted - pred;
    return `<tr><td>${k.nazev}</td><td>${ted}×</td><td class="${z > 0 ? 'nahoru' : z < 0 ? 'dolu' : ''}">${z > 0 ? `▲ +${z}` : z < 0 ? `▼ ${z}` : '= 0'}</td></tr>`;
  }).join('') + '</tbody>';
}

function inzerce() {
  const { obleceni, denik, st, dny } = D;
  const den = dny.at(-1);
  const ads = [];
  for (const typ of ['triko', 'mikina', 'kalhoty']) {
    const kusy = obleceni.filter(k => k.typ === typ);
    if (kusy.length && kusy.every(k => jeSpinavy(k, denik))) ads.push(['Hledá se', `${CISTE[typ]}. Spěchá. Zn.: pračka nestíhá.`]);
  }
  const vKosi = obleceni.filter(k => k.prani && jeSpinavy(k, denik)).length;
  if (vKosi) ads.push(['Práce', `Pračka hledá brigádu. V koši ${vKosi >= 2 && vKosi <= 4 ? 'čekají' : 'čeká'} ${vKosi} ${kusu(vKosi)}.`]);
  if (st.nuda) ads.push(['Nabízím', `${st.nuda.kus.nazev}. Za 30 dní nošeno ${st.nuda.n}×, jako nové.`]);
  if (den?.pocasi?.t < 8) ads.push(['Vyměním', `${den.pocasi.t} °C za 22 °C. Zn.: kraťasy čekají.`]);
  ads.push(['Ztráty a nálezy', 'Ztratila se ponožka. Nálezce prosím o vrácení do pračky.']);
  $('inzerce').innerHTML = ads.slice(0, 4).map(([a, b]) => `<li><b>${a}:</b> ${b}</li>`).join('');
}

// ---------- karta kusu s pracími symboly ----------
const KRIZ = '<path d="M3 3l26 26M29 3L3 29"/>';
const vana = t => `<svg viewBox="0 0 32 32" role="img" aria-label="Praní na ${t} °C"><path d="M4 11l3 15h18l3-15"/><path d="M4 11c2 2 4 2 6 0s4-2 6 0 4 2 6 0 4-2 6 0"/><text x="16" y="23.5" text-anchor="middle">${t}</text></svg>`;
const susicka = ok => `<svg viewBox="0 0 32 32" role="img" aria-label="${ok ? 'Sušička povolena' : 'Nesušit v sušičce'}"><rect x="5" y="5" width="22" height="22"/><circle cx="16" cy="16" r="7"/>${ok ? '' : KRIZ}</svg>`;
function zehlicka(z) {
  const n = { nizka: 1, stredni: 2, vysoka: 3 }[z] ?? 0;
  const tecky = Array.from({ length: n }, (_, j) => `<circle class="tecka" cx="${19 - (n - 1) * 2.5 + j * 5}" cy="19.5" r="1.5"/>`).join('');
  return `<svg viewBox="0 0 32 32" role="img" aria-label="${n ? `Žehlit, ${n} ${n === 1 ? 'tečka' : 'tečky'}` : 'Nežehlit'}"><path d="M3 24C3 16 8 12 15 12h13v12z"/><path d="M15 12c0-4 2-5 5-5h8v5"/>${tecky}${n ? '' : KRIZ}</svg>`;
}

function karta(k) {
  const { dny, denik } = D;
  const p = k.prani, l = limit(k);
  const celkem = dny.filter(d => d.kusy.includes(k.id)).length;
  const posl = dny.findLast(d => d.kusy.includes(k.id));
  $('karta-obsah').innerHTML = `<img src="${k.obrazek}" alt="">
    <h2 id="karta-nazev">${k.nazev}</h2>
    <div class="symboly">${p ? `${vana(p.teplota)}${susicka(p.susicka)}${zehlicka(p.zehleni)}${p.narub ? '<span class="naruby">naruby</span>' : ''}` : '<span class="naruby">neprat</span>'}</div>
    <dl>
      <dt>Materiál</dt><dd>${k.material}</dd>
      <dt>Nošeno</dt><dd>${celkem}× v deníku${l != null ? `, od praní ${noseno(k, denik)} z ${l}${jeSpinavy(k, denik) ? ', teď v koši' : ''}` : ''}</dd>
      <dt>Naposledy</dt><dd>${posl ? fmt(posl.datum, { weekday: 'long', day: 'numeric', month: 'long' }) : 'zatím nikdy'}</dd>
      <dt>Počasí</dt><dd>od ${k.pocasi.min} do ${k.pocasi.max} °C, ${k.pocasi.dest ? 'déšť vydrží' : 'do deště ne'}</dd>
    </dl>`;
  $('karta').showModal();
}

// ---------- módní poradna: stejný výběr jako ráno v šatně, jen s předvoleným počasím ----------
function poradna() {
  const { obleceni, denik, looky, dny } = D;
  const posl = dny.at(-1)?.pocasi;
  let t = posl ? POCASI.reduce((a, [, x]) => (Math.abs(x - posl.t) < Math.abs(a - posl.t) ? x : a), POCASI[0][1]) : 11;
  let dest = !!posl?.dest, barvy = [], nabidka = [], i = 0;

  const navrhni = () => { nabidka = navrhy(obleceni, denik, { t, dest }, { looky, barvy }); i = 0; ukaz(); };
  function ukaz() {
    const n = nabidka[i];
    prekresli($('p-pocasi'), POCASI.map(([nazev, x]) => `<button type="button" class="cip" data-k="${x}" aria-pressed="${x === t}">${nazev}<small>${x} °C</small></button>`).join('')
      + `<button type="button" class="cip" data-k="dest" aria-pressed="${dest}">Prší</button>`);
    prekresli($('p-barvy'), [...new Set([...barvyNaDnes(obleceni, denik, { t, dest }), ...barvy])].map(b => cip(b, barvy.includes(b))).join(''));
    $('p-figura').replaceChildren(postava(Object.values(n.outfit)));
    $('p-trend').innerHTML = trendKarta(n, 'Z čistých věcí teď žádný trend nesložím. Zkus jinou barvu.');
    $('p-kusy').innerHTML = rozlozeno(n.outfit);
    $('p-chybi').textContent = coChybi(n.outfit, barvy);
    $('p-znovu').disabled = nabidka.length < 2;
  }
  $('p-pocasi').addEventListener('click', e => {
    const b = e.target.closest('.cip');
    if (!b) return;
    if (b.dataset.k === 'dest') dest = !dest; else t = +b.dataset.k;
    navrhni();
  });
  $('p-barvy').addEventListener('click', e => {
    const b = e.target.closest('.cip');
    if (!b) return;
    barvy = barvy.includes(b.dataset.k) ? barvy.filter(x => x !== b.dataset.k) : [...barvy, b.dataset.k];
    navrhni();
  });
  $('p-znovu').onclick = () => { i = (i + 1) % nabidka.length; ukaz(); };
  navrhni();
}

function soutez() {
  const o = oblekacka({ hriste: $('hriste'), obleceni: D.obleceni, pozadi: '#59c3f0', popisek: 'ROMANOVINY: MŮJ ROMAN', font: 'Anton' });
  $('b-zamichat').onclick = o.zamichat;
  $('b-svlect').onclick = o.svlect;
  $('b-dnes').onclick = () => o.obleknout(D.dny.at(-1)?.kusy ?? []);
  $('b-ulozit').onclick = () => o.ulozit();
}

// ---------- starší vydání jako kontaktní arch: ťuknutí otevře vydání nahoře ----------
function archiv() {
  const { dny, mapa, st } = D;
  const film = $('film');
  if (!dny.length) { film.innerHTML = '<p class="prazdno">Zatím žádné vydání. První vyjde večer.</p>'; return; }
  const znacky = new Map();
  if (st.zima) znacky.set(st.zima.datum, `nejvíc zima, ${st.zima.pocasi.t} °C`);
  if (st.serie && !znacky.has(st.serie.datum)) znacky.set(st.serie.datum, `${male(st.serie.kus.nazev)} ${st.serie.n}× po sobě`);
  if (st.vrstvy && !znacky.has(st.vrstvy.datum)) znacky.set(st.vrstvy.datum, `${st.vrstvy.kusy.length} ${kusu(st.vrstvy.kusy.length)} najednou`);
  dny.map((d, i) => ({ d, i })).reverse().slice(0, 48).forEach(({ d, i }) => {
    const el = document.createElement('figure');
    el.className = 'policko';
    el.tabIndex = 0;
    el.setAttribute('role', 'button');
    el.setAttribute('aria-label', `Otevřít vydání č. ${i + 1}, ${fmt(d.datum, { weekday: 'long', day: 'numeric', month: 'long' })}`);
    const snimek = document.createElement('div');
    snimek.className = 'snimek';
    snimek.append(postava(d.kusy.map(id => mapa[id]).filter(Boolean)));
    el.append(snimek);
    el.insertAdjacentHTML('beforeend', `<p class="okraj"><span>▸${i + 1}</span><span>${fmt(d.datum, { day: 'numeric', month: 'numeric' })}</span><span>${d.pocasi ? `${d.pocasi.t}°` : ''}</span></p>
      <figcaption class="film-titulek">${titulek(d, mapa, dny).text}</figcaption>`);
    const z = znacky.get(d.datum);
    if (z) {
      el.insertAdjacentHTML('afterbegin', `<svg class="krouzek" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="M52 3 C84 2 98 24 97 52 C96 82 74 98 47 97 C17 96 2 76 3 47 C4 21 25 5 58 7"/></svg>`);
      el.insertAdjacentHTML('beforeend', `<p class="tuzka">${z}</p>`);
    }
    const otevri = () => {
      titulka(i);
      scrollTo({ top: 0, behavior: klidne ? 'auto' : 'smooth' });
      $('titulek').focus({ preventScroll: true });
    };
    el.addEventListener('click', otevri);
    el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); otevri(); } });
    film.append(el);
  });
}

// ---------- čísla ----------
// Čárky jako na zdi cely: po čtyřech svislých přeškrtnutí.
function carky(n, seed) {
  const r = rng(seed), d = [];
  for (let i = 0; i < n; i++) {
    const g = Math.floor(i / 5), j = i % 5, x0 = g * 50;
    if (j < 4) {
      const x = x0 + 6 + j * 9 + (r() - 0.5) * 2;
      d.push(`M${x.toFixed(1)} ${(3 + r() * 3).toFixed(1)} L${(x + (r() - 0.5) * 3).toFixed(1)} ${(37 - r() * 3).toFixed(1)}`);
    } else d.push(`M${x0} ${(31 + r() * 3).toFixed(1)} L${x0 + 42} ${(8 + r() * 3).toFixed(1)}`);
  }
  const w = Math.max(1, Math.ceil(n / 5)) * 50;
  return `<svg viewBox="0 0 ${w} 40" width="${w}" height="40" aria-hidden="true"><path d="${d.join(' ')}"/></svg>`;
}

function rozeta(v, st) {
  const cipy = Array.from({ length: 48 }, (_, i) => {
    const a = (i / 48) * Math.PI * 2, R = i % 2 ? 108 : 122;
    return `${(150 + R * Math.cos(a)).toFixed(1)},${(150 + R * Math.sin(a)).toFixed(1)}`;
  }).join(' ');
  return `<svg viewBox="0 0 300 400" role="img" aria-label="Kus měsíce: ${v.kus.nazev}, ${v.n}× za ${st.nazevMesice}">
    <path d="M118 230 L84 392 L112 372 L130 398 L156 240 Z" fill="#e30613"/><path d="M182 230 L216 392 L188 372 L170 398 L144 240 Z" fill="#000"/>
    <polygon points="${cipy}" fill="#e30613"/><circle cx="150" cy="150" r="98" fill="#fff"/>
    <circle cx="150" cy="150" r="90" fill="none" stroke="#000" stroke-width="1.5" stroke-dasharray="3 5"/>
    <path id="oblouk" d="M150 150 m-78 0 a78 78 0 1 1 156 0 a78 78 0 1 1 -156 0" fill="none"/>
    <text><textPath href="#oblouk" startOffset="2%">KUS MĚSÍCE ★ ${st.nazevMesice.toLocaleUpperCase('cs')} ★ KUS MĚSÍCE ★</textPath></text>
    <image href="${v.kus.obrazek}" x="98" y="104" width="104" height="96" preserveAspectRatio="xMidYMid meet"/></svg>
    <figcaption><b>${v.kus.nazev}</b><span>${v.n}× za ${st.nazevMesice}</span></figcaption>`;
}

function cisla() {
  const { st, dny, mapa, looky } = D;
  const v = st.top[0];
  if (v) $('rozeta').innerHTML = rozeta(v, st); else $('rozeta').remove();
  $('carky').innerHTML = st.top.length
    ? `<h3>Nejnošenější kusy za ${st.nazevMesice}</h3><ol>${st.top.slice(0, 5).map((x, i) =>
      `<li title="${x.kus.nazev}: ${x.n}×"><span>${x.kus.nazev}</span>${carky(x.n, i + 3)}<b>${x.n}×</b></li>`).join('')}</ol>`
    : '<p class="prazdno">Až Roman něco obleče, začnou přibývat čárky.</p>';
  const celkem = st.barvy.reduce((s, b) => s + b.n, 0);
  const pct = n => Math.round((n / celkem) * 100);
  $('podil').innerHTML = celkem ? `<h3>Čím Roman svítí</h3>
    <div class="pruh" role="img" aria-label="Podíl barev ve všech outfitech: ${st.barvy.map(b => `${BARVY[b.barva] ?? b.barva} ${pct(b.n)} %`).join(', ')}">${st.barvy.map(b =>
      `<span style="--n: ${b.n}; --c: ${b.hex}" title="${BARVY[b.barva] ?? b.barva}: ${b.n}× (${pct(b.n)} %)"></span>`).join('')}</div>
    <ul class="legenda">${st.barvy.map(b => `<li><i style="--c: ${b.hex}"></i><span>${BARVY[b.barva] ?? b.barva}</span><b>${pct(b.n)} %</b></li>`).join('')}</ul>` : '';
  const vTrendu = dny.map(d => nejlepsiLook(outfitDne(d, mapa), looky)).filter(x => x.look && x.shoda >= 0.75);
  const pocty = {};
  for (const x of vTrendu) pocty[x.look.nazev ?? x.look.popis] = (pocty[x.look.nazev ?? x.look.popis] ?? 0) + 1;
  const nejTrend = Object.entries(pocty).sort((a, b) => b[1] - a[1])[0];
  const razitka = [
    [`${st.pocetDni}`, `${dni(st.pocetDni)} v deníku`],
    dny.length && [`${vTrendu.length}/${dny.length}`, `${dni(dny.length)} v trendu`],
    nejTrend && [`${nejTrend[1]}×`, `${nejTrend[0]}, nejčastější trend`],
    st.zima && [`${st.zima.pocasi.t} °C`, `nejvíc zima, ${fmt(st.zima.datum, { day: 'numeric', month: 'numeric' })}`],
    st.barvy[0] && [BARVY[st.barvy[0].barva] ?? st.barvy[0].barva, 'nejčastější barva'],
    st.nuda && [`${st.nuda.n}×`, `${male(st.nuda.kus.nazev)} za 30 dní`],
  ].filter(Boolean);
  const r = rng(5);
  $('razitka').innerHTML = razitka.map(([b, t]) => `<p class="razitko" style="--r: ${(r() * 12 - 6).toFixed(1)}deg"><b>${b}</b>${t}</p>`).join('');
}

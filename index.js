import { TYPY, nactiJSON, postava, obrazek, komentar, pocasiText, dnes, NEUTRALNI, BARVY } from './shared.js';

const $ = id => document.getElementById(id);
const fmt = (datum, o) => new Date(`${datum}T12:00`).toLocaleDateString('cs-CZ', o);
const NALEPKY = ['var(--green)', 'var(--purple)', 'var(--yellow)', 'var(--sky)', 'var(--orange)', 'var(--paper)'];

try {
  const [obleceni, denik] = await Promise.all([nactiJSON('obleceni.json'), nactiJSON('denik.json')]);
  const mapa = Object.fromEntries(obleceni.map(k => [k.id, k]));
  const dny = [...denik.dny].sort((a, b) => a.datum.localeCompare(b.datum));
  const kusyDne = d => d.kusy.map(id => mapa[id]).filter(Boolean);
  hero(dny, kusyDne, mapa);
  builder(obleceni, dny);
  archiv(dny, kusyDne);
  statistiky(dny, mapa, obleceni);
} catch (e) {
  $('komentar').textContent = `Šatník se zasekl: ${e.message}`;
}

function hero(dny, kusyDne, mapa) {
  const den = dny.at(-1);
  const misto = $('dnes-postava');
  if (!den) {
    misto.append(postava([]));
    $('komentar').textContent = 'Roman se ještě neoblékl. Nebo to zatím nepřiznal.';
    $('dnes-datum').textContent = 'Zatím nic';
    return;
  }
  const p = postava(kusyDne(den));
  p.classList.add('velka');
  p.tabIndex = 0;
  p.setAttribute('role', 'button');
  p.setAttribute('aria-label', 'Rozložit outfit na vrstvy');
  p.addEventListener('click', () => p.classList.toggle('rozloz'));
  p.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); p.classList.toggle('rozloz'); } });
  misto.append(p);

  const vcera = dnes(new Date(Date.now() - 864e5));
  const kdy = den.datum === dnes() ? 'Dnes' : den.datum === vcera ? 'Včera' : fmt(den.datum, { weekday: 'long' });
  $('dnes-datum').textContent = `${kdy} · ${fmt(den.datum, { day: 'numeric', month: 'long' })}`;
  $('komentar').textContent = komentar(den, mapa, dny);

  const stitky = kusyDne(den).map((k, i) => {
    const s = document.createElement('span');
    s.className = 'stitek';
    s.style.cssText = `--c: ${NALEPKY[i % NALEPKY.length]}; --r: ${i % 2 ? 4 : -5}deg`;
    s.innerHTML = `<small>${TYPY[k.typ].nazev}</small>${k.nazev}`;
    return s;
  });
  if (den.pocasi) {
    const [ikona, popis] = pocasiText(den.pocasi.kod);
    const o = document.createElement('div');
    o.className = 'odznak';
    o.innerHTML = `<b>${den.pocasi.t} °C</b>${ikona} ${popis}${den.pocasi.dest ? '<br>a prší' : ''}`;
    $('stitky-r').append(o);
  }
  stitky.forEach((s, i) => $(i % 2 ? 'stitky-r' : 'stitky-l').append(s));
}

function builder(obleceni, dny) {
  const hriste = $('hriste');
  const fig = postava([]);
  fig.classList.add('cil');
  hriste.append(fig);
  const kusy = obleceni.map(k => {
    const img = obrazek(k);
    img.tabIndex = 0;
    img.setAttribute('role', 'button');
    img.setAttribute('aria-label', `${k.nazev}: obléct nebo svléct`);
    return img;
  });

  const box = el => el.getBoundingClientRect();
  function rozhod(img) {
    img.className = 'volny';
    hriste.append(img);
    const H = box(hriste), F = box(fig), w = img.offsetWidth, h = img.offsetHeight;
    const fx = F.left - H.left, fy = F.top - H.top;
    const jine = [...hriste.querySelectorAll('.volny')].filter(i => i !== img).map(i => [i.offsetLeft, i.offsetTop]);
    // náhodné místo mimo postavu, co nejdál od ostatních kusů
    let nej = { x: 0, y: 0, d: -1 };
    for (let i = 0; i < 150; i++) {
      const x = Math.random() * (H.width - w), y = Math.random() * (H.height - h);
      if (!(x + w < fx - 20 || x > fx + F.width + 20 || y + h < fy - 10 || y > fy + F.height + 10)) continue;
      const d = Math.min(Infinity, ...jine.map(([a, b]) => Math.hypot(a - x, b - y)));
      if (d > nej.d) nej = { x, y, d };
      if (d > w * 0.8) break;
    }
    img.style.left = `${(nej.x / H.width) * 100}%`;
    img.style.top = `${(nej.y / H.height) * 100}%`;
    img.style.transform = `rotate(${Math.round(Math.random() * 24 - 12)}deg)`;
  }
  function oblec(img) {
    const z = fig.querySelector(`.z-${img.dataset.typ}`);
    const stary = z.querySelector('img');
    if (stary && stary !== img) rozhod(stary);
    img.className = 'vrstva';
    img.style.cssText = '';
    z.append(img);
  }
  const prepni = img => (img.classList.contains('vrstva') ? rozhod(img) : oblec(img));
  const svlect = () => fig.querySelectorAll('.z img').forEach(rozhod);

  // tahání myší i prstem; capture na hřišti, protože kus během tahu měníme rodiče
  let tah = null;
  hriste.addEventListener('pointerdown', e => {
    const img = e.target.closest('img.volny, .z img');
    if (!img) return;
    e.preventDefault();
    const r = box(img);
    tah = { img, sx: e.clientX, sy: e.clientY, dx: e.clientX - r.left, dy: e.clientY - r.top, pohyb: false };
    hriste.setPointerCapture(e.pointerId);
  });
  hriste.addEventListener('pointermove', e => {
    if (!tah) return;
    if (!tah.pohyb) {
      if (Math.hypot(e.clientX - tah.sx, e.clientY - tah.sy) < 6) return;
      tah.pohyb = true;
      if (!tah.img.classList.contains('volny')) {
        rozhod(tah.img);
        tah.dx = tah.img.offsetWidth / 2;
        tah.dy = tah.img.offsetHeight / 2;
      }
      tah.img.classList.add('tazeny');
    }
    const H = box(hriste);
    tah.img.style.left = `${((e.clientX - H.left - tah.dx) / H.width) * 100}%`;
    tah.img.style.top = `${((e.clientY - H.top - tah.dy) / H.height) * 100}%`;
  });
  hriste.addEventListener('pointerup', e => {
    if (!tah) return;
    const { img, pohyb } = tah;
    tah = null;
    img.classList.remove('tazeny');
    if (!pohyb) return prepni(img);
    const F = box(fig);
    if (e.clientX > F.left - 30 && e.clientX < F.right + 30 && e.clientY > F.top && e.clientY < F.bottom) oblec(img);
  });
  hriste.addEventListener('pointercancel', () => { tah?.img.classList.remove('tazeny'); tah = null; });
  hriste.addEventListener('keydown', e => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('img.volny, .z img')) {
      e.preventDefault();
      prepni(e.target);
      e.target.focus();
    }
  });

  $('b-zamichat').onclick = () => {
    for (const typ of Object.keys(TYPY)) {
      const m = kusy.filter(i => i.dataset.typ === typ);
      if (m.length) oblec(m[Math.floor(Math.random() * m.length)]);
    }
  };
  $('b-svlect').onclick = svlect;
  $('b-dnes').onclick = () => {
    svlect();
    for (const id of dny.at(-1)?.kusy ?? []) {
      const img = kusy.find(i => i.dataset.id === id);
      if (img) oblec(img);
    }
  };
  // rozhodit až má hřiště šířku (ve skrytém tabu je při načtení 0)
  new ResizeObserver((_, ro) => { if (hriste.clientWidth) { ro.disconnect(); kusy.forEach(rozhod); } }).observe(hriste);
}

function archiv(dny, kusyDne) {
  const mrizka = $('archiv-mrizka');
  if (!dny.length) { mrizka.innerHTML = '<p class="prazdno">Archiv je zatím prázdný.</p>'; return; }
  dny.slice(-60).reverse().forEach((den, i) => {
    const el = document.createElement('article');
    el.className = 'den';
    el.style.setProperty('--r', `${((i * 7) % 5 - 2) * 1.4}deg`);
    el.innerHTML = `<span class="stitek" style="--c: ${NALEPKY[i % 5]}">${fmt(den.datum, { weekday: 'short', day: 'numeric', month: 'numeric' })}</span>`;
    el.append(postava(kusyDne(den)));
    if (den.pocasi) {
      const [ikona] = pocasiText(den.pocasi.kod);
      el.insertAdjacentHTML('beforeend', `<p>${ikona} ${den.pocasi.t} °C</p>`);
    }
    mrizka.append(el);
  });
}

function statistiky(dny, mapa, obleceni) {
  const misto = $('stats-mrizka');
  if (!dny.length) { misto.innerHTML = '<p class="prazdno">Statistiky přijdou, až bude co počítat.</p>'; return; }
  let mesic = dnes().slice(0, 7);
  if (!dny.some(d => d.datum.startsWith(mesic))) mesic = dny.at(-1).datum.slice(0, 7);
  const vMesici = dny.filter(d => d.datum.startsWith(mesic));
  const nazevMesice = fmt(`${mesic}-15`, { month: 'long' });
  const pocty = (seznam, klic = id => id) => {
    const p = {};
    for (const d of seznam) for (const id of d.kusy) if (mapa[id]) p[klic(id)] = (p[klic(id)] || 0) + 1;
    return Object.entries(p).sort((a, b) => b[1] - a[1]);
  };
  const top = pocty(vMesici).filter(([id]) => mapa[id].typ !== 'boty');
  const [vitezId, vitezN] = top[0] ?? [];
  const barvy = pocty(dny, id => mapa[id].barva).filter(([b]) => b);
  const nejbarva = barvy[0] && Object.values(mapa).find(k => k.barva === barvy[0][0]);
  const sPocasim = dny.filter(d => d.pocasi);
  const zima = sPocasim.reduce((a, d) => (!a || d.pocasi.t < a.pocasi.t ? d : a), null);
  const posledni30 = dny.filter(d => d.datum >= dnes(new Date(Date.now() - 30 * 864e5)));
  const pocty30 = Object.fromEntries(pocty(posledni30));
  const nuda = obleceni.filter(k => k.typ !== 'boty').sort((a, b) => (pocty30[a.id] ?? 0) - (pocty30[b.id] ?? 0))[0];

  misto.innerHTML = `
    ${vitezId ? `<div class="dlazdice kus-mesice" style="--c: var(--pink); --r: -1.5deg">
      <h3>Kus měsíce · ${nazevMesice}</h3>
      <img src="${mapa[vitezId].obrazek}" alt="" class="vrstva">
      <span class="velke">${mapa[vitezId].nazev}</span>
      <span>${vitezN}× za ${nazevMesice}</span></div>` : ''}
    <div class="dlazdice" style="--c: var(--green); --r: 1deg">
      <h3>Top 5 · ${nazevMesice}</h3>
      <ol class="top">${top.slice(0, 5).map(([id, n]) => `<li><span>${mapa[id].nazev}</span><b>${n}×</b><i style="--p: ${(n / top[0][1]) * 100}%"></i></li>`).join('')}</ol>
    </div>
    <div class="dlazdice" style="--c: var(--yellow); --r: -1deg"><h3>Dní v deníku</h3><span class="velke">${dny.length}</span></div>
    ${nejbarva ? `<div class="dlazdice" style="--c: var(--sky); --r: 1.5deg"><h3>Oblíbená barva</h3>
      <span class="velke"><span class="vzorek" style="background: ${nejbarva.barvaHex}"></span>${BARVY[nejbarva.barva] ?? nejbarva.barva}</span>
      <span>${NEUTRALNI.includes(nejbarva.barva) ? 'Bezpečná volba.' : 'Odvážné.'}</span></div>` : ''}
    ${zima ? `<div class="dlazdice" style="--c: var(--purple); --r: -2deg"><h3>Nejstudenější den</h3>
      <span class="velke">${zima.pocasi.t} °C</span><span>${fmt(zima.datum, { day: 'numeric', month: 'long' })}</span></div>` : ''}
    ${nuda ? `<div class="dlazdice" style="--c: var(--orange); --r: 1deg"><h3>Kus, co se nudí</h3>
      <span class="velke">${nuda.nazev}</span><span>${pocty30[nuda.id] ?? 0}× za posledních 30 dní</span></div>` : ''}`;
}

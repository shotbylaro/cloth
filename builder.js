// Oblékačka „Create your own Roman“: kusy se tahají myší nebo prstem na postavu.
// Sdílejí ji všechny návrhy, liší se jen vzhledem a tím, kde kusy čekají (domov).
import { TYPY, postava, obrazek } from './shared.js';

const box = el => el.getBoundingClientRect();

export function oblekacka({ hriste, obleceni, domov = null, pozadi = '#ff3d7f', popisek = '', font = 'sans-serif' }) {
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

  // Náhodné místo mimo postavu, co nejdál od ostatních kusů.
  function nahodne(img) {
    const H = box(hriste), F = box(fig), w = img.offsetWidth, h = img.offsetHeight;
    const fx = F.left - H.left, fy = F.top - H.top;
    const jine = [...hriste.querySelectorAll('.volny')].filter(i => i !== img).map(i => [i.offsetLeft, i.offsetTop]);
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

  function vratit(img) {
    img.className = 'volny';
    hriste.append(img);
    if (domov) domov(img, kusy.indexOf(img)); else nahodne(img);
  }
  function oblec(img) {
    const z = fig.querySelector(`.z-${img.dataset.typ}`);
    const stary = z.querySelector('img');
    if (stary && stary !== img) vratit(stary);
    img.className = 'vrstva';
    img.style.cssText = '';
    z.append(img);
  }
  const prepni = img => (img.classList.contains('vrstva') ? vratit(img) : oblec(img));
  const svlect = () => fig.querySelectorAll('.z img').forEach(vratit);

  // Capture na hřišti, protože kus během tahu mění rodiče.
  let tah = null;
  hriste.addEventListener('pointerdown', e => {
    const img = e.target.closest('img.volny, .z img');
    if (!img || !hriste.contains(img)) return;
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
        tah.img.className = 'volny';
        hriste.append(tah.img);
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
    else if (domov) vratit(img); // s pevným domovem (ramínka) se kus vrátí na místo
  });
  hriste.addEventListener('pointercancel', () => { tah?.img.classList.remove('tazeny'); tah = null; });
  hriste.addEventListener('keydown', e => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('img.volny, .z img')) {
      e.preventDefault();
      prepni(e.target);
      e.target.focus();
    }
  });

  // Rozmístit až má hřiště šířku (ve skrytém tabu je při načtení 0).
  const rozmistit = () => kusy.forEach(vratit);
  new ResizeObserver((_, ro) => { if (hriste.clientWidth) { ro.disconnect(); rozmistit(); } }).observe(hriste);

  // Obrázek postavy do PNG: na mobilu sdílení, jinak stažení.
  async function ulozit() {
    const F = box(fig), s = 2, pad = 48, dole = popisek ? 70 : 0;
    const c = document.createElement('canvas');
    c.width = (F.width + pad * 2) * s;
    c.height = (F.height + pad * 2 + dole) * s;
    const ctx = c.getContext('2d');
    ctx.scale(s, s);
    ctx.fillStyle = pozadi;
    ctx.fillRect(0, 0, c.width, c.height);
    const z = el => +getComputedStyle(el.parentElement === fig ? el : el.parentElement).zIndex || 0;
    const vrstvy = [...fig.querySelectorAll(':scope > img, .z img')].sort((a, b) => z(a) - z(b));
    for (const img of vrstvy) {
      await img.decode().catch(() => {});
      const r = box(img), st = getComputedStyle(img);
      let { left: x, top: y, width: w, height: h } = r;
      if (st.objectFit === 'contain' && img.naturalWidth) {
        const k = Math.min(w / img.naturalWidth, h / img.naturalHeight);
        const [px, py] = st.objectPosition.split(' ').map(v => parseFloat(v) / 100);
        x += (w - img.naturalWidth * k) * px;
        y += (h - img.naturalHeight * k) * py;
        w = img.naturalWidth * k;
        h = img.naturalHeight * k;
      }
      ctx.filter = img.classList.contains('telo') ? 'none' : 'drop-shadow(2px 0 0 #fff) drop-shadow(-2px 0 0 #fff) drop-shadow(0 2px 0 #fff) drop-shadow(0 -2px 0 #fff)';
      ctx.drawImage(img, x - F.left + pad, y - F.top + pad, w, h);
    }
    if (popisek) {
      await document.fonts.ready;
      ctx.filter = 'none';
      ctx.fillStyle = '#000';
      ctx.font = `40px ${font}`;
      ctx.textAlign = 'center';
      ctx.fillText(popisek, F.width / 2 + pad, F.height + pad * 2 + 30);
    }
    const blob = await new Promise(r => c.toBlob(r, 'image/png'));
    const soubor = new File([blob], 'muj-roman.png', { type: 'image/png' });
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [soubor] })) {
      return navigator.share({ files: [soubor], title: 'Můj Roman' }).catch(() => {});
    }
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: 'muj-roman.png' });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }

  return {
    fig, kusy, oblec, svlect, ulozit,
    zamichat() {
      for (const typ of Object.keys(TYPY)) {
        const m = kusy.filter(i => i.dataset.typ === typ);
        if (m.length) oblec(m[Math.floor(Math.random() * m.length)]);
      }
    },
    obleknout(ids) {
      svlect();
      for (const id of ids) {
        const img = kusy.find(i => i.dataset.id === id);
        if (img) oblec(img);
      }
    },
  };
}

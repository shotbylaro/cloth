// Kontrola logiky šatny, dat a sestavení webu: node tools/test.mjs
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { noseno, jeSpinavy, potrebneTypy, navrhy, barvyNaDnes, davky, barvySedi, sedi, shoda, nejlepsiLook, ikonaPocasi, trendKarta, coChybi,
  BARVY, TYPY, vrstvyNavic, predloha } from '../shared.js';

const KOREN = fileURLToPath(new URL('..', import.meta.url));
const nacti = cesta => JSON.parse(readFileSync(join(KOREN, cesta), 'utf8'));
// Logika se zkouší na ukázkovém šatníku v tools/ukazka, skutečná data jsou v soukromém repu (složka data/).
const obleceni = nacti('tools/ukazka/obleceni.json');
const mapa = Object.fromEntries(obleceni.map(k => [k.id, k]));
const triko = mapa['triko-bile'];

const denik = { dny: [{ datum: '2026-11-10', kusy: ['triko-bile'] }, { datum: '2026-11-12', kusy: ['triko-bile'] }], vyprano: { 'triko-bile': '2026-11-11' } };
assert.equal(noseno(triko, denik), 1, 'počítá jen nošení po praní');
assert.equal(jeSpinavy(triko, denik), false, 'triko vydrží víc dní');
const triDny = { dny: ['2026-11-12', '2026-11-13', '2026-11-14'].map(datum => ({ datum, kusy: ['triko-bile'] })), vyprano: {} };
assert.equal(jeSpinavy(triko, triDny), true, 'po 3 nošeních do koše');
assert.equal(jeSpinavy(triko, { dny: [], vyprano: {}, dokose: { 'triko-bile': '2026-11-14' } }), true, 'ručně do koše');
assert.equal(jeSpinavy(mapa['boty-bile'], { dny: Array(50).fill({ datum: '2026-11-12', kusy: ['boty-bile'] }), vyprano: {} }), false, 'boty nikdy do koše');
assert.equal(noseno(triko, { dny: [{ datum: '2026-11-13', kusy: [], poznamka: 'jen poznámka' }], vyprano: {} }), 0, 'den bez kusů nevadí');

assert.deepEqual(potrebneTypy(2, false).sort(), ['boty', 'bunda', 'kalhoty', 'mikina', 'spodni', 'triko']);
assert.ok(potrebneTypy(10, true).includes('bunda'), 'déšť pod 15 °C = bunda');
assert.ok(!potrebneTypy(10, false).includes('bunda'));
assert.deepEqual(potrebneTypy(25, false).sort(), ['boty', 'kalhoty', 'triko']);

const prazdny = { dny: [], vyprano: {} };
for (let t = -10; t <= 30; t++) {
  for (const dest of [false, true]) {
    const n = navrhy(obleceni, denik, { t, dest });
    assert.ok(n.length, `žádný návrh na ${t} °C`);
    for (const { outfit } of n) {
      for (const k of Object.values(outfit).filter(Boolean)) {
        assert.ok(sedi(k, { t, dest }), `${k.id} nesedí na ${t} °C / déšť ${dest}`);
        assert.ok(!jeSpinavy(k, denik), `${k.id} je špinavý`);
      }
      assert.ok(barvySedi(Object.values(outfit).filter(Boolean)), 'max jedna výrazná barva');
    }
  }
}
const zamek = navrhy(obleceni, prazdny, { t: 25, dest: false }, { zamcene: { bunda: mapa['bunda-zimni'], mikina: null } })[0].outfit;
assert.equal(zamek.bunda.id, 'bunda-zimni', 'zamčený kus zůstane i mimo počasí');
assert.equal(zamek.mikina, null, 'zamčené „nic“ zůstane nic');

// výběr barev: vybraná barva vyhrává, dvě výrazné naráz nejdou
assert.equal(navrhy(obleceni, prazdny, { t: 10, dest: false }, { barvy: ['ruzova'] })[0].outfit.mikina.id, 'mikina-ruzova');
const dve = navrhy(obleceni, prazdny, { t: 25, dest: false }, { barvy: ['ruzova', 'zluta'] })[0];
assert.equal(dve.barvy, 1);
assert.equal(dve.outfit.triko.id, 'triko-zlute');
assert.ok(barvyNaDnes(obleceni, prazdny, { t: 25, dest: false }).includes('zluta'));
assert.ok(!barvyNaDnes(obleceni, prazdny, { t: 25, dest: false }).includes('ruzova'), 'mikina se ve 25 °C nenabízí');

// při jinak stejné shodě vyhraje oblíbený kus
const dvojcata = [{ ...mapa['triko-cerne'], id: 'a' }, { ...mapa['triko-cerne'], id: 'b', oblibene: true }, mapa['kalhoty-cerne'], mapa['boty-cerne']];
for (let i = 0; i < 20; i++) assert.equal(navrhy(dvojcata, prazdny, { t: 25, dest: false })[0].outfit.triko.id, 'b', 'oblíbené triko má přednost');

// vrstvy podle teploty
assert.deepEqual(vrstvyNavic(obleceni, prazdny, { t: 12, dest: false }), [], 'v teple nic navíc');
const zima = vrstvyNavic(obleceni, prazdny, { t: -5, dest: false }, { triko: mapa['triko-bile'] });
assert.equal(zima.length, 3);
assert.match(zima[0], /^Pod triko ještě TR2 černé triko/, 'spodní vrstva je jiné neutrální triko než to vybrané');
assert.match(zima[1], /podvlékačky/);
assert.equal(vrstvyNavic(obleceni, prazdny, { t: -5, dest: false }, { spodni: mapa['triko-bile'] }).length, 2, 'se spodní vrstvou v outfitu už ji neradí');
assert.ok(barvySedi([{ typ: 'triko', barva: 'zluta' }, { typ: 'spodni', barva: 'cervena' }]), 'spodní vrstva se do barev nepočítá');

const spinave = { dny: [], vyprano: {}, dokose: { 'triko-bile': '2026-11-20', 'triko-cerne': '2026-11-20', 'triko-zlute': '2026-11-20' } };
const d = davky(obleceni, spinave);
assert.deepEqual(d.map(x => `${x.teplota}-${x.skupina}`).sort(), ['30-svetle', '40-tmave', '60-svetle']);
assert.equal(d.reduce((s, x) => s + x.kusy.length, 0), 3);

// vkus z Pinterestu
const look = { kusy: { mikina: 'cerna', kalhoty: 'denim', boty: 'bila' } };
assert.equal(shoda({ mikina: mapa['mikina-cerna'], kalhoty: mapa['kalhoty-dziny'] }, look), 1, 'chybějící typ se nepočítá');
assert.equal(shoda({ mikina: mapa['mikina-seda'], kalhoty: mapa['kalhoty-dziny'], boty: mapa['boty-cerne'] }, look), (0 + 1 + 0.25) / 3);
for (let i = 0; i < 20; i++) {
  const o = navrhy(obleceni, prazdny, { t: 10, dest: false }, { looky: [{ kusy: { mikina: 'ruzova' } }] })[0].outfit;
  assert.equal(o.mikina.id, 'mikina-ruzova', 'picker jde po vkusu');
}
assert.equal(nejlepsiLook({ mikina: mapa['mikina-cerna'] }, [look]).shoda, 1);
assert.equal(shoda({ mikina: mapa['mikina-seda'] }, { kusy: { mikina: ['cerna', 'seda'] } }), 1, 'víc povolených barev');
assert.equal(shoda({ mikina: mapa['mikina-cerna'] }, { musi: ['ruzova'], kusy: { mikina: ['cerna'] } }), 0, 'bez povinné barvy nic');
assert.match(trendKarta({ look: null, shoda: 0 }, 'nic'), /Mimo trendy/);
assert.equal(predloha({ hledani: 'pink shirt outfit men' }), 'https://www.pinterest.com/search/pins/?q=pink%20shirt%20outfit%20men');
assert.equal(predloha({ odkaz: 'https://pin.it/x', hledani: 'y' }), 'https://pin.it/x', 'vlastní pin má přednost');
assert.equal(predloha({ kusy: {} }), null);
assert.equal(coChybi({ triko: null, mikina: mapa['mikina-cerna'] }, ['ruzova']), 'Nevešlo se: růžová. Chybí triko: nic čistého, co sedí na počasí.');
assert.equal(coChybi({ triko: null }, [], { triko: null }), '', 'zamčené „nic“ nechybí');
const styl = nacti('tools/ukazka/styl.json');
const ruzovy = { triko: mapa['triko-bile'], mikina: mapa['mikina-ruzova'], kalhoty: mapa['kalhoty-cerne'], boty: mapa['boty-bile'] };
assert.equal(nejlepsiLook(ruzovy, styl.trendy).look.id, 'pink-pop-pins');
assert.equal(nejlepsiLook(ruzovy, styl.trendy).shoda, 1);
assert.ok(ikonaPocasi(61).includes('<svg') && ikonaPocasi(null) === '');

// Data: platné typy a barvy, každý kus má jedinečný kód pro kalendář. Ukázková i skutečná, když je složka data/ po ruce.
function zkontroluj(o, s, kde) {
  for (const k of o) {
    assert.ok(k.typ in TYPY, `${kde} ${k.id}: neznámý typ ${k.typ}`);
    assert.ok(k.barva in BARVY, `${kde} ${k.id}: neznámá barva ${k.barva}`);
    assert.match(k.kod ?? '', /^[A-Z]{2}\d+$/, `${kde} ${k.id}: chybí kód (třeba MI4)`);
  }
  assert.equal(new Set(o.map(k => k.kod)).size, o.length, `${kde}: dva kusy mají stejný kód`);
  for (const l of [...(s.trendy ?? []), ...(s.looky ?? [])]) {
    for (const [typ, b] of Object.entries(l.kusy)) {
      assert.ok(typ in TYPY, `${kde} ${l.id}: neznámý typ ${typ}`);
      for (const x of [].concat(b)) assert.ok(x in BARVY, `${kde} ${l.id}: neznámá barva ${x}`);
    }
    for (const x of l.musi ?? []) assert.ok(x in BARVY, `${kde} ${l.id}: neznámá barva ${x}`);
  }
}
zkontroluj(obleceni, styl, 'ukázka');
if (existsSync(join(KOREN, 'data/obleceni.json'))) zkontroluj(nacti('data/obleceni.json'), nacti('data/styl.json'), 'data');

// Kresby: každý střih a vzor dá platné SVG bez děr v datech, neznámý střih spadne.
const { kresba } = await import('./kresba.mjs');
const strihy = ['triko', 'dlouhy', 'tilko', 'polo', 'polo-dlouhy', 'svetr', 'mikina', 'kapuce', 'kapuce-zip', 'zip', 'ctvrtzip',
  'kosile', 'kosile-kratka', 'bunda', 'bunda-kapuce', 'vesta', 'rovne', 'siroke', 'cargo'];
for (const strih of strihy) {
  for (const vzor of [undefined, 'pruhy', 'svisle', 'kostka', 'fleky', 'pulka', 'rukavy', 'lampasy', 'prosivani']) {
    const svg = kresba({ id: 'x', barva: 'cerna', kresba: { strih, vzor, doplnek: 'ruzova', potisk: 'velky', text: 'A&B' } });
    assert.match(svg, /^<svg [^>]*viewBox="0 \d+ \d+ \d+"/, `${strih}/${vzor}`);
    assert.ok(!/undefined|NaN/.test(svg), `${strih}/${vzor}: díra v SVG`);
    assert.equal((svg.match(/</g) ?? []).length, (svg.match(/>/g) ?? []).length, `${strih}/${vzor}: rozbité značky`);
  }
}
assert.match(kresba({ id: 'x', barva: 'bila', kresba: { strih: 'triko', text: 'A&B' } }), /A&amp;B/);
assert.throws(() => kresba({ id: 'x', barva: 'bila', kresba: { strih: 'sukne' } }), /neznámý střih/);
if (existsSync(join(KOREN, 'data/obleceni.json'))) for (const k of nacti('data/obleceni.json')) if (k.kresba) kresba(k);

// Web: ven jde jen kód a dnešní fit (typ + obrázek pod hashem). Nic z karet, deníku ani poznámek.
const tmp = mkdtempSync(join(tmpdir(), 'web-'));
const data = join(tmp, 'data');
const dnesPraha = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Prague' });
for (const k of obleceni) {
  mkdirSync(dirname(join(data, k.obrazek)), { recursive: true });
  writeFileSync(join(data, k.obrazek), `<svg>${k.id}</svg>`);
}
writeFileSync(join(data, 'obleceni.json'), JSON.stringify(obleceni));
const postav = (dny, kam) => {
  writeFileSync(join(data, 'denik.json'), JSON.stringify({ dny, vyprano: {} }));
  execFileSync('node', ['tools/web.mjs', data, kam], { cwd: KOREN });
  return JSON.parse(readFileSync(join(kam, 'dnes.json'), 'utf8'));
};
const web = join(tmp, 'web');
const fit = postav([{ datum: '2026-01-01', kusy: ['triko-zlute'] }, { datum: dnesPraha, kusy: ['mikina-ruzova', 'kalhoty-dziny'], poznamka: 'tajná poznámka' }], web);
assert.equal(fit.datum, dnesPraha);
assert.deepEqual(fit.kusy.map(k => k.typ), ['mikina', 'kalhoty']);
for (const k of fit.kusy) {
  assert.deepEqual(Object.keys(k).sort(), ['obrazek', 'typ'], 'kus na webu má jen typ a obrázek');
  assert.match(k.obrazek, /^f\/[0-9a-f]{20}\.svg$/, 'obrázek bez názvu kusu');
  assert.ok(existsSync(join(web, k.obrazek)));
}
assert.equal(readdirSync(join(web, 'f')).length, 2, 'jen obrázky dnešních kusů');
for (const f of ['obleceni.json', 'denik.json', 'styl.json', 'data', 'tools', 'README.md']) assert.ok(!existsSync(join(web, f)), `${f} nesmí na web`);
assert.ok(existsSync(join(web, 'index.html')) && existsSync(join(web, 'satna.js')));
assert.deepEqual(postav([{ datum: '2026-01-01', kusy: ['triko-zlute'] }], join(tmp, 'web2')), { datum: null }, 'včerejší fit na web nejde');
// Náhled odkazu: bez og zůstane výchozí obrázek, s og: true jde dnešní pod hashem
const ogImg = d => readFileSync(join(d, 'index.html'), 'utf8').match(/og:image" content="([^"]+)"/)[1];
assert.equal(ogImg(web), 'https://outfit.shotbylaro.eu/img/og.png', 'bez og výchozí náhled');
mkdirSync(join(data, 'og'), { recursive: true });
writeFileSync(join(data, 'og/dnes.png'), 'png');
postav([{ datum: dnesPraha, kusy: ['mikina-ruzova'], og: true }], join(tmp, 'web3'));
assert.match(ogImg(join(tmp, 'web3')), /^https:\/\/outfit\.shotbylaro\.eu\/og-[0-9a-f]{20}\.png$/, 'dnešní náhled');
assert.ok(existsSync(join(tmp, 'web3', ogImg(join(tmp, 'web3')).split('/').pop())));
postav([{ datum: '2026-01-01', kusy: ['triko-zlute'], og: true }], join(tmp, 'web4'));
assert.equal(ogImg(join(tmp, 'web4')), 'https://outfit.shotbylaro.eu/img/og.png', 'včerejší náhled ne');
console.log('✓ všechno sedí');

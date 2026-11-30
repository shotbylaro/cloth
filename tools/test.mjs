// Kontrola logiky šatny: node tools/test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { noseno, jeSpinavy, potrebneTypy, navrhy, barvyNaDnes, davky, barvySedi, komentar, sedi, shoda, nejlepsiLook, statistiky, titulek, kusu,
  ikonaPocasi, trendKarta, coChybi, BARVY, TYPY } from '../shared.js';

const obleceni = JSON.parse(readFileSync(new URL('../obleceni.json', import.meta.url)));
const mapa = Object.fromEntries(obleceni.map(k => [k.id, k]));
const triko = mapa['triko-bile'];

const denik = { dny: [{ datum: '2026-11-10', kusy: ['triko-bile'] }, { datum: '2026-11-12', kusy: ['triko-bile'] }], vyprano: { 'triko-bile': '2026-11-11' } };
assert.equal(noseno(triko, denik), 1, 'počítá jen nošení po praní');
assert.equal(jeSpinavy(triko, denik), true, 'triko jde do koše po 1 nošení');
assert.equal(jeSpinavy(mapa['boty-bile'], { dny: Array(50).fill({ datum: '2026-11-12', kusy: ['boty-bile'] }), vyprano: {} }), false, 'boty nikdy do koše');

assert.deepEqual(potrebneTypy(2, false).sort(), ['boty', 'bunda', 'kalhoty', 'mikina', 'triko']);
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

const spinave = { dny: [{ datum: '2026-11-20', kusy: ['triko-bile', 'triko-cerne', 'triko-zlute'] }], vyprano: {} };
const d = davky(obleceni, spinave);
assert.deepEqual(d.map(x => `${x.teplota}-${x.skupina}`).sort(), ['30-svetle', '40-tmave', '60-svetle']);
assert.equal(d.reduce((s, x) => s + x.kusy.length, 0), 3);

assert.equal(typeof komentar({ datum: '2026-11-20', kusy: ['triko-bile'], pocasi: null }, mapa, []), 'string', 'komentář i bez počasí');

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
assert.equal(coChybi({ triko: null, mikina: mapa['mikina-cerna'] }, ['ruzova']), 'Nevešlo se: růžová. Chybí triko: nic čistého, co sedí na počasí.');
assert.equal(coChybi({ triko: null }, [], { triko: null }), '', 'zamčené „nic“ nechybí');

// trendy: platné typy a barvy, růžová mikina s bílou a černou = Pink, Pop, Pins
const styl = JSON.parse(readFileSync(new URL('../styl.json', import.meta.url)));
for (const l of [...styl.trendy, ...styl.looky]) {
  for (const [typ, b] of Object.entries(l.kusy)) {
    assert.ok(typ in TYPY, `${l.id}: neznámý typ ${typ}`);
    for (const x of [].concat(b)) assert.ok(x in BARVY, `${l.id}: neznámá barva ${x}`);
  }
  for (const x of l.musi ?? []) assert.ok(x in BARVY, `${l.id}: neznámá barva ${x}`);
}
for (const k of obleceni) assert.ok(k.barva in BARVY, `${k.id}: neznámá barva ${k.barva}`);
const ruzovy = { triko: mapa['triko-bile'], mikina: mapa['mikina-ruzova'], kalhoty: mapa['kalhoty-cerne'], boty: mapa['boty-bile'] };
assert.equal(nejlepsiLook(ruzovy, styl.trendy).look.id, 'pink-pop-pins');
assert.equal(nejlepsiLook(ruzovy, styl.trendy).shoda, 1);

// statistiky a titulky z ukázkového deníku
const ukazka = JSON.parse(readFileSync(new URL('../denik.json', import.meta.url)));
const s = statistiky(ukazka.dny, mapa, obleceni, '2026-11-30');
assert.equal(s.mesic, '2026-11');
assert.equal(s.top[0].kus.id, 'kalhoty-dziny');
assert.equal(s.zima.pocasi.t, 1);
assert.equal(s.pocetDni, 9);
assert.ok(s.serie.n >= 2);
for (const d of ukazka.dny) assert.ok(titulek(d, mapa, ukazka.dny).text.length > 5, `titulek pro ${d.datum}`);
assert.match(titulek(ukazka.dny.at(-1), mapa, ukazka.dny).text, /útočí už 4\. den/);
assert.deepEqual([1, 2, 4, 5, 11].map(kusu), ['kus', 'kusy', 'kusy', 'kusů', 'kusů']);
assert.ok(ikonaPocasi(61).includes('<svg') && ikonaPocasi(null) === '');
console.log('✓ všechno sedí');

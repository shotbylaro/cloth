// Kontrola logiky šatny: node tools/test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { noseno, jeSpinavy, potrebneTypy, vyber, davky, barvySedi, komentar, sedi } from '../shared.js';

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
for (let i = 0; i < 300; i++) {
  const p = { t: Math.round(Math.random() * 40 - 10), dest: Math.random() < 0.5 };
  const o = vyber(obleceni, denik, p);
  for (const k of Object.values(o).filter(Boolean)) {
    assert.ok(sedi(k, p), `${k.id} nesedí na ${p.t} °C / déšť ${p.dest}`);
    assert.ok(!jeSpinavy(k, denik), `${k.id} je špinavý`);
  }
  assert.ok(barvySedi(Object.values(o).filter(Boolean)), 'max jedna výrazná barva');
}
const zamek = vyber(obleceni, prazdny, { t: 25, dest: false }, { bunda: mapa['bunda-zimni'], mikina: null });
assert.equal(zamek.bunda.id, 'bunda-zimni', 'zamčený kus zůstane i mimo počasí');
assert.equal(zamek.mikina, null, 'zamčené „nic“ zůstane nic');

const spinave = { dny: [{ datum: '2026-11-20', kusy: ['triko-bile', 'triko-cerne', 'triko-zlute'] }], vyprano: {} };
const d = davky(obleceni, spinave);
assert.deepEqual(d.map(x => `${x.teplota}-${x.skupina}`).sort(), ['30-svetle', '40-tmave', '60-svetle']);
assert.equal(d.reduce((s, x) => s + x.kusy.length, 0), 3);

assert.equal(typeof komentar({ datum: '2026-11-20', kusy: ['triko-bile'], pocasi: null }, mapa, []), 'string', 'komentář i bez počasí');
console.log('✓ všechno sedí');

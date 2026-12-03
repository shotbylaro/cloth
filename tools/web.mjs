// Postaví veřejný web do jedné složky: kód stránek a k tomu jen dnešní fit. Spouští ho GitHub Actions (.github/workflows/web.yml).
// Použití: node tools/web.mjs <data> <výstup>   (data = klon soukromého repa cloth-data)
// Z dat jde ven jen typ a obrázek dnešních kusů pod jménem z hashe obsahu. Názvy, praní, deník ani poznámky ne.
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { extname, join } from 'node:path';

const [data, web] = process.argv.slice(2);
if (!data || !web) throw new Error('Použití: node tools/web.mjs <data> <výstup>');
const KOD = ['index.html', 'index.js', 'satna.html', 'satna.js', 'shared.js', 'style.css', 'img'];

rmSync(web, { recursive: true, force: true });
mkdirSync(join(web, 'f'), { recursive: true });
for (const f of KOD) cpSync(f, join(web, f), { recursive: true });

const json = f => JSON.parse(readFileSync(join(data, f), 'utf8'));
const datum = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Prague' });
const mapa = Object.fromEntries(json('obleceni.json').map(k => [k.id, k]));
const den = json('denik.json').dny.find(d => d.datum === datum);
const kusy = (den?.kusy ?? []).map(id => mapa[id]).filter(Boolean).map(k => {
  const obr = readFileSync(join(data, k.obrazek));
  const jmeno = `f/${createHash('sha256').update(obr).digest('hex').slice(0, 20)}${extname(k.obrazek)}`;
  writeFileSync(join(web, jmeno), obr);
  return { typ: k.typ, obrazek: jmeno };
});
writeFileSync(join(web, 'dnes.json'), JSON.stringify(kusy.length ? { datum, kusy } : { datum: null }));
// Náhled odkazu: dnešní obrázek ze šatny, jinak zůstane výchozí img/og.png. Jméno z hashe, ať Instagram nevezme starý z cache.
const og = join(data, 'og/dnes.png');
if (kusy.length && den.og && existsSync(og)) {
  const obr = readFileSync(og);
  const jmeno = `og-${createHash('sha256').update(obr).digest('hex').slice(0, 20)}.png`;
  writeFileSync(join(web, jmeno), obr);
  const html = join(web, 'index.html');
  writeFileSync(html, readFileSync(html, 'utf8').replace('https://outfit.shotbylaro.eu/img/og.png', `https://outfit.shotbylaro.eu/${jmeno}`));
}
console.log(kusy.length ? 'Web s dnešním fitem.' : 'Web bez fitu.');

// Genera imágenes de reemplazo (hasta tener las fotos reales).
// Uso: node scripts/placeholders.mjs
// Cuando lleguen las fotos, reemplazá los .jpg en src/assets/ con el mismo nombre.
import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';

const OUT = 'src/assets';
const OUT_PROD = 'src/assets/productos';

const W = 1200;
const H = 1500;

function illustration({ bg, plate, body, top, deco, offset = 0 }) {
  const cx = 600;
  const cy = 1080;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    <rect width="${W}" height="${H}" fill="${bg}"/>
    <circle cx="${300 + offset}" cy="${330 + offset / 2}" r="420" fill="${plate}" opacity="0.28"/>
    <circle cx="980" cy="1240" r="260" fill="${plate}" opacity="0.22"/>
    <ellipse cx="${cx}" cy="${cy}" rx="390" ry="72" fill="${plate}"/>
    <ellipse cx="${cx}" cy="${cy - 18}" rx="390" ry="66" fill="${plate}" opacity="0.55"/>
    <rect x="290" y="${700 - offset / 3}" width="620" height="360" rx="46" fill="${body}"/>
    <ellipse cx="${cx}" cy="${700 - offset / 3}" rx="310" ry="118" fill="${top}"/>
    <rect x="290" y="840" width="620" height="14" rx="7" fill="${deco}" opacity="0.5"/>
    <rect x="290" y="940" width="620" height="10" rx="5" fill="${deco}" opacity="0.35"/>
    <g fill="${deco}">
      <circle cx="${cx - 150}" cy="${640 - offset / 4}" r="26"/>
      <circle cx="${cx + 20}" cy="${612 - offset / 4}" r="20"/>
      <circle cx="${cx + 165}" cy="${652 - offset / 4}" r="30"/>
    </g>
    <g fill="${plate}" opacity="0.9">
      <circle cx="${cx - 90}" cy="${690 - offset / 4}" r="12"/>
      <circle cx="${cx + 110}" cy="${684 - offset / 4}" r="9"/>
    </g>
  </svg>`;
}

const productos = [
  { file: 'torta-chocolate.jpg', p: { bg: '#f1e7d8', plate: '#fbf7f0', body: '#4a2c24', top: '#5c382e', deco: '#d89b4a' } },
  { file: 'cheesecake.jpg', p: { bg: '#f7f0e4', plate: '#fbf7f0', body: '#e8cfa8', top: '#f6e6cd', deco: '#a8452c' } },
  { file: 'lemon-pie.jpg', p: { bg: '#fbf3dc', plate: '#fffdf7', body: '#e8c46a', top: '#f6e3a8', deco: '#fbf7f0', offset: 20 } },
  { file: 'tarta-frutillas.jpg', p: { bg: '#f6e8e2', plate: '#fbf7f0', body: '#f2dcc4', top: '#a8452c', deco: '#f2dcc4', offset: -18 } },
  { file: 'budin-limon.jpg', p: { bg: '#f2eddf', plate: '#fbf7f0', body: '#d9b25e', top: '#e6c987', deco: '#fbf7f0' } },
  { file: 'budin-banana.jpg', p: { bg: '#f0e6d6', plate: '#fbf7f0', body: '#8a6a3f', top: '#9d7c4d', deco: '#d89b4a', offset: 14 } },
  { file: 'alfajores-maicena.jpg', p: { bg: '#fbf7f0', plate: '#f1e7d8', body: '#e4c79a', top: '#f0dcbb', deco: '#fbf7f0' } },
  { file: 'alfajores-chocolate.jpg', p: { bg: '#f3e7db', plate: '#fbf7f0', body: '#3a2a22', top: '#4b362c', deco: '#d89b4a', offset: -10 } },
];

const hero = { bg: '#f1e7d8', plate: '#fbf7f0', body: '#4a2c24', top: '#5c382e', deco: '#d89b4a' };
const sobre = { bg: '#f7f0e4', plate: '#fbf7f0', body: '#d9b25e', top: '#e6c987', deco: '#a8452c', offset: 12 };

await mkdir(OUT_PROD, { recursive: true });

for (const { file, p } of productos) {
  await sharp(Buffer.from(illustration(p))).jpeg({ quality: 82 }).toFile(`${OUT_PROD}/${file}`);
}

// Hero y retrato "sobre" en 4:5
await sharp(Buffer.from(illustration(hero))).jpeg({ quality: 84 }).toFile(`${OUT}/hero.jpg`);
await sharp(Buffer.from(illustration(sobre))).jpeg({ quality: 84 }).toFile(`${OUT}/sobre.jpg`);

// Open Graph 1200x630
const ogSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="#fbf7f0"/>
  <circle cx="150" cy="120" r="300" fill="#f1e7d8" opacity="0.8"/>
  <ellipse cx="880" cy="470" rx="250" ry="46" fill="#f1e7d8"/>
  <rect x="680" y="250" width="400" height="220" rx="30" fill="#4a2c24"/>
  <ellipse cx="880" cy="250" rx="200" ry="76" fill="#5c382e"/>
  <g fill="#d89b4a">
    <circle cx="780" cy="212" r="16"/>
    <circle cx="900" cy="196" r="22"/>
    <circle cx="1000" cy="220" r="13"/>
  </g>
  <g fill="none" stroke="#a8452c" stroke-width="14" stroke-linejoin="round">
    <path d="M250 300c-40-60-130-80-150-20-18 54 60 88 110 60"/>
    <path d="M330 300c40-60 130-80 150-20 18 54-60 88-110 60"/>
  </g>
  <rect x="270" y="262" width="40" height="40" rx="12" fill="#a8452c"/>
</svg>`;
await sharp(Buffer.from(ogSvg)).jpeg({ quality: 86 }).toFile(`${OUT}/og.jpg`);

console.log('Listo: imágenes de reemplazo generadas.');

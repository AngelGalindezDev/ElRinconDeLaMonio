// Imágenes de reemplazo (hasta tener fotos reales).
// Uso: node scripts/placeholders.mjs
import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';

const W = 1200;
const H = 1500;
const OUT = 'src/assets';
const OUT_PROD = 'src/assets/productos';

const PLATE = (cy = 1080) => `
  <ellipse cx="600" cy="${cy + 34}" rx="410" ry="92" fill="#2b211b" opacity="0.05"/>
  <ellipse cx="600" cy="${cy}" rx="410" ry="92" fill="#fffdf8"/>
  <ellipse cx="600" cy="${cy}" rx="410" ry="92" fill="none" stroke="#e7d8c3" stroke-width="6"/>`;

const BACKGROUND = (bg, accent) => `
  <rect width="${W}" height="${H}" fill="${bg}"/>
  <circle cx="260" cy="320" r="380" fill="${accent}" opacity="0.16"/>
  <circle cx="1000" cy="1220" r="240" fill="${accent}" opacity="0.12"/>`;

const POLLO = (x, y, rot = 0, s = 1) => `
  <g transform="translate(${x} ${y}) rotate(${rot}) scale(${s})">
    <ellipse cx="0" cy="6" rx="98" ry="68" fill="#a96a32"/>
    <ellipse cx="0" cy="0" rx="96" ry="66" fill="#c98a4b"/>
    <path d="M-58 -18C-38 -40 6 -46 40 -30" stroke="#b0763c" stroke-width="7" fill="none" stroke-linecap="round"/>
    <path d="M-50 16C-26 2 18 -2 48 10" stroke="#b0763c" stroke-width="6" fill="none" stroke-linecap="round" opacity=".8"/>
  </g>`;

const AREPA = (x, y, r = 50) => `
  <g transform="translate(${x} ${y})">
    <circle r="${r}" fill="#f3e3c3"/>
    <circle r="${r}" fill="none" stroke="#d9b97f" stroke-width="5"/>
    <path d="M${-r * 0.5} ${-r * 0.25}C${-r * 0.2} ${-r * 0.45} ${r * 0.2} ${-r * 0.45} ${r * 0.5} ${-r * 0.2}" stroke="#c79a52" stroke-width="5" fill="none" stroke-linecap="round" opacity=".55"/>
    <path d="M${-r * 0.45} ${r * 0.3}C${-r * 0.15} ${r * 0.15} ${r * 0.2} ${r * 0.15} ${r * 0.45} ${r * 0.35}" stroke="#c79a52" stroke-width="5" fill="none" stroke-linecap="round" opacity=".45"/>
  </g>`;

let seed = 7;
const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);

const FRIES = (count, y = 1000) => {
  let out = '';
  for (let i = 0; i < count; i++) {
    const x = 380 + rnd() * 440;
    const yy = y - rnd() * 120;
    const rot = -55 + rnd() * 110;
    out += `<rect x="${x}" y="${yy}" width="22" height="${100 + rnd() * 50}" rx="10" fill="${rnd() > 0.5 ? '#f0c05a' : '#e8b449'}" transform="rotate(${rot} ${x + 11} ${yy + 50})"/>`;
  }
  return out;
};

const SALCHICHA = (count, y = 980) => {
  let out = '';
  for (let i = 0; i < count; i++) {
    const x = 400 + rnd() * 400;
    const yy = y - rnd() * 110;
    out += `<g transform="translate(${x} ${yy})"><circle r="20" fill="#b4503a"/><circle r="9" fill="#c96a52"/></g>`;
  }
  return out;
};

const COCHINO = (x, y, rot = 0, s = 1) => `
  <g transform="translate(${x} ${y}) rotate(${rot}) scale(${s})">
    <ellipse cx="0" cy="6" rx="92" ry="64" fill="#6e2c1e"/>
    <ellipse cx="0" cy="0" rx="90" ry="62" fill="#8e3f2c"/>
    <path d="M-52 -14C-30 -34 12 -36 44 -18" stroke="#a0503a" stroke-width="7" fill="none" stroke-linecap="round"/>
  </g>`;

const CUP = (x, y) => `
  <g transform="translate(${x} ${y})">
    <path d="M-48 -90H48L36 80H-36Z" fill="#efe2cc"/>
    <path d="M-48 -90H48L44 -40H-44Z" fill="#b84a32"/>
    <rect x="-8" y="-150" width="14" height="70" rx="7" fill="#d89b4a"/>
    <ellipse cx="0" cy="-90" rx="48" ry="12" fill="#e2d2b8"/>
  </g>`;

function build({ bg, accent, content, plate = true }) {
  const inner = `${plate ? PLATE() : ''}${content}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    ${BACKGROUND(bg, accent)}
    <g transform="translate(600 840) scale(1.32) translate(-600 -1000)">${inner}</g>
  </svg>`;
}

await mkdir(OUT_PROD, { recursive: true });

const combos5 = build({
  bg: '#f7f0e4',
  accent: '#d89b4a',
  content: [
    POLLO(430, 990, -14, 0.95),
    POLLO(570, 950, 8, 1),
    POLLO(710, 985, -6, 0.92),
    POLLO(500, 1080, 6, 0.8),
    POLLO(660, 1085, 14, 0.78),
    AREPA(330, 1065, 48),
    AREPA(880, 1040, 44),
  ].join(''),
});

const combos10 = build({
  bg: '#f1e7d8',
  accent: '#d89b4a',
  content: [
    POLLO(400, 960, -16, 0.82),
    POLLO(520, 930, 4, 0.86),
    POLLO(640, 950, -8, 0.84),
    POLLO(760, 980, 12, 0.8),
    POLLO(450, 1045, 8, 0.78),
    POLLO(590, 1040, -4, 0.8),
    POLLO(720, 1055, 16, 0.74),
    POLLO(560, 1105, 2, 0.6),
    AREPA(320, 1040, 40),
    AREPA(890, 1010, 38),
    AREPA(850, 1090, 36),
    AREPA(300, 1110, 34),
    CUP(930, 830),
  ].join(''),
});

const salchi = (bg, count, y) =>
  build({
    bg,
    accent: '#b84a32',
    content: `${FRIES(count, y)}${SALCHICHA(Math.round(count / 4), y - 10)}`,
  });

const cochino = build({
  bg: '#f6e8e0',
  accent: '#8e3f2c',
  content: [
    COCHINO(450, 990, -12, 0.95),
    COCHINO(600, 955, 6, 1),
    COCHINO(740, 1000, 14, 0.9),
    COCHINO(520, 1085, 4, 0.78),
    COCHINO(680, 1080, -8, 0.76),
    AREPA(320, 1060, 46),
    AREPA(890, 1045, 42),
  ].join(''),
});

const files = {
  'combo-5.jpg': combos5,
  'combo-10.jpg': combos10,
  'salchipapas-personal.jpg': salchi('#f7f0e4', 14, 1020),
  'salchipapas-mediana.jpg': salchi('#fbf3e2', 20, 1010),
  'salchipapas-familiar.jpg': salchi('#f1e7d8', 28, 1000),
  'cochino.jpg': cochino,
};

for (const [name, svg] of Object.entries(files)) {
  await sharp(Buffer.from(svg)).jpeg({ quality: 84 }).toFile(`${OUT_PROD}/${name}`);
}

const hero = build({
  bg: '#f1e7d8',
  accent: '#b84a32',
  content: [
    POLLO(420, 990, -14, 1.05),
    POLLO(580, 950, 8, 1.1),
    POLLO(730, 990, -4, 1),
    POLLO(510, 1085, 6, 0.85),
    POLLO(680, 1080, 12, 0.82),
    AREPA(320, 1065, 52),
    AREPA(890, 1045, 48),
    CUP(940, 820),
  ].join(''),
});
await sharp(Buffer.from(hero)).jpeg({ quality: 86 }).toFile(`${OUT}/hero.jpg`);

const sobre = build({
  bg: '#f7f0e4',
  accent: '#d89b4a',
  content: [
    COCHINO(470, 1000, -10, 1),
    COCHINO(650, 970, 10, 1.05),
    COCHINO(590, 1090, 2, 0.8),
    AREPA(340, 1060, 46),
    AREPA(870, 1050, 44),
  ].join(''),
});
await sharp(Buffer.from(sobre)).jpeg({ quality: 86 }).toFile(`${OUT}/sobre.jpg`);

const ogSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="#fbf7f0"/>
  <circle cx="140" cy="90" r="280" fill="#f1e7d8"/>
  <ellipse cx="880" cy="470" rx="240" ry="44" fill="#2b211b" opacity="0.05"/>
  <ellipse cx="880" cy="452" rx="240" ry="44" fill="#fffdf8"/>
  <g transform="translate(800 360) rotate(-10)"><ellipse cx="0" cy="6" rx="88" ry="58" fill="#a96a32"/><ellipse cx="0" cy="0" rx="86" ry="56" fill="#c98a4b"/></g>
  <g transform="translate(960 380) rotate(12)"><ellipse cx="0" cy="6" rx="80" ry="54" fill="#a96a32"/><ellipse cx="0" cy="0" rx="78" ry="52" fill="#c98a4b"/></g>
  <g transform="translate(880 430)"><circle r="42" fill="#f3e3c3"/><circle r="42" fill="none" stroke="#d9b97f" stroke-width="5"/></g>
  <g fill="none" stroke="#b84a32" stroke-width="13" stroke-linejoin="round" transform="translate(220 250)">
    <path d="M26 14C21 8 11 2 6 8c-4 5 3 15 10 13 4-1 7-4 10-7Z"/>
    <path d="M30 14c5-6 15-12 20-6 4 5-3 15-10 13-4-1-7-4-10-7Z"/>
  </g>
  <rect x="247" y="278" width="10" height="10" rx="3" fill="#b84a32"/>
</svg>`;
await sharp(Buffer.from(ogSvg)).jpeg({ quality: 86 }).toFile(`${OUT}/og.jpg`);

console.log('Listo: imágenes de reemplazo generadas.');

#!/usr/bin/env node
/**
 * High-Legibility Procedural Card Generator v4 (`scripts/generate_cards.mjs`)
 * Generates TWO specialized crisp card sets into `raw_assets/generated_cards`:
 *   1. `card_{suit}_{rank}.png` (240x336):
 *      - Enlarged bold top-left rank (76px) & large high-contrast suit icon so 13-card hands read effortlessly even on phones!
 *      - Distinct warm-gold outer edge stroke so overlapping cards never blur into each other.
 *   2. `slot_card_{suit}_{rank}.png` (168x184):
 *      - Dedicated square-compact large-print tier card for the 3/5/5 table slots & showdown tableau!
 *      - Giant centered rank (82px) on top + giant centered suit emblem on bottom -> ZERO overlap, readable from across the room!
 *   3. `card_joker_black.png` & `card_joker_red.png`
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'raw_assets', 'generated_cards');

const CARD_W = 240;
const CARD_H = 336;
const RADIUS = 16;

const SLOT_W = 168;
const SLOT_H = 184;

const SUITS = [
  {
    key: 'spade',
    color: '#11141A',
    accent: '#272D38',
    path: 'M50 8 C30 32, 10 46, 10 64 C10 78, 21 86, 33 86 C40 86, 45 82, 47 77 L41 94 L59 94 L53 77 C55 82, 60 86, 67 86 C79 86, 90 78, 90 64 C90 46, 70 32, 50 8 Z'
  },
  {
    key: 'heart',
    color: '#D12020',
    accent: '#EB3B3B',
    path: 'M50 88 C46 84, 10 58, 10 34 C10 19, 22 10, 34 10 C42 10, 47 15, 50 22 C53 15, 58 10, 66 10 C78 10, 90 19, 90 34 C90 58, 54 84, 50 88 Z'
  },
  {
    key: 'club',
    color: '#11141A',
    accent: '#272D38',
    path: 'M50 10 C39 10, 31 18, 31 29 C31 35, 34 40, 38 43 C29 41, 19 44, 14 53 C9 62, 13 75, 24 79 C33 82, 42 78, 46 71 L41 93 L59 93 L54 71 C58 78, 67 82, 76 79 C87 75, 91 62, 86 53 C81 44, 71 41, 62 43 C66 40, 69 35, 69 29 C69 18, 61 10, 50 10 Z'
  },
  {
    key: 'diamond',
    color: '#D12020',
    accent: '#EB3B3B',
    path: 'M50 8 C62 28, 76 42, 90 50 C76 58, 62 72, 50 92 C38 72, 24 58, 10 50 C24 42, 38 28, 50 8 Z'
  }
];

const RANKS = [
  { key: 'A', label: 'A', value: 14 },
  { key: '2', label: '2', value: 2 },
  { key: '3', label: '3', value: 3 },
  { key: '4', label: '4', value: 4 },
  { key: '5', label: '5', value: 5 },
  { key: '6', label: '6', value: 6 },
  { key: '7', label: '7', value: 7 },
  { key: '8', label: '8', value: 8 },
  { key: '9', label: '9', value: 9 },
  { key: '10', label: '10', value: 10 },
  { key: 'J', label: 'J', value: 11 },
  { key: 'Q', label: 'Q', value: 12 },
  { key: 'K', label: 'K', value: 13 }
];

function buildHandCardSvg(suit, rank) {
  const isTen = rank.label === '10';
  const fontSize = isTen ? 66 : 74;
  const letterSpacing = isTen ? '-6' : '0';
  const textX = isTen ? 54 : 50;

  let centerArt = '';
  if (rank.key === 'A') {
    centerArt = `
      <g transform="translate(106, 174) scale(0.96)" opacity="0.16">
        <path d="${suit.path}" fill="${suit.color}"/>
      </g>`;
  } else if (['J', 'Q', 'K'].includes(rank.key)) {
    centerArt = `
      <g transform="translate(152, 228)" opacity="0.16">
        <circle cx="0" cy="0" r="44" fill="none" stroke="#B68F40" stroke-width="2"/>
        <path d="M-22 -8 L-14 -26 L0 -14 L14 -26 L22 -8 Z" fill="#B68F40"/>
        <text x="0" y="24" text-anchor="middle" font-family="Georgia, serif" font-weight="bold" font-size="38" fill="${suit.color}">${rank.label}</text>
      </g>`;
  } else {
    centerArt = `
      <g transform="translate(122, 194) scale(0.74)" opacity="0.10">
        <path d="${suit.path}" fill="${suit.color}"/>
      </g>`;
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_W}" height="${CARD_H}" viewBox="0 0 ${CARD_W} ${CARD_H}">
  <defs>
    <linearGradient id="cardPaper" x1="0%" y1="0%" x2="22%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF"/>
      <stop offset="65%" stop-color="#FAF7F0"/>
      <stop offset="100%" stop-color="#ECE5D7"/>
    </linearGradient>
    <linearGradient id="pipGrad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="${suit.accent}"/>
      <stop offset="100%" stop-color="${suit.color}"/>
    </linearGradient>
  </defs>

  <!-- Crisp dark-bronze outer border so adjacent cards in a row have unmistakable visual separation -->
  <rect x="2" y="2" width="${CARD_W - 4}" height="${CARD_H - 4}" rx="${RADIUS}" ry="${RADIUS}"
        fill="url(#cardPaper)" stroke="#8C7A5B" stroke-width="3.5"/>
  <rect x="5" y="5" width="${CARD_W - 10}" height="${CARD_H - 10}" rx="${RADIUS - 3}" ry="${RADIUS - 3}"
        fill="none" stroke="#FFFFFF" stroke-opacity="0.9" stroke-width="1.5"/>

  <!-- Extra-bold high-visibility corner index -->
  <text x="${textX}" y="82" text-anchor="middle"
        font-family="Georgia, 'Arial Black', serif"
        font-weight="900" font-size="${fontSize}" letter-spacing="${letterSpacing}"
        fill="url(#pipGrad)">${rank.label}</text>

  <g transform="translate(${textX - 29}, 96) scale(0.58)">
    <path d="${suit.path}" fill="url(#pipGrad)"/>
  </g>

  ${centerArt}
</svg>`;
}

function buildSlotCardSvg(suit, rank) {
  const isTen = rank.label === '10';
  const fontSize = isTen ? 74 : 82;
  const letterSpacing = isTen ? '-5' : '0';

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${SLOT_W}" height="${SLOT_H}" viewBox="0 0 ${SLOT_W} ${SLOT_H}">
  <defs>
    <linearGradient id="slotPaper" x1="0%" y1="0%" x2="15%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF"/>
      <stop offset="70%" stop-color="#F9F5EC"/>
      <stop offset="100%" stop-color="#EAE1D0"/>
    </linearGradient>
  </defs>

  <rect x="2.5" y="2.5" width="${SLOT_W - 5}" height="${SLOT_H - 5}" rx="16" ry="16"
        fill="url(#slotPaper)" stroke="#9A8256" stroke-width="3.5"/>
  <rect x="6" y="6" width="${SLOT_W - 12}" height="${SLOT_H - 12}" rx="13" ry="13"
        fill="none" stroke="#FFFFFF" stroke-width="1.5"/>

  <!-- Giant centered Rank on upper half -->
  <text x="${SLOT_W / 2}" y="86" text-anchor="middle"
        font-family="Georgia, 'Arial Black', sans-serif"
        font-weight="900" font-size="${fontSize}" letter-spacing="${letterSpacing}"
        fill="${suit.color}">${rank.label}</text>

  <!-- Giant centered Suit emblem on lower half -->
  <g transform="translate(${SLOT_W / 2 - 36}, 98) scale(0.72)">
    <path d="${suit.path}" fill="${suit.color}"/>
  </g>
</svg>`;
}

function buildJokerSvg(isRed) {
  const mainCol = isRed ? '#C62828' : '#1E222B';
  const subCol = isRed ? '#E5A93B' : '#6A7386';
  const letters = ['J', 'O', 'K', 'E', 'R'];
  const vText = letters
    .map(
      (ch, i) =>
        `<text x="38" y="${62 + i * 34}" text-anchor="middle" font-family="Georgia, serif" font-weight="bold" font-size="30" fill="${mainCol}">${ch}</text>`
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_W}" height="${CARD_H}" viewBox="0 0 ${CARD_W} ${CARD_H}">
  <rect x="2" y="2" width="${CARD_W - 4}" height="${CARD_H - 4}" rx="${RADIUS}" ry="${RADIUS}"
        fill="#FAF6EC" stroke="#8C7A5B" stroke-width="3"/>
  ${vText}
  <g transform="translate(134, 178)">
    <circle cx="0" cy="0" r="56" fill="${mainCol}" fill-opacity="0.08" stroke="${subCol}" stroke-width="2"/>
    <polygon points="0,-42 11,-12 42,-12 17,7 26,38 0,20 -26,38 -17,7 -42,-12 -11,-12" fill="${mainCol}" fill-opacity="0.82"/>
    <circle cx="0" cy="2" r="14" fill="${subCol}"/>
  </g>
</svg>`;
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });
  let count = 0;
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      await sharp(Buffer.from(buildHandCardSvg(suit, rank)))
        .png({ compressionLevel: 9 })
        .toFile(path.join(OUT_DIR, `card_${suit.key}_${rank.key}.png`));

      await sharp(Buffer.from(buildSlotCardSvg(suit, rank)))
        .png({ compressionLevel: 9 })
        .toFile(path.join(OUT_DIR, `slot_card_${suit.key}_${rank.key}.png`));
      count += 2;
    }
  }
  await sharp(Buffer.from(buildJokerSvg(false))).png().toFile(path.join(OUT_DIR, 'card_joker_black.png'));
  await sharp(Buffer.from(buildJokerSvg(true))).png().toFile(path.join(OUT_DIR, 'card_joker_red.png'));
  count += 2;
  console.log(`[Procedural Cards v4] Generated ${count} ultra-legible cards (52 hand + 52 large-print slot + 2 jokers).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

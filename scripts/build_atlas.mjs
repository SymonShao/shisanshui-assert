#!/usr/bin/env node
/**
 * Automated Shelf Bin-Packing Texture Atlas Builder v2 (`scripts/build_atlas.mjs`)
 * Builds 3 production WebP Texture Atlases in Phaser 3 JSON Hash format:
 *   1. `cards_atlas.webp`       (52 standard cards + 2 jokers + royal blue card_back + crimson-gold card_back_gold = 56 frames)
 *   2. `game_ui_atlas.webp`     (chairs, chips, 16 character expression avatars, plaque, buttons, slot states, stamps, core VFX)
 *   3. `vfx_badges_atlas.webp`  (9 standard rank badges, 5 special dragon badges, shootout gun, muzzle flash, bullet hole, crosshair, homerun banner, sunburst)
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_ATLAS_DIR = path.join(ROOT, 'public', 'assets', 'atlas');
const PADDING = 4;

async function prepareSprite(filePath, frameName, trimAlpha = true) {
  const origMeta = await sharp(filePath).metadata();
  const sourceW = origMeta.width;
  const sourceH = origMeta.height;

  if (!trimAlpha) {
    const buffer = await sharp(filePath).ensureAlpha().png().toBuffer();
    return {
      name: frameName,
      buffer,
      w: sourceW,
      h: sourceH,
      trimmed: false,
      spriteSourceSize: { x: 0, y: 0, w: sourceW, h: sourceH },
      sourceSize: { w: sourceW, h: sourceH }
    };
  }

  try {
    const { data, info } = await sharp(filePath)
      .ensureAlpha()
      .trim({ threshold: 1 })
      .png()
      .toBuffer({ resolveWithObject: true });

    const trimOffsetX = Math.max(0, -(info.trimOffsetLeft || 0));
    const trimOffsetY = Math.max(0, -(info.trimOffsetTop || 0));
    const isTrimmed = info.width !== sourceW || info.height !== sourceH;

    return {
      name: frameName,
      buffer: data,
      w: info.width,
      h: info.height,
      trimmed: isTrimmed,
      spriteSourceSize: { x: trimOffsetX, y: trimOffsetY, w: info.width, h: info.height },
      sourceSize: { w: sourceW, h: sourceH }
    };
  } catch {
    const buffer = await sharp(filePath).ensureAlpha().png().toBuffer();
    return {
      name: frameName,
      buffer,
      w: sourceW,
      h: sourceH,
      trimmed: false,
      spriteSourceSize: { x: 0, y: 0, w: sourceW, h: sourceH },
      sourceSize: { w: sourceW, h: sourceH }
    };
  }
}

function shelfPack(sprites, maxWidth = 2048) {
  const sorted = [...sprites].sort((a, b) => b.h - a.h || b.w - a.w);
  let curX = PADDING;
  let curY = PADDING;
  let rowH = 0;
  let usedW = 0;

  const placements = [];
  for (const sp of sorted) {
    if (curX + sp.w + PADDING > maxWidth) {
      curX = PADDING;
      curY += rowH + PADDING;
      rowH = 0;
    }
    placements.push({ ...sp, x: curX, y: curY });
    curX += sp.w + PADDING;
    usedW = Math.max(usedW, curX);
    rowH = Math.max(rowH, sp.h);
  }

  const totalH = curY + rowH + PADDING;
  return {
    width: Math.min(maxWidth, Math.ceil(usedW / 4) * 4),
    height: Math.ceil(totalH / 4) * 4,
    placements
  };
}

async function buildAtlas(atlasName, spriteFiles, maxWidth = 2048, trimAlpha = true) {
  const prepared = [];
  for (const { filePath, frameName } of spriteFiles) {
    prepared.push(await prepareSprite(filePath, frameName, trimAlpha));
  }

  const packed = shelfPack(prepared, maxWidth);
  const composites = packed.placements.map((p) => ({
    input: p.buffer,
    left: p.x,
    top: p.y
  }));

  const webpFilename = `${atlasName}.webp`;
  const webpPath = path.join(OUT_ATLAS_DIR, webpFilename);
  const jsonPath = path.join(OUT_ATLAS_DIR, `${atlasName}.json`);

  const webpBuf = await sharp({
    create: {
      width: packed.width,
      height: packed.height,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 }
    }
  })
    .composite(composites)
    .webp({ quality: 94, alphaQuality: 98, effort: 6 })
    .toBuffer();

  await fs.writeFile(webpPath, webpBuf);

  const frames = {};
  for (const p of packed.placements) {
    frames[p.name] = {
      frame: { x: p.x, y: p.y, w: p.w, h: p.h },
      rotated: false,
      trimmed: p.trimmed,
      spriteSourceSize: p.spriteSourceSize,
      sourceSize: p.sourceSize
    };
  }

  const atlasJson = {
    frames,
    meta: {
      app: 'shisanshui-asset-pipeline',
      version: '2.0',
      image: webpFilename,
      format: 'RGBA8888',
      size: { w: packed.width, h: packed.height },
      scale: '1'
    }
  };

  await fs.writeFile(jsonPath, JSON.stringify(atlasJson, null, 2));
  const kb = Math.round(webpBuf.length / 1024);
  console.log(`[Atlas Builder v2] Built ${webpFilename} (${packed.width}x${packed.height}, ${packed.placements.length} frames, ${kb} KB)`);
  return { name: atlasName, file: `atlas/${webpFilename}`, width: packed.width, height: packed.height, frameCount: packed.placements.length, sizeKB: kb };
}

async function main() {
  await fs.mkdir(OUT_ATLAS_DIR, { recursive: true });
  const atlasStats = [];

  // 1. Cards Atlas (54 cards + 2 card backs = 56 frames)
  const cardsDir = path.join(ROOT, 'raw_assets', 'generated_cards');
  const cardFiles = (await fs.readdir(cardsDir)).filter((f) => f.endsWith('.png')).sort();
  const cardSprites = cardFiles.map((f) => ({
    filePath: path.join(cardsDir, f),
    frameName: path.basename(f, '.png')
  }));
  for (const backName of ['card_back', 'card_back_gold']) {
    const bp = path.join(ROOT, 'raw_assets', 'synthesized_atlas', `${backName}.png`);
    const exists = await fs.access(bp).then(() => true).catch(() => false);
    if (exists) cardSprites.push({ filePath: bp, frameName: backName });
  }
  atlasStats.push(await buildAtlas('cards_atlas', cardSprites, 2048, false));

  // 2. Game UI, Props, Avatars & Stamps Atlas
  const uiDir = path.join(ROOT, 'raw_assets', 'synthesized_atlas');
  const uiFiles = (await fs.readdir(uiDir))
    .filter((f) => f.endsWith('.png') && !f.startsWith('card_back'))
    .sort();
  const uiSprites = uiFiles.map((f) => ({
    filePath: path.join(uiDir, f),
    frameName: path.basename(f, '.png')
  }));
  atlasStats.push(await buildAtlas('game_ui_atlas', uiSprites, 2048, true));

  // 3. Hand Rank Badges & Combat VFX Atlas
  const vfxDir = path.join(ROOT, 'raw_assets', 'synthesized_vfx_badges');
  const vfxExists = await fs.access(vfxDir).then(() => true).catch(() => false);
  if (vfxExists) {
    const vfxFiles = (await fs.readdir(vfxDir)).filter((f) => f.endsWith('.png')).sort();
    const vfxSprites = vfxFiles.map((f) => ({
      filePath: path.join(vfxDir, f),
      frameName: path.basename(f, '.png')
    }));
    atlasStats.push(await buildAtlas('vfx_badges_atlas', vfxSprites, 2048, true));
  }

  // Append atlas summary to pipeline-report.json
  const reportPath = path.join(ROOT, 'public', 'assets', 'pipeline-report.json');
  try {
    const report = JSON.parse(await fs.readFile(reportPath, 'utf8'));
    report.atlases = atlasStats;
    await fs.writeFile(reportPath, JSON.stringify(report, null, 2));
  } catch {
    // ignore if report not yet created
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

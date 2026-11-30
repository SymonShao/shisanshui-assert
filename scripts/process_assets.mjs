#!/usr/bin/env node
/**
 * Automated Asset Post-Processing Pipeline v2 (`scripts/process_assets.mjs`)
 * Processes standalone full-HD backgrounds, tables, modal frames, and 4-expression character sprite sheets
 * (`normal`, `thinking`, `happy`, `surprised`) with alpha auditing and WebP compression.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const RAW = path.join(ROOT, 'raw_assets');
const OUT_STANDALONE = path.join(ROOT, 'public', 'assets', 'standalone');

async function verifyAlpha(filePath) {
  const { data, info } = await sharp(filePath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let transparentPixels = 0;
  const total = info.width * info.height;
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] < 16) transparentPixels++;
  }
  return {
    width: info.width,
    height: info.height,
    transparentRatio: Number((transparentPixels / total).toFixed(4))
  };
}

async function main() {
  await fs.mkdir(OUT_STANDALONE, { recursive: true });
  const report = { generatedAt: new Date().toISOString(), standalone: [], atlases: [] };

  // 1. Teahouse Background -> 1920x1080 WebP
  const framedBg = path.join(RAW, 'teahouse_bg_framed.png');
  const bgIn = await fs.access(framedBg).then(() => framedBg).catch(() => path.join(RAW, 'teahouse_bg.jpg'));
  const bgOut = path.join(OUT_STANDALONE, 'teahouse_bg.webp');
  await sharp(bgIn)
    .resize(1920, 1080, { fit: 'cover', position: 'center' })
    .modulate({ brightness: 1.02, saturation: 1.08 })
    .webp({ quality: 92, effort: 6 })
    .toFile(bgOut);
  const bgStat = await fs.stat(bgOut);
  report.standalone.push({
    id: 'teahouse_bg',
    file: 'standalone/teahouse_bg.webp',
    width: 1920,
    height: 1080,
    transparent: false,
    sizeKB: Math.round(bgStat.size / 1024)
  });

  // 2. Poker Table -> auto-trim transparent dead space + WebP
  const tableIn = path.join(RAW, 'synthesized_standalone', 'poker_table.png');
  const tableOut = path.join(OUT_STANDALONE, 'poker_table.webp');
  const trimmedTable = await sharp(tableIn)
    .trim({ threshold: 1 })
    .extend({ top: 4, bottom: 4, left: 4, right: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .webp({ quality: 92, alphaQuality: 95, effort: 6 })
    .toBuffer({ resolveWithObject: true });
  await fs.writeFile(tableOut, trimmedTable.data);
  const tableAlpha = await verifyAlpha(tableOut);
  report.standalone.push({
    id: 'poker_table',
    file: 'standalone/poker_table.webp',
    ...tableAlpha,
    transparent: tableAlpha.transparentRatio > 0.05,
    sizeKB: Math.round(trimmedTable.data.length / 1024)
  });

  // 3. Bottom Foreground Console -> WebP
  const consoleIn = path.join(RAW, 'synthesized_standalone', 'bottom_console.png');
  const consoleOut = path.join(OUT_STANDALONE, 'bottom_console.webp');
  const consoleBuf = await sharp(consoleIn)
    .webp({ quality: 92, alphaQuality: 95, effort: 6 })
    .toBuffer({ resolveWithObject: true });
  await fs.writeFile(consoleOut, consoleBuf.data);
  const consoleAlpha = await verifyAlpha(consoleOut);
  report.standalone.push({
    id: 'bottom_console',
    file: 'standalone/bottom_console.webp',
    ...consoleAlpha,
    transparent: consoleAlpha.transparentRatio > 0.05,
    sizeKB: Math.round(consoleBuf.data.length / 1024)
  });

  // 4. Ornate Modal Panel Frame -> WebP
  const modalIn = path.join(RAW, 'synthesized_standalone', 'modal_panel_frame.png');
  const modalExists = await fs.access(modalIn).then(() => true).catch(() => false);
  if (modalExists) {
    const modalOut = path.join(OUT_STANDALONE, 'modal_panel_frame.webp');
    const modalBuf = await sharp(modalIn)
      .webp({ quality: 92, alphaQuality: 96, effort: 6 })
      .toBuffer({ resolveWithObject: true });
    await fs.writeFile(modalOut, modalBuf.data);
    const modalAlpha = await verifyAlpha(modalOut);
    report.standalone.push({
      id: 'modal_panel_frame',
      file: 'standalone/modal_panel_frame.webp',
      ...modalAlpha,
      transparent: modalAlpha.transparentRatio > 0.02,
      sizeKB: Math.round(modalBuf.data.length / 1024)
    });
  }

  // 5. Four Character 4-Expression Sheets (`normal`, `thinking`, `happy`, `surprised`)
  const moods = ['normal', 'thinking', 'happy', 'surprised'];
  for (const cid of ['ajie', 'sanfang', 'laolin', 'hero']) {
    const sheetIn = path.join(RAW, 'synthesized_standalone', `char_${cid}_sheet.png`);
    const sheetOut = path.join(OUT_STANDALONE, `char_${cid}_sheet.webp`);
    const jsonOut = path.join(OUT_STANDALONE, `char_${cid}_sheet.json`);

    const buf = await sharp(sheetIn)
      .webp({ quality: 92, alphaQuality: 96, effort: 6 })
      .toBuffer({ resolveWithObject: true });
    await fs.writeFile(sheetOut, buf.data);

    const frameCount = buf.info.width >= 1600 ? 4 : 3;
    const activeMoods = moods.slice(0, frameCount);
    const fw = Math.floor(buf.info.width / frameCount);
    const fh = buf.info.height;
    const frames = {};
    activeMoods.forEach((m, i) => {
      frames[`${cid}_${m}`] = {
        frame: { x: i * fw, y: 0, w: fw, h: fh },
        rotated: false,
        trimmed: false,
        spriteSourceSize: { x: 0, y: 0, w: fw, h: fh },
        sourceSize: { w: fw, h: fh },
        pivot: { x: 0.5, y: 1.0 }
      };
    });

    await fs.writeFile(
      jsonOut,
      JSON.stringify(
        {
          frames,
          meta: {
            app: 'shisanshui-asset-pipeline',
            version: '2.0',
            image: `char_${cid}_sheet.webp`,
            format: 'RGBA8888',
            size: { w: buf.info.width, h: buf.info.height },
            scale: '1'
          }
        },
        null,
        2
      )
    );

    const alphaCheck = await verifyAlpha(sheetOut);
    report.standalone.push({
      id: `char_${cid}_sheet`,
      file: `standalone/char_${cid}_sheet.webp`,
      frames: Object.keys(frames),
      ...alphaCheck,
      transparent: alphaCheck.transparentRatio > 0.15,
      sizeKB: Math.round(buf.data.length / 1024)
    });
  }

  await fs.writeFile(path.join(ROOT, 'public', 'assets', 'pipeline-report.json'), JSON.stringify(report, null, 2));
  console.log(`[Process Assets v2] Processed ${report.standalone.length} standalone WebP assets.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

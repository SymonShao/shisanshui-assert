#!/usr/bin/env node
/**
 * AI Asset Generation Pipeline Script (OpenAI gpt-image-1 / DALL-E 3 compatible)
 * Reads prompts and specs from `asset-manifest.json` and generates raw assets into `raw_assets/`.
 * Supports `--dry-run` to validate manifest prompts or `--only <id>` to regenerate specific assets.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const MANIFEST_PATH = path.join(ROOT, 'asset-manifest.json');
const RAW_DIR = path.join(ROOT, 'raw_assets');

const RAW_FILE_MAP = {
  teahouse_bg: 'teahouse_bg.png',
  poker_table: 'poker_table_raw.png',
  bottom_console: 'bottom_console_raw.png',
  chair_top: 'chairs_set_raw.png',
  char_ajie_portraits: 'char_ajie_raw.png',
  char_sanfang_portraits: 'char_sanfang_raw.png',
  char_laolin_portraits: 'char_laolin_raw.png',
  char_hero_portraits: 'char_hero_raw.png',
  card_back: 'card_back_raw.png',
  chips_stacks: 'chips_and_plaque_raw.png',
  ui_buttons_and_badges: 'ui_icons_vfx_raw.png'
};

async function generateWithOpenAI(prompt, outPath, size = '1536x1024') {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error('OPENAI_API_KEY is not set. Set OPENAI_API_KEY to call OpenAI Image API, or use existing raw_assets/.');
  }

  const response = await fetch('https://api.openai.com/v1/images/generations', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model: process.env.OPENAI_IMAGE_MODEL || 'gpt-image-1',
      prompt,
      n: 1,
      size,
      quality: 'high'
    })
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`OpenAI API error (${response.status}): ${errText}`);
  }

  const data = await response.json();
  const b64 = data.data?.[0]?.b64_json;
  if (!b64) {
    throw new Error('No b64_json returned from OpenAI Image API');
  }
  await fs.writeFile(outPath, Buffer.from(b64, 'base64'));
}

async function main() {
  const args = process.argv.slice(2);
  const force = args.includes('--force');
  const dryRun = args.includes('--dry-run');
  const onlyIdx = args.indexOf('--only');
  const onlyId = onlyIdx >= 0 ? args[onlyIdx + 1] : null;

  await fs.mkdir(RAW_DIR, { recursive: true });
  const manifest = JSON.parse(await fs.readFile(MANIFEST_PATH, 'utf8'));

  console.log(`[AI Pipeline] Loaded ${manifest.assets.length} asset entries from asset-manifest.json`);

  for (const item of manifest.assets) {
    const rawFilename = RAW_FILE_MAP[item.id];
    if (!rawFilename) continue;
    if (onlyId && item.id !== onlyId) continue;

    const targetPath = path.join(RAW_DIR, rawFilename);
    const exists = await fs.access(targetPath).then(() => true).catch(() => false);

    if (exists && !force) {
      console.log(`  [SKIP] ${item.id} -> raw_assets/${rawFilename} already exists (use --force to regenerate)`);
      continue;
    }

    if (dryRun) {
      console.log(`  [DRY-RUN] Would generate ${item.id} -> ${rawFilename}\n    Prompt: ${item.prompt}`);
      continue;
    }

    console.log(`  [GEN] Generating ${item.id} -> raw_assets/${rawFilename}...`);
    await generateWithOpenAI(item.prompt, targetPath);
    console.log(`  [DONE] Saved ${targetPath}`);
  }
}

main().catch((err) => {
  console.error('[AI Pipeline Error]', err.message);
  process.exit(1);
});

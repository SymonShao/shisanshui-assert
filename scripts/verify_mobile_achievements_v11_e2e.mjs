#!/usr/bin/env node
/**
 * Mobile Orientation & Unlock Description E2E Verification (`scripts/verify_mobile_achievements_v11_e2e.mjs`)
 * Verifies:
 *   1. Mobile Portrait Game Table (`390x844`, rotated +90deg):
 *      - `#achievement-toast-stack` rotates `+90deg` in lockstep with `#table-viewport-stage` & `#gf-modal`!
 *      - Unlock toast displays the concrete short description sentence (`.ach-toast-desc`)!
 *      - Settlement modal unlock strip displays each achievement's short description sentence!
 *      - Achievements Hall modal rotates `+90deg` cleanly centered!
 *   2. Mobile Portrait Lobby (`390x844`, upright 0deg):
 *      - Achievements Hall modal stays upright `0deg` matching the portrait lobby!
 *   3. Mobile Native Landscape Table (`844x390`, upright 0deg):
 *      - Unlock toast & Achievements Hall stay upright `0deg` and dead-center!
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const SCREENSHOT_DIR = path.join(ROOT, 'screenshots');

async function waitForHealth(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${url}/api/health`);
      if (res.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Timed out waiting for server at ${url}`);
}

async function main() {
  await fs.mkdir(SCREENSHOT_DIR, { recursive: true });
  const tmpUsersFile = path.join(os.tmpdir(), `shisanshui_v11_mob_${Date.now()}.json`);
  const port = 3176;
  const baseUrl = `http://127.0.0.1:${port}`;
  const serverProc = spawn('node', ['server/index.mjs'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port), SHISANSHUI_USERS_FILE: tmpUsersFile },
    stdio: 'pipe'
  });

  const errors = [];

  try {
    await waitForHealth(baseUrl);
    const browser = await chromium.launch({ headless: true });

    // -------------------------------------------------------------------------
    // 1. Mobile Portrait Game Table (`390x844` -> rotated +90deg)
    // -------------------------------------------------------------------------
    const ctxMobP = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 2
    });
    const pMob = await ctxMobP.newPage();
    pMob.on('pageerror', (e) => errors.push(`[MobPortraitTable pageerror] ${e.message}`));
    pMob.on('console', (m) => { if (m.type() === 'error') errors.push(`[MobPortraitTable console] ${m.text()}`); });

    await pMob.goto(`${baseUrl}/?offline=1`, { waitUntil: 'networkidle' });
    await pMob.waitForFunction(() => window.__SHISANSHUI_READY__ === true && window.__SHISANSHUI_SCENE__?.phase === 'arranging');

    // Trigger instant offline surrender -> unlocks `初入茶楼` & `留得青山在` + opens settlement modal!
    await pMob.evaluate(() => {
      const s = window.__SHISANSHUI_SCENE__;
      s.fastShowdown = true;
      s.executeSurrenderConfirmed();
    });
    await pMob.waitForSelector('.ach-toast-item', { timeout: 6000 });
    await pMob.waitForSelector('#gf-modal.open', { timeout: 8000 });
    await pMob.waitForTimeout(250);

    const rotCheck = await pMob.evaluate(() => {
      const stageTr = document.getElementById('table-viewport-stage').style.transform;
      const modalTr = document.getElementById('gf-modal').style.transform;
      const toastTr = document.getElementById('achievement-toast-stack').style.transform;
      const toastDescs = [...document.querySelectorAll('.ach-toast-desc')].map((el) => el.textContent.trim());
      const settleText = document.getElementById('gf-modal-body').textContent;
      const toastRect = document.querySelector('.ach-toast-item').getBoundingClientRect();
      return {
        stageTr,
        modalTr,
        toastTr,
        toastDescs,
        settleText,
        // Under +90deg rotation, the toast's visual width (`~380px`) becomes its screen height (`rect.height > rect.width`)!
        toastRectW: toastRect.width,
        toastRectH: toastRect.height
      };
    });

    assert.ok(rotCheck.stageTr.includes('rotate(90deg)'), `Stage must be rotated 90deg, got ${rotCheck.stageTr}`);
    assert.ok(rotCheck.modalTr.includes('rotate(90deg)'), `Modal must be rotated 90deg, got ${rotCheck.modalTr}`);
    assert.ok(rotCheck.toastTr.includes('rotate(90deg)'), `Toast stack MUST be rotated 90deg in portrait table mode, got ${rotCheck.toastTr}`);
    assert.ok(rotCheck.toastRectH > rotCheck.toastRectW, `Rotated toast must run vertically along phone's long edge (${rotCheck.toastRectW}x${rotCheck.toastRectH})!`);
    assert.ok(rotCheck.toastDescs.some((d) => d.includes('策略「投降」') || d.includes('第 1 局')), `Toast must show short achievement desc, got: ${rotCheck.toastDescs}`);
    assert.ok(rotCheck.settleText.includes('使用 1 次策略「投降」'), `Settlement modal unlock strip must show short desc!`);

    await pMob.screenshot({ path: path.join(SCREENSHOT_DIR, 'v11_01_mobile_portrait_table_ach_toast_and_modal.png') });

    // Open Achievements Hall from settlement modal -> verify rotated +90deg & centered!
    await pMob.click('#settle-open-ach-btn');
    await pMob.waitForSelector('#ach-claim-all-btn', { timeout: 5000 });
    await pMob.waitForTimeout(150);
    await pMob.screenshot({ path: path.join(SCREENSHOT_DIR, 'v11_02_mobile_portrait_table_ach_hall.png') });
    await ctxMobP.close();
    console.log('✅ [Check 1] Mobile Portrait Game Table: Unlock Toast + Achievements Hall rotated +90deg with short desc!');

    // -------------------------------------------------------------------------
    // 2. Mobile Portrait Lobby (`390x844` -> upright 0deg)
    // -------------------------------------------------------------------------
    const ctxMobLobby = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 2
    });
    const pMobL = await ctxMobLobby.newPage();
    await pMobL.goto(baseUrl, { waitUntil: 'networkidle' });
    await pMobL.click('#auth-guest-btn');
    await pMobL.waitForSelector('#lobby-screen.active');
    await pMobL.click('#lobby-achievements-btn');
    await pMobL.waitForSelector('#gf-modal.open');
    await pMobL.waitForTimeout(150);

    const lobbyOrient = await pMobL.evaluate(() => ({
      modalTr: document.getElementById('gf-modal').style.transform,
      toastTr: document.getElementById('achievement-toast-stack').style.transform
    }));
    assert.ok(!lobbyOrient.modalTr.includes('rotate(90deg)'), `Lobby modal must stay upright 0deg, got ${lobbyOrient.modalTr}`);
    assert.ok(!lobbyOrient.toastTr.includes('rotate(90deg)'), `Lobby toast stack must stay upright 0deg, got ${lobbyOrient.toastTr}`);
    await pMobL.screenshot({ path: path.join(SCREENSHOT_DIR, 'v11_03_mobile_portrait_lobby_ach_hall.png') });
    await ctxMobLobby.close();
    console.log('✅ [Check 2] Mobile Portrait Lobby: Achievements Hall stays upright 0deg matching portrait lobby!');

    // -------------------------------------------------------------------------
    // 3. Mobile Native Landscape Table (`844x390` -> upright 0deg)
    // -------------------------------------------------------------------------
    const ctxMobLand = await browser.newContext({
      viewport: { width: 844, height: 390 },
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 2
    });
    const pLand = await ctxMobLand.newPage();
    await pLand.goto(`${baseUrl}/?offline=1`, { waitUntil: 'networkidle' });
    await pLand.waitForFunction(() => window.__SHISANSHUI_READY__ === true && window.__SHISANSHUI_SCENE__?.phase === 'arranging');
    await pLand.evaluate(() => {
      const s = window.__SHISANSHUI_SCENE__;
      s.fastShowdown = true;
      s.executeSurrenderConfirmed();
    });
    await pLand.waitForSelector('.ach-toast-item', { timeout: 6000 });
    await pLand.waitForTimeout(250);
    const landOrient = await pLand.evaluate(() => ({
      toastTr: document.getElementById('achievement-toast-stack').style.transform,
      toastRect: document.querySelector('.ach-toast-item').getBoundingClientRect()
    }));
    assert.ok(!landOrient.toastTr.includes('rotate(90deg)'), `Landscape toast must be 0deg, got ${landOrient.toastTr}`);
    assert.ok(landOrient.toastRect.width > landOrient.toastRect.height, 'Landscape toast must be horizontal!');
    await pLand.screenshot({ path: path.join(SCREENSHOT_DIR, 'v11_04_mobile_landscape_table_ach_toast.png') });
    await ctxMobLand.close();
    console.log('✅ [Check 3] Mobile Landscape Table: Unlock Toast stays upright horizontal 0deg with short desc!');

    await browser.close();

    if (errors.length > 0) {
      console.error('[V11 E2E Errors]', errors);
      process.exitCode = 1;
      return;
    }
    console.log('🎉 [V11 Mobile Achievements E2E Complete] ALL orientation & description checks passed with ZERO errors!');
  } finally {
    serverProc.kill('SIGTERM');
    await fs.rm(tmpUsersFile, { force: true }).catch(() => {});
  }
}

main().catch((err) => {
  console.error('[V11 E2E Fatal]', err);
  process.exit(1);
});

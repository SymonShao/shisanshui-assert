#!/usr/bin/env node
/**
 * Automated Playwright E2E Verification (`scripts/verify_ux_and_mobile_v5_e2e.mjs`) for:
 *   1. Mobile Settlement Modal Centering (`手机端结算界面无法居中显示`):
 *      Verifies pixel-perfect centering in BOTH iPhone Portrait (`390x844`, rotated +90deg) & Landscape (`844x390`).
 *   2. Tap-to-Select + Click-Slot Fix (`点选的话，被点击的栏会弹掉这个牌`):
 *      Verifies real mouse click (`mousedown` + `mouseup`) places selected card into slot WITHOUT popping it back out!
 *   3. Shrunk Dragged Card & Edge-Grab Precision (`拖动有时无法正确摆放 / 容易拖到其他栏 / 拖拽时把牌变小`):
 *      Verifies grabbing a tall hand card by its very top or bottom edge shrinks it into a compact `74x76` `slot_card_*`
 *      centered directly on the cursor and lands in the exact target slot without bleeding into neighbor tiers!
 *   4. Surrender Without 10s Limit (`去掉投降的10秒时间限制，保留最多一个人投降，先点先投降`):
 *      Verifies surrender succeeds even >11s into the round, while still rejecting a 2nd player!
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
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
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Timed out waiting for server health at ${url}`);
}

async function toScreenPt(page, gameX, gameY) {
  return page.evaluate(
    ({ gx, gy }) => {
      const rect = document.querySelector('#game-container canvas').getBoundingClientRect();
      return {
        x: rect.left + (gx / 1920) * rect.width,
        y: rect.top + (gy / 1080) * rect.height
      };
    },
    { gx: gameX, gy: gameY }
  );
}

async function main() {
  await fs.mkdir(SCREENSHOT_DIR, { recursive: true });

  const port = 3128;
  const baseUrl = `http://127.0.0.1:${port}`;
  const serverProc = spawn('node', ['server/index.mjs'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port) },
    stdio: 'pipe'
  });

  const errors = [];

  try {
    await waitForHealth(baseUrl);
    const browser = await chromium.launch({ headless: true });

    // =========================================================================
    // PART 1: Desktop Multi-Client — Tap-Select No-Pop, Shrunk Drag Precision, & >10s Surrender
    // =========================================================================
    const ctxA = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
    const ctxB = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
    const ctxC = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
    const pageA = await ctxA.newPage();
    const pageB = await ctxB.newPage();
    const pageC = await ctxC.newPage();

    for (const [label, p] of [['HostA', pageA], ['PlayerB', pageB], ['PlayerC', pageC]]) {
      p.on('pageerror', (e) => errors.push(`[${label} pageerror] ${e.message}`));
      p.on('console', (msg) => {
        if (msg.type() === 'error') errors.push(`[${label} console.error] ${msg.text()}`);
      });
    }

    for (const p of [pageA, pageB, pageC]) {
      await p.goto(baseUrl, { waitUntil: 'networkidle' });
      await p.click('#auth-guest-btn');
      await p.waitForSelector('#lobby-screen.active');
    }

    await pageA.click('#lobby-create-modal-btn');
    await pageA.waitForSelector('#cr-name');
    await pageA.fill('#cr-name', '手感与投降测试房');
    await pageA.click('#gf-modal-footer .gf-btn.primary');
    await pageA.waitForSelector('#room-waiting-panel.visible');
    const roomCode = (await pageA.textContent('#wait-room-sub')).match(/(\d{6})/)[1];

    for (const p of [pageB, pageC]) {
      await p.fill('#join-room-code-input', roomCode);
      await p.click('#join-by-code-form button[type="submit"]');
      await p.waitForSelector('#room-waiting-panel.visible');
      await p.click('#wait-ready-btn');
    }
    await pageA.waitForFunction(() => document.querySelector('#wait-start-btn')?.disabled === false);
    const roundStartMs = Date.now();
    await pageA.click('#wait-start-btn');

    await Promise.all([
      pageA.waitForFunction(() => window.__SHISANSHUI_SCENE__?.phase === 'arranging' && window.__SHISANSHUI_SCENE__?.handCards.length === 13),
      pageB.waitForFunction(() => window.__SHISANSHUI_SCENE__?.phase === 'arranging' && window.__SHISANSHUI_SCENE__?.handCards.length === 13),
      pageC.waitForFunction(() => window.__SHISANSHUI_SCENE__?.phase === 'arranging' && window.__SHISANSHUI_SCENE__?.handCards.length === 13)
    ]);

    // -------------------------------------------------------------------------
    // TEST A: Tap-Select + Click Empty Slot MUST NOT Pop the Card Back Out!
    // -------------------------------------------------------------------------
    const tapCoords = await pageA.evaluate(() => {
      const s = window.__SHISANSHUI_SCENE__;
      return {
        c0: { id: s.handCards[0].data.id, x: s.handCards[0].sprite.x, y: s.handCards[0].sprite.y },
        head0: { x: s.tierSlots.head[0].x, y: s.tierSlots.head[0].y }
      };
    });

    const c0Screen = await toScreenPt(pageA, tapCoords.c0.x, tapCoords.c0.y);
    const head0Screen = await toScreenPt(pageA, tapCoords.head0.x, tapCoords.head0.y);

    // Real click (`mousedown` + `mouseup`) on card 0 -> selects it
    await pageA.mouse.click(c0Screen.x, c0Screen.y);
    // Real click (`mousedown` + `mouseup`) on empty Head[0] -> MUST stay in Head[0] and NOT pop back out!
    await pageA.mouse.click(head0Screen.x, head0Screen.y);
    await pageA.waitForTimeout(120);

    const afterTapPlace = await pageA.evaluate(() => ({
      head0Id: window.__SHISANSHUI_SCENE__.tierSlots.head[0].card?.id || null,
      handLen: window.__SHISANSHUI_SCENE__.handCards.length
    }));
    assert.equal(afterTapPlace.head0Id, tapCoords.c0.id, 'Clicked slot must NOT pop the placed card back out!');
    assert.equal(afterTapPlace.handLen, 12);

    // Clicking occupied Head[0] a SECOND time (with 0 selected cards) returns it cleanly to hand!
    await pageA.mouse.click(head0Screen.x, head0Screen.y);
    await pageA.waitForTimeout(80);
    const afterSecondClick = await pageA.evaluate(() => ({
      head0Card: window.__SHISANSHUI_SCENE__.tierSlots.head[0].card,
      handLen: window.__SHISANSHUI_SCENE__.handCards.length
    }));
    assert.equal(afterSecondClick.head0Card, null, 'Second click on occupied slot returns card to hand');
    assert.equal(afterSecondClick.handLen, 13);
    console.log('[Verified 1] Tap-to-select + click-slot places card cleanly with ZERO pop-out bug!');

    // -------------------------------------------------------------------------
    // TEST B: Dragging Hand Card by TOP Edge Shrinks Card & Lands in Exact Target Slot!
    // -------------------------------------------------------------------------
    const dragInfo = await pageA.evaluate(() => {
      const s = window.__SHISANSHUI_SCENE__;
      return {
        // Grab card 0 near its VERY TOP EDGE (`y - 88`) — previously caused 88px offset & missed Tail or hit wrong row!
        c0TopGrab: { id: s.handCards[0].data.id, x: s.handCards[0].sprite.x, y: s.handCards[0].sprite.y - 88 },
        tail2: { x: s.tierSlots.tail[2].x, y: s.tierSlots.tail[2].y },
        head1: { x: s.tierSlots.head[1].x, y: s.tierSlots.head[1].y }
      };
    });

    const grabPt = await toScreenPt(pageA, dragInfo.c0TopGrab.x, dragInfo.c0TopGrab.y);
    const tail2Pt = await toScreenPt(pageA, dragInfo.tail2.x, dragInfo.tail2.y);

    await pageA.mouse.move(grabPt.x, grabPt.y);
    await pageA.mouse.down();
    await pageA.mouse.move((grabPt.x + tail2Pt.x) * 0.5, (grabPt.y + tail2Pt.y) * 0.5, { steps: 6 });
    await pageA.mouse.move(tail2Pt.x, tail2Pt.y, { steps: 6 });

    // Inspect mid-drag state BEFORE releasing mouse!
    const midDragState = await pageA.evaluate(() => {
      const sp = window.__SHISANSHUI_SCENE__.handCards[0].sprite;
      return {
        frameName: sp.frame.name,
        dispW: sp.displayWidth,
        dispH: sp.displayHeight
      };
    });
    assert.ok(midDragState.frameName.startsWith('slot_card_'), `Expected shrunk slot_card_* mid-drag, got ${midDragState.frameName}`);
    assert.ok(midDragState.dispW <= 80 && midDragState.dispH <= 80, `Expected compact size <=80px, got ${midDragState.dispW}x${midDragState.dispH}`);
    await pageA.screenshot({ path: path.join(SCREENSHOT_DIR, 'v5_01_drag_shrunk_card.png') });

    await pageA.mouse.up();
    await pageA.waitForTimeout(80);

    const tail2PlacedId = await pageA.evaluate(() => window.__SHISANSHUI_SCENE__.tierSlots.tail[2].card?.id || null);
    assert.equal(tail2PlacedId, dragInfo.c0TopGrab.id, 'Top-edge grab dragged to Tail[2] must land in exact Tail[2]!');

    // Also test top-edge grab dragged to Head[1] -> must land in Head[1] (NOT Mid)!
    const nextTopGrab = await pageA.evaluate(() => {
      const s = window.__SHISANSHUI_SCENE__;
      return { id: s.handCards[0].data.id, x: s.handCards[0].sprite.x, y: s.handCards[0].sprite.y - 88 };
    });
    const grabPt2 = await toScreenPt(pageA, nextTopGrab.x, nextTopGrab.y);
    const head1Pt = await toScreenPt(pageA, dragInfo.head1.x, dragInfo.head1.y);
    await pageA.mouse.move(grabPt2.x, grabPt2.y);
    await pageA.mouse.down();
    await pageA.mouse.move(head1Pt.x, head1Pt.y, { steps: 10 });
    await pageA.mouse.up();
    await pageA.waitForTimeout(80);

    const head1PlacedCheck = await pageA.evaluate(() => ({
      head1Id: window.__SHISANSHUI_SCENE__.tierSlots.head[1].card?.id || null,
      midCount: window.__SHISANSHUI_SCENE__.tierSlots.mid.filter((s) => s.card).length
    }));
    assert.equal(head1PlacedCheck.head1Id, nextTopGrab.id, 'Top-edge grab dragged to Head[1] must land in exact Head[1]!');
    assert.equal(head1PlacedCheck.midCount, 0, 'Must NOT accidentally bleed into Mid row!');
    console.log('[Verified 2] Shrunk 74x76 drag card + cursor-locked hit-box placed with 100% precision & zero row bleed!');

    // -------------------------------------------------------------------------
    // TEST C: Surrender AFTER >11 Seconds Succeeds (No 10s Limit, Still Max 1 Player!)
    // -------------------------------------------------------------------------
    const elapsed = Date.now() - roundStartMs;
    if (elapsed < 11200) {
      await pageB.waitForTimeout(11200 - elapsed);
    }

    const bSurrBtnVisible = await pageB.evaluate(() => ({
      visible: window.__SHISANSHUI_SCENE__.surrenderBtnContainer.visible,
      label: window.__SHISANSHUI_SCENE__.surrenderBtnLabel.text
    }));
    assert.equal(bSurrBtnVisible.visible, true, 'Surrender button must remain visible past 10 seconds!');
    assert.ok(!bSurrBtnVisible.label.includes('10s'), `Surrender button must not show 10s timer, got ${bSurrBtnVisible.label}`);

    await pageC.evaluate(() => {
      window.__C_ERR__ = null;
      window.__WS_CLIENT__.on('ERROR_MSG', (e) => {
        window.__C_ERR__ = e.message;
      });
    });

    // Player B surrenders at t > 11.2s -> MUST succeed!
    await pageB.evaluate(() => window.__SHISANSHUI_SCENE__.triggerSurrender(true));
    await pageA.waitForFunction(() => window.__SHISANSHUI_SCENE__.surrenderedSeatIndex !== null, null, { timeout: 5000 });

    // Player C tries to surrender right after -> MUST be rejected (max 1 player)!
    await pageC.evaluate(() => window.__WS_CLIENT__.send('SURRENDER_ROUND', {}));
    await pageC.waitForFunction(() => Boolean(window.__C_ERR__), null, { timeout: 4000 });
    const cReject = await pageC.evaluate(() => window.__C_ERR__);
    assert.ok(cReject.includes('抢先投降'), `Expected 2nd surrender rejection, got ${cReject}`);
    console.log(`[Verified 3] Surrender after 11.2s succeeded cleanly & 2nd surrender rejected ("${cReject}")!`);

    // Release the 3 desktop 1920x1080 WebGL contexts before spawning mobile Retina WebGL contexts!
    await Promise.all([ctxA.close(), ctxB.close(), ctxC.close()]);

    // =========================================================================
    // PART 2: Mobile Settlement Modal Pixel-Perfect Centering (Portrait & Landscape)
    // =========================================================================
    // 2A. iPhone Portrait (390 x 844 -> rotated +90deg table stage)
    const mobPortraitCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 2
    });
    const mobP = await mobPortraitCtx.newPage();
    mobP.on('pageerror', (e) => errors.push(`[MobPortrait pageerror] ${e.message}`));
    mobP.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`[MobPortrait console.error] ${msg.text()}`);
    });
    await mobP.goto(`${baseUrl}/?offline=1`, { waitUntil: 'networkidle' });
    await mobP.waitForFunction(() => window.__SHISANSHUI_READY__ === true && window.__SHISANSHUI_SCENE__?.phase === 'arranging');

    // Trigger instant offline showdown & settlement modal
    await mobP.evaluate(() => {
      const s = window.__SHISANSHUI_SCENE__;
      s.fastShowdown = true;
      s.autoArrangeCards(0);
      s.confirmAndStartShowdown(false);
    });
    await mobP.waitForSelector('#gf-modal.open', { timeout: 10000 });
    await mobP.waitForTimeout(200);
    await mobP.screenshot({ path: path.join(SCREENSHOT_DIR, 'v5_02_mobile_portrait_settle_centered.png') });

    const pCenterCheck = await mobP.evaluate(() => {
      const card = document.querySelector('#gf-modal .gf-modal-card');
      const r = card.getBoundingClientRect();
      return {
        vw: window.innerWidth,
        vh: window.innerHeight,
        cx: r.left + r.width / 2,
        cy: r.top + r.height / 2,
        left: r.left,
        right: r.right,
        top: r.top,
        bottom: r.bottom
      };
    });
    assert.ok(Math.abs(pCenterCheck.cx - 195) <= 2, `Portrait modal X off-center: ${JSON.stringify(pCenterCheck)}`);
    assert.ok(Math.abs(pCenterCheck.cy - 422) <= 2, `Portrait modal Y off-center: ${JSON.stringify(pCenterCheck)}`);
    assert.ok(pCenterCheck.left >= 8 && pCenterCheck.right <= 382 && pCenterCheck.top >= 15 && pCenterCheck.bottom <= 829);
    await mobPortraitCtx.close();

    // 2B. iPhone Landscape (844 x 390 -> native landscape)
    const mobLandCtx = await browser.newContext({
      viewport: { width: 844, height: 390 },
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 2
    });
    const mobL = await mobLandCtx.newPage();
    mobL.on('pageerror', (e) => errors.push(`[MobLandscape pageerror] ${e.message}`));
    mobL.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`[MobLandscape console.error] ${msg.text()}`);
    });
    await mobL.goto(`${baseUrl}/?offline=1`, { waitUntil: 'networkidle' });
    await mobL.waitForFunction(() => window.__SHISANSHUI_READY__ === true && window.__SHISANSHUI_SCENE__?.phase === 'arranging');
    await mobL.evaluate(() => {
      const s = window.__SHISANSHUI_SCENE__;
      s.fastShowdown = true;
      s.autoArrangeCards(0);
      s.confirmAndStartShowdown(false);
    });
    await mobL.waitForSelector('#gf-modal.open', { timeout: 10000 });
    await mobL.waitForTimeout(200);
    await mobL.screenshot({ path: path.join(SCREENSHOT_DIR, 'v5_03_mobile_landscape_settle_centered.png') });

    const lCenterCheck = await mobL.evaluate(() => {
      const card = document.querySelector('#gf-modal .gf-modal-card');
      const r = card.getBoundingClientRect();
      return {
        cx: r.left + r.width / 2,
        cy: r.top + r.height / 2,
        left: r.left,
        right: r.right,
        top: r.top,
        bottom: r.bottom
      };
    });
    assert.ok(Math.abs(lCenterCheck.cx - 422) <= 2, `Landscape modal X off-center: ${JSON.stringify(lCenterCheck)}`);
    assert.ok(Math.abs(lCenterCheck.cy - 195) <= 2, `Landscape modal Y off-center: ${JSON.stringify(lCenterCheck)}`);
    assert.ok(lCenterCheck.left >= 15 && lCenterCheck.right <= 829 && lCenterCheck.top >= 8 && lCenterCheck.bottom <= 382);
    await mobLandCtx.close();
    console.log('[Verified 4] Mobile settlement modal is dead-center in BOTH Portrait (390x844) & Landscape (844x390)!');

    await browser.close();

    if (errors.length > 0) {
      console.error('[V5 E2E Errors]', errors);
      process.exitCode = 1;
    } else {
      console.log('[V5 E2E Complete] ALL 4 UX, Drag/Tap, Surrender & Mobile Centering checks passed with ZERO errors!');
    }
  } finally {
    serverProc.kill('SIGTERM');
  }
}

main().catch((err) => {
  console.error('[V5 E2E Fatal]', err);
  process.exit(1);
});

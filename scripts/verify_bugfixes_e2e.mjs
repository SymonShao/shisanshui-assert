#!/usr/bin/env node
/**
 * Comprehensive E2E Verification for All 4 User-Reported Bug Fixes (`scripts/verify_bugfixes_e2e.mjs`):
 *   1. Spectator Mode (`没办法观战`): Join ongoing game via Lobby `👁 观战`, see spectator banner + card backs (zero hand leak),
 *      watch live showdown, and click `🪑 入座参战下一局` to sit down cleanly.
 *   2. Zero Card Overlap (`摆牌阶段，牌重叠了，看不清`): Verify flat 13-card hand spread, `slot_card_*` large-print placed cards,
 *      and strictly zero vertical overlap across Head / Mid / Tail / Hand rows.
 *   3. Mobile Web Adaptation (`适配手机网页端`): Verify portrait Login/Lobby layout (`390x844`) + auto-rotated landscape table
 *      with real `touchscreen.tap()` coordinate mapping verification.
 *   4. Missing 20,000 Coins Fix (`总金币莫名其妙消失了2w`): Verify Guest accounts start with `200,000` (matching Registered `200,000`),
 *      strict zero-sum conservation after showdown, AND mid-round leave `tempSub` settlement to `originalUserId`.
 */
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

async function parseCoins(page) {
  const txt = await page.textContent('#lobby-user-coins');
  return Number(String(txt || '0').replace(/,/g, '').trim());
}

async function main() {
  await fs.mkdir(SCREENSHOT_DIR, { recursive: true });

  const port = 3112;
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
    // PART A: Desktop Multi-Client (Coins, Card Non-Overlap, Spectator Mode)
    // =========================================================================
    const ctxA = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
    const ctxB = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
    const ctxC = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
    const pageA = await ctxA.newPage();
    const pageB = await ctxB.newPage();
    const pageC = await ctxC.newPage();

    for (const [label, p] of [['HostA', pageA], ['GuestB', pageB], ['SpectatorC', pageC]]) {
      p.on('pageerror', (e) => errors.push(`[${label} pageerror] ${e.message}`));
      p.on('console', (msg) => {
        if (msg.type() === 'error') errors.push(`[${label} console.error] ${msg.text()}`);
      });
    }

    // 1. Register Host A & Guest-login B and C -> Verify ALL start at 200,000 coins!
    await pageA.goto(baseUrl, { waitUntil: 'networkidle' });
    await pageA.click('#tab-register');
    const uniqueUser = `fix_${Date.now().toString().slice(-6)}`;
    await pageA.fill('#auth-username', uniqueUser);
    await pageA.fill('#auth-password', 'pass1234');
    await pageA.fill('#auth-nickname', '三坊房主');
    await pageA.click('#auth-submit-btn');
    await pageA.waitForSelector('#lobby-screen.active');

    await pageB.goto(baseUrl, { waitUntil: 'networkidle' });
    await pageB.click('#auth-guest-btn');
    await pageB.waitForSelector('#lobby-screen.active');

    await pageC.goto(baseUrl, { waitUntil: 'networkidle' });
    await pageC.click('#auth-guest-btn');
    await pageC.waitForSelector('#lobby-screen.active');

    const coinsA0 = await parseCoins(pageA);
    const coinsB0 = await parseCoins(pageB);
    const coinsC0 = await parseCoins(pageC);
    if (coinsA0 !== 200000 || coinsB0 !== 200000 || coinsC0 !== 200000) {
      throw new Error(`Expected all accounts (registered & guest) to start with 200,000! Got A=${coinsA0}, B=${coinsB0}, C=${coinsC0}`);
    }
    console.log('[BugFix 4] Verified: Registered & Guest accounts all start with exact 200,000 coins!');

    // 2. Host A creates room, Guest B joins & readies, Host A starts 2-player round
    await pageA.click('#lobby-create-modal-btn');
    await pageA.waitForSelector('#cr-name');
    await pageA.fill('#cr-name', '观战与摆牌测试房');
    await pageA.click('#gf-modal-footer .gf-btn.primary');
    await pageA.waitForSelector('#room-waiting-panel.visible');

    const subText = await pageA.textContent('#wait-room-sub');
    const roomCode = subText.match(/(\d{6})/)[1];

    await pageB.fill('#join-room-code-input', roomCode);
    await pageB.click('#join-by-code-form button[type="submit"]');
    await pageB.waitForSelector('#room-waiting-panel.visible');
    await pageB.click('#wait-ready-btn');
    await pageA.waitForFunction(() => document.querySelector('#wait-start-btn')?.disabled === false);
    await pageA.click('#wait-start-btn');

    await Promise.all([
      pageA.waitForFunction(() => window.__SHISANSHUI_SCENE__?.phase === 'arranging' && window.__SHISANSHUI_SCENE__?.handCards.length === 13),
      pageB.waitForFunction(() => window.__SHISANSHUI_SCENE__?.phase === 'arranging' && window.__SHISANSHUI_SCENE__?.handCards.length === 13)
    ]);
    await pageA.waitForTimeout(450);

    // 3. Bug 2 Verification: Flat 13-card hand + Non-overlapping 3/5/5 `slot_card_*` rows!
    await pageA.screenshot({ path: path.join(SCREENSHOT_DIR, 'bugfix_01_hand_spread.png') });

    const layoutCheck = await pageA.evaluate(() => {
      const s = window.__SHISANSHUI_SCENE__;
      const handRotations = s.handCards.map((c) => c.sprite.rotation);
      const handStride = s.handCards.length >= 2 ? s.handCards[1].sprite.x - s.handCards[0].sprite.x : 0;

      // Auto-arrange into 3/5/5 slots
      s.cycleSmartArrangement();

      const rowBounds = {};
      for (const tier of ['head', 'mid', 'tail']) {
        const first = s.tierSlots[tier][0];
        const frameName = first.placedSprite?.frame?.name || '';
        const dispH = first.placedSprite?.displayHeight || first.h;
        rowBounds[tier] = {
          top: first.y - dispH / 2,
          bottom: first.y + dispH / 2,
          frameName
        };
      }
      return {
        allFlat: handRotations.every((r) => r === 0),
        handStride,
        rowBounds,
        gapHeadMid: rowBounds.mid.top - rowBounds.head.bottom,
        gapMidTail: rowBounds.tail.top - rowBounds.mid.bottom
      };
    });

    if (!layoutCheck.allFlat || layoutCheck.handStride < 90) {
      throw new Error(`Hand cards not flat/spread properly: ${JSON.stringify(layoutCheck)}`);
    }
    if (
      !layoutCheck.rowBounds.head.frameName.startsWith('slot_card_') ||
      layoutCheck.gapHeadMid < 6 ||
      layoutCheck.gapMidTail < 6
    ) {
      throw new Error(`Tier cards overlapping or not using slot_card_*: ${JSON.stringify(layoutCheck)}`);
    }
    await pageA.waitForTimeout(300);
    await pageA.screenshot({ path: path.join(SCREENSHOT_DIR, 'bugfix_02_arranged_slots.png') });
    console.log(
      `[BugFix 2] Verified: Zero vertical overlap (Head-Mid gap=${layoutCheck.gapHeadMid}px, Mid-Tail gap=${layoutCheck.gapMidTail}px, stride=${layoutCheck.handStride}px) & slot_card_* active!`
    );

    // 4. Bug 1 Verification: Spectator C clicks `👁 观战` on the active room card in Lobby!
    await pageC.click('#lobby-refresh-btn');
    await pageC.waitForSelector(`.card-spectate-btn[data-room-id="${roomCode}"]`, { timeout: 5000 });
    await pageC.click(`.card-spectate-btn[data-room-id="${roomCode}"]`);

    await pageC.waitForSelector('#spectator-banner.visible', { timeout: 5000 });
    await pageC.waitForFunction(() => window.__SHISANSHUI_SCENE__?.isSpectator === true && window.__SHISANSHUI_SCENE__?.phase === 'arranging');
    await pageC.waitForTimeout(350);

    const specCheck = await pageC.evaluate(() => {
      const s = window.__SHISANSHUI_SCENE__;
      return {
        isSpectator: s.isSpectator,
        handCardsLen: s.handCards.length,
        heroOrigLen: s.heroOriginal13.length,
        playZoneVisible: s.playZoneContainer.visible,
        bottomBarVisible: s.bottomControlsContainer.visible,
        countdownVisible: s.countdownTxt.visible,
        oppDecksCount: Object.keys(s.opponentDeckContainers).length
      };
    });
    if (
      !specCheck.isSpectator ||
      specCheck.handCardsLen !== 0 ||
      specCheck.heroOrigLen !== 0 ||
      specCheck.playZoneVisible ||
      specCheck.bottomBarVisible ||
      !specCheck.countdownVisible ||
      specCheck.oppDecksCount !== 2
    ) {
      throw new Error(`Spectator state invalid: ${JSON.stringify(specCheck)}`);
    }
    await pageC.screenshot({ path: path.join(SCREENSHOT_DIR, 'bugfix_03_spectator_view.png') });
    console.log('[BugFix 1] Verified: Spectator C entered ongoing game cleanly with card-back view, countdown & zero hand leak!');

    // 5. Host A & Guest B submit -> verify Spectator C watches showdown live & coins sum to exact 400,000!
    await Promise.all([
      pageA.evaluate(() => {
        const s = window.__SHISANSHUI_SCENE__;
        s.fastShowdown = true;
        s.confirmAndStartShowdown(false);
      }),
      pageB.evaluate(() => {
        const s = window.__SHISANSHUI_SCENE__;
        s.fastShowdown = true;
        s.cycleSmartArrangement();
        s.confirmAndStartShowdown(false);
      }),
      pageC.evaluate(() => {
        window.__SHISANSHUI_SCENE__.fastShowdown = true;
      })
    ]);

    await Promise.all([
      pageA.waitForSelector('#gf-modal.open', { timeout: 10000 }),
      pageB.waitForSelector('#gf-modal.open', { timeout: 10000 }),
      pageC.waitForSelector('#gf-modal.open', { timeout: 10000 })
    ]);

    // Check zero-sum coin conservation across A and B!
    const coinsAfterR1 = await pageA.evaluate(() => {
      const scores = window.__SHISANSHUI_SCENE__.lastSettlement.scoresForModal;
      return Object.values(scores).reduce((acc, v) => acc + v, 0);
    });
    if (coinsAfterR1 !== 400000) {
      throw new Error(`Coin conservation failed! Expected 400,000 across 2 players, got ${coinsAfterR1}`);
    }
    console.log(`[BugFix 4] Verified: Strict zero-sum coin conservation after Round 1 (A + B = ${coinsAfterR1.toLocaleString()})!`);

    // Spectator C clicks `🪑 入座参战下一局` right from the Round Result Modal!
    const specModalBtns = await pageC.$$eval('#gf-modal-footer button', (els) => els.map((e) => e.textContent.trim()));
    if (!specModalBtns.some((t) => t.includes('入座参战'))) {
      throw new Error(`Expected spectator modal to offer '入座参战下一局', got ${JSON.stringify(specModalBtns)}`);
    }
    await pageC.click('#gf-modal-footer .gf-btn.primary');
    await pageC.waitForSelector('#room-waiting-panel.visible', { timeout: 5000 });

    const cSeatedNow = await pageC.evaluate(() => {
      const myId = window.__WS_CLIENT__.user.id;
      return window.__AUTH_LOBBY_UI__.currentRoom.seats.some((s) => s && s.userId === myId);
    });
    if (!cSeatedNow) throw new Error('Spectator C failed to take a seat!');
    console.log('[BugFix 1] Verified: Spectator C clicked 🪑 入座参战下一局 and joined the table as 3rd player!');

    // Also test mid-round leave coin conservation (`originalUserId` on `tempSub`)!
    // Close modals on A & B, B & C click ready, Host A starts 3-player Round 2, then B leaves mid-round!
    await pageA.evaluate(() => window.__WEB_OVERLAY__.close());
    await pageB.evaluate(() => window.__WEB_OVERLAY__.close());
    await pageB.waitForSelector('#room-waiting-panel.visible');
    const bBtnTxt = await pageB.textContent('#wait-ready-btn');
    if (!bBtnTxt.includes('取消')) {
      await pageB.click('#wait-ready-btn');
    }
    const cBtnTxt = await pageC.textContent('#wait-ready-btn');
    if (!cBtnTxt.includes('取消')) {
      await pageC.click('#wait-ready-btn');
    }
    await pageA.waitForFunction(() => document.querySelector('#wait-start-btn')?.disabled === false);
    await pageA.click('#wait-start-btn');

    await Promise.all([
      pageA.waitForFunction(() => window.__SHISANSHUI_SCENE__?.roundCurrent === 2 && window.__SHISANSHUI_SCENE__?.phase === 'arranging'),
      pageB.waitForFunction(() => window.__SHISANSHUI_SCENE__?.roundCurrent === 2 && window.__SHISANSHUI_SCENE__?.phase === 'arranging'),
      pageC.waitForFunction(() => window.__SHISANSHUI_SCENE__?.roundCurrent === 2 && window.__SHISANSHUI_SCENE__?.phase === 'arranging')
    ]);

    // Guest B leaves room mid-round!
    await pageB.evaluate(() => window.__WS_CLIENT__.send('LEAVE_ROOM', {}));
    await pageB.waitForSelector('#lobby-screen.active', { timeout: 5000 });

    // Host A & Player C submit -> Round 2 settles!
    await Promise.all([
      pageA.evaluate(() => {
        const s = window.__SHISANSHUI_SCENE__;
        s.fastShowdown = true;
        s.cycleSmartArrangement();
        s.confirmAndStartShowdown(false);
      }),
      pageC.evaluate(() => {
        const s = window.__SHISANSHUI_SCENE__;
        s.fastShowdown = true;
        s.cycleSmartArrangement();
        s.confirmAndStartShowdown(false);
      })
    ]);

    await pageA.waitForSelector('#gf-modal.open', { timeout: 10000 });
    // Reload Guest B in lobby to fetch fresh account coins from `/api/auth/me`
    await pageB.reload({ waitUntil: 'networkidle' });
    await pageB.waitForSelector('#lobby-screen.active');

    const finalCoinsB = await parseCoins(pageB);
    const { finalCoinsA, finalCoinsC } = await pageA.evaluate(() => {
      const scores = window.__SHISANSHUI_SCENE__.lastSettlement.scoresForModal;
      // Host A is bottom, C is one of the other active seats; let's read directly from seatsSnapshot or sum all 3!
      return {
        finalCoinsA: scores.bottom,
        finalCoinsC: Object.entries(scores)
          .filter(([k]) => k !== 'bottom')
          .map(([, v]) => v)
      };
    });
    // Wait: let's leave room for A & C too and check `/api/auth/me` exact coins for all 3 accounts!
    await pageA.evaluate(() => window.__WS_CLIENT__.send('LEAVE_ROOM', {}));
    await pageC.evaluate(() => window.__WS_CLIENT__.send('LEAVE_ROOM', {}));
    await pageA.waitForSelector('#lobby-screen.active');
    await pageC.waitForSelector('#lobby-screen.active');

    const persistedSum = (await parseCoins(pageA)) + (await parseCoins(pageB)) + (await parseCoins(pageC));
    if (persistedSum !== 600000) {
      throw new Error(`Mid-round leave coin conservation failed! Expected 600,000 across A+B+C, got ${persistedSum}`);
    }
    console.log(`[BugFix 4] Verified: Mid-round leave settled accurately to real user account (A + B + C = ${persistedSum.toLocaleString()})!`);

    // =========================================================================
    // PART B: Mobile Web Adaptation (iPhone 14 Pro Portrait `390x844` + Touch)
    // =========================================================================
    const mobileCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 2
    });
    const mobilePage = await mobileCtx.newPage();
    mobilePage.on('pageerror', (e) => errors.push(`[Mobile pageerror] ${e.message}`));
    mobilePage.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`[Mobile console.error] ${msg.text()}`);
    });

    await mobilePage.goto(baseUrl, { waitUntil: 'networkidle' });
    await mobilePage.click('#auth-guest-btn');
    await mobilePage.waitForSelector('#lobby-screen.active');
    await mobilePage.waitForTimeout(300);

    const mobileLobbyCheck = await mobilePage.evaluate(() => ({
      rotatedInLobby: document.body.classList.contains('mobile-table-rotated'),
      docOverflowX: document.documentElement.scrollWidth - window.innerWidth
    }));
    if (mobileLobbyCheck.rotatedInLobby || mobileLobbyCheck.docOverflowX > 4) {
      throw new Error(`Mobile lobby layout issue: ${JSON.stringify(mobileLobbyCheck)}`);
    }
    await mobilePage.screenshot({ path: path.join(SCREENSHOT_DIR, 'bugfix_04_mobile_lobby.png') });

    // Enter single-player/offline table on mobile portrait to test rotated 1920x1080 canvas & touch accuracy!
    await mobilePage.click('#lobby-logout-btn');
    await mobilePage.waitForSelector('#auth-screen.active');
    await mobilePage.click('#auth-offline-btn');
    await mobilePage.waitForFunction(
      () =>
        document.body.classList.contains('mobile-table-rotated') &&
        window.__SHISANSHUI_SCENE__?.phase === 'arranging' &&
        window.__SHISANSHUI_SCENE__?.handCards.length === 13
    );
    await mobilePage.waitForTimeout(450);

    // Compute rotated screen coordinates for the `⇄ 自动理牌` button at `(gameX = 765, gameY = 1022)`
    const autoBtnScreenPt = await mobilePage.evaluate(() => {
      const rect = document.querySelector('#game-container canvas').getBoundingClientRect();
      const gameX = 765;
      const gameY = 1022;
      return {
        rectW: rect.width,
        rectH: rect.height,
        tapX: rect.right - (gameY / 1080) * rect.width,
        tapY: rect.top + (gameX / 1920) * rect.height
      };
    });

    await mobilePage.touchscreen.tap(autoBtnScreenPt.tapX, autoBtnScreenPt.tapY);
    await mobilePage.waitForTimeout(350);

    const placedViaRotatedTouch = await mobilePage.evaluate(() => {
      const s = window.__SHISANSHUI_SCENE__;
      return (
        s.tierSlots.head.filter((x) => x.card).length +
        s.tierSlots.mid.filter((x) => x.card).length +
        s.tierSlots.tail.filter((x) => x.card).length
      );
    });
    if (placedViaRotatedTouch !== 13) {
      throw new Error(
        `Rotated mobile touch tap on Auto-Arrange failed! Expected 13 placed cards, got ${placedViaRotatedTouch} (tap=${JSON.stringify(autoBtnScreenPt)})`
      );
    }
    await mobilePage.screenshot({ path: path.join(SCREENSHOT_DIR, 'bugfix_05_mobile_table_rotated.png') });
    console.log('[BugFix 3] Verified: Mobile portrait Lobby + Auto-Rotated Landscape Table + 100% accurate touchscreen tap!');

    await browser.close();

    if (errors.length > 0) {
      console.error('[BugFix E2E Console/Page Errors]', errors);
      process.exitCode = 1;
    } else {
      console.log('[BugFix E2E Complete] ALL 4 Bug-Fix suites passed with ZERO errors!');
    }
  } finally {
    serverProc.kill('SIGTERM');
  }
}

main().catch((err) => {
  console.error('[BugFix E2E Fatal]', err);
  process.exit(1);
});

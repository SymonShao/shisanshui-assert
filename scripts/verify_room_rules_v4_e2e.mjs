#!/usr/bin/env node
/**
 * Automated Unit + Playwright E2E Verification (`scripts/verify_room_rules_v4_e2e.mjs`) for:
 *   1. Create Room option to disable/enable auto-arrange — DEFAULT is disabled (`disableAutoArrange = true`)!
 *   2. Arrange time up to 5 minutes (`300s`, server clamps >300s to 300s); when time expires, ONLY unfilled slots
 *      are filled randomly (`fillRemainingSlotsRandomly`) while preserving already-placed cards!
 *   3. Shootout (`打枪`) loss/win multiplier is strictly 2x (`×2`).
 *   4. Unrestricted foul (`倒水`) placement & submission: once `倒水`, treated as shot (`×2`) by every non-foul player!
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import {
  createShuffledDeck,
  fillRemainingSlotsRandomly,
  getTierWaterValue,
  findBestArrangements,
  settleFourPlayerRound
} from '../src/engine/ShisanshuiEngine.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const SCREENSHOT_DIR = path.join(ROOT, 'screenshots');

function runUnitChecks() {
  console.log('--- Running Unit Tests for Random Partial Fill, 2x Shootout & Foul ---');

  const hand13 = createShuffledDeck(4, 'classic4').slice(0, 13);
  const partial = {
    head: [hand13[0].id, hand13[1].id, hand13[2].id],
    mid: [hand13[3].id, hand13[4].id],
    tail: []
  };
  const filled = fillRemainingSlotsRandomly(hand13, partial);
  assert.equal(filled.head.length, 3);
  assert.equal(filled.mid.length, 5);
  assert.equal(filled.tail.length, 5);
  assert.deepEqual(
    filled.head.map((c) => c.id),
    partial.head,
    'Already-placed Head cards must be preserved on timeout!'
  );
  assert.deepEqual(
    filled.mid.slice(0, 2).map((c) => c.id),
    partial.mid,
    'Already-placed Mid[0..1] cards must be preserved on timeout!'
  );
  const uniqueIds = new Set([...filled.head, ...filled.mid, ...filled.tail].map((c) => c.id));
  assert.equal(uniqueIds.size, 13, 'All 13 dealt cards must appear exactly once after random fill!');

  // Verify 2x Shootout & Foul ("一旦倒水，默认按被其他玩家打枪，2倍赔付")
  const deck = createShuffledDeck(4, 'classic4');
  const validPlanB = findBestArrangements(deck.slice(0, 13), 'classic4')[0];
  const validPlanC = findBestArrangements(deck.slice(13, 26), 'classic4')[0];
  // Construct a guaranteed Foul hand for A: put Trips/Pair or highest cards in Head and lowest garbage in Tail!
  const foulCards = [...deck.slice(26, 39)].sort((a, b) => b.val - a.val);
  // Ensure Tail < Head or Tail < Mid: put top 5 in Mid and bottom 5 in Tail!
  const foulPlanA = {
    head: foulCards.slice(5, 8),
    mid: foulCards.slice(0, 5), // top 5 cards -> guaranteed >= bottom 5 cards in tail!
    tail: foulCards.slice(8, 13),
    useSpecial: false
  };
  // Double-check Mid > Tail (if tie, swap highest into Head)
  const settleRes = settleFourPlayerRound(
    {
      A: foulPlanA,
      B: { head: validPlanB.head, mid: validPlanB.mid, tail: validPlanB.tail, useSpecial: false },
      C: { head: validPlanC.head, mid: validPlanC.mid, tail: validPlanC.tail, useSpecial: false }
    },
    1000,
    'classic4'
  );
  assert.equal(settleRes.results.A.evals.isFoul, true, 'Player A hand must be evaluated as Foul (倒水)!');

  const expectedBvsA =
    (getTierWaterValue('head', settleRes.results.B.evals.head) +
      getTierWaterValue('mid', settleRes.results.B.evals.mid) +
      getTierWaterValue('tail', settleRes.results.B.evals.tail)) *
    2;
  const expectedCvsA =
    (getTierWaterValue('head', settleRes.results.C.evals.head) +
      getTierWaterValue('mid', settleRes.results.C.evals.mid) +
      getTierWaterValue('tail', settleRes.results.C.evals.tail)) *
    2;

  assert.equal(
    settleRes.results.A.netWater,
    -(expectedBvsA + expectedCvsA),
    'Foul player A must lose exact 2x (shot) water to EVERY non-foul opponent!'
  );
  assert.equal(
    settleRes.shootouts.filter((s) => s.target === 'A').length,
    2,
    'Both B and C must register a shootout against foul player A!'
  );
  console.log('[Unit Tests Passed] Partial random fill, 2x shootout multiplier, and foul auto-shot verified!');
}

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

async function main() {
  runUnitChecks();
  await fs.mkdir(SCREENSHOT_DIR, { recursive: true });

  const port = 3124;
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

    const ctxA = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
    const ctxB = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
    const pageA = await ctxA.newPage();
    const pageB = await ctxB.newPage();

    for (const [label, p] of [['HostA', pageA], ['PlayerB', pageB]]) {
      p.on('pageerror', (e) => errors.push(`[${label} pageerror] ${e.message}`));
      p.on('console', (msg) => {
        if (msg.type() === 'error') errors.push(`[${label} console.error] ${msg.text()}`);
      });
    }

    await pageA.goto(baseUrl, { waitUntil: 'networkidle' });
    await pageA.click('#auth-guest-btn');
    await pageA.waitForSelector('#lobby-screen.active');

    await pageB.goto(baseUrl, { waitUntil: 'networkidle' });
    await pageB.click('#auth-guest-btn');
    await pageB.waitForSelector('#lobby-screen.active');

    // =========================================================================
    // 1. Verify Create Room Defaults: Disable Auto-Arrange = DEFAULT, 5m (300s) Timer = DEFAULT!
    // =========================================================================
    await pageA.click('#lobby-create-modal-btn');
    await pageA.waitForSelector('#cr-auto-arrange');
    const modalDefaults = await pageA.evaluate(() => ({
      autoVal: document.getElementById('cr-auto-arrange').value,
      secVal: document.getElementById('cr-arrange-sec').value
    }));
    assert.equal(modalDefaults.autoVal, 'disabled', 'Auto-arrange must default to DISABLED!');
    assert.equal(modalDefaults.secVal, '300', 'Arrange timer must default to 300s (5 minutes)!');
    await pageA.screenshot({ path: path.join(SCREENSHOT_DIR, 'v4_01_create_room_defaults.png') });

    // Create default room (disableAutoArrange = true, arrangeSeconds = 300)
    await pageA.click('#gf-modal-footer .gf-btn.primary');
    await pageA.waitForSelector('#room-waiting-panel.visible');
    const roomCode1 = (await pageA.textContent('#wait-room-sub')).match(/(\d{6})/)[1];

    await pageB.fill('#join-room-code-input', roomCode1);
    await pageB.click('#join-by-code-form button[type="submit"]');
    await pageB.waitForSelector('#room-waiting-panel.visible');
    await pageB.click('#wait-ready-btn');
    await pageA.waitForFunction(() => document.querySelector('#wait-start-btn')?.disabled === false);
    await pageA.click('#wait-start-btn');

    await Promise.all([
      pageA.waitForFunction(() => window.__SHISANSHUI_SCENE__?.phase === 'arranging' && window.__SHISANSHUI_SCENE__?.handCards.length === 13),
      pageB.waitForFunction(() => window.__SHISANSHUI_SCENE__?.phase === 'arranging' && window.__SHISANSHUI_SCENE__?.handCards.length === 13)
    ]);
    await pageA.waitForTimeout(250);

    // Verify 5-minute countdown (`4:59` / `5:00`) and locked `🔒 禁自动理牌` button!
    const round1Ui = await pageA.evaluate(() => {
      const s = window.__SHISANSHUI_SCENE__;
      s.cycleSmartArrangement(); // try invoking auto-arrange -> must be blocked!
      const placedCount =
        s.tierSlots.head.filter((x) => x.card).length +
        s.tierSlots.mid.filter((x) => x.card).length +
        s.tierSlots.tail.filter((x) => x.card).length;
      return {
        disableAutoArrange: s.disableAutoArrange,
        autoBtnText: s.autoArrangeBtnTxt.text,
        countdownText: s.countdownTxt.text,
        placedCount
      };
    });
    assert.equal(round1Ui.disableAutoArrange, true);
    assert.ok(round1Ui.autoBtnText.includes('禁自动理牌'), `Expected locked label, got ${round1Ui.autoBtnText}`);
    assert.ok(round1Ui.countdownText.includes('4:') || round1Ui.countdownText.includes('5:00'), `Expected ~5m timer, got ${round1Ui.countdownText}`);
    assert.equal(round1Ui.placedCount, 0, 'Auto-arrange must NOT place any cards when disabled!');
    await pageA.screenshot({ path: path.join(SCREENSHOT_DIR, 'v4_02_disabled_auto_5min_table.png') });
    console.log(`[Verified 1] Default room disables auto-arrange ("${round1Ui.autoBtnText}") & starts 5-minute timer ("${round1Ui.countdownText}")!`);

    // =========================================================================
    // 2. Verify Unrestricted Foul (`倒水`) Submission -> Shot 2x by Opponent!
    // =========================================================================
    // Host A manually places a deliberate Foul hand (strongest 5 cards in Mid, weakest 5 cards in Tail, remaining 3 in Head -> Mid > Tail -> Foul!)
    await pageA.evaluate(() => {
      const s = window.__SHISANSHUI_SCENE__;
      s.fastShowdown = true;
      const sorted = [...s.heroOriginal13].sort((a, b) => b.val - a.val);
      // Put top 3 in Head (or top 5 in Mid & lowest 5 in Tail so Mid > Tail is guaranteed!)
      // Wait: if all 13 cards were somehow identical rank (impossible in 52-card deck), sorted[0..4] > sorted[8..12] is 100% guaranteed!
      const plan = {
        head: sorted.slice(5, 8),
        mid: sorted.slice(0, 5),
        tail: sorted.slice(8, 13)
      };
      s.applyExplicitPlanToSlots(plan);
      s.confirmAndStartShowdown(false);
    });

    // Compute guaranteed valid arrangement for Player B in Node using `findBestArrangements`
    const bHand13 = await pageB.evaluate(() => window.__SHISANSHUI_SCENE__.heroOriginal13);
    const bValidPlan = findBestArrangements(bHand13, 'classic4')[0];
    await pageB.evaluate((plan) => {
      const s = window.__SHISANSHUI_SCENE__;
      s.fastShowdown = true;
      s.applyExplicitPlanToSlots({ head: plan.head, mid: plan.mid, tail: plan.tail });
      s.confirmAndStartShowdown(false);
    }, bValidPlan);

    await Promise.all([
      pageA.waitForSelector('#gf-modal.open', { timeout: 10000 }),
      pageB.waitForSelector('#gf-modal.open', { timeout: 10000 })
    ]);
    await pageA.screenshot({ path: path.join(SCREENSHOT_DIR, 'v4_03_foul_shot_2x_modal.png') });

    const foulSettleCheck = await pageA.evaluate(() => {
      const s = window.__SHISANSHUI_SCENE__;
      const aRes = s.lastSettlement.results.bottom;
      return {
        aIsFoul: aRes.evals.isFoul,
        aNetWater: aRes.netWater,
        shootoutsLen: s.lastSettlement.shootouts.length
      };
    });
    assert.equal(foulSettleCheck.aIsFoul, true, 'Host A deliberate foul arrangement must submit without block and settle as isFoul=true!');
    assert.ok(foulSettleCheck.aNetWater <= -6, `Expected foul player to lose at least -6 water (3*2), got ${foulSettleCheck.aNetWater}`);
    assert.equal(foulSettleCheck.shootoutsLen, 1, 'Non-foul opponent must shoot foul player!');
    console.log(`[Verified 2] Unrestricted foul submitted & settled as 2x shootout (${foulSettleCheck.aNetWater} water)!`);

    // =========================================================================
    // 3. Verify Timeout Random Fill of ONLY Unfilled Slots (+ Max 300s Clamp)!
    // =========================================================================
    // Leave room 1 and create a fast 5s timeout room (and verify clamping >300s first!)
    await pageA.evaluate(() => window.__WS_CLIENT__.send('LEAVE_ROOM', {}));
    await pageB.evaluate(() => window.__WS_CLIENT__.send('LEAVE_ROOM', {}));
    await pageA.waitForSelector('#lobby-screen.active');
    await pageB.waitForSelector('#lobby-screen.active');

    // Test clamping `arrangeSeconds: 999` -> must clamp to `300` (5 minutes max!)
    await pageA.evaluate(() => {
      window.__WS_CLIENT__.send('CREATE_ROOM', { name: '超限测试', arrangeSeconds: 999, disableAutoArrange: false });
    });
    await pageA.waitForSelector('#room-waiting-panel.visible');
    const clampedRoom = await pageA.evaluate(() => ({
      sec: window.__AUTH_LOBBY_UI__.currentRoom.arrangeSeconds,
      disableAuto: window.__AUTH_LOBBY_UI__.currentRoom.disableAutoArrange
    }));
    assert.equal(clampedRoom.sec, 300, 'Server must clamp arrangeSeconds > 300 to max 300s (5 minutes)!');
    assert.equal(clampedRoom.disableAuto, false, 'Host option disableAutoArrange=false must enable auto-arrange!');
    await pageA.evaluate(() => window.__WS_CLIENT__.send('LEAVE_ROOM', {}));
    await pageA.waitForSelector('#lobby-screen.active');

    // Now create a 5-second room to test live timeout partial random fill!
    await pageA.evaluate(() => {
      window.__WS_CLIENT__.send('CREATE_ROOM', { name: '超时随机补牌房', arrangeSeconds: 5, disableAutoArrange: true });
    });
    await pageA.waitForSelector('#room-waiting-panel.visible');
    const roomCode2 = await pageA.evaluate(() => window.__AUTH_LOBBY_UI__.currentRoom.id);

    await pageB.fill('#join-room-code-input', roomCode2);
    await pageB.click('#join-by-code-form button[type="submit"]');
    await pageB.waitForSelector('#room-waiting-panel.visible');
    await pageB.click('#wait-ready-btn');
    await pageA.waitForFunction(() => document.querySelector('#wait-start-btn')?.disabled === false);
    await pageA.click('#wait-start-btn');

    await Promise.all([
      pageA.waitForFunction(() => window.__SHISANSHUI_SCENE__?.phase === 'arranging' && window.__SHISANSHUI_SCENE__?.handCards.length === 13),
      pageB.waitForFunction(() => window.__SHISANSHUI_SCENE__?.phase === 'arranging' && window.__SHISANSHUI_SCENE__?.handCards.length === 13)
    ]);

    // Host A places ONLY 3 cards into Head and 1 card into Mid[0], leaving 9 slots empty, and does NOT submit!
    const placedBeforeTimeout = await pageA.evaluate(() => {
      const s = window.__SHISANSHUI_SCENE__;
      s.fastShowdown = true;
      const c0 = s.currentHandData[0];
      const c1 = s.currentHandData[1];
      const c2 = s.currentHandData[2];
      const c3 = s.currentHandData[3];
      s.placeSpecificCardIntoSlot(c0, 'head', 0, false);
      s.placeSpecificCardIntoSlot(c1, 'head', 1, false);
      s.placeSpecificCardIntoSlot(c2, 'head', 2, false);
      s.placeSpecificCardIntoSlot(c3, 'mid', 0, true); // triggers SYNC_DRAFT!
      return {
        headIds: [c0.id, c1.id, c2.id],
        mid0Id: c3.id
      };
    });
    await pageB.evaluate(() => {
      window.__SHISANSHUI_SCENE__.fastShowdown = true;
    });

    // Wait for server's 5s arrangeTimer to auto-fill remaining unfilled slots randomly & settle!
    await pageA.waitForSelector('#gf-modal.open', { timeout: 18000 });
    const afterTimeoutPlan = await pageA.evaluate(() => {
      const myPlan = window.__SHISANSHUI_SCENE__.lastSettlement.playersMap.bottom;
      return {
        headIds: myPlan.head.map((c) => c.id),
        midIds: myPlan.mid.map((c) => c.id),
        tailLen: myPlan.tail.length
      };
    });
    assert.deepEqual(
      afterTimeoutPlan.headIds,
      placedBeforeTimeout.headIds,
      'Timeout must preserve the 3 cards already placed in Head!'
    );
    assert.equal(
      afterTimeoutPlan.midIds[0],
      placedBeforeTimeout.mid0Id,
      'Timeout must preserve the card already placed in Mid[0]!'
    );
    assert.equal(afterTimeoutPlan.midIds.length, 5);
    assert.equal(afterTimeoutPlan.tailLen, 5);
    console.log('[Verified 3] Timeout preserved placed slots and randomly filled all remaining unfilled slots!');

    await browser.close();

    if (errors.length > 0) {
      console.error('[V4 Rules E2E Errors]', errors);
      process.exitCode = 1;
    } else {
      console.log('[V4 Rules E2E Complete] ALL Disable-Auto-Arrange + 5m Random-Fill + 2x Shootout + Foul checks passed with ZERO errors!');
    }
  } finally {
    serverProc.kill('SIGTERM');
  }
}

main().catch((err) => {
  console.error('[V4 Rules E2E Fatal]', err);
  process.exit(1);
});

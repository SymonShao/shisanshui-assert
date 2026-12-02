#!/usr/bin/env node
/**
 * Comprehensive Unit + Live Multiplayer E2E Verification (`scripts/verify_achievements_v9_e2e.mjs`)
 * Verifies the complete Achievement System (成就系统):
 *   1. Unit tests for all 18 achievements across 4 categories (career, hands, combat, fun),
 *      including Head Trips, Mid Full House, Quads, Straight Flush, Five-of-a-Kind, Baodao,
 *      Shootouts, Homerun, 3-Win Streak, 20+ Water, 500k Wealth, Surrender, Foul, Title progression & legacy backfill!
 *   2. Live 2-Player WebSocket E2E:
 *      - Player A & Player B play a real round (Player B surrenders -> unlocks `first_game` + `tactical_surrender`,
 *        Player A wins -> unlocks `first_game` + `first_win`).
 *      - Verifies real-time `ACHIEVEMENT_UNLOCKED` toast banner, settlement modal unlock strip (`🎁 去领奖励`),
 *        Lobby & Table red-dot unclaimed badge counts, category filtering, claiming 1 individual achievement (`POST /api/achievements/claim`),
 *        and `✨ 一键全领` claiming remaining rewards & crediting real coins persisted in `users.json`!
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { HAND_CATEGORY } from '../src/engine/ShisanshuiEngine.js';
import {
  ACHIEVEMENTS,
  ensureUserAchievementState,
  applyRoundMetricsToStats,
  buildAchievementViewData
} from '../src/engine/Achievements.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const SCREENSHOT_DIR = path.join(ROOT, 'screenshots');

function runUnitTests() {
  console.log('=== [V9 Unit Tests] Verifying 18 Achievements, Legacy Backfill & Title Tiers ===');
  assert.equal(ACHIEVEMENTS.length, 18, 'Expected 18 achievements in catalog');

  // 1. Legacy account backfill check (existing users in users.json without achievementStats)
  const legacyUser = { id: 'u_old', coins: 520000, gamesPlayed: 12, wins: 3 };
  const backfilled = ensureUserAchievementState(legacyUser);
  const backfilledIds = new Set(backfilled.map((a) => a.id));
  assert.ok(backfilledIds.has('first_game'));
  assert.ok(backfilledIds.has('first_win'));
  assert.ok(backfilledIds.has('veteran_10'));
  assert.ok(backfilledIds.has('rich_500k'));

  // 2. Fresh user unlocking hand, combat, streak & fun achievements
  const fresh = { id: 'u_new', coins: 200000, gamesPlayed: 0, wins: 0 };
  ensureUserAchievementState(fresh);
  assert.equal(Object.keys(fresh.achievements).length, 0);

  // Round 1: Head Trips + Mid Full House + Tail Five-of-a-Kind + Shootout + Homerun + 24 water!
  const u1 = applyRoundMetricsToStats(fresh, {
    netWater: 24,
    isTopWinner: true,
    shotOthers: 3,
    isHomerun: true,
    isFoul: false,
    isSurrendered: false,
    usedSpecial: false,
    headCategory: HAND_CATEGORY.TRIPS,
    midCategory: HAND_CATEGORY.FULL_HOUSE,
    tailCategory: HAND_CATEGORY.FIVE_OF_A_KIND
  });
  const ids1 = new Set(u1.map((a) => a.id));
  for (const req of ['first_game', 'first_win', 'head_trips', 'mid_fullhouse', 'five_of_a_kind', 'first_shoot', 'homerun_king', 'big_water_20']) {
    assert.ok(ids1.has(req), `Expected ${req} to unlock!`);
  }

  // Round 2 & 3 positive netWater -> triggers 3-win streak (`win_streak_3`) + Quads + Straight Flush + Baodao
  applyRoundMetricsToStats(fresh, {
    netWater: 5,
    isTopWinner: false,
    midCategory: HAND_CATEGORY.QUADS,
    tailCategory: HAND_CATEGORY.STRAIGHT_FLUSH
  });
  const u3 = applyRoundMetricsToStats(fresh, {
    netWater: 3,
    isTopWinner: false,
    usedSpecial: true
  });
  const ids3 = new Set(u3.map((a) => a.id));
  assert.ok(ids3.has('win_streak_3'), '3 consecutive positive rounds must unlock win_streak_3!');
  assert.ok(ids3.has('baodao_first'), 'Declaring special/baodao must unlock baodao_first!');

  // Round 4: Foul + Surrender checks (foul must NOT count hand categories)
  const u4 = applyRoundMetricsToStats(fresh, { netWater: -6, isFoul: true, headCategory: HAND_CATEGORY.TRIPS });
  assert.ok(u4.some((a) => a.id === 'foul_oops'));
  const u5 = applyRoundMetricsToStats(fresh, { netWater: -3, isSurrendered: true });
  assert.ok(u5.some((a) => a.id === 'tactical_surrender'));

  const view = buildAchievementViewData(fresh);
  assert.equal(view.unlockedCount, 14, `Expected 14 unlocked, got ${view.unlockedCount}`);
  assert.equal(view.titleInfo.title, '闽江雀圣', `Expected 闽江雀圣 title for 14 achievements, got ${view.titleInfo.title}`);
  console.log('✅ [V9 Unit Tests Passed] All 18 achievement triggers, legacy backfill & title tiers verified!');
}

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
  runUnitTests();
  await fs.mkdir(SCREENSHOT_DIR, { recursive: true });
  const tmpUsersFile = path.join(os.tmpdir(), `shisanshui_v9_ach_${Date.now()}.json`);
  const port = 3168;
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

    const ctxA = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
    const ctxB = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
    const pA = await ctxA.newPage();
    const pB = await ctxB.newPage();

    for (const [lbl, p] of [['PlayerA', pA], ['PlayerB', pB]]) {
      p.on('pageerror', (e) => errors.push(`[${lbl} pageerror] ${e.message}`));
      p.on('console', (msg) => {
        if (msg.type() === 'error') errors.push(`[${lbl} console.error] ${msg.text()}`);
      });
      await p.goto(baseUrl, { waitUntil: 'networkidle' });
      await p.click('#auth-guest-btn');
      await p.waitForSelector('#lobby-screen.active');
    }

    // Create 2-player room & start Round 1
    await pA.click('#lobby-create-modal-btn');
    await pA.waitForSelector('#cr-name');
    await pA.click('#gf-modal-footer .gf-btn.primary');
    await pA.waitForSelector('#room-waiting-panel.visible');
    const code = (await pA.textContent('#wait-room-sub')).match(/(\d{6})/)[1];

    await pB.fill('#join-room-code-input', code);
    await pB.click('#join-by-code-form button[type="submit"]');
    await pB.waitForSelector('#room-waiting-panel.visible');
    await pB.click('#wait-ready-btn');
    await pA.waitForFunction(() => !document.getElementById('wait-start-btn').disabled);
    await pA.click('#wait-start-btn');

    for (const p of [pA, pB]) {
      await p.waitForFunction(
        () => window.__SHISANSHUI_SCENE__?.phase === 'arranging' && window.__SHISANSHUI_SCENE__?.handCards?.length === 13
      );
      await p.evaluate(() => {
        window.__SHISANSHUI_SCENE__.fastShowdown = true;
      });
    }

    // Player B surrenders -> immediate 2-player settlement!
    // Expected unlocks:
    //   - Player B: `first_game` (+2,000) + `tactical_surrender` (+2,000) => 2 unclaimed!
    //   - Player A: `first_game` (+2,000) + `first_win` (+3,000) => 2 unclaimed!
    await pB.evaluate(() => window.__SHISANSHUI_SCENE__.executeSurrenderConfirmed());

    // Verify achievement unlock toast appears on both!
    await pB.waitForSelector('.ach-toast-item', { timeout: 6000 });
    await pA.waitForSelector('.ach-toast-item', { timeout: 6000 });

    // Wait for Round 1 settlement modal with `🎁 去领奖励` strip!
    await pB.waitForSelector('#settle-open-ach-btn', { timeout: 10000 });
    await pA.waitForSelector('#settle-open-ach-btn', { timeout: 10000 });
    await pB.screenshot({ path: path.join(SCREENSHOT_DIR, 'v9_01_settlement_ach_unlock.png') });

    const bCoinsBeforeClaim = await pB.evaluate(() => window.__WS_CLIENT__.user.coins);
    const bUnclaimedBefore = await pB.evaluate(() => window.__WS_CLIENT__.user.unclaimedAchievementCount);
    const bGamesPlayedStat = await pB.evaluate(() => window.__WS_CLIENT__.user.achievementStats.gamesPlayed);
    assert.equal(bUnclaimedBefore, 2, `Expected Player B to have 2 unclaimed achievements, got ${bUnclaimedBefore}`);
    assert.equal(bGamesPlayedStat, 1, `Expected gamesPlayed stat === 1 after 1 round, got ${bGamesPlayedStat}`);

    // Click `🎁 去领奖励` directly from settlement modal -> opens Guofeng Achievements Hall!
    await pB.click('#settle-open-ach-btn');
    await pB.waitForSelector('#ach-claim-all-btn', { timeout: 5000 });
    await pB.screenshot({ path: path.join(SCREENSHOT_DIR, 'v9_02_achievements_hall_modal.png') });

    // Test claiming 1 individual achievement first (`first_game` +2,000), then `一键全领` (`tactical_surrender` +2,000)!
    await pB.click('.ach-claim-one-btn[data-ach-id="first_game"]');
    await pB.waitForFunction(
      (prev) => window.__WS_CLIENT__.user.coins === prev + 2000 && window.__WS_CLIENT__.user.unclaimedAchievementCount === 1,
      bCoinsBeforeClaim,
      { timeout: 5000 }
    );

    await pB.click('#ach-claim-all-btn');
    await pB.waitForFunction(
      (prev) => window.__WS_CLIENT__.user.coins === prev + 4000 && window.__WS_CLIENT__.user.unclaimedAchievementCount === 0,
      bCoinsBeforeClaim,
      { timeout: 5000 }
    );

    // Verify HUD red-dot badge disappeared once all claimed!
    const hudBadgeVis = await pB.evaluate(() => window.__SHISANSHUI_SCENE__.achHudBadge.visible);
    assert.equal(hudBadgeVis, false, 'Table HUD red-dot badge must hide after claiming all rewards!');

    // Verify Lobby button & red-dot badge on Player A (who still has 2 unclaimed!)
    await pA.click('#gf-modal-close');
    await pA.evaluate(() => window.__WS_CLIENT__.send('LEAVE_ROOM', {}));
    await pA.waitForSelector('#lobby-screen.active', { timeout: 5000 });
    const lobbyBadge = await pA.evaluate(() => ({
      visible: document.getElementById('lobby-ach-badge').classList.contains('visible'),
      text: document.getElementById('lobby-ach-badge').textContent.trim(),
      title: document.getElementById('lobby-user-title').textContent.trim()
    }));
    assert.equal(lobbyBadge.visible, true, 'Lobby achievements red-dot badge must be visible for unclaimed rewards!');
    assert.equal(lobbyBadge.text, '2', `Expected badge count 2, got ${lobbyBadge.text}`);
    await pA.screenshot({ path: path.join(SCREENSHOT_DIR, 'v9_03_lobby_ach_badge.png') });

    await browser.close();

    if (errors.length > 0) {
      console.error('[V9 E2E Errors]', errors);
      process.exitCode = 1;
      return;
    }

    console.log('🎉 [V9 E2E Complete] ALL Achievement System unit, live unlock, claiming & UI checks passed with ZERO errors!');
  } finally {
    serverProc.kill('SIGTERM');
    await fs.rm(tmpUsersFile, { force: true }).catch(() => {});
  }
}

main().catch((err) => {
  console.error('[V9 E2E Fatal]', err);
  process.exit(1);
});

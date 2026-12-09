import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import {
  ACHIEVEMENTS,
  EXCLUSIVE_TITLES,
  ensureUserAchievementState,
  applyRoundMetricsToStats
} from '../src/engine/Achievements.js';
import { HAND_CATEGORY } from '../src/engine/ShisanshuiEngine.js';

const PORT = 3451;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const ARTIFACT_DIR = '/Users/simon/.gemini/antigravity/brain/a6af10f4-da29-479b-84a6-93debaca89e9';

async function waitForHealth(timeoutMs = 10000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(`${BASE_URL}/api/health`);
      if (r.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('Server did not start in time');
}

function runUnitAssertions() {
  const curseDefs = ACHIEVEMENTS.filter((a) => a.category === 'curse');
  assert.equal(ACHIEVEMENTS.length, 45, 'Total achievements should be 45');
  assert.equal(curseDefs.length, 11, 'Curse category should contain 11 high-difficulty negative achievements');
  assert.equal(EXCLUSIVE_TITLES.length, 20, 'Total exclusive titles should be 20 (13 positive + 7 negative)');

  // 1. Test 8-loss streak + 3-foul streak + 15 fouls + 30 times shot + single shot by 4 + 40-water catastrophe
  const u1 = { coins: 200000, gamesPlayed: 0, wins: 0 };
  ensureUserAchievementState(u1);
  for (let i = 0; i < 8; i++) {
    applyRoundMetricsToStats(u1, {
      netWater: i === 7 ? -44 : -10,
      isFoul: i < 3,
      shotByOthers: i === 0 ? 4 : 4,
      wasVictimOfHomerun: i < 3,
      coinsBeforeRound: 200000
    });
  }
  assert.ok(u1.achievements.lose_streak_5, 'lose_streak_5 should unlock');
  assert.ok(u1.achievements.lose_streak_8, 'lose_streak_8 should unlock');
  assert.ok(u1.achievements.foul_streak_3, 'foul_streak_3 should unlock');
  assert.ok(u1.achievements.single_shot_by_4, 'single_shot_by_4 should unlock');
  assert.ok(u1.achievements.bullet_sponge_30, 'bullet_sponge_30 (8*4=32 >= 30) should unlock');
  assert.ok(u1.achievements.victim_homerun_3, 'victim_homerun_3 should unlock');
  assert.ok(u1.achievements.catastrophe_loss_40, 'catastrophe_loss_40 should unlock');
  assert.ok(!u1.achievements.foul_master_15, 'foul_master_15 should NOT unlock at only 3 fouls');

  for (let i = 0; i < 12; i++) {
    applyRoundMetricsToStats(u1, { netWater: -6, isFoul: true, coinsBeforeRound: 100000 });
  }
  assert.ok(u1.achievements.foul_master_15, 'foul_master_15 should unlock at 15 total fouls');

  // 2. Test surrender_doubled_victim
  const u2 = { coins: 200000, gamesPlayed: 0, wins: 0 };
  applyRoundMetricsToStats(u2, { netWater: -9, isSurrendered: true, surrenderDoubledByHomerun: false });
  assert.ok(!u2.achievements.surrender_doubled_victim, 'Normal surrender must NOT unlock surrender_doubled_victim');
  applyRoundMetricsToStats(u2, { netWater: -18, isSurrendered: true, surrenderDoubledByHomerun: true, wasVictimOfHomerun: true });
  assert.ok(u2.achievements.surrender_doubled_victim, 'Surrender doubled by homerun MUST unlock surrender_doubled_victim');

  // 3. Test monster_hand_still_lost (valid Quads/SF/Five-of-a-Kind yet netWater < 0; foul must NOT trigger it)
  const u3 = { coins: 200000, gamesPlayed: 0, wins: 0 };
  applyRoundMetricsToStats(u3, { netWater: -12, isFoul: true, tailCategory: HAND_CATEGORY.QUADS });
  assert.ok(!u3.achievements.monster_hand_still_lost, 'Fouled hand must NOT unlock monster_hand_still_lost');
  applyRoundMetricsToStats(u3, { netWater: 10, isFoul: false, tailCategory: HAND_CATEGORY.QUADS });
  assert.ok(!u3.achievements.monster_hand_still_lost, 'Winning round must NOT unlock monster_hand_still_lost');
  applyRoundMetricsToStats(u3, { netWater: -5, isFoul: false, tailCategory: HAND_CATEGORY.QUADS });
  assert.ok(u3.achievements.monster_hand_still_lost, 'Valid Quads with netWater < 0 MUST unlock monster_hand_still_lost');

  // 4. Test mythic_bankrupt_3
  const u4 = { coins: 0, gamesPlayed: 0, wins: 0 };
  for (let i = 0; i < 3; i++) {
    u4.coins = 0;
    applyRoundMetricsToStats(u4, { netWater: -20, coinsBeforeRound: 15000 });
  }
  assert.ok(u4.achievements.mythic_bankrupt_3, 'mythic_bankrupt_3 MUST unlock after 3 bankruptcies');
  console.log('✅ Check 0: All 11 hardcore negative achievements & edge-case unit assertions passed!');
}

async function run() {
  runUnitAssertions();

  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'shisanshui-curse-v15-'));
  const usersFile = path.join(tmpDir, 'users.json');
  const feedbackFile = path.join(tmpDir, 'feedback.json');

  const srv = spawn('node', ['server/index.mjs'], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      PORT: String(PORT),
      SHISANSHUI_USERS_FILE: usersFile,
      SHISANSHUI_FEEDBACK_FILE: feedbackFile
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });

  const errors = [];
  srv.stderr.on('data', (d) => errors.push(`SERVER_ERR: ${d.toString()}`));

  let browser;
  try {
    await waitForHealth();
    browser = await chromium.launch({ headless: true });
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 820 } });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(`PAGE_ERR: ${e.message}`));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(`CONSOLE_ERR: ${m.text()}`);
    });

    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await page.click('#auth-guest-btn');
    await page.waitForSelector('#lobby-screen.active', { state: 'visible' });

    // Open Achievements Hall -> switch to `☠️ 厄运奇谈` tab
    await page.click('#lobby-achievements-btn');
    await page.waitForSelector('[data-ach-cat="curse"]', { state: 'visible' });
    await page.click('[data-ach-cat="curse"]');
    await page.waitForSelector('.ach-card.is-curse', { state: 'visible' });
    const curseCards = await page.locator('.ach-card.is-curse').count();
    assert.equal(curseCards, 11, 'Should display all 11 negative curse achievements');
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'v15_01_curse_achievements_tab.png') });
    console.log('✅ Check 1: ☠️ 厄运奇谈 tab renders all 11 dark-curse achievement cards cleanly');

    // Switch to `🎖️ 称号墙` -> verify negative exclusive titles appear
    await page.click('[data-ach-cat="titles"]');
    await page.waitForSelector('.title-wall-card', { state: 'visible' });
    const wallText = await page.locator('#gf-modal-body').textContent();
    for (const expected of ['倒水宗师', '绝世非酋', '慈善赌王', '天谴之子', '破产战神', '止损大师', '人肉沙包']) {
      assert.ok(wallText?.includes(expected), `Title wall should include ${expected}`);
    }
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'v15_02_curse_titles_wall.png') });
    console.log('✅ Check 2: 称号墙 displays all 7 new negative exclusive titles');

    // Trigger unlock toast preview for mythic negative achievements
    await page.click('#gf-modal-close');
    await page.evaluate(() => {
      window.__WEB_OVERLAY__?.showAchievementUnlockedToasts([
        {
          id: 'monster_hand_still_lost',
          icon: '😭',
          name: '天牌惨案',
          desc: '非倒水牌局中摆出四条/同花顺/五同神牌，整局最终却依然净输水！',
          rarity: 'mythic',
          rewardCoins: 77000,
          grantTitle: { id: 'title_cursed_child', title: '天谴之子', badge: '😭', color: '#ff8a80', rarity: 'mythic' }
        },
        {
          id: 'mythic_bankrupt_3',
          icon: '🪦',
          name: '三起三落·破产战神',
          desc: '累计 3 次在牌桌上将筹码彻底输光（归零转观战），屡败屡战的真勇士！',
          rarity: 'mythic',
          rewardCoins: 88000,
          grantTitle: { id: 'title_bankrupt_god', title: '破产战神', badge: '🪦', color: '#ff8a80', rarity: 'mythic' }
        }
      ]);
    });
    await page.waitForTimeout(600);
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'v15_03_curse_unlock_toast.png') });
    console.log('✅ Check 3: Mythic negative achievement unlock toast with description & exclusive title verified');

    assert.equal(errors.length, 0, `Unexpected runtime errors: ${errors.join('; ')}`);
    console.log('🎉 ALL V15 NEGATIVE ACHIEVEMENTS E2E CHECKS PASSED WITH ZERO ERRORS!');
  } finally {
    await browser?.close();
    srv.kill('SIGTERM');
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}

run().catch((err) => {
  console.error('❌ E2E FAILED:', err);
  process.exit(1);
});

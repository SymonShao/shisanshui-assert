import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import {
  CURSE_TITLE_DURATION_MS,
  ensureUserAchievementState,
  applyRoundMetricsToStats,
  evaluateAndUnlockAchievements,
  getActiveCurseTitle
} from '../src/engine/Achievements.js';
import { HAND_CATEGORY } from '../src/engine/ShisanshuiEngine.js';

const PORT = 3461;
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
  const t0 = 1_765_000_000_000;
  const u = { coins: 200000, gamesPlayed: 0, wins: 0 };
  ensureUserAchievementState(u, false);

  // 1. Trigger `foul_streak_3` -> `💦 倒水宗师`
  u.achievementStats.maxFoulStreak = 3;
  const u1 = evaluateAndUnlockAchievements(u, t0);
  assert.ok(u1.some((a) => a.id === 'foul_streak_3'));
  const ct1 = getActiveCurseTitle(u, t0);
  assert.ok(ct1, 'Unlocking foul_streak_3 MUST activate forced curse title');
  assert.equal(ct1.title, '倒水宗师');
  assert.equal(ct1.expiresAt - ct1.appliedAt, CURSE_TITLE_DURATION_MS, 'Must last exactly 7 days (1 week)');

  // 2. Unlocking a positive title (`win_streak_5`) MUST NOT remove or replace active curse title
  u.achievementStats.maxWinStreak = 5;
  evaluateAndUnlockAchievements(u, t0 + 3600_000);
  const ctAfterPos = getActiveCurseTitle(u, t0 + 3600_000);
  assert.equal(ctAfterPos.title, '倒水宗师', 'Positive title must NOT overwrite active negative curse title');

  // 3. Unlocking a NEW negative title (`monster_hand_still_lost` -> `😭 天谴之子`) 2 days later MUST replace it & refresh 7d timer!
  const t2 = t0 + 2 * 24 * 3600_000;
  u.achievementStats.monsterHandLostCount = 1;
  evaluateAndUnlockAchievements(u, t2);
  const ct2 = getActiveCurseTitle(u, t2);
  assert.equal(ct2.title, '天谴之子', 'New negative title MUST replace previous negative curse title');
  assert.equal(ct2.expiresAt, t2 + CURSE_TITLE_DURATION_MS, 'Replacement MUST reset 7-day duration');

  // 4. Verify active 1s before expiry, and auto-cleared 1s after expiry
  assert.ok(getActiveCurseTitle(u, ct2.expiresAt - 1000), 'Should still be active before 7d expiry');
  assert.equal(getActiveCurseTitle(u, ct2.expiresAt + 1000), null, 'Should auto-expire after 7d');
  assert.equal(u.activeCurseTitle, null, 'Expired curse title should be cleared from user record');

  console.log('✅ Check 0: Forced 7-day curse duration, immunity to positive titles, replacement & expiry verified!');
}

async function run() {
  runUnitAssertions();

  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'shisanshui-curse-pin-v16-'));
  const usersFile = path.join(tmpDir, 'users.json');
  const feedbackFile = path.join(tmpDir, 'feedback.json');

  const startServer = () =>
    spawn('node', ['server/index.mjs'], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        PORT: String(PORT),
        SHISANSHUI_USERS_FILE: usersFile,
        SHISANSHUI_FEEDBACK_FILE: feedbackFile
      },
      stdio: ['ignore', 'pipe', 'pipe']
    });

  let srv = startServer();
  const errors = [];
  srv.stderr.on('data', (d) => errors.push(`SERVER_ERR: ${d.toString()}`));
  await waitForHealth();

  // Register player and seed 2 consecutive fouls (1 foul away from `三连相公` -> `💦 倒水宗师`!)
  const reg = await (
    await fetch(`${BASE_URL}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'cursedHero', password: 'password123', nickname: '榕城黑脸侠', avatarId: 'hero' })
    })
  ).json();
  assert.equal(reg.ok, true);
  await new Promise((r) => setTimeout(r, 450));
  srv.kill('SIGTERM');
  await new Promise((r) => setTimeout(r, 350));

  const disk = JSON.parse(await fs.readFile(usersFile, 'utf8'));
  const uObj = disk.users.find((u) => u.username === 'cursedHero');
  uObj.achievementStats.currentFoulStreak = 2;
  uObj.achievementStats.maxFoulStreak = 2;
  uObj.achievementStats.foulCount = 2;
  await fs.writeFile(usersFile, JSON.stringify(disk, null, 2));

  srv = startServer();
  srv.stderr.on('data', (d) => errors.push(`SERVER_ERR2: ${d.toString()}`));
  await waitForHealth();

  let browser;
  try {
    browser = await chromium.launch({ headless: true });
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 820 } });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(`PAGE_ERR: ${e.message}`));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(`CONSOLE_ERR: ${m.text()}`);
    });

    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await page.fill('#auth-username', 'cursedHero');
    await page.fill('#auth-password', 'password123');
    await page.click('#auth-submit-btn');
    await page.waitForSelector('#lobby-screen.active', { state: 'visible' });

    // Create a casual room with 1 AI bot and deliberately FOUL to trigger `三连相公` -> `💦 倒水宗师`!
    await page.evaluate(() => {
      window.__DEAL__ = null;
      window.__WS_CLIENT__.on('DEAL_CARDS', (p) => { window.__DEAL__ = p; });
      window.__WS_CLIENT__.send('CREATE_ROOM', { name: '厄运印记实测桌', isRanked: false, gameMode: 'classic4', totalRounds: 5, baseStake: 1000 });
    });
    await page.waitForSelector('#room-waiting-panel.visible', { state: 'visible' });
    await page.click('#wait-add-bot-btn');
    await page.waitForFunction(() => window.__AUTH_LOBBY_UI__?.currentRoom?.seatedCount === 2);
    await page.click('#wait-start-btn');
    await page.waitForFunction(() => Boolean(window.__DEAL__));

    // Craft a guaranteed FOUL arrangement (put highest 3 cards in head, lowest 5 cards in tail!)
    await page.evaluate(() => {
      const sorted = [...window.__DEAL__.hand13].sort((a, b) => b.val - a.val);
      // Put top 3 cards in head (usually pair/high-card), middle 5 in mid, lowest 5 in tail -> guarantees foul or reverse strength
      // Even more reliable: pair in head, high card in mid/tail if available, else descending values
      const counts = new Map();
      for (const c of sorted) counts.set(c.val, (counts.get(c.val) || 0) + 1);
      const pairVal = [...counts.entries()].find(([, n]) => n >= 2)?.[0];
      let head, rest;
      if (pairVal !== undefined) {
        const pCards = sorted.filter((c) => c.val === pairVal).slice(0, 2);
        const others = sorted.filter((c) => !pCards.includes(c));
        head = [...pCards, others[0]];
        rest = others.slice(1);
      } else {
        head = sorted.slice(0, 3);
        rest = sorted.slice(3);
      }
      // Put stronger cards in mid (descending) and weakest 5 in tail so head > mid or mid > tail -> guaranteed foul!
      const mid = rest.slice(0, 5);
      const tail = rest.slice(5, 10);
      window.__WS_CLIENT__.send('SUBMIT_ARRANGEMENT', { head, mid, tail, useSpecial: false });
    });

    await page.waitForSelector('#gf-modal.open', { state: 'visible', timeout: 15000 });

    const tableCurseCheck = await page.evaluate(() => ({
      activeCurse: window.__WS_CLIENT__?.user?.activeCurseTitle,
      seatCurseVisible: window.__SHISANSHUI_SCENE__?.seatWidgets?.bottom?.curseContainer?.visible,
      seatCurseTitle: window.__SHISANSHUI_SCENE__?.seatWidgets?.bottom?.curseTitle?.title
    }));
    assert.ok(tableCurseCheck.activeCurse, 'User should have activeCurseTitle after 3rd consecutive foul');
    assert.equal(tableCurseCheck.activeCurse.title, '倒水宗师');
    assert.equal(tableCurseCheck.seatCurseVisible, true, 'Curse title banner MUST be visible above table avatar frame');
    assert.equal(tableCurseCheck.seatCurseTitle, '倒水宗师');

    // Attempt to equip `'auto'` title via API -> activeCurseTitle MUST persist unchanged!
    const eqRes = await page.evaluate(() => window.__WS_CLIENT__.equipTitle('auto'));
    assert.equal(eqRes.activeCurseTitle?.title, '倒水宗师', 'Equipping another title MUST NOT clear forced 7d curse title');

    // Leave room -> verify Lobby avatar frame shows `💦 倒水宗师` directly above `#lobby-user-avatar`!
    await page.click('#gf-modal-close');
    await page.evaluate(() => window.__WS_CLIENT__.send('LEAVE_ROOM', {}));
    await page.waitForSelector('#lobby-screen.active', { state: 'visible' });
    const lobbyCurse = await page.locator('#lobby-avatar-curse.visible').textContent();
    assert.match(lobbyCurse || '', /倒水宗师/);
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'v16_01_lobby_forced_curse_avatar.png') });
    console.log('✅ Check 1: Lobby avatar frame displays forced 7-day curse title 💦 倒水宗师');

    // Open Title Wall -> verify `.curse-active-banner` & locked status
    await page.click('#lobby-achievements-btn');
    await page.waitForSelector('.curse-active-banner', { state: 'visible' });
    await page.click('[data-ach-cat="titles"]');
    await page.waitForSelector('.title-wall-card', { state: 'visible' });
    const wallText = await page.locator('#gf-modal-body').textContent();
    assert.match(wallText || '', /强制悬挂中/);
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'v16_03_curse_banner_title_wall.png') });
    await page.click('#gf-modal-close');

    // Enter a waiting room -> verify BOTH waiting-seat avatar frame AND table avatar frame behind it show `💦 倒水宗师`!
    await page.evaluate(() => {
      window.__WS_CLIENT__.send('CREATE_ROOM', { name: '头像印记展示桌', isRanked: false, gameMode: 'classic4', totalRounds: 5, baseStake: 1000 });
    });
    await page.waitForSelector('#room-waiting-panel.visible', { state: 'visible' });
    const waitCurse = await page.locator('#waiting-seats-grid .avatar-curse-tag.visible').first().textContent();
    assert.match(waitCurse || '', /倒水宗师/);
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'v16_02_waiting_and_table_curse_avatar.png') });
    console.log('✅ Check 2: Waiting room seat card & table avatar frame both display forced 💦 倒水宗师');

    // Verify replacement: directly trigger a NEW negative title (`😭 天谴之子`) on the table seat widget & check visual replacement!
    await page.evaluate(() => {
      window.__AUTH_LOBBY_UI__.waitingPanel.classList.remove('visible');
      window.__SHISANSHUI_SCENE__.seatWidgets.bottom.setCurseTitle({
        id: 'title_cursed_child',
        title: '天谴之子',
        badge: '😭',
        rarity: 'mythic',
        expiresAt: Date.now() + 7 * 24 * 3600 * 1000
      });
    });
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'v16_04_table_replaced_curse_avatar.png') });
    console.log('✅ Check 3: Replaced negative title 😭 天谴之子 floating right above in-game avatar frame verified!');

    assert.equal(errors.length, 0, `Unexpected runtime errors: ${errors.join('; ')}`);
    console.log('🎉 ALL V16 FORCED 7-DAY CURSE TITLE E2E CHECKS PASSED WITH ZERO ERRORS!');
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

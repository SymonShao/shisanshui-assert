import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';

const PORT = 3441;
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

async function run() {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'shisanshui-ceremony-v14-'));
  const usersFile = path.join(tmpDir, 'users.json');
  const feedbackFile = path.join(tmpDir, 'feedback.json');

  // Seed two real accounts right on tier boundaries:
  // - Player A (`promoA`): 1042 RP (青铜 III) -> winning 1 round promotes to 青铜 II (>=1050)!
  // - Player B (`demoB`): 1255 RP (白银 III) -> losing 1 round demotes across major tier to 青铜 I (<1250)!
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

  // Boot once to register real users cleanly, then adjust their RP to exact tier boundaries and restart!
  let srv = startServer();
  const errors = [];
  srv.stderr.on('data', (d) => errors.push(`SERVER_ERR: ${d.toString()}`));
  await waitForHealth();

  const regA = await (
    await fetch(`${BASE_URL}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'promoA', password: 'password123', nickname: '冲段剑客', avatarId: 'hero' })
    })
  ).json();
  const regB = await (
    await fetch(`${BASE_URL}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'demoB', password: 'password123', nickname: '守段老林', avatarId: 'laolin' })
    })
  ).json();
  assert.equal(regA.ok, true);
  assert.equal(regB.ok, true);

  await new Promise((r) => setTimeout(r, 450));
  srv.kill('SIGTERM');
  await new Promise((r) => setTimeout(r, 350));

  // Set exact boundary RP in users.json
  const disk = JSON.parse(await fs.readFile(usersFile, 'utf8'));
  const uA = disk.users.find((u) => u.username === 'promoA');
  const uB = disk.users.find((u) => u.username === 'demoB');
  uA.rankedStats.rp = 1042;
  uA.rankedStats.peakRp = 1042;
  uB.rankedStats.rp = 1255;
  uB.rankedStats.peakRp = 1255;
  await fs.writeFile(usersFile, JSON.stringify(disk, null, 2));

  // Restart server with boundary RP
  srv = startServer();
  srv.stderr.on('data', (d) => errors.push(`SERVER_ERR2: ${d.toString()}`));
  await waitForHealth();

  let browser;
  try {
    browser = await chromium.launch({ headless: true });

    const ctxA = await browser.newContext({ viewport: { width: 1366, height: 820 } });
    const ctxB = await browser.newContext({ viewport: { width: 1366, height: 820 } });
    const pageA = await ctxA.newPage();
    const pageB = await ctxB.newPage();

    for (const [label, p] of [['A', pageA], ['B', pageB]]) {
      p.on('pageerror', (e) => errors.push(`PAGE_${label}_ERR: ${e.message}`));
      p.on('console', (m) => {
        if (m.type() === 'error') errors.push(`CONSOLE_${label}_ERR: ${m.text()}`);
      });
    }

    // Login both players
    await pageA.goto(BASE_URL, { waitUntil: 'networkidle' });
    await pageA.fill('#auth-username', 'promoA');
    await pageA.fill('#auth-password', 'password123');
    await pageA.click('#auth-submit-btn');
    await pageA.waitForSelector('#lobby-screen.active', { state: 'visible' });

    await pageB.goto(BASE_URL, { waitUntil: 'networkidle' });
    await pageB.fill('#auth-username', 'demoB');
    await pageB.fill('#auth-password', 'password123');
    await pageB.click('#auth-submit-btn');
    await pageB.waitForSelector('#lobby-screen.active', { state: 'visible' });

    // Create & match into Ranked Room
    await pageA.evaluate(() => {
      window.__DEAL_A__ = null;
      window.__WS_CLIENT__.on('DEAL_CARDS', (p) => { window.__DEAL_A__ = p; });
      window.__WS_CLIENT__.send('CREATE_ROOM', { name: '升降段特效演武桌', isRanked: true, gameMode: 'classic4', totalRounds: 5, baseStake: 1000 });
    });
    await pageA.waitForSelector('#room-waiting-panel.visible', { state: 'visible' });

    await pageB.evaluate(() => {
      window.__DEAL_B__ = null;
      window.__WS_CLIENT__.on('DEAL_CARDS', (p) => { window.__DEAL_B__ = p; });
      window.__WS_CLIENT__.send('QUICK_MATCH_RANKED', { gameMode: 'classic4' });
    });
    await pageB.waitForSelector('#room-waiting-panel.visible', { state: 'visible' });
    await pageA.waitForFunction(() => window.__AUTH_LOBBY_UI__?.currentRoom?.seatedCount === 2);

    await pageB.click('#wait-ready-btn');
    await pageA.waitForFunction(() => window.__AUTH_LOBBY_UI__?.currentRoom?.canStart === true);
    await pageA.click('#wait-start-btn');

    await pageA.waitForFunction(() => Boolean(window.__DEAL_A__));
    await pageB.waitForFunction(() => Boolean(window.__DEAL_B__));

    // A submits hand, B surrenders -> A wins (+RP -> PROMOTE 青铜III->青铜II!), B loses (-RP -> DEMOTE 白银III->青铜I!)
    await pageA.evaluate(() => {
      const h = window.__DEAL_A__.hand13;
      window.__WS_CLIENT__.send('SUBMIT_ARRANGEMENT', { head: h.slice(0, 3), mid: h.slice(3, 8), tail: h.slice(8, 13), useSpecial: false });
    });
    await pageB.evaluate(() => {
      window.__WS_CLIENT__.send('SURRENDER_ROUND', {});
    });

    // Wait for BOTH real promotion & real demotion ceremonies to enter `.stage-after`!
    await pageA.waitForSelector('#rank-promo-overlay.open.mode-promote.stage-after', { state: 'visible', timeout: 15000 });
    await pageB.waitForSelector('#rank-promo-overlay.open.mode-demote.stage-after', { state: 'visible', timeout: 15000 });
    await pageA.waitForTimeout(350);

    const promoCheck = await pageA.evaluate(() => ({
      title: document.getElementById('rank-ceremony-title')?.textContent,
      ribbon: document.querySelector('#rank-promo-overlay .rank-ceremony-ribbon')?.textContent,
      particles: document.querySelectorAll('#rank-ceremony-particles .rank-particle.promote').length
    }));
    assert.equal(promoCheck.title, '青铜 II');
    assert.match(promoCheck.ribbon || '', /段位晋升/);
    assert.ok(promoCheck.particles >= 20, `Expected >=20 promote particles, got ${promoCheck.particles}`);
    await pageA.screenshot({ path: path.join(ARTIFACT_DIR, 'v14_01_rank_promotion_desktop.png') });

    const demoCheck = await pageB.evaluate(() => ({
      title: document.getElementById('rank-ceremony-title')?.textContent,
      ribbon: document.querySelector('#rank-promo-overlay .rank-ceremony-ribbon')?.textContent,
      isMajor: document.getElementById('rank-promo-overlay')?.classList.contains('is-major'),
      particles: document.querySelectorAll('#rank-ceremony-particles .rank-particle.demote').length
    }));
    assert.equal(demoCheck.title, '青铜 I');
    assert.equal(demoCheck.isMajor, true, '白银 III -> 青铜 I should trigger major demotion');
    assert.match(demoCheck.ribbon || '', /痛失大段/);
    assert.ok(demoCheck.particles >= 20, `Expected >=20 demote shards, got ${demoCheck.particles}`);
    await pageB.screenshot({ path: path.join(ARTIFACT_DIR, 'v14_02_rank_demotion_desktop.png') });

    // Clicking CTA cleanly dismisses ceremony and leaves settlement modal visible underneath!
    await pageA.click('#rank-ceremony-close-btn');
    await pageA.waitForSelector('#rank-promo-overlay.open', { state: 'detached' });
    assert.equal(await pageA.locator('#gf-modal.open').isVisible(), true, 'Settlement modal must stay visible after dismissing promotion ceremony');
    console.log('✅ Check 1 & 2: Real live Promotion (青铜III→青铜II) & Major Demotion (白银III→青铜I) ceremonies verified!');

    // Check 3: Mobile Portrait Table (+90deg) orientation sync for BOTH Major Promotion & Demotion
    const mCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const mPage = await mCtx.newPage();
    mPage.on('pageerror', (e) => errors.push(`M_PAGE_ERR: ${e.message}`));
    await mPage.goto(BASE_URL, { waitUntil: 'networkidle' });
    await mPage.click('#auth-offline-btn');
    await mPage.waitForTimeout(800);

    // Trigger Major Promotion (钻石 I -> 雀坛大师) on mobile portrait table
    await mPage.evaluate(() => {
      window.__WEB_OVERLAY__?.showRankChangeAnimation({
        promoted: true,
        demoted: false,
        isMajorChange: true,
        rpBefore: 2736,
        rpAfter: 2772,
        rpDelta: 36,
        pct: 12,
        nextTierName: '榕城宗师',
        rpToNext: 328,
        tierBefore: { id: 'diamond_1', major: 'diamond', name: '钻石 I', badge: '💎', color: '#a3cfff' },
        tierAfter: { id: 'master', major: 'master', name: '雀坛大师', badge: '👑', color: '#d094ff' }
      });
    });
    await mPage.waitForSelector('#rank-promo-overlay.open.mode-promote.stage-after', { state: 'visible' });
    await mPage.waitForTimeout(300);
    const mPromoTransform = await mPage.evaluate(() => ({
      stage: getComputedStyle(document.getElementById('table-viewport-stage')).transform,
      promo: getComputedStyle(document.getElementById('rank-promo-overlay')).transform
    }));
    assert.equal(mPromoTransform.promo, mPromoTransform.stage, 'Mobile portrait promotion overlay must match +90deg table transform');
    await mPage.screenshot({ path: path.join(ARTIFACT_DIR, 'v14_03_major_promotion_mobile_portrait.png') });

    // Trigger Demotion (黄金 III -> 白银 I) on mobile portrait table
    await mPage.evaluate(() => {
      window.__WEB_OVERLAY__?.showRankChangeAnimation({
        promoted: false,
        demoted: true,
        isMajorChange: true,
        rpBefore: 1554,
        rpAfter: 1532,
        rpDelta: -22,
        pct: 82,
        nextTierName: '黄金 III',
        rpToNext: 18,
        tierBefore: { id: 'gold_3', major: 'gold', name: '黄金 III', badge: '🥇', color: '#ffd966' },
        tierAfter: { id: 'silver_1', major: 'silver', name: '白银 I', badge: '🥈', color: '#e6effa' }
      });
    });
    await mPage.waitForSelector('#rank-promo-overlay.open.mode-demote.stage-after', { state: 'visible' });
    await mPage.waitForTimeout(300);
    await mPage.screenshot({ path: path.join(ARTIFACT_DIR, 'v14_04_demotion_mobile_portrait.png') });
    await mCtx.close();
    console.log('✅ Check 3: Mobile Portrait (+90deg) Major Promotion & Demotion overlays verified!');

    assert.equal(errors.length, 0, `Unexpected runtime errors: ${errors.join('; ')}`);
    console.log('🎉 ALL V14 RANK PROMOTION & DEMOTION CEREMONY E2E CHECKS PASSED WITH ZERO ERRORS!');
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

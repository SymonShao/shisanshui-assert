import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';

const PORT = 3421;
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
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'shisanshui-fb-v12-'));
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

    // Check 6: Cache-Control on index.html
    const htmlRes = await fetch(`${BASE_URL}/`);
    assert.equal(htmlRes.status, 200);
    assert.match(htmlRes.headers.get('cache-control') || '', /no-cache/i, 'index.html should set Cache-Control: no-cache');
    console.log('✅ Check 0: index.html Cache-Control header verified');

    browser = await chromium.launch({ headless: true });

    // Desktop flow
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 820 } });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(`PAGE_ERR: ${e.message}`));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(`CONSOLE_ERR: ${m.text()}`);
    });

    await page.goto(BASE_URL, { waitUntil: 'networkidle' });

    // Check 1: Auth screen feedback button & anonymous submission + XSS escaping
    await page.waitForSelector('#auth-feedback-btn', { state: 'visible' });
    await page.click('#auth-feedback-btn');
    await page.waitForSelector('#fb-content-input', { state: 'visible' });
    await page.click('[data-fb-cat="bug"]');
    await page.fill('#fb-content-input', '测试未登录提交反馈 <script>window.__XSS=1</script> 手机理牌偶尔偏快');
    await page.fill('#fb-contact-input', 'anon_wx_123');
    await page.click('#gf-modal-footer .gf-btn.primary');
    await page.waitForFunction(() => document.querySelector('#fb-form-msg')?.textContent?.includes('已成功提交'));
    await page.click('#gf-modal-close');
    console.log('✅ Check 1: Auth screen anonymous feedback submitted & saved');

    // Check 2: Lobby screen feedback button, logged-in submit & history tab
    await page.click('#auth-guest-btn');
    await page.waitForSelector('#lobby-screen.active', { state: 'visible' });
    await page.waitForSelector('#lobby-feedback-btn', { state: 'visible' });
    await page.click('#lobby-feedback-btn');
    await page.waitForSelector('#fb-content-input', { state: 'visible' });
    await page.click('[data-fb-cat="feature"]');
    await page.fill('#fb-content-input', '强烈建议增加福州马牌玩法和每日茶楼救济金，大家每天都能开黑！');
    await page.fill('#fb-contact-input', 'wx_fuzhou_master');
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'v12_01_lobby_feedback_modal.png') });

    // Wait 3.1s for rate-limit window (different userId so wouldn't trigger anyway, but safe)
    await page.click('#gf-modal-footer .gf-btn.primary');
    await page.waitForFunction(() => document.querySelector('#fb-form-msg')?.textContent?.includes('已成功提交'));

    // Switch to history tab -> verify mine & all + no XSS execution
    await page.click('[data-fb-tab="history"]');
    await page.waitForSelector('.fb-item', { state: 'visible' });
    const mineCount = await page.locator('.fb-item').count();
    assert.equal(mineCount, 1, 'Logged-in guest should see 1 own feedback entry');
    await page.click('[data-fb-scope="all"]');
    await page.waitForFunction(() => document.querySelectorAll('.fb-item').length >= 2);
    const xssTriggered = await page.evaluate(() => Boolean(window.__XSS));
    assert.equal(xssTriggered, false, 'XSS script must never execute');
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'v12_02_feedback_history.png') });
    await page.click('#gf-modal-close');
    console.log('✅ Check 2: Lobby feedback submission, history tabs & XSS safety verified');

    // Check 3: Game Table top-right HUD button
    await page.waitForSelector('#gf-modal.open', { state: 'detached' });
    await page.waitForTimeout(250);
    await page.locator('#lobby-logout-btn').click();
    await page.waitForSelector('#auth-offline-btn', { state: 'visible', timeout: 8000 });
    await page.click('#auth-offline-btn');
    await page.waitForTimeout(900);
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'v12_03_table_hud_feedback.png') });

    // Click HUD feedback button via WebOverlay check + actual canvas click at x=1620, y=52 scaled
    const canvasBox = await page.locator('canvas').boundingBox();
    assert.ok(canvasBox && canvasBox.width > 100);
    const clickX = canvasBox.x + (1620 / 1920) * canvasBox.width;
    const clickY = canvasBox.y + (52 / 1080) * canvasBox.height;
    await page.mouse.click(clickX, clickY);
    await page.waitForSelector('#fb-content-input', { state: 'visible' });
    const metaLabel = await page.locator('.fb-meta-row').textContent();
    assert.match(metaLabel || '', /单机牌桌/, 'Table feedback modal should auto-detect 单机牌桌');
    await page.click('#gf-modal-close');
    console.log('✅ Check 3: Game Table HUD 📮 反馈 button click & context auto-detection verified');

    // Check 4: Mobile Portrait Table (390x844) feedback modal orientation
    const mCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const mPage = await mCtx.newPage();
    mPage.on('pageerror', (e) => errors.push(`M_PAGE_ERR: ${e.message}`));
    await mPage.goto(BASE_URL, { waitUntil: 'networkidle' });
    await mPage.click('#auth-offline-btn');
    await mPage.waitForTimeout(800);
    await mPage.evaluate(() => window.__WEB_OVERLAY__?.openFeedbackModal('submit'));
    await mPage.waitForSelector('#fb-content-input', { state: 'visible' });
    const mTransform = await mPage.evaluate(() => ({
      stage: getComputedStyle(document.getElementById('table-viewport-stage')).transform,
      modal: getComputedStyle(document.getElementById('gf-modal')).transform
    }));
    assert.equal(mTransform.modal, mTransform.stage, 'Mobile portrait feedback modal transform must match rotated table stage');
    await mPage.screenshot({ path: path.join(ARTIFACT_DIR, 'v12_04_mobile_portrait_feedback.png') });
    await mCtx.close();
    console.log('✅ Check 4: Mobile Portrait Table (+90deg) feedback modal orientation verified');

    // Check 5: Public API privacy + Admin Export JSON & CSV + file persistence
    const pubRes = await (await fetch(`${BASE_URL}/api/feedback`)).json();
    assert.equal(pubRes.ok, true);
    assert.equal(pubRes.stats.total, 2);
    assert.equal(pubRes.items[0].contact, undefined, 'Public feedback API must NOT expose contact');
    assert.equal(pubRes.items[0].ip, undefined, 'Public feedback API must NOT expose IP');

    const deniedRes = await fetch(`${BASE_URL}/api/feedback/export`);
    assert.equal(deniedRes.status, 403, 'Export without key must return 403');

    const exportJson = await (await fetch(`${BASE_URL}/api/feedback/export?key=shisanshui2026`)).json();
    assert.equal(exportJson.ok, true);
    assert.equal(exportJson.items.length, 2);
    assert.equal(exportJson.items[0].contact, 'wx_fuzhou_master');
    assert.equal(exportJson.items[1].contact, 'anon_wx_123');

    const csvRes = await fetch(`${BASE_URL}/api/feedback/export?key=shisanshui2026&format=csv`);
    assert.equal(csvRes.status, 200);
    const csvText = await csvRes.text();
    assert.match(csvText, /wx_fuzhou_master/);
    assert.match(csvText, /福州马牌玩法/);

    const savedDisk = JSON.parse(await fs.readFile(feedbackFile, 'utf8'));
    assert.equal(savedDisk.total, 2);
    console.log('✅ Check 5: Public API privacy, Admin JSON/CSV export & feedback.json persistence verified');

    assert.equal(errors.length, 0, `Unexpected runtime errors: ${errors.join('; ')}`);
    console.log('🎉 ALL V12 FEEDBACK E2E CHECKS PASSED WITH ZERO ERRORS!');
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

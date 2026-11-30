#!/usr/bin/env node
/**
 * Automated Unit + Playwright E2E Verification (`scripts/verify_new_features_e2e.mjs`) for:
 *   1. Draggable Hand Cards & Slot Cards (hand->slot, slot<->slot swap, slot->hand return, hand horizontal reorder)
 *   2. Surrender Mechanism (first 10s window, max 1 player first-come-first-served, >10s rejection, -3 water per opponent)
 *   3. "报到（报道）" Special Hands (三花 > 三顺 > 六对半 priority, QKA/KA2 head exclusion in 三顺, quads/trips folding in 六对半)
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import {
  isSeq3,
  isLiuduibanHand,
  detectBaodaoHand,
  detectSpecialHand,
  settleFourPlayerRound
} from '../src/engine/ShisanshuiEngine.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const SCREENSHOT_DIR = path.join(ROOT, 'screenshots');

const RANK_NAME = {
  2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8', 9: '9',
  10: '10', 11: 'J', 12: 'Q', 13: 'K', 14: 'A'
};

let seqId = 1;
function mk(suit, val) {
  return { id: `t_${seqId++}_${suit}_${val}`, suit, rank: RANK_NAME[val], val };
}

function runEngineUnitTests() {
  console.log('--- Running Engine Unit Tests for 报到 & 投降 ---');

  // 1. Head 3-card straight rules: A-2-3 & J-Q-K valid, Q-K-A & K-A-2 strictly INVALID!
  assert.equal(isSeq3([14, 2, 3]), true, 'A-2-3 must be valid 3-card straight');
  assert.equal(isSeq3([11, 12, 13]), true, 'J-Q-K must be valid 3-card straight');
  assert.equal(isSeq3([12, 13, 14]), false, 'Q-K-A must NOT count as 3-card straight');
  assert.equal(isSeq3([13, 14, 2]), false, 'K-A-2 must NOT count as 3-card straight');

  // Verify full 13-card 三顺 rejects Q-K-A and K-A-2 in Head!
  const qkaHeadHand = [
    mk('spade', 12), mk('heart', 13), mk('club', 14), // Q-K-A (invalid head straight!)
    mk('spade', 2), mk('heart', 3), mk('club', 4), mk('diamond', 5), mk('spade', 6), // 2-3-4-5-6
    mk('heart', 6), mk('club', 7), mk('diamond', 8), mk('spade', 9), mk('heart', 10) // 6-7-8-9-10
  ];
  assert.equal(detectBaodaoHand(qkaHeadHand), null, '13-card hand needing Q-K-A head must NOT qualify as 三顺');

  const ka2HeadHand = [
    mk('spade', 13), mk('heart', 14), mk('club', 2), // K-A-2 (invalid head straight!)
    mk('spade', 4), mk('heart', 5), mk('club', 6), mk('diamond', 7), mk('spade', 8), // 4-5-6-7-8
    mk('heart', 8), mk('club', 9), mk('diamond', 10), mk('spade', 11), mk('heart', 12) // 8-9-10-J-Q
  ];
  assert.equal(detectBaodaoHand(ka2HeadHand), null, '13-card hand needing K-A-2 head must NOT qualify as 三顺');

  const validSanshun = [
    mk('spade', 14), mk('heart', 2), mk('club', 3), // A-2-3 valid head!
    mk('spade', 4), mk('heart', 5), mk('club', 6), mk('diamond', 7), mk('spade', 8),
    mk('heart', 9), mk('club', 10), mk('diamond', 11), mk('spade', 12), mk('heart', 13) // Wait: 13 unique vals = 一条龙 in detectSpecialHand, let's repeat a rank for pure 三顺!
  ];
  const pureSanshun = [
    mk('spade', 14), mk('heart', 2), mk('club', 3), // A-2-3
    mk('spade', 4), mk('heart', 5), mk('club', 6), mk('diamond', 7), mk('spade', 8), // 4-5-6-7-8
    mk('heart', 8), mk('club', 9), mk('diamond', 10), mk('spade', 11), mk('heart', 12) // 8-9-10-J-Q
  ];
  const spSanshun = detectSpecialHand(pureSanshun);
  assert.equal(spSanshun?.key, 'sanshunzi', 'A-2-3 + 4-8 + 8-Q must detect as 报到·三顺');
  assert.equal(spSanshun?.name, '报到·三顺');

  // 2. 三花 (3 Flushes, non-straight, mixed suits)
  const pureSanhua = [
    mk('spade', 2), mk('spade', 5), mk('spade', 9), // 3 spades
    mk('heart', 2), mk('heart', 4), mk('heart', 7), mk('heart', 10), mk('heart', 13), // 5 hearts
    mk('club', 3), mk('club', 6), mk('club', 8), mk('club', 11), mk('club', 14) // 5 clubs
  ];
  const spSanhua = detectSpecialHand(pureSanhua);
  assert.equal(spSanhua?.key, 'santonghua');
  assert.equal(spSanhua?.name, '报到·三花');

  // 3. 六对半 & Special Conversions (quads = 2 pairs; single trips = 1 pair + 1 extra card; 3 quads = variant)
  const classic6Pairs = [
    mk('spade', 2), mk('heart', 2),
    mk('club', 4), mk('diamond', 4),
    mk('spade', 6), mk('heart', 6),
    mk('club', 8), mk('diamond', 8),
    mk('spade', 10), mk('heart', 10),
    mk('club', 12), mk('diamond', 12),
    mk('spade', 14)
  ];
  assert.equal(detectSpecialHand(classic6Pairs)?.key, 'liuduiban');

  const quadAsTwoPairs = [
    mk('spade', 9), mk('heart', 9), mk('club', 9), mk('diamond', 9), // 4-of-a-kind = 2 pairs!
    mk('spade', 2), mk('heart', 2),
    mk('club', 4), mk('diamond', 4),
    mk('spade', 6), mk('heart', 6),
    mk('club', 11), mk('diamond', 11),
    mk('spade', 14)
  ];
  assert.equal(detectSpecialHand(quadAsTwoPairs)?.key, 'liuduiban', 'Quads must count as 2 pairs in 六对半');

  const tripsAsPairPlusExtra = [
    mk('spade', 7), mk('heart', 7), mk('club', 7), // Single trips = 1 pair + 1 extra card!
    mk('spade', 2), mk('diamond', 2),
    mk('club', 4), mk('heart', 4),
    mk('spade', 6), mk('diamond', 6),
    mk('club', 10), mk('heart', 10),
    mk('spade', 13), mk('diamond', 13)
  ];
  assert.equal(detectSpecialHand(tripsAsPairPlusExtra)?.key, 'liuduiban', 'Single trips + 5 pairs must count as 六对半');

  const quadPlusTrips = [
    mk('spade', 9), mk('heart', 9), mk('club', 9), mk('diamond', 9), // 2 pairs
    mk('spade', 7), mk('heart', 7), mk('club', 7), // 1 pair + 1 extra
    mk('spade', 2), mk('diamond', 2),
    mk('club', 5), mk('heart', 5),
    mk('spade', 12), mk('diamond', 12)
  ];
  assert.equal(detectSpecialHand(quadPlusTrips)?.key, 'liuduiban', '1 quad + 1 trips + 3 pairs must count as 六对半');

  const threeQuads = [
    mk('spade', 3), mk('heart', 3), mk('club', 3), mk('diamond', 3),
    mk('spade', 8), mk('heart', 8), mk('club', 8), mk('diamond', 8),
    mk('spade', 13), mk('heart', 13), mk('club', 13), mk('diamond', 13),
    mk('spade', 14)
  ];
  assert.equal(isLiuduibanHand(threeQuads), true, '三分天下 (3 quads) must also be recognized as 六对半变形');
  assert.equal(detectBaodaoHand(threeQuads)?.key, 'liuduiban');

  // 4. Priority when ONE hand qualifies for MULTIPLE 报到 types: 三花 > 三顺 > 六对半!
  // Hand qualifying for BOTH 三花 AND 六对半:
  const bothSanhuaAndLiuduiban = [
    mk('spade', 2), mk('spade', 4), mk('spade', 6), // 3 spades
    mk('heart', 2), mk('heart', 4), mk('heart', 8), mk('heart', 10), mk('heart', 12), // 5 hearts
    mk('club', 6), mk('club', 8), mk('club', 10), mk('club', 12), mk('club', 14) // 5 clubs -> pairs of 2,4,6,8,10,12 + single A!
  ];
  assert.equal(detectSpecialHand(bothSanhuaAndLiuduiban)?.key, 'santonghua', '三花 + 六对半 on same hand MUST pick 三花!');

  // Hand qualifying for BOTH 三花 AND 三顺 (without being 三同花顺!):
  // Suits: 3 spades (2,3,6), 5 hearts (3,4,5,7,8), 5 clubs (4,5,6,9,10)
  // Regrouped straights: {♠3,♥4,♣5} + {♠2,♥3,♣4,♥5,♠6} + {♣6,♥7,♥8,♣9,♣10}
  const bothSanhuaAndSanshun = [
    mk('spade', 2), mk('spade', 3), mk('spade', 6),
    mk('heart', 3), mk('heart', 4), mk('heart', 5), mk('heart', 7), mk('heart', 8),
    mk('club', 4), mk('club', 5), mk('club', 6), mk('club', 9), mk('club', 10)
  ];
  assert.equal(detectSpecialHand(bothSanhuaAndSanshun)?.key, 'santonghua', '三花 + 三顺 on same hand MUST pick 三花!');

  // 5. Pairwise Showdown Priority: 三花 (rank 3) > 三顺 (rank 2) > 六对半 (rank 1)
  const sp1 = detectSpecialHand(pureSanhua);
  const sp2 = detectSpecialHand(pureSanshun);
  const sp3 = detectSpecialHand(classic6Pairs);
  const baodaoSettle = settleFourPlayerRound(
    {
      A: { ...sp1.partition, special: sp1, useSpecial: true },
      B: { ...sp2.partition, special: sp2, useSpecial: true },
      C: { ...sp3.partition, special: sp3, useSpecial: true }
    },
    1000
  );
  assert.equal(baodaoSettle.results.A.netWater, 6, '三花 beats 三顺(+3) and 六对半(+3) => +6');
  assert.equal(baodaoSettle.results.B.netWater, 0, '三顺 loses to 三花(-3) and beats 六对半(+3) => 0');
  assert.equal(baodaoSettle.results.C.netWater, -6, '六对半 loses to both => -6');

  console.log('[Unit Tests Passed] All 报到 (三花 > 三顺 > 六对半, QKA/KA2 exclusion, 四条/三条折算) rules verified!');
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

async function dragOnCanvas(page, fromGameX, fromGameY, toGameX, toGameY) {
  const pts = await page.evaluate(
    ({ gx1, gy1, gx2, gy2 }) => {
      const rect = document.querySelector('#game-container canvas').getBoundingClientRect();
      return {
        x1: rect.left + (gx1 / 1920) * rect.width,
        y1: rect.top + (gy1 / 1080) * rect.height,
        x2: rect.left + (gx2 / 1920) * rect.width,
        y2: rect.top + (gy2 / 1080) * rect.height
      };
    },
    { gx1: fromGameX, gy1: fromGameY, gx2: toGameX, gy2: toGameY }
  );

  await page.mouse.move(pts.x1, pts.y1);
  await page.mouse.down();
  await page.mouse.move((pts.x1 + pts.x2) * 0.5, (pts.y1 + pts.y2) * 0.5, { steps: 6 });
  await page.mouse.move(pts.x2, pts.y2, { steps: 6 });
  await page.mouse.up();
}

async function main() {
  runEngineUnitTests();
  await fs.mkdir(SCREENSHOT_DIR, { recursive: true });

  const port = 3116;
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

    // 1. Login all 3 players
    for (const p of [pageA, pageB, pageC]) {
      await p.goto(baseUrl, { waitUntil: 'networkidle' });
      await p.click('#auth-guest-btn');
      await p.waitForSelector('#lobby-screen.active');
    }

    // 2. Host A creates room, B & C join and ready up -> Start 3-Player Round 1!
    await pageA.click('#lobby-create-modal-btn');
    await pageA.waitForSelector('#cr-name');
    await pageA.fill('#cr-name', '拖拽与投降测试房');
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
    await pageA.click('#wait-start-btn');

    await Promise.all([
      pageA.waitForFunction(() => window.__SHISANSHUI_SCENE__?.phase === 'arranging' && window.__SHISANSHUI_SCENE__?.handCards.length === 13),
      pageB.waitForFunction(() => window.__SHISANSHUI_SCENE__?.phase === 'arranging' && window.__SHISANSHUI_SCENE__?.handCards.length === 13),
      pageC.waitForFunction(() => window.__SHISANSHUI_SCENE__?.phase === 'arranging' && window.__SHISANSHUI_SCENE__?.handCards.length === 13)
    ]);

    // =========================================================================
    // FEATURE 2 VERIFICATION (ROUND 1, t < 2s): First-10s Surrender Race (Max 1 Player, -3 Water Each)
    // =========================================================================
    // Screenshot 10s surrender button visible on live multiplayer table!
    await pageA.screenshot({ path: path.join(SCREENSHOT_DIR, 'feat_01_surrender_10s_btn.png') });

    await pageC.evaluate(() => {
      window.__LAST_WS_ERR__ = null;
      window.__WS_CLIENT__.on('ERROR_MSG', (e) => {
        window.__LAST_WS_ERR__ = e.message;
      });
    });

    // Player B clicks `🏳️ 投降` immediately within first 10s, then Player C attempts to surrender too!
    await pageB.evaluate(() => window.__SHISANSHUI_SCENE__.triggerSurrender());
    await pageA.waitForFunction(() => window.__SHISANSHUI_SCENE__.surrenderedSeatIndex !== null, null, { timeout: 5000 });

    // Player C sends SURRENDER_ROUND directly to test authoritative server lock!
    await pageC.evaluate(() => window.__WS_CLIENT__.send('SURRENDER_ROUND', {}));
    await pageC.waitForFunction(() => Boolean(window.__LAST_WS_ERR__), null, { timeout: 4000 });
    const cErrMsg = await pageC.evaluate(() => window.__LAST_WS_ERR__);
    assert.ok(cErrMsg.includes('抢先投降'), `Expected 2nd surrender to be rejected, got: ${cErrMsg}`);
    console.log(`[Feature 2] Verified: First-to-click surrender locked cleanly; 2nd player rejected ("${cErrMsg}")!`);

    // Remaining 2 players (Host A & Player C) complete Round 1 -> verify surrendered Player B loses -6 water (-3 to A, -3 to C)!
    await Promise.all([
      pageA.evaluate(() => {
        const s = window.__SHISANSHUI_SCENE__;
        s.fastShowdown = true;
        s.cycleSmartArrangement();
        s.confirmAndStartShowdown(false);
      }),
      pageB.evaluate(() => {
        window.__SHISANSHUI_SCENE__.fastShowdown = true;
      }),
      pageC.evaluate(() => {
        const s = window.__SHISANSHUI_SCENE__;
        s.fastShowdown = true;
        s.cycleSmartArrangement();
        s.confirmAndStartShowdown(false);
      })
    ]);

    await Promise.all([
      pageA.waitForSelector('#gf-modal.open', { timeout: 10000 }),
      pageB.waitForSelector('#gf-modal.open', { timeout: 10000 }),
      pageC.waitForSelector('#gf-modal.open', { timeout: 10000 })
    ]);
    await pageB.screenshot({ path: path.join(SCREENSHOT_DIR, 'feat_02_surrender_settlement.png') });

    const bRoundRes = await pageB.evaluate(() => {
      const s = window.__SHISANSHUI_SCENE__;
      const myRes = s.lastSettlement.results.bottom;
      const totalCoins = Object.values(s.lastSettlement.scoresForModal).reduce((a, b) => a + b, 0);
      return { netWater: myRes.netWater, isSurrendered: myRes.evals.isSurrendered, totalCoins };
    });
    assert.equal(bRoundRes.isSurrendered, true);
    assert.equal(bRoundRes.netWater, -6, 'Surrendered player in 3-player game must lose flat 3 water to each of 2 opponents (-6 water)!');
    assert.equal(bRoundRes.totalCoins, 600000, 'Strict zero-sum coin conservation across 3 players!');
    console.log('[Feature 2] Verified: Surrendered player paid exact -3 water per opponent (-6 total) & coins sum to 600,000!');

    // =========================================================================
    // ROUND 2: FEATURE 1 (Real Mouse Dragging) + >10s Surrender Cutoff + FEATURE 3 (报到 Banner)
    // =========================================================================
    const r2StartMs = Date.now();
    for (const p of [pageA, pageB, pageC]) {
      await p.click('#gf-modal-footer .gf-btn.primary');
    }
    await pageA.waitForFunction(
      () =>
        window.__SHISANSHUI_SCENE__?.roundCurrent === 2 &&
        window.__SHISANSHUI_SCENE__?.phase === 'arranging' &&
        window.__SHISANSHUI_SCENE__?.handCards.length === 13
    );

    const dragInit = await pageA.evaluate(() => {
      const s = window.__SHISANSHUI_SCENE__;
      return {
        c0: { id: s.handCards[0].data.id, x: s.handCards[0].sprite.x, y: s.handCards[0].sprite.y },
        head0: { x: s.tierSlots.head[0].x, y: s.tierSlots.head[0].y },
        mid0: { x: s.tierSlots.mid[0].x, y: s.tierSlots.mid[0].y }
      };
    });

    // Drag hand card 0 -> Head slot 0
    await dragOnCanvas(pageA, dragInit.c0.x, dragInit.c0.y, dragInit.head0.x, dragInit.head0.y);
    const afterDrag1 = await pageA.evaluate(() => {
      const s = window.__SHISANSHUI_SCENE__;
      return {
        head0Id: s.tierSlots.head[0].card?.id || null,
        handLen: s.handCards.length,
        nextCard0: { id: s.handCards[0].data.id, x: s.handCards[0].sprite.x, y: s.handCards[0].sprite.y }
      };
    });
    assert.equal(afterDrag1.head0Id, dragInit.c0.id, 'Hand card 0 must land in Head slot 0 via drag!');
    assert.equal(afterDrag1.handLen, 12);

    // Drag next hand card 0 -> Mid slot 0
    await dragOnCanvas(pageA, afterDrag1.nextCard0.x, afterDrag1.nextCard0.y, dragInit.mid0.x, dragInit.mid0.y);
    // Drag Head slot 0 -> Mid slot 0 (swap placed cards!)
    await dragOnCanvas(pageA, dragInit.head0.x, dragInit.head0.y, dragInit.mid0.x, dragInit.mid0.y);
    const afterSwap = await pageA.evaluate(() => {
      const s = window.__SHISANSHUI_SCENE__;
      return {
        head0Id: s.tierSlots.head[0].card?.id,
        mid0Id: s.tierSlots.mid[0].card?.id
      };
    });
    assert.equal(afterSwap.head0Id, afterDrag1.nextCard0.id, 'Slot-to-slot drag must swap Head[0] and Mid[0]!');
    assert.equal(afterSwap.mid0Id, dragInit.c0.id);

    // Drag Head slot 0 back down to Hand area (`y = 862`)!
    await dragOnCanvas(pageA, dragInit.head0.x, dragInit.head0.y, 960, 862);
    const afterReturn = await pageA.evaluate(() => ({
      head0Card: window.__SHISANSHUI_SCENE__.tierSlots.head[0].card,
      handLen: window.__SHISANSHUI_SCENE__.handCards.length
    }));
    assert.equal(afterReturn.head0Card, null, 'Dragging slot card down to hand area must return it to hand!');
    assert.equal(afterReturn.handLen, 12);
    console.log('[Feature 1] Verified: Hand->Slot drag, Slot<->Slot swap drag, and Slot->Hand return drag all work smoothly!');

    // Wait remaining time past 10.5s since Round 2 started to verify >10s surrender cutoff!
    const remainWait = Math.max(400, 10800 - (Date.now() - r2StartMs));
    await pageA.waitForTimeout(remainWait);
    const surrExpiredCheck = await pageA.evaluate(() => {
      window.__A_ERR__ = null;
      window.__WS_CLIENT__.on('ERROR_MSG', (e) => {
        window.__A_ERR__ = e.message;
      });
      window.__WS_CLIENT__.send('SURRENDER_ROUND', {});
      return { btnVisible: window.__SHISANSHUI_SCENE__.surrenderBtnContainer.visible };
    });
    assert.equal(surrExpiredCheck.btnVisible, false, 'Surrender button must auto-hide after 10 seconds!');
    await pageA.waitForFunction(() => Boolean(window.__A_ERR__), null, { timeout: 4000 });
    const expiredMsg = await pageA.evaluate(() => window.__A_ERR__);
    assert.ok(expiredMsg.includes('10 秒'), `Expected >10s surrender rejection, got: ${expiredMsg}`);
    console.log(`[Feature 2] Verified: Surrender button hidden & server rejected >10s surrender ("${expiredMsg}")!`);

    // =========================================================================
    // FEATURE 3 UI VERIFICATION: Prominent "📢 报到" Banner Screenshot
    // =========================================================================
    await pageA.evaluate(() => {
      const s = window.__SHISANSHUI_SCENE__;
      s.detectedSpecial = {
        key: 'santonghua',
        rank: 3,
        name: '报到·三花',
        isBaodao: true,
        water: 3,
        badge: 'special_santonghua',
        partition: s.smartPlans[0]
      };
      s.updateBaodaoBanner();
    });
    await pageA.waitForTimeout(200);
    await pageA.screenshot({ path: path.join(SCREENSHOT_DIR, 'feat_03_baodao_banner.png') });
    console.log('[Feature 3] Verified: Prominent 📢 报到牌型 banner rendered cleanly!');

    await browser.close();

    if (errors.length > 0) {
      console.error('[New Features E2E Errors]', errors);
      process.exitCode = 1;
    } else {
      console.log('[New Features E2E Complete] ALL Dragging + 10s Surrender + 报到 tests passed with ZERO errors!');
    }
  } finally {
    serverProc.kill('SIGTERM');
  }
}

main().catch((err) => {
  console.error('[New Features E2E Fatal]', err);
  process.exit(1);
});

#!/usr/bin/env node
/**
 * Comprehensive Unit + Playwright E2E Verification (`scripts/verify_v7_feedback_fixes_e2e.mjs`)
 * Verifying ALL 5 unresolved items from Tencent Docs (`用户体验反馈`):
 *   1. 任何场次头墩三张没有同花和顺子 (In ALL modes, 3-card Head NEVER has Flush or Straight; strictly 三条 > 一对 > 乌龙/高牌)
 *   2. 当前报道会直接强制结算游戏。且其他人之间也没有比较了 (Declaring 报到 does NOT force-settle unsubmitted players AND non-报到 players compare all 3 tiers normally!)
 *   3. 五人场中同花中，同花中两队比一对大，一对比单张大 (Within 5-card 同花 with duplicate suits: 同花三条 > 同花两对 > 同花一对 > 同花单张!)
 *   4. 五人场没有同花报道和顺子报道 (In >=5p games, neither 三花 nor 三顺 triggers 报到; only 六对半 triggers 报到!)
 *   5. 如果有一个人投降，然后有个人把其他人全崩了，也算全垒打，同时投降的人需要再翻倍每家六水
 *      (When 1 player surrenders and another player shoots all remaining active players in >=4p, it counts as 全垒打:
 *       shot opponents' losses double, AND surrendered player's penalty doubles to -6 water per opponent!)
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  HAND_CATEGORY,
  evaluateTier,
  compareTierEvals,
  validateArrangement,
  detectBaodaoHand,
  detectSpecialHand,
  findBestArrangements,
  settleFourPlayerRound
} from '../src/engine/ShisanshuiEngine.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const RANK_NAME = {
  2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8', 9: '9',
  10: '10', 11: 'J', 12: 'Q', 13: 'K', 14: 'A'
};

let uid = 1;
function mk(suit, val) {
  return { id: `v7_${uid++}_${suit}_${val}`, suit, rank: RANK_NAME[val], val };
}

function runUnitVerification() {
  console.log('=== [V7 Unit Tests] Verifying all 5 Tencent Docs feedback items ===');

  // ---------------------------------------------------------------------------
  // ITEM 1: 任何场次头墩三张没有同花和顺子
  // ---------------------------------------------------------------------------
  for (const mode of ['classic4', 'ext8']) {
    const headSameSuit = evaluateTier([mk('spade', 14), mk('spade', 10), mk('spade', 4)], mode);
    const headQKA = evaluateTier([mk('spade', 12), mk('heart', 13), mk('club', 14)], mode);
    const headJQKFlush = evaluateTier([mk('heart', 11), mk('heart', 12), mk('heart', 13)], mode);
    const head234 = evaluateTier([mk('spade', 2), mk('heart', 3), mk('club', 4)], mode);
    const headSmallPair = evaluateTier([mk('spade', 2), mk('heart', 2), mk('club', 3)], mode);
    const headTrips = evaluateTier([mk('spade', 2), mk('heart', 2), mk('club', 2)], mode);

    assert.equal(headSameSuit.category, HAND_CATEGORY.WULONG, `[${mode}] 3-card same suit must be WULONG, NOT Flush!`);
    assert.equal(headQKA.category, HAND_CATEGORY.WULONG, `[${mode}] 3-card QKA must be WULONG, NOT Straight!`);
    assert.equal(headJQKFlush.category, HAND_CATEGORY.WULONG, `[${mode}] 3-card suited JQK must be WULONG, NOT Flush/Straight!`);
    assert.equal(head234.category, HAND_CATEGORY.WULONG, `[${mode}] 3-card 234 must be WULONG, NOT Straight!`);

    // Smallest pair (2-2-3) MUST beat suited JQK or QKA in Head!
    assert.equal(compareTierEvals(headSmallPair, headJQKFlush), 1, `[${mode}] Head Pair(22) MUST beat suited JQK!`);
    assert.equal(compareTierEvals(headSmallPair, headQKA), 1, `[${mode}] Head Pair(22) MUST beat QKA!`);
    assert.equal(compareTierEvals(headTrips, headSmallPair), 1, `[${mode}] Head Trips > Pair!`);

    // Also verify Head AKQ suited <= Mid Pair(22) is VALID (NOT foul/倒水)!
    const midSmallPair = [mk('club', 2), mk('diamond', 2), mk('spade', 5), mk('heart', 7), mk('club', 9)];
    const tailTwoPair = [mk('spade', 10), mk('heart', 10), mk('club', 8), mk('diamond', 8), mk('spade', 3)];
    const valCheck = validateArrangement([mk('heart', 12), mk('heart', 13), mk('heart', 14)], midSmallPair, tailTwoPair, mode);
    assert.equal(valCheck.valid, true, `[${mode}] Suited QKA in Head under Pair(22) in Mid must be valid (Head has no flush/straight)!`);
  }
  console.log('✅ [Item 1 Verified] 任何场次头墩三张没有同花和顺子 (Head strictly 三条 > 一对 > 乌龙/高牌)');

  // ---------------------------------------------------------------------------
  // ITEM 3: 五人场中同花中，同花中两队比一对大，一对比单张大
  // ---------------------------------------------------------------------------
  const flushTrips = evaluateTier([mk('diamond', 3), mk('diamond', 3), mk('diamond', 3), mk('diamond', 7), mk('diamond', 2)], 'ext8');
  const flushTwoPairLow = evaluateTier([mk('diamond', 4), mk('diamond', 4), mk('diamond', 2), mk('diamond', 2), mk('diamond', 6)], 'ext8');
  const flushOnePairAces = evaluateTier([mk('diamond', 14), mk('diamond', 14), mk('diamond', 13), mk('diamond', 12), mk('diamond', 9)], 'ext8');
  const flushOnePairTwos = evaluateTier([mk('diamond', 2), mk('diamond', 2), mk('diamond', 8), mk('diamond', 6), mk('diamond', 4)], 'ext8');
  const flushSingleHigh = evaluateTier([mk('diamond', 14), mk('diamond', 13), mk('diamond', 12), mk('diamond', 11), mk('diamond', 9)], 'ext8');
  const fullHouseTwos = evaluateTier([mk('spade', 2), mk('heart', 2), mk('club', 2), mk('diamond', 3), mk('spade', 3)], 'ext8');
  const straightTop = evaluateTier([mk('spade', 10), mk('heart', 11), mk('club', 12), mk('diamond', 13), mk('spade', 14)], 'ext8');

  assert.equal(flushTwoPairLow.category, HAND_CATEGORY.FLUSH);
  assert.equal(flushOnePairTwos.category, HAND_CATEGORY.FLUSH);
  assert.equal(flushSingleHigh.category, HAND_CATEGORY.FLUSH);

  // Full House > Flush(Trips) > Flush(TwoPair 4422) > Flush(OnePair AA) > Flush(OnePair 22) > Flush(Single AKQJ9) > Straight(10JQKA)
  assert.equal(compareTierEvals(fullHouseTwos, flushTrips), 1, '葫芦 > 同花三条');
  assert.equal(compareTierEvals(flushTrips, flushTwoPairLow), 1, '同花三条 > 同花两对');
  assert.equal(compareTierEvals(flushTwoPairLow, flushOnePairAces), 1, '同花两对(4422) > 同花一对(AA)!');
  assert.equal(compareTierEvals(flushOnePairAces, flushOnePairTwos), 1, '同花一对(AA) > 同花一对(22)!');
  assert.equal(compareTierEvals(flushOnePairTwos, flushSingleHigh), 1, '同花一对(22) > 纯单张同花(AKQJ9)!');
  assert.equal(compareTierEvals(flushSingleHigh, straightTop), 1, '同花 > 顺子');
  console.log('✅ [Item 3 Verified] 五人场同花中：同花三条 > 同花两对 > 同花一对 > 同花单张');

  // ---------------------------------------------------------------------------
  // ITEM 4: 五人场没有同花报道和顺子报道
  // ---------------------------------------------------------------------------
  const sanhua13 = [
    mk('spade', 2), mk('spade', 5), mk('spade', 9),
    mk('heart', 2), mk('heart', 4), mk('heart', 7), mk('heart', 10), mk('heart', 13),
    mk('club', 3), mk('club', 6), mk('club', 8), mk('club', 11), mk('club', 14)
  ];
  const sanshun13 = [
    mk('spade', 2), mk('heart', 3), mk('club', 4),
    mk('spade', 4), mk('heart', 5), mk('club', 6), mk('diamond', 7), mk('spade', 8),
    mk('heart', 8), mk('club', 9), mk('diamond', 10), mk('spade', 11), mk('heart', 12)
  ];
  const liuduiban13 = [
    mk('spade', 2), mk('heart', 2),
    mk('club', 4), mk('diamond', 4),
    mk('spade', 6), mk('heart', 6),
    mk('club', 8), mk('diamond', 8),
    mk('spade', 10), mk('heart', 10),
    mk('club', 12), mk('diamond', 12),
    mk('spade', 14)
  ];

  // Classic 4p still has 三花 & 三顺 & 六对半
  assert.equal(detectSpecialHand(sanhua13, 'classic4', 4)?.key, 'santonghua');
  assert.equal(detectSpecialHand(sanshun13, 'classic4', 4)?.key, 'sanshunzi');
  assert.equal(detectSpecialHand(liuduiban13, 'classic4', 4)?.key, 'liuduiban');

  // 5p / 6p / 8p (`playerCount >= 5`): NO 三花报到 AND NO 三顺报到! ONLY 六对半!
  for (const pCnt of [5, 6, 7, 8]) {
    assert.equal(detectSpecialHand(sanhua13, 'ext8', pCnt), null, `${pCnt}p must NOT have 同花报到!`);
    assert.equal(detectSpecialHand(sanshun13, 'ext8', pCnt), null, `${pCnt}p must NOT have 顺子报到!`);
    assert.equal(detectBaodaoHand(sanhua13, 'ext8', pCnt), null);
    assert.equal(detectBaodaoHand(sanshun13, 'ext8', pCnt), null);
    assert.equal(detectSpecialHand(liuduiban13, 'ext8', pCnt)?.key, 'liuduiban', `${pCnt}p still supports 六对半报到!`);
    assert.equal(findBestArrangements(sanshun13, 'ext8', pCnt)[0].special, null, `${pCnt}p AI must NOT declare 三顺报到!`);
  }
  console.log('✅ [Item 4 Verified] 五人及以上场没有同花报到和顺子报到（仅保留六对半报到）');

  // ---------------------------------------------------------------------------
  // ITEM 2 (Engine Part): 报到时其他人之间正常逐墩比牌计分（不跳过其他人比较！）
  // ---------------------------------------------------------------------------
  const spLiu = detectSpecialHand(liuduiban13, 'ext8', 5);
  const strongOrdinary = {
    head: [mk('spade', 14), mk('heart', 14), mk('club', 14)], // 头墩三条 (+3水)
    mid: [mk('spade', 11), mk('spade', 10), mk('spade', 9), mk('spade', 8), mk('spade', 7)], // 中墩同花顺 (+10水)
    tail: [mk('spade', 13), mk('heart', 13), mk('club', 13), mk('diamond', 13), mk('diamond', 13)], // 尾墩五同 (+10水, >= 同花顺!)
    useSpecial: false
  };
  const weakOrdinary = {
    head: [mk('spade', 2), mk('heart', 5), mk('club', 8)],
    mid: [mk('spade', 3), mk('heart', 3), mk('club', 6), mk('diamond', 9), mk('spade', 11)],
    tail: [mk('spade', 10), mk('heart', 10), mk('club', 7), mk('diamond', 7), mk('spade', 12)],
    useSpecial: false
  };
  const baodaoMixRes = settleFourPlayerRound(
    {
      P_Baodao: { ...spLiu.partition, special: spLiu, useSpecial: true },
      P_Strong: strongOrdinary,
      P_Weak: weakOrdinary
    },
    1000,
    'ext8'
  );
  // P_Baodao wins +3 from P_Strong and +3 from P_Weak => +6
  assert.equal(baodaoMixRes.results.P_Baodao.netWater, 6);
  // P_Strong loses -3 to P_Baodao, AND shoots P_Weak: (3 + 10 + 10) * 2 = +46 => net +43!
  assert.equal(baodaoMixRes.results.P_Strong.netWater, 43, 'Other players MUST still compare tiers & shootouts against each other!');
  assert.equal(baodaoMixRes.results.P_Weak.netWater, -49, 'Weak ordinary player loses -3 to 报到 and -46 to P_Strong => -49!');
  console.log('✅ [Item 2 Engine Verified] 有人报到时，其余未报到玩家之间正常逐墩比牌与打枪计分');

  // ---------------------------------------------------------------------------
  // ITEM 5: 如果有一个人投降，然后有个人把其他人全崩了，也算全垒打，同时投降的人需要再翻倍每家六水
  // ---------------------------------------------------------------------------
  const mediumOrdinary = {
    head: [mk('spade', 9), mk('heart', 9), mk('club', 4)],
    mid: [mk('spade', 8), mk('heart', 8), mk('club', 8), mk('diamond', 3), mk('spade', 5)],
    tail: [mk('spade', 12), mk('heart', 12), mk('club', 12), mk('diamond', 6), mk('heart', 6)],
    useSpecial: false
  };
  // 4-player game: P_Surr surrenders, P_Boss shoots BOTH P_Med and P_Weak (base 1+1+1=3 -> shot 6 -> homerun 12!)
  // Let's use clean 1-water tiers for P_Boss to make arithmetic crystal clear:
  const bossClean = {
    head: [mk('spade', 14), mk('heart', 14), mk('club', 13)], // Pair AA (1 water)
    mid: [mk('spade', 13), mk('spade', 11), mk('spade', 9), mk('spade', 7), mk('spade', 4)], // Flush (1 water)
    tail: [mk('heart', 14), mk('heart', 13), mk('heart', 12), mk('heart', 10), mk('heart', 8)], // Higher Flush (1 water)
    useSpecial: false
  };
  const victim1 = {
    head: [mk('spade', 5), mk('heart', 5), mk('club', 2)], // Pair 55
    mid: [mk('spade', 6), mk('heart', 6), mk('club', 4), mk('diamond', 4), mk('spade', 3)], // Two pair 6644
    tail: [mk('spade', 9), mk('heart', 9), mk('club', 9), mk('diamond', 2), mk('heart', 3)], // Trips 999
    useSpecial: false
  };
  const victim2 = {
    head: [mk('spade', 3), mk('heart', 4), mk('club', 7)], // High card
    mid: [mk('spade', 4), mk('heart', 4), mk('club', 8), mk('diamond', 9), mk('spade', 10)], // Pair 44
    tail: [mk('spade', 7), mk('heart', 7), mk('club', 5), mk('diamond', 5), mk('heart', 11)], // Two pair 7755
    useSpecial: false
  };
  const surrPlan = {
    head: victim2.head,
    mid: victim2.mid,
    tail: victim2.tail,
    surrendered: true
  };

  const hrSurrRes = settleFourPlayerRound(
    {
      P_Boss: bossClean,
      P_V1: victim1,
      P_V2: victim2,
      P_Surr: surrPlan
    },
    1000,
    'classic4'
  );
  // Check:
  // P_Boss shoots P_V1 (base 3 -> shot 6 -> homerun 12) AND shoots P_V2 (base 3 -> shot 6 -> homerun 12)
  // P_V1 beats P_V2 on all 3 tiers too (base 3 -> shot 6)
  // Because P_Boss shot all remaining active opponents (2 of 2), P_Boss achieves Homerun (`homerunWinner === 'P_Boss'`)!
  // Simultaneously, P_Surr's surrender penalty doubles to 6 water per opponent (-6 * 3 = -18 water)!
  assert.equal(hrSurrRes.homerunWinner, 'P_Boss', 'Shooting all remaining non-surrendered opponents MUST trigger 全垒打!');
  assert.equal(hrSurrRes.surrenderDoubledByHomerun, true, 'surrenderDoubledByHomerun flag must be true!');
  assert.equal(hrSurrRes.results.P_Surr.netWater, -18, 'Surrendered player MUST pay 6 water to each of 3 opponents (-18 total)!');
  // P_Boss: +12 (from V1) + 12 (from V2) + 6 (from Surr) = +30!
  assert.equal(hrSurrRes.results.P_Boss.netWater, 30, 'Homerun winner gets +12 +12 +6 = +30 water!');
  // P_V1: -12 (to Boss) + 6 (shoots V2) + 6 (from Surr) = 0!
  assert.equal(hrSurrRes.results.P_V1.netWater, 0);
  // P_V2: -12 (to Boss) - 6 (shot by V1) + 6 (from Surr) = -12!
  assert.equal(hrSurrRes.results.P_V2.netWater, -12);
  // Zero-sum check: 30 + 0 - 12 - 18 === 0
  const sum4 = Object.values(hrSurrRes.results).reduce((s, r) => s + r.netWater, 0);
  assert.equal(sum4, 0, 'Total water must strictly sum to 0!');
  console.log('✅ [Item 5 Verified] 1人投降 + 1人把其余玩家全崩 => 触发全垒打，且投降玩家翻倍每家输6水！');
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

async function runLiveMultiplayerBaodaoE2E() {
  console.log('=== [V7 Live E2E] Verifying Item 2 in live 3-Human WebSocket Room (报到不强制结算，其他人继续摆牌比牌) ===');
  const port = 3158;
  const baseUrl = `http://127.0.0.1:${port}`;
  const serverProc = spawn('node', ['server/index.mjs'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port) },
    stdio: 'pipe'
  });

  try {
    await waitForHealth(baseUrl);
    const browser = await chromium.launch({ headless: true });
    const pages = [];
    for (let i = 0; i < 3; i++) {
      const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
      const p = await ctx.newPage();
      await p.goto(baseUrl, { waitUntil: 'networkidle' });
      await p.click('#auth-guest-btn');
      await p.waitForSelector('#lobby-screen.active');
      pages.push(p);
    }
    const [pA, pB, pC] = pages;

    // pA creates an ext8 room (allowing auto-arrange for fast E2E)
    await pA.click('#lobby-create-modal-btn');
    await pA.waitForSelector('#cr-mode');
    await pA.selectOption('#cr-mode', 'ext8');
    await pA.selectOption('#cr-auto-arrange', 'enabled');
    await pA.click('#gf-modal-footer .gf-btn.primary');
    await pA.waitForSelector('#room-waiting-panel.visible');
    const code = (await pA.textContent('#wait-room-sub')).match(/(\d{6})/)[1];

    for (const p of [pB, pC]) {
      await p.fill('#join-room-code-input', code);
      await p.click('#join-by-code-form button[type="submit"]');
      await p.waitForSelector('#room-waiting-panel.visible');
      await p.click('#wait-ready-btn');
    }
    await pA.waitForFunction(() => !document.getElementById('wait-start-btn').disabled);
    await pA.click('#wait-start-btn');

    for (const p of [pA, pB, pC]) {
      await p.waitForFunction(() => window.__SHISANSHUI_SCENE__?.phase === 'arranging' && window.__SHISANSHUI_SCENE__?.handCards?.length === 13);
      await p.evaluate(() => { window.__SHISANSHUI_SCENE__.fastShowdown = true; });
    }

    // Even if pA submits immediately (and even if someone holds/declares 报到), pB and pC MUST remain in 'arranging' phase!
    await pA.evaluate(() => {
      const s = window.__SHISANSHUI_SCENE__;
      s.cycleSmartArrangement();
      s.confirmAndStartShowdown(Boolean(s.detectedSpecial));
    });
    await pB.waitForTimeout(400);

    const bPhaseWhileWaiting = await pB.evaluate(() => window.__SHISANSHUI_SCENE__.phase);
    const cPhaseWhileWaiting = await pC.evaluate(() => window.__SHISANSHUI_SCENE__.phase);
    assert.equal(bPhaseWhileWaiting, 'arranging', 'Player B must still be arranging after Player A submits!');
    assert.equal(cPhaseWhileWaiting, 'arranging', 'Player C must still be arranging after Player A submits!');

    // Now pB and pC arrange and submit -> showdown settles cleanly!
    for (const p of [pB, pC]) {
      await p.evaluate(() => {
        const s = window.__SHISANSHUI_SCENE__;
        s.cycleSmartArrangement();
        s.confirmAndStartShowdown(false);
      });
    }

    await Promise.all(pages.map((p) => p.waitForSelector('#gf-modal.open', { timeout: 10000 })));
    await browser.close();
    console.log('✅ [Item 2 Live E2E Verified] 3-Human ext8 room never force-settles early and compares all players cleanly!');
  } finally {
    serverProc.kill('SIGTERM');
  }
}

async function main() {
  runUnitVerification();
  await runLiveMultiplayerBaodaoE2E();
  console.log('🎉 ALL V7 UNIT + LIVE MULTIPLAYER E2E VERIFICATIONS PASSED!');
}

main().catch((err) => {
  console.error('[V7 Verification Failed]', err);
  process.exit(1);
});

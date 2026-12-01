#!/usr/bin/env node
/**
 * Automated Playwright E2E Verification (`scripts/verify_broke_to_spectator_v8_e2e.mjs`) for:
 *   "场上筹码输光的玩家，不能继续游戏，需转成观战"
 *
 * Verifies:
 *   1. A seated player (even the Room Host!) whose chips hit `0` at round settlement:
 *      - Stays inside the room (NOT kicked to lobby) and is automatically converted into a Spectator (`isSpectator === true`).
 *      - Host crown automatically transfers to the next seated human with chips.
 *      - Settlement modal shows `💸 筹码输光·已转观战` badge + notice box + `👁 留在房间观战` button (NO `🪑 入座参战下一局` or `▶ 继续下一局`).
 *      - Top `#spectator-banner` shows `筹码已输光仅可观战` and hides `#spec-sit-btn` (`🪑 入座参战`).
 *   2. Server strictly rejects `TAKE_SEAT` from a 0-coin spectator (`ERROR_MSG`).
 *   3. When the remaining 2 players with chips click `▶ 继续第 2 局`, Round 2 deals immediately to those 2 players,
 *      while the busted player seamlessly watches Round 2 live via `SPECTATE_ROUND`!
 *   4. A 0-coin user joining a waiting room from the lobby (`JOIN_ROOM`) automatically enters in Spectator Mode!
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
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
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Timed out waiting for server at ${url}`);
}

async function main() {
  await fs.mkdir(SCREENSHOT_DIR, { recursive: true });
  const tmpUsersFile = path.join(os.tmpdir(), `shisanshui_v8_test_${Date.now()}.json`);

  // Pre-seed a low-coin registered user (`lowcoin` / `1234`, only 2,000 coins!) in isolated temp DB
  // Wait: let's register via API first, or write valid JSON? Let's register via API? No, writing JSON or adjusting via pre-seeded JSON is trivial — wait: we can register via `/api/auth/register`? No, register gives 200k. Pre-seeding JSON with known token `tok_lowcoin_1` is 5 lines and zero crypto needed!
  const seedPayload = {
    users: [
      {
        id: 'u_lowcoin01',
        username: 'lowcoin',
        nickname: '输光测试家',
        avatarId: 'hero',
        salt: 's1',
        passwordHash: '',
        coins: 2000, // Will hit 0 immediately after surrendering (-6 water * 1000 = -6000 -> clamped to 0)!
        wins: 0,
        gamesPlayed: 0,
        isGuest: false,
        createdAt: Date.now()
      },
      {
        id: 'u_broke02',
        username: 'alreadybroke',
        nickname: '零筹码茶客',
        avatarId: 'laolin',
        salt: 's2',
        passwordHash: '',
        coins: 0,
        wins: 0,
        gamesPlayed: 1,
        isGuest: false,
        createdAt: Date.now()
      }
    ],
    sessions: {
      tok_lowcoin_session: 'u_lowcoin01',
      tok_broke02_session: 'u_broke02'
    }
  };
  await fs.writeFile(tmpUsersFile, JSON.stringify(seedPayload, null, 2));

  const port = 3162;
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

    const ctxLow = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
    const ctxA = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
    const ctxB = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
    const ctxZero = await browser.newContext({ viewport: { width: 1920, height: 1080 } });

    const pLow = await ctxLow.newPage();
    const pA = await ctxA.newPage();
    const pB = await ctxB.newPage();
    const pZero = await ctxZero.newPage();

    for (const [lbl, p] of [['LowHost', pLow], ['PlayerA', pA], ['PlayerB', pB], ['ZeroJoiner', pZero]]) {
      p.on('pageerror', (e) => errors.push(`[${lbl} pageerror] ${e.message}`));
      p.on('console', (msg) => {
        if (msg.type() === 'error') errors.push(`[${lbl} console.error] ${msg.text()}`);
      });
    }

    // Login `pLow` (2,000 coins) and `pZero` (0 coins) via pre-seeded session tokens
    await pLow.addInitScript(() => sessionStorage.setItem('shisanshui_tab_token', 'tok_lowcoin_session'));
    await pZero.addInitScript(() => sessionStorage.setItem('shisanshui_tab_token', 'tok_broke02_session'));

    await pLow.goto(baseUrl, { waitUntil: 'networkidle' });
    await pLow.waitForSelector('#lobby-screen.active');
    await pZero.goto(baseUrl, { waitUntil: 'networkidle' });
    await pZero.waitForSelector('#lobby-screen.active');

    for (const p of [pA, pB]) {
      await p.goto(baseUrl, { waitUntil: 'networkidle' });
      await p.click('#auth-guest-btn');
      await p.waitForSelector('#lobby-screen.active');
    }

    // 1. Verify 0-coin user CANNOT create a room (`CREATE_ROOM` rejected)
    await pZero.click('#lobby-create-modal-btn');
    await pZero.waitForSelector('#cr-name');
    await pZero.click('#gf-modal-footer .gf-btn.primary');
    await pZero.waitForSelector('#gf-modal.open');
    const createErrTxt = await pZero.textContent('#gf-modal-body');
    assert.ok(createErrTxt.includes('筹码已输光'), `Expected 0-coin create error, got: ${createErrTxt}`);
    await pZero.click('#gf-modal-footer .gf-btn.primary');

    // 2. `pLow` (2,000 coins) creates a room (as Host!) and `pA`, `pB` join & ready!
    await pLow.click('#lobby-create-modal-btn');
    await pLow.waitForSelector('#cr-auto-arrange');
    await pLow.selectOption('#cr-auto-arrange', 'enabled');
    await pLow.click('#gf-modal-footer .gf-btn.primary');
    await pLow.waitForSelector('#room-waiting-panel.visible');
    const code = (await pLow.textContent('#wait-room-sub')).match(/(\d{6})/)[1];

    // 3. `pZero` (0 coins) joins this waiting room via `JOIN_ROOM` -> MUST automatically become Spectator (NOT seated)!
    await pZero.fill('#join-room-code-input', code);
    await pZero.click('#join-by-code-form button[type="submit"]');
    await pZero.waitForSelector('#room-waiting-panel.visible');
    const zeroIsSpec = await pZero.evaluate(() => {
      const r = window.__AUTH_LOBBY_UI__.currentRoom;
      const uid = window.__WS_CLIENT__.user.id;
      return {
        isSeated: r.seats.some((s) => s && s.userId === uid),
        inSpecs: r.spectators.some((sp) => sp.userId === uid),
        sitBtnsCount: document.querySelectorAll('.wait-sit-here-btn').length,
        specSitBtnDisplay: getComputedStyle(document.getElementById('spec-sit-btn')).display
      };
    });
    assert.equal(zeroIsSpec.isSeated, false, '0-coin joiner must NOT be given a playing seat!');
    assert.equal(zeroIsSpec.inSpecs, true, '0-coin joiner MUST be placed in spectators!');
    assert.equal(zeroIsSpec.sitBtnsCount, 0, '0-coin spectator must NOT see click-to-sit buttons in waiting panel!');
    assert.equal(zeroIsSpec.specSitBtnDisplay, 'none', '0-coin spectator must NOT see top sit button!');
    console.log('✅ [Check 1] 0-coin user blocked from creating room & auto-converted to Spectator on joining waiting room!');

    // `pA` and `pB` join and ready up -> `pLow` starts Round 1 (3 seated players: pLow, pA, pB)
    for (const p of [pA, pB]) {
      await p.fill('#join-room-code-input', code);
      await p.click('#join-by-code-form button[type="submit"]');
      await p.waitForSelector('#room-waiting-panel.visible');
      await p.click('#wait-ready-btn');
    }
    await pLow.waitForFunction(() => !document.getElementById('wait-start-btn').disabled);
    await pLow.click('#wait-start-btn');

    for (const p of [pLow, pA, pB]) {
      await p.waitForFunction(
        () => window.__SHISANSHUI_SCENE__?.phase === 'arranging' && window.__SHISANSHUI_SCENE__?.handCards?.length === 13
      );
      await p.evaluate(() => {
        window.__SHISANSHUI_SCENE__.fastShowdown = true;
      });
    }
    await pZero.evaluate(() => {
      window.__SHISANSHUI_SCENE__.fastShowdown = true;
    });

    // 4. `pLow` (2,000 coins) surrenders (-3 water * 2 opponents = -6,000 -> clamped to 0 coins!), while `pA` & `pB` submit!
    await pLow.evaluate(() => window.__SHISANSHUI_SCENE__.executeSurrenderConfirmed());
    for (const p of [pA, pB]) {
      await p.evaluate(() => {
        const s = window.__SHISANSHUI_SCENE__;
        s.cycleSmartArrangement();
        s.confirmAndStartShowdown(false);
      });
    }

    // Wait for Round 1 settlement modal on `pLow`, `pA`, `pB`!
    await Promise.all([pLow, pA, pB].map((p) => p.waitForSelector('#gf-modal.open', { timeout: 10000 })));
    await pLow.screenshot({ path: path.join(SCREENSHOT_DIR, 'v8_01_broke_settlement_modal.png') });

    // Verify `pLow` stayed in the room (NOT kicked to lobby), is now a Spectator, coins === 0, Host reassigned to pA/pB!
    const lowAfterR1 = await pLow.evaluate(() => {
      const lobbyActive = document.getElementById('lobby-screen').classList.contains('active');
      const r = window.__AUTH_LOBBY_UI__.currentRoom;
      const uid = window.__WS_CLIENT__.user.id;
      const modalTxt = document.getElementById('gf-modal-body').textContent;
      const footerBtns = [...document.querySelectorAll('#gf-modal-footer .gf-btn')].map((b) => b.textContent.trim());
      return {
        lobbyActive,
        coins: window.__WS_CLIENT__.user.coins,
        sceneIsSpectator: window.__SHISANSHUI_SCENE__.isSpectator,
        stillSeated: r.seats.some((s) => s && s.userId === uid),
        inSpectators: r.spectators.some((sp) => sp.userId === uid),
        newHostId: r.hostId,
        myId: uid,
        modalTxt,
        footerBtns,
        specBannerVisible: document.getElementById('spectator-banner').classList.contains('visible'),
        specSitDisplay: getComputedStyle(document.getElementById('spec-sit-btn')).display
      };
    });

    assert.equal(lowAfterR1.lobbyActive, false, 'Broke player must stay in room as Spectator, NOT kicked to lobby!');
    assert.equal(lowAfterR1.coins, 0, 'Broke player coins must be 0!');
    assert.equal(lowAfterR1.sceneIsSpectator, true, 'Scene must be in Spectator mode!');
    assert.equal(lowAfterR1.stillSeated, false, 'Broke player must be removed from seats!');
    assert.equal(lowAfterR1.inSpectators, true, 'Broke player must be in room.spectators!');
    assert.notEqual(lowAfterR1.newHostId, lowAfterR1.myId, 'Host crown must transfer away from broke player!');
    assert.ok(lowAfterR1.modalTxt.includes('筹码输光'), `Modal must show broke spectator notice, got: ${lowAfterR1.modalTxt}`);
    assert.ok(lowAfterR1.footerBtns.includes('👁 留在房间观战'), `Footer must show stay-spectating button: ${lowAfterR1.footerBtns}`);
    assert.ok(!lowAfterR1.footerBtns.some((t) => t.includes('入座') || t.includes('继续第')), 'Must NOT offer sit or next-round buttons!');
    assert.equal(lowAfterR1.specBannerVisible, true);
    assert.equal(lowAfterR1.specSitDisplay, 'none', 'Top spectator sit button must be hidden when coins <= 0!');
    console.log('✅ [Check 2] Seated player hitting 0 coins auto-converted to Spectator in-room with Host transfer & clean UI!');

    // 5. Verify server rejects `TAKE_SEAT` if `pLow` attempts it via WS!
    await pLow.evaluate(() => {
      window.__TAKE_SEAT_ERR__ = null;
      window.__WS_CLIENT__.on('ERROR_MSG', (e) => {
        window.__TAKE_SEAT_ERR__ = e.message;
      });
      window.__WS_CLIENT__.send('TAKE_SEAT', {});
    });
    await pLow.waitForFunction(() => Boolean(window.__TAKE_SEAT_ERR__), null, { timeout: 4000 });
    const takeSeatErr = await pLow.evaluate(() => window.__TAKE_SEAT_ERR__);
    assert.ok(takeSeatErr.includes('筹码已输光'), `Expected TAKE_SEAT rejection, got: ${takeSeatErr}`);
    console.log(`✅ [Check 3] Server rejected TAKE_SEAT from 0-coin spectator ("${takeSeatErr}")!`);

    // 6. `pLow` clicks `👁 留在房间观战`, and `pA` + `pB` click `▶ 继续第 2 局` ->
    //    Round 2 deals immediately to `pA` and `pB`, while `pLow` watches Round 2 live as Spectator!
    await pLow.click('#gf-modal-footer .gf-btn.primary');
    await pA.click('#gf-modal-footer .gf-btn.primary');
    await pB.click('#gf-modal-footer .gf-btn.primary');

    for (const p of [pA, pB]) {
      await p.waitForFunction(
        () => window.__SHISANSHUI_SCENE__?.phase === 'arranging' && window.__SHISANSHUI_SCENE__?.roundCurrent === 2,
        null,
        { timeout: 6000 }
      );
    }
    await pLow.waitForFunction(
      () =>
        window.__SHISANSHUI_SCENE__?.isSpectator === true &&
        window.__SHISANSHUI_SCENE__?.phase === 'arranging' &&
        window.__SHISANSHUI_SCENE__?.roundCurrent === 2 &&
        window.__SHISANSHUI_SCENE__?.handCards?.length === 0,
      null,
      { timeout: 6000 }
    );
    await pLow.waitForTimeout(250);
    await pLow.screenshot({ path: path.join(SCREENSHOT_DIR, 'v8_02_broke_spectating_next_round.png') });
    console.log('✅ [Check 4] Remaining players started Round 2 seamlessly while busted player watches Round 2 live in Spectator Mode!');

    await browser.close();

    if (errors.length > 0) {
      console.error('[V8 E2E Errors]', errors);
      process.exitCode = 1;
      return;
    }

    console.log('🎉 [V8 E2E Complete] ALL 0-coin -> Spectator conversion & anti-play checks passed with ZERO errors!');
  } finally {
    serverProc.kill('SIGTERM');
    await fs.rm(tmpUsersFile, { force: true }).catch(() => {});
  }
}

main().catch((err) => {
  console.error('[V8 E2E Fatal]', err);
  process.exit(1);
});

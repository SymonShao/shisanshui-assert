import { SUIT_SYMBOL } from '../engine/ShisanshuiEngine.js';
import { soundFX } from '../audio/SoundManager.js';

/**
 * Web Modal & Asset Gallery Controller (`src/ui/WebOverlay.js`)
 * Provides rich HTML/CSS Guofeng dialogs over the Phaser 3 canvas:
 *   1. Authentic Fuzhou Shisanshui Rules & Scoring Reference
 *   2. Controls & Keyboard Shortcuts Help Dialog
 *   3. Game Settings (Sound Mute, Card Back Skin: Royal Blue vs Crimson Gold, Animation Speed, Tournament Reset)
 *   4. Round Showdown Scoreboard & 10-Round Standings Modal
 *   5. Interactive AI Asset Pipeline Gallery (inspects standalone WebP layers, 4x4 character sheets, and packed atlases!)
 */
export class WebOverlay {
  constructor(getScene) {
    this.getScene = getScene;
    this.backdrop = document.getElementById('gf-modal');
    this.titleEl = document.getElementById('gf-modal-title');
    this.bodyEl = document.getElementById('gf-modal-body');
    this.footerEl = document.getElementById('gf-modal-footer');
    this.closeBtn = document.getElementById('gf-modal-close');

    this.closeBtn.addEventListener('click', () => this.close());
    this.backdrop.addEventListener('click', (e) => {
      if (e.target === this.backdrop) this.close();
    });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.isOpen()) this.close();
    });
  }

  isOpen() {
    return this.backdrop.classList.contains('open');
  }

  open({ title, bodyHtml, footerButtons = [] }) {
    this.titleEl.innerHTML = title;
    this.bodyEl.innerHTML = bodyHtml;
    this.footerEl.innerHTML = '';

    footerButtons.forEach((btn) => {
      const el = document.createElement('button');
      el.className = `gf-btn ${btn.primary ? 'primary' : ''}`;
      el.textContent = btn.label;
      el.addEventListener('click', () => {
        soundFX.playCardClick();
        btn.onClick?.();
      });
      this.footerEl.appendChild(el);
    });

    this.backdrop.classList.add('open');
    window.__MOBILE_ADAPTER__?.refreshLayout();
  }

  close() {
    this.backdrop.classList.remove('open');
  }

  openRulesModal() {
    this.open({
      title: '📜 福建十三水 · 经典四人场 & 4～8人扩展场完整规则手册',
      bodyHtml: `
        <p style="margin-bottom:10px;">游戏提供 <strong>🏮 经典四人场（2～4人，52张）</strong> 与 <strong>🔥 4～8人扩展场（最多8人，每超4人额外加入1组13张重复花色副本：5人65张、6人78张、7人91张、8人104张）</strong> 两种模式。每人发 13 张牌分成三墩：<strong>头墩 3 张 ≤ 中墩 5 张 ≤ 尾墩 5 张</strong>。</p>
        <div class="rule-grid">
          <div class="rule-box">
            <h4>一、牌型大小与五同、同花比较</h4>
            <p style="font-size:13px;line-height:1.58;">
              • <strong>五张牌型</strong>：<strong>五同 &gt; 同花顺 &gt; 四条 &gt; 葫芦 &gt; 同花 &gt; 顺子 &gt; 三条 &gt; 两对 &gt; 一对 &gt; 高牌</strong><br/>
              • <strong>任何场次头墩三张</strong>：<strong>没有同花和顺子</strong>，严格按 <strong>三条 &gt; 一对 &gt; 乌龙/高牌</strong> 比较！<br/>
              • <strong>同花内部比较（5人及以上加色场）</strong>：同花中 <strong>三条 &gt; 两对 &gt; 一对 &gt; 单张</strong>。<br/>
              • <strong>五同加成</strong>：5人及以上启用五同（中/尾墩），<strong>所在墩对每家赢 10 水（中墩不翻倍）</strong>！
            </p>
          </div>
          <div class="rule-box">
            <h4>二、顺子大小铁律（A最大）</h4>
            <p style="font-size:13px;line-height:1.58;">
              • <strong>A=14 为最大点</strong>，五张顺子从大到小逐位比较：<br/>
              &nbsp;&nbsp;<code>10JQKA &gt; A2345 &gt; 9TJQK &gt; … &gt; 34567 &gt; 23456</code><br/>
              &nbsp;&nbsp;（<strong>10JQKA 最大，A2345 为第二大顺子，大于 23456！</strong>）
            </p>
          </div>
          <div class="rule-box">
            <h4>三、「报到」规则与继续比牌</h4>
            <p style="font-size:13px;line-height:1.58;">
              • <strong>经典4人场报到</strong>：<code>三花 &gt; 三顺 &gt; 六对半</code>；<strong>5人及以上场报到</strong>：<strong>没有同花报到和顺子报到，仅保留「六对半」</strong>（4人扩展房支持 <code>三顺 &gt; 六对半</code>）。<br/>
              • <strong>不强制结算</strong>：有人报到时<strong>不会直接强制结束牌局</strong>，其余未报到玩家继续正常摆牌，并在开牌时正常逐墩比牌与计分！
            </p>
          </div>
          <div class="rule-box">
            <h4>四、倒水打枪、投降与全垒打翻倍</h4>
            <p style="font-size:13px;line-height:1.58;">
              • <strong>⚠️ 倒水与打枪（2倍）</strong>：不限制倒水摆放；一旦倒水按被未倒水玩家打枪（2倍）结算。全垒打在打枪（×2）基础上再 ×2，总计 <strong>×4</strong>。<br/>
              • <strong>🏳️ 投降与全垒打联动</strong>：每局最多允许 1 人投降（默认向各家认输 <strong>3 水</strong>）；<strong>投降不阻断全垒打</strong>：房间总人数 ≥ 4 人且某玩家对其余所有参与常规比牌的对手（至少 2 家）全部打枪时，触发全垒打，此时<strong>投降玩家向在场其余每家的赔付再翻倍为每家 6 水</strong>！
            </p>
          </div>
        </div>
      `,
      footerButtons: [{ label: '明白了，返回牌桌', primary: true, onClick: () => this.close() }]
    });
  }

  openHelpModal() {
    this.open({
      title: '💡 操作指南与快捷技巧',
      bodyHtml: `
        <div class="rule-grid">
          <div class="rule-box">
            <h4>🖱️ 鼠标 / 触屏摆牌</h4>
            <p>
              • <strong>选牌入槽</strong>：点击底部手牌选中（或直接拖拽卡牌），再点击桌面头/中/尾墩空框即可放入。<br/>
              • <strong>退回/互换</strong>：点击已放入墩槽内的扑克牌，可将其一键退回手牌区重新调整。<br/>
              • <strong>角色互动</strong>：点击牌桌任意一位玩家的圆形头像，可切换 4 套一致表情并欣赏高清半身立绘！
            </p>
          </div>
          <div class="rule-box">
            <h4>⚡ 智能推荐理牌</h4>
            <p>
              • 连续点击底部 <strong>「⇄ 自动理牌」</strong> 按钮，系统将在 <strong>方案一（综合最优）</strong>、<strong>方案二（冲头强攻）</strong>、<strong>方案三（稳保尾墩）</strong> 三种 AI 策略间循环切换！<br/>
              • 点击 <strong>「☰ 牌型排序」</strong> 可按点数或花色整理手牌。
            </p>
          </div>
          <div class="rule-box">
            <h4>⌨️ 键盘快捷键</h4>
            <p>
              • <code>Space</code>：智能自动理牌 / 切换下一套推荐方案<br/>
              • <code>Enter</code>：确认摆牌并开始比牌开奖<br/>
              • <code>R</code>：清空三墩重新摆牌<br/>
              • <code>N</code>：比牌结束后快速开始下一局<br/>
              • <code>G</code>：打开 AI 美术资源画廊
            </p>
          </div>
        </div>
      `,
      footerButtons: [
        { label: '查看美术资源画廊', primary: false, onClick: () => this.openAssetGalleryModal() },
        { label: '开始打牌', primary: true, onClick: () => this.close() }
      ]
    });

    this.bodyEl.querySelectorAll('.settle-kick-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        soundFX.playCardClick();
        const targetSeat = Number(btn.dataset.seat);
        this.close();
        window.__WS_CLIENT__?.send('KICK_PLAYER', { seatIndex: targetSeat });
      });
    });
  }

  openSettingsModal() {
    const scene = this.getScene();
    const isMuted = soundFX.muted;
    const cardBack = scene?.cardBackFrame || 'card_back';
    const fastMode = Boolean(scene?.fastShowdown);

    this.open({
      title: '⚙ 茶楼牌局设置',
      bodyHtml: `
        <div class="setting-row">
          <div>
            <strong>国风合成音效（Web Audio）</strong>
            <div style="font-size:13px;color:var(--text-muted);">包含发牌摩擦、选牌落子、比牌鼓点、打枪火铳与古筝和弦</div>
          </div>
          <button id="set-toggle-sound" class="gf-btn">${isMuted ? '🔇 已静音（点击开启）' : '🔊 开启中（点击静音）'}</button>
        </div>
        <div class="setting-row">
          <div>
            <strong>扑克牌背主题皮肤</strong>
            <div style="font-size:13px;color:var(--text-muted);">实时切换全场对手扇形牌背纹理</div>
          </div>
          <button id="set-toggle-back" class="gf-btn">${cardBack === 'card_back' ? '🟦 经典皇家宝蓝' : '🟥 尊享赤金祥云'}</button>
        </div>
        <div class="setting-row">
          <div>
            <strong>比牌与打枪动画节奏</strong>
            <div style="font-size:13px;color:var(--text-muted);">控制逐墩开牌与筹码结算动画播放速度</div>
          </div>
          <button id="set-toggle-speed" class="gf-btn">${fastMode ? '⚡ 极速开牌' : '🎬 标准沉浸节奏'}</button>
        </div>
        <div class="setting-row">
          <div>
            <strong>AI 美术资源流水线画廊</strong>
            <div style="font-size:13px;color:var(--text-muted);">检视全部独立透明 WebP 图层、4角色×4表情立绘与打包图集</div>
          </div>
          <button id="set-open-gallery" class="gf-btn">🎨 打开素材画廊</button>
        </div>
      `,
      footerButtons: [
        {
          label: scene?.isMultiplayer ? '🚪 离开房间回大厅' : '🔄 重新洗牌开新局',
          primary: false,
          onClick: () => {
            this.close();
            if (scene?.isMultiplayer) {
              window.__WS_CLIENT__?.send('LEAVE_ROOM', {});
            } else {
              scene?.startNewRound(false);
            }
          }
        },
        { label: '完成', primary: true, onClick: () => this.close() }
      ]
    });

    document.getElementById('set-toggle-sound')?.addEventListener('click', (e) => {
      const m = soundFX.toggleMute();
      e.currentTarget.textContent = m ? '🔇 已静音（点击开启）' : '🔊 开启中（点击静音）';
    });
    document.getElementById('set-toggle-back')?.addEventListener('click', (e) => {
      if (!scene) return;
      const next = scene.cardBackFrame === 'card_back' ? 'card_back_gold' : 'card_back';
      scene.setCardBackSkin(next);
      e.currentTarget.textContent = next === 'card_back' ? '🟦 经典皇家宝蓝' : '🟥 尊享赤金祥云';
    });
    document.getElementById('set-toggle-speed')?.addEventListener('click', (e) => {
      if (!scene) return;
      scene.fastShowdown = !scene.fastShowdown;
      e.currentTarget.textContent = scene.fastShowdown ? '⚡ 极速开牌' : '🎬 标准沉浸节奏';
    });
    document.getElementById('set-open-gallery')?.addEventListener('click', () => {
      this.openAssetGalleryModal();
    });
  }

  openRoundResultModal(summary, roundInfo, scoresMap, onNextRound, customNames = null, hostKickMeta = null) {
    const names = customNames || { hero: '我（本家）', ajie: '榕城阿杰', sanfang: '三坊七巷', laolin: '马尾老林' };
    const formatCards = (arr) =>
      arr
        .map((c) => {
          const isRed = c.suit === 'heart' || c.suit === 'diamond';
          return `<span style="color:${isRed ? '#ff6f6f' : '#e5ebf5'};font-weight:600;margin-right:4px;">${SUIT_SYMBOL[c.suit]}${c.rank}</span>`;
        })
        .join('');

    const orderedIds = Object.keys(summary.results).sort(
      (a, b) => summary.results[b].netWater - summary.results[a].netWater
    );

    const rowsHtml = orderedIds
      .map((id, idx) => {
        const r = summary.results[id];
        const plan = summary.playersMap[id];
        const wSign = r.netWater > 0 ? `+${r.netWater}` : `${r.netWater}`;
        const cSign = r.coinDelta > 0 ? `+${r.coinDelta.toLocaleString()}` : r.coinDelta.toLocaleString();
        const cls = r.netWater >= 0 ? 'water-pos' : 'water-neg';
        const crown = idx === 0 ? '👑 ' : '';
        const shootTag = r.shotOthers > 0 ? `<span class="badge-tag">🔫 打枪 ×${r.shotOthers}</span>` : '';
        const hrTag = summary.homerunWinner === id ? `<span class="badge-tag" style="background:#a81c1c;color:#fff;">🔥 全垒打</span>` : '';
        const spTag = r.evals.special ? `<span class="badge-tag" style="background:#6e4312;color:#ffe799;">📢 ${r.evals.special.name}</span>` : '';
        const surrTag = r.evals.isSurrendered
          ? `<span class="badge-tag" style="background:#6e2222;color:#ffd6d6;">🏳️ 认输投降 (${summary.surrenderDoubledByHomerun ? '全垒打翻倍 -6水/家' : '-3水/家'})</span>`
          : '';
        const foulTag = r.evals.isFoul ? `<span class="badge-tag" style="background:#8b1e1e;color:#ffe2e2;">⚠️ 倒水 (按被打枪×2)</span>` : '';
        const brokeTag = summary.brokeSpectatorPosKeys?.includes(id)
          ? `<span class="badge-tag" style="background:#7a2318;color:#ffd8d2;">💸 筹码输光·已转观战</span>`
          : '';

        const kickSeatIdx =
          hostKickMeta?.isHost &&
          hostKickMeta.posToSeat?.[id] !== undefined &&
          id !== 'bottom' &&
          !summary.brokeSpectatorPosKeys?.includes(id)
            ? hostKickMeta.posToSeat[id]
            : null;
        const kickBtnHtml = kickSeatIdx !== null
          ? `<button class="gf-btn danger settle-kick-btn" data-seat="${kickSeatIdx}" style="padding:2px 9px;font-size:11px;margin-left:8px;">🦵 踢出</button>`
          : '';

        return `
          <tr>
            <td><strong>${crown}${names[id] || id}</strong>${shootTag}${hrTag}${spTag}${surrTag}${foulTag}${brokeTag}${kickBtnHtml}<div style="font-size:12px;color:var(--text-muted);">当前总分：${Number(scoresMap?.[id] ?? 0).toLocaleString()}</div></td>
            <td><span class="badge-tag">${r.evals.head.name}</span> ${formatCards(plan.head)}</td>
            <td><span class="badge-tag">${r.evals.mid.name}</span> ${formatCards(plan.mid)}</td>
            <td><span class="badge-tag">${r.evals.tail.name}</span> ${formatCards(plan.tail)}</td>
            <td class="${cls}">${wSign} 水<div style="font-size:12px;">(${cSign})</div></td>
          </tr>
        `;
      })
      .join('');

    const baodaoSweepNote = summary.anyBaodaoDeclared
      ? `<div style="margin-top:10px;padding:10px 14px;border-radius:10px;background:rgba(255,204,102,0.12);border:1px solid rgba(255,212,118,0.45);font-size:14px;color:#ffeab3;">
           📢 <strong>报到结算生效：</strong> 报到玩家按报到水数与各家结算，其余未报到玩家之间继续正常逐墩比牌计分！
         </div>`
      : '';

    const shootSummary =
      summary.shootouts.length > 0
        ? `<div style="margin-top:12px;padding:10px 14px;border-radius:10px;background:rgba(247,215,136,0.08);border:1px solid rgba(247,215,136,0.3);font-size:14px;">
             🔫 <strong>本局打枪记录：</strong> ${summary.shootouts
               .map((s) => `${names[s.shooter]} 打枪 ${names[s.target]}（额外 +${s.bonusWater} 水）`)
               .join('； ')}
             ${summary.homerunWinner ? ` · 🔥 <strong>${names[summary.homerunWinner]} 达成全垒打通杀全场！${summary.surrenderDoubledByHomerun ? '（同时投降玩家向其余每家赔付再翻倍为 6 水/家！）' : ''}</strong>` : ''}
           </div>`
        : '';

    const brokeSpectatorNote =
      summary.brokeSpectatorNicknames?.length > 0
        ? `<div style="margin-top:10px;padding:10px 14px;border-radius:10px;background:rgba(180,45,35,0.18);border:1px solid rgba(255,145,130,0.45);font-size:14px;color:#ffd8d0;">
             💸 <strong>筹码输光转观战：</strong> 「${summary.brokeSpectatorNicknames.join('」、「')}」场上筹码已输光（0 金币），不能继续参战，已自动转为观战席！
           </div>`
        : '';

    const isMatchEnd = roundInfo.current >= roundInfo.total;
    const isSpectator = Boolean(this.getScene()?.isSpectator);
    const isBrokeUser = (window.__WS_CLIENT__?.user?.coins ?? 1) <= 0;
    const hasOpenSeat = Boolean(window.__AUTH_LOBBY_UI__?.currentRoom?.seats?.some((s) => s === null));

    const footerButtons = isSpectator
      ? isBrokeUser
        ? [
            { label: '👁 留在房间观战', primary: true, onClick: () => this.close() },
            {
              label: '🚪 返回大厅领补给',
              primary: false,
              onClick: () => {
                this.close();
                window.__WS_CLIENT__?.send('LEAVE_ROOM', {});
              }
            }
          ]
        : [
            { label: '👁 继续旁观', primary: !hasOpenSeat, onClick: () => this.close() },
            ...(hasOpenSeat
              ? [
                  {
                    label: '🪑 入座参战下一局',
                    primary: true,
                    onClick: () => {
                      this.close();
                      window.__WS_CLIENT__?.send('TAKE_SEAT', {});
                    }
                  }
                ]
              : [])
          ]
      : [
          { label: '留在牌桌看牌', primary: false, onClick: () => this.close() },
          {
            label: isMatchEnd ? '🎉 开启新一轮 10 局赛' : `▶ 继续第 ${roundInfo.current + 1} 局`,
            primary: true,
            onClick: () => {
              this.close();
              onNextRound?.(isMatchEnd);
            }
          }
        ];

    this.open({
      title: `🏆 第 ${roundInfo.current} / ${roundInfo.total} 局 · 比牌结算战报`,
      bodyHtml: `
        <table class="settle-table">
          <thead>
            <tr>
              <th>玩家</th>
              <th>头墩 (3张)</th>
              <th>中墩 (5张)</th>
              <th>尾墩 (5张)</th>
              <th>本局得失</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
        ${baodaoSweepNote}
        ${shootSummary}
        ${brokeSpectatorNote}
      `,
      footerButtons
    });

    this.bodyEl.querySelectorAll('.settle-kick-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        soundFX.playCardClick();
        const targetSeat = Number(btn.dataset.seat);
        this.close();
        window.__WS_CLIENT__?.send('KICK_PLAYER', { seatIndex: targetSeat });
      });
    });
  }

  openAssetGalleryModal(initialTab = 'layers') {
    const tabs = [
      { id: 'layers', label: '🏞️ 场景与独立透明层' },
      { id: 'chars', label: '👥 四角色 × 4表情一致性立绘' },
      { id: 'atlases', label: '🧩 自动打包 WebP 图集 (Atlases)' }
    ];

    const renderTabContent = (tabId) => {
      if (tabId === 'layers') {
        return `
          <div class="gallery-grid">
            <div class="gallery-item wide">
              <img src="assets/standalone/teahouse_bg.webp" alt="茶楼空背景" />
              <div class="gallery-caption"><strong>teahouse_bg.webp</strong> (1920×1080) · 独立无桌椅江畔茶楼夜景</div>
            </div>
            <div class="gallery-item wide">
              <img src="assets/standalone/poker_table.webp" alt="独立椭圆牌桌" />
              <div class="gallery-caption"><strong>poker_table.webp</strong> (透明 Alpha) · 38°统一透视胡桃木绿绒牌桌</div>
            </div>
            <div class="gallery-item wide">
              <img src="assets/standalone/bottom_console.webp" alt="底部弧形吧台" />
              <div class="gallery-caption"><strong>bottom_console.webp</strong> (1920×195 透明 Alpha) · 前景弧形操作台</div>
            </div>
            <div class="gallery-item wide">
              <img src="assets/standalone/modal_panel_frame.webp" alt="国风弹窗底框" />
              <div class="gallery-caption"><strong>modal_panel_frame.webp</strong> (1160×740 透明 Alpha) · 乌木鎏金回纹面板</div>
            </div>
          </div>
        `;
      }
      if (tabId === 'chars') {
        return `
          <div class="gallery-grid">
            <div class="gallery-item wide">
              <img src="assets/standalone/char_ajie_sheet.webp" alt="榕城阿杰4表情" />
              <div class="gallery-caption"><strong>榕城阿杰</strong> (normal / thinking / happy / surprised 四态一致立绘)</div>
            </div>
            <div class="gallery-item wide">
              <img src="assets/standalone/char_sanfang_sheet.webp" alt="三坊七巷4表情" />
              <div class="gallery-caption"><strong>三坊七巷</strong> (normal / thinking / happy / surprised 四态一致立绘)</div>
            </div>
            <div class="gallery-item wide">
              <img src="assets/standalone/char_laolin_sheet.webp" alt="马尾老林4表情" />
              <div class="gallery-caption"><strong>马尾老林</strong> (normal / thinking / happy / surprised 四态一致立绘)</div>
            </div>
            <div class="gallery-item wide">
              <img src="assets/standalone/char_hero_sheet.webp" alt="本家4表情" />
              <div class="gallery-caption"><strong>我（本家）</strong> (normal / thinking / happy / surprised 四态一致立绘)</div>
            </div>
          </div>
        `;
      }
      return `
        <div class="gallery-grid">
          <div class="gallery-item wide">
            <img src="assets/atlas/game_ui_atlas.webp" alt="UI与道具图集" style="max-height:240px;" />
            <div class="gallery-caption"><strong>game_ui_atlas.webp</strong> (45帧 · 318 KB) · 三向真皮椅、立体筹码、16头像、牌匾、按钮与玉印</div>
          </div>
          <div class="gallery-item wide">
            <img src="assets/atlas/vfx_badges_atlas.webp" alt="牌型与打枪特效图集" style="max-height:240px;" />
            <div class="gallery-caption"><strong>vfx_badges_atlas.webp</strong> (21帧 · 139 KB) · 14款牌型卷轴徽章、打枪黄金火铳、弹孔与全垒打横幅</div>
          </div>
          <div class="gallery-item" style="grid-column: 1 / -1;">
            <img src="assets/atlas/cards_atlas.webp" alt="程序化扑克图集" style="max-height:300px;" />
            <div class="gallery-caption"><strong>cards_atlas.webp</strong> (56帧 · 260 KB) · 52张程序化标准扑克 + 大小王 + 双主题雕花牌背</div>
          </div>
        </div>
      `;
    };

    const mountGallery = (activeId) => {
      const tabsHtml = tabs
        .map(
          (t) =>
            `<button class="gallery-tab ${t.id === activeId ? 'active' : ''}" data-tab="${t.id}">${t.label}</button>`
        )
        .join('');

      this.open({
        title: '🎨 福州十三水 AI Asset Pipeline 全量美术资源画廊 (146 帧)',
        bodyHtml: `<div class="gallery-tabs">${tabsHtml}</div><div id="gallery-content">${renderTabContent(activeId)}</div>`,
        footerButtons: [{ label: '返回牌局', primary: true, onClick: () => this.close() }]
      });

      this.bodyEl.querySelectorAll('.gallery-tab').forEach((btn) => {
        btn.addEventListener('click', () => {
          soundFX.playCardClick();
          mountGallery(btn.dataset.tab);
        });
      });
    };

    mountGallery(initialTab);
  }
}

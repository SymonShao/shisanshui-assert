import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ACHIEVEMENT_MAP,
  EXCLUSIVE_TITLE_MAP,
  RANK_TITLES,
  ensureUserAchievementState,
  applyRoundMetricsToStats,
  getActivePlayerTitle,
  getActiveCurseTitle,
  getUnclaimedAchievementCount
} from '../src/engine/Achievements.js';
import {
  RANK_SEASON_ID,
  RANK_SEASON_NAME,
  ensureUserRankState,
  buildPublicRankSummary,
  applyRankedRoundSettlement
} from '../src/engine/RankSystem.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, 'data');
const USERS_FILE = process.env.SHISANSHUI_USERS_FILE || path.join(DATA_DIR, 'users.json');

const VALID_AVATARS = ['hero', 'sanfang', 'ajie', 'laolin'];

export class AuthStore {
  constructor() {
    this.usersById = new Map();
    this.usersByUsername = new Map();
    this.sessions = new Map(); // token -> userId
    this.saveTimer = null;
  }

  async init() {
    await fs.mkdir(DATA_DIR, { recursive: true });
    try {
      const raw = await fs.readFile(USERS_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      for (const u of parsed.users || []) {
        ensureUserAchievementState(u);
        ensureUserRankState(u);
        this.usersById.set(u.id, u);
        this.usersByUsername.set(u.username.toLowerCase(), u);
      }
      for (const [tok, uid] of Object.entries(parsed.sessions || {})) {
        if (this.usersById.has(uid)) {
          this.sessions.set(tok, uid);
        }
      }
    } catch {
      // Seed 2 demo accounts for instant testing if desired
      await this.persistNow();
    }
  }

  schedulePersist() {
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.persistNow().catch((err) => console.error('[AuthStore Persist Error]', err));
    }, 300);
  }

  async persistNow() {
    const payload = {
      users: [...this.usersById.values()],
      sessions: Object.fromEntries(this.sessions.entries())
    };
    await fs.writeFile(USERS_FILE, JSON.stringify(payload, null, 2));
  }

  hashPassword(password, salt) {
    return crypto.pbkdf2Sync(password, salt, 12000, 32, 'sha256').toString('hex');
  }

  issueToken(userId) {
    const token = crypto.randomBytes(24).toString('hex');
    this.sessions.set(token, userId);
    this.schedulePersist();
    return token;
  }

  sanitizeUser(u) {
    if (!u) return null;
    ensureUserAchievementState(u);
    ensureUserRankState(u);
    return {
      id: u.id,
      username: u.username,
      nickname: u.nickname,
      avatarId: u.avatarId,
      coins: u.coins,
      wins: u.wins || 0,
      gamesPlayed: u.gamesPlayed || 0,
      isGuest: Boolean(u.isGuest),
      achievements: u.achievements || {},
      achievementStats: u.achievementStats || {},
      equippedTitleId: u.equippedTitleId || 'auto',
      unclaimedAchievementCount: getUnclaimedAchievementCount(u),
      achievementTitle: getActivePlayerTitle(u),
      activeCurseTitle: getActiveCurseTitle(u),
      rankInfo: buildPublicRankSummary(u)
    };
  }

  register({ username, password, nickname, avatarId }) {
    const cleanUser = String(username || '').trim();
    const cleanPass = String(password || '');
    if (!/^[a-zA-Z0-9_\u4e00-\u9fa5]{2,18}$/.test(cleanUser)) {
      throw new Error('账号需为 2~18 位字母、数字、下划线或中文');
    }
    if (cleanPass.length < 4) {
      throw new Error('密码长度至少需要 4 位');
    }
    if (this.usersByUsername.has(cleanUser.toLowerCase())) {
      throw new Error('该账号已被注册，请直接登录或换一个账号');
    }

    const salt = crypto.randomBytes(12).toString('hex');
    const id = `u_${crypto.randomBytes(6).toString('hex')}`;
    const chosenAvatar = VALID_AVATARS.includes(avatarId) ? avatarId : 'hero';
    const cleanNick = String(nickname || cleanUser).trim().slice(0, 12) || cleanUser;

    const user = {
      id,
      username: cleanUser,
      nickname: cleanNick,
      avatarId: chosenAvatar,
      salt,
      passwordHash: this.hashPassword(cleanPass, salt),
      coins: 200000,
      wins: 0,
      gamesPlayed: 0,
      isGuest: false,
      createdAt: Date.now()
    };

    this.usersById.set(id, user);
    this.usersByUsername.set(cleanUser.toLowerCase(), user);
    const token = this.issueToken(id);
    return { token, user: this.sanitizeUser(user) };
  }

  login({ username, password }) {
    const cleanUser = String(username || '').trim().toLowerCase();
    const user = this.usersByUsername.get(cleanUser);
    if (!user) {
      throw new Error('账号不存在，请先注册或使用一键茶客登录');
    }
    const hash = this.hashPassword(String(password || ''), user.salt);
    if (hash !== user.passwordHash) {
      throw new Error('密码不正确，请重试');
    }
    const token = this.issueToken(user.id);
    return { token, user: this.sanitizeUser(user) };
  }

  createGuest({ nickname, avatarId } = {}) {
    const randNum = Math.floor(1000 + Math.random() * 9000);
    const prefixes = ['榕城茶客', '三坊牌友', '闽江剑客', '鼓山高人', '台江雀神'];
    const defaultNick = `${prefixes[randNum % prefixes.length]}${randNum}`;
    const cleanNick = String(nickname || '').trim().slice(0, 12) || defaultNick;
    const chosenAvatar = VALID_AVATARS.includes(avatarId)
      ? avatarId
      : VALID_AVATARS[randNum % VALID_AVATARS.length];

    const id = `g_${crypto.randomBytes(6).toString('hex')}`;
    const username = `guest_${randNum}_${crypto.randomBytes(2).toString('hex')}`;
    const salt = crypto.randomBytes(8).toString('hex');

    const user = {
      id,
      username,
      nickname: cleanNick,
      avatarId: chosenAvatar,
      salt,
      passwordHash: '',
      coins: 200000, // Unified 200,000 initial coins matching registered accounts so table totals never appear -20,000!
      wins: 0,
      gamesPlayed: 0,
      isGuest: true,
      createdAt: Date.now()
    };

    this.usersById.set(id, user);
    this.usersByUsername.set(username.toLowerCase(), user);
    const token = this.issueToken(id);
    return { token, user: this.sanitizeUser(user) };
  }

  getUserByToken(token) {
    if (!token) return null;
    const uid = this.sessions.get(token);
    if (!uid) return null;
    return this.usersById.get(uid) || null;
  }

  updateProfile(userId, { nickname, avatarId, claimRelief }) {
    const u = this.usersById.get(userId);
    if (!u) throw new Error('用户不存在');
    if (nickname && String(nickname).trim()) {
      u.nickname = String(nickname).trim().slice(0, 12);
    }
    if (avatarId && VALID_AVATARS.includes(avatarId)) {
      u.avatarId = avatarId;
    }
    if (claimRelief && u.coins < 50000) {
      u.coins += 100000;
    }
    ensureUserAchievementState(u);
    this.schedulePersist();
    return this.sanitizeUser(u);
  }

  adjustCoinsAndStats(userId, coinDelta, isWinner = false) {
    const u = this.usersById.get(userId);
    if (!u) return null;
    u.coins = Math.max(0, (u.coins || 0) + coinDelta);
    u.gamesPlayed = (u.gamesPlayed || 0) + 1;
    if (isWinner) u.wins = (u.wins || 0) + 1;
    ensureUserAchievementState(u);
    this.schedulePersist();
    return u.coins;
  }

  /**
   * Authoritatively records round payout + rich achievement metrics for a real player.
   * Returns `{ coins, newlyUnlocked, user }`.
   */
  recordRoundResult(userId, metrics = {}) {
    const u = this.usersById.get(userId);
    if (!u) return null;
    const coinDelta = Number(metrics.coinDelta || 0);
    u.coins = Math.max(0, (u.coins || 0) + coinDelta);
    u.gamesPlayed = (u.gamesPlayed || 0) + 1;
    if (metrics.isTopWinner) u.wins = (u.wins || 0) + 1;

    const newlyUnlocked = applyRoundMetricsToStats(u, { ...metrics, alreadyIncremented: true });
    let rankChange = null;
    if (metrics.isRanked) {
      rankChange = applyRankedRoundSettlement(u, {
        netWater: metrics.netWater,
        isTopWinner: metrics.isTopWinner,
        shotOthers: metrics.shotOthers,
        isHomerun: metrics.isHomerun,
        isFoul: metrics.isFoul,
        isSurrendered: metrics.isSurrendered,
        playerCount: metrics.playerCount || 4,
        gameMode: metrics.gameMode || 'classic4'
      });
    } else {
      ensureUserRankState(u);
    }
    this.schedulePersist();
    return {
      coins: u.coins,
      newlyUnlocked,
      rankChange,
      user: this.sanitizeUser(u)
    };
  }

  getRankedLeaderboard({ limit = 50, userId = null } = {}) {
    const max = Math.min(100, Math.max(5, Number(limit) || 50));
    const allPlayers = [];
    for (const u of this.usersById.values()) {
      const rs = ensureUserRankState(u);
      if ((rs.games || 0) <= 0) continue;
      const summary = buildPublicRankSummary(u);
      allPlayers.push({
        userId: u.id,
        nickname: u.nickname,
        avatarId: u.avatarId || 'hero',
        title: getActivePlayerTitle(u),
        curseTitle: getActiveCurseTitle(u),
        rp: summary.rp,
        peakRp: summary.peakRp,
        rankId: summary.id,
        rankName: summary.name,
        rankBadge: summary.badge,
        rankColor: summary.color,
        games: summary.games,
        wins: summary.wins,
        winRate: summary.winRate,
        bestWinStreak: summary.bestWinStreak,
        homeruns: summary.homeruns
      });
    }

    allPlayers.sort((a, b) => {
      if (b.rp !== a.rp) return b.rp - a.rp;
      if (b.wins !== a.wins) return b.wins - a.wins;
      return b.games - a.games;
    });

    const ranked = allPlayers.map((p, i) => ({ position: i + 1, ...p }));
    const myIdx = userId ? ranked.findIndex((p) => p.userId === userId) : -1;
    const myUser = userId ? this.usersById.get(userId) : null;

    return {
      seasonId: RANK_SEASON_ID,
      seasonName: RANK_SEASON_NAME,
      totalRankedPlayers: ranked.length,
      items: ranked.slice(0, max),
      myPosition: myIdx >= 0 ? myIdx + 1 : null,
      myRank: myUser ? buildPublicRankSummary(myUser) : null
    };
  }

  /**
   * Claims coin rewards for one specific unlocked achievement (`achievementId`) or all unclaimed (`claimAll = true`).
   */
  claimAchievement(userId, { achievementId, claimAll = false } = {}) {
    const u = this.usersById.get(userId);
    if (!u) throw new Error('用户不存在');
    ensureUserAchievementState(u);

    const claimed = [];
    let totalReward = 0;

    const tryClaim = (id) => {
      const def = ACHIEVEMENT_MAP.get(id);
      if (!def) return;
      const rec = u.achievements[id];
      if (!rec || rec.claimed) return;
      rec.claimed = true;
      rec.claimedAt = Date.now();
      totalReward += def.rewardCoins;
      claimed.push({ id: def.id, name: def.name, icon: def.icon, rewardCoins: def.rewardCoins });
    };

    if (claimAll) {
      for (const id of Object.keys(u.achievements)) {
        tryClaim(id);
      }
      if (claimed.length === 0) {
        throw new Error('当前没有待领取的成就奖励');
      }
    } else {
      const id = String(achievementId || '').trim();
      const def = ACHIEVEMENT_MAP.get(id);
      if (!def) throw new Error('成就不存在');
      const rec = u.achievements[id];
      if (!rec) throw new Error('该成就尚未解锁');
      if (rec.claimed) throw new Error('该成就奖励已领取');
      tryClaim(id);
    }

    u.coins = (u.coins || 0) + totalReward;
    // Re-evaluate wealth achievements (e.g. `rich_500k`) after crediting reward coins!
    const bonusUnlocked = ensureUserAchievementState(u);
    this.schedulePersist();

    return {
      claimed,
      totalReward,
      bonusUnlocked,
      user: this.sanitizeUser(u)
    };
  }

  /**
   * Equips an unlocked exclusive prestige title, an unlocked rank title, or `'auto'` (highest rank title).
   */
  equipTitle(userId, titleId = 'auto') {
    const u = this.usersById.get(userId);
    if (!u) throw new Error('用户不存在');
    ensureUserAchievementState(u);

    const tid = String(titleId || 'auto').trim();
    if (tid === 'auto') {
      u.equippedTitleId = 'auto';
      this.schedulePersist();
      return this.sanitizeUser(u);
    }

    const ex = EXCLUSIVE_TITLE_MAP.get(tid);
    if (ex) {
      if (!u.achievements?.[ex.sourceAchievementId]) {
        throw new Error(`尚未解锁限定称号「${ex.title}」（需先达成成就「${ex.sourceAchievementName}」）`);
      }
      u.equippedTitleId = tid;
      this.schedulePersist();
      return this.sanitizeUser(u);
    }

    const unlockedCount = Object.keys(u.achievements || {}).length;
    const rk = RANK_TITLES.find((r) => r.id === tid);
    if (rk) {
      if (unlockedCount < rk.minUnlocked) {
        throw new Error(`尚未解锁阶位称号「${rk.title}」（需解锁 ${rk.minUnlocked} 项成就）`);
      }
      u.equippedTitleId = tid;
      this.schedulePersist();
      return this.sanitizeUser(u);
    }

    throw new Error('称号不存在');
  }
}

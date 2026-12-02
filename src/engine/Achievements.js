/**
 * Fuzhou Shisanshui Achievement System (`src/engine/Achievements.js`)
 * Shared between the authoritative Node server (`AuthStore`, `RoomManager`) and browser UI (`WebOverlay`, `ShisanshuiScene`).
 * Tracks 18 authentic Fujian Shisanshui milestones across 4 categories with rarity tiers, progress bars, titles, and coin rewards.
 */
import { HAND_CATEGORY } from './ShisanshuiEngine.js';

export const ACHIEVEMENT_CATEGORIES = [
  { id: 'all', label: '🏆 全部成就' },
  { id: 'career', label: '🏮 牌局历程' },
  { id: 'hands', label: '🀄 神级牌型' },
  { id: 'combat', label: '🔫 枪林弹雨' },
  { id: 'fun', label: '💎 财富奇遇' }
];

export const RARITY_META = {
  common: { label: '普通', color: '#cfd9e6', border: 'rgba(180, 198, 220, 0.45)', bg: 'rgba(180, 198, 220, 0.08)' },
  rare: { label: '稀有', color: '#7ee6ff', border: 'rgba(104, 212, 245, 0.55)', bg: 'rgba(72, 188, 232, 0.10)' },
  epic: { label: '史诗', color: '#df9eff', border: 'rgba(205, 130, 255, 0.60)', bg: 'rgba(182, 92, 242, 0.12)' },
  legendary: { label: '传说', color: '#ffd977', border: 'rgba(255, 212, 102, 0.80)', bg: 'rgba(245, 178, 52, 0.14)' }
};

export const ACHIEVEMENTS = [
  // 1. Career (牌局历程)
  {
    id: 'first_game',
    category: 'career',
    name: '初入茶楼',
    desc: '在闽江茶楼完成第 1 局十三水对战',
    icon: '🍵',
    rarity: 'common',
    rewardCoins: 2000,
    statKey: 'gamesPlayed',
    target: 1
  },
  {
    id: 'first_win',
    category: 'career',
    name: '旗开得胜',
    desc: '首次赢得单局榜首（本局净水数全场第一）',
    icon: '🥇',
    rarity: 'common',
    rewardCoins: 3000,
    statKey: 'wins',
    target: 1
  },
  {
    id: 'veteran_10',
    category: 'career',
    name: '茶楼常客',
    desc: '累计完成 10 局十三水对战',
    icon: '🏮',
    rarity: 'rare',
    rewardCoins: 8000,
    statKey: 'gamesPlayed',
    target: 10
  },
  {
    id: 'win_streak_3',
    category: 'career',
    name: '势如破竹',
    desc: '连续 3 局净胜水数大于 0（达成 3 连红）',
    icon: '🔥',
    rarity: 'rare',
    rewardCoins: 10000,
    statKey: 'maxWinStreak',
    target: 3
  },
  {
    id: 'master_50',
    category: 'career',
    name: '榕城牌圣',
    desc: '累计赢得 50 次单局榜首',
    icon: '👑',
    rarity: 'epic',
    rewardCoins: 25000,
    statKey: 'wins',
    target: 50
  },

  // 2. Signature Hands (神级牌型)
  {
    id: 'mid_fullhouse',
    category: 'hands',
    name: '中墩大葫芦',
    desc: '非倒水牌局中在中墩成功摆出葫芦（+2水）',
    icon: '🏺',
    rarity: 'common',
    rewardCoins: 4000,
    statKey: 'midFullHouseCount',
    target: 1
  },
  {
    id: 'head_trips',
    category: 'hands',
    name: '头墩三尖刀',
    desc: '非倒水牌局中在头墩成功摆出三条（+3水）',
    icon: '🗡️',
    rarity: 'rare',
    rewardCoins: 6000,
    statKey: 'headTripsCount',
    target: 1
  },
  {
    id: 'quads_master',
    category: 'hands',
    name: '铁支镇场',
    desc: '非倒水牌局中在中墩或尾墩摆出四条（铁支）',
    icon: '🛡️',
    rarity: 'rare',
    rewardCoins: 10000,
    statKey: 'quadsCount',
    target: 1
  },
  {
    id: 'straight_flush',
    category: 'hands',
    name: '同花顺天',
    desc: '非倒水牌局中在中墩或尾墩摆出同花顺',
    icon: '🌊',
    rarity: 'epic',
    rewardCoins: 18000,
    statKey: 'straightFlushCount',
    target: 1
  },
  {
    id: 'baodao_first',
    category: 'hands',
    name: '天生报到',
    desc: '成功宣告 1 次「报到」或至尊特殊牌型',
    icon: '📢',
    rarity: 'epic',
    rewardCoins: 15000,
    statKey: 'baodaoCount',
    target: 1
  },
  {
    id: 'five_of_a_kind',
    category: 'hands',
    name: '五同降世',
    desc: '在 5～8 人加色场非倒水摆出传说牌型「五同」',
    icon: '🐉',
    rarity: 'legendary',
    rewardCoins: 30000,
    statKey: 'fiveOfAKindCount',
    target: 1
  },

  // 3. Shootouts & Homeruns (枪林弹雨)
  {
    id: 'first_shoot',
    category: 'combat',
    name: '百步穿杨',
    desc: '首次在比牌中三墩全胜触发「打枪」（×2）',
    icon: '🎯',
    rarity: 'common',
    rewardCoins: 5000,
    statKey: 'totalShootouts',
    target: 1
  },
  {
    id: 'gunner_10',
    category: 'combat',
    name: '神枪手',
    desc: '累计对牌友触发 10 次「打枪」',
    icon: '🔫',
    rarity: 'rare',
    rewardCoins: 12000,
    statKey: 'totalShootouts',
    target: 10
  },
  {
    id: 'big_water_20',
    category: 'combat',
    name: '一战封神',
    desc: '单局净赢达到 20 水及以上',
    icon: '⚡',
    rarity: 'epic',
    rewardCoins: 15000,
    statKey: 'bestSingleRoundWater',
    target: 20
  },
  {
    id: 'homerun_king',
    category: 'combat',
    name: '全垒打之王',
    desc: '4人及以上对局中达成一次「全垒打」通杀全场',
    icon: '💥',
    rarity: 'legendary',
    rewardCoins: 35000,
    statKey: 'homerunCount',
    target: 1
  },

  // 4. Wealth & Fun (财富奇遇)
  {
    id: 'tactical_surrender',
    category: 'fun',
    name: '留得青山在',
    desc: '使用 1 次策略「投降」及时止损保本',
    icon: '🏳️',
    rarity: 'common',
    rewardCoins: 2000,
    statKey: 'surrenderCount',
    target: 1
  },
  {
    id: 'foul_oops',
    category: 'fun',
    name: '失手倒水',
    desc: '意外触发 1 次「倒水/相公」（吃一堑长一智）',
    icon: '💦',
    rarity: 'common',
    rewardCoins: 1000,
    statKey: 'foulCount',
    target: 1
  },
  {
    id: 'rich_500k',
    category: 'fun',
    name: '茶楼大掌柜',
    desc: '个人茶资筹码历史峰值突破 500,000 金币',
    icon: '💰',
    rarity: 'epic',
    rewardCoins: 20000,
    statKey: 'maxCoins',
    target: 500000
  }
];

export const ACHIEVEMENT_MAP = new Map(ACHIEVEMENTS.map((a) => [a.id, a]));

export function createDefaultAchievementStats(baseUser = {}) {
  return {
    gamesPlayed: Number(baseUser.gamesPlayed || 0),
    wins: Number(baseUser.wins || 0),
    currentWinStreak: 0,
    maxWinStreak: 0,
    totalShootouts: 0,
    homerunCount: 0,
    bestSingleRoundWater: 0,
    headTripsCount: 0,
    midFullHouseCount: 0,
    quadsCount: 0,
    straightFlushCount: 0,
    fiveOfAKindCount: 0,
    baodaoCount: 0,
    surrenderCount: 0,
    foulCount: 0,
    maxCoins: Number(baseUser.coins || 200000)
  };
}

/**
 * Ensures any legacy or newly created user object has normalized `achievementStats` and `achievements`,
 * and automatically backfills career/wealth achievements for returning accounts!
 */
export function ensureUserAchievementState(user, autoEval = true) {
  if (!user) return [];
  const defaults = createDefaultAchievementStats(user);
  user.achievementStats = {
    ...defaults,
    ...(user.achievementStats || {})
  };
  // Keep core counters synced with top-level user properties
  user.achievementStats.gamesPlayed = Math.max(user.achievementStats.gamesPlayed, Number(user.gamesPlayed || 0));
  user.achievementStats.wins = Math.max(user.achievementStats.wins, Number(user.wins || 0));
  user.achievementStats.maxCoins = Math.max(user.achievementStats.maxCoins, Number(user.coins || 0));

  if (!user.achievements || typeof user.achievements !== 'object') {
    user.achievements = {};
  }
  return autoEval ? evaluateAndUnlockAchievements(user) : [];
}

/**
 * Evaluates all 18 achievements against `user.achievementStats`, unlocking any newly satisfied ones.
 * Returns an array of newly unlocked achievement definitions.
 */
export function evaluateAndUnlockAchievements(user) {
  const stats = user.achievementStats || createDefaultAchievementStats(user);
  if (!user.achievements || typeof user.achievements !== 'object') {
    user.achievements = {};
  }

  const newlyUnlocked = [];
  const now = Date.now();

  for (const def of ACHIEVEMENTS) {
    if (user.achievements[def.id]) continue;
    const currentVal = Number(stats[def.statKey] || 0);
    if (currentVal >= def.target) {
      user.achievements[def.id] = {
        unlockedAt: now,
        claimed: false
      };
      newlyUnlocked.push({
        id: def.id,
        name: def.name,
        icon: def.icon,
        desc: def.desc,
        rarity: def.rarity,
        rewardCoins: def.rewardCoins
      });
    }
  }

  return newlyUnlocked;
}

/**
 * Updates `user.achievementStats` from a completed round's authoritative results and returns newly unlocked achievements.
 */
export function applyRoundMetricsToStats(user, metrics = {}) {
  // Initialize stats without prematurely swallowing unlocks caused by already-incremented `gamesPlayed`/`wins`/`coins`!
  ensureUserAchievementState(user, false);
  const st = user.achievementStats;

  if (metrics.alreadyIncremented) {
    st.gamesPlayed = Math.max(st.gamesPlayed || 0, Number(user.gamesPlayed || 0));
    if (metrics.isTopWinner) {
      st.wins = Math.max(st.wins || 0, Number(user.wins || 0));
    }
  } else {
    st.gamesPlayed = (st.gamesPlayed || 0) + 1;
    if (metrics.isTopWinner) {
      st.wins = (st.wins || 0) + 1;
    }
  }

  const netWater = Number(metrics.netWater || 0);
  if (netWater > 0) {
    st.currentWinStreak = (st.currentWinStreak || 0) + 1;
    st.maxWinStreak = Math.max(st.maxWinStreak || 0, st.currentWinStreak);
  } else {
    st.currentWinStreak = 0;
  }

  if (netWater > (st.bestSingleRoundWater || 0)) {
    st.bestSingleRoundWater = netWater;
  }

  if (metrics.shotOthers > 0) {
    st.totalShootouts = (st.totalShootouts || 0) + Number(metrics.shotOthers);
  }
  if (metrics.isHomerun) {
    st.homerunCount = (st.homerunCount || 0) + 1;
  }
  if (metrics.isSurrendered) {
    st.surrenderCount = (st.surrenderCount || 0) + 1;
  }
  if (metrics.isFoul) {
    st.foulCount = (st.foulCount || 0) + 1;
  }
  if (metrics.usedSpecial) {
    st.baodaoCount = (st.baodaoCount || 0) + 1;
  }

  // Only award tier-hand achievements on valid (non-foul, non-surrendered) hands!
  if (!metrics.isFoul && !metrics.isSurrendered) {
    if (metrics.headCategory === HAND_CATEGORY.TRIPS) {
      st.headTripsCount = (st.headTripsCount || 0) + 1;
    }
    if (metrics.midCategory === HAND_CATEGORY.FULL_HOUSE) {
      st.midFullHouseCount = (st.midFullHouseCount || 0) + 1;
    }
    if (metrics.midCategory === HAND_CATEGORY.QUADS || metrics.tailCategory === HAND_CATEGORY.QUADS) {
      st.quadsCount = (st.quadsCount || 0) + 1;
    }
    if (
      metrics.midCategory === HAND_CATEGORY.STRAIGHT_FLUSH ||
      metrics.tailCategory === HAND_CATEGORY.STRAIGHT_FLUSH
    ) {
      st.straightFlushCount = (st.straightFlushCount || 0) + 1;
    }
    if (
      metrics.midCategory === HAND_CATEGORY.FIVE_OF_A_KIND ||
      metrics.tailCategory === HAND_CATEGORY.FIVE_OF_A_KIND
    ) {
      st.fiveOfAKindCount = (st.fiveOfAKindCount || 0) + 1;
    }
  }

  st.maxCoins = Math.max(st.maxCoins || 0, Number(user.coins || 0));
  return evaluateAndUnlockAchievements(user);
}

export function getPlayerAchievementTitle(unlockedCount = 0) {
  if (unlockedCount >= 16) return { title: '十三水至尊', badge: '👑', color: '#ffd977' };
  if (unlockedCount >= 12) return { title: '闽江雀圣', badge: '🐉', color: '#df9eff' };
  if (unlockedCount >= 7) return { title: '坊巷高手', badge: '⚔️', color: '#7ee6ff' };
  if (unlockedCount >= 3) return { title: '茶楼新秀', badge: '🏮', color: '#8ef5b0' };
  return { title: '初出茅庐', badge: '🍵', color: '#e5d4b3' };
}

export function getUnclaimedAchievementCount(user) {
  const map = user?.achievements || {};
  let cnt = 0;
  for (const def of ACHIEVEMENTS) {
    const rec = map[def.id];
    if (rec && !rec.claimed) cnt++;
  }
  return cnt;
}

export function buildAchievementViewData(user) {
  const stats = user?.achievementStats || createDefaultAchievementStats(user || {});
  const recMap = user?.achievements || {};

  let unlockedCount = 0;
  let claimedCount = 0;
  let unclaimedCount = 0;
  let unclaimedCoins = 0;

  const items = ACHIEVEMENTS.map((def) => {
    const rec = recMap[def.id] || null;
    const unlocked = Boolean(rec);
    const claimed = Boolean(rec?.claimed);
    const rawProgress = Number(stats[def.statKey] || 0);
    const progress = unlocked ? def.target : Math.min(def.target, Math.max(0, rawProgress));
    const pct = Math.min(100, Math.round((progress / Math.max(1, def.target)) * 100));

    if (unlocked) {
      unlockedCount++;
      if (claimed) {
        claimedCount++;
      } else {
        unclaimedCount++;
        unclaimedCoins += def.rewardCoins;
      }
    }

    return {
      ...def,
      progress,
      pct,
      unlocked,
      claimed,
      unlockedAt: rec?.unlockedAt || null
    };
  });

  // Sort inside each view: unclaimed first -> locked with highest pct -> claimed
  const sortOrder = (it) => (it.unlocked && !it.claimed ? 0 : !it.unlocked ? 1 : 2);
  items.sort((a, b) => sortOrder(a) - sortOrder(b) || b.pct - a.pct);

  return {
    items,
    unlockedCount,
    claimedCount,
    unclaimedCount,
    unclaimedCoins,
    totalCount: ACHIEVEMENTS.length,
    titleInfo: getPlayerAchievementTitle(unlockedCount)
  };
}

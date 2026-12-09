/**
 * Fuzhou Shisanshui Achievement & Prestige Title System (`src/engine/Achievements.js`)
 * Shared between the authoritative Node server (`AuthStore`, `RoomManager`) and browser UI (`WebOverlay`, `ShisanshuiScene`).
 * Features:
 *   - 45 achievements across 5 categories (including 11 high-difficulty negative/curse achievements `☠️ 厄运奇谈`) & 5 rarities.
 *   - 9 progression rank titles (`初出茅庐` -> `黑白通吃·终极大满贯`) + 20 exclusive hardcore prestige titles that players can equip!
 */
import { HAND_CATEGORY } from './ShisanshuiEngine.js';

export const ACHIEVEMENT_CATEGORIES = [
  { id: 'all', label: '🏆 全部成就' },
  { id: 'career', label: '🏮 牌局历程' },
  { id: 'hands', label: '🀄 神级牌型' },
  { id: 'combat', label: '🔫 枪林弹雨' },
  { id: 'fun', label: '💎 财富奇遇' },
  { id: 'curse', label: '☠️ 厄运奇谈' }
];

export const RARITY_META = {
  common: { label: '普通', color: '#cfd9e6', border: 'rgba(180, 198, 220, 0.45)', bg: 'rgba(180, 198, 220, 0.08)' },
  rare: { label: '稀有', color: '#7ee6ff', border: 'rgba(104, 212, 245, 0.55)', bg: 'rgba(72, 188, 232, 0.10)' },
  epic: { label: '史诗', color: '#df9eff', border: 'rgba(205, 130, 255, 0.60)', bg: 'rgba(182, 92, 242, 0.12)' },
  legendary: { label: '传说', color: '#ffd977', border: 'rgba(255, 212, 102, 0.80)', bg: 'rgba(245, 178, 52, 0.14)' },
  mythic: { label: '神话', color: '#ff8a80', border: 'rgba(255, 118, 96, 0.90)', bg: 'rgba(214, 42, 30, 0.20)' }
};

export const RANK_TITLES = [
  { id: 'rank_0', minUnlocked: 0, title: '初出茅庐', badge: '🍵', color: '#e5d4b3', rarity: 'common' },
  { id: 'rank_3', minUnlocked: 3, title: '茶楼新秀', badge: '🏮', color: '#8ef5b0', rarity: 'common' },
  { id: 'rank_7', minUnlocked: 7, title: '坊巷高手', badge: '⚔️', color: '#7ee6ff', rarity: 'rare' },
  { id: 'rank_12', minUnlocked: 12, title: '榕城名宿', badge: '🦅', color: '#9ed0ff', rarity: 'rare' },
  { id: 'rank_18', minUnlocked: 18, title: '闽江雀圣', badge: '🐉', color: '#df9eff', rarity: 'epic' },
  { id: 'rank_24', minUnlocked: 24, title: '十三水至尊', badge: '👑', color: '#ffd977', rarity: 'legendary' },
  { id: 'rank_30', minUnlocked: 30, title: '八闽牌神', badge: '✨', color: '#ffbe6b', rarity: 'legendary' },
  { id: 'rank_34', minUnlocked: 34, title: '独孤求败·大满贯', badge: '🌌', color: '#ff8a80', rarity: 'mythic' },
  { id: 'rank_45', minUnlocked: 45, title: '黑白通吃·终极圆满', badge: '☯️', color: '#ffe98c', rarity: 'mythic' }
];

export const ACHIEVEMENTS = [
  // =========================================================================
  // 1. Career (牌局历程 — 9 项)
  // =========================================================================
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
    id: 'win_streak_5',
    category: 'career',
    name: '五连天胡',
    desc: '连续 5 局净胜水数大于 0，势不可挡',
    icon: '☄️',
    rarity: 'epic',
    rewardCoins: 20000,
    statKey: 'maxWinStreak',
    target: 5,
    grantTitle: { id: 'title_streak_5', title: '连胜狂魔', badge: '🔥', color: '#df9eff', rarity: 'epic' }
  },
  {
    id: 'perfect_clean_10',
    category: 'career',
    name: '滴水不漏',
    desc: '连续 10 局零倒水、零投降（稳如泰山）',
    icon: '🧊',
    rarity: 'epic',
    rewardCoins: 25000,
    statKey: 'maxCleanStreak',
    target: 10,
    grantTitle: { id: 'title_clean_10', title: '零误宗师', badge: '🧊', color: '#7ee6ff', rarity: 'epic' }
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
  {
    id: 'veteran_100',
    category: 'career',
    name: '百战茶仙',
    desc: '累计完成 100 局十三水实战对局',
    icon: '🎖️',
    rarity: 'epic',
    rewardCoins: 30000,
    statKey: 'gamesPlayed',
    target: 100
  },
  {
    id: 'win_streak_8',
    category: 'career',
    name: '八方不败',
    desc: '连续 8 局净胜水数大于 0，铸就牌桌神话',
    icon: '⚡',
    rarity: 'legendary',
    rewardCoins: 50000,
    statKey: 'maxWinStreak',
    target: 8,
    grantTitle: { id: 'title_streak_8', title: '不败神话', badge: '⚡', color: '#ffd977', rarity: 'legendary' }
  },

  // =========================================================================
  // 2. Signature Hands (神级牌型 — 11 项)
  // =========================================================================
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
  {
    id: 'double_monster',
    category: 'hands',
    name: '双龙出海',
    desc: '单局非倒水且中墩与尾墩同时达到四条及以上（铁支/同花顺/五同）',
    icon: '⚔️',
    rarity: 'legendary',
    rewardCoins: 40000,
    statKey: 'doubleMonsterCount',
    target: 1,
    grantTitle: { id: 'title_double_monster', title: '双龙尊者', badge: '⚔️', color: '#ffd977', rarity: 'legendary' }
  },
  {
    id: 'triple_special_tier',
    category: 'hands',
    name: '三墩皆煞',
    desc: '单局非倒水同时凑齐「头墩三条 + 中墩葫芦及以上 + 尾墩四条及以上」',
    icon: '🔱',
    rarity: 'legendary',
    rewardCoins: 45000,
    statKey: 'tripleBonusTierCount',
    target: 1,
    grantTitle: { id: 'title_triple_tier', title: '三煞鬼才', badge: '🔱', color: '#ffd977', rarity: 'legendary' }
  },
  {
    id: 'wutong_3',
    category: 'hands',
    name: '五同收割机',
    desc: '在 5～8 人加色场累计摆出 3 次「五同」',
    icon: '🐲',
    rarity: 'legendary',
    rewardCoins: 50000,
    statKey: 'fiveOfAKindCount',
    target: 3
  },
  {
    id: 'royal_sf_flush',
    category: 'hands',
    name: '皇家同花顺',
    desc: '非倒水牌局中摆出最大同花顺 10-J-Q-K-A',
    icon: '👑',
    rarity: 'mythic',
    rewardCoins: 80000,
    statKey: 'royalStraightFlushCount',
    target: 1,
    grantTitle: { id: 'title_royal_sf', title: '皇家至尊', badge: '👑', color: '#ff8a80', rarity: 'mythic' }
  },
  {
    id: 'wutong_ace',
    category: 'hands',
    name: '五条A降临',
    desc: '在 5～8 人加色场非倒水摆出至高牌型「五张 A」五同！',
    icon: '🌟',
    rarity: 'mythic',
    rewardCoins: 100000,
    statKey: 'fiveAcesCount',
    target: 1,
    grantTitle: { id: 'title_five_aces', title: '五A天尊', badge: '🐉', color: '#ff8a80', rarity: 'mythic' }
  },

  // =========================================================================
  // 3. Shootouts & Homeruns (枪林弹雨 — 8 项)
  // =========================================================================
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
  {
    id: 'gunner_50',
    category: 'combat',
    name: '加特林牌神',
    desc: '累计对牌友触发 50 次「打枪」，火力压制全场',
    icon: '🔥',
    rarity: 'legendary',
    rewardCoins: 40000,
    statKey: 'totalShootouts',
    target: 50
  },
  {
    id: 'big_water_50',
    category: 'combat',
    name: '五十水屠场',
    desc: '单局净赢 50 水及以上，席卷全场筹码',
    icon: '💀',
    rarity: 'legendary',
    rewardCoins: 45000,
    statKey: 'bestSingleRoundWater',
    target: 50,
    grantTitle: { id: 'title_water_50', title: '屠场杀神', badge: '💀', color: '#ffd977', rarity: 'legendary' }
  },
  {
    id: 'homerun_3',
    category: 'combat',
    name: '三度全垒打',
    desc: '累计达成 3 次「全垒打」通杀全场，名震八闽',
    icon: '💣',
    rarity: 'mythic',
    rewardCoins: 88000,
    statKey: 'homerunCount',
    target: 3,
    grantTitle: { id: 'title_homerun_3', title: '炮王之王', badge: '💥', color: '#ff8a80', rarity: 'mythic' }
  },
  {
    id: 'big_water_100',
    category: 'combat',
    name: '百水封皇',
    desc: '单局净赢 100 水及以上（五同/多枪/全垒打史诗级神局！）',
    icon: '🌋',
    rarity: 'mythic',
    rewardCoins: 100000,
    statKey: 'bestSingleRoundWater',
    target: 100,
    grantTitle: { id: 'title_water_100', title: '百水大帝', badge: '☄️', color: '#ff8a80', rarity: 'mythic' }
  },

  // =========================================================================
  // 4. Wealth & Fun (财富奇遇 — 6 项)
  // =========================================================================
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
    id: 'rich_500k',
    category: 'fun',
    name: '茶楼大掌柜',
    desc: '个人茶资筹码历史峰值突破 500,000 金币',
    icon: '💰',
    rarity: 'epic',
    rewardCoins: 20000,
    statKey: 'maxCoins',
    target: 500000
  },
  {
    id: 'comeback_king',
    category: 'fun',
    name: '绝地翻盘',
    desc: '在个人茶资低于 30,000 金币的绝境下逆袭赢下单局榜首',
    icon: '🦅',
    rarity: 'epic',
    rewardCoins: 25000,
    statKey: 'comebackWinCount',
    target: 1,
    grantTitle: { id: 'title_comeback', title: '逆风翻盘王', badge: '🦅', color: '#df9eff', rarity: 'epic' }
  },
  {
    id: 'rich_1m',
    category: 'fun',
    name: '百万雀王',
    desc: '个人茶资历史峰值突破 1,000,000 金币',
    icon: '💎',
    rarity: 'legendary',
    rewardCoins: 50000,
    statKey: 'maxCoins',
    target: 1000000,
    grantTitle: { id: 'title_rich_1m', title: '百万富豪', badge: '💎', color: '#ffd977', rarity: 'legendary' }
  },
  {
    id: 'rich_5m',
    category: 'fun',
    name: '闽江首富',
    desc: '个人茶资历史峰值突破 5,000,000 金币，富甲榕城',
    icon: '🏛️',
    rarity: 'mythic',
    rewardCoins: 120000,
    statKey: 'maxCoins',
    target: 5000000,
    grantTitle: { id: 'title_rich_5m', title: '闽江首富', badge: '🏛️', color: '#ff8a80', rarity: 'mythic' }
  },

  // =========================================================================
  // 5. Hardcore Negative / Curse Achievements (厄运奇谈 — 11 项高难负向成就)
  // =========================================================================
  {
    id: 'lose_streak_5',
    category: 'curse',
    isNegative: true,
    name: '五连黑脸',
    desc: '连续 5 局净输水数小于 0，手气彻底跌入冰点',
    icon: '🌑',
    rarity: 'epic',
    rewardCoins: 15000,
    statKey: 'maxLoseStreak',
    target: 5
  },
  {
    id: 'foul_streak_3',
    category: 'curse',
    isNegative: true,
    name: '三连相公',
    desc: '连续 3 局触发「倒水/相公」，堪称人形自走炮靶',
    icon: '🌊',
    rarity: 'epic',
    rewardCoins: 18000,
    statKey: 'maxFoulStreak',
    target: 3,
    grantTitle: { id: 'title_foul_streak_3', title: '倒水宗师', badge: '💦', color: '#df9eff', rarity: 'epic' }
  },
  {
    id: 'surrender_doubled_victim',
    category: 'curse',
    isNegative: true,
    name: '投降反遭毒打',
    desc: '抢先「投降」试图止损，却恰逢对手触发全垒打被翻倍扣 6 水/家！',
    icon: '🏳️',
    rarity: 'epic',
    rewardCoins: 20000,
    statKey: 'surrenderDoubledByHomerunCount',
    target: 1,
    grantTitle: { id: 'title_surrender_doubled', title: '止损大师', badge: '🏳️', color: '#df9eff', rarity: 'epic' }
  },
  {
    id: 'bullet_sponge_30',
    category: 'curse',
    isNegative: true,
    name: '人形靶子',
    desc: '累计被牌友「打枪」30 次，浑身弹孔依旧屹立牌桌',
    icon: '🎯',
    rarity: 'epic',
    rewardCoins: 22000,
    statKey: 'timesShotByOthers',
    target: 30
  },
  {
    id: 'foul_master_15',
    category: 'curse',
    isNegative: true,
    name: '相公专业户',
    desc: '累计触发 15 次「倒水/相公」，以身喂枪普度众生',
    icon: '🫠',
    rarity: 'legendary',
    rewardCoins: 35000,
    statKey: 'foulCount',
    target: 15
  },
  {
    id: 'single_shot_by_4',
    category: 'curse',
    isNegative: true,
    name: '万箭穿心',
    desc: '在 5～8 人场单局同时被 4 家及以上对手「打枪」（群起而攻之！）',
    icon: '🏹',
    rarity: 'legendary',
    rewardCoins: 38000,
    statKey: 'maxTimesShotInOneRound',
    target: 4,
    grantTitle: { id: 'title_bullet_sponge', title: '人肉沙包', badge: '🎯', color: '#ffd977', rarity: 'legendary' }
  },
  {
    id: 'lose_streak_8',
    category: 'curse',
    isNegative: true,
    name: '八连非酋王',
    desc: '连续 8 局净输水数小于 0，堪称闽江第一绝世非酋',
    icon: '💀',
    rarity: 'legendary',
    rewardCoins: 40000,
    statKey: 'maxLoseStreak',
    target: 8,
    grantTitle: { id: 'title_lose_streak_8', title: '绝世非酋', badge: '🌑', color: '#ffd977', rarity: 'legendary' }
  },
  {
    id: 'victim_homerun_3',
    category: 'curse',
    isNegative: true,
    name: '全垒打背景板',
    desc: '累计 3 次成为对手达成「全垒打」通杀全场的受害背景板',
    icon: '💣',
    rarity: 'legendary',
    rewardCoins: 42000,
    statKey: 'victimOfHomerunCount',
    target: 3
  },
  {
    id: 'catastrophe_loss_40',
    category: 'curse',
    isNegative: true,
    name: '倾家荡产局',
    desc: '单局净输达到 40 水及以上，一夜回到解放前',
    icon: '📉',
    rarity: 'legendary',
    rewardCoins: 45000,
    statKey: 'worstSingleRoundLoss',
    target: 40,
    grantTitle: { id: 'title_charity_king', title: '慈善赌王', badge: '💸', color: '#ffd977', rarity: 'legendary' }
  },
  {
    id: 'monster_hand_still_lost',
    category: 'curse',
    isNegative: true,
    name: '天牌惨案',
    desc: '非倒水牌局中摆出四条/同花顺/五同神牌，整局最终却依然净输水！',
    icon: '😭',
    rarity: 'mythic',
    rewardCoins: 77000,
    statKey: 'monsterHandLostCount',
    target: 1,
    grantTitle: { id: 'title_cursed_child', title: '天谴之子', badge: '😭', color: '#ff8a80', rarity: 'mythic' }
  },
  {
    id: 'mythic_bankrupt_3',
    category: 'curse',
    isNegative: true,
    name: '三起三落·破产战神',
    desc: '累计 3 次在牌桌上将筹码彻底输光（归零转观战），屡败屡战的真勇士！',
    icon: '🪦',
    rarity: 'mythic',
    rewardCoins: 88000,
    statKey: 'bankruptCount',
    target: 3,
    grantTitle: { id: 'title_bankrupt_god', title: '破产战神', badge: '🪦', color: '#ff8a80', rarity: 'mythic' }
  }
];

export const ACHIEVEMENT_MAP = new Map(ACHIEVEMENTS.map((a) => [a.id, a]));
export const CURSE_TITLE_DURATION_MS = 7 * 24 * 60 * 60 * 1000; // 1 week (7 days)

const RARITY_WEIGHT = { common: 1, rare: 2, epic: 3, legendary: 4, mythic: 5 };

export const EXCLUSIVE_TITLES = ACHIEVEMENTS.filter((a) => a.grantTitle).map((a) => ({
  ...a.grantTitle,
  isNegative: Boolean(a.isNegative || a.category === 'curse'),
  sourceAchievementId: a.id,
  sourceAchievementName: a.name
}));
export const EXCLUSIVE_TITLE_MAP = new Map(EXCLUSIVE_TITLES.map((t) => [t.id, t]));

export function formatCurseRemaining(ms) {
  const safe = Math.max(0, Number(ms || 0));
  const totalMins = Math.ceil(safe / 60000);
  if (totalMins <= 1) return '不足 1 分钟';
  const days = Math.floor(totalMins / (60 * 24));
  const hours = Math.floor((totalMins % (60 * 24)) / 60);
  const mins = totalMins % 60;
  if (days > 0) return hours > 0 ? `${days}天${hours}小时` : `${days}天`;
  if (hours > 0) return mins > 0 ? `${hours}小时${mins}分` : `${hours}小时`;
  return `${mins}分钟`;
}

/**
 * Returns the currently active forced negative title (pinned above avatar frame for 7 days),
 * or `null` if none is active or the 7-day duration has expired (auto-clears expired state).
 */
export function getActiveCurseTitle(user, now = Date.now()) {
  const ct = user?.activeCurseTitle;
  if (!ct || typeof ct !== 'object' || !ct.id || !ct.expiresAt) return null;
  const remainingMs = Number(ct.expiresAt) - now;
  if (remainingMs <= 0) {
    if (user && Object.prototype.hasOwnProperty.call(user, 'activeCurseTitle')) {
      user.activeCurseTitle = null;
    }
    return null;
  }
  return {
    id: ct.id,
    title: ct.title,
    badge: ct.badge,
    color: ct.color || '#ff8a80',
    rarity: ct.rarity || 'epic',
    isNegative: true,
    sourceAchievementId: ct.sourceAchievementId || '',
    sourceAchievementName: ct.sourceAchievementName || '',
    appliedAt: Number(ct.appliedAt || now),
    expiresAt: Number(ct.expiresAt),
    remainingMs,
    remainingText: formatCurseRemaining(remainingMs)
  };
}

/**
 * Forcibly assigns (or replaces) a player's 7-day negative curse title pinned above their avatar frame.
 */
export function applyForcedCurseTitle(user, achievementDef, now = Date.now()) {
  if (!user || !achievementDef?.grantTitle) return null;
  const gt = achievementDef.grantTitle;
  user.activeCurseTitle = {
    id: gt.id,
    title: gt.title,
    badge: gt.badge,
    color: gt.color || '#ff8a80',
    rarity: gt.rarity || achievementDef.rarity || 'epic',
    isNegative: true,
    sourceAchievementId: achievementDef.id,
    sourceAchievementName: achievementDef.name,
    appliedAt: now,
    expiresAt: now + CURSE_TITLE_DURATION_MS
  };
  return getActiveCurseTitle(user, now);
}

export function createDefaultAchievementStats(baseUser = {}) {
  return {
    gamesPlayed: Number(baseUser.gamesPlayed || 0),
    wins: Number(baseUser.wins || 0),
    currentWinStreak: 0,
    maxWinStreak: 0,
    currentCleanStreak: 0,
    maxCleanStreak: 0,
    totalShootouts: 0,
    homerunCount: 0,
    bestSingleRoundWater: 0,
    headTripsCount: 0,
    midFullHouseCount: 0,
    quadsCount: 0,
    straightFlushCount: 0,
    royalStraightFlushCount: 0,
    fiveOfAKindCount: 0,
    fiveAcesCount: 0,
    doubleMonsterCount: 0,
    tripleBonusTierCount: 0,
    baodaoCount: 0,
    surrenderCount: 0,
    foulCount: 0,
    comebackWinCount: 0,
    maxCoins: Number(baseUser.coins || 200000),
    // Hardcore negative / curse stats
    currentLoseStreak: 0,
    maxLoseStreak: 0,
    currentFoulStreak: 0,
    maxFoulStreak: 0,
    timesShotByOthers: 0,
    maxTimesShotInOneRound: 0,
    victimOfHomerunCount: 0,
    surrenderDoubledByHomerunCount: 0,
    worstSingleRoundLoss: 0,
    bankruptCount: 0,
    monsterHandLostCount: 0
  };
}

function isRoyalStraightFlushCards(cards5, category) {
  if (category !== HAND_CATEGORY.STRAIGHT_FLUSH || !Array.isArray(cards5) || cards5.length !== 5) return false;
  const vals = cards5.map((c) => c.val).sort((a, b) => a - b);
  return vals[0] === 10 && vals[1] === 11 && vals[2] === 12 && vals[3] === 13 && vals[4] === 14;
}

function isFiveAcesCards(cards5, category) {
  if (category !== HAND_CATEGORY.FIVE_OF_A_KIND || !Array.isArray(cards5) || cards5.length !== 5) return false;
  return cards5.every((c) => c.val === 14);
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
  user.achievementStats.gamesPlayed = Math.max(user.achievementStats.gamesPlayed, Number(user.gamesPlayed || 0));
  user.achievementStats.wins = Math.max(user.achievementStats.wins, Number(user.wins || 0));
  user.achievementStats.maxCoins = Math.max(user.achievementStats.maxCoins, Number(user.coins || 0));

  if (!user.achievements || typeof user.achievements !== 'object') {
    user.achievements = {};
  }
  if (!user.equippedTitleId) {
    user.equippedTitleId = 'auto';
  }
  // Auto-prune expired 7-day curse title
  getActiveCurseTitle(user);
  return autoEval ? evaluateAndUnlockAchievements(user) : [];
}

/**
 * Evaluates all achievements against `user.achievementStats`, unlocking any newly satisfied ones.
 * Whenever a negative achievement with a `grantTitle` unlocks, it FORCIBLY pins that negative title
 * above the player's avatar frame for 1 week (replacing any previous negative curse title!).
 */
export function evaluateAndUnlockAchievements(user, now = Date.now()) {
  const stats = user.achievementStats || createDefaultAchievementStats(user);
  if (!user.achievements || typeof user.achievements !== 'object') {
    user.achievements = {};
  }

  // Expire any stale curse before evaluating new unlocks
  getActiveCurseTitle(user, now);

  const newlyUnlocked = [];
  const newlyUnlockedNegativeTitleDefs = [];

  for (const def of ACHIEVEMENTS) {
    if (user.achievements[def.id]) continue;
    const currentVal = Number(stats[def.statKey] || 0);
    if (currentVal >= def.target) {
      user.achievements[def.id] = {
        unlockedAt: now,
        claimed: false
      };
      const isNeg = Boolean(def.isNegative || def.category === 'curse');
      if (isNeg && def.grantTitle) {
        newlyUnlockedNegativeTitleDefs.push(def);
      }
      newlyUnlocked.push({
        id: def.id,
        name: def.name,
        icon: def.icon,
        desc: def.desc,
        rarity: def.rarity,
        isNegative: isNeg,
        rewardCoins: def.rewardCoins,
        grantTitle: def.grantTitle ? { ...def.grantTitle, isNegative: isNeg } : null
      });
    }
  }

  // If one or more negative titles unlocked in this evaluation, forcibly apply the highest-rarity one for 7 days
  // (immediately replacing any previous active negative curse title!).
  if (newlyUnlockedNegativeTitleDefs.length > 0) {
    newlyUnlockedNegativeTitleDefs.sort(
      (a, b) => (RARITY_WEIGHT[a.rarity] || 1) - (RARITY_WEIGHT[b.rarity] || 1)
    );
    const chosen = newlyUnlockedNegativeTitleDefs[newlyUnlockedNegativeTitleDefs.length - 1];
    applyForcedCurseTitle(user, chosen, now);
  }

  return newlyUnlocked;
}

/**
 * Updates `user.achievementStats` from a completed round's authoritative results and returns newly unlocked achievements.
 */
export function applyRoundMetricsToStats(user, metrics = {}) {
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

  if (netWater < 0) {
    st.currentLoseStreak = (st.currentLoseStreak || 0) + 1;
    st.maxLoseStreak = Math.max(st.maxLoseStreak || 0, st.currentLoseStreak);
    st.worstSingleRoundLoss = Math.max(st.worstSingleRoundLoss || 0, Math.abs(netWater));
  } else {
    st.currentLoseStreak = 0;
  }

  if (!metrics.isFoul && !metrics.isSurrendered) {
    st.currentCleanStreak = (st.currentCleanStreak || 0) + 1;
    st.maxCleanStreak = Math.max(st.maxCleanStreak || 0, st.currentCleanStreak);
  } else {
    st.currentCleanStreak = 0;
  }

  if (metrics.isFoul) {
    st.currentFoulStreak = (st.currentFoulStreak || 0) + 1;
    st.maxFoulStreak = Math.max(st.maxFoulStreak || 0, st.currentFoulStreak);
  } else {
    st.currentFoulStreak = 0;
  }

  if (netWater > (st.bestSingleRoundWater || 0)) {
    st.bestSingleRoundWater = netWater;
  }

  if (metrics.shotOthers > 0) {
    st.totalShootouts = (st.totalShootouts || 0) + Number(metrics.shotOthers);
  }
  const shotByOthers = Math.max(0, Number(metrics.shotByOthers || 0));
  if (shotByOthers > 0) {
    st.timesShotByOthers = (st.timesShotByOthers || 0) + shotByOthers;
    st.maxTimesShotInOneRound = Math.max(st.maxTimesShotInOneRound || 0, shotByOthers);
  }
  if (metrics.isHomerun) {
    st.homerunCount = (st.homerunCount || 0) + 1;
  }
  if (metrics.wasVictimOfHomerun) {
    st.victimOfHomerunCount = (st.victimOfHomerunCount || 0) + 1;
  }
  if (metrics.isSurrendered) {
    st.surrenderCount = (st.surrenderCount || 0) + 1;
    if (metrics.surrenderDoubledByHomerun) {
      st.surrenderDoubledByHomerunCount = (st.surrenderDoubledByHomerunCount || 0) + 1;
    }
  }
  if (metrics.isFoul) {
    st.foulCount = (st.foulCount || 0) + 1;
  }
  if (metrics.usedSpecial) {
    st.baodaoCount = (st.baodaoCount || 0) + 1;
  }

  // Bankrupt tragedy: entered the round with > 0 coins and finished with 0 coins!
  const wentBankrupt =
    Boolean(metrics.wentBankrupt) ||
    (typeof metrics.coinsBeforeRound === 'number' && metrics.coinsBeforeRound > 0 && Number(user.coins || 0) <= 0);
  if (wentBankrupt) {
    st.bankruptCount = (st.bankruptCount || 0) + 1;
  }

  // Comeback win: started the round below 30,000 coins and won #1 top spot!
  if (metrics.isTopWinner && typeof metrics.coinsBeforeRound === 'number' && metrics.coinsBeforeRound < 30000) {
    st.comebackWinCount = (st.comebackWinCount || 0) + 1;
  }

  // Only award tier-hand achievements on valid (non-foul, non-surrendered) hands!
  if (!metrics.isFoul && !metrics.isSurrendered) {
    const hCat = Number(metrics.headCategory || 0);
    const mCat = Number(metrics.midCategory || 0);
    const tCat = Number(metrics.tailCategory || 0);

    if (hCat === HAND_CATEGORY.TRIPS) {
      st.headTripsCount = (st.headTripsCount || 0) + 1;
    }
    if (mCat === HAND_CATEGORY.FULL_HOUSE) {
      st.midFullHouseCount = (st.midFullHouseCount || 0) + 1;
    }
    if (mCat === HAND_CATEGORY.QUADS || tCat === HAND_CATEGORY.QUADS) {
      st.quadsCount = (st.quadsCount || 0) + 1;
    }
    if (mCat === HAND_CATEGORY.STRAIGHT_FLUSH || tCat === HAND_CATEGORY.STRAIGHT_FLUSH) {
      st.straightFlushCount = (st.straightFlushCount || 0) + 1;
    }
    if (mCat === HAND_CATEGORY.FIVE_OF_A_KIND || tCat === HAND_CATEGORY.FIVE_OF_A_KIND) {
      st.fiveOfAKindCount = (st.fiveOfAKindCount || 0) + 1;
    }

    // Hardcore combinations!
    if (mCat >= HAND_CATEGORY.QUADS && tCat >= HAND_CATEGORY.QUADS) {
      st.doubleMonsterCount = (st.doubleMonsterCount || 0) + 1;
    }
    if (hCat === HAND_CATEGORY.TRIPS && mCat >= HAND_CATEGORY.FULL_HOUSE && tCat >= HAND_CATEGORY.QUADS) {
      st.tripleBonusTierCount = (st.tripleBonusTierCount || 0) + 1;
    }
    if (
      metrics.isRoyalStraightFlush ||
      isRoyalStraightFlushCards(metrics.midCards, mCat) ||
      isRoyalStraightFlushCards(metrics.tailCards, tCat)
    ) {
      st.royalStraightFlushCount = (st.royalStraightFlushCount || 0) + 1;
    }
    if (
      metrics.isFiveAces ||
      isFiveAcesCards(metrics.midCards, mCat) ||
      isFiveAcesCards(metrics.tailCards, tCat)
    ) {
      st.fiveAcesCount = (st.fiveAcesCount || 0) + 1;
    }

    // Tragic irony: played a valid monster hand (Quads / Straight Flush / Five-of-a-Kind) and STILL finished netWater < 0!
    if (netWater < 0 && (mCat >= HAND_CATEGORY.QUADS || tCat >= HAND_CATEGORY.QUADS)) {
      st.monsterHandLostCount = (st.monsterHandLostCount || 0) + 1;
    }
  }

  st.maxCoins = Math.max(st.maxCoins || 0, Number(user.coins || 0));
  return evaluateAndUnlockAchievements(user);
}

export function getPlayerRankTitle(unlockedCount = 0) {
  let best = RANK_TITLES[0];
  for (const rt of RANK_TITLES) {
    if (unlockedCount >= rt.minUnlocked) best = rt;
  }
  return best;
}

/**
 * Returns the active display title for `user`:
 *   - If `user.equippedTitleId` points to an unlocked exclusive title (or unlocked rank title), returns that title!
 *   - Otherwise defaults to the highest unlocked progression rank title.
 */
export function getActivePlayerTitle(user) {
  const recMap = user?.achievements || {};
  const unlockedCount = Object.keys(recMap).length;
  const highestRank = getPlayerRankTitle(unlockedCount);
  const eqId = user?.equippedTitleId || 'auto';

  if (eqId && eqId !== 'auto') {
    const ex = EXCLUSIVE_TITLE_MAP.get(eqId);
    if (ex && recMap[ex.sourceAchievementId]) {
      return { id: ex.id, title: ex.title, badge: ex.badge, color: ex.color, rarity: ex.rarity, isExclusive: true };
    }
    const rk = RANK_TITLES.find((r) => r.id === eqId && unlockedCount >= r.minUnlocked);
    if (rk) {
      return { id: rk.id, title: rk.title, badge: rk.badge, color: rk.color, rarity: rk.rarity, isExclusive: false };
    }
  }

  return {
    id: highestRank.id,
    title: highestRank.title,
    badge: highestRank.badge,
    color: highestRank.color,
    rarity: highestRank.rarity,
    isExclusive: false
  };
}

export function getPlayerAchievementTitle(unlockedCount = 0) {
  return getPlayerRankTitle(unlockedCount);
}

export function getUnlockedTitleList(user) {
  const recMap = user?.achievements || {};
  const unlockedCount = Object.keys(recMap).length;
  const rankList = RANK_TITLES.filter((r) => unlockedCount >= r.minUnlocked).map((r) => ({
    ...r,
    isExclusive: false,
    sourceLabel: `解锁 ${r.minUnlocked} 项成就`
  }));
  const exList = EXCLUSIVE_TITLES.filter((t) => Boolean(recMap[t.sourceAchievementId])).map((t) => ({
    ...t,
    isExclusive: true,
    sourceLabel: `专属成就「${t.sourceAchievementName}」`
  }));
  return { rankList, exList, allUnlocked: [...exList, ...rankList.reverse()] };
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

  const rarityWeight = { mythic: 5, legendary: 4, epic: 3, rare: 2, common: 1 };
  const sortOrder = (it) => (it.unlocked && !it.claimed ? 0 : !it.unlocked ? 1 : 2);
  items.sort((a, b) => sortOrder(a) - sortOrder(b) || b.pct - a.pct || (rarityWeight[b.rarity] || 0) - (rarityWeight[a.rarity] || 0));

  return {
    items,
    unlockedCount,
    claimedCount,
    unclaimedCount,
    unclaimedCoins,
    totalCount: ACHIEVEMENTS.length,
    titleInfo: getActivePlayerTitle(user),
    rankTitleInfo: getPlayerRankTitle(unlockedCount),
    equippedTitleId: user?.equippedTitleId || 'auto',
    unlockedTitles: getUnlockedTitleList(user)
  };
}

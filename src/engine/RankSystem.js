/**
 * Fuzhou Shisanshui Ranked Mode & Tier Engine (`src/engine/RankSystem.js`)
 * Shared by both backend (`AuthStore.mjs` / `RoomManager.mjs`) and frontend (`WebOverlay.js` / `AuthLobbyUI.js`).
 *
 * Rules of Ranked Mode:
 *   1. Strictly human-only (ZERO AI bots allowed in ranked rooms or ranked settlement).
 *   2. Auto-arrange is strictly disabled (`disableAutoArrange = true`, no smartPlans sent).
 *   3. 8 Major Tiers (21 Divisions): 青铜 → 白银 → 黄金 → 铂金 → 钻石 → 雀坛大师 → 榕城宗师 → 闽江雀神.
 */

export const RANK_SEASON_ID = 'S1';
export const RANK_SEASON_NAME = 'S1 · 闽江论剑赛季';
export const INITIAL_RANK_RP = 1000;
export const MIN_RANK_RP = 800;

export const RANK_TIERS = [
  { id: 'bronze_3', major: 'bronze', majorName: '青铜', name: '青铜 III', badge: '🥉', minRp: 0, maxRp: 1049, color: '#d4956a', bg: 'rgba(180, 112, 66, 0.22)', border: 'rgba(212, 149, 106, 0.6)' },
  { id: 'bronze_2', major: 'bronze', majorName: '青铜', name: '青铜 II', badge: '🥉', minRp: 1050, maxRp: 1149, color: '#d4956a', bg: 'rgba(180, 112, 66, 0.24)', border: 'rgba(212, 149, 106, 0.65)' },
  { id: 'bronze_1', major: 'bronze', majorName: '青铜', name: '青铜 I', badge: '🥉', minRp: 1150, maxRp: 1249, color: '#e0a57a', bg: 'rgba(196, 124, 74, 0.26)', border: 'rgba(224, 165, 122, 0.7)' },

  { id: 'silver_3', major: 'silver', majorName: '白银', name: '白银 III', badge: '🥈', minRp: 1250, maxRp: 1349, color: '#d6e1ee', bg: 'rgba(176, 194, 214, 0.2)', border: 'rgba(214, 225, 238, 0.6)' },
  { id: 'silver_2', major: 'silver', majorName: '白银', name: '白银 II', badge: '🥈', minRp: 1350, maxRp: 1449, color: '#d6e1ee', bg: 'rgba(176, 194, 214, 0.24)', border: 'rgba(214, 225, 238, 0.65)' },
  { id: 'silver_1', major: 'silver', majorName: '白银', name: '白银 I', badge: '🥈', minRp: 1450, maxRp: 1549, color: '#e6effa', bg: 'rgba(196, 212, 232, 0.26)', border: 'rgba(230, 239, 250, 0.72)' },

  { id: 'gold_3', major: 'gold', majorName: '黄金', name: '黄金 III', badge: '🥇', minRp: 1550, maxRp: 1649, color: '#ffd966', bg: 'rgba(230, 174, 46, 0.22)', border: 'rgba(255, 217, 102, 0.65)' },
  { id: 'gold_2', major: 'gold', majorName: '黄金', name: '黄金 II', badge: '🥇', minRp: 1650, maxRp: 1749, color: '#ffd966', bg: 'rgba(230, 174, 46, 0.25)', border: 'rgba(255, 217, 102, 0.72)' },
  { id: 'gold_1', major: 'gold', majorName: '黄金', name: '黄金 I', badge: '🥇', minRp: 1750, maxRp: 1849, color: '#ffe58f', bg: 'rgba(245, 188, 56, 0.28)', border: 'rgba(255, 229, 143, 0.78)' },

  { id: 'platinum_3', major: 'platinum', majorName: '铂金', name: '铂金 III', badge: '💠', minRp: 1850, maxRp: 1999, color: '#6be8df', bg: 'rgba(42, 168, 160, 0.24)', border: 'rgba(107, 232, 223, 0.65)' },
  { id: 'platinum_2', major: 'platinum', majorName: '铂金', name: '铂金 II', badge: '💠', minRp: 2000, maxRp: 2149, color: '#6be8df', bg: 'rgba(42, 168, 160, 0.27)', border: 'rgba(107, 232, 223, 0.72)' },
  { id: 'platinum_1', major: 'platinum', majorName: '铂金', name: '铂金 I', badge: '💠', minRp: 2150, maxRp: 2299, color: '#8ef5ed', bg: 'rgba(56, 192, 184, 0.3)', border: 'rgba(142, 245, 237, 0.78)' },

  { id: 'diamond_3', major: 'diamond', majorName: '钻石', name: '钻石 III', badge: '💎', minRp: 2300, maxRp: 2449, color: '#7cb9ff', bg: 'rgba(54, 120, 218, 0.26)', border: 'rgba(124, 185, 255, 0.68)' },
  { id: 'diamond_2', major: 'diamond', majorName: '钻石', name: '钻石 II', badge: '💎', minRp: 2450, maxRp: 2599, color: '#7cb9ff', bg: 'rgba(54, 120, 218, 0.3)', border: 'rgba(124, 185, 255, 0.75)' },
  { id: 'diamond_1', major: 'diamond', majorName: '钻石', name: '钻石 I', badge: '💎', minRp: 2600, maxRp: 2749, color: '#a3cfff', bg: 'rgba(72, 138, 238, 0.34)', border: 'rgba(163, 207, 255, 0.82)' },

  { id: 'master', major: 'master', majorName: '大师', name: '雀坛大师', badge: '👑', minRp: 2750, maxRp: 3099, color: '#d094ff', bg: 'rgba(136, 56, 210, 0.28)', border: 'rgba(208, 148, 255, 0.76)' },
  { id: 'grandmaster', major: 'grandmaster', majorName: '宗师', name: '榕城宗师', badge: '🔥', minRp: 3100, maxRp: 3499, color: '#ff8a6b', bg: 'rgba(196, 54, 34, 0.3)', border: 'rgba(255, 138, 107, 0.82)' },
  { id: 'legend', major: 'legend', majorName: '雀神', name: '闽江雀神', badge: '🐉', minRp: 3500, maxRp: Infinity, color: '#ffe98c', bg: 'linear-gradient(135deg, rgba(168, 28, 22, 0.48), rgba(196, 132, 26, 0.38))', border: '#ffd966' }
];

export const RANK_MAJOR_SUMMARY = [
  { major: 'bronze', name: '青铜', badge: '🥉', range: '800 ~ 1,249 RP', divisions: 'III / II / I', color: '#d4956a' },
  { major: 'silver', name: '白银', badge: '🥈', range: '1,250 ~ 1,549 RP', divisions: 'III / II / I', color: '#d6e1ee' },
  { major: 'gold', name: '黄金', badge: '🥇', range: '1,550 ~ 1,849 RP', divisions: 'III / II / I', color: '#ffd966' },
  { major: 'platinum', name: '铂金', badge: '💠', range: '1,850 ~ 2,299 RP', divisions: 'III / II / I', color: '#6be8df' },
  { major: 'diamond', name: '钻石', badge: '💎', range: '2,300 ~ 2,749 RP', divisions: 'III / II / I', color: '#7cb9ff' },
  { major: 'master', name: '雀坛大师', badge: '👑', range: '2,750 ~ 3,099 RP', divisions: '大师段', color: '#d094ff' },
  { major: 'grandmaster', name: '榕城宗师', badge: '🔥', range: '3,100 ~ 3,499 RP', divisions: '宗师段', color: '#ff8a6b' },
  { major: 'legend', name: '闽江雀神', badge: '🐉', range: '3,500+ RP', divisions: '至高荣耀', color: '#ffe98c' }
];

export function getRankInfoByRp(rawRp = INITIAL_RANK_RP) {
  const rp = Math.max(MIN_RANK_RP, Math.round(Number(rawRp ?? INITIAL_RANK_RP)));
  let idx = 0;
  for (let i = 0; i < RANK_TIERS.length; i++) {
    if (rp >= RANK_TIERS[i].minRp) idx = i;
  }
  const tier = RANK_TIERS[idx];
  const nextTier = RANK_TIERS[idx + 1] || null;
  const floorRp = idx === 0 ? MIN_RANK_RP : tier.minRp;
  const nextMinRp = nextTier ? nextTier.minRp : null;
  const span = nextMinRp !== null ? Math.max(1, nextMinRp - floorRp) : 1;
  const pct = nextMinRp !== null ? Math.max(0, Math.min(100, Math.round(((rp - floorRp) / span) * 100))) : 100;
  const rpToNext = nextMinRp !== null ? Math.max(0, nextMinRp - rp) : 0;

  return {
    rp,
    tierIndex: idx,
    id: tier.id,
    major: tier.major,
    majorName: tier.majorName,
    name: tier.name,
    badge: tier.badge,
    color: tier.color,
    bg: tier.bg,
    border: tier.border,
    nextTierName: nextTier ? nextTier.name : null,
    nextTierBadge: nextTier ? nextTier.badge : null,
    nextMinRp,
    rpToNext,
    pct
  };
}

export function ensureUserRankState(user) {
  if (!user) return null;
  if (!user.rankedStats || typeof user.rankedStats !== 'object') {
    user.rankedStats = {};
  }
  const rs = user.rankedStats;
  if (!Number.isFinite(Number(rs.rp))) rs.rp = INITIAL_RANK_RP;
  rs.rp = Math.max(MIN_RANK_RP, Math.round(Number(rs.rp)));
  if (!Number.isFinite(Number(rs.peakRp)) || rs.peakRp < rs.rp) rs.peakRp = rs.rp;
  rs.games = Number(rs.games || 0);
  rs.wins = Number(rs.wins || 0);
  rs.topWins = Number(rs.topWins || 0);
  rs.winStreak = Number(rs.winStreak || 0);
  rs.bestWinStreak = Number(rs.bestWinStreak || 0);
  rs.homeruns = Number(rs.homeruns || 0);
  rs.shootouts = Number(rs.shootouts || 0);
  rs.seasonId = rs.seasonId || RANK_SEASON_ID;
  if (!Array.isArray(rs.history)) rs.history = [];
  return rs;
}

export function buildPublicRankSummary(user) {
  const rs = ensureUserRankState(user);
  const info = getRankInfoByRp(rs.rp);
  const peakInfo = getRankInfoByRp(rs.peakRp);
  const winRate = rs.games > 0 ? Math.round((rs.wins / rs.games) * 100) : 0;
  return {
    ...info,
    seasonId: rs.seasonId || RANK_SEASON_ID,
    seasonName: RANK_SEASON_NAME,
    peakRp: rs.peakRp,
    peakTierName: peakInfo.name,
    peakTierBadge: peakInfo.badge,
    games: rs.games,
    wins: rs.wins,
    topWins: rs.topWins,
    winRate,
    winStreak: rs.winStreak,
    bestWinStreak: rs.bestWinStreak,
    homeruns: rs.homeruns,
    shootouts: rs.shootouts,
    history: rs.history.slice(0, 15)
  };
}

/**
 * Calculates single-round RP change and applies it to `user.rankedStats`.
 * Returns a rich settlement breakdown for UI display (including promotion/demotion status).
 */
export function applyRankedRoundSettlement(
  user,
  {
    netWater = 0,
    isTopWinner = false,
    shotOthers = 0,
    isHomerun = false,
    isFoul = false,
    isSurrendered = false,
    playerCount = 4,
    gameMode = 'classic4'
  } = {}
) {
  const rs = ensureUserRankState(user);
  const beforeInfo = getRankInfoByRp(rs.rp);
  const w = Number(netWater || 0);

  let baseDelta = 0;
  if (w > 0) {
    baseDelta = Math.min(48, Math.max(12, Math.round(10 + w * 1.6)));
  } else if (w === 0) {
    baseDelta = 2;
  } else {
    baseDelta = -Math.min(40, Math.max(10, Math.round(8 + Math.abs(w) * 1.4)));
  }

  let bonusDelta = 0;
  const reasons = [];

  if (w > 0) {
    rs.wins += 1;
    rs.winStreak += 1;
    if (rs.winStreak > rs.bestWinStreak) rs.bestWinStreak = rs.winStreak;
  } else if (w < 0) {
    rs.winStreak = 0;
  }

  if (isTopWinner && w > 0) {
    rs.topWins += 1;
    bonusDelta += 6;
    reasons.push('本局头名 +6');
  }

  const shots = Math.max(0, Number(shotOthers || 0));
  if (shots > 0) {
    rs.shootouts += shots;
    const shotBonus = Math.min(12, shots * 4);
    bonusDelta += shotBonus;
    reasons.push(`打枪×${shots} +${shotBonus}`);
  }

  if (isHomerun) {
    rs.homeruns += 1;
    bonusDelta += 12;
    reasons.push('全垒打 +12');
  }

  if (w > 0 && rs.winStreak >= 2) {
    const streakBonus = Math.min(12, (rs.winStreak - 1) * 3);
    bonusDelta += streakBonus;
    reasons.push(`${rs.winStreak}连胜 +${streakBonus}`);
  }

  if (isFoul) {
    bonusDelta -= 6;
    reasons.push('倒水 -6');
  } else if (isSurrendered && w < 0) {
    reasons.push('投降止损');
  }

  let totalDelta = baseDelta + bonusDelta;

  // Player-count scaling: reward full 4+ player competitive tables slightly more on wins
  if (totalDelta > 0) {
    const mult = playerCount >= 4 ? 1.15 : playerCount === 3 ? 1.0 : 0.9;
    totalDelta = Math.round(totalDelta * mult);
  }

  const newRp = Math.max(MIN_RANK_RP, rs.rp + totalDelta);
  const actualDelta = newRp - rs.rp;

  rs.games += 1;
  rs.rp = newRp;
  if (rs.rp > rs.peakRp) rs.peakRp = rs.rp;

  const afterInfo = getRankInfoByRp(rs.rp);
  const promoted = afterInfo.tierIndex > beforeInfo.tierIndex;
  const demoted = afterInfo.tierIndex < beforeInfo.tierIndex;
  const isMajorChange = beforeInfo.major !== afterInfo.major;

  rs.history.unshift({
    ts: Date.now(),
    delta: actualDelta,
    rpAfter: rs.rp,
    netWater: w,
    rankName: afterInfo.name,
    rankBadge: afterInfo.badge,
    promoted,
    demoted,
    isMajorChange,
    gameMode,
    playerCount
  });
  if (rs.history.length > 20) rs.history.length = 20;

  return {
    rpBefore: beforeInfo.rp,
    rpAfter: afterInfo.rp,
    rpDelta: actualDelta,
    tierBefore: {
      id: beforeInfo.id,
      major: beforeInfo.major,
      majorName: beforeInfo.majorName,
      name: beforeInfo.name,
      badge: beforeInfo.badge,
      color: beforeInfo.color
    },
    tierAfter: {
      id: afterInfo.id,
      major: afterInfo.major,
      majorName: afterInfo.majorName,
      name: afterInfo.name,
      badge: afterInfo.badge,
      color: afterInfo.color
    },
    promoted,
    demoted,
    isMajorChange,
    reasons,
    winStreak: rs.winStreak,
    rpToNext: afterInfo.rpToNext,
    nextTierName: afterInfo.nextTierName,
    pct: afterInfo.pct
  };
}

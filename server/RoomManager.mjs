import {
  dealHandsForCount,
  fillRemainingSlotsRandomly,
  detectSpecialHand,
  findBestArrangements,
  settleFourPlayerRound
} from '../src/engine/ShisanshuiEngine.js';
import { buildPublicRankSummary } from '../src/engine/RankSystem.js';
import { getActiveCurseTitle } from '../src/engine/Achievements.js';

const BOT_PROFILES = [
  { nickname: '榕城阿杰·AI', avatarId: 'ajie' },
  { nickname: '三坊七巷·AI', avatarId: 'sanfang' },
  { nickname: '马尾老林·AI', avatarId: 'laolin' },
  { nickname: '闽江少侠·AI', avatarId: 'hero' },
  { nickname: '鼓山茶仙·AI', avatarId: 'ajie' },
  { nickname: '台江雀神·AI', avatarId: 'sanfang' },
  { nickname: '西湖剑客·AI', avatarId: 'laolin' },
  { nickname: '烟台山主·AI', avatarId: 'hero' }
];

export class RoomManager {
  constructor(authStore, sendToUser, broadcastLobby) {
    this.authStore = authStore;
    this.sendToUser = sendToUser;
    this.broadcastLobby = broadcastLobby;

    this.rooms = new Map();       // roomId -> RoomObject
    this.userRoomMap = new Map(); // userId -> roomId (both seated players AND spectators!)

    this.createSeedShowcaseRoom();
  }

  createSeedShowcaseRoom() {
    if (!this.rooms.has('553718')) {
      const botHostId = 'bot_seed_ajie';
      this.rooms.set('553718', {
        id: '553718',
        name: '三坊七巷·雅韵包厢',
        hostId: botHostId,
        gameMode: 'classic4',
        maxPlayers: 4,
        disableAutoArrange: true,
        arrangeSeconds: 300,
        totalRounds: 10,
        roundCurrent: 0,
        baseStake: 1000,
        hasPassword: false,
        password: '',
        autoFillBots: false,
        phase: 'waiting',
        deadlineTs: 0,
        surrenderDeadlineTs: 0,
        surrenderedSeatIndex: null,
        arrangeTimer: null,
        botTimers: [],
        isSeedRoom: true,
        activeSeatIndices: [],
        spectators: new Map(),
        seats: [
          {
            seatIndex: 0,
            userId: botHostId,
            nickname: '榕城阿杰(茶博士)',
            avatarId: 'ajie',
            coins: 200000,
            isBot: true,
            online: true,
            ready: true,
            submitted: false,
            surrendered: false,
            inRound: false
          },
          null,
          null,
          null
        ],
        privateHands: {},
        submissions: {},
        nextRoundVotes: new Set(),
        lastRoundSummary: null,
        createdAt: Date.now()
      });
    }

    if (!this.rooms.has('888520')) {
      const botHost8 = 'bot_seed_ext8';
      this.rooms.set('888520', {
        id: '888520',
        name: '闽江夜宴·八人加色五同场',
        hostId: botHost8,
        gameMode: 'ext8',
        maxPlayers: 8,
        disableAutoArrange: true,
        arrangeSeconds: 300,
        totalRounds: 10,
        roundCurrent: 0,
        baseStake: 1000,
        hasPassword: false,
        password: '',
        autoFillBots: false,
        phase: 'waiting',
        deadlineTs: 0,
        surrenderDeadlineTs: 0,
        surrenderedSeatIndex: null,
        arrangeTimer: null,
        botTimers: [],
        isSeedRoom: true,
        activeSeatIndices: [],
        spectators: new Map(),
        seats: [
          {
            seatIndex: 0,
            userId: botHost8,
            nickname: '马尾老林(八人桌主)',
            avatarId: 'laolin',
            coins: 200000,
            isBot: true,
            online: true,
            ready: true,
            submitted: false,
            surrendered: false,
            inRound: false
          },
          ...Array(7).fill(null)
        ],
        privateHands: {},
        submissions: {},
        nextRoundVotes: new Set(),
        lastRoundSummary: null,
        createdAt: Date.now() - 1000
      });
    }
  }

  generateRoomCode() {
    for (let attempt = 0; attempt < 200; attempt++) {
      const code = String(Math.floor(100000 + Math.random() * 900000));
      if (!this.rooms.has(code)) return code;
    }
    return String(Date.now()).slice(-6);
  }

  getAgreeStats(room) {
    const seated = room.seats.filter(Boolean);
    const agreed = seated.filter((s) => s.userId === room.hostId || s.ready);
    return {
      seatedCount: seated.length,
      agreedCount: agreed.length,
      canStart: seated.length >= 2 && agreed.length === seated.length
    };
  }

  getSeatCurseTitle(seat) {
    if (!seat || seat.isBot) return null;
    const realUid = seat.originalUserId || seat.userId;
    const u = realUid ? this.authStore.usersById.get(realUid) : null;
    if (!u) return null;
    return getActiveCurseTitle(u);
  }

  getSeatRankMeta(seat) {
    if (!seat || seat.isBot) return null;
    const realUid = seat.originalUserId || seat.userId;
    const u = realUid ? this.authStore.usersById.get(realUid) : null;
    if (!u) return null;
    const info = buildPublicRankSummary(u);
    return {
      rankId: info.id,
      rankName: info.name,
      rankBadge: info.badge,
      rankColor: info.color,
      rankRp: info.rp
    };
  }

  listPublicRooms() {
    const list = [];
    for (const r of this.rooms.values()) {
      const seated = r.seats.filter(Boolean);
      const humanCount = seated.filter((s) => !s.isBot).length;
      const spectatorCount = r.spectators.size;
      const hostSeat = seated.find((s) => s.userId === r.hostId) || seated[0];
      list.push({
        id: r.id,
        name: r.name,
        isRanked: Boolean(r.isRanked),
        hostNickname: hostSeat ? hostSeat.nickname : '茶楼掌柜',
        hostAvatarId: hostSeat ? hostSeat.avatarId : 'ajie',
        playerCount: seated.length,
        humanCount,
        spectatorCount,
        gameMode: r.gameMode || 'classic4',
        maxPlayers: r.maxPlayers || r.seats.length,
        disableAutoArrange: r.isRanked ? true : r.disableAutoArrange !== false,
        arrangeSeconds: r.arrangeSeconds || 300,
        totalRounds: r.totalRounds,
        roundCurrent: r.roundCurrent,
        baseStake: r.baseStake,
        hasPassword: r.hasPassword,
        phase: r.phase
      });
    }
    return list.sort((a, b) => {
      if (a.phase === 'waiting' && b.phase !== 'waiting') return -1;
      if (a.phase !== 'waiting' && b.phase === 'waiting') return 1;
      if (a.isRanked && !b.isRanked) return -1;
      if (!a.isRanked && b.isRanked) return 1;
      return b.humanCount - a.humanCount;
    });
  }

  serializeRoomForClient(room) {
    const stats = this.getAgreeStats(room);
    return {
      id: room.id,
      name: room.name,
      isRanked: Boolean(room.isRanked),
      hostId: room.hostId,
      gameMode: room.gameMode || 'classic4',
      maxPlayers: room.maxPlayers || room.seats.length,
      disableAutoArrange: room.isRanked ? true : room.disableAutoArrange !== false,
      arrangeSeconds: room.arrangeSeconds || 300,
      totalRounds: room.totalRounds,
      roundCurrent: room.roundCurrent,
      baseStake: room.baseStake,
      hasPassword: room.hasPassword,
      phase: room.phase,
      deadlineTs: room.deadlineTs,
      surrenderDeadlineTs: room.surrenderDeadlineTs || 0,
      surrenderedSeatIndex: room.surrenderedSeatIndex ?? null,
      seatedCount: stats.seatedCount,
      agreedCount: stats.agreedCount,
      canStart: stats.canStart && (!room.isRanked || !room.seats.some((s) => s && s.isBot)),
      activeSeatIndices: room.activeSeatIndices || [],
      nextRoundReadyIds: [...room.nextRoundVotes],
      spectators: [...room.spectators.values()],
      seats: room.seats.map((s, idx) =>
        s
          ? {
              seatIndex: idx,
              userId: s.userId,
              nickname: s.nickname,
              avatarId: s.avatarId,
              coins: s.coins,
              isBot: s.isBot,
              online: s.online,
              ready: s.userId === room.hostId ? true : Boolean(s.ready),
              submitted: s.submitted,
              surrendered: Boolean(s.surrendered),
              inRound: Boolean(s.inRound),
              rank: this.getSeatRankMeta(s),
              curseTitle: this.getSeatCurseTitle(s)
            }
          : null
      )
    };
  }

  broadcastRoomState(room) {
    const payload = { room: this.serializeRoomForClient(room) };
    this.broadcastToRoom(room, 'ROOM_STATE', payload);
  }

  broadcastToRoom(room, type, payload) {
    for (const s of room.seats) {
      if (s && !s.isBot) {
        this.sendToUser(s.userId, type, payload);
      }
    }
    for (const spec of room.spectators.values()) {
      this.sendToUser(spec.userId, type, payload);
    }
  }

  getRoomOfUser(userId) {
    const rid = this.userRoomMap.get(userId);
    return rid ? this.rooms.get(rid) || null : null;
  }

  createRoom(user, opts = {}) {
    if ((user.coins || 0) <= 0) {
      throw new Error('您的筹码已输光（0金币），不能开局游戏！可进入其他房间观战，或点击左上角头像领取茶资补给');
    }
    this.leaveRoom(user.id);

    const roomId = this.generateRoomCode();
    const isRanked = Boolean(opts.isRanked);
    const gameMode = opts.gameMode === 'ext8' ? 'ext8' : 'classic4';
    const maxPlayers = gameMode === 'ext8' ? 8 : 4;
    // Ranked mode STRICTLY disables auto-arrange regardless of client option!
    // Casual rooms default to disabled auto-arrange unless host explicitly enables it.
    const disableAutoArrange = isRanked
      ? true
      : opts.disableAutoArrange !== undefined
      ? Boolean(opts.disableAutoArrange)
      : true;
    // Arrange time up to 5 minutes (300s), defaulting to 300s!
    const rawSec = Number(opts.arrangeSeconds ?? 300);
    const arrangeSeconds = Math.min(300, Math.max(5, Number.isFinite(rawSec) ? Math.round(rawSec) : 300));
    const defaultName = isRanked ? `${user.nickname}的排位桌` : `${user.nickname}的茶桌`;
    const cleanName = String(opts.name || defaultName).trim().slice(0, 18) || defaultName;
    const totalRounds = [5, 10, 20].includes(Number(opts.totalRounds)) ? Number(opts.totalRounds) : 10;
    const baseStake = [500, 1000, 5000].includes(Number(opts.baseStake)) ? Number(opts.baseStake) : 1000;
    const password = String(opts.password || '').trim().slice(0, 12);

    const room = {
      id: roomId,
      name: cleanName,
      isRanked,
      hostId: user.id,
      gameMode,
      maxPlayers,
      disableAutoArrange,
      arrangeSeconds,
      totalRounds,
      roundCurrent: 0,
      baseStake,
      hasPassword: password.length > 0,
      password,
      autoFillBots: false,
      phase: 'waiting',
      deadlineTs: 0,
      surrenderDeadlineTs: 0,
      surrenderedSeatIndex: null,
      arrangeTimer: null,
      botTimers: [],
      isSeedRoom: false,
      activeSeatIndices: [],
      spectators: new Map(),
      seats: [
        {
          seatIndex: 0,
          userId: user.id,
          nickname: user.nickname,
          avatarId: user.avatarId,
          coins: user.coins,
          isBot: false,
          online: true,
          ready: true,
          submitted: false,
          surrendered: false,
          inRound: false
        },
        ...Array(maxPlayers - 1).fill(null)
      ],
      privateHands: {},
      submissions: {},
      nextRoundVotes: new Set(),
      lastRoundSummary: null,
      createdAt: Date.now()
    };

    this.rooms.set(roomId, room);
    this.userRoomMap.set(user.id, roomId);
    this.broadcastLobby();
    return room;
  }

  /**
   * Joins a room as a player OR seamlessly enters Spectator Mode (`asSpectator = true`,
   * OR automatically when the game is already in progress / all 4 seats are full of humans!).
   */
  joinRoom(user, roomId, password = '', asSpectator = false) {
    const code = String(roomId || '').trim();
    const room = this.rooms.get(code);
    if (!room) {
      throw new Error(`未找到房号为 ${code} 的茶桌雅间`);
    }

    // 1. Check if already seated in this room (reconnection!)
    const existingSeat = room.seats.find((s) => s && (s.userId === user.id || s.originalUserId === user.id));
    if (existingSeat) {
      // If round is not mid-arranging and user has 0 coins, convert them to spectator!
      if ((user.coins || 0) <= 0 && room.phase !== 'arranging') {
        room.seats[existingSeat.seatIndex] = null;
        room.nextRoundVotes?.delete(user.id);
        room.spectators.set(user.id, {
          userId: user.id,
          nickname: user.nickname,
          avatarId: user.avatarId,
          coins: 0,
          online: true
        });
        if (!room.seats.some((s) => s && s.userId === room.hostId && !s.isBot)) {
          const nextHuman = room.seats.find((s) => s && !s.isBot);
          if (nextHuman) {
            room.hostId = nextHuman.userId;
            nextHuman.ready = true;
          }
        }
        this.userRoomMap.set(user.id, room.id);
        this.broadcastRoomState(room);
        this.sendSpectatorSyncPayload(room, user.id);
        return room;
      }
      // Restore human control even if temporarily substituted!
      existingSeat.userId = user.id;
      delete existingSeat.originalUserId;
      existingSeat.isBot = false;
      existingSeat.online = true;
      existingSeat.nickname = user.nickname;
      existingSeat.avatarId = user.avatarId;
      existingSeat.coins = user.coins;
      room.spectators.delete(user.id);
      this.userRoomMap.set(user.id, room.id);
      this.broadcastRoomState(room);
      this.sendReconnectGamePayload(room, existingSeat.seatIndex, user.id);
      return room;
    }

    // 2. Check if already spectating this room
    if (room.spectators.has(user.id) && (asSpectator || (user.coins || 0) <= 0 || room.phase !== 'waiting')) {
      const sp = room.spectators.get(user.id);
      sp.online = true;
      sp.nickname = user.nickname;
      sp.avatarId = user.avatarId;
      sp.coins = user.coins;
      this.userRoomMap.set(user.id, room.id);
      this.broadcastRoomState(room);
      this.sendSpectatorSyncPayload(room, user.id);
      return room;
    }

    // Leave any other room first
    const prevRoom = this.getRoomOfUser(user.id);
    if (prevRoom && prevRoom.id !== room.id) {
      this.leaveRoom(user.id);
    }

    if (room.hasPassword && room.password !== String(password || '').trim()) {
      throw new Error('雅间密码不正确');
    }

    // Find available seat if trying to sit down during waiting phase (0-coin players automatically enter as Spectators!)
    let emptyIdx = -1;
    const isBrokeUser = (user.coins || 0) <= 0;
    const forceSpectate = asSpectator || isBrokeUser;
    if (!forceSpectate && room.phase === 'waiting') {
      emptyIdx = room.seats.findIndex((s) => s === null);
      if (emptyIdx === -1) {
        for (let k = room.seats.length - 1; k >= 0; k--) {
          if (room.seats[k] && room.seats[k].isBot) {
            room.seats[k] = null;
            emptyIdx = k;
            break;
          }
        }
      }
    }

    // Enter Spectator Mode if requested, OR if user has 0 coins, OR if game is in progress / seats full!
    if (forceSpectate || room.phase !== 'waiting' || emptyIdx === -1) {
      room.spectators.set(user.id, {
        userId: user.id,
        nickname: user.nickname,
        avatarId: user.avatarId,
        coins: user.coins,
        online: true
      });
      this.userRoomMap.set(user.id, room.id);
      this.broadcastRoomState(room);
      this.sendSpectatorSyncPayload(room, user.id);
      if (isBrokeUser && !asSpectator) {
        this.sendToUser(user.id, 'PLAYERS_MOVED_TO_SPECTATOR', {
          players: [{ seatIndex: -1, userId: user.id, nickname: user.nickname }]
        });
      }
      this.broadcastLobby();
      return room;
    }

    // Otherwise sit down in `emptyIdx`
    room.spectators.delete(user.id);
    const currentHostSeat = room.seats.find((s) => s && s.userId === room.hostId);
    const becomesHost = !currentHostSeat || currentHostSeat.isBot;
    if (becomesHost) {
      room.hostId = user.id;
    }

    room.seats[emptyIdx] = {
      seatIndex: emptyIdx,
      userId: user.id,
      nickname: user.nickname,
      avatarId: user.avatarId,
      coins: user.coins,
      isBot: false,
      online: true,
      ready: becomesHost ? true : false,
      submitted: false,
      inRound: false
    };

    this.userRoomMap.set(user.id, room.id);
    this.broadcastRoomState(room);
    this.broadcastLobby();
    return room;
  }

  /**
   * Allows a spectator in a room to sit down at an open seat (between rounds or in waiting phase)
   */
  takeSeatFromSpectator(user, preferredSeatIdx = null) {
    const room = this.getRoomOfUser(user.id);
    if (!room) throw new Error('您不在任何房间中');
    if (room.seats.some((s) => s && s.userId === user.id)) return room;
    if ((user.coins || 0) <= 0) {
      throw new Error('您的场上筹码已输光（0金币），不能继续游戏，当前仅可观战！（可返回大厅点击左上角头像领取补给）');
    }

    if (room.phase === 'arranging') {
      throw new Error('本局正在理牌中，请等本局开牌结束后入座参战');
    }
    if (room.phase === 'settled') {
      room.phase = 'waiting';
      room.nextRoundVotes.clear();
    }

    const idx =
      preferredSeatIdx !== null && room.seats[preferredSeatIdx] === null
        ? preferredSeatIdx
        : room.seats.findIndex((s) => s === null);
    if (idx === -1) throw new Error(`当前 ${room.seats.length} 个座位已满，请继续观战或等空位`);

    room.spectators.delete(user.id);
    const currentHostSeat = room.seats.find((s) => s && s.userId === room.hostId && !s.isBot);
    if (!currentHostSeat) {
      room.hostId = user.id;
    }

    room.seats[idx] = {
      seatIndex: idx,
      userId: user.id,
      nickname: user.nickname,
      avatarId: user.avatarId,
      coins: user.coins,
      isBot: false,
      online: true,
      ready: room.hostId === user.id,
      submitted: false,
      inRound: false
    };

    this.broadcastRoomState(room);
    this.broadcastLobby();
    return room;
  }

  /**
   * Allows a seated player (when not mid-round) to stand up and become a spectator!
   */
  switchToSpectator(user) {
    const room = this.getRoomOfUser(user.id);
    if (!room) return;
    if (room.phase === 'arranging') {
      throw new Error('本局正在理牌中，无法切为观战');
    }
    const seatIdx = room.seats.findIndex((s) => s && s.userId === user.id);
    if (seatIdx === -1) return;

    room.seats[seatIdx] = null;
    room.spectators.set(user.id, {
      userId: user.id,
      nickname: user.nickname,
      avatarId: user.avatarId,
      coins: user.coins,
      online: true
    });

    if (room.phase === 'settled') {
      room.phase = 'waiting';
      room.nextRoundVotes.clear();
    }

    // Reassign host if needed
    if (room.hostId === user.id) {
      const nextHuman = room.seats.find((s) => s && !s.isBot);
      if (nextHuman) {
        room.hostId = nextHuman.userId;
        nextHuman.ready = true;
      }
    }

    this.broadcastRoomState(room);
    this.broadcastLobby();
  }

  sendSpectatorSyncPayload(room, userId) {
    if (room.phase === 'arranging') {
      // Send spectator view of active round WITHOUT exposing anyone's private cards!
      this.sendToUser(userId, 'SPECTATE_ROUND', {
        roomId: room.id,
        isRanked: Boolean(room.isRanked),
        gameMode: room.gameMode || 'classic4',
        maxPlayers: room.maxPlayers || room.seats.length,
        roundCurrent: room.roundCurrent,
        roundTotal: room.totalRounds,
        activeSeatIndices: room.activeSeatIndices,
        deadlineTs: room.deadlineTs,
        surrenderDeadlineTs: room.surrenderDeadlineTs || 0,
        surrenderedSeatIndex: room.surrenderedSeatIndex ?? null
      });
    } else if (room.phase === 'settled' && room.lastRoundSummary) {
      this.sendToUser(userId, 'ROUND_SHOWDOWN', room.lastRoundSummary);
    }
  }

  kickPlayer(hostUserId, targetSeatIndex) {
    const room = this.getRoomOfUser(hostUserId);
    if (!room) throw new Error('您不在任何房间中');
    if (room.hostId !== hostUserId) throw new Error('只有房主可以踢出房间内的玩家');
    if (room.phase === 'arranging') throw new Error('本局正在理牌比牌中，请在候场或单局结束后踢人');

    const idx = Number(targetSeatIndex);
    if (Number.isNaN(idx) || idx < 0 || idx >= room.seats.length) throw new Error('座位号无效');
    const target = room.seats[idx];
    if (!target) throw new Error('该座位当前为空');
    if (target.userId === hostUserId) throw new Error('房主不能踢出自己');

    room.seats[idx] = null;

    if (!target.isBot) {
      this.userRoomMap.delete(target.userId);
      const freshTargetUser = this.authStore.usersById.get(target.userId);
      this.sendToUser(target.userId, 'ROOM_KICKED', {
        roomId: room.id,
        roomName: room.name,
        message: `您已被房主请出雅间「${room.name}」`,
        user: freshTargetUser ? this.authStore.sanitizeUser(freshTargetUser) : null,
        rooms: this.listPublicRooms()
      });
    }

    if (room.phase === 'settled') {
      room.phase = 'waiting';
      room.nextRoundVotes.clear();
    }

    this.broadcastRoomState(room);
    this.broadcastLobby();
  }

  quickMatch(user) {
    if ((user.coins || 0) <= 0) {
      throw new Error('您的茶资筹码已清空（0金币），请先点击左上角头像免费领取茶资补给后再快速匹配');
    }
    const existing = this.getRoomOfUser(user.id);
    if (existing) return existing;

    for (const r of this.rooms.values()) {
      if (!r.isRanked && r.phase === 'waiting' && !r.hasPassword) {
        const openOrBot = r.seats.some((s) => s === null || s.isBot);
        if (openOrBot) {
          return this.joinRoom(user, r.id);
        }
      }
    }
    return this.createRoom(user, { name: `${user.nickname}的快速局`, isRanked: false });
  }

  quickMatchRanked(user, gameMode = 'classic4') {
    if ((user.coins || 0) <= 0) {
      throw new Error('您的茶资筹码已清空（0金币），请先点击左上角头像免费领取茶资补给后再参加排位赛');
    }
    const mode = gameMode === 'ext8' ? 'ext8' : 'classic4';
    const existing = this.getRoomOfUser(user.id);
    if (existing) {
      if (existing.isRanked) return existing;
      if (existing.phase === 'arranging') {
        throw new Error('您当前有正在进行的普通牌局，请等本局结束后再匹配排位赛');
      }
      this.leaveRoom(user.id);
    }

    for (const r of this.rooms.values()) {
      if (
        r.isRanked &&
        r.phase === 'waiting' &&
        !r.hasPassword &&
        (r.gameMode || 'classic4') === mode &&
        r.seats.some((s) => s === null) &&
        !r.seats.some((s) => s && s.isBot)
      ) {
        return this.joinRoom(user, r.id);
      }
    }
    return this.createRoom(user, {
      name: mode === 'ext8' ? `${user.nickname}的8人排位赛` : `${user.nickname}的排位赛`,
      isRanked: true,
      gameMode: mode,
      disableAutoArrange: true,
      totalRounds: 10,
      baseStake: 1000
    });
  }

  leaveRoom(userId) {
    const room = this.getRoomOfUser(userId);
    if (!room) return;

    this.userRoomMap.delete(userId);

    // If user was a spectator, remove cleanly
    if (room.spectators.has(userId)) {
      room.spectators.delete(userId);
      this.checkDestroyEmptyRoom(room);
      return;
    }

    const seatIdx = room.seats.findIndex((s) => s && s.userId === userId);
    if (seatIdx === -1) return;

    if (room.phase === 'arranging' && room.activeSeatIndices.includes(seatIdx)) {
      // Preserve `originalUserId` so coins won/lost in this round still settle accurately to the real user (zero missing coins!)
      const leavingSeat = room.seats[seatIdx];
      const botId = `bot_sub_${Date.now()}_${seatIdx}`;
      room.seats[seatIdx] = {
        seatIndex: seatIdx,
        userId: botId,
        originalUserId: userId,
        nickname: room.isRanked ? `${leavingSeat.nickname}(掉线托管)` : `${leavingSeat.nickname}(暂离代打)`,
        avatarId: leavingSeat.avatarId,
        coins: leavingSeat.coins,
        isBot: !room.isRanked,
        isTempSub: true,
        isDisconnectedForfeit: Boolean(room.isRanked),
        online: false,
        ready: true,
        submitted: leavingSeat.submitted,
        inRound: true
      };
      if (!leavingSeat.submitted && room.privateHands[seatIdx]) {
        const randFill = fillRemainingSlotsRandomly(room.privateHands[seatIdx], room.drafts?.[seatIdx]);
        this.submitSeatArrangement(room, seatIdx, {
          head: randFill.head,
          mid: randFill.mid,
          tail: randFill.tail,
          useSpecial: false
        });
      }
    } else {
      room.seats[seatIdx] = null;
    }

    if (this.checkDestroyEmptyRoom(room)) return;

    if (room.hostId === userId) {
      const remainingHumans = room.seats.filter((s) => s && !s.isBot);
      if (remainingHumans.length > 0) {
        room.hostId = remainingHumans[0].userId;
        remainingHumans[0].ready = true;
      }
    }

    this.broadcastRoomState(room);
    this.broadcastLobby();
  }

  checkDestroyEmptyRoom(room) {
    const remainingSeatedHumans = room.seats.filter((s) => s && !s.isBot);
    const remainingSpecs = room.spectators.size;
    // Do not destroy mid-round if a temp-sub round is still resolving
    const hasTempSub = room.seats.some((s) => s && s.isTempSub);
    if (remainingSeatedHumans.length === 0 && remainingSpecs === 0 && !hasTempSub) {
      this.clearRoomTimers(room);
      if (room.isSeedRoom) {
        this.rooms.delete(room.id);
        this.createSeedShowcaseRoom();
      } else {
        this.rooms.delete(room.id);
      }
      this.broadcastLobby();
      return true;
    }
    this.broadcastRoomState(room);
    this.broadcastLobby();
    return false;
  }

  markUserConnection(userId, isOnline) {
    const room = this.getRoomOfUser(userId);
    if (!room) return;
    if (room.spectators.has(userId)) {
      room.spectators.get(userId).online = isOnline;
      this.broadcastRoomState(room);
      if (isOnline) this.sendSpectatorSyncPayload(room, userId);
      return;
    }
    const seat = room.seats.find((s) => s && s.userId === userId);
    if (seat) {
      seat.online = isOnline;
      this.broadcastRoomState(room);
      if (isOnline) {
        this.sendReconnectGamePayload(room, seat.seatIndex, userId);
      }
    }
  }

  sendReconnectGamePayload(room, seatIndex, userId) {
    if (room.phase === 'arranging' && room.privateHands[seatIndex]) {
      const mode = room.gameMode || 'classic4';
      const playerCount = room.activeSeatIndices?.length || room.seats.filter(Boolean).length || 4;
      const disableAuto = room.isRanked ? true : room.disableAutoArrange !== false;
      const hand13 = room.privateHands[seatIndex];
      const smartPlans = disableAuto ? [] : findBestArrangements(hand13, mode, playerCount);
      const detectedSpecial = detectSpecialHand(hand13, mode, playerCount);
      this.sendToUser(userId, 'DEAL_CARDS', {
        roomId: room.id,
        isRanked: Boolean(room.isRanked),
        gameMode: mode,
        maxPlayers: room.maxPlayers || room.seats.length,
        disableAutoArrange: disableAuto,
        arrangeSeconds: room.arrangeSeconds || 300,
        roundCurrent: room.roundCurrent,
        roundTotal: room.totalRounds,
        activeSeatIndices: room.activeSeatIndices,
        hand13,
        smartPlans,
        detectedSpecial,
        draft: room.drafts?.[seatIndex] || null,
        submittedPlan: room.submissions[seatIndex] || null,
        deadlineTs: room.deadlineTs,
        surrenderDeadlineTs: room.surrenderDeadlineTs || 0,
        surrenderedSeatIndex: room.surrenderedSeatIndex ?? null,
        alreadySubmitted: Boolean(room.submissions[seatIndex]),
        alreadySurrendered: Boolean(room.submissions[seatIndex]?.surrendered)
      });
    } else if (room.phase === 'settled' && room.lastRoundSummary) {
      this.sendToUser(userId, 'ROUND_SHOWDOWN', room.lastRoundSummary);
    }
  }

  toggleReady(userId) {
    const room = this.getRoomOfUser(userId);
    if (!room || room.phase !== 'waiting') return;
    const seat = room.seats.find((s) => s && s.userId === userId);
    if (!seat || seat.userId === room.hostId) return;
    seat.ready = !seat.ready;
    this.broadcastRoomState(room);
  }

  addBotToRoom(userId, preferredSeatIdx = null) {
    const room = this.getRoomOfUser(userId);
    if (!room) throw new Error('您不在任何房间中');
    if (room.isRanked) throw new Error('⚔️ 排位赛严禁添加 AI 陪练，仅限真实玩家同台竞技！');
    if (room.hostId !== userId) throw new Error('仅房主可邀请 AI 茶客陪练');
    if (room.phase !== 'waiting') throw new Error('对局进行中无法增减座位');

    const targetIdx =
      preferredSeatIdx !== null && room.seats[preferredSeatIdx] === null
        ? preferredSeatIdx
        : room.seats.findIndex((s) => s === null);
    if (targetIdx === -1) throw new Error(`${room.seats.length}个座位均已满员`);

    const usedNames = new Set(room.seats.filter(Boolean).map((s) => s.nickname));
    const profile = BOT_PROFILES.find((p) => !usedNames.has(p.nickname)) || BOT_PROFILES[targetIdx % BOT_PROFILES.length];

    room.seats[targetIdx] = {
      seatIndex: targetIdx,
      userId: `bot_${room.id}_${targetIdx}_${Date.now().toString(36)}`,
      nickname: profile.nickname,
      avatarId: profile.avatarId,
      coins: 200000,
      isBot: true,
      online: true,
      ready: true,
      submitted: false,
      surrendered: false,
      inRound: false
    };

    this.broadcastRoomState(room);
    this.broadcastLobby();
  }

  fillBotsInRoom(userId) {
    const room = this.getRoomOfUser(userId);
    if (!room) throw new Error('您不在任何房间中');
    if (room.isRanked) throw new Error('⚔️ 排位赛严禁补满 AI，仅限真实玩家同台竞技！');
    if (room.hostId !== userId) throw new Error('仅房主可一键补满 AI 陪练');
    if (room.phase !== 'waiting') throw new Error('对局进行中无法增减座位');

    const usedNames = new Set(room.seats.filter(Boolean).map((s) => s.nickname));
    for (let idx = 0; idx < room.seats.length; idx++) {
      if (room.seats[idx] === null) {
        const profile = BOT_PROFILES.find((p) => !usedNames.has(p.nickname)) || BOT_PROFILES[idx % BOT_PROFILES.length];
        usedNames.add(profile.nickname);
        room.seats[idx] = {
          seatIndex: idx,
          userId: `bot_${room.id}_${idx}_${Date.now().toString(36)}`,
          nickname: profile.nickname,
          avatarId: profile.avatarId,
          coins: 200000,
          isBot: true,
          online: true,
          ready: true,
          submitted: false,
          surrendered: false,
          inRound: false
        };
      }
    }

    this.broadcastRoomState(room);
    this.broadcastLobby();
  }

  removeBotFromRoom(userId, seatIndex) {
    this.kickPlayer(userId, seatIndex);
  }

  startGame(userId) {
    const room = this.getRoomOfUser(userId);
    if (!room) throw new Error('未找到所在房间');
    if (room.hostId !== userId) throw new Error('仅房主可以开始牌局');
    if (room.phase !== 'waiting' && room.phase !== 'settled') {
      throw new Error('当前局正在进行中');
    }

    // Convert any seated players whose chips are <= 0 into spectators before starting!
    if (this.convertBrokePlayersToSpectators(room, true)) {
      if (!room.seats.some((s) => s && s.userId === userId)) {
        throw new Error('您的场上筹码已输光，不能继续游戏，已自动转为观战！');
      }
    }

    if (room.isRanked && room.seats.some((s) => s && s.isBot)) {
      throw new Error('⚔️ 排位赛开赛不允许有 AI 玩家，请先移除所有 AI！');
    }

    const stats = this.getAgreeStats(room);
    if (stats.seatedCount < 2) {
      throw new Error(
        room.isRanked
          ? '⚔️ 排位赛至少需要 2 名真实玩家在座方可开赛（不允许AI）'
          : '至少需要 2 名有筹码的玩家在座方可开局（筹码输光玩家已转为观战）'
      );
    }
    if (stats.agreedCount < stats.seatedCount) {
      const unreadyNames = room.seats
        .filter((s) => s && s.userId !== room.hostId && !s.ready)
        .map((s) => `「${s.nickname}」`)
        .join('、');
      throw new Error(`需房内所有玩家全部准备方可开局，请等待 ${unreadyNames} 准备（或由房主将其踢出）`);
    }

    this.dealNewRound(room);
  }

  /**
   * Checks all seated players in `room` for `coins <= 0` ("场上筹码输光的玩家，不能继续游戏，需转成观战").
   * Immediately moves broke human players out of `room.seats` into `room.spectators` (keeping them inside the room!),
   * reassigns host if the previous host ran out of chips, and optionally switches `settled -> waiting` if < 2 seated remain.
   * Returns an array of converted player summaries (`[{ seatIndex, userId, nickname }]`) or `null`.
   */
  convertBrokePlayersToSpectators(room, switchWaitingIfShort = false) {
    const converted = [];
    for (let i = 0; i < room.seats.length; i++) {
      const s = room.seats[i];
      if (!s) continue;
      const realUserId = s.originalUserId || (!s.isBot ? s.userId : null);
      const currentCoins = realUserId
        ? (this.authStore.usersById.get(realUserId)?.coins ?? s.coins)
        : s.coins;

      if (currentCoins <= 0) {
        room.seats[i] = null;
        if (realUserId) {
          room.nextRoundVotes?.delete(realUserId);
          // Only move into spectators if the user is still associated with this room (didn't manually LEAVE_ROOM)
          if (this.userRoomMap.get(realUserId) === room.id) {
            const freshUser = this.authStore.usersById.get(realUserId);
            room.spectators.set(realUserId, {
              userId: realUserId,
              nickname: freshUser ? freshUser.nickname : s.nickname,
              avatarId: freshUser ? freshUser.avatarId : s.avatarId,
              coins: 0,
              online: Boolean(s.online)
            });
            converted.push({
              seatIndex: i,
              userId: realUserId,
              nickname: freshUser ? freshUser.nickname : s.nickname
            });
          }
        }
      }
    }

    if (converted.length === 0) return null;

    // Reassign host if the previous host ran out of chips and moved to spectator
    if (!room.seats.some((s) => s && s.userId === room.hostId && !s.isBot)) {
      const nextHuman = room.seats.find((s) => s && !s.isBot);
      if (nextHuman) {
        room.hostId = nextHuman.userId;
        nextHuman.ready = true;
      }
    }

    if (switchWaitingIfShort && room.phase === 'settled' && room.seats.filter(Boolean).length < 2) {
      room.phase = 'waiting';
      room.nextRoundVotes.clear();
    }

    if (switchWaitingIfShort) {
      this.broadcastRoomState(room);
      this.broadcastToRoom(room, 'PLAYERS_MOVED_TO_SPECTATOR', { players: converted });
      this.broadcastLobby();
    }

    return converted;
  }

  dealNewRound(room) {
    this.clearRoomTimers(room);
    // Clean up any departed temp-sub seats from previous round before starting new round!
    for (let i = 0; i < room.seats.length; i++) {
      if (room.seats[i]?.isTempSub) {
        room.seats[i] = null;
      }
    }
    this.convertBrokePlayersToSpectators(room, true);
    if (!this.rooms.has(room.id)) return;
    const activeCountCheck = room.seats.filter(Boolean).length;
    if (activeCountCheck < 2 || (room.isRanked && room.seats.some((s) => s && s.isBot))) {
      room.phase = 'waiting';
      this.broadcastRoomState(room);
      this.broadcastLobby();
      return;
    }

    if (room.roundCurrent >= room.totalRounds) {
      room.roundCurrent = 1;
    } else {
      room.roundCurrent += 1;
    }

    const activeIndices = [];
    room.seats.forEach((s, idx) => {
      if (s) {
        s.inRound = true;
        s.submitted = false;
        s.surrendered = false;
        activeIndices.push(idx);
      }
    });
    room.activeSeatIndices = activeIndices;

    const mode = room.gameMode || 'classic4';
    const disableAuto = room.isRanked ? true : room.disableAutoArrange !== false;
    const arrangeSeconds = Math.min(300, Math.max(5, Number(room.arrangeSeconds || 300)));
    const now = Date.now();
    room.phase = 'arranging';
    room.privateHands = {};
    room.drafts = {};
    room.submissions = {};
    room.nextRoundVotes.clear();
    room.lastRoundSummary = null;
    room.deadlineTs = now + arrangeSeconds * 1000;
    room.surrenderDeadlineTs = 0;
    room.surrenderedSeatIndex = null;

    const playerCount = activeIndices.length;
    const handPool = dealHandsForCount(playerCount, mode);

    activeIndices.forEach((seatIdx, dealOrder) => {
      const seat = room.seats[seatIdx];
      const cards13 = handPool[dealOrder];
      room.privateHands[seatIdx] = cards13;

      if (seat.isBot) {
        const timer = setTimeout(() => {
          if (room.phase !== 'arranging' || room.submissions[seatIdx]) return;
          const best = findBestArrangements(cards13, mode, playerCount)[0];
          this.submitSeatArrangement(room, seatIdx, {
            head: best.head,
            mid: best.mid,
            tail: best.tail,
            useSpecial: Boolean(best.special)
          });
        }, 700 + dealOrder * 320);
        room.botTimers.push(timer);
      } else {
        const smartPlans = disableAuto ? [] : findBestArrangements(cards13, mode, playerCount);
        const detectedSpecial = detectSpecialHand(cards13, mode, playerCount);
        this.sendToUser(seat.userId, 'DEAL_CARDS', {
          roomId: room.id,
          isRanked: Boolean(room.isRanked),
          gameMode: mode,
          maxPlayers: room.maxPlayers || room.seats.length,
          disableAutoArrange: disableAuto,
          arrangeSeconds,
          deckTotalCards: mode === 'ext8' && activeIndices.length > 4 ? activeIndices.length * 13 : 52,
          roundCurrent: room.roundCurrent,
          roundTotal: room.totalRounds,
          activeSeatIndices: activeIndices,
          hand13: cards13,
          smartPlans,
          detectedSpecial,
          deadlineTs: room.deadlineTs,
          surrenderDeadlineTs: room.surrenderDeadlineTs,
          surrenderedSeatIndex: null,
          alreadySubmitted: false,
          alreadySurrendered: false
        });
      }
    });

    // Notify all spectators that a new round is being arranged!
    for (const spec of room.spectators.values()) {
      this.sendSpectatorSyncPayload(room, spec.userId);
    }

    // Timeout handler: fill ONLY unfilled card slots randomly (`到时间之后没有填的牌区，直接随机摆牌`)!
    room.arrangeTimer = setTimeout(() => {
      if (room.phase !== 'arranging') return;
      for (const sIdx of room.activeSeatIndices) {
        if (!room.submissions[sIdx] && room.privateHands[sIdx]) {
          const randPlan = fillRemainingSlotsRandomly(room.privateHands[sIdx], room.drafts?.[sIdx]);
          this.submitSeatArrangement(room, sIdx, {
            head: randPlan.head,
            mid: randPlan.mid,
            tail: randPlan.tail,
            useSpecial: false
          });
        }
      }
    }, arrangeSeconds * 1000 + 300);

    this.broadcastRoomState(room);
    this.broadcastLobby();
  }

  /**
   * Authoritative Single-Player Surrender ("去掉投降的10秒时间限制，保留最多一个人投降，先点先投降，投降默认各家输3水")
   */
  surrenderRound(userId) {
    const room = this.getRoomOfUser(userId);
    if (!room || room.phase !== 'arranging') {
      throw new Error('当前不在可投降的理牌阶段');
    }
    const seat = room.seats.find((s) => s && s.userId === userId);
    if (!seat || !room.activeSeatIndices.includes(seat.seatIndex)) {
      throw new Error('您当前在观战席，未参与本局牌桌');
    }
    if (room.submissions[seat.seatIndex]) {
      throw new Error('您已锁定摆牌，无法再投降');
    }
    if (room.surrenderedSeatIndex !== null && room.surrenderedSeatIndex !== undefined) {
      const firstSeat = room.seats[room.surrenderedSeatIndex];
      throw new Error(`慢了一步！「${firstSeat ? firstSeat.nickname : '其他玩家'}」已抢先投降（每局最多允许 1 人投降）`);
    }

    room.surrenderedSeatIndex = seat.seatIndex;
    seat.surrendered = true;
    seat.submitted = true;

    const mode = room.gameMode || 'classic4';
    const playerCount = room.activeSeatIndices.length;
    const dealt = room.privateHands[seat.seatIndex];
    const best = findBestArrangements(dealt, mode, playerCount)[0];
    room.submissions[seat.seatIndex] = {
      head: best.head,
      mid: best.mid,
      tail: best.tail,
      special: null,
      useSpecial: false,
      surrendered: true
    };

    this.broadcastToRoom(room, 'PLAYER_SURRENDERED', {
      seatIndex: seat.seatIndex,
      userId: seat.userId,
      nickname: seat.nickname
    });
    this.broadcastRoomState(room);

    // If only 2 players are in the round, OR if all remaining unsubmitted players are AI bots, auto-complete & settle immediately!
    const unsubmittedIndices = room.activeSeatIndices.filter((idx) => !room.submissions[idx]);
    const onlyBotsRemaining =
      unsubmittedIndices.length > 0 && unsubmittedIndices.every((idx) => Boolean(room.seats[idx]?.isBot));

    if (room.activeSeatIndices.length === 2 || onlyBotsRemaining) {
      for (const sIdx of unsubmittedIndices) {
        if (room.privateHands[sIdx]) {
          const otherBest = findBestArrangements(room.privateHands[sIdx], mode, playerCount)[0];
          room.submissions[sIdx] = {
            head: otherBest.head,
            mid: otherBest.mid,
            tail: otherBest.tail,
            special: otherBest.special || null,
            useSpecial: Boolean(otherBest.special),
            surrendered: false
          };
          if (room.seats[sIdx]) room.seats[sIdx].submitted = true;
        }
      }
      this.resolveRoundShowdown(room);
      return;
    }

    if (room.activeSeatIndices.every((idx) => Boolean(room.submissions[idx]))) {
      this.resolveRoundShowdown(room);
    }
  }

  /**
   * Saves live partial slot placement (`head`, `mid`, `tail` card IDs) so if the timer expires,
   * the server keeps the player's placed cards and randomly fills ONLY the unfilled slots!
   */
  updateUserDraft(userId, payload = {}) {
    const room = this.getRoomOfUser(userId);
    if (!room || room.phase !== 'arranging') return;
    const seat = room.seats.find((s) => s && s.userId === userId);
    if (!seat || room.submissions[seat.seatIndex]) return;
    if (!room.drafts) room.drafts = {};
    room.drafts[seat.seatIndex] = {
      head: Array.isArray(payload.head) ? payload.head.slice(0, 3) : [],
      mid: Array.isArray(payload.mid) ? payload.mid.slice(0, 5) : [],
      tail: Array.isArray(payload.tail) ? payload.tail.slice(0, 5) : []
    };
  }

  submitUserArrangement(userId, payload) {
    const room = this.getRoomOfUser(userId);
    if (!room || room.phase !== 'arranging') {
      throw new Error('当前不在理牌阶段');
    }
    const seat = room.seats.find((s) => s && s.userId === userId);
    if (!seat || !room.activeSeatIndices.includes(seat.seatIndex)) {
      throw new Error('您当前处于观战席，未参与本局摆牌');
    }
    if (room.submissions[seat.seatIndex]) return;

    const mode = room.gameMode || 'classic4';
    const playerCount = room.activeSeatIndices.length;
    const dealt = room.privateHands[seat.seatIndex];
    const useSpecial = Boolean(payload.useSpecial);

    if (useSpecial) {
      const authSpecial = detectSpecialHand(dealt, mode, playerCount);
      if (!authSpecial) {
        throw new Error('当前手牌不满足「报到」或特殊牌型条件');
      }
      const part = authSpecial.partition || findBestArrangements(dealt, mode, playerCount)[0];
      this.submitSeatArrangement(room, seat.seatIndex, {
        head: part.head,
        mid: part.mid,
        tail: part.tail,
        useSpecial: true
      });
      return;
    }

    const headIds = (payload.head || []).map((c) => c.id);
    const midIds = (payload.mid || []).map((c) => c.id);
    const tailIds = (payload.tail || []).map((c) => c.id);
    const allSubmittedIds = [...headIds, ...midIds, ...tailIds];

    if (headIds.length !== 3 || midIds.length !== 5 || tailIds.length !== 5) {
      throw new Error('摆牌数量不完整（需头墩3张、中墩5张、尾墩5张）');
    }

    const cardById = new Map(dealt.map((c) => [c.id, c]));
    if (new Set(allSubmittedIds).size !== 13 || allSubmittedIds.some((cid) => !cardById.has(cid))) {
      throw new Error('提交的手牌与服务端发牌不一致');
    }

    const head = headIds.map((id) => cardById.get(id));
    const mid = midIds.map((id) => cardById.get(id));
    const tail = tailIds.map((id) => cardById.get(id));

    // Do NOT block foul ("不限制倒水摆放，一旦倒水，默认按被其他玩家打枪")!
    this.submitSeatArrangement(room, seat.seatIndex, { head, mid, tail, useSpecial: false });
  }

  submitSeatArrangement(room, seatIndex, { head, mid, tail, useSpecial }) {
    const mode = room.gameMode || 'classic4';
    const playerCount = room.activeSeatIndices.length;
    const special = detectSpecialHand(room.privateHands[seatIndex], mode, playerCount);
    const isUsingSpecial = Boolean(useSpecial && special);

    room.submissions[seatIndex] = {
      head,
      mid,
      tail,
      special,
      useSpecial: isUsingSpecial
    };
    if (room.seats[seatIndex]) {
      room.seats[seatIndex].submitted = true;
    }

    this.broadcastRoomState(room);

    // Note: Declaring 报到 NEVER force-settles unsubmitted human players!
    // Other human players must still be allowed to arrange their hands and compare tiers against each other!

    // If all human players have submitted and only AI bots remain unsubmitted, finish bots immediately without waiting!
    const pendingSeats = room.activeSeatIndices.filter((idx) => !room.submissions[idx]);
    if (!room.isRanked && pendingSeats.length > 0 && pendingSeats.every((idx) => Boolean(room.seats[idx]?.isBot))) {
      for (const bIdx of pendingSeats) {
        if (room.privateHands[bIdx]) {
          const botBest = findBestArrangements(room.privateHands[bIdx], mode, playerCount)[0];
          room.submissions[bIdx] = {
            head: botBest.head,
            mid: botBest.mid,
            tail: botBest.tail,
            special: botBest.special || null,
            useSpecial: Boolean(botBest.special)
          };
          if (room.seats[bIdx]) room.seats[bIdx].submitted = true;
        }
      }
    }

    if (room.activeSeatIndices.every((idx) => Boolean(room.submissions[idx]))) {
      this.resolveRoundShowdown(room);
    }
  }

  resolveRoundShowdown(room) {
    this.clearRoomTimers(room);
    room.phase = 'settled';
    room.deadlineTs = 0;

    const mode = room.gameMode || 'classic4';
    const playersMap = {};
    for (const sIdx of room.activeSeatIndices) {
      playersMap[`seat_${sIdx}`] = room.submissions[sIdx];
    }

    const settlement = settleFourPlayerRound(playersMap, room.baseStake, mode);
    const updatedScores = {};
    const unlockedBySeat = {};
    const unlockedNotifications = [];
    const rankChangesBySeat = {};

    // Ranked RP settles ONLY when room is ranked, >=2 seats participated, and ZERO AI bots participated!
    const validRankedRound =
      Boolean(room.isRanked) &&
      room.activeSeatIndices.length >= 2 &&
      room.activeSeatIndices.every((idx) => {
        const s = room.seats[idx];
        return s && (Boolean(s.originalUserId) || !s.isBot);
      });

    for (const sIdx of room.activeSeatIndices) {
      const key = `seat_${sIdx}`;
      const seat = room.seats[sIdx];
      if (!seat) continue;
      const res = settlement.results[key];
      const delta = res.coinDelta;
      const isTopWinner = settlement.topWinner === key;

      // Credit/debit real user account EVEN IF they disconnected mid-round (`originalUserId`)! Zero lost coins!
      const realAccountUserId = seat.originalUserId || (!seat.isBot ? seat.userId : null);
      if (realAccountUserId) {
        const coinsBeforeRound = this.authStore.usersById.get(realAccountUserId)?.coins ?? seat.coins;
        const plan = playersMap[key];
        const shotByOthers = (settlement.shootouts || []).filter((sh) => sh.target === key).length;
        const rec = this.authStore.recordRoundResult(realAccountUserId, {
          coinDelta: delta,
          coinsBeforeRound,
          netWater: res.netWater,
          isTopWinner,
          shotOthers: res.shotOthers || 0,
          shotByOthers,
          isHomerun: settlement.homerunWinner === key,
          wasVictimOfHomerun: Boolean(settlement.homerunWinner && settlement.homerunWinner !== key),
          isFoul: Boolean(res.evals?.isFoul),
          isSurrendered: Boolean(res.evals?.isSurrendered),
          surrenderDoubledByHomerun: Boolean(settlement.surrenderDoubledByHomerun),
          usedSpecial: Boolean(res.evals?.special),
          headCategory: res.evals?.head?.category || 0,
          midCategory: res.evals?.mid?.category || 0,
          tailCategory: res.evals?.tail?.category || 0,
          midCards: plan?.mid || [],
          tailCards: plan?.tail || [],
          isRanked: validRankedRound,
          playerCount: room.activeSeatIndices.length,
          gameMode: mode
        });
        seat.coins = rec ? rec.coins : Math.max(0, seat.coins + delta);
        updatedScores[key] = seat.coins;
        if (rec?.rankChange) {
          rankChangesBySeat[key] = rec.rankChange;
        }
        if (rec && rec.newlyUnlocked?.length > 0) {
          unlockedBySeat[key] = rec.newlyUnlocked;
          unlockedNotifications.push({
            userId: realAccountUserId,
            unlocked: rec.newlyUnlocked,
            user: rec.user
          });
        } else if (rec?.user) {
          // Keep client's achievement & ranked stats up to date even when no new badge unlocked
          this.sendToUser(realAccountUserId, 'USER_SYNC', { user: rec.user });
        }
      } else {
        seat.coins = Math.max(0, seat.coins + delta);
        if (seat.coins < 20000) seat.coins += 100000;
        updatedScores[key] = seat.coins;
      }
    }

    // Snapshot all seats BEFORE removing broke/temp-sub seats so ROUND_SHOWDOWN still displays everyone's final round hand & 0-coin balance!
    const seatsSnapshot = room.seats.map((s) =>
      s
        ? {
            seatIndex: s.seatIndex,
            userId: s.userId,
            nickname: s.nickname,
            avatarId: s.avatarId,
            coins: s.coins,
            isBot: s.isBot,
            rank: this.getSeatRankMeta(s),
            curseTitle: this.getSeatCurseTitle(s)
          }
        : null
    );

    // Clean up any departed temp-sub seats now that coins are settled
    for (let i = 0; i < room.seats.length; i++) {
      if (room.seats[i]?.isTempSub) {
        room.seats[i] = null;
      }
    }

    // "场上筹码输光的玩家，不能继续游戏，需转成观战": immediately convert any player whose chips hit <= 0 into a spectator!
    const brokeSpectators = this.convertBrokePlayersToSpectators(room, false) || [];

    const isMatchOver = room.roundCurrent >= room.totalRounds;
    const showdownPayload = {
      roomId: room.id,
      isRanked: Boolean(room.isRanked),
      gameMode: mode,
      maxPlayers: room.maxPlayers || room.seats.length,
      roundCurrent: room.roundCurrent,
      roundTotal: room.totalRounds,
      baseStake: room.baseStake,
      activeSeatIndices: room.activeSeatIndices,
      playersMap,
      settlement,
      updatedScores,
      isMatchOver,
      brokeSpectatorNicknames: brokeSpectators.map((b) => b.nickname),
      brokeSpectatorSeats: brokeSpectators.map((b) => b.seatIndex),
      brokeSpectatorUserIds: brokeSpectators.map((b) => b.userId),
      unlockedBySeat,
      rankChangesBySeat,
      seatsSnapshot
    };

    room.lastRoundSummary = showdownPayload;

    this.checkDestroyEmptyRoom(room);

    if (this.rooms.has(room.id)) {
      this.broadcastRoomState(room);
      this.broadcastToRoom(room, 'ROUND_SHOWDOWN', showdownPayload);
      if (brokeSpectators.length > 0) {
        this.broadcastToRoom(room, 'PLAYERS_MOVED_TO_SPECTATOR', { players: brokeSpectators });
      }
      this.broadcastLobby();
    }

    // Push real-time achievement unlock notifications to each qualifying player!
    for (const note of unlockedNotifications) {
      this.sendToUser(note.userId, 'ACHIEVEMENT_UNLOCKED', {
        unlocked: note.unlocked,
        user: note.user
      });
    }
  }

  /**
   * Synchronizes updated coins/profile into any room the user is currently seated in or spectating
   * (e.g. after claiming an achievement coin reward or relief supply!).
   */
  syncUserCoinsInRooms(userId, newCoins, nickname = null, avatarId = null) {
    const room = this.getRoomOfUser(userId);
    if (!room) return;
    let changed = false;
    const seat = room.seats.find((s) => s && s.userId === userId);
    if (seat) {
      seat.coins = newCoins;
      if (nickname) seat.nickname = nickname;
      if (avatarId) seat.avatarId = avatarId;
      changed = true;
    }
    if (room.spectators.has(userId)) {
      const sp = room.spectators.get(userId);
      sp.coins = newCoins;
      if (nickname) sp.nickname = nickname;
      if (avatarId) sp.avatarId = avatarId;
      changed = true;
    }
    if (changed) {
      this.broadcastRoomState(room);
    }
  }

  voteNextRound(userId) {
    const room = this.getRoomOfUser(userId);
    if (!room || room.phase !== 'settled') return;
    // Only seated players vote for next round
    if (!room.seats.some((s) => s && s.userId === userId)) return;

    room.nextRoundVotes.add(userId);

    const activeSeats = room.seats.filter(Boolean);
    if (activeSeats.length < 2) {
      room.phase = 'waiting';
      this.broadcastRoomState(room);
      return;
    }

    const readyForNext = activeSeats.filter((s) => s.isBot || room.nextRoundVotes.has(s.userId)).length;
    if (activeSeats.length >= 2 && readyForNext === activeSeats.length) {
      if (room.roundCurrent >= room.totalRounds) {
        room.roundCurrent = 0;
      }
      this.dealNewRound(room);
    } else {
      this.broadcastRoomState(room);
    }
  }

  handleRoomChat(userId, { text, emote }) {
    const room = this.getRoomOfUser(userId);
    if (!room) return;
    const seat = room.seats.find((s) => s && s.userId === userId);
    const spec = room.spectators.get(userId);
    if (!seat && !spec) return;

    const cleanText = String(text || '').trim().slice(0, 60);
    const cleanEmote = emote ? String(emote).slice(0, 16) : null;
    if (!cleanText && !cleanEmote) return;

    this.broadcastToRoom(room, 'ROOM_CHAT_MSG', {
      seatIndex: seat ? seat.seatIndex : -1,
      isSpectator: Boolean(!seat && spec),
      userId,
      nickname: seat ? seat.nickname : `[观战]${spec.nickname}`,
      avatarId: seat ? seat.avatarId : spec.avatarId,
      text: cleanText,
      emote: cleanEmote,
      time: Date.now()
    });
  }

  clearRoomTimers(room) {
    if (room.arrangeTimer) {
      clearTimeout(room.arrangeTimer);
      room.arrangeTimer = null;
    }
    if (room.botTimers?.length) {
      room.botTimers.forEach((t) => clearTimeout(t));
      room.botTimers = [];
    }
  }
}

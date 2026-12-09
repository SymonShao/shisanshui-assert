#!/usr/bin/env node
/**
 * Fuzhou Shisanshui Unified HTTP + WebSocket Multiplayer Server (`server/index.mjs`)
 * Serves:
 *   - REST Auth & Profile API (`/api/auth/*`)
 *   - Real-time WebSocket Lobby, Room Management & Authoritative 4-Player Game Engine (`/ws`)
 *   - Built production static frontend (`dist/` + `public/`) when accessed directly!
 */
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import { AuthStore } from './AuthStore.mjs';
import { FeedbackStore } from './FeedbackStore.mjs';
import { RoomManager } from './RoomManager.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT, 'dist');
const PUBLIC_DIR = path.join(ROOT, 'public');
const PORT = Number(process.env.PORT || 3001);
const HOST = process.env.HOST || '0.0.0.0';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

const authStore = new AuthStore();
await authStore.init();

const feedbackStore = new FeedbackStore();
await feedbackStore.init();
const FEEDBACK_ADMIN_KEY = process.env.SHISANSHUI_ADMIN_KEY || 'shisanshui2026';

// Connected WebSocket clients: userId -> Set<WebSocket>
const clientsByUser = new Map();
const lobbyChatHistory = [
  {
    id: 'sys_1',
    nickname: '茶楼掌柜',
    avatarId: 'ajie',
    text: '欢迎来到福州十三水·闽江茶楼！可创建6位房号雅间邀好友同桌，也可一键入座开局。',
    time: Date.now()
  }
];

function sendJsonWs(ws, type, payload = {}) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ type, payload }));
  }
}

function sendToUser(userId, type, payload = {}) {
  const set = clientsByUser.get(userId);
  if (!set) return;
  const msg = JSON.stringify({ type, payload });
  for (const ws of set) {
    if (ws.readyState === WebSocket.OPEN) ws.send(msg);
  }
}

let roomManager;

function broadcastLobby() {
  if (!roomManager) return;
  const snapshot = {
    onlineCount: Math.max(1, clientsByUser.size),
    rooms: roomManager.listPublicRooms()
  };
  const msg = JSON.stringify({ type: 'LOBBY_UPDATE', payload: snapshot });
  for (const set of clientsByUser.values()) {
    for (const ws of set) {
      if (ws.readyState === WebSocket.OPEN) ws.send(msg);
    }
  }
}

roomManager = new RoomManager(authStore, sendToUser, broadcastLobby);

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 64 * 1024) {
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function sendHttpJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS'
  });
  res.end(JSON.stringify(data));
}

async function tryServeStatic(reqPath, res) {
  const safeRel = path.normalize(decodeURIComponent(reqPath)).replace(/^(\.\.(\/|\\|$))+/, '');
  for (const baseDir of [DIST_DIR, PUBLIC_DIR]) {
    const full = path.join(baseDir, safeRel === '/' ? 'index.html' : safeRel);
    if (!full.startsWith(baseDir)) continue;
    try {
      const stat = await fs.stat(full);
      if (stat.isFile()) {
        const ext = path.extname(full).toLowerCase();
        const buf = await fs.readFile(full);
        const headers = { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' };
        if (ext === '.html') {
          headers['Cache-Control'] = 'no-cache, no-store, must-revalidate';
        }
        res.writeHead(200, headers);
        res.end(buf);
        return true;
      }
    } catch {
      // try next
    }
  }
  // SPA fallback to dist/index.html
  try {
    const html = await fs.readFile(path.join(DIST_DIR, 'index.html'));
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-cache, no-store, must-revalidate'
    });
    res.end(html);
    return true;
  } catch {
    return false;
  }
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    return sendHttpJson(res, 200, { ok: true });
  }

  const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = urlObj.pathname;

  try {
    if (pathname === '/api/health' && req.method === 'GET') {
      return sendHttpJson(res, 200, {
        ok: true,
        onlineUsers: clientsByUser.size,
        activeRooms: roomManager.rooms.size
      });
    }

    if (pathname === '/api/auth/register' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const result = authStore.register(body);
      return sendHttpJson(res, 200, { ok: true, ...result });
    }

    if (pathname === '/api/auth/login' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const result = authStore.login(body);
      return sendHttpJson(res, 200, { ok: true, ...result });
    }

    if (pathname === '/api/auth/guest' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const result = authStore.createGuest(body);
      return sendHttpJson(res, 200, { ok: true, ...result });
    }

    if (pathname === '/api/auth/me' && req.method === 'GET') {
      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : urlObj.searchParams.get('token');
      const user = authStore.getUserByToken(token);
      if (!user) return sendHttpJson(res, 401, { ok: false, error: '登录已过期，请重新登录' });
      const activeRoom = roomManager.getRoomOfUser(user.id);
      return sendHttpJson(res, 200, {
        ok: true,
        user: authStore.sanitizeUser(user),
        activeRoomId: activeRoom ? activeRoom.id : null
      });
    }

    if (pathname === '/api/auth/profile' && req.method === 'POST') {
      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      const user = authStore.getUserByToken(token);
      if (!user) return sendHttpJson(res, 401, { ok: false, error: '未登录' });
      const body = await readJsonBody(req);
      const updated = authStore.updateProfile(user.id, body);
      roomManager.syncUserCoinsInRooms(user.id, updated.coins, updated.nickname, updated.avatarId);
      return sendHttpJson(res, 200, { ok: true, user: updated });
    }

    if (pathname === '/api/achievements' && req.method === 'GET') {
      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : urlObj.searchParams.get('token');
      const user = authStore.getUserByToken(token);
      if (!user) return sendHttpJson(res, 401, { ok: false, error: '未登录' });
      return sendHttpJson(res, 200, { ok: true, user: authStore.sanitizeUser(user) });
    }

    if (pathname === '/api/achievements/claim' && req.method === 'POST') {
      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      const user = authStore.getUserByToken(token);
      if (!user) return sendHttpJson(res, 401, { ok: false, error: '未登录' });
      const body = await readJsonBody(req);
      const result = authStore.claimAchievement(user.id, body);
      roomManager.syncUserCoinsInRooms(user.id, result.user.coins);
      return sendHttpJson(res, 200, { ok: true, ...result });
    }

    if (pathname === '/api/achievements/equip-title' && req.method === 'POST') {
      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      const user = authStore.getUserByToken(token);
      if (!user) return sendHttpJson(res, 401, { ok: false, error: '未登录' });
      const body = await readJsonBody(req);
      const updated = authStore.equipTitle(user.id, body.titleId);
      return sendHttpJson(res, 200, { ok: true, user: updated });
    }

    if (pathname === '/api/ranked/leaderboard' && req.method === 'GET') {
      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : urlObj.searchParams.get('token');
      const user = token ? authStore.getUserByToken(token) : null;
      const limit = Number(urlObj.searchParams.get('limit') || 50);
      const board = authStore.getRankedLeaderboard({ limit, userId: user?.id || null });
      return sendHttpJson(res, 200, { ok: true, ...board });
    }

    if (pathname === '/api/feedback' && req.method === 'POST') {
      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      const user = token ? authStore.getUserByToken(token) : null;
      const body = await readJsonBody(req);
      const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
      const ip = forwarded || req.socket?.remoteAddress || '';
      const entry = await feedbackStore.addFeedback({
        category: body.category,
        content: body.content,
        contact: body.contact,
        clientMeta: body.clientMeta,
        user,
        ip
      });
      return sendHttpJson(res, 200, {
        ok: true,
        feedback: feedbackStore.sanitizeMine(entry),
        stats: feedbackStore.getStats()
      });
    }

    if (pathname === '/api/feedback' && req.method === 'GET') {
      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : urlObj.searchParams.get('token');
      const user = token ? authStore.getUserByToken(token) : null;
      const mine = urlObj.searchParams.get('mine') === '1';
      const category = urlObj.searchParams.get('category') || 'all';
      const limit = Number(urlObj.searchParams.get('limit') || 60);
      const stats = feedbackStore.getStats();
      if (mine) {
        return sendHttpJson(res, 200, {
          ok: true,
          stats,
          items: user ? feedbackStore.listByUser(user.id, { limit }) : []
        });
      }
      return sendHttpJson(res, 200, {
        ok: true,
        stats,
        items: feedbackStore.listPublic({ category, limit })
      });
    }

    if (pathname === '/api/feedback/export' && req.method === 'GET') {
      const key = urlObj.searchParams.get('key') || req.headers['x-admin-key'] || '';
      if (key !== FEEDBACK_ADMIN_KEY) {
        return sendHttpJson(res, 403, { ok: false, error: '无权查看完整反馈导出，请提供正确的 key 参数' });
      }
      const category = urlObj.searchParams.get('category') || 'all';
      const format = (urlObj.searchParams.get('format') || 'json').toLowerCase();
      const items = feedbackStore.listRawAll({ category, limit: 5000 });
      if (format === 'csv') {
        const csv = feedbackStore.toCsv(items);
        res.writeHead(200, {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': 'attachment; filename="shisanshui-feedback.csv"',
          'Cache-Control': 'no-cache'
        });
        res.end(csv);
        return;
      }
      return sendHttpJson(res, 200, {
        ok: true,
        stats: feedbackStore.getStats(),
        items
      });
    }

    if (pathname.startsWith('/api/')) {
      return sendHttpJson(res, 404, { ok: false, error: 'API endpoint not found' });
    }

    const served = await tryServeStatic(pathname, res);
    if (!served) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Frontend build not found. Run `npm run dev` or `npm run build`.');
    }
  } catch (err) {
    return sendHttpJson(res, 400, { ok: false, error: err.message || '请求处理失败' });
  }
});

// WebSocket Server mounted on `/ws`
const wss = new WebSocketServer({ noServer: true });

server.on('upgrade', (request, socket, head) => {
  const urlObj = new URL(request.url, `http://${request.headers.host || 'localhost'}`);
  if (urlObj.pathname !== '/ws') {
    socket.destroy();
    return;
  }

  const token = urlObj.searchParams.get('token');
  const user = authStore.getUserByToken(token);
  if (!user) {
    socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
    socket.destroy();
    return;
  }

  wss.handleUpgrade(request, socket, head, (ws) => {
    ws.userId = user.id;
    wss.emit('connection', ws, request, user);
  });
});

wss.on('connection', (ws, _req, userRecord) => {
  const userId = userRecord.id;
  if (!clientsByUser.has(userId)) clientsByUser.set(userId, new Set());
  clientsByUser.get(userId).add(ws);

  const activeRoom = roomManager.getRoomOfUser(userId);
  sendJsonWs(ws, 'WELCOME', {
    user: authStore.sanitizeUser(authStore.usersById.get(userId)),
    onlineCount: clientsByUser.size,
    rooms: roomManager.listPublicRooms(),
    lobbyChats: lobbyChatHistory.slice(-25),
    activeRoom: activeRoom ? roomManager.serializeRoomForClient(activeRoom) : null
  });

  if (activeRoom) {
    roomManager.markUserConnection(userId, true);
  }
  broadcastLobby();

  ws.on('message', (rawBuf) => {
    let msg;
    try {
      msg = JSON.parse(rawBuf.toString());
    } catch {
      return;
    }

    const { type, payload = {} } = msg;
    const freshUser = authStore.usersById.get(userId);
    if (!freshUser) return;

    try {
      switch (type) {
        case 'PING': {
          sendJsonWs(ws, 'PONG', { ts: payload.ts, serverTime: Date.now() });
          break;
        }
        case 'GET_LOBBY': {
          sendJsonWs(ws, 'LOBBY_UPDATE', {
            onlineCount: clientsByUser.size,
            rooms: roomManager.listPublicRooms()
          });
          break;
        }
        case 'LOBBY_CHAT': {
          const text = String(payload.text || '').trim().slice(0, 80);
          if (!text) break;
          const entry = {
            id: `lc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            userId,
            nickname: freshUser.nickname,
            avatarId: freshUser.avatarId,
            text,
            time: Date.now()
          };
          lobbyChatHistory.push(entry);
          if (lobbyChatHistory.length > 60) lobbyChatHistory.shift();
          const rawMsg = JSON.stringify({ type: 'LOBBY_CHAT_MSG', payload: entry });
          for (const set of clientsByUser.values()) {
            for (const client of set) {
              if (client.readyState === WebSocket.OPEN) client.send(rawMsg);
            }
          }
          break;
        }
        case 'CREATE_ROOM': {
          const room = roomManager.createRoom(freshUser, payload);
          sendJsonWs(ws, 'ROOM_JOINED', { room: roomManager.serializeRoomForClient(room) });
          break;
        }
        case 'JOIN_ROOM': {
          const room = roomManager.joinRoom(freshUser, payload.roomId, payload.password, Boolean(payload.asSpectator));
          sendJsonWs(ws, 'ROOM_JOINED', { room: roomManager.serializeRoomForClient(room) });
          break;
        }
        case 'SPECTATE_ROOM': {
          const room = roomManager.joinRoom(freshUser, payload.roomId, payload.password, true);
          sendJsonWs(ws, 'ROOM_JOINED', { room: roomManager.serializeRoomForClient(room) });
          break;
        }
        case 'TAKE_SEAT': {
          const room = roomManager.takeSeatFromSpectator(freshUser, payload.seatIndex ?? null);
          sendJsonWs(ws, 'ROOM_STATE', { room: roomManager.serializeRoomForClient(room) });
          break;
        }
        case 'SWITCH_TO_SPECTATOR': {
          roomManager.switchToSpectator(freshUser);
          break;
        }
        case 'QUICK_MATCH': {
          const room = roomManager.quickMatch(freshUser);
          sendJsonWs(ws, 'ROOM_JOINED', { room: roomManager.serializeRoomForClient(room) });
          break;
        }
        case 'QUICK_MATCH_RANKED': {
          const room = roomManager.quickMatchRanked(freshUser, payload.gameMode || 'classic4');
          sendJsonWs(ws, 'ROOM_JOINED', { room: roomManager.serializeRoomForClient(room) });
          break;
        }
        case 'LEAVE_ROOM': {
          roomManager.leaveRoom(userId);
          sendJsonWs(ws, 'ROOM_LEFT', {
            user: authStore.sanitizeUser(freshUser),
            rooms: roomManager.listPublicRooms()
          });
          break;
        }
        case 'TOGGLE_READY': {
          roomManager.toggleReady(userId);
          break;
        }
        case 'ADD_BOT': {
          roomManager.addBotToRoom(userId, payload.seatIndex ?? null);
          break;
        }
        case 'FILL_BOTS': {
          roomManager.fillBotsInRoom(userId);
          break;
        }
        case 'REMOVE_BOT': {
          roomManager.removeBotFromRoom(userId, Number(payload.seatIndex));
          break;
        }
        case 'KICK_PLAYER': {
          roomManager.kickPlayer(userId, Number(payload.seatIndex));
          break;
        }
        case 'START_GAME': {
          roomManager.startGame(userId);
          break;
        }
        case 'SUBMIT_ARRANGEMENT': {
          roomManager.submitUserArrangement(userId, payload);
          break;
        }
        case 'SYNC_DRAFT': {
          roomManager.updateUserDraft(userId, payload);
          break;
        }
        case 'SURRENDER_ROUND': {
          roomManager.surrenderRound(userId);
          break;
        }
        case 'NEXT_ROUND_READY': {
          roomManager.voteNextRound(userId);
          break;
        }
        case 'ROOM_CHAT': {
          roomManager.handleRoomChat(userId, payload);
          break;
        }
        default:
          break;
      }
    } catch (err) {
      sendJsonWs(ws, 'ERROR_MSG', { message: err.message || '操作失败' });
    }
  });

  ws.on('close', () => {
    const set = clientsByUser.get(userId);
    if (set) {
      set.delete(ws);
      if (set.size === 0) {
        clientsByUser.delete(userId);
        roomManager.markUserConnection(userId, false);
      }
    }
    broadcastLobby();
  });
});

server.listen(PORT, HOST, () => {
  console.log(`[Shisanshui Multiplayer Server] HTTP + WebSocket listening on http://${HOST}:${PORT}`);
});

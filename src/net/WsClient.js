/**
 * Real-time WebSocket Client with Auto-Reconnect, Heartbeat Ping & Event Bus (`src/net/WsClient.js`)
 * Uses `sessionStorage` per-tab token isolation so opening multiple browser tabs on the same machine
 * allows effortless multi-account real-time multiplayer testing without token collision!
 */
const SESSION_TOKEN_KEY = 'shisanshui_tab_token';
const LAST_USERNAME_KEY = 'shisanshui_last_username';

export class WsClient {
  constructor() {
    this.token = sessionStorage.getItem(SESSION_TOKEN_KEY) || '';
    this.user = null;
    this.ws = null;
    this.connected = false;
    this.latencyMs = 12;
    this.listeners = new Map();
    this.pingTimer = null;
    this.reconnectTimer = null;
    this.manualClosed = false;
    this.basePrefix =
      typeof window !== 'undefined' && window.location.pathname.startsWith('/shisanshui')
        ? '/shisanshui'
        : '';
  }

  on(event, fn) {
    if (!this.listeners.has(event)) this.listeners.set(event, new Set());
    this.listeners.get(event).add(fn);
    return () => this.listeners.get(event)?.delete(fn);
  }

  emit(event, data) {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const fn of set) {
      try {
        fn(data);
      } catch (err) {
        console.error(`[WsClient listener error on ${event}]`, err);
      }
    }
  }

  getSavedUsername() {
    return localStorage.getItem(LAST_USERNAME_KEY) || '';
  }

  setSession(token, user) {
    this.token = token;
    this.user = user;
    if (token) {
      sessionStorage.setItem(SESSION_TOKEN_KEY, token);
      if (user && !user.isGuest) {
        localStorage.setItem(LAST_USERNAME_KEY, user.username);
      }
    } else {
      sessionStorage.removeItem(SESSION_TOKEN_KEY);
    }
  }

  async apiPost(endpoint, body = {}) {
    const headers = { 'Content-Type': 'application/json' };
    if (this.token) headers.Authorization = `Bearer ${this.token}`;
    const res = await fetch(`${this.basePrefix}${endpoint}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body)
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      throw new Error(data.error || `请求失败 (${res.status})`);
    }
    return data;
  }

  async tryRestoreSession() {
    if (!this.token) return null;
    try {
      const res = await fetch(`${this.basePrefix}/api/auth/me`, {
        headers: { Authorization: `Bearer ${this.token}` }
      });
      const data = await res.json();
      if (res.ok && data.ok && data.user) {
        this.user = data.user;
        return data;
      }
    } catch {
      // Server offline or token expired
    }
    this.setSession('', null);
    return null;
  }

  async login(username, password) {
    const data = await this.apiPost('/api/auth/login', { username, password });
    this.setSession(data.token, data.user);
    this.connect();
    return data.user;
  }

  async register({ username, password, nickname, avatarId }) {
    const data = await this.apiPost('/api/auth/register', { username, password, nickname, avatarId });
    this.setSession(data.token, data.user);
    this.connect();
    return data.user;
  }

  async guestLogin({ nickname, avatarId } = {}) {
    const data = await this.apiPost('/api/auth/guest', { nickname, avatarId });
    this.setSession(data.token, data.user);
    this.connect();
    return data.user;
  }

  async updateProfile(patch) {
    const data = await this.apiPost('/api/auth/profile', patch);
    this.user = data.user;
    this.emit('USER_UPDATED', data.user);
    return data.user;
  }

  async claimAchievement({ achievementId, claimAll = false } = {}) {
    const data = await this.apiPost('/api/achievements/claim', { achievementId, claimAll });
    if (data.user) {
      this.user = data.user;
      this.emit('USER_UPDATED', data.user);
    }
    return data;
  }

  async equipTitle(titleId = 'auto') {
    const data = await this.apiPost('/api/achievements/equip-title', { titleId });
    if (data.user) {
      this.user = data.user;
      this.emit('USER_UPDATED', data.user);
    }
    return data.user;
  }

  async submitFeedback({ category, content, contact, clientMeta } = {}) {
    return this.apiPost('/api/feedback', { category, content, contact, clientMeta });
  }

  async fetchFeedbackList({ mine = false, category = 'all', limit = 60 } = {}) {
    const params = new URLSearchParams();
    if (mine) params.set('mine', '1');
    if (category && category !== 'all') params.set('category', category);
    if (limit) params.set('limit', String(limit));
    const headers = {};
    if (this.token) headers.Authorization = `Bearer ${this.token}`;
    const res = await fetch(`${this.basePrefix}/api/feedback?${params.toString()}`, { headers });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      throw new Error(data.error || `获取反馈失败 (${res.status})`);
    }
    return data;
  }

  async fetchRankedLeaderboard(limit = 50) {
    const headers = {};
    if (this.token) headers.Authorization = `Bearer ${this.token}`;
    const res = await fetch(`${this.basePrefix}/api/ranked/leaderboard?limit=${encodeURIComponent(limit)}`, { headers });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      throw new Error(data.error || `获取段位榜失败 (${res.status})`);
    }
    return data;
  }

  logout() {
    this.manualClosed = true;
    this.stopTimers();
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.connected = false;
    this.setSession('', null);
    this.emit('LOGGED_OUT', {});
  }

  connect() {
    if (!this.token) return;
    this.manualClosed = false;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}${this.basePrefix}/ws?token=${encodeURIComponent(this.token)}`;
    const socket = new WebSocket(wsUrl);
    this.ws = socket;

    socket.addEventListener('open', () => {
      this.connected = true;
      this.emit('WS_STATUS', { connected: true, latencyMs: this.latencyMs });
      this.startHeartbeat();
    });

    socket.addEventListener('message', (ev) => {
      let parsed;
      try {
        parsed = JSON.parse(ev.data);
      } catch {
        return;
      }
      const { type, payload } = parsed;
      if (type === 'PONG') {
        this.latencyMs = Math.max(1, Date.now() - Number(payload.ts || Date.now()));
        this.emit('WS_STATUS', { connected: true, latencyMs: this.latencyMs });
        return;
      }
      if (type === 'WELCOME' && payload.user) {
        this.user = payload.user;
      }
      this.emit(type, payload);
    });

    socket.addEventListener('close', () => {
      this.connected = false;
      this.stopHeartbeat();
      this.emit('WS_STATUS', { connected: false, latencyMs: this.latencyMs });
      if (!this.manualClosed && this.token) {
        clearTimeout(this.reconnectTimer);
        this.reconnectTimer = setTimeout(() => this.connect(), 1800);
      }
    });
  }

  send(type, payload = {}) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type, payload }));
      return true;
    }
    return false;
  }

  startHeartbeat() {
    this.stopHeartbeat();
    this.send('PING', { ts: Date.now() });
    this.pingTimer = setInterval(() => {
      this.send('PING', { ts: Date.now() });
    }, 5000);
  }

  stopHeartbeat() {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  stopTimers() {
    this.stopHeartbeat();
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }
}

export const wsClient = new WsClient();

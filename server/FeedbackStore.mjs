import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, 'data');
const FEEDBACK_FILE = process.env.SHISANSHUI_FEEDBACK_FILE || path.join(DATA_DIR, 'feedback.json');

export const FEEDBACK_CATEGORIES = {
  bug: { id: 'bug', label: '🐛 Bug 反馈' },
  feature: { id: 'feature', label: '💡 功能建议' },
  rules: { id: 'rules', label: '⚖️ 规则探讨' },
  ui: { id: 'ui', label: '🎨 界面/手感' },
  other: { id: 'other', label: '💬 其他吐槽' }
};

function sanitizeStr(val, maxLen) {
  return String(val ?? '')
    .replace(/\r\n/g, '\n')
    .trim()
    .slice(0, maxLen);
}

export class FeedbackStore {
  constructor() {
    this.items = [];
    this.lastSubmitByKey = new Map();
    this.persistQueue = Promise.resolve();
  }

  async init() {
    await fs.mkdir(path.dirname(FEEDBACK_FILE), { recursive: true });
    try {
      const raw = await fs.readFile(FEEDBACK_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed?.items)) {
        this.items = parsed.items;
      } else if (Array.isArray(parsed)) {
        this.items = parsed;
      }
    } catch {
      await this.persistNow();
    }
  }

  persistNow() {
    const payload = JSON.stringify(
      {
        updatedAt: Date.now(),
        total: this.items.length,
        items: this.items
      },
      null,
      2
    );
    const tmpFile = `${FEEDBACK_FILE}.tmp.${process.pid}.${Date.now()}`;
    this.persistQueue = this.persistQueue
      .then(async () => {
        await fs.mkdir(path.dirname(FEEDBACK_FILE), { recursive: true });
        await fs.writeFile(tmpFile, payload, 'utf8');
        await fs.rename(tmpFile, FEEDBACK_FILE);
      })
      .catch((err) => {
        console.error('[FeedbackStore Persist Error]', err);
      });
    return this.persistQueue;
  }

  async addFeedback({ category, content, contact, clientMeta, user, ip }) {
    const cleanCat = FEEDBACK_CATEGORIES[category] ? category : 'other';
    const cleanContent = sanitizeStr(content, 1000);
    if (cleanContent.length < 2) {
      throw new Error('请至少输入 2 个字的反馈内容');
    }

    const rateKey = user?.id || ip || 'anon';
    const now = Date.now();
    const lastTs = this.lastSubmitByKey.get(rateKey) || 0;
    if (now - lastTs < 3000) {
      throw new Error('提交过于频繁，请稍候 3 秒再试');
    }
    this.lastSubmitByKey.set(rateKey, now);

    const cleanContact = sanitizeStr(contact, 120);
    let safeMeta = null;
    if (clientMeta && typeof clientMeta === 'object') {
      safeMeta = {
        view: sanitizeStr(clientMeta.view, 40),
        roomId: sanitizeStr(clientMeta.roomId, 20),
        roomMode: sanitizeStr(clientMeta.roomMode, 40),
        viewport: sanitizeStr(clientMeta.viewport, 40),
        isMobileRotated: Boolean(clientMeta.isMobileRotated),
        userAgent: sanitizeStr(clientMeta.userAgent, 180)
      };
    }

    const entry = {
      id: `fb_${now}_${crypto.randomBytes(3).toString('hex')}`,
      category: cleanCat,
      categoryLabel: FEEDBACK_CATEGORIES[cleanCat].label,
      content: cleanContent,
      contact: cleanContact,
      userId: user?.id || null,
      username: user?.username || null,
      nickname: sanitizeStr(user?.nickname || '茶楼访客', 30),
      isGuest: user ? Boolean(user.isGuest) : true,
      clientMeta: safeMeta,
      ip: sanitizeStr(ip, 64),
      status: 'new',
      createdAt: now,
      createdAtText: new Date(now).toISOString()
    };

    this.items.unshift(entry);
    // Keep up to 5000 most recent feedback entries in memory/file
    if (this.items.length > 5000) {
      this.items.length = 5000;
    }
    await this.persistNow();
    return entry;
  }

  sanitizePublic(item) {
    return {
      id: item.id,
      category: item.category,
      categoryLabel: item.categoryLabel || FEEDBACK_CATEGORIES[item.category]?.label || '💬 其他吐槽',
      content: item.content,
      nickname: item.nickname || '茶楼访客',
      status: item.status || 'new',
      createdAt: item.createdAt,
      createdAtText: item.createdAtText
    };
  }

  sanitizeMine(item) {
    return {
      ...this.sanitizePublic(item),
      contact: item.contact || '',
      clientMeta: item.clientMeta || null
    };
  }

  getStats() {
    const byCategory = {};
    for (const key of Object.keys(FEEDBACK_CATEGORIES)) byCategory[key] = 0;
    for (const item of this.items) {
      const k = FEEDBACK_CATEGORIES[item.category] ? item.category : 'other';
      byCategory[k] = (byCategory[k] || 0) + 1;
    }
    return {
      total: this.items.length,
      byCategory
    };
  }

  listPublic({ category = 'all', limit = 60 } = {}) {
    const max = Math.min(200, Math.max(1, Number(limit) || 60));
    const filtered =
      category && category !== 'all' ? this.items.filter((it) => it.category === category) : this.items;
    return filtered.slice(0, max).map((it) => this.sanitizePublic(it));
  }

  listByUser(userId, { limit = 50 } = {}) {
    if (!userId) return [];
    const max = Math.min(200, Math.max(1, Number(limit) || 50));
    return this.items
      .filter((it) => it.userId === userId)
      .slice(0, max)
      .map((it) => this.sanitizeMine(it));
  }

  listRawAll({ category = 'all', limit = 500 } = {}) {
    const max = Math.min(5000, Math.max(1, Number(limit) || 500));
    const filtered =
      category && category !== 'all' ? this.items.filter((it) => it.category === category) : this.items;
    return filtered.slice(0, max);
  }

  toCsv(items) {
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const header = ['ID', '提交时间', '分类', '玩家昵称', '账号', '联系方式', '反馈内容', '场景', '房号', '视口', 'IP'];
    const rows = items.map((it) =>
      [
        it.id,
        it.createdAtText,
        it.categoryLabel || it.category,
        it.nickname,
        it.username || '',
        it.contact || '',
        it.content,
        it.clientMeta?.view || '',
        it.clientMeta?.roomId || '',
        it.clientMeta?.viewport || '',
        it.ip || ''
      ]
        .map(esc)
        .join(',')
    );
    return `\uFEFF${[header.map(esc).join(','), ...rows].join('\n')}`;
  }
}

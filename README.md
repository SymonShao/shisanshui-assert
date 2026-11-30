# 福州十三水 · 闽江茶楼实时联机版 (WebSocket Multiplayer & AI Asset Pipeline v2.1)

## 1. 一键启动全栈联机服务

```bash
cd /Users/simon/Downloads/shisanshui-assert

# 方式 A：生产一体化服务（单端口同时承载 HTTP 前端 + REST 认证 + WebSocket 实时通信）
npm start
# 浏览器打开 http://127.0.0.1:3001 （可多开多个标签页登录不同账号实时同桌对战！）

# 方式 B：前后端热更新开发模式（后端 :3001 + Vite 前端 :5173 自动代理 /api 与 /ws）
npm run dev
# 浏览器打开 http://127.0.0.1:5173
```

## 2. 联机架构与功能亮点

- **用户认证系统 (`server/AuthStore.mjs`)**：
  - 支持账号密码注册/登录（PBKDF2 加密持久化至 `server/data/users.json`）、一键免密茶客登录、修改牌桌昵称与切换四大国风角色立绘头像、破产茶资免费补给。
  - 采用每标签页独立 `sessionStorage` 会话隔离，**在同一浏览器的多个普通标签页即可同时登录 2~4 个不同账号测试真联机对战**。
- **茶楼实时大厅与房间管理 (`server/RoomManager.mjs` + `src/ui/AuthLobbyUI.js`)**：
  - 支持自定义创建雅间（名称、5/10/20 局赛制、500/1000/5000 底注、可选私密密码、自动 AI 补位开关），生成唯一 **6 位数字房号**；
  - 支持大厅房间列表 WebSocket 实时推送、输入 6 位房号精准入座、一键快速匹配、茶楼大堂世界频道实时聊天；
  - 房间候场准备室支持房主增删茶楼 AI 陪练、玩家准备/取消准备、复制房号分享。
- **权威 WebSocket 牌局同步与断线重连 (`server/index.mjs` + `src/net/WsClient.js` + `src/scenes/ShisanshuiScene.js`)**：
  - **私密发牌防作弊**：服务端洗牌后仅向各座位单独私发其 13 张底牌；
  - **四人相对座位旋转映射**：每位真人玩家永远以屏幕正下方为主视角，自动按顺/逆时针映射其余三位玩家到右、上、左三席；
  - **实时互动与断线重连**：支持牌桌快捷语音文字气泡与角色表情广播、实时 `ping (ms)` 延迟监测、60 秒理牌倒计时，以及刷新网页后自动重连回到原座位并恢复当前手牌。

## 3. 自动化检验命令

```bash
npm run verify:multiplayer  # Playwright 双浏览器并发测试登录、建房、房号加入、WS聊天、比牌与断线重连
npm run verify              # Playwright 单机全流程与参考图视觉对比测试
npm run pipeline            # 一键重跑全量美术素材裁剪、WebP 压缩与 Texture Atlas 打包
```

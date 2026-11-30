import Phaser from 'phaser';
import { ShisanshuiScene } from './scenes/ShisanshuiScene.js';
import { WebOverlay } from './ui/WebOverlay.js';
import { AuthLobbyUI } from './ui/AuthLobbyUI.js';
import { MobileAdapter } from './ui/MobileAdapter.js';
import { wsClient } from './net/WsClient.js';

const config = {
  type: Phaser.WEBGL,
  parent: 'game-container',
  width: 1920,
  height: 1080,
  backgroundColor: '#120b07',
  antialias: true,
  roundPixels: false,
  scale: {
    mode: Phaser.Scale.NONE
  },
  scene: [ShisanshuiScene]
};

const game = new Phaser.Game(config);
const overlay = new WebOverlay(() => window.__SHISANSHUI_SCENE__);
let mobileAdapter = null;

const authLobby = new AuthLobbyUI({
  overlay,
  getScene: () => window.__SHISANSHUI_SCENE__,
  onScreenChange: () => mobileAdapter?.refreshLayout()
});

mobileAdapter = new MobileAdapter(game);

window.__PHASER_GAME__ = game;
window.__WEB_OVERLAY__ = overlay;
window.__AUTH_LOBBY_UI__ = authLobby;
window.__MOBILE_ADAPTER__ = mobileAdapter;
window.__WS_CLIENT__ = wsClient;

authLobby.initStartupFlow();

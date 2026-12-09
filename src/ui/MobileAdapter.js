/**
 * Mobile Responsive & Auto-Landscape Viewport Adapter (`src/ui/MobileAdapter.js`)
 * Solves two critical mobile web gaming challenges:
 *   1. In Login & Lobby views: preserves natural portrait/landscape scrolling so typing & browsing rooms feel native on phones.
 *   2. On the Game Table view: if the user's phone is held in Portrait (`innerHeight > innerWidth`),
 *      automatically rotates `#table-viewport-stage` by +90deg to fill the full phone screen (`100dvh x 100dvw`),
 *      computes exact 16:9 canvas fitting, and overrides `game.input.transformPointer` so every tap & drag
 *      maps with 100% pixel accuracy!
 */
export class MobileAdapter {
  constructor(game) {
    this.game = game;
    this.stageEl = document.getElementById('table-viewport-stage');
    this.containerEl = document.getElementById('game-container');
    this.modalEl = document.getElementById('gf-modal');
    this.toastStackEl = document.getElementById('achievement-toast-stack');
    this.rankPromoEl = document.getElementById('rank-promo-overlay');
    this.isRotatedPortrait = false;

    this.installInputTransformHook();
    window.addEventListener('resize', () => this.refreshLayout());
    window.addEventListener('orientationchange', () => {
      setTimeout(() => this.refreshLayout(), 80);
      setTimeout(() => this.refreshLayout(), 260);
    });
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', () => this.refreshLayout());
      window.visualViewport.addEventListener('scroll', () => this.refreshLayout());
    }
    window.__MOBILE_ADAPTER__ = this;
    this.refreshLayout();
  }

  isAuthOrLobbyVisible() {
    const authOpen = document.getElementById('auth-screen')?.classList.contains('active');
    const lobbyOpen = document.getElementById('lobby-screen')?.classList.contains('active');
    return Boolean(authOpen || lobbyOpen);
  }

  refreshLayout() {
    const vv = window.visualViewport;
    const vw = vv ? Math.round(vv.width) : window.innerWidth;
    const vh = vv ? Math.round(vv.height) : window.innerHeight;
    const ox = vv ? Math.round(vv.offsetLeft) : 0;
    const oy = vv ? Math.round(vv.offsetTop) : 0;
    const onTable = !this.isAuthOrLobbyVisible();
    if (this.game?.input) {
      this.game.input.enabled = onTable;
    }

    // Rotate table stage & modal +90deg when viewing the game table on a portrait screen!
    const shouldRotate = onTable && vh > vw && vw <= 920;
    this.isRotatedPortrait = shouldRotate;
    document.body.classList.toggle('mobile-table-rotated', shouldRotate);

    const stageW = shouldRotate ? vh : vw;
    const stageH = shouldRotate ? vw : vh;
    const cx = ox + vw * 0.5;
    const cy = oy + vh * 0.5;

    if (this.stageEl) {
      this.stageEl.style.left = `${cx}px`;
      this.stageEl.style.top = `${cy}px`;
      this.stageEl.style.width = `${stageW}px`;
      this.stageEl.style.height = `${stageH}px`;
      this.stageEl.style.transform = shouldRotate
        ? 'translate(-50%, -50%) rotate(90deg)'
        : 'translate(-50%, -50%)';
    }

    // Center `#gf-modal` using exact `visualViewport` pixel coordinates so settlement/rules/achievement modals
    // are 100% dead-center on iOS Safari, WeChat, and Android browsers (immune to 100vh address-bar bugs)!
    if (this.modalEl) {
      this.modalEl.style.left = `${cx}px`;
      this.modalEl.style.top = `${cy}px`;
      this.modalEl.style.right = 'auto';
      this.modalEl.style.bottom = 'auto';
      this.modalEl.style.width = `${stageW}px`;
      this.modalEl.style.height = `${stageH}px`;
      this.modalEl.style.transform = shouldRotate
        ? 'translate(-50%, -50%) rotate(90deg)'
        : 'translate(-50%, -50%)';
    }

    // Keep `#achievement-toast-stack` strictly locked to the same orientation & visualViewport as table/modal!
    // In Portrait Lobby: upright 0deg at top-center; on Portrait Table: rotated +90deg at top-center of landscape table!
    if (this.toastStackEl) {
      this.toastStackEl.style.left = `${cx}px`;
      this.toastStackEl.style.top = `${cy}px`;
      this.toastStackEl.style.width = `${stageW}px`;
      this.toastStackEl.style.height = `${stageH}px`;
      this.toastStackEl.style.transform = shouldRotate
        ? 'translate(-50%, -50%) rotate(90deg)'
        : 'translate(-50%, -50%)';
    }

    if (this.rankPromoEl) {
      this.rankPromoEl.style.left = `${cx}px`;
      this.rankPromoEl.style.top = `${cy}px`;
      this.rankPromoEl.style.width = `${stageW}px`;
      this.rankPromoEl.style.height = `${stageH}px`;
      this.rankPromoEl.style.transform = shouldRotate
        ? 'translate(-50%, -50%) rotate(90deg)'
        : 'translate(-50%, -50%)';
    }

    // Fit 1920x1080 canvas cleanly inside `stageW x stageH`
    const canvas = this.game?.canvas;
    if (canvas) {
      const scale = Math.min(stageW / 1920, stageH / 1080);
      const dispW = Math.round(1920 * scale);
      const dispH = Math.round(1080 * scale);
      canvas.style.width = `${dispW}px`;
      canvas.style.height = `${dispH}px`;
      this.game.scale?.updateBounds?.();
    }
  }

  installInputTransformHook() {
    const attach = () => {
      const inputMgr = this.game.input;
      if (!inputMgr || inputMgr.__mobileHookInstalled) return;
      inputMgr.__mobileHookInstalled = true;

      const origTransform = inputMgr.transformPointer.bind(inputMgr);
      inputMgr.transformPointer = (pointer, pageX, pageY, wasMove) => {
        if (!this.isRotatedPortrait) {
          this.game.scale?.updateBounds?.();
          return origTransform(pointer, pageX, pageY, wasMove);
        }

        const canvas = this.game.canvas;
        if (!canvas) return origTransform(pointer, pageX, pageY, wasMove);

        // Convert page coordinates to client viewport coordinates
        const clientX = pageX - window.scrollX;
        const clientY = pageY - window.scrollY;
        const rect = canvas.getBoundingClientRect();

        // Under +90deg clockwise rotation:
        //   - Top->Bottom on screen (`rect.top -> rect.bottom`) maps to Left->Right in game (`0 -> 1920`)
        //   - Right->Left on screen (`rect.right -> rect.left`) maps to Top->Bottom in game (`0 -> 1080`)
        const x = ((clientY - rect.top) / Math.max(1, rect.height)) * 1920;
        const y = ((rect.right - clientX) / Math.max(1, rect.width)) * 1080;

        const p0 = pointer.position;
        const p1 = pointer.prevPosition;
        p1.x = p0.x;
        p1.y = p0.y;

        const a = pointer.smoothFactor;
        if (!wasMove || a === 0) {
          p0.x = x;
          p0.y = y;
        } else {
          p0.x = x * a + p1.x * (1 - a);
          p0.y = y * a + p1.y * (1 - a);
        }
      };
    };

    if (this.game.isBooted) {
      attach();
    } else {
      this.game.events.once('ready', attach);
    }
  }
}

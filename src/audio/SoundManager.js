/**
 * Procedural Guofeng Web Audio Synthesizer (`src/audio/SoundManager.js`)
 * Generates crisp, zero-latency card snaps, wooden clacks, showdown drum beats,
 * shootout gunshot effects, and pentatonic guzheng victory arpeggios using pure Web Audio API.
 */
export class SoundManager {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  ensureContext() {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  playCardClick() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(680, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.045);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  playCardPlace() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.075);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.085);
  }

  playDealCascade(count = 6) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    for (let i = 0; i < count; i++) {
      setTimeout(() => this.playCardClick(), i * 48);
    }
  }

  playErrorBuzz() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.linearRampToValueAtTime(125, now + 0.22);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  playTierReveal(step = 0) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const notes = [392.0, 440.0, 523.25]; // G4, A4, C5 pentatonic rise
    const freq = notes[step % notes.length];
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  playShootoutGun() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // White-noise burst + low punch for crisp gunshot
    const bufferSize = Math.floor(ctx.sampleRate * 0.22);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.045));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(950, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    noise.connect(filter).connect(gain).connect(ctx.destination);
    noise.start(now);
  }

  playWinGuzheng() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    // Chinese Pentatonic Major Arpeggio (C5 - D5 - E5 - G5 - A5 - C6)
    const notes = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
    notes.forEach((freq, idx) => {
      const start = ctx.currentTime + idx * 0.075;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.16, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.55);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.56);
    });
  }

  /**
   * Triumphant Guofeng Rank Promotion Fanfare:
   * Resonant drum pulse -> sweeping pentatonic guzheng rise -> shimmering major coronation chord!
   */
  playRankPromotionFanfare(isMajor = false) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const base = ctx.currentTime;

    // 1. Ceremonial low drum thump
    const drum = ctx.createOscillator();
    const drumGain = ctx.createGain();
    drum.type = 'sine';
    drum.frequency.setValueAtTime(140, base);
    drum.frequency.exponentialRampToValueAtTime(48, base + 0.34);
    drumGain.gain.setValueAtTime(0.32, base);
    drumGain.gain.exponentialRampToValueAtTime(0.001, base + 0.38);
    drum.connect(drumGain).connect(ctx.destination);
    drum.start(base);
    drum.stop(base + 0.4);

    // 2. Ascending pentatonic guzheng glissando (richer for major tier breakthroughs)
    const notes = isMajor
      ? [392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1318.5]
      : [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66];
    notes.forEach((freq, idx) => {
      const t = base + 0.14 + idx * 0.062;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.17, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.72);
      osc.connect(g).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.74);
    });

    // 3. Coronation harmonic chord at breakthrough moment (~0.68s)
    const chordStart = base + 0.68;
    const chord = isMajor ? [523.25, 659.25, 783.99, 1046.5, 1567.98] : [523.25, 659.25, 783.99, 1046.5];
    chord.forEach((freq) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, chordStart);
      g.gain.setValueAtTime(0.11, chordStart);
      g.gain.exponentialRampToValueAtTime(0.001, chordStart + 1.25);
      osc.connect(g).connect(ctx.destination);
      osc.start(chordStart);
      osc.stop(chordStart + 1.28);
    });
  }

  /**
   * Dramatic Guofeng Rank Demotion Cue:
   * Muted deep strike -> descending minor-pentatonic guzheng fall -> solemn low bell tail.
   */
  playRankDemotionCue(isMajor = false) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const base = ctx.currentTime;

    // 1. Low crack / thud
    const thud = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thud.type = 'triangle';
    thud.frequency.setValueAtTime(118, base);
    thud.frequency.exponentialRampToValueAtTime(42, base + 0.42);
    thudGain.gain.setValueAtTime(0.28, base);
    thudGain.gain.exponentialRampToValueAtTime(0.001, base + 0.46);
    thud.connect(thudGain).connect(ctx.destination);
    thud.start(base);
    thud.stop(base + 0.48);

    // 2. Descending pentatonic notes (solemn fall)
    const fallNotes = isMajor
      ? [659.25, 587.33, 523.25, 440.0, 392.0, 329.63, 293.66]
      : [587.33, 523.25, 440.0, 392.0, 329.63];
    fallNotes.forEach((freq, idx) => {
      const t = base + 0.16 + idx * 0.11;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.985, t + 0.48);
      g.gain.setValueAtTime(0.14, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.52);
      osc.connect(g).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.54);
    });

    // 3. Solemn low gong resonance
    const gongTime = base + 0.65;
    [146.83, 220.0].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, gongTime);
      g.gain.setValueAtTime(i === 0 ? 0.14 : 0.08, gongTime);
      g.gain.exponentialRampToValueAtTime(0.001, gongTime + 1.15);
      osc.connect(g).connect(ctx.destination);
      osc.start(gongTime);
      osc.stop(gongTime + 1.2);
    });
  }
}

export const soundFX = new SoundManager();

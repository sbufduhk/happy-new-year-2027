/**
 * Audio Manager (Web Audio API, synthesized - no external files required)
 * - Background music (ambient festive melody)
 * - Firework SFX
 * - Transition / celebration SFX
 * - Volume + fade
 * - No autoplay before user interaction
 */

export class AudioManager {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.muted = true;
    this.musicEnabled = true; // will only be audible after unmute + user gesture
    this.sfxEnabled = true;
    this.volume = 0.55;
    this._musicTimer = null;
    this._musicPlaying = false;
    this._step = 0;
    this._noiseBuffer = null;
    this._melody = [
      392.00, 493.88, 587.33, 659.25, 587.33, 493.88, 440.00, 392.00,
      349.23, 440.00, 523.25, 587.33, 523.25, 440.00, 392.00, 349.23,
      392.00, 493.88, 587.33, 784.00, 659.25, 587.33, 493.88, 440.00,
      392.00, 440.00, 493.88, 587.33, 493.88, 440.00, 349.23, 392.00,
    ];
  }

  async init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') await this.ctx.resume().catch(() => {});
      return;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    this.ctx = new Ctx();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0.0001 : this.volume;
    this.master.connect(this.ctx.destination);

    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = 0.5;
    this.musicGain.connect(this.master);

    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = 0.9;
    this.sfxGain.connect(this.master);

    this._noiseBuffer = this._makeNoiseBuffer();
  }

  async ensure() {
    if (!this.ctx) await this.init();
    if (this.ctx && this.ctx.state === 'suspended') {
      await this.ctx.resume().catch(() => {});
    }
  }

  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.04);
    }
  }

  setMuted(muted) {
    this.muted = !!muted;
    if (!this.ctx || !this.master) return;
    const target = this.muted ? 0.0001 : this.volume;
    this.master.gain.setTargetAtTime(target, this.ctx.currentTime, 0.03);
  }

  async startMusic() {
    await this.ensure();
    this.musicEnabled = true;
    this._startMusic();
  }

  stopMusic() {
    this._stopMusic();
  }

  async toggleMusic() {
    await this.ensure();
    this.musicEnabled = !this.musicEnabled;
    if (this.musicEnabled) this._startMusic();
    else this._stopMusic();
    return this.musicEnabled;
  }

  _startMusic() {
    if (!this.ctx || this._musicPlaying) return;
    this._musicPlaying = true;
    this._step = 0;
    this._nextNoteTime = this.ctx.currentTime + 0.05;
    this.musicGain.gain.cancelScheduledValues(this.ctx.currentTime);
    this.musicGain.gain.setValueAtTime(0.0001, this.ctx.currentTime);
    this.musicGain.gain.linearRampToValueAtTime(0.5, this.ctx.currentTime + 0.8); // fade in
    this._schedule();
  }

  _stopMusic() {
    this._musicPlaying = false;
    if (this._musicTimer) { clearTimeout(this._musicTimer); this._musicTimer = null; }
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.cancelScheduledValues(this.ctx.currentTime);
      this.musicGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.08); // fade out
    }
  }

  _schedule() {
    if (!this.ctx || !this._musicPlaying) return;
    const ahead = 0.6;
    while (this._nextNoteTime < this.ctx.currentTime + ahead) {
      this._playNote(this._step, this._nextNoteTime);
      this._nextNoteTime += 0.34;
      this._step = (this._step + 1) % this._melody.length;
    }
    this._musicTimer = setTimeout(() => this._schedule(), 120);
  }

  _playNote(step, time) {
    if (!this.ctx || !this.musicGain) return;
    const freq = this._melody[step];
    const dur = 0.3;

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, time);
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(0.11, time + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    osc.connect(g); g.connect(this.musicGain);
    osc.start(time); osc.stop(time + dur + 0.02);

    // harmonic
    const osc2 = this.ctx.createOscillator();
    const g2 = this.ctx.createGain();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 2, time);
    g2.gain.setValueAtTime(0.0001, time);
    g2.gain.exponentialRampToValueAtTime(0.018, time + 0.02);
    g2.gain.exponentialRampToValueAtTime(0.0001, time + dur * 0.8);
    osc2.connect(g2); g2.connect(this.musicGain);
    osc2.start(time); osc2.stop(time + dur);

    // bass
    if (step % 4 === 0) {
      const b = this.ctx.createOscillator();
      const bg = this.ctx.createGain();
      b.type = 'sine';
      b.frequency.setValueAtTime(freq / 2, time);
      bg.gain.setValueAtTime(0.0001, time);
      bg.gain.exponentialRampToValueAtTime(0.055, time + 0.02);
      bg.gain.exponentialRampToValueAtTime(0.0001, time + 0.5);
      b.connect(bg); bg.connect(this.musicGain);
      b.start(time); b.stop(time + 0.55);
    }

    // sparkle
    if (step % 8 === 7) {
      const bell = this.ctx.createOscillator();
      const bg2 = this.ctx.createGain();
      bell.type = 'sine';
      bell.frequency.setValueAtTime(freq * 3, time);
      bg2.gain.setValueAtTime(0.0001, time);
      bg2.gain.exponentialRampToValueAtTime(0.015, time + 0.01);
      bg2.gain.exponentialRampToValueAtTime(0.0001, time + 0.5);
      bell.connect(bg2); bg2.connect(this.musicGain);
      bell.start(time); bell.stop(time + 0.55);
    }
  }

  playFirework(power = 0.7) {
    if (!this.sfxEnabled || !this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const p = Math.max(0.2, Math.min(1, power));

    if (this._noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this._noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1800 + p * 1600, now);
      filter.frequency.exponentialRampToValueAtTime(220, now + 0.6);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.45 * p, now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.7);
      src.connect(filter); filter.connect(g); g.connect(this.sfxGain);
      src.start(now); src.stop(now + 0.75);
    }

    const thump = this.ctx.createOscillator();
    const tg = this.ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(90 + Math.random() * 35, now);
    thump.frequency.exponentialRampToValueAtTime(35, now + 0.25);
    tg.gain.setValueAtTime(0.0001, now);
    tg.gain.exponentialRampToValueAtTime(0.28 * p, now + 0.01);
    tg.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
    thump.connect(tg); tg.connect(this.sfxGain);
    thump.start(now); thump.stop(now + 0.4);
  }

  playTransition() {
    if (!this.sfxEnabled || !this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // rising whoosh
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(120, now);
    osc.frequency.exponentialRampToValueAtTime(900, now + 0.9);
    osc.frequency.exponentialRampToValueAtTime(220, now + 1.6);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.06, now + 0.2);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.6);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(600, now);
    filter.frequency.linearRampToValueAtTime(2600, now + 0.9);
    filter.frequency.linearRampToValueAtTime(500, now + 1.6);
    osc.connect(filter); filter.connect(g); g.connect(this.sfxGain);
    osc.start(now); osc.stop(now + 1.7);

    // shimmer burst
    if (this._noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this._noiseBuffer;
      const f2 = this.ctx.createBiquadFilter();
      f2.type = 'highpass';
      f2.frequency.value = 1800;
      const g2 = this.ctx.createGain();
      g2.gain.setValueAtTime(0.0001, now + 0.5);
      g2.gain.exponentialRampToValueAtTime(0.12, now + 0.7);
      g2.gain.exponentialRampToValueAtTime(0.0001, now + 1.8);
      src.connect(f2); f2.connect(g2); g2.connect(this.sfxGain);
      src.start(now + 0.45); src.stop(now + 1.9);
    }
  }

  playCelebration() {
    if (!this.sfxEnabled || !this.ctx || this.ctx.state !== 'running') return;
    this.playFirework(0.9);
    setTimeout(() => this.playFirework(0.7), 250);
    setTimeout(() => this.playFirework(0.8), 600);
  }

  playSparkle() {
    if (!this.sfxEnabled || !this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1400 + Math.random() * 900, now);
    osc.frequency.exponentialRampToValueAtTime(700, now + 0.12);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.05, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    osc.connect(g); g.connect(this.sfxGain);
    osc.start(now); osc.stop(now + 0.18);
  }

  playTick(strength = 1) {
    if (!this.sfxEnabled || !this.ctx || !this.sfxGain || this.ctx.state !== 'running' || this.muted) return;
    const now = this.ctx.currentTime;
    const s = Math.max(0.1, Math.min(1.5, strength));

    // short percussive tick (click)
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1200, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.035);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.08 * s, now + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
    osc.connect(gain); gain.connect(this.sfxGain);
    osc.start(now); osc.stop(now + 0.05);

    // tiny noise layer for crispness
    if (this._noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this._noiseBuffer;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 1800;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.0001, now);
      ng.gain.exponentialRampToValueAtTime(0.03 * s, now + 0.001);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.02);
      src.connect(hp); hp.connect(ng); ng.connect(this.sfxGain);
      src.start(now); src.stop(now + 0.03);
    }
  }

  _makeNoiseBuffer() {
    if (!this.ctx) return null;
    const size = this.ctx.sampleRate;
    const buffer = this.ctx.createBuffer(1, size, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < size; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }
}

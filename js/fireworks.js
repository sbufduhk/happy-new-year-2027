/**
 * Fireworks (Canvas 2D)
 * - Auto launches, click bursts, celebration mode
 * - Multiple styles, trails, glow
 */

const PALETTES = [
  ['#ffd86b', '#fff3b0', '#ffb347', '#ffffff'],
  ['#ff5f7a', '#ff9fb0', '#ffd166', '#ffffff'],
  ['#66d4ff', '#a8ecff', '#ffffff', '#8fb6ff'],
  ['#c77dff', '#e6b8ff', '#ffd6ff', '#ffffff'],
  ['#ffffff', '#ffe8a3', '#ffd86b', '#d7e8ff'],
  ['#8dffcf', '#d2ffe9', '#fff2a8', '#ffffff'],
];

const rand = (a, b) => Math.random() * (b - a) + a;
const pick = (arr) => arr[(Math.random() * arr.length) | 0];

class Particle {
  constructor(x, y, color, opts = {}) {
    this.x = x; this.y = y;
    this.px = x; this.py = y;
    this.color = color;
    const angle = opts.angle ?? rand(0, Math.PI * 2);
    const speed = opts.speed ?? rand(1.5, 6.2);
    this.vx = Math.cos(angle) * speed;
    this.vy = Math.sin(angle) * speed;
    this.friction = opts.friction ?? 0.985;
    this.gravity = opts.gravity ?? 0.055;
    this.decay = opts.decay ?? rand(0.008, 0.018);
    this.alpha = 1;
    this.size = opts.size ?? rand(1.1, 2.5);
    this.twinkle = Math.random() < 0.35;
  }
  update() {
    this.px = this.x; this.py = this.y;
    this.vx *= this.friction;
    this.vy *= this.friction;
    this.vy += this.gravity;
    this.x += this.vx; this.y += this.vy;
    this.alpha -= this.decay;
  }
  draw(ctx) {
    const a = Math.max(0, this.alpha);
    if (a <= 0) return;
    ctx.globalAlpha = a;
    ctx.strokeStyle = this.color;
    ctx.fillStyle = this.color;
    ctx.lineWidth = this.size;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(this.px, this.py);
    ctx.lineTo(this.x, this.y);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.size * 0.8, 0, Math.PI * 2);
    ctx.fill();
    if (this.twinkle && a > 0.35) {
      ctx.globalAlpha = a * 0.28;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.size * 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  get dead() { return this.alpha <= 0; }
}

class Rocket {
  constructor(sx, sy, tx, ty, palette) {
    this.x = sx; this.y = sy;
    this.px = sx; this.py = sy;
    this.tx = tx; this.ty = ty;
    this.palette = palette;
    const angle = Math.atan2(ty - sy, tx - sx);
    const dist = Math.hypot(tx - sx, ty - sy);
    const speed = Math.max(7, Math.min(12.5, dist * 0.022 + 6));
    this.vx = Math.cos(angle) * speed;
    this.vy = Math.sin(angle) * speed;
    this.dead = false;
    this.trail = [];
  }
  update() {
    this.px = this.x; this.py = this.y;
    this.trail.push({ x: this.x, y: this.y });
    if (this.trail.length > 7) this.trail.shift();
    this.vx *= 0.985; this.vy *= 0.985; this.vy += 0.03;
    this.x += this.vx; this.y += this.vy;
    const d = Math.hypot(this.tx - this.x, this.ty - this.y);
    if (d < 14 || this.vy > -1.2) this.dead = true;
  }
  draw(ctx) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < this.trail.length; i++) {
      const p = this.trail[i];
      ctx.globalAlpha = (i / this.trail.length) * 0.55;
      ctx.fillStyle = '#ffe9a6';
      ctx.beginPath(); ctx.arc(p.x, p.y, 1.6, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#fff6cc';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(this.px, this.py); ctx.lineTo(this.x, this.y); ctx.stroke();
    ctx.restore();
  }
}

export class Fireworks {
  constructor({ canvas, onExplode } = {}) {
    this.canvas = canvas;
    this.ctx = canvas ? canvas.getContext('2d') : null;
    this.onExplode = typeof onExplode === 'function' ? onExplode : () => {};
    this.w = 0; this.h = 0; this.dpr = 1;
    this.rockets = [];
    this.particles = [];
    this.running = false;
    this.raf = null;
    this.last = 0;
    this.accum = 0;
    this.autoDelay = 900;
    this.maxParticles = 1200;
    this.intensity = 0.35;
    this.enabled = true;
    this.auto = false; // only auto-launch when countdown has reached zero
    this._resize = this.resize.bind(this);
  }

  init() {
    if (!this.canvas || !this.ctx) return;
    this.resize();
    window.addEventListener('resize', this._resize, { passive: true });
  }

  setQuality(level) {
    if (level === 'low') { this.maxParticles = 160; this.autoDelay = 2200; }
    else if (level === 'medium') { this.maxParticles = 320; this.autoDelay = 1600; }
    else { this.maxParticles = 560; this.autoDelay = 1200; }
  }

  setEnabled(v) {
    this.enabled = !!v;
    if (!this.enabled) { this.rockets.length = 0; this.particles.length = 0; this.clear(); }
  }

  resize() {
    if (!this.canvas || !this.ctx) return;
    this.dpr = Math.min(window.devicePixelRatio || 1, 1.25);
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this.canvas.width = Math.floor(this.w * this.dpr);
    this.canvas.height = Math.floor(this.h * this.dpr);
    this.canvas.style.width = this.w + 'px';
    this.canvas.style.height = this.h + 'px';
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  start() {
    if (this.running || !this.ctx) return;
    this.running = true;
    this.last = performance.now();
    this.raf = requestAnimationFrame((t) => this._loop(t));
  }

  stop() {
    this.running = false;
    if (this.raf) { cancelAnimationFrame(this.raf); this.raf = null; }
  }

  clear() {
    if (!this.ctx) return;
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.ctx.clearRect(0, 0, this.w, this.h);
  }

  launch(tx, ty, opts = {}) {
    if (!this.enabled || !this.ctx) return;
    const sx = opts.startX ?? rand(this.w * 0.2, this.w * 0.8);
    const sy = opts.startY ?? this.h + 10;
    const x = tx ?? rand(this.w * 0.15, this.w * 0.85);
    const y = ty ?? rand(this.h * 0.12, this.h * 0.45);
    this.rockets.push(new Rocket(sx, sy, x, y, opts.palette || pick(PALETTES)));
  }

  burst(x, y, palette) {
    this.explode(x, y, palette || pick(PALETTES), pick(['peony', 'ring', 'burst', 'chrysanthemum']));
  }

  explode(x, y, palette, style) {
    if (!this.ctx) return;
    const type = style || pick(['peony', 'chrysanthemum', 'ring', 'willow', 'burst']);
    const base = type === 'ring' ? 44 : type === 'chrysanthemum' ? 72 : 58;
    const factor = this.maxParticles > 500 ? 0.9 : this.maxParticles > 260 ? 0.75 : 0.6;
    const count = Math.min(Math.floor(base * factor), Math.max(0, this.maxParticles - this.particles.length));
    if (count <= 0) return;

    for (let i = 0; i < count; i++) {
      let angle = rand(0, Math.PI * 2);
      let speed = rand(1.6, 5.0);
      let friction = 0.985;
      let gravity = 0.055;
      let decay = rand(0.01, 0.02);
      let size = rand(1.0, 2.2);

      if (type === 'ring') { angle = (Math.PI * 2 * i) / count; speed = rand(3.2, 4.6); decay = rand(0.01, 0.018); }
      else if (type === 'willow') { speed = rand(1.4, 4.0); friction = 0.965; gravity = 0.085; decay = rand(0.008, 0.014); size = rand(0.9, 1.8); }
      else if (type === 'chrysanthemum') { const l = Math.random(); speed = l < 0.33 ? rand(1.8, 2.8) : l < 0.66 ? rand(2.8, 4.0) : rand(4.0, 5.2); decay = rand(0.009, 0.016); }
      else if (type === 'burst') { speed = rand(2.2, 6.0); friction = 0.978; decay = rand(0.012, 0.022); }

      this.particles.push(new Particle(x, y, pick(palette), { angle, speed, friction, gravity, decay, size }));
    }

    const glitter = Math.min(10, Math.floor(count * 0.12), this.maxParticles - this.particles.length);
    for (let i = 0; i < glitter; i++) {
      this.particles.push(new Particle(x, y, '#ffffff', {
        angle: rand(0, Math.PI * 2), speed: rand(0.5, 2.2), friction: 0.96, gravity: 0.04, decay: rand(0.016, 0.03), size: rand(0.8, 1.4)
      }));
    }

    try { this.onExplode(Math.min(1, 0.3 + count / 120)); } catch (_) {}
  }

  celebrate(duration = 4500) {
    if (!this.enabled) return;
    const waves = 4;
    for (let i = 0; i < waves; i++) {
      const delay = (duration / waves) * i + rand(0, 180);
      window.setTimeout(() => {
        if (!this.enabled) return;
        const n = 1 + Math.floor(Math.random() * 2);
        for (let j = 0; j < n; j++) {
          this.launch(rand(this.w * 0.12, this.w * 0.88), rand(this.h * 0.1, this.h * 0.45), { palette: pick(PALETTES) });
        }
      }, delay);
    }
    this.launch(this.w * 0.5, this.h * 0.25, { palette: PALETTES[0] });
    window.setTimeout(() => {
      if (!this.enabled) return;
      this.launch(this.w * 0.32, this.h * 0.3, { palette: PALETTES[2] });
      this.launch(this.w * 0.7, this.h * 0.3, { palette: PALETTES[1] });
    }, 260);
  }

  _loop(t) {
    if (!this.running) return;
    this.raf = requestAnimationFrame((n) => this._loop(n));
    const dtRaw = t - (this.last || t);
    // Throttle to ~30fps for smoother performance
    if (dtRaw < 33) return;
    const dt = Math.min(50, dtRaw || 16);
    this.last = t;
    this._update(dt);
    this._draw();
  }

  _update(dt) {
    if (!this.enabled) return;
    this.accum += dt;
    const delay = this.autoDelay / (0.6 + this.intensity);
    if (this.accum >= delay) {
      this.accum = 0;
      this.launch(rand(this.w * 0.15, this.w * 0.85), rand(this.h * 0.1, this.h * 0.42));
      if (this.intensity > 0.8 && Math.random() < 0.25) {
        this.launch(rand(this.w * 0.15, this.w * 0.85), rand(this.h * 0.12, this.h * 0.45));
      }
    }

    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const r = this.rockets[i];
      r.update();
      if (r.dead) { this.explode(r.x, r.y, r.palette); this.rockets.splice(i, 1); }
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.update();
      if (p.dead || p.y > this.h + 60 || p.x < -60 || p.x > this.w + 60) this.particles.splice(i, 1);
    }
  }

  _draw() {
    const ctx = this.ctx;
    if (!ctx) return;
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    ctx.fillRect(0, 0, this.w, this.h);
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < this.rockets.length; i++) this.rockets[i].draw(ctx);
    for (let i = 0; i < this.particles.length; i++) this.particles[i].draw(ctx);
    ctx.restore();
  }

  dispose() {
    this.stop();
    window.removeEventListener('resize', this._resize);
    this.clear();
  }
}

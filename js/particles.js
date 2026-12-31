/**
 * Ambient particles + confetti (2D canvas)
 * - Floating golden dust/sparkles
 * - Confetti bursts for celebration
 */

const rand = (a, b) => Math.random() * (b - a) + a;

export class AmbientParticles {
  constructor({ canvas, reducedMotion = false } = {}) {
    this.canvas = canvas;
    this.ctx = canvas ? canvas.getContext('2d') : null;
    this.reducedMotion = reducedMotion;
    this.w = 0; this.h = 0; this.dpr = 1;
    this.dust = [];
    this.confetti = [];
    this.raf = null;
    this.running = false;
    this.last = 0;
    this._lastDraw = 0;
    this.enabled = true;
    this.pointer = { x: 0, y: 0, active: false };
    this._resize = this.resize.bind(this);
    this._move = (e) => { this.pointer.x = e.clientX; this.pointer.y = e.clientY; this.pointer.active = true; };
  }

  init() {
    if (!this.canvas || !this.ctx) return;
    this.resize();
    this._spawnDust();
    window.addEventListener('resize', this._resize, { passive: true });
    window.addEventListener('pointermove', this._move, { passive: true });
  }

  setReducedMotion(v) { this.reducedMotion = !!v; }
  setEnabled(v) { this.enabled = !!v; if (!v) this.clear(); else if (!this.dust.length) this._spawnDust(); }

  resize() {
    if (!this.canvas || !this.ctx) return;
    this.dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this.canvas.width = Math.floor(this.w * this.dpr);
    this.canvas.height = Math.floor(this.h * this.dpr);
    this.canvas.style.width = this.w + 'px';
    this.canvas.style.height = this.h + 'px';
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  _count() {
    const area = this.w * this.h;
    const base = Math.round(area / 32000); // lower density for smoother FPS
    const cap = this.reducedMotion ? 12 : (Math.min(this.w, this.h) < 520 ? 18 : 36);
    return Math.max(8, Math.min(base, cap));
  }

  _spawnDust() {
    this.dust = [];
    const colors = ['rgba(243,211,122,', 'rgba(255,244,200,', 'rgba(255,190,120,', 'rgba(210,225,255,', 'rgba(255,255,255,'];
    const n = this._count();
    for (let i = 0; i < n; i++) this.dust.push(this._makeDust(colors, true));
  }

  _makeDust(colors, randomY = false) {
    const c = colors[(Math.random() * colors.length) | 0];
    return {
      x: Math.random() * this.w,
      y: randomY ? Math.random() * this.h : this.h + 10,
      r: rand(0.5, 2.4),
      vx: rand(-0.18, 0.18),
      vy: -(rand(0.08, 0.38)),
      a: rand(0.15, 0.55),
      phase: rand(0, Math.PI * 2),
      speed: rand(0.004, 0.014),
      color: c,
    };
  }

  burstConfetti(count = 140) {
    if (!this.enabled) return;
    const colors = ['#f3d37a', '#ffe7a3', '#ffffff', '#ffcc66', '#9fd0ff', '#ff9fb0', '#cdb4ff', '#8dffcf'];
    const originX = this.w * 0.5;
    const originY = this.h * 0.35;
    const n = this.reducedMotion ? Math.min(30, count) : Math.min(count, 90);
    for (let i = 0; i < n; i++) {
      const angle = rand(-Math.PI, 0);
      const speed = rand(2, 8);
      this.confetti.push({
        x: originX + rand(-80, 80),
        y: originY + rand(-20, 20),
        vx: Math.cos(angle) * speed * rand(0.5, 1.2),
        vy: Math.sin(angle) * speed * rand(0.6, 1.2) - rand(1, 3),
        g: rand(0.03, 0.08),
        w: rand(4, 9),
        h: rand(6, 14),
        rot: rand(0, Math.PI * 2),
        vr: rand(-0.15, 0.15),
        color: colors[(Math.random() * colors.length) | 0],
        alpha: 1,
        decay: rand(0.0015, 0.004),
        shape: Math.random() < 0.5 ? 'rect' : 'circle',
      });
    }
  }

  start() {
    if (this.running || !this.ctx) return;
    this.running = true;
    this.last = performance.now();
    this._lastDraw = 0;
    this._loop(this.last);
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

  _loop(t) {
    if (!this.running) return;
    this.raf = requestAnimationFrame((n) => this._loop(n));
    if (document.hidden) return;
    if (this._lastDraw && (t - this._lastDraw) < 33) return; // ~30fps cap
    const dt = Math.min(50, t - (this.last || t));
    this._lastDraw = t;
    this.last = t;
    this._update(dt);
    this._draw();
  }

  _update(dt) {
    if (!this.enabled) return;
    const colors = ['rgba(243,211,122,', 'rgba(255,244,200,', 'rgba(255,190,120,', 'rgba(210,225,255,', 'rgba(255,255,255,'];
    const speed = this.reducedMotion ? 0.25 : 1;

    for (let i = 0; i < this.dust.length; i++) {
      const p = this.dust[i];
      p.phase += p.speed * dt;
      p.x += p.vx * dt * speed + Math.sin(p.phase) * 0.05;
      p.y += p.vy * dt * speed;

      // cheaper: only apply pointer repulsion occasionally
      if (this.pointer.active && !this.reducedMotion && (i % 3 === 0)) {
        const dx = p.x - this.pointer.x;
        const dy = p.y - this.pointer.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 90 && dist > 0.1) {
          const f = (90 - dist) / 90 * 0.08;
          p.x += (dx / dist) * f * dt;
          p.y += (dy / dist) * f * dt;
        }
      }

      if (p.y < -15 || p.x < -30 || p.x > this.w + 30) {
        this.dust[i] = this._makeDust(colors, false);
        this.dust[i].x = Math.random() * this.w;
      }
    }

    for (let i = this.confetti.length - 1; i >= 0; i--) {
      const c = this.confetti[i];
      c.vy += c.g * dt * 0.6;
      c.vx *= 0.995;
      c.x += c.vx;
      c.y += c.vy;
      c.rot += c.vr;
      c.alpha -= c.decay * dt * 0.06;
      if (c.alpha <= 0 || c.y > this.h + 40) this.confetti.splice(i, 1);
    }
  }

  _draw() {
    const ctx = this.ctx;
    if (!ctx) return;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.w, this.h);
    if (!this.enabled) return;

    // dust
    for (let i = 0; i < this.dust.length; i++) {
      const p = this.dust[i];
      const tw = 0.7 + Math.sin(p.phase) * 0.3;
      const a = p.a * tw;
      ctx.beginPath();
      ctx.fillStyle = p.color + a + ')';
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      // Skip per-particle glow halo for perf (keep confetti/shape simple)
    }

    // confetti
    for (let i = 0; i < this.confetti.length; i++) {
      const c = this.confetti[i];
      ctx.save();
      ctx.globalAlpha = Math.max(0, c.alpha);
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.fillStyle = c.color;
      if (c.shape === 'circle') {
        ctx.beginPath(); ctx.arc(0, 0, c.w * 0.35, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
      }
      ctx.restore();
    }
  }

  dispose() {
    this.stop();
    window.removeEventListener('resize', this._resize);
    window.removeEventListener('pointermove', this._move);
    this.clear();
  }
}

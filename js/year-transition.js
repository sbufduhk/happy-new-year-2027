/**
 * Year Transition: 2026 -> 2027 particle morph
 * - Samples the "6" glyph into particles
 * - Explodes/swirls them
 * - Reassembles into "7"
 * - Real canvas particle animation (not a text swap)
 */

function rand(min, max) { return Math.random() * (max - min) + min; }
function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
function easeInOutCubic(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
function lerp(a, b, t) { return a + (b - a) * t; }

export class YearTransition {
  constructor({ canvas, yearDisplay, changingDigit }) {
    this.canvas = canvas;
    this.ctx = canvas ? canvas.getContext('2d') : null;
    this.yearDisplay = yearDisplay;
    this.changingDigit = changingDigit; // the DOM span showing "6"
    this.running = false;
    this.raf = null;
    this.particles = [];
    this.width = 0;
    this.height = 0;
    this.dpr = 1;
  }

  resizeToDisplay() {
    if (!this.canvas || !this.yearDisplay) return;
    const rect = this.yearDisplay.getBoundingClientRect();
    // canvas covers the whole year display area
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = Math.ceil(rect.width);
    this.height = Math.ceil(rect.height);
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.canvas.style.width = this.width + 'px';
    this.canvas.style.height = this.height + 'px';
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  /**
   * Sample points from a glyph drawn on an offscreen canvas.
   */
  _sampleGlyph(char, fontSize, fontFamily, color) {
    const off = document.createElement('canvas');
    const octx = off.getContext('2d');
    const pad = Math.ceil(fontSize * 0.25);
    const w = Math.ceil(fontSize * 1.1) + pad * 2;
    const h = Math.ceil(fontSize * 1.3) + pad * 2;
    off.width = w;
    off.height = h;

    octx.clearRect(0, 0, w, h);
    octx.fillStyle = color;
    octx.textAlign = 'center';
    octx.textBaseline = 'middle';
    octx.font = `900 ${fontSize}px ${fontFamily}`;
    octx.fillText(char, w / 2, h / 2 + fontSize * 0.02);

    const img = octx.getImageData(0, 0, w, h).data;
    const points = [];
    // step controls density (smaller = more particles)
    const isMobile = window.innerWidth < 700;
    const step = isMobile ? 4 : 3;
    for (let y = 0; y < h; y += step) {
      for (let x = 0; x < w; x += step) {
        const i = (y * w + x) * 4;
        const alpha = img[i + 3];
        if (alpha > 40) {
          // store normalized position relative to glyph box
          points.push({
            x: x - w / 2,
            y: y - h / 2,
            a: alpha / 255,
          });
        }
      }
    }
    return { points, w, h };
  }

  _getDigitRect() {
    const dRect = this.changingDigit.getBoundingClientRect();
    const pRect = this.yearDisplay.getBoundingClientRect();
    return {
      x: dRect.left - pRect.left + dRect.width / 2,
      y: dRect.top - pRect.top + dRect.height / 2,
      width: dRect.width,
      height: dRect.height,
    };
  }

  _getYearFont() {
    const style = window.getComputedStyle(this.changingDigit);
    const fontFamily = style.fontFamily || "'Cinzel', serif";
    // Use actual rendered font size
    const fontSize = parseFloat(style.fontSize) || 160;
    return { fontFamily, fontSize };
  }

  /**
   * Main transition: morph 6 to 7
   * @param {Object} options
   * @param {() => void} options.onMidpoint - called when explosion peaks
   * @param {() => void} options.onComplete
   * @returns {Promise<void>}
   */
  async morphTo7({ onMidpoint, onComplete } = {}) {
    if (!this.canvas || !this.ctx || !this.changingDigit || !this.yearDisplay) {
      // fallback: simple swap
      this.changingDigit.textContent = '7';
      if (onComplete) onComplete();
      return;
    }

    this.resizeToDisplay();
    const { fontFamily, fontSize } = this._getYearFont();
    const digitRect = this._getDigitRect();

    // Sample source (6) and target (7)
    const source = this._sampleGlyph('6', fontSize, fontFamily, '#f3d37a');
    const target = this._sampleGlyph('7', fontSize, fontFamily, '#f3d37a');

    // Balance point counts
    const maxPoints = Math.min(900, Math.max(source.points.length, target.points.length));
    const isMobile = window.innerWidth < 700;
    const limit = isMobile ? Math.min(maxPoints, 520) : maxPoints;

    const srcPts = this._pickPoints(source.points, limit);
    const tgtPts = this._pickPoints(target.points, limit);

    // Build particles
    this.particles = [];
    const colors = ['#ffe7a3', '#f3d37a', '#ffcc66', '#fff6d5', '#ffd36a', '#ffffff'];
    for (let i = 0; i < limit; i++) {
      const s = srcPts[i % srcPts.length];
      const t = tgtPts[i % tgtPts.length];
      // Particle starts at the 6 glyph position
      const sx = digitRect.x + s.x;
      const sy = digitRect.y + s.y;
      const tx = digitRect.x + t.x;
      const ty = digitRect.y + t.y;

      // Explosion vector
      const angle = rand(0, Math.PI * 2);
      const force = rand(40, Math.min(260, this.width * 0.35));
      const ex = sx + Math.cos(angle) * force;
      const ey = sy + Math.sin(angle) * force * rand(0.5, 1.1) - rand(10, 80);

      this.particles.push({
        sx, sy, // source
        ex, ey, // explosion midpoint
        tx, ty, // target
        x: sx, y: sy,
        r: rand(1.0, 2.4),
        color: colors[Math.floor(Math.random() * colors.length)],
        alpha: rand(0.75, 1),
        delay: rand(0, 0.12), // small stagger
        spin: rand(-1, 1),
      });
    }

    // Hide the DOM "6" so the canvas takes over
    this.changingDigit.style.opacity = '0';
    this.changingDigit.style.transition = 'opacity 0.25s ease';

    // Run animation
    await this._animateMorph({ onMidpoint });

    // Reveal "7" in DOM
    this.changingDigit.textContent = '7';
    this.changingDigit.style.transition = 'opacity 0.5s ease, transform 0.5s ease';
    this.changingDigit.style.opacity = '1';

    // Clear canvas after a short fade
    await this._fadeOutCanvas();

    if (onComplete) onComplete();
  }

  _pickPoints(points, count) {
    if (points.length === 0) {
      // fallback: a tiny cluster
      return Array.from({ length: count }, () => ({ x: 0, y: 0, a: 1 }));
    }
    if (points.length === count) return points.slice();
    const result = [];
    for (let i = 0; i < count; i++) {
      const idx = Math.floor((i / count) * points.length);
      result.push(points[Math.min(points.length - 1, idx)]);
    }
    // shuffle lightly for organic feel
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }

  _animateMorph({ onMidpoint } = {}) {
    return new Promise((resolve) => {
      const duration = 3200; // total ms
      const explodeEnd = 0.38;  // portion of timeline
      const holdEnd = 0.52;
      const assembleEnd = 1.0;

      let start = null;
      let midpointFired = false;

      const frame = (ts) => {
        if (!start) start = ts;
        const elapsed = ts - start;
        const t = Math.min(1, elapsed / duration);

        this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        this.ctx.clearRect(0, 0, this.width, this.height);

        // Additive glow
        this.ctx.globalCompositeOperation = 'lighter';

        for (let i = 0; i < this.particles.length; i++) {
          const p = this.particles[i];
          const localT = Math.min(1, Math.max(0, (t - p.delay) / (1 - p.delay)));

          let x, y, alpha, size;
          if (localT < explodeEnd) {
            // Phase A: 6 breaks apart
            const k = easeOutCubic(localT / explodeEnd);
            x = lerp(p.sx, p.ex, k);
            y = lerp(p.sy, p.ey, k) + Math.sin(localT * 18 + p.spin * 6) * 2;
            alpha = p.alpha * (0.9 - k * 0.15);
            size = p.r * (1 + k * 0.6);
          } else if (localT < holdEnd) {
            // Phase B: swirl/hover
            const k = (localT - explodeEnd) / (holdEnd - explodeEnd);
            const swirl = k * Math.PI * 1.2;
            const radius = 8 * (1 - k * 0.3);
            x = p.ex + Math.cos(swirl + p.spin * 4) * radius;
            y = p.ey + Math.sin(swirl + p.spin * 4) * radius * 0.6;
            alpha = p.alpha * (0.75 + Math.sin(k * Math.PI) * 0.2);
            size = p.r * (1.6 - k * 0.2);
            if (!midpointFired && k > 0.2) {
              midpointFired = true;
              if (onMidpoint) onMidpoint();
            }
          } else {
            // Phase C: assemble into 7
            const k = easeInOutCubic((localT - holdEnd) / (assembleEnd - holdEnd));
            x = lerp(p.ex, p.tx, k);
            y = lerp(p.ey, p.ty, k);
            alpha = p.alpha * (0.75 + k * 0.25);
            size = p.r * (1.4 - k * 0.45);
          }

          p.x = x; p.y = y;

          // Draw particle
          this.ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
          this.ctx.fillStyle = p.color;
          this.ctx.beginPath();
          this.ctx.arc(x, y, Math.max(0.5, size), 0, Math.PI * 2);
          this.ctx.fill();

          // glow
          if (size > 1.2) {
            this.ctx.globalAlpha = Math.max(0, alpha * 0.25);
            this.ctx.beginPath();
            this.ctx.arc(x, y, size * 3.2, 0, Math.PI * 2);
            this.ctx.fill();
          }
        }

        this.ctx.globalAlpha = 1;
        this.ctx.globalCompositeOperation = 'source-over';

        if (t < 1) {
          this.raf = requestAnimationFrame(frame);
        } else {
          this.raf = null;
          // draw one final frame (assembled 7) briefly
          this._drawFinalTarget();
          resolve();
        }
      };

      this.raf = requestAnimationFrame(frame);
    });
  }

  _drawFinalTarget() {
    // Render the particles at their target positions for a crisp final moment
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.ctx.clearRect(0, 0, this.width, this.height);
    this.ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      this.ctx.globalAlpha = p.alpha;
      this.ctx.fillStyle = p.color;
      this.ctx.beginPath();
      this.ctx.arc(p.tx, p.ty, p.r, 0, Math.PI * 2);
      this.ctx.fill();
      this.ctx.globalAlpha = p.alpha * 0.2;
      this.ctx.beginPath();
      this.ctx.arc(p.tx, p.ty, p.r * 2.8, 0, Math.PI * 2);
      this.ctx.fill();
    }
    this.ctx.globalAlpha = 1;
    this.ctx.globalCompositeOperation = 'source-over';
  }

  _fadeOutCanvas() {
    return new Promise((resolve) => {
      // quick fade
      this.canvas.style.transition = 'opacity 0.45s ease';
      this.canvas.style.opacity = '0';
      window.setTimeout(() => {
        this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        this.ctx.clearRect(0, 0, this.width, this.height);
        this.canvas.style.transition = '';
        this.canvas.style.opacity = '1';
        resolve();
      }, 460);
    });
  }

  resetToSix() {
    if (this.raf) { cancelAnimationFrame(this.raf); this.raf = null; }
    this.particles = [];
    if (this.ctx) {
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      this.ctx.clearRect(0, 0, this.width, this.height);
    }
    if (this.changingDigit) {
      this.changingDigit.textContent = '6';
      this.changingDigit.style.opacity = '1';
    }
  }

  setSevenInstant() {
    if (this.raf) { cancelAnimationFrame(this.raf); this.raf = null; }
    this.particles = [];
    if (this.ctx) {
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      this.ctx.clearRect(0, 0, this.width, this.height);
    }
    if (this.changingDigit) {
      this.changingDigit.textContent = '7';
      this.changingDigit.style.opacity = '1';
    }
  }
}

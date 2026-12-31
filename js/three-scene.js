/**
 * Three.js subtle 3D background (performance-optimized)
 * - Lightweight starfield
 * - Optional floating dust
 * - Glowing sprite orbs
 * - Gentle camera parallax
 * - FPS cap + visibility pause + disposable
 */
import * as THREE from 'three';

const rand = (min, max) => Math.random() * (max - min) + min;

export class ThreeScene {
  constructor({ container, reducedMotion = false } = {}) {
    this.container = container;
    this.reducedMotion = reducedMotion;
    this.renderer = null;
    this.scene = null;
    this.camera = null;
    this.clock = new THREE.Clock();
    this.raf = null;
    this.running = false;
    this.disposed = false;
    this.enabled = true;

    this.starPoints = null;
    this.dustPoints = null;
    this.dustVel = null;
    this.orbs = [];
    this.orbGroup = null;

    this.pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    this.dpr = 1;
    this.quality = 'high';
    this.targetFps = 30;
    this._frameInterval = 1000 / 30;
    this._lastRender = 0;
    this._tick = 0;

    this._onResize = this.resize.bind(this);
    this._onPointer = this._onPointerMove.bind(this);
    this._onVisibility = this._onVisibilityChange.bind(this);
  }

  detectQuality() {
    const cores = navigator.hardwareConcurrency || 4;
    const mem = navigator.deviceMemory || 4;
    const mobile = /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    const small = Math.min(window.innerWidth, window.innerHeight) < 420;
    if (cores <= 2 || mem <= 2 || (mobile && small)) this.quality = 'low';
    else if (cores <= 4 || mem <= 4 || mobile) this.quality = 'medium';
    else this.quality = 'high';
    if (this.reducedMotion && this.quality === 'high') this.quality = 'medium';
    return this.quality;
  }

  _settings() {
    const mobile = window.innerWidth < 768;
    // Lean settings for smoother FPS on most laptops (no orb sprites = no circular artifacts)
    if (this.quality === 'low') return { stars: mobile ? 70 : 120, dust: 0, orbs: 0, dpr: 1.0, fps: 24 };
    if (this.quality === 'medium') return { stars: mobile ? 110 : 200, dust: mobile ? 14 : 36, orbs: 0, dpr: 1.05, fps: 30 };
    return { stars: mobile ? 170 : 280, dust: mobile ? 30 : 60, orbs: 0, dpr: 1.2, fps: 30 };
  }

  async init() {
    if (!this.container || this.disposed) return false;
    if (typeof THREE === 'undefined') return false;

    this.detectQuality();
    const s = this._settings();
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.dpr = Math.min(window.devicePixelRatio || 1, s.dpr);
    this.targetFps = s.fps || 30;
    this._frameInterval = 1000 / this.targetFps;
    this._lastRender = 0;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: false, // perf: disable AA
        alpha: true,
        powerPreference: 'high-performance',
        stencil: false,
        depth: false,
      });
    } catch (_e) {
      return false;
    }

    this.renderer = renderer;
    this.renderer.setSize(w, h, false);
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setClearColor(0x000000, 0);
    if (this.renderer.outputColorSpace !== undefined) this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x0a0a18, 0.01);

    this.camera = new THREE.PerspectiveCamera(55, w / h, 0.1, 180);
    this.camera.position.set(0, 0.4, 28);
    this.scene.add(this.camera);

    // Single ambient light is enough (no per-orb point lights)
    this.scene.add(new THREE.AmbientLight(0xffe9c8, 0.85));

    this._buildStars(s.stars);
    if (s.dust > 0) this._buildDust(s.dust);
    this._buildOrbs(s.orbs);

    window.addEventListener('resize', this._onResize, { passive: true });
    window.addEventListener('pointermove', this._onPointer, { passive: true });
    document.addEventListener('visibilitychange', this._onVisibility);

    this.renderer.render(this.scene, this.camera);
    return true;
  }

  _buildStars(count) {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const c1 = new THREE.Color('#fff6d8');
    const c2 = new THREE.Color('#ffd86b');
    const c3 = new THREE.Color('#d5e6ff');
    const t = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      pos[i3] = rand(-60, 60);
      pos[i3 + 1] = rand(-32, 32);
      pos[i3 + 2] = rand(-75, 12);
      const r = Math.random();
      t.copy(r < 0.5 ? c1 : r < 0.8 ? c2 : c3);
      col[i3] = t.r; col[i3 + 1] = t.g; col[i3 + 2] = t.b;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.PointsMaterial({
      size: this.quality === 'low' ? 0.2 : 0.22,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.starPoints = new THREE.Points(geo, mat);
    this.scene.add(this.starPoints);
  }

  _buildDust(count) {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const vel = new Float32Array(count * 3);
    const palette = [new THREE.Color('#ffd86b'), new THREE.Color('#fff2b8'), new THREE.Color('#ffbe7a'), new THREE.Color('#ffffff')];
    const c = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      pos[i3] = rand(-24, 24);
      pos[i3 + 1] = rand(-14, 14);
      pos[i3 + 2] = rand(-18, 14);
      c.copy(palette[(Math.random() * palette.length) | 0]);
      col[i3] = c.r; col[i3 + 1] = c.g; col[i3 + 2] = c.b;
      vel[i3] = rand(-0.006, 0.006);
      vel[i3 + 1] = rand(0.003, 0.012);
      vel[i3 + 2] = rand(-0.004, 0.004);
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.11,
      vertexColors: true,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.dustPoints = new THREE.Points(geo, mat);
    this.dustVel = vel;
    this.scene.add(this.dustPoints);
  }

  _glowTexture() {
    const size = 96; // smaller texture for perf
    const canvas = document.createElement('canvas');
    canvas.width = size; canvas.height = size;
    const ctx = canvas.getContext('2d');
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(255,248,220,1)');
    g.addColorStop(0.25, 'rgba(255,220,120,0.95)');
    g.addColorStop(0.55, 'rgba(255,160,70,0.30)');
    g.addColorStop(1, 'rgba(255,120,40,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }

  _buildOrbs(count) {
    this.orbGroup = new THREE.Group();
    const tex = this._glowTexture();
    const configs = [
      { pos: [14, 7.5, -16], scale: 1.0, color: 0xffd36f, opacity: 0.22 },
      { pos: [-14, -6.5, -18], scale: 0.9, color: 0xffc86a, opacity: 0.18 },
      { pos: [18, -2, -20], scale: 0.8, color: 0xcdb4ff, opacity: 0.14 },
    ].slice(0, count);

    configs.forEach((cfg, i) => {
      const group = new THREE.Group();
      group.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);

      const halo = new THREE.Sprite(new THREE.SpriteMaterial({
        map: tex,
        color: cfg.color,
        transparent: true,
        opacity: cfg.opacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      }));
      halo.scale.set(cfg.scale * 3.2, cfg.scale * 3.2, 1);
      group.add(halo);

      group.userData = { base: group.position.clone(), phase: i * 1.3, speed: 0.22 + i * 0.05, amp: 0.14 + i * 0.04, halo, scale: cfg.scale };
      this.orbGroup.add(group);
      this.orbs.push(group);
    });

    this.scene.add(this.orbGroup);
  }

  _onPointerMove(e) {
    this.pointer.tx = (e.clientX / window.innerWidth) * 2 - 1;
    this.pointer.ty = (e.clientY / window.innerHeight) * 2 - 1;
  }

  _onVisibilityChange() {
    if (document.hidden) this.pause();
    else if (this.enabled) this.resume();
  }

  resize() {
    if (!this.renderer || !this.camera || !this.container) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  setReducedMotion(v) { this.reducedMotion = !!v; }

  setEnabled(v) {
    this.enabled = !!v;
    if (!this.container) return;
    if (this.enabled) {
      this.container.classList.remove('is-hidden');
      this.resume();
    } else {
      this.pause();
      this.container.classList.add('is-hidden');
    }
  }

  start() {
    if (this.running || this.disposed || !this.renderer) return;
    this.running = true;
    this._lastRender = 0;
    this.clock.getDelta();
    this._loop(0);
  }
  pause() {
    this.running = false;
    if (this.raf) { cancelAnimationFrame(this.raf); this.raf = null; }
  }
  resume() {
    if (this.disposed || !this.enabled) return;
    if (!document.hidden) this.start();
  }

  _loop(ts = 0) {
    if (!this.running) return;
    this.raf = requestAnimationFrame((t) => this._loop(t));
    const interval = this._frameInterval || 33;
    if (this._lastRender && (ts - this._lastRender) < interval) return;
    this._lastRender = ts;
    if (document.hidden) return;
    this._animate();
    this.renderer.render(this.scene, this.camera);
  }

  _animate() {
    const t = this.clock.elapsedTime;
    const motion = this.reducedMotion ? 0.1 : 0.75;
    this._tick++;

    // Smooth camera/parallax (cheap)
    this.pointer.x += (this.pointer.tx - this.pointer.x) * 0.03;
    this.pointer.y += (this.pointer.ty - this.pointer.y) * 0.03;
    this.camera.position.x = this.pointer.x * 1.0 + Math.sin(t * 0.09) * 0.22 * motion;
    this.camera.position.y = 0.4 + (-this.pointer.y * 0.55) + Math.cos(t * 0.12) * 0.12 * motion;
    this.camera.position.z = 28;
    this.camera.lookAt(this.pointer.x * 0.3, -0.2 - this.pointer.y * 0.12, -2);

    if (this.starPoints) {
      this.starPoints.material.opacity = 0.78 + Math.sin(t * 0.35) * 0.05;
      if (!this.reducedMotion) this.starPoints.rotation.y = t * 0.004;
    }

    // Update dust every other rendered frame to save CPU
    if (this.dustPoints && this.dustVel && !this.reducedMotion && (this._tick % 2 === 0)) {
      const pos = this.dustPoints.geometry.attributes.position;
      const vel = this.dustVel;
      for (let i = 0; i < pos.count; i++) {
        const i3 = i * 3;
        pos.array[i3] += vel[i3] * 0.9;
        pos.array[i3 + 1] += vel[i3 + 1] * 0.9;
        pos.array[i3 + 2] += vel[i3 + 2] * 0.9;
        if (pos.array[i3 + 1] > 15) pos.array[i3 + 1] = -15;
        if (pos.array[i3] > 26) pos.array[i3] = -26;
        if (pos.array[i3] < -26) pos.array[i3] = 26;
        if (pos.array[i3 + 2] > 16) pos.array[i3 + 2] = -20;
        if (pos.array[i3 + 2] < -20) pos.array[i3 + 2] = 16;
      }
      pos.needsUpdate = true;
    }

    for (let i = 0; i < this.orbs.length; i++) {
      const group = this.orbs[i];
      const d = group.userData;
      const floatY = Math.sin(t * d.speed + d.phase) * d.amp * motion;
      const floatX = Math.cos(t * d.speed * 0.7 + d.phase) * d.amp * 0.45 * motion;
      group.position.y = d.base.y + floatY;
      group.position.x = d.base.x + floatX;
      if (d.halo) {
        const pulse = 1 + Math.sin(t * 1.0 + i) * 0.04;
        d.halo.scale.set(d.scale * 4.0 * pulse, d.scale * 4.0 * pulse, 1);
      }
    }
  }

  dispose() {
    this.disposed = true;
    this.pause();
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('pointermove', this._onPointer);
    document.removeEventListener('visibilitychange', this._onVisibility);
    if (this.scene) {
      this.scene.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          if (Array.isArray(obj.material)) obj.material.forEach((m) => this._disposeMat(m));
          else this._disposeMat(obj.material);
        }
      });
    }
    if (this.renderer) {
      this.renderer.dispose();
      if (this.renderer.domElement && this.renderer.domElement.parentNode) {
        this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
      }
      this.renderer = null;
    }
  }
  _disposeMat(m) {
    if (!m) return;
    if (m.map) m.map.dispose();
    m.dispose();
  }
}

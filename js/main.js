import { CountdownEngine, formatVnDate, formatVnTime, getVnParts, isPastNewYear2027, pad2 } from './countdown.js';
import { YearTransition } from './year-transition.js';
import { Fireworks } from './fireworks.js';
import { AmbientParticles } from './particles.js';
import { AudioManager } from './audio.js';

const state = {
  reducedMotion: false,
  lowPower: false,
  threeEnabled: false, // decided at runtime for smooth performance
  soundEnabled: false,
  yearIs2027: false,
  transitionRunning: false,
  newYearCelebrated: false,
  lastDayCelebrationKey: null,
};

const els = {};

function q(id) { return document.getElementById(id); }
function cacheEls() {
  els.currentDate = q('current-date');
  els.currentTime = q('current-time');
  els.headlineText = q('headline-text');
  els.subheadlineText = q('subheadline-text');
  els.countdownLabelText = q('countdown-label-text');
  els.countdownTarget = q('countdown-target');
  els.cdDays = q('cd-days');
  els.cdHours = q('cd-hours');
  els.cdMinutes = q('cd-minutes');
  els.cdSeconds = q('cd-seconds');
  els.messageText = q('message-text');
  els.bottomText = q('bottom-text');


  els.threeRoot = q('three-root');
  els.fireworksCanvas = q('fireworks-canvas');
  els.ambientCanvas = q('ambient-canvas');
  els.yearMorphCanvas = q('year-morph-canvas');
  els.yearDisplay = q('year-display');
  els.yearChangingDigit = q('year-changing-digit');
  els.cursor = q('cursor');
  els.stage = q('stage');
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const prefersReducedMotion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const isLowPower = () => {
  const cores = navigator.hardwareConcurrency || 4;
  const mem = navigator.deviceMemory || 4;
  const mobile = /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  const small = Math.min(window.innerWidth, window.innerHeight) < 520;
  const dpr = window.devicePixelRatio || 1;
  return cores <= 4 || mem <= 4 || mobile || small || dpr > 2;
};
const finePointer = () => window.matchMedia && window.matchMedia('(pointer: fine)').matches;

function setText(el, text) { if (el) el.textContent = text; }

function updateClock() {
  const now = Date.now();
  setText(els.currentDate, formatVnDate(now));
  setText(els.currentTime, formatVnTime(now));
}

function setCountdownValue(el, value) {
  if (!el) return;
  const next = String(value);
  if (el.textContent === next) return;
  if (!state.reducedMotion) {
    el.classList.remove('is-ticking');
    // restart animation
    void el.offsetWidth;
    el.textContent = next;
    el.classList.add('is-ticking');
  } else {
    el.textContent = next;
  }
}

function setCountdownLabel(text) { setText(els.countdownLabelText, text); }
function setCountdownTarget(text) { setText(els.countdownTarget, text); }
function setMessage(text) { setText(els.messageText, text); }

function revealHeadline(text = 'HAPPY NEW YEAR!') {
  if (!els.headlineText) return;
  setText(els.headlineText, text);
  els.headlineText.classList.remove('headline__text--hidden');
  els.headlineText.classList.add('headline__text--reveal');
  els.headlineText.setAttribute('aria-hidden', 'false');
  // Clear any inline animation styles so CSS classes control visibility
  els.headlineText.style.opacity = '';
  els.headlineText.style.transform = '';
  els.headlineText.style.filter = '';
}

function hideHeadline() {
  if (!els.headlineText) return;
  els.headlineText.classList.add('headline__text--hidden');
  els.headlineText.classList.remove('headline__text--reveal');
  els.headlineText.setAttribute('aria-hidden', 'true');
  // Ensure hidden even if GSAP left inline styles behind
  els.headlineText.style.opacity = '';
  els.headlineText.style.transform = '';
  els.headlineText.style.filter = '';
}

function showYear2027Instant() {
  state.yearIs2027 = true;
  els.yearChangingDigit.textContent = '7';
  els.yearChangingDigit.style.opacity = '1';
  els.yearDisplay.classList.add('is-celebrating');
}

function showYear2026() {
  state.yearIs2027 = false;
  els.yearChangingDigit.textContent = '6';
  els.yearChangingDigit.style.opacity = '1';
  els.yearDisplay.classList.remove('is-celebrating');
}

function applyPost2027StaticUI() {
  revealHeadline('HAPPY NEW YEAR!');
  setText(els.subheadlineText, 'A NEW BEGINNING');
  setCountdownLabel('COUNTDOWN TO TOMORROW');
  setMessage('Chúc bạn một năm mới bình an, hạnh phúc, thành công và tràn đầy những điều tuyệt vời.');
  setText(els.bottomText, 'A NEW BEGINNING');
  showYear2027Instant();
  document.body.classList.add('celebrating');
}

function applyPre2027UI() {
  hideHeadline();
  setText(els.headlineText, 'HAPPY NEW YEAR');
  setText(els.subheadlineText, 'A NEW BEGINNING');
  setCountdownLabel('COUNTDOWN TO 2027');
  setMessage('Chúc bạn một năm mới bình an, hạnh phúc, thành công và tràn đầy những điều tuyệt vời.');
  setText(els.bottomText, 'A NEW BEGINNING');
  showYear2026();
  document.body.classList.remove('celebrating');
}

/* ---------------- Cursor ---------------- */
function initCursor() {
  if (!els.cursor || !finePointer() || state.reducedMotion) return;
  let x = window.innerWidth / 2, y = window.innerHeight / 2;
  let tx = x, ty = y, raf = null, visible = false;

  const render = () => {
    raf = null;
    x += (tx - x) * 0.22;
    y += (ty - y) * 0.22;
    els.cursor.style.transform = `translate(${x}px, ${y}px)`;
    if (Math.abs(tx - x) > 0.1 || Math.abs(ty - y) > 0.1) raf = requestAnimationFrame(render);
  };
  const onMove = (e) => {
    tx = e.clientX; ty = e.clientY;
    if (!visible) { visible = true; els.cursor.classList.add('is-visible'); }
    if (!raf) raf = requestAnimationFrame(render);
  };
  window.addEventListener('pointermove', onMove, { passive: true });
  window.addEventListener('pointerleave', () => { els.cursor.classList.remove('is-visible'); visible = false; });
  window.addEventListener('pointerenter', () => { els.cursor.classList.add('is-visible'); visible = true; });
  window.addEventListener('pointerdown', () => els.cursor.classList.add('is-down'));
  window.addEventListener('pointerup', () => els.cursor.classList.remove('is-down'));

  const hoverSelector = 'button, a, input, .datetime-pill, .brand';
  document.addEventListener('mouseover', (e) => { if (e.target.closest(hoverSelector)) els.cursor.classList.add('is-hover'); });
  document.addEventListener('mouseout', (e) => {
    if (e.target.closest(hoverSelector)) {
      const rel = e.relatedTarget;
      if (!rel || !rel.closest || !rel.closest(hoverSelector)) els.cursor.classList.remove('is-hover');
    }
  });
}

/* ---------------- Parallax ---------------- */
function initParallax() {
  if (state.reducedMotion || !finePointer()) return;
  const bg = document.querySelector('.bg-layer--image');
  const stage = document.querySelector('.stage');
  let tx = 0, ty = 0, cx = 0, cy = 0, raf = null;
  const onMove = (e) => {
    tx = (e.clientX / window.innerWidth - 0.5);
    ty = (e.clientY / window.innerHeight - 0.5);
    if (!raf) raf = requestAnimationFrame(tick);
  };
  const tick = () => {
    raf = null;
    cx += (tx - cx) * 0.05;
    cy += (ty - cy) * 0.05;
    if (bg) bg.style.transform = `scale(1.06) translate(${cx * -10}px, ${cy * -8}px)`;
    if (stage) stage.style.transform = `translate(${cx * 6}px, ${cy * 4}px)`;
    if (Math.abs(tx - cx) > 0.001 || Math.abs(ty - cy) > 0.001) raf = requestAnimationFrame(tick);
  };
  window.addEventListener('pointermove', onMove, { passive: true });
}

/* ---------------- Main ---------------- */
async function main() {
  cacheEls();
  state.reducedMotion = prefersReducedMotion();
  const lowPower = isLowPower();
  state.lowPower = lowPower;
  document.body.classList.toggle('low-power', lowPower);
  document.body.classList.toggle('reduce-motion', state.reducedMotion);
  // 3D always ON (per request) unless WebGL unavailable
  state.threeEnabled = true;

  // Initial clock
  updateClock();
  setInterval(updateClock, 250);

  // Audio
  const audio = new AudioManager();
  audio.setVolume(0.55);


  // Fireworks
  const fireworks = new Fireworks({
    canvas: els.fireworksCanvas,
    onExplode: (power) => {
      if (audio.sfxEnabled && audio.ctx && audio.ctx.state === 'running') {
        audio.playFirework(power);
      }
    }
  });
  fireworks.init();
  fireworks.setQuality(lowPower ? 'low' : (state.reducedMotion ? 'low' : 'medium'));
  fireworks.intensity = lowPower ? 0.2 : 0.28;
  // Do not start auto fireworks until countdown reaches zero.

  // Ambient + confetti
  const ambient = new AmbientParticles({
    canvas: els.ambientCanvas,
    reducedMotion: state.reducedMotion,
  });
  ambient.init();
  // Ambient loop runs only when 3D is OFF and motion is allowed.
  ambient.stop();
  ambient.clear();

  // Three.js (always on by default; fallback to 2D if unavailable)
  let three = null;
  const getThree = () => three;
  async function initThree() {
    if (three || !els.threeRoot) return;
    try {
      const { ThreeScene } = await import('./three-scene.js');
      three = new ThreeScene({ container: els.threeRoot, reducedMotion: state.reducedMotion });
      const ok = await three.init();
      if (ok) {
        three.start();
      } else {
        three = null;
        if (els.threeRoot) els.threeRoot.classList.add('is-hidden');
        state.threeEnabled = false;
      }
    } catch (err) {
      console.warn('[ThreeScene] fallback to 2D:', err);
      three = null;
      if (els.threeRoot) els.threeRoot.classList.add('is-hidden');
      state.threeEnabled = false;
    }
  }
  function disposeThree() {
    if (three) { three.dispose(); three = null; }
  }

  // Year transition
  const yearTransition = new YearTransition({
    canvas: els.yearMorphCanvas,
    yearDisplay: els.yearDisplay,
    changingDigit: els.yearChangingDigit,
  });

  // Determine initial state based on real time
  const now = Date.now();
  const past2027 = isPastNewYear2027(now);
  if (past2027) {
    applyPost2027StaticUI();
    // Gentle celebratory ambience on arrival (post-new-year state)
    fireworks.auto = true;
    fireworks.start();
    fireworks.intensity = lowPower ? 0.35 : 0.45;
    setTimeout(() => {
      fireworks.celebrate(lowPower ? 2200 : 3200);
      ambient.burstConfetti(lowPower ? 50 : 80);
    }, 900);
  } else {
    applyPre2027UI();
    fireworks.auto = false;
    fireworks.intensity = 0;
  }

  // Countdown engine
  const countdown = new CountdownEngine({
    onTick: (p) => {
      // During year transition we freeze countdown display (phase 1 requirement)
      if (state.transitionRunning) return;

      const prevSeconds = els.cdSeconds ? els.cdSeconds.textContent : null;
      const nextSeconds = pad2(p.seconds);

      setCountdownValue(els.cdDays, pad2(p.days));
      setCountdownValue(els.cdHours, pad2(p.hours));
      setCountdownValue(els.cdMinutes, pad2(p.minutes));
      setCountdownValue(els.cdSeconds, nextSeconds);
      setCountdownTarget(`Mục tiêu: ${p.targetLabel}`);

      // Tick sound each countdown second (only when user enabled sound)
      if (state.soundEnabled && !document.hidden && prevSeconds !== nextSeconds) {
        const isFinalTen = p.mode === 'to2027' && p.days === 0 && p.hours === 0 && p.minutes === 0 && p.seconds <= 10 && p.seconds > 0;
        const isZeroMoment = p.totalMs === 0;
        if (!isZeroMoment) audio.playTick(isFinalTen ? 0.9 : 0.45);
      }

      if (p.mode === 'to2027') {
        // keep label/message consistent pre-2027
        // (no-op if already set)
      } else {
        // post-2027 tomorrow mode
        // Ensure year stays 2027 always
        if (!state.yearIs2027) showYear2027Instant();
        if (els.headlineText && els.headlineText.classList.contains('headline__text--hidden')) {
          revealHeadline('HAPPY NEW YEAR!');
        }
        setCountdownLabel('COUNTDOWN TO TOMORROW');
      }
    },
    onNewYear2027: async () => {
      if (state.newYearCelebrated || state.transitionRunning || state.yearIs2027) return;
      state.newYearCelebrated = true;
      await runYearTransitionSequence({ audio, fireworks, ambient, countdown, yearTransition });
    },
    onNewDay: (info) => {
      // Daily celebration after 2027, but do NOT rerun year transition
      if (state.transitionRunning) return;
      // guard (engine already guards per dayKey)
      if (state.lastDayCelebrationKey === info.dayKey) return;
      state.lastDayCelebrationKey = info.dayKey;

      // keep 2027
      if (!state.yearIs2027) showYear2027Instant();
      setCountdownLabel('COUNTDOWN TO TOMORROW');
      revealHeadline('HAPPY NEW DAY!');
      setMessage(`Chào ngày mới ${info.dayLabel}! Chúc bạn một ngày tràn đầy năng lượng và may mắn.`);

      fireworks.auto = true;
      fireworks.start();
      fireworks.intensity = state.lowPower ? 0.7 : 0.9;
      fireworks.celebrate(state.lowPower ? 2800 : 3800);
      ambient.burstConfetti(state.lowPower ? 40 : 70);
      if (audio.ctx && audio.ctx.state === 'running') audio.playCelebration();

      // Restore headline after a while
      setTimeout(() => {
        revealHeadline('HAPPY NEW YEAR!');
        setMessage('Chúc bạn một năm mới bình an, hạnh phúc, thành công và tràn đầy những điều tuyệt vời.');
        fireworks.intensity = state.lowPower ? 0.18 : 0.28;
      }, 7000);
    }
  });

  // Start countdown immediately (do not wait for 3D init)
  countdown.start();
  window.__ny2027ModuleReady = true;

  // UI handlers (also unlocks tick audio on first interaction)
  wireUI({ audio });

  // 3D always ON (user request)
  state.threeEnabled = true;
  if (els.threeRoot) els.threeRoot.classList.remove('is-hidden');
  ambient.stop();
  ambient.clear();
  try {
    await initThree();
  } catch (e) {
    console.warn('[3D] init failed', e);
  }
  const t0 = getThree();
  if (!t0) {
    // WebGL unavailable fallback
    state.threeEnabled = false;
    if (els.threeRoot) els.threeRoot.classList.add('is-hidden');
    if (!state.lowPower && !state.reducedMotion) ambient.start();
  }

  // Cursor + parallax (skip on low-power/reduced-motion for smoothness)
  if (!lowPower && !state.reducedMotion) {
    initCursor();
    initParallax();
  }

  // Visibility sync + pause heavy loops when hidden
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      fireworks.stop();
      ambient.stop();
    } else {
      if (fireworks.auto) fireworks.start();
      if (!state.lowPower && !state.reducedMotion && !state.threeEnabled) ambient.start();
      else { ambient.stop(); ambient.clear(); }
      updateClock();
      countdown.sync(); // re-check time when tab becomes visible (prevents "stuck" feeling)
    }
  });

  // Reduced motion live update
  if (window.matchMedia) {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = async (e) => {
      state.reducedMotion = !!e.matches;
      document.body.classList.toggle('reduce-motion', state.reducedMotion);
      ambient.setReducedMotion(state.reducedMotion);

      const t = getThree();
      if (t) {
        t.setReducedMotion(state.reducedMotion);
      } else {
        state.threeEnabled = true;
        await initThree();
      }
      if (state.threeEnabled) {
        ambient.stop();
        ambient.clear();
      } else if (!state.reducedMotion && !state.lowPower && !document.hidden) {
        ambient.start();
      }
    };
    if (mq.addEventListener) mq.addEventListener('change', onChange);
    else if (mq.addListener) mq.addListener(onChange);
  }

  // Entrance animation (GSAP)
  playEntrance();

  // Expose for debugging (non-intrusive)
  window.__NY2027__ = { state, countdown, fireworks, ambient, getThree: () => three, audio, yearTransition };
}

async function runYearTransitionSequence({ audio, fireworks, ambient, countdown, yearTransition }) {
  if (state.transitionRunning || state.yearIs2027) return;
  state.transitionRunning = true;

  // PHASE 1 – COUNTDOWN FINISH
  setCountdownLabel("IT'S TIME!");
  hideHeadline();
  // freeze countdown display at zeros
  setCountdownValue(els.cdDays, '00');
  setCountdownValue(els.cdHours, '00');
  setCountdownValue(els.cdMinutes, '00');
  setCountdownValue(els.cdSeconds, '00');

  // Dim background briefly + build anticipation
  document.body.classList.add('transitioning');
  await gsapPhase1();

  // PHASE 2 – YEAR TRANSFORMATION (2026 -> 2027)
  // Play transition sound (only if user already enabled audio context by interacting)
  if (audio.ctx && audio.ctx.state === 'running') audio.playTransition();

  // Start fireworks only after countdown reaches zero
  fireworks.auto = true;
  fireworks.start();
  fireworks.intensity = state.lowPower ? 0.55 : 0.7;

  // Slight camera zoom effect on stage
  const stageEl = document.querySelector('.stage');
  if (!state.reducedMotion && stageEl && window.gsap) {
    window.gsap.fromTo(stageEl, { scale: 1 }, { scale: 1.015, duration: 1.0, ease: 'power2.out', yoyo: true, repeat: 1 });
  }

  // The actual morph animation (6 dissolves into particles -> forms 7)
  await yearTransition.morphTo7({
    onMidpoint: () => {
      // golden burst / fireworks at midpoint
      fireworks.celebrate(state.lowPower ? 1800 : 2400);
      ambient.burstConfetti(state.lowPower ? 35 : 60);
      if (audio.ctx && audio.ctx.state === 'running') audio.playCelebration();
      // flash glow
      pulseBackground();
    },
    onComplete: () => {
      // no-op; handled below
    }
  });

  // PHASE 3 – NEW YEAR CELEBRATION
  state.yearIs2027 = true;
  document.body.classList.remove('transitioning');
  document.body.classList.add('celebrating');
  els.yearDisplay.classList.add('is-celebrating');

  revealHeadline('HAPPY NEW YEAR!');
  setText(els.subheadlineText, 'A NEW BEGINNING');
  setCountdownLabel('COUNTDOWN TO TOMORROW');
  setMessage('Chúc Mừng Năm Mới! Chúc bạn một năm mới bình an, hạnh phúc, thành công và tràn đầy những điều tuyệt vời.');
  setText(els.bottomText, 'A NEW BEGINNING');

  // Big celebration (lighter for smoothness)
  fireworks.intensity = state.lowPower ? 0.8 : 1;
  fireworks.celebrate(state.lowPower ? 2600 : 3600);
  ambient.burstConfetti(state.lowPower ? 50 : 90);
  setTimeout(() => { fireworks.celebrate(state.lowPower ? 1800 : 2600); ambient.burstConfetti(state.lowPower ? 30 : 60); }, 2200);
  setTimeout(() => { fireworks.intensity = state.lowPower ? 0.22 : 0.35; }, 8000);

  // Reveal texts
  celebrateTextReveal();

  // Switch countdown to tomorrow mode
  countdown.setModeToTomorrow();
  countdown.sync();

  state.transitionRunning = false;
}

function gsapPhase1() {
  return new Promise((resolve) => {
    if (state.reducedMotion || !window.gsap) {
      // brief pause
      setTimeout(resolve, 700);
      return;
    }
    const overlay = document.querySelector('.bg-layer--overlay');
    const glow = document.querySelector('.stage__glow--a');
    const tl = window.gsap.timeline({ onComplete: resolve });
    tl.to(overlay, { opacity: 0.95, duration: 0.6, ease: 'power2.inOut' }, 0);
    tl.to(glow, { opacity: 1, scale: 1.2, duration: 0.8, ease: 'power2.out' }, 0);
    tl.to(overlay, { opacity: 1, duration: 0.6, ease: 'power2.out' }, 0.9);
    tl.to(glow, { opacity: 0.9, scale: 1, duration: 0.6, ease: 'power2.out' }, 0.9);
    // ensure we return to normal overlay look
    tl.set(overlay, { clearProps: 'opacity' });
  });
}

function pulseBackground() {
  if (state.reducedMotion || !window.gsap) return;
  const aura = document.querySelector('.year-stage__aura');
  if (!aura) return;
  window.gsap.fromTo(aura,
    { scale: 1, opacity: 0.7 },
    { scale: 1.35, opacity: 1, duration: 0.5, ease: 'power2.out', yoyo: true, repeat: 1 }
  );
}

function celebrateTextReveal() {
  if (state.reducedMotion || !window.gsap) return;
  const targets = ['#headline-text', '#subheadline-text', '#message-text', '#bottom-text'];
  targets.forEach((sel) => {
    const el = document.querySelector(sel);
    if (!el) return;
    window.gsap.fromTo(el,
      { opacity: 0, y: 18, filter: 'blur(6px)' },
      { opacity: 1, y: 0, filter: 'blur(0px)', duration: 0.9, ease: 'power3.out', stagger: 0.1 }
    );
  });
}

function playEntrance() {
  // Set visible defaults first (in case GSAP missing)
  const items = [
    '#eyebrow', '#headline', '#year-stage', '#subheadline', '.countdown', '#message', '.actions', '.bottombar'
  ];
  if (state.reducedMotion || !window.gsap) {
    items.forEach((s) => { const el = document.querySelector(s); if (el) { el.style.opacity = 1; el.style.transform = 'none'; } });
    return;
  }
  const tl = window.gsap.timeline({ defaults: { ease: 'power3.out' } });
  tl.fromTo('#eyebrow', { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.8 }, 0.2);
  // Only animate headline container if headline text is actually revealed (post-2027 state)
  if (els.headlineText && !els.headlineText.classList.contains('headline__text--hidden')) {
    tl.fromTo('#headline', { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.9 }, 0.35);
  } else {
    const h = document.querySelector('#headline');
    if (h) { h.style.opacity = '1'; h.style.transform = 'none'; }
  }
  tl.fromTo('#year-stage', { opacity: 0, y: 30, scale: 0.94 }, { opacity: 1, y: 0, scale: 1, duration: 1.1, ease: 'power2.out' }, 0.5);
  tl.fromTo('#subheadline', { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.8 }, 0.9);
  tl.fromTo('.countdown', { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.9 }, 1.05);
  tl.fromTo('#message', { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 0.8 }, 1.3);
  tl.fromTo('.actions', { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.7 }, 1.5);
  tl.fromTo('.bottombar', { opacity: 0 }, { opacity: 1, duration: 0.8 }, 1.7);
}

function wireUI({ audio }) {
  // Enable tick sound on first user interaction (no visible toggle button)
  const unlockAudio = async () => {
    if (state.soundEnabled) return;
    try {
      await audio.ensure();
      audio.setMuted(false);
      audio.setVolume(0.55);
      state.soundEnabled = true;
      audio.playTick(0.35);
    } catch (_) {
      // ignore audio unlock failures
    }
  };
  window.addEventListener('pointerdown', unlockAudio, { passive: true });
  window.addEventListener('keydown', unlockAudio);
}
/* ---------------- Boot ---------------- */
function boot() {
  main().catch((err) => {
    console.error('[NewYear2027] Init error:', err);
    // Fallback: keep static page usable
    try {
      const now = Date.now();
      const t = document.getElementById('current-time');
      const d = document.getElementById('current-date');
      if (t) t.textContent = formatVnTime(now);
      if (d) d.textContent = formatVnDate(now);
    } catch (_) {}
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}

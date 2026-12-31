/**
 * Countdown Engine (Asia/Ho_Chi_Minh, UTC+7)
 * - Real-time using Date.now()
 * - Pre-2027 mode: countdown to 2027-01-01 00:00:00 +07:00
 * - Post-2027 mode: countdown to next 00:00:00 +07:00 (tomorrow)
 * - Never shows negative values
 * - Fires callbacks once per target event
 */

export const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

// Absolute UTC ms for 2027-01-01 00:00:00 in Vietnam (UTC+7)
// = 2026-12-31 17:00:00 UTC
export const NEW_YEAR_2027_UTC_MS = Date.UTC(2027, 0, 1, 0, 0, 0) - VN_OFFSET_MS;

export function getVnParts(nowMs = Date.now()) {
  const vn = new Date(nowMs + VN_OFFSET_MS);
  return {
    year: vn.getUTCFullYear(),
    month: vn.getUTCMonth(), // 0-11
    day: vn.getUTCDate(),
    hour: vn.getUTCHours(),
    minute: vn.getUTCMinutes(),
    second: vn.getUTCSeconds(),
    weekday: vn.getUTCDay(),
  };
}

export function pad2(n) {
  return String(n).padStart(2, '0');
}

export function formatVnDate(nowMs = Date.now()) {
  const p = getVnParts(nowMs);
  const weekdays = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
  return `${weekdays[p.weekday]}, ${pad2(p.day)}/${pad2(p.month + 1)}/${p.year}`;
}

export function formatVnTime(nowMs = Date.now()) {
  const p = getVnParts(nowMs);
  return `${pad2(p.hour)}:${pad2(p.minute)}:${pad2(p.second)}`;
}

export function formatVnDateTime(nowMs = Date.now()) {
  const p = getVnParts(nowMs);
  return `${pad2(p.day)}/${pad2(p.month + 1)}/${p.year} ${pad2(p.hour)}:${pad2(p.minute)}:${pad2(p.second)}`;
}

export function getNextMidnightUtcMs(nowMs = Date.now()) {
  const p = getVnParts(nowMs);
  const todayMidnightUtc = Date.UTC(p.year, p.month, p.day, 0, 0, 0) - VN_OFFSET_MS;
  let next = todayMidnightUtc + 24 * 60 * 60 * 1000;
  if (next <= nowMs) next += 24 * 60 * 60 * 1000;
  return next;
}

export function formatTargetLabel(targetUtcMs) {
  const vn = new Date(targetUtcMs + VN_OFFSET_MS);
  const dd = pad2(vn.getUTCDate());
  const mm = pad2(vn.getUTCMonth() + 1);
  const yyyy = vn.getUTCFullYear();
  const hh = pad2(vn.getUTCHours());
  const mi = pad2(vn.getUTCMinutes());
  const ss = pad2(vn.getUTCSeconds());
  return `${dd}/${mm}/${yyyy} ${hh}:${mi}:${ss} (GMT+7)`;
}

export function diffToParts(diffMs) {
  const total = Math.max(0, diffMs);
  const sec = Math.floor(total / 1000);
  return {
    days: Math.floor(sec / 86400),
    hours: Math.floor((sec % 86400) / 3600),
    minutes: Math.floor((sec % 3600) / 60),
    seconds: sec % 60,
    totalMs: total,
  };
}

export function isPastNewYear2027(nowMs = Date.now()) {
  return nowMs >= NEW_YEAR_2027_UTC_MS;
}

export class CountdownEngine {
  /**
   * @param {Object} opts
   * @param {(payload: object) => void} opts.onTick
   * @param {(payload: object) => void} opts.onNewYear2027  // fires when 2027 moment hits
   * @param {(payload: object) => void} opts.onNewDay       // fires on post-2027 midnight
   */
  constructor(opts = {}) {
    this.onTick = typeof opts.onTick === 'function' ? opts.onTick : () => {};
    this.onNewYear2027 = typeof opts.onNewYear2027 === 'function' ? opts.onNewYear2027 : () => {};
    this.onNewDay = typeof opts.onNewDay === 'function' ? opts.onNewDay : () => {};

    this.timerId = null;
    this.running = false;
    this.lastSecond = null;

    // Mode: 'to2027' | 'toTomorrow'
    this.mode = 'to2027';
    this.targetUtcMs = NEW_YEAR_2027_UTC_MS;

    // Guards
    this._firedNewYear2027 = false;
    this._firedDayKeys = new Set();
  }

  /**
   * Determine initial mode based on current time.
   */
  init() {
    const now = Date.now();
    if (isPastNewYear2027(now)) {
      this.mode = 'toTomorrow';
      this.targetUtcMs = getNextMidnightUtcMs(now);
      this._firedNewYear2027 = true; // never replay
    } else {
      this.mode = 'to2027';
      this.targetUtcMs = NEW_YEAR_2027_UTC_MS;
      this._firedNewYear2027 = false;
    }
  }

  start() {
    if (this.running) return;
    this.init();
    this.running = true;
    this._tick(true);
    this.timerId = window.setInterval(() => this._tick(false), 250);
  }

  stop() {
    this.running = false;
    if (this.timerId) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  sync() {
    this.lastSecond = null;
    this._tick(true);
  }

  setModeToTomorrow() {
    this.mode = 'toTomorrow';
    this.targetUtcMs = getNextMidnightUtcMs(Date.now());
    this.lastSecond = null;
  }

  _tick(force) {
    const nowMs = Date.now();
    const sec = Math.floor(nowMs / 1000);
    if (!force && sec === this.lastSecond) return;
    this.lastSecond = sec;

    if (this.mode === 'to2027') {
      this._tickTo2027(nowMs);
    } else {
      this._tickToTomorrow(nowMs);
    }
  }

  _tickTo2027(nowMs) {
    const diff = NEW_YEAR_2027_UTC_MS - nowMs;
    const parts = diffToParts(diff);

    const basePayload = {
      mode: 'to2027',
      ...parts,
      targetUtcMs: NEW_YEAR_2027_UTC_MS,
      targetLabel: formatTargetLabel(NEW_YEAR_2027_UTC_MS),
      nowMs,
      vnDate: formatVnDate(nowMs),
      vnTime: formatVnTime(nowMs),
    };

    if (diff <= 0 && !this._firedNewYear2027) {
      this._firedNewYear2027 = true;
      // Emit zero state
      this.onTick({ ...basePayload, days: 0, hours: 0, minutes: 0, seconds: 0, totalMs: 0 });
      this.onNewYear2027({ ...basePayload, nowMs });
      return;
    }

    // If somehow already past (e.g. system clock jump) and fired, switch
    if (diff <= 0 && this._firedNewYear2027) {
      this.setModeToTomorrow();
      this._tickToTomorrow(nowMs);
      return;
    }

    this.onTick(basePayload);
  }

  _tickToTomorrow(nowMs) {
    // Recompute target each tick to self-correct across day boundaries
    this.targetUtcMs = getNextMidnightUtcMs(nowMs);
    const diff = this.targetUtcMs - nowMs;
    const parts = diffToParts(diff);
    const p = getVnParts(nowMs);
    const dayKey = `${p.year}-${pad2(p.month + 1)}-${pad2(p.day)}`;
    const secondsSinceMidnight = p.hour * 3600 + p.minute * 60 + p.second;

    const basePayload = {
      mode: 'toTomorrow',
      ...parts,
      targetUtcMs: this.targetUtcMs,
      targetLabel: formatTargetLabel(this.targetUtcMs),
      nowMs,
      vnDate: formatVnDate(nowMs),
      vnTime: formatVnTime(nowMs),
      dayKey,
    };

    // New day moment (first 1-2 seconds of the day) — fire once per day
    if (secondsSinceMidnight <= 1 && !this._firedDayKeys.has(dayKey)) {
      this._firedDayKeys.add(dayKey);
      // Keep set bounded
      if (this._firedDayKeys.size > 10) {
        const first = this._firedDayKeys.values().next().value;
        this._firedDayKeys.delete(first);
      }
      // Show the new day's countdown (which will be ~24h)
      this.onTick(basePayload);
      this.onNewDay({
        ...basePayload,
        dayLabel: `${pad2(p.day)}/${pad2(p.month + 1)}/${p.year}`,
      });
      return;
    }

    this.onTick(basePayload);
  }
}

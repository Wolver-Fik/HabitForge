import { I18N } from './i18n.js';
import {
  loadState, saveState, clearAll, exportJSON, parseBackup,
  defaultState, PALETTE, PARTS, FRICTION_REASONS,
  hasStartedFresh, markStartedFresh, clearStartedFresh
} from './storage.js';
import { buildDemoState, localizeDemoHabits, DEMO_VERSION } from './demo.js';

const $ = (id) => document.getElementById(id);
const t = (key, vars) => I18N.t(key, vars);
const esc = (value) => String(value).replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));
const pad = (n) => String(n).padStart(2, '0');
const keyOf = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const parseKey = (k) => { const p = k.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); };
const addDays = (d, n) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() + n); return x; };
const wd = (d) => (d.getDay() + 6) % 7;
const today = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); };
const todayKey = () => keyOf(today());
const startOfWeek = (d) => addDays(d, -wd(d));
const cap = (s) => s ? s.charAt(0).toLocaleUpperCase() + s.slice(1) : s;
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const colorIndex = (hex) => { const i = PALETTE.indexOf(String(hex || '').toLowerCase()); return i < 0 ? 1 : i; };
const CHK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const MINUS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>';
const PLUS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>';

let S = defaultState();
const UI = {
  tab: 'today', view: todayKey(), part: 'all', hrange: 'year', mode: 'week',
  reportMode: 'month', filter: 'all', sel: null, editId: null, noteOpen: new Set(),
  tplCat: 'all', tplOpen: false, tplPage: 0,
  quick: false, calId: null, calMonth: {}, calSel: {}
};
let F = freshForm();
let toastTimer = null;
let noteTimer = null;
let reminderFired = '';
let lastFocus = null;
let R = null;                 /* guided routine session */
let Q = null;                 /* friction / relapse dialog target */
let flashId = null;

const TEMPLATE_CATS = ['all', 'mine', 'health', 'mind', 'productivity', 'body', 'disconnect'];
const ALL_WEEK = [0, 1, 2, 3, 4, 5, 6];
/* First option of the habit dropdown changes with the selected type. */
const HABIT_PLACEHOLDERS = {
  check: 'habits.selectCheck', count: 'habits.selectCount', avoid: 'habits.selectAvoid'
};
/* Contracted catalog: 2x3 on desktop, 2x2 on mobile. No horizontal scrolling. */
let tplSeenSize = 0;
function tplPageSize() {
  return window.matchMedia && window.matchMedia('(max-width: 699px)').matches ? 4 : 6;
}
/* One-click catalog: type, target, unit, frequency, weekdays, weekly quota, time of day. */
const TEMPLATES = [
  { id: 'water', cat: 'health', icon: '💧', color: PALETTE[4], type: 'count', target: 8, rescueGoal: 3, unit: '', unitKey: 'habits.unitWater', freq: 'daily', days: ALL_WEEK, times: 3, part: 'morning' },
  { id: 'sleep', cat: 'health', icon: '🌙', color: PALETTE[5], type: 'check', target: 1, unit: '', freq: 'daily', days: ALL_WEEK, times: 3, part: 'evening' },
  { id: 'produce', cat: 'health', icon: '🍎', color: PALETTE[2], type: 'check', target: 1, unit: '', freq: 'daily', days: ALL_WEEK, times: 3, part: 'afternoon' },
  { id: 'vitamins', cat: 'health', icon: '💊', color: PALETTE[6], type: 'check', target: 1, unit: '', freq: 'daily', days: ALL_WEEK, times: 3, part: 'morning' },
  { id: 'noSugar', cat: 'health', icon: '🚫', color: PALETTE[0], type: 'avoid', target: 1, unit: '', freq: 'daily', days: ALL_WEEK, times: 3, part: 'anytime' },
  { id: 'stretch', cat: 'body', icon: '🤸', color: PALETTE[2], type: 'check', target: 1, unit: '', freq: 'daily', days: ALL_WEEK, times: 3, part: 'morning' },
  { id: 'steps', cat: 'body', icon: '🚶', color: PALETTE[1], type: 'count', target: 8000, unit: '', freq: 'daily', days: ALL_WEEK, times: 3, part: 'afternoon' },
  { id: 'workout', cat: 'body', icon: '🏋️', color: PALETTE[0], type: 'check', target: 1, unit: '', freq: 'specific', days: [0, 2, 4], times: 3, part: 'afternoon' },
  { id: 'posture', cat: 'body', icon: '🪑', color: PALETTE[3], type: 'check', target: 1, unit: '', freq: 'daily', days: ALL_WEEK, times: 3, part: 'anytime' },
  { id: 'read', cat: 'mind', icon: '📖', color: PALETTE[3], type: 'count', target: 20, rescueGoal: 5, unit: '', freq: 'daily', days: ALL_WEEK, times: 3, part: 'evening' },
  { id: 'meditate', cat: 'mind', icon: '🧘', color: PALETTE[6], type: 'check', target: 1, unit: '', freq: 'daily', days: ALL_WEEK, times: 3, part: 'morning' },
  { id: 'diary', cat: 'mind', icon: '✍️', color: PALETTE[5], type: 'check', target: 1, unit: '', freq: 'daily', days: ALL_WEEK, times: 3, part: 'evening' },
  { id: 'language', cat: 'mind', icon: '🌍', color: PALETTE[5], type: 'count', target: 15, unit: '', freq: 'daily', days: ALL_WEEK, times: 3, part: 'evening' },
  { id: 'plan', cat: 'productivity', icon: '🗓️', color: PALETTE[1], type: 'check', target: 1, unit: '', freq: 'daily', days: ALL_WEEK, times: 3, part: 'morning' },
  { id: 'focus', cat: 'productivity', icon: '🎯', color: PALETTE[4], type: 'count', target: 45, unit: '', freq: 'daily', days: ALL_WEEK, times: 3, part: 'afternoon' },
  { id: 'tidy', cat: 'productivity', icon: '🧹', color: PALETTE[2], type: 'check', target: 1, unit: '', freq: 'specific', days: [4], times: 3, part: 'afternoon' },
  { id: 'finances', cat: 'productivity', icon: '💳', color: PALETTE[6], type: 'check', target: 1, unit: '', freq: 'specific', days: [0], times: 3, part: 'evening' },
  { id: 'digitalDetox', cat: 'disconnect', icon: '🌙', color: PALETTE[6], type: 'avoid', target: 1, unit: '', freq: 'daily', days: ALL_WEEK, times: 3, part: 'evening' },
  { id: 'noSocial', cat: 'disconnect', icon: '📵', color: PALETTE[0], type: 'avoid', target: 1, unit: '', freq: 'daily', days: ALL_WEEK, times: 3, part: 'anytime' },
  { id: 'noScreens', cat: 'disconnect', icon: '📴', color: PALETTE[7], type: 'avoid', target: 1, unit: '', freq: 'daily', days: ALL_WEEK, times: 3, part: 'evening' },
  { id: 'noSmoke', cat: 'health', icon: '🚭', color: PALETTE[0], type: 'avoid', target: 1, unit: '', freq: 'daily', days: ALL_WEEK, times: 3, part: 'anytime' },
  { id: 'noJunkFood', cat: 'health', icon: '🥗', color: PALETTE[2], type: 'avoid', target: 1, unit: '', freq: 'daily', days: ALL_WEEK, times: 3, part: 'afternoon' },
  { id: 'noImpulseBuy', cat: 'productivity', icon: '🛒', color: PALETTE[6], type: 'avoid', target: 1, unit: '', freq: 'daily', days: ALL_WEEK, times: 3, part: 'anytime' }
];

/* Shown as a one-tap bar as soon as "Avoid / Limit" is selected in the form. */
const AVOID_TEMPLATE_IDS = ['noSugar', 'noSocial', 'noSmoke', 'noJunkFood', 'noScreens', 'noImpulseBuy'];

const FORGE_LEVELS = [
  { key: 'spark', at: 3 }, { key: 'bronze', at: 14 }, { key: 'iron', at: 30 },
  { key: 'steel', at: 60 }, { key: 'forged', at: 100 }
];

/* One SVG definition per rank: unique shape, gradient and glow. Shared by Hoy + Progreso. */
let emblemSeq = 0;
const FORGE_EMBLEMS = {
  spark: {
    stops: ['#ff6a00', '#ffd25e'],
    glow: 0.5,
    shape: (g) => '<path d="M16 2.5c1.2 4.8-3.7 6.6-3.7 10.7 0 1.8.9 3 2 3.8-3.7-1-5.8-4-5.8-7.2-2 2.6-2.4 6.7-.6 10 1.9 3.4 5.2 5.4 8.1 5.4s6.2-2 8.1-5.4c1.8-3.3 1.4-7.4-.6-10-.2 3.2-2.3 6.2-5.8 7.2 1.1-.8 2-2 2-3.8 0-4.1-4.9-5.9-3.7-10.7z" fill="url(#' + g + ')" stroke="#ffb02e" stroke-width="1.3"/>' +
      '<path d="M16 15.5c1.3 2.2.3 3.5-1 4.8-1.1-1.4-1.4-2.8 1-4.8z" fill="#fff6c2"/>'
  },
  bronze: {
    stops: ['#a94920', '#ffb066'],
    glow: 0.42,
    shape: (g) => '<path d="M16 2 27 6.2V15c0 6.9-4.7 11.8-11 15-6.3-3.2-11-8.1-11-15V6.2z" fill="url(#' + g + ')" stroke="#ffd09a" stroke-width="1.7"/>' +
      '<path d="M16 8.5c2.2 3.4-1.6 4.8-1.6 8 1.7-1.1 2.7-2.9 2.8-4.3 3.4 4.3 3.3 8.4.9 11.3-1 1.2-2.1 1.8-2.1 1.8s-1.1-.6-2.1-1.8c-2.4-2.9-2.5-7 .9-11.3.1 1.4 1.1 3.2 2.8 4.3 0-3.2-3.8-4.6-1.6-8z" fill="#ffe0b3" opacity=".98"/>'
  },
  iron: {
    stops: ['#4f6074', '#aeb9c7'],
    glow: 0.34,
    shape: (g) => '<path d="M6 9.2h20l2.8 4.2-2.4 2.3v5.1H5.6v-5.1L3.2 13.4z" fill="url(#' + g + ')" stroke="#d7dde5" stroke-width="1.6" stroke-linejoin="round"/>' +
      '<path d="M9.5 20.8h13v2.4h-13zM11 13.2h10" fill="none" stroke="#eef2f7" stroke-width="1.7" stroke-linecap="round"/>' +
      '<path d="M7.2 11.1h17.6" stroke="#7f8ea2" stroke-width="1.2" stroke-linecap="round" opacity=".9"/>'
  },
  steel: {
    stops: ['#53e8ff', '#f7ffff'],
    glow: 0.72,
    shape: (g) => '<path d="M16 2.4 20 6.2v14.2L16 29l-4-8.6V6.2z" fill="url(#' + g + ')" stroke="#ffffff" stroke-width="1.8" stroke-linejoin="round"/>' +
      '<path d="M16 5.2v20.2M12.7 8.2 16 5.2l3.3 3" fill="none" stroke="#d9ffff" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<path d="M11.2 20.8h9.6L16 27.5z" fill="#b8fbff" opacity=".95"/>' +
      '<path d="M13.6 10.2 16 7.8l2.4 2.4-2.4 7.4z" fill="#ffffff" opacity=".75"/>'
  },
  forged: {
    stops: ['#ff9718', '#fff0a0'],
    glow: 0.65,
    shape: (g) => '<path d="M5.5 12.5 9.5 5l6.5 5.6L22.5 5l4 7.5V25h-21z" fill="url(#' + g + ')" stroke="#fff1b0" stroke-width="1.9"/>' +
      '<path d="M16 12.5c3.2 4.2-2.4 5.5-2.4 9.2 0 1.1.9 2 2.4 2s2.4-.9 2.4-2c0-3.7-5.6-5-2.4-9.2z" fill="#fff9d0"/>' +
      '<circle cx="9.8" cy="16" r="1.3" fill="#fff2a8"/><circle cx="22.2" cy="16" r="1.3" fill="#ffc04d"/>' +
      '<path d="M16 20.8c1.2 2 .2 3.2-1 4.4-1.1-1.2-1.2-2.5 1-4.4z" fill="#ff7a18" opacity=".85"/>'
  }
};
function forgeEmblem(key) {
  const spec = FORGE_EMBLEMS[key];
  if (!spec) return '';
  const uid = 'hfe' + (++emblemSeq).toString(36);
  const defs = '<defs><linearGradient id="' + uid + '" x1="0" y1="0" x2="1" y2="1">' +
    '<stop offset="0%" stop-color="' + spec.stops[0] + '"/><stop offset="100%" stop-color="' + spec.stops[1] + '"/>' +
    '</linearGradient><filter id="' + uid + 'g" x="-40%" y="-40%" width="180%" height="180%">' +
    '<feGaussianBlur stdDeviation="2.1"/></filter></defs>';
  const art = spec.shape(uid);
  return '<svg class="forge-emblem" data-level="' + key + '" viewBox="0 0 32 32" aria-hidden="true" focusable="false">' +
    defs + '<g filter="url(#' + uid + 'g)" opacity="' + spec.glow + '">' + art + '</g>' + art + '</svg>';
}
const REASON_KEYS = {
  tired: 'friction.reason.tired', time: 'friction.reason.time', forgot: 'friction.reason.forgot',
  unexpected: 'friction.reason.unexpected', stress: 'friction.reason.stress', note: 'friction.reason.note'
};

/* Saved preference wins; otherwise keep the offline-detected locale for this visit. */
function syncLocalePreference() {
  if (I18N.hasSavedLocale()) {
    S.locale = I18N.locale;
    return;
  }
  S.locale = I18N.detectedLocale;
  I18N.setLocale(S.locale, { persist: false });
}

/* ---------- Demo mode ---------- */
function isPristine(state) {
  return !!state && !state.habits.length && !(state.templates || []).length &&
    !Object.keys(state.logs).length && !Object.keys(state.notes).length &&
    !Object.keys(state.restDays).length && !Object.keys(state.shieldDays).length &&
    !Object.keys(state.frictions || {}).length && !Object.keys(state.relapses || {}).length &&
    !state.shields && !Object.keys(state.shieldMilestones).length;
}
function demoPreferences() {
  return {
    locale: S.locale || I18N.locale,
    accent: S.accent,
    reminderOn: S.reminderOn,
    reminderTime: S.reminderTime
  };
}
function resetUiAfterDataChange() {
  UI.filter = 'all'; UI.sel = null; UI.editId = null; UI.noteOpen.clear();
  UI.view = todayKey(); UI.part = 'all'; UI.tplCat = 'all'; UI.tplOpen = false; UI.tplPage = 0;
  $('bk').value = '';
  resetForm();
}
function renderDemoBanner() {
  $('demo-banner').hidden = !S.isDemo;
}
async function startFresh(messageKey) {
  await clearAll();
  markStartedFresh();
  S = defaultState();
  syncLocalePreference();
  saveState(S);
  resetUiAfterDataChange();
  renderAll();
  toast(t(messageKey));
}
function loadDemoData() {
  S = buildDemoState(demoPreferences());
  clearStartedFresh();
  saveState(S);
  resetUiAfterDataChange();
  renderAll();
  toast(t('demo.loaded'));
}

function newHabitId() {
  return 'h' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}
function freshForm() {
  return {
    color: PALETTE[1], icon: '', type: 'check', target: 1, rescueGoal: 0, unit: '',
    freq: 'daily', days: [0, 1, 2, 3, 4], times: 3, part: 'morning',
    habitSelect: '', template: '', customName: ''
  };
}

function longDate(d) {
  return cap(I18N.date(d, { weekday: 'long', day: 'numeric', month: 'long' }));
}
function shortDate(d) {
  return cap(I18N.date(d, { weekday: 'short', day: 'numeric', month: 'short' }));
}
function fullDate(d) {
  return cap(I18N.date(d, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }));
}
function monthLabel(d) {
  return I18N.months.short[d.getMonth()];
}
function toast(message) {
  const el = $('toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
}
function findHabit(id) {
  return S.habits.find((h) => h.id === id);
}
function partLabel(part) {
  const map = { morning: 'common.morning', afternoon: 'common.afternoon', evening: 'common.evening', anytime: 'common.anytime' };
  return t(map[part] || 'common.anytime');
}
function required(h) {
  return h.type === 'count' ? Math.max(1, h.target || 1) : 1;
}
function valueOf(h, k) {
  const day = S.logs[k];
  return day && day[h.id] ? Number(day[h.id]) || 0 : 0;
}
function hasRelapse(h, k) {
  return !!(S.relapses[k] && S.relapses[k][h.id]);
}
function setRelapse(h, k, on) {
  if (on) {
    if (!S.relapses[k]) S.relapses[k] = {};
    S.relapses[k][h.id] = true;
  } else if (S.relapses[k]) {
    delete S.relapses[k][h.id];
    if (!Object.keys(S.relapses[k]).length) delete S.relapses[k];
  }
}
function isProtected(k) {
  return !!(S.restDays[k] || S.shieldDays[k]);
}
/* Schedule without the weekly quota, so quota checks never recurse. */
function scheduledOn(h, k) {
  if (k < h.created) return false;
  if (isProtected(k)) return false;
  if (h.status !== 'active' && k >= h.statusAt) return false;
  if (h.freq === 'specific') return h.days.indexOf(wd(parseKey(k))) >= 0;
  return true;
}
function isMetCore(h, k) {
  if (h.type === 'avoid') return !hasRelapse(h, k);
  return valueOf(h, k) >= required(h);
}
function isMet(h, k) {
  return scheduledOn(h, k) && isMetCore(h, k);
}
/* A rescue is a deliberately partial counter day: enough to keep the chain alive. */
function rescueGoal(h) {
  if (!h || h.type !== 'count') return 0;
  const goal = Math.round(Number(h.rescueGoal) || 0);
  const full = required(h);
  return goal > 0 && goal < full ? goal : 0;
}
function isRescue(h, k) {
  const goal = rescueGoal(h);
  return !!goal && scheduledOn(h, k) && valueOf(h, k) >= goal && !isMetCore(h, k);
}
function rescuedOn(k) {
  return S.habits.reduce((n, h) => n + (isRescue(h, k) ? 1 : 0), 0);
}
function setValue(h, k, value) {
  if (h.type === 'avoid') return;
  const n = Math.round(Number(value) || 0);
  if (n <= 0) {
    if (S.logs[k]) {
      delete S.logs[k][h.id];
      if (!Object.keys(S.logs[k]).length) delete S.logs[k];
    }
    return;
  }
  if (!S.logs[k]) S.logs[k] = {};
  S.logs[k][h.id] = clamp(n, 0, 9999);
}
function metInWeek(h, k) {
  let count = 0;
  const end = parseKey(k);
  for (let d = startOfWeek(end); keyOf(d) <= k; d = addDays(d, 1)) {
    const day = keyOf(d);
    if (scheduledOn(h, day) && isMetCore(h, day)) count++;
  }
  return count;
}
function dueOn(h, k) {
  if (!scheduledOn(h, k)) return false;
  return h.freq !== 'times' || metInWeek(h, k) < h.times;
}
function dayStat(k, habitId) {
  let scheduled = 0;
  let done = 0;
  S.habits.forEach((h) => {
    if (habitId && h.id !== habitId) return;
    if (!dueOn(h, k)) return;
    scheduled++;
    if (isMet(h, k)) done++;
  });
  return { scheduled, done };
}
function rangeStat(from, to, habitId) {
  let end = to > todayKey() ? todayKey() : to;
  let scheduled = 0;
  let done = 0;
  for (let d = parseKey(from), k = keyOf(d); k <= end; d = addDays(d, 1), k = keyOf(d)) {
    const r = dayStat(k, habitId);
    scheduled += r.scheduled;
    done += r.done;
  }
  return { scheduled, done, p: scheduled ? done / scheduled : null };
}
function earliestKey() {
  return S.habits.reduce((min, h) => (!min || h.created < min ? h.created : min), null);
}
function overallStreak() {
  const start = earliestKey();
  if (!start) return { current: 0, best: 0, full: 0 };
  let run = 0, best = 0, full = 0;
  for (let d = parseKey(start), k = keyOf(d); k <= todayKey(); d = addDays(d, 1), k = keyOf(d)) {
    const r = dayStat(k);
    if (!r.scheduled) continue;
    if (r.done === r.scheduled) {
      run++; full++;
      if (run > best) best = run;
    } else if (r.done + rescuedOn(k) === r.scheduled) {
      /* Every pending habit cleared its minimum rescue: the chain simply holds. */
    } else if (k !== todayKey()) {
      run = 0;
    }
  }
  return { current: run, best, full };
}
function habitStreak(h) {
  let run = 0, best = 0, total = 0;
  for (let d = parseKey(h.created), k = keyOf(d); k <= todayKey(); d = addDays(d, 1), k = keyOf(d)) {
    /* For avoid/limit habits today is still in progress, so it is not a clean day yet. */
    if (h.type === 'avoid' && k === todayKey()) continue;
    if (!dueOn(h, k)) continue;
    if (isMet(h, k)) {
      run++; total++;
      if (run > best) best = run;
    } else if (isRescue(h, k)) {
      /* Minimum goal reached: keep the run and the forge rank, spend no shield. */
    } else if (k !== todayKey()) {
      run = 0;
    }
  }
  return { current: run, best, total };
}

/* Forge progression follows the active streak only; a broken streak resets the rank. */
function forgeLevel(currentStreak) {
  let idx = -1;
  FORGE_LEVELS.forEach((level, i) => { if (currentStreak >= level.at) idx = i; });
  const current = idx >= 0 ? FORGE_LEVELS[idx] : null;
  const next = FORGE_LEVELS[idx + 1] || null;
  const floor = current ? current.at : 0;
  const ceiling = next ? next.at : 100;
  return {
    key: current ? current.key : '',
    label: current ? t('forge.' + current.key) : '',
    next,
    need: next ? Math.max(0, next.at - currentStreak) : 0,
    progress: next ? clamp((currentStreak - floor) / Math.max(1, ceiling - floor), 0, 1) : 1
  };
}
function forgeBadge(h, st) {
  const stats = st || habitStreak(h);
  const level = forgeLevel(stats.current);
  if (!level.key) return '';
  const label = t('forge.badgeDays', { name: level.label, count: stats.current });
  const title = esc(t('forge.level') + ': ' + label);
  return '<span class="forge-badge" data-level="' + level.key + '" title="' + title + '">' +
    forgeEmblem(level.key) + '<span>' + esc(label) + '</span></span>';
}
function forgeTrack(h, st) {
  const stats = st || habitStreak(h);
  const level = forgeLevel(stats.current);
  if (!level.next) return '<div class="forge-track"><small>' + esc(t('forge.max')) + '</small></div>';
  return '<div class="forge-track">' + meter(Math.round(level.progress * 100), 100, 'thin') +
    '<small>' + esc(t('forge.next', { name: t('forge.' + level.next.key), need: level.need })) + '</small></div>';
}
function frictionEntries() {
  const entries = [];
  Object.keys(S.frictions).forEach((k) => {
    Object.keys(S.frictions[k]).forEach((id) => {
      const h = findHabit(id);
      if (h) entries.push({ k, h, entry: S.frictions[k][id] });
    });
  });
  return entries;
}
function frictionStats() {
  const entries = frictionEntries();
  const reasons = {}, parts = {}, weekdays = {};
  entries.forEach((e) => {
    reasons[e.entry.reason] = (reasons[e.entry.reason] || 0) + 1;
    parts[e.h.part] = (parts[e.h.part] || 0) + 1;
    const day = wd(parseKey(e.k));
    weekdays[day] = (weekdays[day] || 0) + 1;
  });
  const top = (table) => Object.keys(table).sort((a, b) => table[b] - table[a])[0] || null;
  const reason = top(reasons);
  const part = top(parts);
  const day = top(weekdays);
  return { total: entries.length, reason, reasonCount: reason ? reasons[reason] : 0, part, day };
}

/* ---------- Offline insights: real patterns from local logs only ---------- */
function insightDays(days, skipProtected) {
  const out = [];
  const tk = todayKey();
  for (let i = days - 1; i >= 0; i--) {
    const d = addDays(today(), -i);
    const k = keyOf(d);
    if (k > tk) continue;
    if (skipProtected && isProtected(k)) continue;
    const state = {};
    S.habits.forEach((h) => {
      state[h.id] = dueOn(h, k) ? (isMet(h, k) ? 1 : 0) : null;
    });
    out.push({ k, d, state });
  }
  return out;
}
function insightCorrelation() {
  const label = t('insights.itemCorrelation');
  if (S.habits.length < 2) return { label, text: t('insights.correlationNone') };
  const days = insightDays(90, true);
  let best = null;
  S.habits.forEach((driver) => {
    S.habits.forEach((target) => {
      if (driver.id === target.id) return;
      let yesN = 0, yesDone = 0, noN = 0, noDone = 0;
      days.forEach((day) => {
        const a = day.state[driver.id];
        const b = day.state[target.id];
        if (a === null || b === null) return;
        if (a) { yesN++; yesDone += b; } else { noN++; noDone += b; }
      });
      if (yesN < 4 || noN < 4) return;
      const lift = Math.round((yesDone / yesN - noDone / noN) * 100);
      if (lift < 5) return;
      if (!best || lift > best.lift) best = { driver, target, lift };
    });
  });
  if (!best) return { label, text: t('insights.correlationNone') };
  return {
    label,
    text: t('insights.correlation', {
      driver: esc(best.driver.name), target: esc(best.target.name),
      percent: (best.lift > 0 ? '+' : '') + best.lift
    })
  };
}
function insightRhythm() {
  const label = t('insights.itemRhythm');
  const wdSched = [0, 0, 0, 0, 0, 0, 0];
  const wdDone = [0, 0, 0, 0, 0, 0, 0];
  const partSched = {}, partDone = {};
  insightDays(84, true).forEach((day) => {
    const dayIndex = wd(day.d);
    S.habits.forEach((h) => {
      const ok = day.state[h.id];
      if (ok === null) return;
      wdSched[dayIndex]++; wdDone[dayIndex] += ok;
      const part = h.part || 'anytime';
      partSched[part] = (partSched[part] || 0) + 1;
      partDone[part] = (partDone[part] || 0) + ok;
    });
  });
  const days = wdSched.map((n, i) => ({ i, n, p: n >= 5 ? wdDone[i] / n : null }))
    .filter((row) => row.p !== null).sort((a, b) => b.p - a.p);
  const parts = Object.keys(partSched).map((part) => ({ part, n: partSched[part], p: partDone[part] / partSched[part] }))
    .filter((row) => row.n >= 5).sort((a, b) => b.p - a.p);
  const bestDay = days[0] || null;
  const bestPart = parts[0] || null;
  if (!bestDay && !bestPart) return { label, text: t('insights.rhythmNone') };
  if (!bestPart) return {
    label, text: t('insights.rhythmDay', {
      day: esc(I18N.weekdays.long[bestDay.i]), dayPercent: Math.round(bestDay.p * 100)
    })
  };
  if (!bestDay) return {
    label, text: t('insights.rhythmPart', {
      part: esc(partLabel(bestPart.part)), partPercent: Math.round(bestPart.p * 100)
    })
  };
  return {
    label,
    text: t('insights.rhythm', {
      day: esc(I18N.weekdays.long[bestDay.i]), dayPercent: Math.round(bestDay.p * 100),
      part: esc(partLabel(bestPart.part)), partPercent: Math.round(bestPart.p * 100)
    })
  };
}
function insightSaves() {
  const label = t('insights.itemSaves');
  const from = keyOf(addDays(today(), -29));
  const to = todayKey();
  let shields = 0, rescues = 0;
  Object.keys(S.shieldDays).forEach((k) => { if (k >= from && k <= to) shields++; });
  Object.keys(S.logs).forEach((k) => {
    if (k < from || k > to) return;
    S.habits.forEach((h) => { if (isRescue(h, k)) rescues++; });
  });
  const count = shields + rescues;
  if (!count) return { label, text: t('insights.savesNone') };
  return {
    label,
    text: t(count === 1 ? 'insights.savesOne' : 'insights.savesMany', { count, shields, rescues })
  };
}
function renderInsights() {
  const items = [insightCorrelation(), insightRhythm(), insightSaves()];
  $('ibody').innerHTML = '<ol class="insight-list">' + items.map((item, i) =>
    '<li class="insight-item"><span class="insight-num" aria-hidden="true">' + pad(i + 1) + '</span>' +
    '<div class="insight-copy"><strong>' + esc(item.label) + '</strong><p>' + item.text + '</p></div></li>'
  ).join('') + '</ol>';
}

function ring(percent, size) {
  const stroke = 9;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const mid = size / 2;
  let svg = '<svg viewBox="0 0 ' + size + ' ' + size + '" aria-hidden="true">' +
    '<circle cx="' + mid + '" cy="' + mid + '" r="' + r + '" fill="none" stroke="var(--line-strong)" stroke-width="' + stroke + '"/>' +
    '<circle cx="' + mid + '" cy="' + mid + '" r="' + r + '" fill="none" stroke="var(--accent)" stroke-width="' + stroke +
    '" stroke-linecap="round" stroke-dasharray="' + c.toFixed(2) + '" stroke-dashoffset="' + (c * (1 - percent)).toFixed(2) +
    '" transform="rotate(-90 ' + mid + ' ' + mid + ')"/></svg>';
  return svg;
}
function meter(value, max, extraClass) {
  return '<progress class="meter ' + (extraClass || '') + '" value="' + clamp(value, 0, max) + '" max="' + max + '"></progress>';
}
function percentText(p) {
  return p == null ? '–' : Math.round(p * 100) + '%';
}

/* ---------- Quick view (Solo hoy) ---------- */
function hasQuickParam() {
  try { return new URLSearchParams(location.search).get('view') === 'today'; } catch (_) { return false; }
}
function quickButtonText() {
  return t(UI.quick ? 'header.fullView' : 'header.quickView');
}
function updateQuickButton() {
  const btn = $('quickToggle');
  if (!btn) return;
  const label = quickButtonText();
  const text = btn.querySelector('[data-i18n]');
  if (text) text.textContent = label;
  btn.setAttribute('aria-label', label);
  btn.setAttribute('data-tip', label);
  btn.title = label;
  btn.setAttribute('aria-pressed', String(UI.quick));
}
function syncQuickUrl() {
  try {
    const url = new URL(location.href);
    if (UI.quick) url.searchParams.set('view', 'today');
    else url.searchParams.delete('view');
    history.replaceState(history.state, '', url.pathname + url.search + url.hash);
  } catch (_) { /* file:// and restricted histories stay offline-friendly */ }
}
function applyRouteSections() {
  ['today', 'progress', 'habits'].forEach((name) => { $('p-' + name).hidden = name !== UI.tab; });
  document.querySelectorAll('.tab').forEach((tab) => {
    if (tab.getAttribute('data-t') === UI.tab) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
  });
}
function setQuickMode(on) {
  UI.quick = !!on;
  document.documentElement.classList.toggle('quick-mode', UI.quick);
  if (UI.quick) { UI.tab = 'today'; UI.view = todayKey(); }
  syncQuickUrl();
  applyRouteSections();
  updateQuickButton();
  renderToday();
  hideTip();
  window.scrollTo(0, 0);
}

/* ---------- Today ---------- */
function celebrate() {
  const card = document.querySelector('.summary');
  if (!card) return;
  card.classList.remove('celebrate');
  void card.offsetWidth;
  card.classList.add('celebrate');
  setTimeout(() => card.classList.remove('celebrate'), 1200);
  toast(t('today.celebration'));
}
function awardShield() {
  const ov = overallStreak();
  if (ov.current >= 14 && ov.current % 14 === 0 && !S.shieldMilestones[todayKey()]) {
    S.shieldMilestones[todayKey()] = true;
    S.shields = Math.min(99, S.shields + 1);
    toast(t('today.shieldEarned'));
    return true;
  }
  return false;
}
function completionRate(k) {
  const r = dayStat(k);
  return r.scheduled ? r.done / r.scheduled : 0;
}
function setHabitDone(h, k, done) {
  if (h.type === 'avoid') { setRelapse(h, k, !done); return; }
  setValue(h, k, done ? required(h) : 0);
}
function toggleHabit(id) {
  const h = findHabit(id);
  if (!h) return;
  const k = UI.view;
  if (h.type === 'avoid') { openRelapseDialog(h, k); return; }
  const before = completionRate(k);
  setHabitDone(h, k, !isMet(h, k));
  const after = completionRate(k);
  awardShield();
  saveState(S);
  renderToday();
  const btn = document.querySelector('[data-a="toggle"][data-id="' + id + '"]');
  if (btn) {
    btn.classList.add('burst');
    setTimeout(() => btn.classList.remove('burst'), 500);
  }
  if (before < 1 && after >= 1) celebrate();
}
function adjustHabit(id, delta) {
  const h = findHabit(id);
  if (!h || h.type !== 'count') return;
  const k = UI.view;
  const before = completionRate(k);
  setValue(h, k, valueOf(h, k) + delta);
  const after = completionRate(k);
  awardShield();
  saveState(S);
  renderToday();
  if (before < 1 && after >= 1) celebrate();
}
function habitCard(h, k) {
  const val = valueOf(h, k);
  const met = isMet(h, k);
  const goal = rescueGoal(h);
  const rescue = isRescue(h, k);
  const st = habitStreak(h);
  const avoid = h.type === 'avoid';
  const weekly = h.freq === 'times' ? t('today.timesThisWeek', { count: metInWeek(h, k) }) : '';
  const note = (S.notes[k] || {})[h.id] || '';
  const noteOpen = UI.noteOpen.has(h.id) || !!note;
  const metBits = [partLabel(h.part)];
  if (avoid) {
    metBits.push(t('today.cleanDays', { count: st.current }));
    metBits.push(t('today.bestClean', { count: st.best }));
  } else if (st.current) {
    metBits.push(t('today.streak', { count: st.current }));
  }
  if (weekly) metBits.push(weekly);
  const checkAction = avoid ? (met ? 'relapseAsk' : 'avoidClean') : 'toggle';
  const checkLabel = avoid
    ? (met ? t('today.relapse') : t('routine.avoidClean'))
    : t(met ? 'today.markUndone' : 'today.markDone');
  const hasFriction = !!(S.frictions[k] && S.frictions[k][h.id]);
  const forge = forgeLevel(st.current);
  const rescueTag = rescue ? '<span class="rescue-tag">✦ ' + esc(t('today.rescueMet')) + '</span>' : '';
  let out = '<article class="habit-card' + (flashId === h.id ? ' habit-flag' : '') + (forge.key === 'forged' ? ' forged-card' : '') + (rescue ? ' is-rescue' : '') + '" data-color="' + colorIndex(h.color) + '">' +
    '<div class="habit-top"><div class="habit-id">' +
    '<span class="habit-icon" aria-hidden="true">' + (h.icon ? esc(h.icon) : '✦') + '</span>' +
    '<div class="habit-text"><span class="forge-line"><strong>' + esc(h.name) + '</strong>' + forgeBadge(h, st) + rescueTag + '</span>' +
    '<small>' + esc(metBits.join(' · ')) + '</small></div></div>' +
    '<button class="check" type="button" data-a="' + checkAction + '" data-id="' + h.id + '" aria-pressed="' + met + '" aria-label="' + esc(checkLabel + ': ' + h.name) + '">' + CHK + '</button></div>';

  if (h.type === 'count') {
    const rescueBtn = goal && !met
      ? '<button class="link" type="button" data-a="rescue" data-id="' + h.id + '">' + esc(t('today.rescueSet', { count: goal })) + '</button>'
      : '';
    out += '<div class="habit-meter">' + meter(val, required(h), 'thin') +
      '<div class="count-row"><div class="count-line"><span class="count-value">' + val + ' / ' + required(h) + (h.unit ? ' ' + esc(h.unit) : '') + '</span>' + rescueBtn + '</div>' +
      '<div class="count-buttons">' +
      '<button class="ib" type="button" data-a="dec" data-id="' + h.id + '" aria-label="' + esc(t('today.decrement') + ': ' + h.name) + '">' + MINUS + '</button>' +
      '<button class="ib" type="button" data-a="inc" data-id="' + h.id + '" aria-label="' + esc(t('today.increment') + ': ' + h.name) + '">' + PLUS + '</button>' +
      '</div></div></div>';
  }

  out += '<div class="habit-foot"><div class="habit-actions-inline">' +
    '<button class="link" type="button" data-a="noteToggle" data-id="' + h.id + '">' +
    esc(t(note ? 'today.editNote' : 'today.addNote')) + '</button>' +
    (avoid ? '<button class="link" type="button" data-a="relapseAsk" data-id="' + h.id + '" data-k="' + k + '">' +
      esc(t('today.relapse')) + '</button>' : '') +
    (!met ? '<button class="link" type="button" data-a="friction" data-id="' + h.id + '" data-k="' + k + '">' +
      esc(t('today.frictionButton') + (hasFriction ? ' ✓' : '')) + '</button>' : '') +
    '</div><span class="saved-hint">' + esc(t('today.noteSaved')) + '</span></div>';
  if (noteOpen) {
    out += '<div class="note-editor"><label class="help" for="note-' + h.id + '">' + esc(t('today.notePlaceholder')) + '</label>' +
      '<textarea id="note-' + h.id + '" data-a="habitNote" data-id="' + h.id + '" data-k="' + k + '" maxlength="2000">' + esc(note) + '</textarea></div>';
  }
  return out + '</article>';
}
function quickHabitRow(h, k) {
  const met = isMet(h, k);
  const goal = rescueGoal(h);
  const rescue = isRescue(h, k);
  const val = valueOf(h, k);
  const avoid = h.type === 'avoid';
  const checkAction = avoid ? (met ? 'relapseAsk' : 'avoidClean') : 'toggle';
  const checkLabel = avoid
    ? (met ? t('today.relapse') : t('routine.avoidClean'))
    : t(met ? 'today.markUndone' : 'today.markDone');
  let detail = partLabel(h.part);
  let controls = '';
  if (h.type === 'count') {
    detail = val + ' / ' + required(h) + (h.unit ? ' ' + h.unit : '');
    controls += '<button class="ib" type="button" data-a="dec" data-id="' + h.id + '" aria-label="' + esc(t('today.decrement') + ': ' + h.name) + '">' + MINUS + '</button>' +
      '<button class="ib" type="button" data-a="inc" data-id="' + h.id + '" aria-label="' + esc(t('today.increment') + ': ' + h.name) + '">' + PLUS + '</button>';
    if (goal && !met) controls += '<button class="link" type="button" data-a="rescue" data-id="' + h.id + '">' + esc(t('today.rescueSet', { count: goal })) + '</button>';
  }
  return '<div class="quick-row' + (rescue ? ' is-rescue' : '') + '" data-color="' + colorIndex(h.color) + '">' +
    '<span class="habit-icon" aria-hidden="true">' + (h.icon ? esc(h.icon) : '✦') + '</span>' +
    '<div class="quick-info"><strong>' + esc(h.name) + '</strong><small>' + esc(detail) + '</small>' +
    (rescue ? '<span class="rescue-tag">✦ ' + esc(t('today.rescueMet')) + '</span>' : '') + '</div>' +
    '<div class="quick-controls">' + controls +
    '<button class="check" type="button" data-a="' + checkAction + '" data-id="' + h.id + '" aria-pressed="' + met + '" aria-label="' + esc(checkLabel + ': ' + h.name) + '">' + CHK + '</button>' +
    '</div></div>';
}
function renderQuickToday() {
  const k = UI.view;
  const d = parseKey(k);
  const stat = dayStat(k);
  const p = stat.scheduled ? stat.done / stat.scheduled : 0;
  const scheduled = S.habits.filter((h) => dueOn(h, k));
  const rows = scheduled.length
    ? scheduled.map((h) => quickHabitRow(h, k)).join('')
    : '<p class="help">' + esc(t('quick.empty')) + '</p>';
  $('p-today').innerHTML = '<div class="quick-view stack">' +
    '<section class="card quick-head" aria-label="' + esc(t('quick.title')) + '">' +
    '<div class="quick-head-top"><div class="quick-head-copy"><strong>' + esc(longDate(d)) + '</strong>' +
    '<small>' + esc(t('quick.dayComplete', { percent: Math.round(p * 100) })) + ' · ' + stat.done + ' / ' + stat.scheduled + '</small></div>' +
    '<button class="btn small" type="button" data-a="quickExit">' + esc(t('header.fullView')) + '</button></div>' +
    meter(Math.round(p * 100), 100, 'thin') + '</section>' +
    '<section class="card quick-list">' + rows + '</section></div>';
}
function renderToday() {
  if (UI.quick) { renderQuickToday(); return; }
  const k = UI.view;
  const tk = todayKey();
  const d = parseKey(k);
  const isToday = k === tk;
  const stat = dayStat(k);
  const ov = overallStreak();
  const p = stat.scheduled ? stat.done / stat.scheduled : 0;
  let message;
  let cls = 'state';
  if (isProtected(k)) {
    message = t('today.restActive');
  } else if (!stat.scheduled) {
    message = t('today.emptyDay', { day: shortDate(d) });
  } else if (stat.done === stat.scheduled) {
    message = t(isToday ? 'today.complete' : 'today.completePast', { done: stat.done, total: stat.scheduled });
    cls += ' ok';
  } else {
    const remaining = stat.scheduled - stat.done;
    message = t(isToday ? 'today.remaining' : 'today.remainingPast', { count: remaining });
  }

  const weekStart = startOfWeek(d);
  let strip = '';
  for (let i = 0; i < 7; i++) {
    const x = addDays(weekStart, i);
    const xk = keyOf(x);
    const future = xk > tk;
    const r = future ? { scheduled: 0, done: 0 } : dayStat(xk);
    let mark;
    if (isProtected(xk)) mark = '<span class="wc full rest">' + CHK + '</span>';
    else if (!r.scheduled) mark = '<span class="wc nil">–</span>';
    else if (r.done === r.scheduled) mark = '<span class="wc full">' + CHK + '</span>';
    else mark = '<svg viewBox="0 0 28 28" aria-hidden="true"><circle cx="14" cy="14" r="11" fill="none" stroke="var(--line-strong)" stroke-width="3"/><circle cx="14" cy="14" r="11" fill="none" stroke="var(--accent)" stroke-width="3" stroke-linecap="round" stroke-dasharray="' + (2 * Math.PI * 11).toFixed(2) + '" stroke-dashoffset="' + (2 * Math.PI * 11 * (1 - r.done / r.scheduled)).toFixed(2) + '" transform="rotate(-90 14 14)"/></svg>';
    strip += '<button class="wd" type="button" data-a="day" data-k="' + xk + '" aria-pressed="' + (xk === k) + '"' + (future ? ' disabled' : '') +
      ' aria-label="' + esc(shortDate(x)) + '"><span class="wl">' + esc(I18N.weekdays.initial[i]) + '</span>' + mark + '<span class="wn">' + x.getDate() + '</span></button>';
  }

  const dayNote = (S.notes[k] || {})._day || '';
  const protectedDay = isProtected(k);
  let html = '<div class="today-grid"><section class="card summary" aria-label="' + esc(t('today.dailyProgress')) + '">' +
    '<div class="date-nav"><button class="ib" type="button" data-a="prev" aria-label="' + esc(t('today.previousDay')) + '">&#8249;</button>' +
    '<div class="date-title"><strong>' + esc(longDate(d)) + '</strong>' +
    (isToday ? '<span class="pill">' + esc(t('today.todayPill')) + '</span>' : '<button class="link" type="button" data-a="today">' + esc(t('today.backToToday')) + '</button>') +
    '</div><button class="ib" type="button" data-a="next" aria-label="' + esc(t('today.nextDay')) + '"' + (isToday ? ' disabled' : '') + '>&#8250;</button></div>' +
    '<div class="ring-row"><div class="ring">' + ring(p, 108) + '<div class="ring-label"><b>' + stat.done + '</b><span>' + esc(t('today.of')) + ' ' + stat.scheduled + '</span></div></div>' +
    '<div class="kpis"><div><b>' + ov.current + '</b><span>' + esc(t('today.currentStreak')) + '</span></div>' +
    '<div><b>' + ov.best + '</b><span>' + esc(t('progress.bestShort')) + '</span></div></div></div>' +
    meter(Math.round(p * 100), 100, 'day-progress') +
    '<p class="' + cls + '">' + esc(message) + '</p><div class="week-strip">' + strip + '</div>' +
    '<div class="protect-row">' +
    '<button class="btn" type="button" data-a="rest">' + esc(t(protectedDay && S.restDays[k] ? 'today.removeRest' : 'today.markRest')) + '</button>' +
    '<button class="btn" type="button" data-a="shield"' + (protectedDay || S.shields < 1 ? ' disabled' : '') + '>' +
    esc(t('today.useShield')) + ' <span class="shield-count">(' + S.shields + ')</span></button>' +
    '</div><div class="reflection"><label class="lab" for="daynote">' + esc(t('today.reflection')) + '</label>' +
    '<textarea id="daynote" data-a="dayNote" data-k="' + k + '" maxlength="2000" placeholder="' + esc(t('today.reflectionPlaceholder')) + '">' + esc(dayNote) + '</textarea>' +
    '<span class="saved-hint">' + esc(t('today.noteSaved')) + '</span></div></section>';

  html += '<div class="stack"><section class="card filter-bar"><div class="plabel"><strong>' + esc(t('today.filter')) + '</strong>' +
    '<span>' + stat.done + ' / ' + stat.scheduled + '</span></div><div class="seg" id="partsFilter" role="group">' +
    ['all'].concat(PARTS).map((part) => '<button type="button" data-a="partFilter" data-p="' + part + '" aria-pressed="' + (UI.part === part) + '">' +
      esc(t(part === 'all' ? 'common.all' : 'common.' + part)) + '</button>').join('') + '</div></section>';

  if (!S.habits.length) {
    html += '<section class="card empty"><p>' + esc(t('today.noHabits')) + '</p>' +
      '<a class="btn primary" href="#habits">' + esc(t('today.createFirst')) + '</a></section>';
  } else {
    const scheduled = S.habits.filter((h) => dueOn(h, k) && (UI.part === 'all' || h.part === UI.part));
    const resting = S.habits.filter((h) => !dueOn(h, k) && h.created <= k && h.status === 'active');
    if (scheduled.length) {
      PARTS.forEach((part) => {
        const items = scheduled.filter((h) => h.part === part);
        if (!items.length) return;
        const pending = items.filter((h) => !isMet(h, k));
        const canRoutine = k <= tk && !isProtected(k) && pending.length >= 2;
        html += '<section class="card"><div class="plabel"><strong>' + esc(partLabel(part)) + '</strong><span class="forge-line">' +
          '<span>' + (items.length - pending.length) + ' / ' + items.length + '</span>' +
          (canRoutine ? '<button class="btn small routine-btn" type="button" data-a="routineStart" data-p="' + part + '">' +
            esc(t('routine.start')) + '</button>' : '') +
          '</span></div><div class="stack">' + items.map((h) => habitCard(h, k)).join('') + '</div></section>';
      });
    } else {
      html += '<section class="card empty"><p>' + esc(t('today.noHabitsDay')) + '</p></section>';
    }
    if (resting.length && UI.part === 'all') {
      html += '<section class="card"><div class="plabel"><strong>' + esc(t('today.notScheduled')) + '</strong></div>' +
        '<div class="rest-chips">' + resting.map((h) => '<span>' + esc(h.icon ? h.icon + ' ' : '') + esc(h.name) + '</span>').join('') + '</div></section>';
    }
  }
  html += '</div></div>';
  $('p-today').innerHTML = html;
}

/* ---------- Progress ---------- */
function fillHabitFilter() {
  const select = $('hfilter');
  select.innerHTML = '<option value="all">' + esc(t('progress.allHabits')) + '</option>' +
    S.habits.map((h) => '<option value="' + h.id + '">' + esc(h.name) + '</option>').join('');
  if (UI.filter !== 'all' && !findHabit(UI.filter)) UI.filter = 'all';
  select.value = UI.filter;
  select.setAttribute('aria-label', t('progress.heatmapFilter'));
}
function renderHeat() {
  const weeks = UI.hrange === 'quarter' ? 13 : (window.innerWidth < 620 ? 27 : 53);
  const td = today();
  const tk = keyOf(td);
  const start = addDays(startOfWeek(td), -(weeks - 1) * 7);
  const habitId = UI.filter === 'all' ? null : UI.filter;
  let months = '<span></span>';
  for (let w = 0; w < weeks; w++) {
    let label = '';
    for (let r = 0; r < 7; r++) {
      const day = addDays(start, w * 7 + r);
      if (day.getDate() === 1) { label = monthLabel(day); break; }
    }
    if (!label && w === 0) label = monthLabel(start);
    months += '<span>' + esc(label) + '</span>';
  }
  let dayLabels = '';
  for (let r = 0; r < 7; r++) dayLabels += '<span>' + esc(I18N.weekdays.initial[r]) + '</span>';

  let cells = '';
  for (let w = 0; w < weeks; w++) {
    for (let r = 0; r < 7; r++) {
      const day = addDays(start, w * 7 + r);
      const k = keyOf(day);
      if (day > td) { cells += '<span class="hm-cell" data-l="f"></span>'; continue; }
      const stat = dayStat(k, habitId);
      const met = S.habits.filter((h) => (!habitId || h.id === habitId) && dueOn(h, k) && isMet(h, k)).map((h) => h.name);
      const tip = fullDate(day) + ' · ' + (met.length ? t('progress.doneList') + ': ' + met.join(', ') : t('progress.nothingMarked'));
      let level;
      if (isProtected(k)) level = 'r';
      else if (!stat.scheduled) level = 'n';
      else if (habitId) level = met.length ? 4 : 0;
      else {
        const q = stat.done / stat.scheduled;
        level = q === 0 ? 0 : q <= 1 / 3 ? 1 : q <= 2 / 3 ? 2 : q < 1 ? 3 : 4;
      }
      cells += '<button class="hm-cell' + (k === tk ? ' today' : '') + (k === UI.sel ? ' sel' : '') + '" type="button" data-l="' + level +
        '" data-a="hm" data-k="' + k + '" data-tip="' + esc(tip) + '" aria-label="' + esc(tip) + '"></button>';
    }
  }
  $('heat').innerHTML = '<div class="hm-wrap"><div class="hm-inner">' +
    '<div class="hm-months">' + months + '</div><div class="hm-body"><div class="hm-days">' + dayLabels + '</div>' +
    '<div class="hm-grid">' + cells + '</div></div></div></div>';
  const buttons = $('hrange').querySelectorAll('button');
  buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.getAttribute('data-r') === UI.hrange)));
  renderHeatDetail();
}
function renderHeatDetail() {
  const el = $('hdetail');
  if (!UI.sel) { el.innerHTML = '<span>' + esc(t('progress.tapDay')) + '</span>'; return; }
  const k = UI.sel;
  const habitId = UI.filter === 'all' ? null : UI.filter;
  const list = S.habits.filter((h) => (!habitId || h.id === habitId) && dueOn(h, k));
  const done = list.filter((h) => isMet(h, k)).map((h) => esc(h.name));
  const pendingHabits = list.filter((h) => !isMet(h, k));
  const pending = pendingHabits.map((h) => esc(h.name));
  let text = '<span><strong>' + esc(fullDate(parseKey(k))) + '</strong><br>';
  if (isProtected(k)) text += esc(t('today.restActive')) + '<br>';
  if (!list.length) text += esc(t('progress.noHabitsScheduled'));
  else {
    if (done.length) text += esc(t('progress.doneList')) + ': ' + done.join(', ') + ' ';
    else text += esc(t('progress.nothingMarked')) + ' ';
    if (pending.length) text += esc(t('progress.pendingList')) + ': ' + pending.join(', ');
  }
  if (pendingHabits.length && k <= todayKey()) {
    text += '<div class="habit-actions-inline">' + pendingHabits.map((h) =>
      '<button class="link" type="button" data-a="friction" data-id="' + h.id + '" data-k="' + k + '">' +
      esc(t('today.frictionButton') + ': ' + h.name) + '</button>').join('') + '</div>';
  }
  text += '</span><button class="link" type="button" data-a="goday">' + esc(t('progress.editDay')) + '</button>';
  el.innerHTML = text;
}
function compareRows(rows) {
  return '<div class="compare">' + rows.map((row) =>
    '<div class="compare-row' + (row.current ? ' current' : '') + '"><span class="cl">' + esc(row.label) + '</span>' +
    meter(row.p == null ? 0 : Math.round(row.p * 100), 100) +
    '<span class="cv">' + percentText(row.p) + '</span></div>').join('') + '</div>';
}
function renderCompliance() {
  const td = today();
  const rows = [];
  let bigP = null, stat = { scheduled: 0, done: 0 };
  if (UI.mode === 'week') {
    const ws = startOfWeek(td);
    for (let i = 7; i >= 0; i--) {
      const a = addDays(ws, -7 * i);
      const b = addDays(a, 6);
      const r = rangeStat(keyOf(a), keyOf(b));
      rows.push({ label: i === 0 ? t('progress.thisWeek') : monthLabel(a) + ' ' + a.getDate(), p: r.p, current: i === 0 });
    }
    stat = rangeStat(keyOf(rows.length ? addDays(ws, -49) : ws), keyOf(addDays(ws, 6)));
    bigP = rows[rows.length - 1].p;
  } else if (UI.mode === 'month') {
    for (let i = 5; i >= 0; i--) {
      const a = new Date(td.getFullYear(), td.getMonth() - i, 1);
      const b = new Date(a.getFullYear(), a.getMonth() + 1, 0);
      const r = rangeStat(keyOf(a), keyOf(b));
      rows.push({ label: I18N.months.short[a.getMonth()], p: r.p, current: i === 0 });
    }
    stat = rangeStat(keyOf(new Date(td.getFullYear(), td.getMonth() - 5, 1)), keyOf(td));
    bigP = rows[rows.length - 1].p;
  } else {
    const start = earliestKey();
    if (start) {
      const all = rangeStat(start, keyOf(td));
      bigP = all.p;
      stat = all;
      for (let i = 11; i >= 0; i--) {
        const a = new Date(td.getFullYear(), td.getMonth() - i, 1);
        const b = new Date(a.getFullYear(), a.getMonth() + 1, 0);
        rows.push({ label: I18N.months.short[a.getMonth()], p: rangeStat(keyOf(a), keyOf(b)).p, current: i === 0 });
      }
    }
  }
  const label = UI.mode === 'week' ? t('progress.thisWeek') : UI.mode === 'month' ? t('progress.thisMonth') : t('progress.allTime');
  const currentRow = rows[rows.length - 1];
  const previousRow = rows[rows.length - 2];
  const difference = currentRow && previousRow && currentRow.p != null && previousRow.p != null
    ? Math.round((currentRow.p - previousRow.p) * 100) : null;
  const delta = UI.mode !== 'all' && difference !== null
    ? '<span>' + esc(t('progress.delta', { value: (difference > 0 ? '+' : '') + difference }) + ' ' +
      t(UI.mode === 'week' ? 'progress.vsLastWeek' : 'progress.vsLastMonth')) + '</span>'
    : '';
  $('cbody').innerHTML = '<div class="big"><b>' + percentText(bigP) + '</b><span>' + esc(label + ' · ' +
    t('progress.habitsMet', { count: stat.done + ' / ' + stat.scheduled })) + '</span>' + delta + '</div>' + compareRows(rows);
  $('cmode').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.getAttribute('data-m') === UI.mode)));
}
function renderWeekday() {
  const td = today();
  const scheduled = [0, 0, 0, 0, 0, 0, 0];
  const done = [0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < 84; i++) {
    const d = addDays(td, -i);
    const r = dayStat(keyOf(d));
    scheduled[wd(d)] += r.scheduled;
    done[wd(d)] += r.done;
  }
  const rows = I18N.weekdays.short.map((label, i) => ({
    label, p: scheduled[i] ? done[i] / scheduled[i] : null, current: false
  }));
  const valid = rows.map((r, i) => ({ p: r.p, i })).filter((r) => r.p != null).sort((a, b) => b.p - a.p);
  let insight = '';
  if (valid.length > 1 && valid[0].p !== valid[valid.length - 1].p) {
    const best = valid[0], worst = valid[valid.length - 1];
    insight = '<p class="insight">' + esc(t('progress.bestDay', { day: I18N.weekdays.long[best.i] }) + ' · ' +
      I18N.weekdays.long[worst.i] + ' (' + Math.round(worst.p * 100) + '%)') + '</p>';
  }
  $('wdbody').innerHTML = compareRows(rows) + insight;
}
function habitMonthKey(id) {
  const d = today();
  return UI.calMonth[id] || (d.getFullYear() + '-' + pad(d.getMonth() + 1));
}
function shiftMonth(mk, delta) {
  const p = String(mk).split('-').map(Number);
  const d = new Date(p[0], (p[1] || 1) - 1 + delta, 1);
  return d.getFullYear() + '-' + pad(d.getMonth() + 1);
}
function habitDayStatus(h, k) {
  const tk = todayKey();
  if (k > tk) return 'future';
  if (S.restDays[k]) return 'rest';
  if (S.shieldDays[k]) return 'shield';
  if (k < h.created || (h.status !== 'active' && k >= h.statusAt) || !scheduledOn(h, k)) return 'empty';
  if (isMetCore(h, k)) return 'done';
  if (isRescue(h, k)) return 'rescue';
  if (h.type === 'avoid' && hasRelapse(h, k)) return 'fail';
  return k === tk ? 'pending' : 'fail';
}
function habitDayStatusText(h, k, status) {
  switch (status) {
    case 'done': return t('calendar.stateDone');
    case 'rescue': return t('calendar.stateRescue', { value: valueOf(h, k), target: required(h) });
    case 'shield': return t('calendar.stateShield');
    case 'rest': return t('calendar.stateRest');
    case 'fail': return t('calendar.stateFail');
    case 'pending': return t('calendar.statePending');
    case 'future': return t('calendar.stateFuture');
    default: return t('calendar.stateEmpty');
  }
}
function habitDayDetail(h, k) {
  const status = habitDayStatus(h, k);
  let text = '<strong>' + esc(fullDate(parseKey(k))) + '</strong> — ' + esc(habitDayStatusText(h, k, status));
  const friction = (S.frictions[k] || {})[h.id];
  if (friction) {
    text += '<br>' + esc(t('calendar.friction', {
      reason: t(REASON_KEYS[friction.reason] || 'friction.reason.note')
    }));
    if (friction.note) text += '<br>' + esc(t('calendar.note', { note: friction.note }));
  }
  const note = (S.notes[k] || {})[h.id];
  if (note) text += '<br>' + esc(t('calendar.note', { note }));
  return text;
}
function renderHabitCalendar(h) {
  const mk = habitMonthKey(h.id);
  const p = mk.split('-').map(Number);
  const year = p[0], month = p[1];
  const first = new Date(year, month - 1, 1);
  const total = new Date(year, month, 0).getDate();
  const label = I18N.date(first, { month: 'long', year: 'numeric' });
  const legend = [['done', 'calendar.legendDone'], ['rescue', 'calendar.legendRescue'],
    ['shield', 'calendar.legendShield'], ['rest', 'calendar.legendRest'], ['fail', 'calendar.legendFail']]
    .map((entry) => '<span><i data-s="' + entry[0] + '"></i>' + esc(t(entry[1])) + '</span>').join('');
  let cells = '';
  for (let i = 0; i < wd(first); i++) cells += '<span class="cal-blank" aria-hidden="true"></span>';
  for (let day = 1; day <= total; day++) {
    const d = new Date(year, month - 1, day);
    const k = keyOf(d);
    const status = habitDayStatus(h, k);
    const friction = (S.frictions[k] || {})[h.id];
    const sel = UI.calSel[h.id] === k;
    const aria = fullDate(d) + ' · ' + habitDayStatusText(h, k, status);
    cells += '<button class="cal-day" type="button" data-a="calDay" data-id="' + h.id + '" data-k="' + k +
      '" data-s="' + status + '"' + (friction ? ' data-friction="1"' : '') +
      (status === 'future' ? ' disabled' : '') + ' aria-pressed="' + sel + '" aria-label="' + esc(aria) + '">' +
      '<span>' + day + '</span></button>';
  }
  const selKey = UI.calSel[h.id];
  const detail = selKey && selKey.slice(0, 7) === mk
    ? habitDayDetail(h, selKey)
    : '<span class="help">' + esc(t('progress.tapDay')) + '</span>';
  return '<div class="habit-cal" data-color="' + colorIndex(h.color) + '">' +
    '<div class="cal-head"><button class="btn small" type="button" data-a="calPrev" data-id="' + h.id + '">' +
    '‹ ' + esc(t('calendar.prev')) + '</button><strong>' + esc(label) + '</strong>' +
    '<button class="btn small" type="button" data-a="calNext" data-id="' + h.id + '">' +
    esc(t('calendar.next')) + ' ›</button></div>' +
    '<div class="cal-weekdays">' + I18N.weekdays.initial.map((x) => '<span>' + esc(x) + '</span>').join('') + '</div>' +
    '<div class="cal-grid">' + cells + '</div>' +
    '<div class="cal-legend">' + legend + '</div>' +
    '<div class="cal-detail" aria-live="polite">' + detail + '</div></div>';
}
function renderPerHabit() {
  if (!S.habits.length) {
    $('pbody').innerHTML = '<p class="help">' + esc(t('progress.noHabitsProgress')) + '</p>';
    return;
  }
  const from = keyOf(addDays(today(), -29));
  const to = todayKey();
  $('pbody').innerHTML = S.habits.map((h) => {
    const st = habitStreak(h);
    const r = rangeStat(from, to, h.id);
    const open = UI.calId === h.id;
    const meta = [
      t('progress.currentShort') + ' ' + st.current,
      t('progress.bestShort') + ' ' + st.best,
      t('progress.totalDone', { count: st.total }),
      t('progress.consistency30', { value: r.p == null ? 0 : Math.round(r.p * 100) })
    ].join(' · ');
    return '<div class="habit-prow-group" data-color="' + colorIndex(h.color) + '">' +
      '<div class="prow' + (forgeLevel(st.current).key === 'forged' ? ' forged-card' : '') + '" role="button" tabindex="0"' +
      ' data-a="habitCal" data-id="' + h.id + '" aria-expanded="' + open + '"' +
      ' aria-label="' + esc(t('calendar.openHabit', { name: h.name })) + '"><span class="dot"></span>' +
      '<span class="pname"><span class="forge-line"><strong>' + esc(h.name) + '</strong>' + forgeBadge(h, st) + '</span><small>' + esc(meta) + '</small></span>' +
      '<span class="pp">' + percentText(r.p) + '</span>' + meter(r.p == null ? 0 : Math.round(r.p * 100), 100, 'thin') +
      forgeTrack(h, st) + '</div>' + (open ? renderHabitCalendar(h) : '') + '</div>';
  }).join('');
}
function renderFriction() {
  const stats = frictionStats();
  const el = $('frbody');
  if (!stats.total) {
    el.innerHTML = '<p class="help">' + esc(t('progress.frictionNone')) + '</p>';
    return;
  }
  const obstacle = t(REASON_KEYS[stats.reason] || 'friction.reason.note');
  const when = t('progress.frictionPattern', {
    part: stats.part ? partLabel(stats.part) : t('common.anytime'),
    day: stats.day == null ? t('common.unknown') : I18N.weekdays.long[stats.day]
  });
  const frequency = t('progress.frictionFrequencyValue', {
    count: stats.reasonCount,
    total: stats.total,
    percent: Math.round((stats.reasonCount / stats.total) * 100)
  });
  el.innerHTML = '<div class="friction-summary">' +
    '<div class="friction-stat"><span>' + esc(t('progress.frictionTop')) + '</span><b>' + esc(obstacle) + '</b></div>' +
    '<div class="friction-stat"><span>' + esc(t('progress.frictionWhen')) + '</span><b>' + esc(when) + '</b></div>' +
    '<div class="friction-stat"><span>' + esc(t('progress.frictionFrequency')) + '</span><b>' + esc(frequency) + '</b></div>' +
    '<div class="friction-stat"><span>' + esc(t('progress.frictionRecords')) + '</span><b>' + stats.total + '</b></div></div>';
}
function reportPeriod() {
  const td = today();
  if (UI.reportMode === 'year') return { label: String(td.getFullYear()), from: keyOf(new Date(td.getFullYear(), 0, 1)), to: keyOf(td) };
  return {
    label: I18N.date(td, { month: 'long', year: 'numeric' }),
    from: keyOf(new Date(td.getFullYear(), td.getMonth(), 1)),
    to: keyOf(td)
  };
}
function reportData() {
  const period = reportPeriod();
  const stat = rangeStat(period.from, period.to);
  const ov = overallStreak();
  const habits = S.habits.map((h) => {
    const r = rangeStat(period.from, period.to, h.id);
    const st = habitStreak(h);
    return { name: h.name, p: percentText(r.p), streak: st.current, best: st.best, total: st.total };
  });
  return { period, stat, ov, habits };
}
function reportText() {
  const data = reportData();
  const lines = [
    t('progress.reportTitle') + ' — ' + data.period.label,
    t('progress.reportGenerated', { date: I18N.date(new Date(), { dateStyle: 'long' }) }),
    '',
    t('progress.reportOverall') + ': ' + percentText(data.stat.p),
    t('progress.reportTotalDays') + ': ' + data.stat.done + ' / ' + data.stat.scheduled,
    t('progress.reportFullDays') + ': ' + data.ov.full,
    t('progress.reportBestStreak') + ': ' + data.ov.best,
    '',
    t('progress.reportHabits', { count: data.habits.length }) + ':'
  ];
  data.habits.forEach((h) => lines.push('- ' + h.name + ' — ' + percentText(h.p) + ' | ' +
    t('progress.currentShort') + ' ' + h.streak + ' | ' + t('progress.bestShort') + ' ' + h.best + ' | ' + t('progress.totalDone', { count: h.total })));
  if (!data.habits.length) lines.push('- ' + t('common.noneMarked'));
  return lines.join('\n');
}
function renderReport() {
  const data = reportData();
  const cards = [
    [t('progress.reportOverall'), percentText(data.stat.p)],
    [t('progress.reportTotalDays'), data.stat.done + ' / ' + data.stat.scheduled],
    [t('progress.reportFullDays'), data.ov.full],
    [t('progress.reportBestStreak'), data.ov.best]
  ];
  $('rbody').innerHTML = '<div class="report-grid">' + cards.map((c) =>
    '<div class="report-stat"><b>' + esc(c[1]) + '</b><span>' + esc(c[0]) + '</span></div>').join('') + '</div>' +
    (data.habits.length ? '<div class="compare">' + data.habits.map((h) =>
      '<div class="compare-row"><span class="cl">' + esc(h.name) + '</span><span class="cv">' + esc(h.p) + '</span></div>').join('') + '</div>'
      : '<p class="help">' + esc(t('progress.reportEmpty')) + '</p>');
  $('rmode').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.getAttribute('data-r') === UI.reportMode)));
}
function renderProgress() {
  fillHabitFilter();
  renderHeat();
  renderCompliance();
  renderWeekday();
  renderInsights();
  renderPerHabit();
  renderFriction();
  renderReport();
}

/* ---------- Habits ---------- */
function freqText(h) {
  if (h.freq === 'daily') return t('habits.everyDay');
  if (h.freq === 'times') return t('habits.timesWeek', { count: h.times });
  if (h.days.length === 7) return t('habits.everyDay');
  if (h.days.join() === '0,1,2,3,4') return t('habits.weekdays');
  return h.days.map((d) => I18N.weekdays.short[d]).join(', ');
}
function statusText(h) {
  if (h.status === 'paused') return t('habits.statusPaused');
  if (h.status === 'archived') return t('habits.statusArchived');
  return t('habits.statusActive');
}
function renderHabits() {
  $('hlist').innerHTML = S.habits.length ? S.habits.map((h, i) => {
    const statusClass = h.status === 'active' ? '' : ' status-' + h.status;
    const toggleLabel = h.status === 'active' ? t('common.pause') : t('common.resume');
    const archiveLabel = h.status === 'archived' ? t('common.unarchive') : t('common.archive');
    return '<div class="habit-item" data-color="' + colorIndex(h.color) + '"><span class="dot"></span>' +
      '<div class="info"><strong>' + esc(h.icon ? h.icon + ' ' : '') + esc(h.name) + '</strong>' +
      '<small>' + esc(freqText(h)) + ' · ' + esc(partLabel(h.part)) + ' · ' + esc(statusText(h)) + '</small></div>' +
      '<div class="habit-actions">' +
      '<button class="ib" type="button" data-a="moveUp" data-id="' + h.id + '"' + (i === 0 ? ' disabled' : '') + ' aria-label="' + esc(t('common.moveUp')) + '">&#8593;</button>' +
      '<button class="ib" type="button" data-a="moveDown" data-id="' + h.id + '"' + (i === S.habits.length - 1 ? ' disabled' : '') + ' aria-label="' + esc(t('common.moveDown')) + '">&#8595;</button>' +
      '<button class="btn small" type="button" data-a="pause" data-id="' + h.id + '">' + esc(toggleLabel) + '</button>' +
      '<button class="btn small" type="button" data-a="archive" data-id="' + h.id + '">' + esc(archiveLabel) + '</button>' +
      '<button class="btn small" type="button" data-a="edit" data-id="' + h.id + '">' + esc(t('common.edit')) + '</button>' +
      '<button class="btn small danger" type="button" data-a="del" data-id="' + h.id + '">' + esc(t('common.delete')) + '</button>' +
      '</div></div>';
  }).join('') : '<p class="help">' + esc(t('habits.noHabitsList')) + '</p>';
  renderTemplates();
  syncForm();
}
function templateItems() {
  const custom = (S.templates || []).map((tpl) => ({
    id: 'user-' + tpl.id, tid: tpl.id, cat: 'mine', source: 'user', name: tpl.name,
    icon: tpl.icon || '✦', color: tpl.color, type: tpl.type, target: tpl.target,
    rescueGoal: tpl.rescueGoal || 0, unit: tpl.unit,
    freq: tpl.freq, days: tpl.days.slice(), times: tpl.times, part: tpl.part, created: tpl.created
  }));
  const built = TEMPLATES.map((item) => ({ ...item, days: item.days.slice(), source: 'builtin' }));
  return custom.concat(built);
}
function templateName(item) {
  return item.source === 'user' ? item.name : t('habits.tpl' + cap(item.id));
}
/* Built-in defaults are localized; user templates keep their own saved unit. */
function templateUnit(item) {
  return item.unitKey ? t(item.unitKey) : (item.unit || '');
}
function templateMatch(id) {
  const item = TEMPLATES.find((x) => x.id === id);
  if (!item) return null;
  const name = t('habits.tpl' + cap(id));
  return S.habits.find((h) => h.template === id) ||
    S.habits.find((h) => h.name === name && h.type === item.type && h.target === item.target && h.part === item.part) || null;
}
function renderTemplates() {
  const catLabel = (cat) => t(cat === 'all' ? 'habits.catAll' : cat === 'mine' ? 'habits.catMine' : 'habits.cat' + cap(cat));
  $('tplcats').innerHTML = TEMPLATE_CATS.map((cat) =>
    '<button type="button" data-a="tplcat" data-c="' + cat + '" aria-pressed="' + (UI.tplCat === cat) + '">' +
    esc(catLabel(cat)) + '</button>').join('');

  const items = templateItems().filter((item) => UI.tplCat === 'all' || item.cat === UI.tplCat);
  const size = tplPageSize();
  /* Preserve the first visible card when the viewport crosses the 700px breakpoint. */
  if (tplSeenSize && tplSeenSize !== size) UI.tplPage = Math.floor((UI.tplPage * tplSeenSize) / size);
  tplSeenSize = size;

  /* Collapsed: fixed 2-row grid with real pagination. Expanded: full vertical grid. */
  const compact = !UI.tplOpen;
  const pages = Math.max(1, Math.ceil(items.length / size));
  UI.tplPage = clamp(UI.tplPage, 0, pages - 1);
  const paged = compact && items.length > size;
  const toggle = $('tplToggle');
  toggle.hidden = items.length <= size;
  toggle.setAttribute('aria-expanded', String(!compact));
  const toggleLabel = toggle.firstElementChild;
  if (toggleLabel) {
    const key = compact ? 'habits.templatesShowAll' : 'habits.templatesHide';
    toggleLabel.setAttribute('data-i18n', key);
    toggleLabel.textContent = compact ? t(key) + ' (' + items.length + ')' : t(key);
  }

  const pager = $('tplPager');
  pager.hidden = !paged;
  if (paged) {
    const prev = $('tplPrev');
    const next = $('tplNext');
    const indicator = $('tplPage');
    const pageLabel = t('habits.tplPageLabel', { current: UI.tplPage + 1, total: pages });
    prev.disabled = UI.tplPage === 0;
    next.disabled = UI.tplPage >= pages - 1;
    prev.setAttribute('aria-label', t('habits.tplPrevious'));
    next.setAttribute('aria-label', t('habits.tplNext'));
    indicator.textContent = (UI.tplPage + 1) + ' / ' + pages;
    indicator.setAttribute('aria-label', pageLabel);
    indicator.setAttribute('title', pageLabel);
  }

  $('templates').classList.toggle('compact', compact);
  const shown = compact ? items.slice(UI.tplPage * size, (UI.tplPage + 1) * size) : items;
  $('templates').innerHTML = shown.map((item) => {
    const name = templateName(item);
    const existing = item.source === 'user'
      ? S.habits.some((h) => h.template === 'user:' + item.tid)
      : !!templateMatch(item.id);
    let meta = partLabel(item.part);
    if (item.type === 'count') meta += ' · ' + t('habits.templateGoal', { count: item.target, unit: templateUnit(item) }).trim();
    else if (item.type === 'avoid') meta += ' · ' + t('habits.typeAvoid');
    if (existing) meta += ' · ✓';
    const del = item.source === 'user'
      ? '<button class="t-del" type="button" data-a="tplDelete" data-t="' + esc(item.id) + '" aria-label="' +
        esc(t('common.delete') + ': ' + name) + '"><span>×</span></button>'
      : '';
    return '<div class="tpl-wrap' + (del ? ' has-del' : '') + '" data-color="' + colorIndex(item.color) + '">' +
      '<button class="template' + (existing ? ' added' : '') + '" type="button" data-a="template" data-t="' + esc(item.id) + '" title="' + esc(name) + '">' +
      '<span class="t-icon" aria-hidden="true">' + esc(item.icon) + '</span>' +
      '<span class="t-body"><span class="t-cat">' + esc(catLabel(item.cat)) + '</span>' +
      '<span class="t-name">' + esc(name) + '</span><small>' + esc(meta) + '</small></span></button>' + del + '</div>';
  }).join('');
}
function habitFromTemplate(item, marker) {
  return {
    id: newHabitId(), name: templateName(item), icon: item.icon, color: item.color,
    type: item.type, target: item.type === 'count' ? item.target : 1,
    rescueGoal: item.type === 'count' ? (item.rescueGoal || 0) : 0, unit: templateUnit(item),
    freq: item.freq, days: item.days.slice(), times: item.times, part: item.part,
    created: todayKey(), status: 'active', statusAt: todayKey(), example: false, template: marker
  };
}
function addTemplate(id, editAfter) {
  const isUser = id.indexOf('user-') === 0;
  const item = isUser
    ? templateItems().find((x) => x.id === id)
    : TEMPLATES.find((x) => x.id === id);
  if (!item) return;
  const marker = isUser ? 'user:' + item.tid : id;
  let habit = isUser ? S.habits.find((h) => h.template === marker) : templateMatch(id);
  if (habit && !editAfter) {
    openHabitEditor(habit.id);
    toast(t('habits.templateExists'));
    return;
  }
  if (!habit) {
    habit = habitFromTemplate(item, marker);
    S.habits.push(habit);
    saveState(S);
  }
  flashId = habit.id;
  renderAll();
  if (editAfter) openHabitEditor(habit.id);
  else toast(t('habits.added', { name: habit.name }));
  setTimeout(() => { flashId = null; renderHabits(); }, 1400);
}
function saveTemplateFromForm() {
  const error = formError();
  if (error) { showError(t(error)); return; }
  const tpl = {
    id: newHabitId(),
    name: $('hname').value.trim().slice(0, 60),
    icon: $('hicon').value.trim().slice(0, 4),
    color: F.color,
    type: F.type,
    target: F.type === 'count' ? clamp(Math.round(F.target), 1, 9999) : 1,
    rescueGoal: F.type === 'count' ? clamp(Math.round(F.rescueGoal || 0), 0, 9998) : 0,
    unit: $('hunit').value.trim().slice(0, 14),
    freq: F.freq,
    days: F.freq === 'daily' ? ALL_WEEK.slice() : (F.freq === 'specific' ? F.days.slice().sort((a, b) => a - b) : ALL_WEEK.slice()),
    times: clamp(Math.round(F.times), 1, 7),
    part: F.part,
    created: todayKey()
  };
  if (!S.templates) S.templates = [];
  S.templates.push(tpl);
  saveState(S);
  UI.tplCat = 'mine';
  UI.tplOpen = true;
  UI.tplPage = 0;
  renderHabits();
  toast(t('habits.templateSaved'));
}
function deleteTemplate(id) {
  S.templates = (S.templates || []).filter((x) => 'user-' + x.id !== id);
  saveState(S);
  if (UI.tplCat === 'mine' && !(S.templates || []).length) UI.tplCat = 'all';
  renderAll();
  toast(t('habits.templateDeleted'));
}
function renderAvoidTemplates() {
  const el = $('avoidTplList');
  if (!el) return;
  el.innerHTML = AVOID_TEMPLATE_IDS.map((id) => {
    const item = TEMPLATES.find((x) => x.id === id);
    if (!item) return '';
    const name = t('habits.tpl' + cap(id));
    return '<button class="avoid-tpl" type="button" data-a="avoidTemplate" data-t="' + id + '" title="' + esc(name) + '">' +
      '<span aria-hidden="true">' + esc(item.icon) + '</span><span>' + esc(name) + '</span></button>';
  }).join('');
}
function habitOptionsForType(type) {
  return templateItems().filter((item) => item.type === type);
}
function renderHabitSelect() {
  const sel = $('hhabit');
  const items = habitOptionsForType(F.type);
  const hasCurrent = F.habitSelect && (F.habitSelect === '__custom__' || items.some((item) => item.id === F.habitSelect));
  if (!hasCurrent) {
    F.habitSelect = '';
    F.template = '';
  }
  const placeholder = t(HABIT_PLACEHOLDERS[F.type] || HABIT_PLACEHOLDERS.check);
  sel.innerHTML = '<option value="">' + esc(placeholder) + '</option>' +
    items.map((item) => '<option value="' + esc(item.id) + '">' + esc(templateName(item)) + '</option>').join('') +
    '<option value="__custom__">' + esc(t('habits.customOption')) + '</option>';
  sel.value = F.habitSelect || '';
}
function currentHabitName() {
  if (F.habitSelect === '__custom__') return F.customName.trim().slice(0, 60);
  const item = templateItems().find((x) => x.id === F.habitSelect);
  return item ? templateName(item).slice(0, 60) : '';
}
function applyTemplateById(id, quiet) {
  const item = templateItems().find((x) => x.id === id);
  if (!item) return;
  F.color = item.color;
  F.icon = item.icon || '';
  F.type = item.type;
  F.target = item.target || 1;
  F.rescueGoal = item.rescueGoal || 0;
  F.unit = item.unitKey ? t(item.unitKey) : (item.unit || '');
  F.freq = item.freq || 'daily';
  F.days = (item.days || ALL_WEEK).slice();
  F.times = item.times || 3;
  F.part = item.part || 'anytime';
  F.habitSelect = item.id;
  F.template = item.source === 'user' ? 'user:' + item.tid : item.id;
  F.customName = '';
  $('hicon').value = F.icon;
  $('hunit').value = F.unit;
  $('hrescue').value = F.rescueGoal || '';
  $('hname').value = F.customName;
  $('ferr').hidden = true;
  syncForm();
  if (!quiet) toast(t('habits.templateFilled'));
}
function applyTemplateToForm(item) {
  applyTemplateById(item.id, false);
}
function onHabitSelectChange() {
  const val = $('hhabit').value;
  F.habitSelect = val;
  if (val === '__custom__') {
    F.template = '';
    syncForm();
    $('hname').focus();
    return;
  }
  if (!val) {
    F.template = '';
    F.customName = '';
    $('hname').value = '';
    syncForm();
    return;
  }
  applyTemplateById(val, false);
}
function buildForm() {
  $('swatches').innerHTML = PALETTE.map((c, i) =>
    '<button type="button" role="radio" data-a="color" data-c="' + c + '" data-color="' + i + '" aria-label="' + esc(c) + '" aria-checked="false"></button>').join('');
  $('daychips').innerHTML = I18N.weekdays.short.map((label, i) =>
    '<button type="button" data-a="dchip" data-d="' + i + '" aria-pressed="false">' + esc(label) + '</button>').join('');
  $('parts').innerHTML = PARTS.map((p) =>
    '<button type="button" data-a="part" data-p="' + p + '" aria-pressed="false">' + esc(partLabel(p)) + '</button>').join('');
  $('hhabit').addEventListener('change', onHabitSelectChange);
  $('hname').addEventListener('input', (e) => { F.customName = e.target.value; });
  syncForm();
}
function syncForm() {
  renderHabitSelect();
  $('swatches').querySelectorAll('button').forEach((b) => b.setAttribute('aria-checked', String(b.getAttribute('data-c') === F.color)));
  $('htype').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.getAttribute('data-v') === F.type)));
  $('freq').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.getAttribute('data-f') === F.freq)));
  $('daychips').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(F.days.indexOf(Number(b.getAttribute('data-d'))) >= 0)));
  $('parts').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.getAttribute('data-p') === F.part)));
  $('daychips').hidden = F.freq !== 'specific';
  $('timesrow').hidden = F.freq !== 'times';
  $('targetrow').hidden = F.type !== 'count';
  $('rescuerow').hidden = F.type !== 'count';
  $('avoidhelp').hidden = F.type !== 'avoid';
  $('avoidTpl').hidden = F.type !== 'avoid';
  if (F.type === 'avoid') renderAvoidTemplates();
  $('htarget').value = F.target;
  $('hrescue').value = F.rescueGoal || '';
  $('htimes').value = F.times;
  $('hicon').value = F.icon || '';
  $('hunit').value = F.unit || '';
  const custom = F.habitSelect === '__custom__';
  $('hname').hidden = !custom;
  $('hname').value = F.customName || '';
  $('hhabit').setAttribute('aria-label', t('habits.name'));
  $('ftitle').textContent = t(UI.editId ? 'habits.editHabit' : 'habits.newHabit');
  $('fsave').firstElementChild.textContent = t(UI.editId ? 'habits.saveChanges' : 'habits.addHabit');
  $('fcancel').hidden = !UI.editId;
}
function resetForm() {
  UI.editId = null;
  F = freshForm();
  $('hname').value = '';
  $('hicon').value = '';
  $('hunit').value = '';
  $('hrescue').value = '';
  $('ferr').hidden = true;
  syncForm();
}
function openHabitEditor(id) {
  const h = findHabit(id);
  if (!h) return;
  UI.editId = id;
  const items = templateItems().filter((item) => item.type === h.type);
  let habitSelect = '__custom__';
  let template = h.template || '';
  let customName = h.name;
  const byId = template ? items.find((item) => (item.source === 'user' ? ('user:' + item.tid) : item.id) === template) : null;
  const byName = items.find((item) => templateName(item) === h.name);
  const match = byId || byName;
  if (match) {
    habitSelect = match.id;
    template = match.source === 'user' ? 'user:' + match.tid : match.id;
    customName = '';
  }
  F = {
    color: h.color, icon: h.icon, type: h.type, target: h.target, rescueGoal: h.rescueGoal || 0, unit: h.unit,
    freq: h.freq, days: h.days.slice(), times: h.times, part: h.part,
    habitSelect, template, customName
  };
  $('hicon').value = h.icon;
  $('hunit').value = h.unit;
  $('hrescue').value = F.rescueGoal || '';
  $('hname').value = customName;
  $('ferr').hidden = true;
  syncForm();
  if (UI.quick) setQuickMode(false);
  if (UI.tab !== 'habits') location.hash = 'habits';
  $('hform').scrollIntoView({ behavior: 'smooth', block: 'start' });
  (habitSelect === '__custom__' ? $('hname') : $('hhabit')).focus({ preventScroll: true });
}
function showError(message) {
  $('ferr').textContent = message;
  $('ferr').hidden = false;
}
function formError() {
  if (!currentHabitName()) return 'habits.nameRequired';
  if (F.type === 'count' && (!Number.isFinite(F.target) || F.target < 1)) return 'habits.targetRequired';
  if (F.type === 'count' && (!Number.isFinite(F.rescueGoal) || F.rescueGoal < 0 ||
      (F.rescueGoal > 0 && F.rescueGoal >= Math.round(F.target)))) return 'habits.rescueInvalid';
  if (F.freq === 'specific' && !F.days.length) return 'habits.dayRequired';
  return '';
}
function saveHabit(event) {
  event.preventDefault();
  const error = formError();
  if (error) {
    showError(t(error));
    if (error === 'habits.nameRequired') (F.habitSelect === '__custom__' ? $('hname') : $('hhabit')).focus();
    return;
  }
  const name = currentHabitName();
  const existing = UI.editId ? findHabit(UI.editId) : null;
  const habit = {
    id: existing ? existing.id : newHabitId(),
    name: name.slice(0, 60),
    icon: $('hicon').value.trim().slice(0, 4),
    color: F.color,
    type: F.type,
    target: F.type === 'count' ? clamp(Math.round(F.target), 1, 9999) : 1,
    rescueGoal: F.type === 'count' ? clamp(Math.round(F.rescueGoal || 0), 0, 9998) : 0,
    unit: $('hunit').value.trim().slice(0, 14),
    freq: F.freq,
    days: F.freq === 'daily' ? [0, 1, 2, 3, 4, 5, 6] : (F.freq === 'specific' ? F.days.slice().sort((a, b) => a - b) : [0, 1, 2, 3, 4, 5, 6]),
    times: clamp(Math.round(F.times), 1, 7),
    part: F.part,
    created: existing ? existing.created : todayKey(),
    status: 'active',
    statusAt: todayKey(),
    example: false,
    template: F.habitSelect === '__custom__' ? '' : (F.template || '')
  };
  if (existing) {
    Object.assign(existing, habit);
  } else {
    S.habits.push(habit);
  }
  saveState(S);
  resetForm();
  renderHabits();
  toast(t('habits.saved'));
}

/* ---------- Data, settings, notifications ---------- */
function downloadFile(name, text, type) {
  const blob = new Blob([text], { type: type || 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function copyText(text, okMessage) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => toast(okMessage), () => toast(t('data.selectManual')));
    return;
  }
  const ta = $('bk');
  ta.value = text;
  ta.focus();
  ta.select();
  try { document.execCommand('copy'); toast(okMessage); } catch (_) { toast(t('data.selectManual')); }
}
function applySettings() {
  document.documentElement.dataset.accent = S.accent;
  const themeColors = { ember: '#0d1016', verdant: '#08130f', cobalt: '#080d1a' };
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute('content', themeColors[S.accent] || themeColors.ember);
  const code = I18N.locales.some((l) => l.code === S.locale) ? S.locale : I18N.defaultLocale;
  // Rendering never creates a user preference; only the selector handler does.
  I18N.setLocale(code, { persist: false });
  I18N.applyStatic(document);
  updateQuickButton();
  const streakHint = document.querySelector('[data-i18n="progress.streakAnd30"]');
  if (streakHint) streakHint.textContent = t('progress.streakAnd30', { n: 30 });
  const localeSelect = $('locale');
  if (!localeSelect.options.length) {
    localeSelect.innerHTML = I18N.locales.map((l) => '<option value="' + l.code + '">' + esc(l.native) + '</option>').join('');
  }
  localeSelect.value = code;
  $('reminderTime').value = S.reminderTime;
  $('reminderToggle').firstElementChild.textContent = S.reminderOn
    ? t('data.reminderEnabled', { time: S.reminderTime })
    : t('data.reminderEnable');
  $('accents').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.getAttribute('data-v') === S.accent)));
  $('sub').textContent = longDate(today());
  document.title = 'HabitForge — ' + t('app.tagline');
  $('reminderTime').setAttribute('aria-label', t('data.reminderTime'));
  renderDemoBanner();
}
const armed = {};
function arm(key, button, label, action, announce = true) {
  if (armed[key]) {
    clearTimeout(armed[key]);
    delete armed[key];
    if (button.firstElementChild) button.firstElementChild.textContent = button.dataset.originalLabel || label;
    button.classList.remove('armed');
    action();
    return;
  }
  armed[key] = setTimeout(() => {
    delete armed[key];
    if (button.firstElementChild) button.firstElementChild.textContent = button.dataset.originalLabel || label;
    button.classList.remove('armed');
  }, 5000);
  button.dataset.originalLabel = button.firstElementChild ? button.firstElementChild.textContent : label;
  if (button.firstElementChild) button.firstElementChild.textContent = label;
  button.classList.add('armed');
  if (announce) toast(t('data.importConfirm'));
}
async function toggleReminder() {
  if (S.reminderOn) {
    S.reminderOn = false;
    saveState(S);
    applySettings();
    toast(t('data.reminderDisabled'));
    return;
  }
  if (!('Notification' in window)) { toast(t('data.reminderDenied')); return; }
  try {
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') { toast(t('data.reminderDenied')); return; }
  } catch (_) { toast(t('data.reminderDenied')); return; }
  S.reminderOn = true;
  saveState(S);
  applySettings();
  toast(t('data.reminderEnabled', { time: S.reminderTime }));
}
async function fireReminder() {
  const options = { body: t('data.reminderBody'), icon: './icons/icon-192.png', tag: 'habitforge-reminder' };
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready;
      if (reg && reg.showNotification) { reg.showNotification(t('data.reminderTitle'), options); return; }
    }
    if ('Notification' in window && Notification.permission === 'granted') new Notification(t('data.reminderTitle'), options);
  } catch (_) { /* notifications unavailable offline */ }
}
function checkReminder() {
  if (!S.reminderOn || !('Notification' in window) || Notification.permission !== 'granted') return;
  const now = new Date();
  const hm = pad(now.getHours()) + ':' + pad(now.getMinutes());
  if (hm === S.reminderTime && reminderFired !== todayKey()) {
    reminderFired = todayKey();
    fireReminder();
  }
}
function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  const register = () => {
    navigator.serviceWorker.register('./sw.js').then((reg) => {
      try {
        if ('periodicSync' in reg && typeof reg.periodicSync.register === 'function') {
          reg.periodicSync.register('habitforge-reminder', { minInterval: 24 * 60 * 60 * 1000 }).catch(() => {});
        }
      } catch (_) { /* periodic sync is optional */ }
      reg.addEventListener('updatefound', () => {
        const incoming = reg.installing;
        if (!incoming) return;
        incoming.addEventListener('statechange', () => {
          if (incoming.state === 'installed' && navigator.serviceWorker.controller) toast(t('sw.updated'));
        });
      });
    }).catch(() => { /* app still works online/offline via HTTP cache */ });
  };
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
}

/* ---------- Modal surface: friction, relapse and guided routines ---------- */
function openModal(markup) {
  const modal = $('modal');
  if (modal.hidden) lastFocus = document.activeElement;
  $('modal-body').innerHTML = markup;
  modal.hidden = false;
  document.body.classList.add('modal-open');
  const first = modal.querySelector('[data-autofocus]') || modal.querySelector('.btn.primary') || modal.querySelector('button');
  if (first) first.focus({ preventScroll: true });
}
function closeModal() {
  const modal = $('modal');
  if (modal.hidden) return;
  stopTimer();
  modal.hidden = true;
  document.body.classList.remove('modal-open');
  $('modal-body').innerHTML = '';
  R = null;
  Q = null;
  if (lastFocus && typeof lastFocus.focus === 'function' && document.contains(lastFocus)) {
    lastFocus.focus({ preventScroll: true });
  }
  lastFocus = null;
}
function modalHead(title, subtitle) {
  return '<div class="modal-head"><div><h2 id="modal-title">' + esc(title) + '</h2>' +
    (subtitle ? '<p>' + esc(subtitle) + '</p>' : '') + '</div>' +
    '<button class="ib modal-close" type="button" data-a="modalClose" aria-label="' + esc(t('common.close')) + '">×</button></div>';
}
function reasonButtons(action, selected) {
  return FRICTION_REASONS.map((reason) =>
    '<button class="friction-tag" type="button" data-a="' + action + '" data-r="' + reason + '" aria-pressed="' + (selected === reason) + '">' +
    esc(t(REASON_KEYS[reason])) + '</button>').join('');
}
function refreshAfterModal() {
  closeModal();
  if (UI.tab === 'today') renderToday();
  else if (UI.tab === 'progress') { renderFriction(); renderHeatDetail(); renderHeat(); }
}
function openFrictionDialog(id, k) {
  const h = findHabit(id);
  if (!h) return;
  Q = { type: 'friction', id, k, reason: '' };
  const entry = (S.frictions[k] || {})[id] || {};
  Q.reason = entry.reason || '';
  openModal(modalHead(t('friction.title'), fullDate(parseKey(k)) + ' · ' + h.name) +
    '<p class="help">' + esc(t('friction.subtitle')) + '</p>' +
    '<span class="lab">' + esc(t('friction.reasonLabel')) + '</span>' +
    '<div class="friction-tags">' + reasonButtons('frictionPick', Q.reason) + '</div>' +
    '<div class="friction-note"><label class="lab" for="qnote">' + esc(t('friction.reason.note')) + '</label>' +
    '<textarea id="qnote" maxlength="2000" placeholder="' + esc(t('friction.notePlaceholder')) + '">' + esc(entry.note || '') + '</textarea>' +
    '<button class="btn" type="button" data-a="frictionNote">' + esc(t('friction.saveNote')) + '</button></div>' +
    (entry.reason ? '<button class="link" type="button" data-a="frictionRemove">' + esc(t('friction.remove')) + '</button>' : ''));
}
function logFriction(reason, note) {
  if (!Q || Q.type !== 'friction') return;
  if (!S.frictions[Q.k]) S.frictions[Q.k] = {};
  S.frictions[Q.k][Q.id] = { reason, note: String(note || '').slice(0, 2000) };
  saveState(S);
  toast(t('friction.saved'));
  refreshAfterModal();
}
function openRelapseDialog(h, k) {
  if (!h) return;
  Q = { type: 'relapse', id: h.id, k, reason: '' };
  openModal(modalHead(t('today.confirmRelapse'), h.name) +
    '<p class="help">' + esc(t('habits.avoidHint')) + '</p>' +
    '<span class="lab">' + esc(t('friction.reasonLabel')) + ' (' + esc(t('friction.subtitle')) + ')</span>' +
    '<div class="friction-tags">' + reasonButtons('relapseReason', '') + '</div>' +
    '<div class="friction-note"><label class="lab" for="qnote">' + esc(t('friction.reason.note')) + '</label>' +
    '<textarea id="qnote" maxlength="2000" placeholder="' + esc(t('friction.notePlaceholder')) + '"></textarea></div>' +
    '<div class="modal-actions"><button class="btn danger" type="button" data-a="relapseConfirm">' + esc(t('today.relapse')) + '</button>' +
    '<button class="btn" type="button" data-a="relapseCancel" data-autofocus>' + esc(t('today.relapseKeep')) + '</button></div>');
}
function confirmRelapse() {
  if (!Q || Q.type !== 'relapse') return;
  const h = findHabit(Q.id);
  if (!h) { closeModal(); return; }
  setRelapse(h, Q.k, true);
  const note = $('qnote') ? $('qnote').value.trim() : '';
  if (Q.reason || note) {
    if (!S.frictions[Q.k]) S.frictions[Q.k] = {};
    S.frictions[Q.k][h.id] = { reason: Q.reason || 'note', note };
  }
  awardShield();
  saveState(S);
  toast(t('today.relapseSaved'));
  refreshAfterModal();
}
function clock(seconds) {
  const s = Math.max(0, Math.round(seconds));
  return pad(Math.floor(s / 60)) + ':' + pad(s % 60);
}
function stopTimer() {
  if (R && R.tick) { clearInterval(R.tick); R.tick = null; }
  if (R) R.running = false;
}
function chime() {
  try {
    if (navigator.vibrate) navigator.vibrate([90, 70, 90]);
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 660;
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.06, ctx.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.6);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.65);
    osc.onended = () => ctx.close();
  } catch (_) { /* sound is optional */ }
}
function updateTimerDisplay() {
  if (!R) return;
  const display = $('modal-body').querySelector('.timer-display');
  if (display) display.textContent = clock(R.remaining);
  const hint = $('modal-body').querySelector('[data-timer-hint]');
  if (hint) hint.textContent = t('routine.remaining', { time: clock(R.remaining) });
}
function toggleTimer() {
  if (!R || !R.minutes) return;
  if (R.running) { stopTimer(); renderRoutine(); return; }
  if (R.remaining <= 0) R.remaining = R.minutes * 60;
  R.running = true;
  R.tick = setInterval(() => {
    if (!R) return;
    R.remaining--;
    if (R.remaining <= 0) {
      R.remaining = 0;
      stopTimer();
      chime();
      renderRoutine();
      toast(t('routine.finished'));
      return;
    }
    updateTimerDisplay();
  }, 1000);
  renderRoutine();
}
function startRoutine(part) {
  const k = UI.view;
  const ids = S.habits.filter((h) => dueOn(h, k) && h.part === part && !isMet(h, k)).map((h) => h.id);
  if (ids.length < 2) return;
  R = { ids, idx: 0, day: k, done: 0, skipped: 0, minutes: 0, remaining: 0, running: false, tick: null, summary: false };
  renderRoutine();
}
function routineStep(done) {
  if (!R || R.summary) return;
  const h = findHabit(R.ids[R.idx]);
  if (h) {
    if (done) { setHabitDone(h, R.day, true); R.done++; }
    else R.skipped++;
    awardShield();
    saveState(S);
    renderToday();
  }
  stopTimer();
  R.idx++;
  R.minutes = 0;
  R.remaining = 0;
  if (R.idx >= R.ids.length) R.summary = true;
  renderRoutine();
}
function renderRoutine() {
  if (!R) return;
  if (R.summary) {
    openModal(modalHead(t('routine.doneTitle')) +
      '<div class="done-panel"><div class="done-mark">' + CHK + '</div>' +
      '<p>' + esc(t('routine.doneBody', { done: R.done, total: R.ids.length })) + '</p>' +
      (R.skipped ? '<p class="help">' + esc(t('routine.skipped', { count: R.skipped })) + '</p>' : '') +
      '<button class="btn primary" type="button" data-a="rClose" data-autofocus>' + esc(t('routine.close')) + '</button></div>');
    return;
  }
  const h = findHabit(R.ids[R.idx]);
  if (!h) { R.summary = true; renderRoutine(); return; }
  const presets = [0, 5, 10, 15, 20];
  const timerMarkup = presets.map((m) =>
    '<button type="button" data-a="rPreset" data-m="' + m + '" aria-pressed="' + (m === R.minutes) + '">' +
    esc(m === 0 ? t('routine.timerNone') : m + ' ' + t('routine.minutes')) + '</button>').join('') +
    '<label class="timer-custom"><span>' + esc(t('routine.custom')) + '</span>' +
    '<input type="number" id="rtime" min="1" max="180" step="1" inputmode="numeric" value="' + (R.minutes || 5) + '">' +
    '<span>' + esc(t('routine.minutes')) + '</span>' +
    '<button class="btn small" type="button" data-a="rCustom">' + esc(t('common.save')) + '</button></label>' +
    '<div class="timer-display">' + (R.minutes ? clock(R.remaining) : '–') + '</div>' +
    '<div class="timer-row"><button class="btn small" type="button" data-a="rToggle">' +
    esc(t(R.running ? 'routine.pause' : 'routine.play')) + '</button>' +
    '<span class="help" data-timer-hint>' + esc(R.minutes ? t('routine.remaining', { time: clock(R.remaining) }) : '') + '</span></div>';
  openModal(modalHead(t('routine.title'), t('routine.step', { current: R.idx + 1, total: R.ids.length })) +
    '<div class="focus-step" data-color="' + colorIndex(h.color) + '">' +
    '<div class="focus-icon">' + (h.icon ? esc(h.icon) : '✦') + '</div>' +
    '<div class="focus-name">' + esc(h.name) + '</div><div class="focus-meta">' +
    esc(partLabel(h.part) + ' · ' + t(h.type === 'avoid' ? 'habits.typeAvoid' : h.type === 'count' ? 'habits.typeCount' : 'habits.typeCheck')) +
    '</div></div><div class="focus-timer">' + timerMarkup + '</div>' +
    '<div class="modal-actions"><button class="btn primary" type="button" data-a="rComplete" data-autofocus>' + esc(t('routine.complete')) + '</button>' +
    '<button class="btn" type="button" data-a="rSkip">' + esc(t('routine.skip')) + '</button>' +
    '<button class="btn" type="button" data-a="rFinish">' + esc(t('routine.finish')) + '</button></div>');
}

/* ---------- Tooltip ---------- */
function showTip(el) {
  const tip = $('tooltip');
  tip.textContent = el.getAttribute('data-tip');
  tip.hidden = false;
  const rect = el.getBoundingClientRect();
  const width = tip.offsetWidth;
  const height = tip.offsetHeight;
  let left = rect.left + rect.width / 2 - width / 2;
  left = clamp(left, 8, Math.max(8, window.innerWidth - width - 8));
  let top = rect.top - height - 8;
  if (top < 8) top = rect.bottom + 8;
  tip.style.left = left + 'px';
  tip.style.top = top + 'px';
}
function hideTip() { $('tooltip').hidden = true; }

/* ---------- Routing and events ---------- */
function route() {
  if (UI.quick) UI.tab = 'today';
  else {
    const raw = (location.hash || '#today').slice(1);
    UI.tab = ['today', 'progress', 'habits'].indexOf(raw) >= 0 ? raw : 'today';
  }
  applyRouteSections();
  if (UI.view > todayKey()) UI.view = todayKey();
  if (UI.quick || UI.tab === 'today') renderToday();
  else if (UI.tab === 'progress') renderProgress();
  else renderHabits();
  hideTip();
  window.scrollTo(0, 0);
}
function renderAll() {
  buildForm();
  applySettings();
  renderToday();
  renderProgress();
  renderHabits();
}

document.addEventListener('click', (event) => {
  const b = event.target.closest('[data-a]');
  if (!b) return;
  const a = b.getAttribute('data-a');
  const id = b.getAttribute('data-id');
  const k = b.getAttribute('data-k');
  switch (a) {
    case 'quickToggle': setQuickMode(!UI.quick); break;
    case 'quickExit': setQuickMode(false); break;
    case 'toggle': toggleHabit(id); break;
    case 'rescue': {
      const h = findHabit(id);
      const goal = rescueGoal(h);
      if (!h || !goal) break;
      setValue(h, UI.view, goal);
      awardShield();
      saveState(S);
      renderToday();
      toast(t('today.rescueMet'));
      break;
    }
    case 'inc': adjustHabit(id, 1); break;
    case 'dec': adjustHabit(id, -1); break;
    case 'day': UI.view = k; renderToday(); break;
    case 'prev': UI.view = keyOf(addDays(parseKey(UI.view), -1)); renderToday(); break;
    case 'next': if (UI.view < todayKey()) { UI.view = keyOf(addDays(parseKey(UI.view), 1)); renderToday(); } break;
    case 'today': UI.view = todayKey(); renderToday(); break;
    case 'rest':
      if (S.restDays[UI.view]) delete S.restDays[UI.view];
      else { S.restDays[UI.view] = true; delete S.shieldDays[UI.view]; }
      saveState(S); renderToday(); break;
    case 'shield':
      if (isProtected(UI.view) || S.shields < 1) { toast(t('today.noShields')); break; }
      S.shields--;
      S.shieldDays[UI.view] = true;
      saveState(S); renderToday(); toast(t('today.shieldUsed')); break;
    case 'partFilter': UI.part = b.getAttribute('data-p'); renderToday(); break;
    case 'noteToggle':
      if (UI.noteOpen.has(id)) UI.noteOpen.delete(id); else UI.noteOpen.add(id);
      renderToday(); break;
    case 'hm': UI.sel = k; renderHeat(); showTip(b); break;
    case 'goday':
      if (UI.sel) { UI.view = UI.sel; if (UI.quick) setQuickMode(false); location.hash = 'today'; }
      break;
    case 'habitCal':
      UI.calId = UI.calId === id ? null : id;
      if (UI.calId && !UI.calSel[id]) UI.calSel[id] = todayKey();
      renderPerHabit();
      break;
    case 'calPrev': UI.calMonth[id] = shiftMonth(habitMonthKey(id), -1); renderPerHabit(); break;
    case 'calNext': UI.calMonth[id] = shiftMonth(habitMonthKey(id), 1); renderPerHabit(); break;
    case 'calDay':
      UI.calSel[id] = k;
      UI.calMonth[id] = k.slice(0, 7);
      renderPerHabit();
      break;
    case 'hrange': UI.hrange = b.getAttribute('data-r'); renderHeat(); break;
    case 'mode': UI.mode = b.getAttribute('data-m'); renderCompliance(); break;
    case 'rmode': UI.reportMode = b.getAttribute('data-r'); renderReport(); break;
    case 'reportCopy': copyText(reportText(), t('progress.reportSaved')); break;
    case 'reportDownload':
      downloadFile('habitforge-report.txt', reportText(), 'text/plain;charset=utf-8');
      toast(t('progress.reportDownloaded')); break;
    case 'color': F.color = b.getAttribute('data-c'); syncForm(); break;
    case 'htype': {
      const nextType = b.getAttribute('data-v');
      if (F.type !== nextType) {
        F.type = nextType;
        F.habitSelect = '';
        F.template = '';
        F.customName = '';
        $('hname').value = '';
      }
      syncForm();
      break;
    }
    case 'freq': F.freq = b.getAttribute('data-f'); syncForm(); break;
    case 'dchip': {
      const day = Number(b.getAttribute('data-d'));
      const pos = F.days.indexOf(day);
      if (pos >= 0) F.days.splice(pos, 1); else F.days.push(day);
      F.days.sort((x, y) => x - y);
      syncForm(); break;
    }
    case 'part': F.part = b.getAttribute('data-p'); syncForm(); break;
    case 'fcancel': resetForm(); break;
    case 'edit': openHabitEditor(id); break;
    case 'del':
      arm('del' + id, b, t('habits.confirmDelete', { name: findHabit(id) ? findHabit(id).name : '' }), () => {
        S.habits = S.habits.filter((h) => h.id !== id);
        Object.keys(S.logs).forEach((day) => {
          delete S.logs[day][id];
          if (!Object.keys(S.logs[day]).length) delete S.logs[day];
        });
        Object.keys(S.notes).forEach((day) => {
          delete S.notes[day][id];
          if (!Object.keys(S.notes[day]).length) delete S.notes[day];
        });
        if (UI.editId === id) resetForm();
        if (UI.filter === id) UI.filter = 'all';
        saveState(S); renderAll(); toast(t('habits.deleted'));
      }, false);
      break;
    case 'moveUp': {
      const i = S.habits.findIndex((h) => h.id === id);
      if (i > 0) { [S.habits[i - 1], S.habits[i]] = [S.habits[i], S.habits[i - 1]]; saveState(S); renderHabits(); }
      break;
    }
    case 'moveDown': {
      const i = S.habits.findIndex((h) => h.id === id);
      if (i >= 0 && i < S.habits.length - 1) { [S.habits[i + 1], S.habits[i]] = [S.habits[i], S.habits[i + 1]]; saveState(S); renderHabits(); }
      break;
    }
    case 'pause': {
      const h = findHabit(id);
      if (!h) break;
      h.status = h.status === 'active' ? 'paused' : 'active';
      h.statusAt = todayKey();
      saveState(S); renderAll(); break;
    }
    case 'archive': {
      const h = findHabit(id);
      if (!h) break;
      h.status = h.status === 'archived' ? 'active' : 'archived';
      h.statusAt = todayKey();
      saveState(S); renderAll(); break;
    }
    case 'tplcat': UI.tplCat = b.getAttribute('data-c'); UI.tplPage = 0; renderTemplates(); break;
    case 'tplToggle': UI.tplOpen = !UI.tplOpen; renderTemplates(); break;
    case 'tplPrev': if (UI.tplPage > 0) { UI.tplPage--; renderTemplates(); } break;
    case 'tplNext': UI.tplPage++; renderTemplates(); break;
    case 'template': addTemplate(b.getAttribute('data-t'), false); break;
    case 'tplDelete': {
      const target = b.getAttribute('data-t');
      arm('tpldel' + target, b, t('habits.templateConfirmDelete'), () => deleteTemplate(target), false);
      break;
    }
    case 'saveTemplate': saveTemplateFromForm(); break;
    case 'avoidTemplate': {
      const item = TEMPLATES.find((x) => x.id === b.getAttribute('data-t'));
      if (item) applyTemplateToForm(item);
      break;
    }
    case 'routineStart': startRoutine(b.getAttribute('data-p')); break;
    case 'rComplete': routineStep(true); break;
    case 'rSkip': routineStep(false); break;
    case 'rFinish':
      stopTimer();
      if (R) R.summary = true;
      renderRoutine();
      break;
    case 'rPreset': {
      if (!R) break;
      const minutes = Number(b.getAttribute('data-m')) || 0;
      stopTimer();
      R.minutes = minutes;
      R.remaining = minutes * 60;
      renderRoutine();
      break;
    }
    case 'rCustom': {
      if (!R) break;
      const input = $('rtime');
      const minutes = clamp(Math.round(Number(input && input.value) || 5), 1, 180);
      stopTimer();
      R.minutes = minutes;
      R.remaining = minutes * 60;
      renderRoutine();
      break;
    }
    case 'rToggle': toggleTimer(); break;
    case 'rClose': closeModal(); break;
    case 'modalClose': closeModal(); break;
    case 'friction': openFrictionDialog(id, k || UI.view); break;
    case 'frictionPick': {
      if (!Q || Q.type !== 'friction') break;
      const reason = b.getAttribute('data-r');
      if (reason === 'note') {
        Q.reason = 'note';
        $('modal-body').querySelectorAll('[data-a="frictionPick"]').forEach((tag) =>
          tag.setAttribute('aria-pressed', String(tag.getAttribute('data-r') === 'note')));
        if ($('qnote')) $('qnote').focus();
        break;
      }
      logFriction(reason, $('qnote') ? $('qnote').value : '');
      break;
    }
    case 'frictionNote': {
      if (!Q || Q.type !== 'friction') break;
      const note = $('qnote') ? $('qnote').value.trim() : '';
      if (!note) { toast(t('friction.notePlaceholder')); break; }
      logFriction(Q.reason || 'note', note);
      break;
    }
    case 'frictionRemove':
      if (!Q || Q.type !== 'friction') break;
      if (S.frictions[Q.k]) {
        delete S.frictions[Q.k][Q.id];
        if (!Object.keys(S.frictions[Q.k]).length) delete S.frictions[Q.k];
      }
      saveState(S);
      toast(t('friction.removed'));
      refreshAfterModal();
      break;
    case 'relapseAsk': openRelapseDialog(findHabit(id), k || UI.view); break;
    case 'avoidClean': {
      const h = findHabit(id);
      if (!h) break;
      setRelapse(h, k || UI.view, false);
      saveState(S);
      renderToday();
      toast(t('routine.avoidClean'));
      break;
    }
    case 'relapseReason':
      if (!Q || Q.type !== 'relapse') break;
      Q.reason = b.getAttribute('data-r');
      $('modal-body').querySelectorAll('[data-a="relapseReason"]').forEach((tag) =>
        tag.setAttribute('aria-pressed', String(tag.getAttribute('data-r') === Q.reason)));
      break;
    case 'relapseConfirm': confirmRelapse(); break;
    case 'relapseCancel': closeModal(); break;
    case 'accent':
      S.accent = b.getAttribute('data-v');
      saveState(S); applySettings(); break;
    case 'reminderToggle': toggleReminder(); break;
    case 'exportFile':
      downloadFile('habitforge-backup.json', exportJSON(S));
      break;
    case 'copyJson': copyText(exportJSON(S), t('data.copied')); break;
    case 'importText':
      arm('importText', b, t('data.importConfirm'), () => {
        const next = parseBackup($('bk').value);
        if (!next) { toast(t('data.invalid')); return; }
        S = next;
        S.locale = I18N.setLocale(S.locale);
        saveState(S);
        UI.filter = 'all'; UI.sel = null; UI.noteOpen.clear();
        renderAll(); toast(t('data.restored'));
      });
      break;
    case 'wipe':
      arm('wipe', b, t('data.wipeArmed'), () => startFresh('data.wiped'));
      break;
    case 'demoStop':
      arm('demoStop', b, t('demo.confirmStop'), () => startFresh('demo.stopped'), false);
      break;
    case 'demoLoad':
      if (isPristine(S) && !S.isDemo) loadDemoData();
      else arm('demoLoad', b, t('demo.confirmLoad'), loadDemoData, false);
      break;
  }
});

document.addEventListener('input', (event) => {
  const el = event.target;
  if (!el.getAttribute || !el.getAttribute('data-a')) return;
  const a = el.getAttribute('data-a');
  if (a === 'htarget') F.target = Number(el.value);
  else if (a === 'hrescue') F.rescueGoal = Number(el.value);
  else if (a === 'htimes') F.times = Number(el.value);
  else if (a === 'habitNote' || a === 'dayNote') {
    clearTimeout(noteTimer);
    const k = el.getAttribute('data-k') || UI.view;
    const id = el.getAttribute('data-id');
    const text = el.value;
    noteTimer = setTimeout(() => {
      if (!S.notes[k]) S.notes[k] = {};
      if (text.trim()) S.notes[k][id || '_day'] = text;
      else delete S.notes[k][id || '_day'];
      if (!Object.keys(S.notes[k]).length) delete S.notes[k];
      saveState(S);
      const hint = el.parentElement.querySelector('.saved-hint');
      if (hint) {
        hint.classList.add('show');
        setTimeout(() => hint.classList.remove('show'), 1200);
      }
    }, 320);
  }
});

$('hfilter').addEventListener('change', function () { UI.filter = this.value; renderHeat(); });
$('locale').addEventListener('change', function () {
  S.locale = this.value;
  I18N.setLocale(S.locale, { persist: true });
  /* Sample habits follow the new language while the demo is active. */
  localizeDemoHabits(S, S.locale);
  saveState(S);
  $('templates').innerHTML = '';
  renderAll();
});
$('reminderTime').addEventListener('change', function () {
  S.reminderTime = this.value || '09:00';
  reminderFired = '';
  saveState(S);
  if (S.reminderOn) toast(t('data.reminderEnabled', { time: S.reminderTime }));
});
function handleBackupFile(text) {
  $('bk').value = text;
  const next = parseBackup(text);
  toast(next ? t('data.importConfirm') : t('data.invalid'));
}
$('importFile').addEventListener('change', function () {
  const file = this.files && this.files[0];
  if (!file) return;
  if (typeof file.text === 'function') {
    file.text().then(handleBackupFile).catch(() => toast(t('data.invalid')));
  } else {
    const reader = new FileReader();
    reader.onload = () => handleBackupFile(String(reader.result || ''));
    reader.onerror = () => toast(t('data.invalid'));
    reader.readAsText(file);
  }
  this.value = '';
});
$('hform').addEventListener('submit', saveHabit);
window.addEventListener('hashchange', route);
window.addEventListener('resize', () => {
  clearTimeout(window.__hfResize);
  window.__hfResize = setTimeout(() => {
    if (UI.tab === 'progress') renderHeat();
    if (UI.tab === 'habits' && tplPageSize() !== tplSeenSize) renderTemplates();
  }, 180);
});
document.addEventListener('pointerover', (event) => {
  const tipped = event.target.closest && event.target.closest('[data-tip]');
  if (tipped && tipped.getAttribute('data-tip')) showTip(tipped);
});
document.addEventListener('pointerout', (event) => {
  if (event.target.closest && event.target.closest('[data-tip]')) hideTip();
});
document.addEventListener('focusin', (event) => {
  const tipped = event.target.closest && event.target.closest('[data-tip]');
  if (tipped && tipped.getAttribute('data-tip')) { lastFocus = tipped; showTip(tipped); }
});
document.addEventListener('focusout', () => { lastFocus = null; hideTip(); });
document.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' || event.key === ' ') {
    const row = event.target.closest && event.target.closest('.prow[data-a="habitCal"]');
    if (row) { event.preventDefault(); row.click(); return; }
  }
  if (event.key !== 'Escape') return;
  if (!$('modal').hidden) closeModal();
  else hideTip();
});

/* ---------- Boot ---------- */
(async function boot() {
  try {
    S = await loadState();
  } catch (_) {
    S = defaultState();
    toast(t('storage.error'));
  }
  syncLocalePreference();
  /* First visit shows the demo; older demo snapshots upgrade to the complete v8 history. */
  if (isPristine(S) && !hasStartedFresh()) {
    S = buildDemoState(demoPreferences());
    clearStartedFresh();
    saveState(S);
  } else if (S.isDemo && Number(S.demoVersion || 0) < DEMO_VERSION) {
    const keptTemplates = (S.templates || []).slice();
    S = buildDemoState(demoPreferences());
    S.templates = keptTemplates; /* refreshing the sample never deletes user-made templates */
    saveState(S);
  }
  UI.quick = hasQuickParam(); /* ?view=today opens the compact check-in directly */
  document.documentElement.classList.toggle('quick-mode', UI.quick);
  if (UI.quick) { UI.tab = 'today'; UI.view = todayKey(); }
  renderAll();
  route();
  checkReminder();
  setInterval(checkReminder, 30000);
  registerServiceWorker();
})();

/* HabitForge persistence: IndexedDB first, localStorage migration + safety mirror. */

export const DB_NAME = 'habitforge';
export const DB_VERSION = 1;
export const STORE_NAME = 'state';
export const STATE_KEY = 'root';
export const PALETTE = ['#f2766b', '#f2b45e', '#b6dc6a', '#5fd6a0', '#62b8f0', '#9aa8ff', '#c08cf0', '#f07fb4'];
export const PARTS = ['morning', 'afternoon', 'evening', 'anytime'];
export const FREQS = ['daily', 'specific', 'times'];
export const HABIT_TYPES = ['check', 'count', 'avoid'];
export const FRICTION_REASONS = ['tired', 'time', 'forgot', 'unexpected', 'stress', 'note'];
export const STATUSES = ['active', 'paused', 'archived'];
export const LEGACY_KEYS = ['habitforge.v2', 'habitforge.v1', 'constancia.v1'];
/* Meta-preference: survives clearAll() so the demo is not silently reloaded. */
export const FRESH_KEY = 'habitforge.startedFresh';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
let dbPromise = null;
let memoryState = null;
let writeQueue = Promise.resolve();

function safeGet(key) {
  try { return localStorage.getItem(key); } catch (_) { return null; }
}
function safeSet(key, value) {
  try { localStorage.setItem(key, value); return true; } catch (_) { return false; }
}
function safeRemove(key) {
  try { localStorage.removeItem(key); } catch (_) { /* unavailable */ }
}

export function hasStartedFresh() { return safeGet(FRESH_KEY) === '1'; }
export function markStartedFresh() { safeSet(FRESH_KEY, '1'); }
export function clearStartedFresh() { safeRemove(FRESH_KEY); }

function makeId() {
  return 'h' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}
function uniqueId(id, used) {
  return typeof id === 'string' && id && !used.has(id) ? id : makeId();
}
/* A rescue goal only makes sense for counters and must sit below the real target. */
function cleanRescue(value, target) {
  const n = Math.round(Number(value) || 0);
  return n > 0 && n < target ? n : 0;
}

export function defaultState() {
  return {
    version: 2,
    habits: [],
    templates: [],
    logs: {},
    notes: {},
    frictions: {},
    relapses: {},
    restDays: {},
    shieldDays: {},
    shields: 0,
    shieldMilestones: {},
    locale: safeGet('habitforge.locale') || 'en',
    accent: 'ember',
    reminderOn: false,
    reminderTime: '09:00',
    hideExamples: false,
    isDemo: false,
    demoLocale: '',
    demoVersion: 0
  };
}

/* Normalize any stored/imported payload into a safe v2 state. */
export function cleanState(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.habits) || !raw.logs || typeof raw.logs !== 'object') return null;
  const base = defaultState();
  const used = new Set();
  const habits = [];

  raw.habits.forEach((h) => {
    if (!h || typeof h.name !== 'string') return;
    let created = typeof h.created === 'string' && DATE_RE.test(h.created) ? h.created : todayKey();
    const days = Array.isArray(h.days)
      ? h.days.map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 6)
      : [0, 1, 2, 3, 4, 5, 6];
    const cleanDays = days.filter((n, i) => days.indexOf(n) === i).sort((a, b) => a - b);
    const freq = FREQS.indexOf(h.freq) >= 0 ? h.freq : (cleanDays.length === 7 || !cleanDays.length ? 'daily' : 'specific');
    let part = typeof h.part === 'string' ? h.part : 'morning';
    if (part === 'night') part = 'evening';
    if (PARTS.indexOf(part) < 0) part = 'morning';
    const type = HABIT_TYPES.indexOf(h.type) >= 0 ? h.type
      : (h.target != null && Number(h.target) > 1) ? 'count' : 'check';
    const target = Math.max(1, Math.min(9999, Math.round(Number(h.target) || 1)));
    const status = STATUSES.indexOf(h.status) >= 0 ? h.status : 'active';
    const id = uniqueId(h.id, used);
    used.add(id);
    habits.push({
      id,
      name: h.name.trim().slice(0, 60) || 'Habit',
      icon: typeof h.icon === 'string' ? h.icon.trim().slice(0, 4) : '',
      color: /^#[0-9a-f]{6}$/i.test(h.color) ? h.color.toLowerCase() : PALETTE[5],
      type,
      target: type === 'count' ? target : 1,
      rescueGoal: type === 'count' ? cleanRescue(h.rescueGoal, target) : 0,
      unit: typeof h.unit === 'string' ? h.unit.trim().slice(0, 14) : '',
      freq,
      days: freq === 'daily' ? [0, 1, 2, 3, 4, 5, 6] : (cleanDays.length ? cleanDays : [0, 1, 2, 3, 4]),
      times: Math.max(1, Math.min(7, Math.round(Number(h.times) || 3))),
      part,
      created,
      status,
      statusAt: typeof h.statusAt === 'string' && DATE_RE.test(h.statusAt) ? h.statusAt : created,
      example: !!h.example || !!h.ex,
      demoKey: typeof h.demoKey === 'string' ? h.demoKey.slice(0, 40) : '',
      template: typeof h.template === 'string' ? h.template.slice(0, 40) : ''
    });
  });

  /* User-saved templates are first-class offline data, like habits. */
  const templates = [];
  if (Array.isArray(raw.templates)) {
    const usedTemplates = new Set();
    raw.templates.forEach((item) => {
      if (!item || typeof item.name !== 'string') return;
      const tplFreq = FREQS.indexOf(item.freq) >= 0 ? item.freq : 'daily';
      const tplDays = Array.isArray(item.days)
        ? item.days.map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 6)
        : [0, 1, 2, 3, 4, 5, 6];
      const cleanTplDays = tplDays.filter((n, i) => tplDays.indexOf(n) === i).sort((a, b) => a - b);
      const tplPart = PARTS.indexOf(item.part) >= 0 ? item.part : 'morning';
      const tplType = HABIT_TYPES.indexOf(item.type) >= 0 ? item.type : 'check';
      const id = uniqueId(item.id, usedTemplates);
      usedTemplates.add(id);
      templates.push({
        id,
        name: item.name.trim().slice(0, 60) || 'Template',
        icon: typeof item.icon === 'string' ? item.icon.trim().slice(0, 4) : '',
        color: /^#[0-9a-f]{6}$/i.test(item.color) ? item.color.toLowerCase() : PALETTE[5],
        type: tplType,
        target: tplType === 'count' ? Math.max(1, Math.min(9999, Math.round(Number(item.target) || 1))) : 1,
        rescueGoal: tplType === 'count'
          ? cleanRescue(item.rescueGoal, Math.max(1, Math.min(9999, Math.round(Number(item.target) || 1))))
          : 0,
        unit: typeof item.unit === 'string' ? item.unit.trim().slice(0, 14) : '',
        freq: tplFreq,
        days: tplFreq === 'daily' ? [0, 1, 2, 3, 4, 5, 6] : (cleanTplDays.length ? cleanTplDays : [0, 1, 2, 3, 4]),
        times: Math.max(1, Math.min(7, Math.round(Number(item.times) || 3))),
        part: tplPart,
        created: typeof item.created === 'string' && DATE_RE.test(item.created) ? item.created : todayKey()
      });
    });
  }

  const logs = {};
  Object.keys(raw.logs).forEach((k) => {
    if (!DATE_RE.test(k)) return;
    const entry = raw.logs[k];
    const obj = {};
    if (Array.isArray(entry)) {
      entry.forEach((id) => { if (used.has(id)) obj[id] = 1; });
    } else if (entry && typeof entry === 'object') {
      Object.keys(entry).forEach((id) => {
        if (!used.has(id)) return;
        const n = Number(entry[id]);
        if (Number.isFinite(n) && n > 0) obj[id] = Math.min(9999, n);
      });
    }
    if (Object.keys(obj).length) logs[k] = obj;
  });

  function dateMap(value) {
    const out = {};
    if (!value || typeof value !== 'object') return out;
    Object.keys(value).forEach((k) => {
      if (!DATE_RE.test(k) || !value[k]) return;
      if (typeof value[k] === 'object') out[k] = true;
      else if (value[k] === true || value[k] === 1) out[k] = true;
    });
    return out;
  }
  const notes = {};
  if (raw.notes && typeof raw.notes === 'object') {
    Object.keys(raw.notes).forEach((k) => {
      if (!DATE_RE.test(k) || !raw.notes[k] || typeof raw.notes[k] !== 'object') return;
      const n = {};
      Object.keys(raw.notes[k]).forEach((id) => {
        const val = raw.notes[k][id];
        if (typeof val === 'string' && val.trim()) n[id] = val.slice(0, 2000);
      });
      if (Object.keys(n).length) notes[k] = n;
    });
  }

  /* One friction entry per habit and day: a one-tap reason plus an optional note. */
  const frictions = {};
  if (raw.frictions && typeof raw.frictions === 'object') {
    Object.keys(raw.frictions).forEach((k) => {
      if (!DATE_RE.test(k) || !raw.frictions[k] || typeof raw.frictions[k] !== 'object') return;
      const entries = {};
      Object.keys(raw.frictions[k]).forEach((id) => {
        const entry = raw.frictions[k][id];
        if (!used.has(id) || !entry || typeof entry !== 'object') return;
        const reason = FRICTION_REASONS.indexOf(entry.reason) >= 0 ? entry.reason : 'note';
        const note = typeof entry.note === 'string' ? entry.note.trim().slice(0, 2000) : '';
        if (reason === 'note' && !note) return;
        entries[id] = { reason, note };
      });
      if (Object.keys(entries).length) frictions[k] = entries;
    });
  }
  /* Relapses are only meaningful for avoid/limit habits. */
  const relapses = {};
  if (raw.relapses && typeof raw.relapses === 'object') {
    Object.keys(raw.relapses).forEach((k) => {
      if (!DATE_RE.test(k) || !raw.relapses[k] || typeof raw.relapses[k] !== 'object') return;
      const entries = {};
      Object.keys(raw.relapses[k]).forEach((id) => {
        if (used.has(id) && raw.relapses[k][id]) entries[id] = true;
      });
      if (Object.keys(entries).length) relapses[k] = entries;
    });
  }

  const locale = typeof raw.locale === 'string' && /^[a-z]{2}$/.test(raw.locale) ? raw.locale : base.locale;
  const accent = ['ember', 'verdant', 'cobalt'].indexOf(raw.accent) >= 0 ? raw.accent : 'ember';
  const time = typeof raw.reminderTime === 'string' && /^\d{2}:\d{2}$/.test(raw.reminderTime) ? raw.reminderTime : '09:00';

  return {
    version: 2,
    habits,
    templates,
    logs,
    notes,
    frictions,
    relapses,
    restDays: dateMap(raw.restDays),
    shieldDays: dateMap(raw.shieldDays),
    shields: Math.max(0, Math.min(99, Math.round(Number(raw.shields) || 0))),
    shieldMilestones: dateMap(raw.shieldMilestones),
    locale,
    accent,
    reminderOn: !!raw.reminderOn,
    reminderTime: time,
    hideExamples: !!raw.hideExamples || !!raw.hideEx,
    isDemo: !!raw.isDemo,
    demoLocale: typeof raw.demoLocale === 'string' && /^[a-z]{2}$/.test(raw.demoLocale) ? raw.demoLocale : '',
    demoVersion: Math.max(0, Math.min(999, Math.round(Number(raw.demoVersion) || 0)))
  };
}

function todayKey() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}

export function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('IndexedDB unavailable')); return; }
    let req;
    try { req = indexedDB.open(DB_NAME, DB_VERSION); } catch (err) { reject(err); return; }
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Could not open IndexedDB'));
    req.onblocked = () => reject(new Error('IndexedDB blocked'));
  }).catch((err) => {
    dbPromise = null;
    throw err;
  });
  return dbPromise;
}

function idbGet() {
  return openDB().then((db) => new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(STATE_KEY);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error || new Error('Read failed'));
  }));
}

function idbPut(state) {
  return openDB().then((db) => new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(state, STATE_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Write failed'));
    tx.onabort = () => reject(tx.error || new Error('Write aborted'));
  }));
}

export function migrateFromLocalStorage() {
  for (const key of LEGACY_KEYS) {
    const text = safeGet(key);
    if (!text) continue;
    try {
      const state = cleanState(JSON.parse(text));
      if (state) return state;
    } catch (_) { /* ignore corrupt legacy payload */ }
  }
  return null;
}

function readMirror() {
  const text = safeGet('habitforge.v2');
  if (!text) return null;
  try { return cleanState(JSON.parse(text)); } catch (_) { return null; }
}

export async function loadState() {
  if (memoryState) return memoryState;
  let state = null;
  try { state = cleanState(await idbGet()); } catch (_) { /* fallback below */ }
  if (!state) state = readMirror();
  if (!state) state = migrateFromLocalStorage();
  if (!state) state = defaultState();
  memoryState = state;
  safeSet('habitforge.v2', JSON.stringify(state));
  return state;
}

export function saveState(state) {
  memoryState = state;
  safeSet('habitforge.v2', JSON.stringify(state));
  writeQueue = writeQueue
    .then(() => idbPut(state))
    .catch(() => { /* localStorage mirror already holds the data */ });
  return writeQueue;
}

export async function clearAll() {
  memoryState = defaultState();
  /* FRESH_KEY is deliberately kept: it records the user's choice to start clean. */
  LEGACY_KEYS.forEach(safeRemove);
  safeRemove('habitforge.v2');
  writeQueue = Promise.resolve();
  try {
    const db = await openDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(STATE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Delete failed'));
    });
    db.close();
    dbPromise = null;
    await new Promise((resolve) => {
      const req = indexedDB.deleteDatabase(DB_NAME);
      req.onsuccess = resolve;
      req.onerror = resolve;
      req.onblocked = resolve;
    });
  } catch (_) { /* IndexedDB may be unavailable; mirrors were removed */ }
  return memoryState;
}

export function exportJSON(state) {
  return JSON.stringify({ ...state, version: 2, exportedAt: new Date().toISOString() }, null, 2);
}

export function parseBackup(text) {
  try { return cleanState(JSON.parse(text)); } catch (_) { return null; }
}

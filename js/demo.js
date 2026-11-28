/* HabitForge demo data: deterministic, relative to today, 100% offline. */
import { I18N } from './i18n.js';
import { defaultState, cleanState, PALETTE } from './storage.js';

const t = (key) => I18N.t(key);
const pad = (n) => String(n).padStart(2, '0');
const keyOf = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const parseKey = (k) => { const p = k.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); };
const addDays = (d, n) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() + n); return x; };
const wd = (d) => (d.getDay() + 6) % 7;
const startOfWeek = (d) => addDays(d, -wd(d));
const cap = (s) => s ? s.charAt(0).toLocaleUpperCase() + s.slice(1) : s;

const ALL_WEEK = [0, 1, 2, 3, 4, 5, 6];
/* Bump this when the sample history changes so an already-loaded demo refreshes. */
export const DEMO_VERSION = 10;

/**
 * `streak` is the number of consecutive scheduled days that end the active run.
 * `endAge: 1` leaves today pending while the run stays alive through yesterday.
 * The planned values cover every forge rank, including a 105-day Forged habit.
 */
const SPECS = [
  { key: 'water', color: PALETTE[4], type: 'count', target: 8, rescueGoal: 3, rescueAges: [9, 26], freq: 'daily', days: ALL_WEEK, times: 3, part: 'morning', createdAgo: 115, streak: 65, endAge: 1, todayValue: 5 },
  { key: 'read', color: PALETTE[3], type: 'check', target: 1, linkTo: 'water', freq: 'daily', days: ALL_WEEK, times: 3, part: 'evening', createdAgo: 112, streak: 34 },
  { key: 'train', color: PALETTE[0], type: 'check', target: 1, freq: 'specific', days: [0, 2, 4], times: 3, part: 'afternoon', createdAgo: 104, streak: 16 },
  { key: 'detox', color: PALETTE[6], type: 'check', target: 1, freq: 'times', days: ALL_WEEK, times: 5, part: 'evening', createdAgo: 98, streak: 7, endAge: 1 },
  { key: 'journal', color: PALETTE[5], type: 'check', target: 1, freq: 'daily', days: ALL_WEEK, times: 3, part: 'evening', createdAgo: 117, streak: 105, forged: true },
  { key: 'stretch', color: PALETTE[2], type: 'check', target: 1, freq: 'daily', days: ALL_WEEK, times: 3, part: 'morning', createdAgo: 119, streak: 47 },
  { key: 'noSugar', color: PALETTE[0], type: 'avoid', target: 1, freq: 'daily', days: ALL_WEEK, times: 3, part: 'anytime', createdAgo: 96, streak: 21 }
];

const REFLECTIONS = [1, 2, 3, 5, 8].map((age, i) => ({ age, key: 'demo.reflection' + (i + 1) }));

/* Friction is attached only to genuinely unmet slots outside the active runs. */
const FRICTION_PLAN = [
  { key: 'journal', reason: 'time', noteKey: 'demo.friction1' },
  { key: 'water', reason: 'time' },
  { key: 'train', reason: 'unexpected', noteKey: 'demo.friction2' },
  { key: 'stretch', reason: 'stress', noteKey: 'demo.friction3' },
  { key: 'read', reason: 'time' },
  { key: 'detox', reason: 'forgot' },
  { key: 'noSugar', reason: 'unexpected', relapse: true },
  { key: 'water', reason: 'tired' },
  { key: 'read', reason: 'stress' },
  { key: 'journal', reason: 'time' }
];

const FRICTION_REASONS = ['tired', 'time', 'forgot', 'unexpected', 'stress', 'note'];

/* Small deterministic hash: the same day always gets the same realistic mix. */
function hash(a, b, c) {
  let x = (a * 374761393 + b * 668265263 + c * 1442695041) | 0;
  x = Math.imul(x ^ (x >>> 13), 1274126177);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

function habitName(key) { return t('demo.habit' + cap(key)); }
function habitIcon(key) { return t('demo.icon' + cap(key)); }
function habitUnit(key) { return key === 'water' ? t('demo.unitWater') : ''; }

export function localizeDemoHabits(state, locale) {
  if (!state || !state.isDemo || !Array.isArray(state.habits)) return false;
  const code = /^[a-z]{2}$/.test(locale || '') ? locale : I18N.locale;
  state.demoLocale = code;
  let changed = false;
  state.habits.forEach((h) => {
    if (!h.demoKey) return;
    const name = habitName(h.demoKey);
    const icon = habitIcon(h.demoKey);
    const unit = habitUnit(h.demoKey);
    if (name !== h.name || icon !== h.icon || unit !== h.unit) changed = true;
    h.name = name;
    h.icon = icon;
    h.unit = unit;
  });
  return changed;
}

/* Every scheduled slot of a habit, oldest first. Rest days and shields are never slots. */
function forwardSlots(h, spec, base, protectedDays) {
  const slots = [];
  const weekSeen = Object.create(null);
  for (let age = spec.createdAgo; age >= 0; age--) {
    const day = addDays(base, -age);
    const k = keyOf(day);
    if (protectedDays[k]) continue;
    if (h.freq === 'specific' && h.days.indexOf(wd(day)) < 0) continue;
    if (h.freq === 'times') {
      const weekKey = keyOf(startOfWeek(day));
      const seen = weekSeen[weekKey] || 0;
      if (seen >= h.times) continue;
      weekSeen[weekKey] = seen + 1;
    }
    slots.push({ age, k });
  }
  return slots;
}

/* The slot immediately before the run is the deliberate break that resets it. */
function streakPlan(h, spec, base, protectedDays) {
  const slots = forwardSlots(h, spec, base, protectedDays);
  const lastAge = Math.max(spec.endAge || 0, h.type === 'avoid' ? 1 : 0);
  const counted = slots.filter((slot) => slot.age >= lastAge).reverse();
  const kept = counted.slice(0, spec.streak);
  const broken = counted[spec.streak] || null;
  return {
    slotKeys: new Set(slots.map((slot) => slot.k)),
    streakKeys: new Set(kept.map((slot) => slot.k)),
    breakKey: broken ? broken.k : null
  };
}

/**
 * Build a complete, realistic state. Preferences are preserved when the user
 * loads the demo manually; translations follow the currently active locale.
 */
export function buildDemoState(prefs = {}) {
  const locale = /^[a-z]{2}$/.test(prefs.locale || '') ? prefs.locale : I18N.locale;
  const state = defaultState();
  state.isDemo = true;
  state.demoLocale = locale;
  state.demoVersion = DEMO_VERSION;
  state.locale = locale;
  if (['ember', 'verdant', 'cobalt'].indexOf(prefs.accent) >= 0) state.accent = prefs.accent;
  if (/^\d{2}:\d{2}$/.test(prefs.reminderTime || '')) state.reminderTime = prefs.reminderTime;
  state.reminderOn = !!prefs.reminderOn;

  const base = parseKey(keyOf(new Date()));
  const specByKey = Object.create(null);
  SPECS.forEach((s) => { specByKey[s.key] = s; });

  state.habits = SPECS.map((s) => ({
    id: 'demo-' + s.key,
    name: habitName(s.key),
    icon: habitIcon(s.key),
    color: s.color,
    type: s.type,
    target: s.type === 'count' ? s.target : 1,
    rescueGoal: s.type === 'count' ? (s.rescueGoal || 0) : 0,
    unit: habitUnit(s.key),
    freq: s.freq,
    days: s.days.slice(),
    times: s.times,
    part: s.part,
    created: keyOf(addDays(base, -s.createdAgo)),
    status: 'active',
    statusAt: keyOf(addDays(base, -s.createdAgo)),
    example: false,
    demoKey: s.key
  }));

  /* Rest days and used shields sit inside the runs and preserve them. */
  [34, 71].forEach((age) => { state.restDays[keyOf(addDays(base, -age))] = true; });
  [18, 52].forEach((age) => { state.shieldDays[keyOf(addDays(base, -age))] = true; });
  [21, 49].forEach((age) => { state.shieldMilestones[keyOf(addDays(base, -age))] = true; });
  state.shields = 2;

  const protectedDays = { ...state.restDays, ...state.shieldDays };
  const plans = Object.create(null);
  state.habits.forEach((h) => { plans[h.id] = streakPlan(h, specByKey[h.demoKey], base, protectedDays); });

  const missedByKey = Object.create(null);
  const allMissed = [];
  const maxAge = SPECS.reduce((n, s) => Math.max(n, s.createdAgo), 0);
  for (let age = maxAge; age >= 0; age--) {
    const day = addDays(base, -age);
    const k = keyOf(day);
    const dayLogs = {};

    state.habits.forEach((h, i) => {
      const plan = plans[h.id];
      if (!plan.slotKeys.has(k)) return;
      const spec = specByKey[h.demoKey];
      const inRun = plan.streakKeys.has(k);
      const isBreak = plan.breakKey === k;
      const todayPartial = age === 0 && !inRun && typeof spec.todayValue === 'number';
      let complete = inRun;
      if (!inRun && !isBreak && !todayPartial && age > 0) {
        if (spec.linkTo) {
          /* A real, data-driven link: the driver's success lifts this habit's rate. */
          const driver = specByKey[spec.linkTo];
          const driverValue = dayLogs['demo-' + spec.linkTo] || 0;
          const driverMet = !!driver && driverValue >= (driver.target || 1);
          complete = hash(age, i, 7) < (driverMet ? 0.97 : 0.42);
        } else {
          const chance = age > 80 ? 0.72 : age > 40 ? 0.82 : 0.9;
          complete = hash(age, i, 7) < chance;
        }
      }

      if (h.type === 'avoid') {
        if (!complete) {
          if (!state.relapses[k]) state.relapses[k] = {};
          state.relapses[k][h.id] = true;
          const miss = { k, age, h };
          (missedByKey[h.demoKey] || (missedByKey[h.demoKey] = [])).push(miss);
          allMissed.push(miss);
        }
        return;
      }

      if (todayPartial) {
        dayLogs[h.id] = spec.todayValue;
        return;
      }
      if (!complete) {
        const miss = { k, age, h };
        (missedByKey[h.demoKey] || (missedByKey[h.demoKey] = [])).push(miss);
        allMissed.push(miss);
        return;
      }

      const fullValue = inRun || hash(age, i, 11) < 0.85;
      const rescueAge = h.rescueGoal && spec.rescueAges && spec.rescueAges.indexOf(age) >= 0;
      dayLogs[h.id] = h.type === 'count'
        ? (rescueAge ? h.rescueGoal : fullValue ? h.target : Math.max(2, h.target - 2))
        : 1;
    });

    if (Object.keys(dayLogs).length) state.logs[k] = dayLogs;
  }

  /* Ten friction records on real misses; none lands inside an active run. */
  const usedMisses = new Set();
  FRICTION_PLAN.forEach((plan) => {
    const own = missedByKey[plan.key] || [];
    const candidates = own.concat(allMissed)
      .filter((miss) => !usedMisses.has(miss.k + '|' + miss.h.id))
      .sort((a, b) => a.age - b.age);
    if (!candidates.length) return;
    const pick = candidates[0];
    usedMisses.add(pick.k + '|' + pick.h.id);
    if (!FRICTION_REASONS.includes(plan.reason)) return;
    if (!state.frictions[pick.k]) state.frictions[pick.k] = {};
    state.frictions[pick.k][pick.h.id] = {
      reason: plan.reason,
      note: plan.noteKey ? t(plan.noteKey) : ''
    };
    if (plan.relapse && pick.h.type === 'avoid') {
      if (!state.relapses[pick.k]) state.relapses[pick.k] = {};
      state.relapses[pick.k][pick.h.id] = true;
    }
  });

  /* Five short reflections on recent days, plus two per-habit notes. */
  REFLECTIONS.forEach((r) => {
    const k = keyOf(addDays(base, -r.age));
    if (!state.notes[k]) state.notes[k] = {};
    state.notes[k]._day = t(r.key);
  });
  [[4, 'water', 'demo.noteWater'], [6, 'journal', 'demo.noteJournal']].forEach(([age, key, textKey]) => {
    const k = keyOf(addDays(base, -age));
    if (!state.notes[k]) state.notes[k] = {};
    state.notes[k]['demo-' + key] = t(textKey);
  });

  return cleanState(state) || state;
}

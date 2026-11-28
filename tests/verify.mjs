/* HabitForge v11 — dependency-free static + demo-data checks. Run: node tests/verify.mjs */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok: !!ok });
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' — ' + detail : ''));
}
function objectAfter(marker, text) {
  const start = text.indexOf(marker);
  if (start < 0) throw new Error('Missing ' + marker);
  const open = text.indexOf('{', start);
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    if (text[i] === '{') depth++;
    else if (text[i] === '}') {
      depth--;
      if (depth === 0) return Function('return ' + text.slice(open, i + 1))();
    }
  }
  throw new Error('Unbalanced ' + marker);
}

const i18n = read('js/i18n.js');
const added = objectAfter('const ADDED = {', i18n);
const v6 = objectAfter('const V6 = {', i18n);
const v7 = objectAfter('const V7 = {', i18n);
const v8 = objectAfter('const V8 = {', i18n);
const v9 = objectAfter('const V9 = {', i18n);
const v10 = objectAfter('const V10 = {', i18n);
const dicts = {};
for (const code of ['en', 'es', 'pt', 'fr', 'de', 'it', 'ja', 'ko']) {
  dicts[code] = {
    ...objectAfter('const ' + code.toUpperCase() + ' = {', i18n),
    ...(added[code] || {}),
    ...(v6[code] || {}),
    ...(v7[code] || {}),
    ...(v8[code] || {}),
    ...(v9[code] || {}),
    ...(v10[code] || {})
  };
}
const keys = Object.keys(dicts.en).sort();
let parity = true;
for (const code of Object.keys(dicts)) {
  const own = Object.keys(dicts[code]).sort();
  const missing = keys.filter((k) => !own.includes(k));
  const extra = own.filter((k) => !keys.includes(k));
  const empty = keys.filter((k) => !dicts[code][k]);
  if (missing.length || extra.length || empty.length) {
    parity = false;
    console.log('  ' + code, { missing, extra, empty });
  }
}
check('exact key parity across 8 locales (' + keys.length + ' keys)', parity);

const voseoForms = [
  'Encadená', 'Registrá', 'Planeá', 'Mantené', 'Seguí', 'Tocá',
  'copiá', 'pegala', 'restaurala', 'elegí', 'creá', 'marcá'
];
check('Spanish dictionary uses neutral Spanish (no voseo)',
  !Object.values(dicts.es).some((value) => voseoForms.some((form) => String(value).includes(form))));

const used = new Set();
for (const file of ['js/app.js', 'js/demo.js']) {
  const source = read(file);
  for (const match of source.matchAll(/\bt\(\s*'([a-z][A-Za-z0-9.]+)'/g)) used.add(match[1]);
}
const resolved = (key) => Object.prototype.hasOwnProperty.call(dicts.en, key) ||
  keys.some((known) => known.startsWith(key));
const unknown = [...used].filter((key) => !resolved(key));
check('every literal i18n key resolves in English', unknown.length === 0, unknown.join(', '));

const sw = read('sw.js');
check('service worker is habitforge-v11', /const VERSION = 'habitforge-v11'/.test(sw));
const shellList = sw.match(/const SHELL = \[([\s\S]*?)\];/)[1];
const files = [...shellList.matchAll(/'\.\/([^']+)'/g)].map((m) => m[1]);
const missingFiles = files.filter((file) => file && !fs.existsSync(path.join(root, file)));
check('cached shell has no missing files', missingFiles.length === 0, missingFiles.join(', '));

const app = read('js/app.js');
const demo = read('js/demo.js');
const storage = read('js/storage.js');
check('avoid card renders the relapse action only in the button row',
  !/habit-meter[\s\S]{0,160}t\('today\.relapse'\)/.test(app) &&
  /data-a="noteToggle"/.test(app) && /data-a="relapseAsk"/.test(app) && /data-a="friction"/.test(app));
check('demo sample notes never echo the relapse action label',
  !/(?:noteKey|demo\.note)[^\n]*(?:reca|relapse)/i.test(demo));
check('schema stores frictions, relapses and custom templates',
  /frictions: \{\}/.test(storage) && /relapses: \{\}/.test(storage) && /templates: \[\]/.test(storage));
check('avoid is a valid stored type', /HABIT_TYPES = \[[^\]]*'avoid'/.test(storage));
check('five distinct SVG forge emblems',
  /forgeEmblem\(level\.key\)/.test(app) &&
  ['spark', 'bronze', 'iron', 'steel', 'forged'].every((level) => app.includes(level + ': {')) &&
  /linearGradient/.test(app) && /feGaussianBlur/.test(app));
check('six one-tap avoid / limit templates',
  /AVOID_TEMPLATE_IDS = \[([^\]]+)\]/.test(app) &&
  ['noSugar', 'noSocial', 'noSmoke', 'noJunkFood', 'noScreens', 'noImpulseBuy']
    .every((id) => app.includes(id)));
check('complete demo friction plan and visible avoid habit',
  /FRICTION_PLAN = \[/.test(demo) && /DEMO_VERSION = 10/.test(demo) && /type: 'avoid'/.test(demo));
check('forge ranks derive from the active streak on Hoy and Progreso',
  /function forgeLevel\(currentStreak\)/.test(app) &&
  /forgeLevel\(st\.current\)/.test(app) &&
  /forgeLevel\(stats\.current\)/.test(app) &&
  /forgeBadge\(h, st\)/.test(app) &&
  /forgeTrack\(h, st\)/.test(app) &&
  /t\('forge\.badgeDays'/.test(app));
check('water template is counter-only with a localized default unit',
  /id: 'water'[^\n]*type: 'count'[^\n]*unitKey: 'habits\.unitWater'/.test(app) &&
  (app.match(/id: 'water'/g) || []).length === 1 &&
  /function templateUnit/.test(app) &&
  !/AVOID_TEMPLATE_IDS = \[[^\]]*water/.test(app) &&
  Object.values(dicts).every((d) => d['habits.tplWater'] && !/\d/.test(d['habits.tplWater']) && !!d['habits.unitWater']));
check('habit dropdown placeholder follows the selected type in every locale',
  /HABIT_PLACEHOLDERS/.test(app) && /t\(HABIT_PLACEHOLDERS\[F\.type\]/.test(app) &&
  ['habits.selectCheck', 'habits.selectCount', 'habits.selectAvoid']
    .every((key) => Object.values(dicts).every((d) => !!d[key])));

/* Exercise the real demo generator offline and read its live streaks. */
globalThis.localStorage = globalThis.localStorage || { getItem: () => null, setItem() {}, removeItem() {} };
const demoModule = await import('../js/demo.js');
const demoState = demoModule.buildDemoState({ locale: 'en' });
const pad = (n) => String(n).padStart(2, '0');
const keyOf = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const parseKey = (k) => { const p = k.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); };
const addDays = (d, n) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() + n); return x; };
const wd = (d) => (d.getDay() + 6) % 7;
const startOfWeek = (d) => addDays(d, -wd(d));
function demoStreak(state, h) {
  const protectedDay = (k) => !!(state.restDays[k] || state.shieldDays[k]);
  const scheduled = (k) => k >= h.created && !protectedDay(k) &&
    !(h.status !== 'active' && k >= h.statusAt) &&
    (h.freq !== 'specific' || h.days.indexOf(wd(parseKey(k))) >= 0);
  const metCore = (k) => {
    if (h.type === 'avoid') return !(state.relapses[k] && state.relapses[k][h.id]);
    const value = state.logs[k] && state.logs[k][h.id] ? Number(state.logs[k][h.id]) : 0;
    return value >= Math.max(1, h.target || 1);
  };
  const dueOn = (k) => {
    if (!scheduled(k)) return false;
    if (h.freq !== 'times') return true;
    let count = 0;
    for (let d = startOfWeek(parseKey(k)); keyOf(d) <= k; d = addDays(d, 1)) {
      const day = keyOf(d);
      if (scheduled(day) && metCore(day)) count++;
    }
    return count < h.times;
  };
  const isMet = (k) => dueOn(k) && metCore(k);
  const isRescue = (k) => {
    if (h.type !== 'count' || !h.rescueGoal || h.rescueGoal >= Math.max(1, h.target || 1)) return false;
    const value = state.logs[k] && state.logs[k][h.id] ? Number(state.logs[k][h.id]) : 0;
    return dueOn(k) && value >= h.rescueGoal && value < Math.max(1, h.target || 1);
  };
  let run = 0, best = 0, total = 0;
  const tk = keyOf(new Date());
  for (let d = parseKey(h.created), k = keyOf(d); k <= tk; d = addDays(d, 1), k = keyOf(d)) {
    if (h.type === 'avoid' && k === tk) continue;
    if (!dueOn(k)) continue;
    if (isMet(k)) { run++; total++; if (run > best) best = run; }
    else if (isRescue(k)) { /* the minimum goal holds the chain without a shield */ }
    else if (k !== tk) run = 0;
  }
  return { current: run, best, total };
}
const streaks = Object.fromEntries(demoState.habits.map((h) => [h.demoKey, demoStreak(demoState, h)]));
const forgeTier = (n) => n >= 100 ? 'forged' : n >= 60 ? 'steel' : n >= 30 ? 'iron' : n >= 14 ? 'bronze' : n >= 3 ? 'spark' : '';
const tiers = Object.keys(streaks).map((key) => forgeTier(streaks[key].current));
check('demo shows all five forge ranks from active streaks',
  ['spark', 'bronze', 'iron', 'steel', 'forged'].every((tier) => tiers.includes(tier)), tiers.join(','));
check('demo journal has a 105+ day current streak with Forged rank',
  streaks.journal.current >= 105 && forgeTier(streaks.journal.current) === 'forged',
  streaks.journal.current + ' consecutive days');
check('demo version auto-upgrades stored snapshots', demoModule.DEMO_VERSION === 10);

const html = read('index.html');
check('new UI containers exist', [
  'id="tplcats"', 'id="frbody"', 'id="modal"', 'data-v="avoid"',
  'id="tplToggle"', 'id="tplPanel"', 'id="avoidTpl"', 'id="avoidTplList"', 'id="fsaveTemplate"'
].every((token) => html.includes(token)));
const css = read('css/styles.css');
check('no clipped or hyphenated mobile text',
  !/text-overflow:\s*ellipsis/.test(css) && /hyphens:\s*none/.test(css) && !/\.forge-badge[^}]*white-space:\s*nowrap/.test(css));

const compactCss = (css.match(/\.templates\.compact\s*\{([\s\S]*?)\}/) || [])[1] || '';
check('compact templates are a fixed grid with no horizontal scroll',
  /grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)/.test(compactCss) &&
  !/overflow-x|scroll-snap|grid-auto-flow:\s*column/.test(compactCss));
check('mobile templates use a 2-column paginated grid',
  /@media \(max-width: 699px\)[\s\S]*?\.templates\.compact\s*\{[^}]*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/.test(css) &&
  ['id="tplPager"', 'id="tplPrev"', 'id="tplPage"', 'id="tplNext"'].every((token) => html.includes(token)));
check('template pagination controls are wired',
  /case 'tplPrev'/.test(app) && /case 'tplNext'/.test(app) && /UI\.tplPage/.test(app) && /function tplPageSize/.test(app));
check('category filters wrap instead of scrolling',
  /\.tpl-filters\s*\{[^}]*flex-wrap:\s*wrap/.test(css) && !/\.tpl-filters[^}]*overflow-x/.test(css));
check('friction shows clear frequency and explicit total',
  /progress\.frictionFrequency/.test(app) && /progress\.frictionRecords/.test(app));
check('mobile habit actions form a tidy 3-column group',
  /@media \(max-width: 699px\)[\s\S]*?\.habit-actions\s*\{[^}]*grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)/.test(css));
check('forge badges use distinct vibrant stops',
  ['#ff6a00', '#a94920', '#4f6074', '#53e8ff', '#ff9718'].every((c) => app.includes(c)) &&
  /forge-emblem\[data-level="iron"\]/.test(css) &&
  /forge-emblem\[data-level="steel"\]/.test(css) &&
  /forge-emblem\[data-level="forged"\]/.test(css));

check('quick view toggles from the header and ?view=today',
  /function hasQuickParam\(\)/.test(app) && /case 'quickToggle'/.test(app) && /case 'quickExit'/.test(app) &&
  html.includes('id="quickToggle"') && html.includes('data-a="quickToggle"') &&
  html.includes('data-i18n="header.quickView"') &&
  /html\.quick-mode \.tabs/.test(css) && /html\.quick-mode \.demo-banner/.test(css) &&
  /\.quick-view/.test(css));
const manifest = JSON.parse(read('manifest.webmanifest'));
check('PWA shortcut opens the compact check-in',
  (manifest.shortcuts || []).some((s) => s.name === "Today's Check-in" && s.url === './?view=today'));

check('minimum rescue goal is stored, edited and applied to streaks and forge',
  /function cleanRescue/.test(storage) && /rescueGoal: type === 'count'/.test(storage) &&
  /function rescueGoal\(/.test(app) && /function isRescue\(/.test(app) && /case 'rescue'/.test(app) &&
  /else if \(isRescue\(h, k\)\)/.test(app) && /r\.done \+ rescuedOn\(k\)/.test(app) &&
  html.includes('id="hrescue"') && html.includes('id="rescuerow"') &&
  html.includes('data-i18n="habits.rescueGoal"') && /class="rescue-tag"/.test(app));
const water = demoState.habits.find((h) => h.demoKey === 'water');
const rescueDays = water
  ? Object.keys(demoState.logs).filter((k) => {
    const value = demoState.logs[k][water.id] || 0;
    return value >= water.rescueGoal && value < water.target;
  }).length
  : 0;
check('demo counter has a real minimum rescue goal and history',
  !!water && water.rescueGoal === 3 && rescueDays >= 2, rescueDays + ' partial days');

check('three real offline insights are rendered',
  html.includes('id="ibody"') && /function insightCorrelation\(/.test(app) &&
  /function insightRhythm\(/.test(app) && /function insightSaves\(/.test(app) &&
  /function renderInsights\(/.test(app) && /renderInsights\(\);/.test(app) &&
  ['insights.itemCorrelation', 'insights.itemRhythm', 'insights.itemSaves']
    .every((key) => Object.values(dicts).every((d) => !!d[key])));

check('per-habit monthly calendars show every state and day details',
  /function renderHabitCalendar\(/.test(app) && /function habitDayStatus\(/.test(app) &&
  /function habitDayDetail\(/.test(app) && /case 'habitCal'/.test(app) &&
  /case 'calPrev'/.test(app) && /case 'calNext'/.test(app) && /case 'calDay'/.test(app) &&
  ['done', 'rescue', 'shield', 'rest', 'fail'].every((s) => css.includes('.cal-day[data-s="' + s + '"]')) &&
  ['calendar.prev', 'calendar.next', 'calendar.stateRescue', 'calendar.friction']
    .every((key) => Object.values(dicts).every((d) => !!d[key])));

console.log('\n' + results.filter((r) => r.ok).length + '/' + results.length + ' checks passed');
process.exit(results.every((r) => r.ok) ? 0 : 1);

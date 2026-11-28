/* HabitForge service worker — cache-first, relative URLs, clean version upgrades. */
const VERSION = 'habitforge-v11';
const CACHE = VERSION + '-shell';
const SHELL = [
  './',
  './index.html',
  './css/styles.css',
  './js/i18n.js',
  './js/storage.js',
  './js/demo.js',
  './js/app.js',
  './manifest.webmanifest',
  './favicon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

/* Optional background reminder where the browser supports Periodic Sync. */
const REMINDER_TEXT = {
  en: ['HabitForge reminder', 'Time for your habits'],
  es: ['Recordatorio de HabitForge', 'Es hora de tus hábitos'],
  pt: ['Lembrete do HabitForge', 'É hora dos seus hábitos'],
  fr: ['Rappel HabitForge', 'Il est temps pour vos habitudes'],
  de: ['HabitForge-Erinnerung', 'Zeit für deine Gewohnheiten'],
  it: ['Promemoria HabitForge', 'È ora delle tue abitudini'],
  ja: ['HabitForge のリマインダー', '習慣の時間です'],
  ko: ['HabitForge 알림', '습관을 실천할 시간입니다']
};

function readState() {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') { resolve(null); return; }
    let req;
    try { req = indexedDB.open('habitforge', 1); } catch (_) { resolve(null); return; }
    req.onerror = () => resolve(null);
    req.onsuccess = () => {
      const db = req.result;
      try {
        const tx = db.transaction('state', 'readonly');
        const get = tx.objectStore('state').get('root');
        get.onsuccess = () => { resolve(get.result || null); db.close(); };
        get.onerror = () => { resolve(null); db.close(); };
      } catch (_) { resolve(null); db.close(); }
    };
  });
}

self.addEventListener('periodicsync', (event) => {
  if (event.tag !== 'habitforge-reminder') return;
  event.waitUntil(
    readState().then((state) => {
      if (!state || !state.reminderOn) return null;
      const text = REMINDER_TEXT[state.locale] || REMINDER_TEXT.en;
      return self.registration.showNotification(text[0], {
        body: text[1],
        icon: './icons/icon-192.png',
        tag: 'habitforge-reminder'
      });
    })
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      caches.match('./index.html').then((cached) => cached || fetch(req).catch(() => caches.match('./')))
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        if (res && res.status === 200 && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(req, copy));
        }
        return res;
      });
    })
  );
});

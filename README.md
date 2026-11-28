#### HabitForge

**A private, offline-first habit tracker that lives in your browser.** 

[![License: PolyForm Noncommercial 1.0.0](assets/badge-license.svg)](LICENSE)
[![Live Demo](assets/badge-pages.svg)](https://wolver-fik.github.io/HabitForge/) 

[English](#english) · [Español](#español) 

#### English

#### Overview

HabitForge is an installable progressive web app for building and understanding habits. It works offline, keeps every entry on your device, and asks for no account and no server. 

#### Offline-first architecture

* **IndexedDB persistence** — habits, logs, settings and notes are stored locally and are the single source of truth.
* **Service Worker** — a cache-first strategy serves the app shell instantly, with or without a connection.
* **No CDNs** — all scripts, styles, fonts and icons ship with the app; nothing is loaded from a third party at runtime.
* **Installable** — add it to the home screen on iOS, Android or desktop and launch it like a native app.

#### Features

**Today** 

* Filter habits by time of day (morning, afternoon, evening) or launch **Quick View ("Today Only")** via the ⚡ button or ?view=today.
* Track simple check-offs and numeric-target habits with +1 / -1 controls and an optional **minimum rescue goal** to preserve streaks on busy days.
* Start a guided, distraction-free routine for any group with two or more pending habits, with an optional 5/10/15/20 minute timer, gentle sound and vibration.
* Log avoid/limit habits as clean days; a confirmed relapse restarts the current streak while preserving the best one.
* Log the reason for a missed habit with one tap, or add a short note.
* Save daily notes and reflection.
* Plan rest days and use streak freezes without breaking a consecutive streak.
* Watch live daily progress and get a small celebration when the day is complete.

**Progress** 

* Interactive activity heatmap with year and quarter views, plus per-day details.
* Consistency at a glance: weekly, monthly and all-time.
* **Insights & Correlations**: automatic local discovery of habit pairings, peak weekdays/times and saved streaks.
* Weekday performance breakdown to spot your strongest and weakest days.
* Friction analysis: main obstacle and the time of day / weekday where it happens most.
* Per-habit stats with an interactive **monthly habit calendar**, current/best consecutive streaks and Forge tiers (Spark → Bronze → Iron → Steel → Forged).
* Exportable progress report.

**Habits** 

* Full create, read, update and delete with type-filtered habit selection and custom habits.
* Reorder habits to match your routine.
* Pause or archive habits while preserving their history.
* Curated starter templates across six categories plus custom user templates; one tap adds it, the pencil edits it before or after adding.
* Eight interface languages with automatic device language detection and selectable accent themes.
* Local reminders — notifications are scheduled on your device.
* JSON backup export/import and a full local wipe.
* Demo mode with four months of realistic sample history on first launch, including relapses, friction notes, rescue goals and unlocked Forge levels; **Start from scratch** or **Load demo data** in **Your data** switches modes at any time.

#### Install

* **Android (Chrome):** menu → **Install app** or **Add to Home screen**.
* **iOS (Safari):** **Share** → **Add to Home Screen**.
* **Desktop (Chrome/Edge):** click the install icon in the address bar, or use **Install app** in the browser menu.

The app is a static site and can be deployed as-is to GitHub Pages or any HTTPS host. 

#### Browser support

Recent versions of Chrome, Edge, Firefox and Safari on Android, iOS, macOS, Windows and Linux. Installation and offline use require a browser with service-worker and IndexedDB support; private browsing may limit storage. 

#### Privacy

All data stays in this browser's local storage. There is no account, analytics, tracking or server upload. Backups are explicit JSON exports; deleting site data or using **Wipe** removes everything locally. 

#### Project structure

Mostrar el código

Ocultar código

Descargar diagrama en formato SVG

ASCII

HabitForge/
├── index.html
├── css/styles.css
├── js/i18n.js
├── js/storage.js
├── js/demo.js
├── js/app.js
├── manifest.webmanifest
├── sw.js
├── icons/
├── favicon.svg
├── tests/verify.mjs
├── README.md
└── LICENSE

Usa el código con precaución.

Copiar el texto del código en el portapapeles.

#### License

[PolyForm Noncommercial License 1.0.0](LICENSE) © 2026 Wolver-Fik. 

#### Español

#### Resumen

HabitForge es una aplicación web progresiva e instalable para crear y comprender hábitos. Funciona sin conexión, guarda cada registro en tu dispositivo y no pide cuenta ni servidor. 

#### Arquitectura offline-first

* **Persistencia en IndexedDB:** hábitos, registros, ajustes y notas se guardan localmente y son la única fuente de verdad.
* **Service Worker:** una estrategia *cache-first* sirve la aplicación al instante, con o sin conexión.
* **Sin CDNs:** scripts, estilos, fuentes e iconos se incluyen en la app; nada se carga de terceros en tiempo de ejecución.
* **Instalable:** agrégala a la pantalla de inicio en iOS, Android o escritorio y ábrela como una app nativa.

#### Funciones

**Hoy** 

* Filtra los hábitos por momento del día (mañana, tarde, noche) o activa la **Vista rápida ("Solo hoy")** desde el botón ⚡ o mediante ?view=today.
* Registra hábitos de marca simple y de objetivo numérico con controles +1 / -1 y una **meta mínima de rescate** opcional para mantener viva la racha en días complicados.
* Inicia una rutina guiada y sin distracciones en cualquier grupo con dos o más hábitos pendientes, con temporizador opcional de 5/10/15/20 minutos, sonido suave y vibración.
* Registra hábitos de evitar/límite como días limpios; una recaída confirmada reinicia la racha actual pero conserva la mejor.
* Anota el motivo de un hábito incumplido con un toque o añade una nota breve.
* Guarda notas y reflexiones diarias.
* Planifica días de descanso y usa escudos de protección sin perder la racha consecutiva.
* Observa el progreso diario en vivo y recibe una pequeña celebración al completar el día.

**Progreso** 

* Mapa de actividad interactivo con vistas anual y trimestral y detalle por día.
* Consistencia de un vistazo: semanal, mensual e histórica.
* **Descubrimientos / Correlaciones:** análisis local automático de vínculos entre hábitos, mejores días/momentos y rachas salvadas.
* Rendimiento por día de la semana para detectar tus días más fuertes y más débiles.
* Análisis de fricción: principal obstáculo y momento del día / día de la semana en que aparece más.
* Estadísticas por hábito con **calendario mensual interactivo** individual, racha consecutiva actual/mejor y niveles de la Forja (Chispa → Bronce → Hierro → Acero → Forjado).
* Informe de progreso exportable.

**Hábitos** 

* Crear, consultar, editar y eliminar con selección filtrada por tipo y hábitos personalizados.
* Reordenar los hábitos según tu rutina.
* Pausar o archivar hábitos sin perder su historial.
* Plantillas iniciales organizadas en seis categorías más plantillas propias del usuario; un toque la añade y el lápiz la edita antes o después.
* Ocho idiomas de interfaz con detección automática de idioma y temas de acento seleccionables.
* Recordatorios locales: las notificaciones se programan en tu dispositivo.
* Exportación e importación de copias JSON y borrado completo de datos.
* Modo demo con cuatro meses de historial realista en el primer inicio, con recaídas, motivos registrados, metas de rescate y niveles de Forja desbloqueados; **Empezar de cero** o **Cargar datos demo** en **Tus datos** permite cambiar de modo cuando quieras.

#### Instalación

* **Android (Chrome):** menú → **Instalar aplicación** o **Añadir a la pantalla de inicio**.
* **iOS (Safari):** **Compartir** → **Añadir a la pantalla de inicio**.
* **Escritorio (Chrome/Edge):** haz clic en el icono de instalación de la barra de direcciones o usa **Instalar aplicación** en el menú del navegador.

Es un sitio estático y puede publicarse tal cual en GitHub Pages o en cualquier alojamiento HTTPS. 

#### Compatibilidad

Versiones recientes de Chrome, Edge, Firefox y Safari en Android, iOS, macOS, Windows y Linux. La instalación y el uso sin conexión requieren un navegador con soporte de service workers e IndexedDB; el modo privado puede limitar el almacenamiento. 

#### Privacidad

Todos los datos permanecen en el almacenamiento local del navegador. No hay cuenta, analítica, seguimiento ni envío a servidores. Las copias son exportaciones JSON explícitas; borrar los datos del sitio o usar **Borrar todo** elimina todo localmente. 

#### Estructura del proyecto

Mostrar el código

Ocultar código

Descargar diagrama en formato SVG

ASCII

HabitForge/
├── index.html
├── css/styles.css
├── js/i18n.js
├── js/storage.js
├── js/demo.js
├── js/app.js
├── manifest.webmanifest
├── sw.js
├── icons/
├── favicon.svg
├── tests/verify.mjs
├── README.md
└── LICENSE

Usa el código con precaución.

Copiar el texto del código en el portapapeles.

#### Licencia

[PolyForm Noncommercial License 1.0.0](LICENSE) © 2026 Wolver-Fik.

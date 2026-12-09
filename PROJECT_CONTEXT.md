# SafeHer — Project Context & Architecture Reference

> **Single Source of Truth** maintained across `backend/`, `guardian-web/`, `mobile/`, `Arduino/`, and `NodeMCU/`. Updated after the Phase 1–4 engineering, resilience, Demo Mode, and cleanup upgrade.

---

## 1. System Overview

**SafeHer** is a multi-client women's safety and emergency response platform composed of four cooperating modules:

| Module | Stack | Role | Deployment / Target |
|---|---|---|---|
| **Mobile App** (`mobile/`) | React Native `0.86.3`, Expo `~57.0.27`, React `19.2.3`, React Navigation v7, Axios, Socket.IO Client, Expo Location/Sensors/Audio/Speech Recognition, `react-native-background-actions`, WebView (Leaflet) | Primary victim & admin client: auth (email + env-driven Google Sign-In), emergency contacts CRUD, SOS triggers (button, shake, voice, Android background service, guarded Demo Sandbox), live GPS streaming with full cleanup, alarm siren, history/resolution, personal QR code, and Admin dashboard | Android / iOS (EAS Build; background SOS is Android-only) |
| **Backend API** (`backend/`) | Node.js, Express `^5.2.1`, Sequelize `^6.37.8`, MySQL (`mysql2`), Socket.IO `^4.8.3`, JWT, bcrypt, Google Auth Library, Twilio, Vonage, `qrcode` | Central orchestrator: auth, MySQL persistence, single-active-SOS enforcement, tokenized Guardian links, non-blocking parallel WhatsApp/SMS/Voice alert fan-out, opt-in Demo Simulation service, authenticated Socket.IO rooms, public `/qr/:token` card, IoT ingestion, and Admin APIs | Render (`https://safeher-ji7r.onrender.com`) + MySQL |
| **Guardian Web** (`guardian-web/`) | React `^19.2.8`, Vite `^8.3.0`, React Router `^7.18.4`, Leaflet / React-Leaflet, Socket.IO Client `^4.8.4` | Zero-install, token-authenticated read-only web portal (`/e/:token`, `/emergency/:token`) + isolated interactive simulation (`/demo`, `/demo/:scenario`) for live map tracking, per-contact notification status, and event timeline | Vercel (`https://safeher-guardian-three.vercel.app`) |
| **IoT Hardware Prototype** (`Arduino/`, `NodeMCU/`) | Arduino sketch (`Arduino/Arduino.ino`) + ESP8266 NodeMCU sketch (`NodeMCU/NodeMCU.ino` + `secrets.example.h`) | Physical panic button + piezo siren + Red/Green LEDs on Arduino signaling an ESP8266 NodeMCU over distinct GPIO pins (D3→D7, D6→D4) to trigger SOS (`POST /api/iot/sos`) and poll active status (`GET /api/iot/status`) | Arduino Uno/Nano + ESP8266 NodeMCU |

### High-Level Interaction Diagram

```mermaid
flowchart LR
    subgraph Clients["Trigger & Admin Clients"]
        M["Mobile App<br/>(Expo / React Native)"]
        IOT["IoT Prototype<br/>(Arduino + NodeMCU)"]
    end

    subgraph Backend["Backend Server (Node.js / Express / Socket.IO)"]
        REST["REST API<br/>(/api/*, /qr/*)"]
        WS["Socket.IO Server<br/>(emergency:* & guardian:* rooms)"]
        SIM["Demo Simulation Service<br/>(opt-in DEMO_MODE / simulate:true)"]
        DB[("MySQL Database<br/>(Sequelize ORM)")]
    end

    subgraph Providers["External Alert Providers (Non-Blocking Fan-Out)"]
        TW["Twilio<br/>(WhatsApp Template + Voice Call)"]
        VN["Vonage<br/>(SMS)"]
    end

    subgraph Watchers["Responder Views"]
        GW["Guardian Web<br/>(/e/:token Live & /demo Simulation)"]
        QR["Public QR Card<br/>(GET /qr/:token HTML)"]
    end

    M -- "JWT REST (Auth, Contacts, SOS, Profile, Admin)" --> REST
    M -- "JWT Socket.IO (joinEmergency, sendLocation, emergencyEnded)" --> WS
    IOT -- "x-device-key HTTPS (POST /api/iot/sos, GET /api/iot/status)" --> REST

    REST <--> DB
    WS <--> DB
    REST -. "opt-in simulation" .-> SIM
    SIM -. "simulated status & GPS" .-> WS

    REST -- "Parallel Promise.allSettled + timeout" --> TW
    REST -- "Parallel Promise.allSettled + timeout" --> VN
    TW -. "Guardian Link /e/:token" .-> GW
    VN -. "Guardian Link /e/:token" .-> GW

    GW -- "GET /api/guardian/emergency/:token" --> REST
    WS -- "Read-only Socket.IO (location:update, timeline:event, per-contact notification:update, emergency:resolved)" --> GW
    QR -. "Scanned from Mobile Profile" .-> REST
```

### End-to-End SOS Lifecycle
1. **Trigger:** User taps SOS, shakes phone, speaks voice keyword (foreground or Android foreground service), presses Arduino button (via NodeMCU), or toggles Mobile's guarded Demo Mode.
2. **Validation & Immediate Persistence:** `emergencyService.createEmergency` validates coordinates, enforces **one `ACTIVE` emergency per user** (`409` if active), creates `Emergency`, `Notification` (`PENDING`), and `GuardianLink` (48-hex token, default 24h TTL) rows, logs `SOS_TRIGGERED` / `EMERGENCY_CREATED`, and returns `201` immediately (`dispatchStatus: "DISPATCHING"` or `"SIMULATED"`).
3. **Non-Blocking Alert Fan-Out (Live) or Simulation (Demo):**
   - **Live mode (default):** Dispatches WhatsApp (Twilio), SMS (Vonage), and Voice Call (Twilio) in parallel across all contacts (`Promise.allSettled`) with per-provider timeout (`ALERT_PROVIDER_TIMEOUT_MS`, default 12s) and graceful free-trial error classification. Each completed channel updates `GuardianLink`, emits per-contact `notification:update` (`{ contactId, whatsapp, sms, voiceCall }`), updates `Notification`, and logs timeline events.
   - **Opt-in Demo Mode (`DEMO_MODE=true` or `{ simulate: true }`):** Skips Twilio/Vonage completely; `demoSimulationService` streams realistic WhatsApp → SMS → Voice status transitions, timeline events, and moving GPS coordinates over Socket.IO until resolved.
4. **Live Location Streaming & Lifecycle Cleanup:** Foreground and background-triggered emergencies call `ensureLiveTrackingForEmergency()` to join `emergency:${emergencyId}` and stream GPS via `sendLocation`. `guardianService.handleLocationUpdate` re-verifies `status: 'ACTIVE'` even if MySQL reports `affectedRows === 0` (unchanged coordinates). On resolve, backend `emergencyEnded`, or logout/401, mobile stops GPS tracking, stops the siren, clears storage, and disconnects sockets cleanly.
5. **Resolution:** `PUT /api/emergency/:id/resolve` marks `RESOLVED`, stops any active demo simulation timers, logs `EMERGENCY_RESOLVED`, emits `emergency:resolved` to `guardian:${emergencyId}`, and closes guardian sockets after 250ms.

---

## 2. Database Schema & Relations

- **Connection (`backend/config/database.js`):** Sequelize (`dialect: 'mysql'`, `logging: false`). Requires `DB_NAME`, `DB_USER`, `DB_PASSWORD`, and `DB_HOST`.
- **Sync Strategy (`backend/server.js`):** Runs `sequelize.sync()`, followed by `ensureGuardianSchema()` to add `trigger_type` if absent on legacy DBs.
- **Model Defaults:** All 8 models use `{ underscored: true }` → implicit `id` (`INTEGER`, PK, `AUTO_INCREMENT`), snake_case columns, `timestamps: true` (`created_at`, `updated_at`), `paranoid: false`.

### Entity-Relationship Diagram

```mermaid
erDiagram
    Users ||--o{ EmergencyContacts : "hasMany (user_id, CASCADE)"
    Users ||--o{ Emergencies : "hasMany (user_id, CASCADE)"
    Users ||--o| UserQrs : "hasOne (user_id, CASCADE)"
    Emergencies ||--o{ Notifications : "hasMany (emergency_id, CASCADE)"
    EmergencyContacts ||--o{ Notifications : "hasMany (contact_id, CASCADE)"
    Emergencies ||--o{ GuardianLinks : "hasMany (emergency_id, CASCADE)"
    EmergencyContacts ||--o{ GuardianLinks : "hasMany (contact_id, CASCADE)"
    Emergencies ||--o{ EmergencyEvents : "hasMany (emergency_id, CASCADE)"
```

### Exact Model Definitions (`backend/models/`)

- **`User` (`Users`):** `id` (PK), `name` (`STRING`, not null), `email` (`STRING`, unique, not null), `phone` (`STRING`, unique, nullable), `password` (`STRING`, nullable for Google OAuth), `role` (`STRING`, default `'USER'`).
- **`Admin` (`Admins` — legacy unused table):** `id` (PK), `name`, `email` (unique), `password`, `role` (`'ADMIN'`). *(Admin login authenticates via `ADMIN_EMAIL`/`ADMIN_PASSWORD` env vars.)*
- **`EmergencyContact` (`EmergencyContacts`):** `id` (PK), `userId` (`INTEGER`, FK → `Users.id`), `name`, `phone`, `relation`; unique index `unique_user_emergency_contact_phone` on `["user_id", "phone"]`.
- **`Emergency` (`Emergencies`):** `id` (PK), `userId` (FK → `Users.id`), `latitude` (`DECIMAL(10,8)`), `longitude` (`DECIMAL(11,8)`), `address` (`TEXT`, nullable), `triggerType` (`ENUM('SOS_BUTTON','SHAKE','IOT','VOICE','SMARTWATCH')`, default `'SOS_BUTTON'`), `status` (`ENUM('ACTIVE','RESOLVED','CANCELLED')`, default `'ACTIVE'`), `startedAt` (`DATE`), `endedAt` (`DATE`, nullable).
- **`Notification` (`Notifications`):** `id` (PK), `emergencyId` (FK), `contactId` (FK), `type` (`'SOS_ALERT'`), `message` (`TEXT`), `status` (`ENUM('PENDING','SENT','FAILED')`), `sentAt` (`DATE`, nullable).
- **`GuardianLink` (`GuardianLinks`):** `id` (PK), `emergencyId` (FK), `contactId` (FK), `token` (`STRING(64)`, unique), `expiresAt` (`DATE`), `whatsappStatus` (`'PENDING'`), `smsStatus` (`'NOT_AVAILABLE'`), `callStatus` (`'PENDING'`).
- **`EmergencyEvent` (`EmergencyEvents`):** `id` (PK), `emergencyId` (FK), `type` (`STRING(40)`), `label` (`STRING(255)`).
- **`UserQr` (`UserQrs`):** `id` (PK), `userId` (`INTEGER`, unique, FK → `Users.id`, `ON DELETE CASCADE` — wired in `models/relation.js`), `token` (`STRING(64)`, unique).

---

## 3. API & Socket.IO Inventory

### REST Endpoints (`backend/server.js` + `backend/routes/*`)

| Method | Path | Auth / Guard | Controller | Notes |
|---|---|---|---|---|
| `GET` | `/` | Public | Inline (`server.js`) | Health check |
| `POST` | `/api/register` *(also `/api/auth/register`)* | Public | `authController.register` | Validates, bcrypt (10), returns 1h User JWT |
| `POST` | `/api/login` *(also `/api/auth/login`)* | Public | `authController.login` | Rejects `ADMIN_EMAIL` / Google-only password login (401), returns 1h JWT |
| `POST` | `/api/auth/google` *(also `/api/google`)* | Public | `authController.googleLogin` | Verifies Google `idToken`, creates user + pre-generates QR (`generateUserQR`), returns 1h JWT |
| `GET`, `PUT`, `DELETE` | `/api/profile/` | `authMiddleware` | `profileController` | Profile read (+ QR PNG), update, delete (cascades `UserQr`) |
| `GET`, `POST` | `/api/emergency-Contact/` | `authMiddleware` | `emergencyContactController` | List / create contacts (Indian phone normalization + duplicate check) |
| `GET`, `PUT`, `DELETE` | `/api/emergency-Contact/:id` | `authMiddleware` | `emergencyContactController` | Single contact read / update / delete |
| `GET` | `/api/emergency/` | `authMiddleware` | `emergencyController.getAll` | User's emergency history |
| `POST` | `/api/emergency/trigger` | `authMiddleware` | `emergencyController.trigger` | Body `{ latitude, longitude, address?, triggerType?, simulate? }`; immediate `201` with non-blocking fan-out or opt-in simulation |
| `POST` | `/api/emergency/test-call` | `adminMiddleware` + 3 req/15m rate limit | `emergencyController.testCall` | Admin-only guarded Twilio voice test with phone validation |
| `PUT` | `/api/emergency/:id/resolve` | `authMiddleware` | `emergencyController.resolve` | Resolves active SOS, stops demo timers, emits `emergency:resolved` |
| `GET` | `/api/notifications/:contactId` | `authMiddleware` | `notificationController.getAlertforContact` | Lists alerts for an owned contact |
| `POST` | `/api/admin/login` | Public | `adminController.login` | Admin login (1d `ADMIN_JWT_SECRET` token) |
| `GET` | `/api/admin/allactive/emergency`, `/api/admin/emergencies`, `/api/admin/users` | `adminMiddleware` | `adminController` | Admin monitoring endpoints |
| `GET` | `/api/guardian/emergency/:token` | Guardian CORS + 60/min IP rate limit | `guardianController.getEmergency` | Public read-only Guardian payload (includes `contactId` & `contact.id`) |
| `POST`, `GET` | `/api/iot/sos`, `/api/iot/status?userId=<id>` | `x-device-key === IOT_DEVICE_KEY` | `iotController` | IoT SOS trigger & status poll |
| `GET` | `/qr/:token` | 60/min IP rate limit | `qrController.showQr` | Public HTML emergency card |

### Socket.IO Events

| Event Name | Direction | Room / Target | Payload Shape | Notes |
|---|---|---|---|---|
| `joinEmergency` | Mobile → Backend | Victim socket | `emergencyId` | Joins `emergency:${emergencyId}` if owned & `ACTIVE` |
| `emergencyJoined` / `emergencyAccessDenied` | Backend → Mobile | Victim socket | `{ emergencyId }` | Join ack / rejection |
| `sendLocation` | Mobile → Backend | Victim socket | `{ emergencyId, latitude, longitude, accuracy? }` | Validated & wrapped in `try/catch`; re-verifies `ACTIVE` when `affectedRows === 0` |
| `receiveLocation` | Backend → Mobile | `emergency:${emergencyId}` | `{ emergencyId, userId, latitude, longitude, accuracy? }` | Updates `MapScreen` marker |
| `emergencyEnded` | Backend → Mobile | Victim socket | `{ emergencyId }` | Handled in `locationService.js`: stops GPS watcher, stops siren, clears storage, emits `safeher:sos-resolved` |
| `guardian:joined` | Backend → Guardian Web | Guardian socket | `{ emergencyId, expiresAt }` | Auto-disconnects on token expiry |
| `location:update` | Backend → Guardian Web | `guardian:${emergencyId}` | `{ latitude, longitude, accuracy?, timestamp }` | Auto-pans Leaflet map |
| `notification:update` | Backend → Guardian Web | `guardian:${emergencyId}` | `{ contactId, whatsapp, sms, voiceCall }` | Filtered by `contactId` in `EmergencyPage.jsx` |
| `timeline:event` | Backend → Guardian Web | `guardian:${emergencyId}` | `{ id, type, label, time }` | Deduplicated append |
| `emergency:resolved` | Backend → Guardian Web | `guardian:${emergencyId}` | `{ status: "RESOLVED", endedAt }` | Marks resolved & disconnects socket |

---

## 4. Environment Variables & Config

- [`backend/.env.example`](./backend/.env.example) — All 27 backend variables (`PORT`, `DEMO_MODE`, `ALERT_PROVIDER_TIMEOUT_MS`, MySQL, JWT/Admin, Google OAuth, Guardian Web & QR, IoT, Twilio, Vonage).
- [`guardian-web/.env.example`](./guardian-web/.env.example) — `VITE_API_URL`, `VITE_SOCKET_URL`, `VITE_USE_MOCK`.
- [`mobile/.env.example`](./mobile/.env.example) — `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_SOCKET_URL`, `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` (now wired directly in `mobile/src/utils/constants.js`, `socket.js`, `LoginScreen.js`, and `SignupScreen.js`).
- [`NodeMCU/secrets.example.h`](./NodeMCU/secrets.example.h) — Copy to gitignored `NodeMCU/secrets.h` before flashing (`NodeMCU.ino` falls back to `secrets.example.h` via `__has_include` so it still compiles out of the box).

---

## 5. Hardware Prototype (`Arduino/` & `NodeMCU/`)

- **`Arduino/Arduino.ino`:** Pinout cleanly separated (`BUTTON=D2`, `SIGNAL=D3` → NodeMCU `D7/GPIO13` via 5V→3.3V divider, `STATUS_PIN=D4` ← NodeMCU `D6/GPIO12`, `RED_LED=D5`, `GREEN_LED=D6`, `BUZZER=D8`).
- **`NodeMCU/NodeMCU.ino`:** Uses `secrets.h` (gitignored) / `secrets.example.h`, `WiFi.setAutoReconnect(true)`, and Wi-Fi status check before `POST /api/iot/sos`.

---

## 6. Remaining Backlog & Edge Cases

The Phase 1–4 fixes resolved the critical runtime, auth, schema, trial-timeout, lifecycle, firmware pin/secret, and asset bloat issues. Remaining lower-priority improvements for future iterations:
1. **Backend:** Replace 1h JWT expiry with refresh tokens (or longer expiry for long emergencies); wrap `createEmergency` check-then-insert in a DB transaction/unique constraint to prevent rare double-trigger races; add per-device IoT keys bound to a specific `userId`; add global Express CORS if adding a web admin UI; add TLS CA cert/fingerprint verification in `NodeMCU.ino` replacing `client.setInsecure()`; populate/remove dead `models/Admin.js`, unused `@vonage/messages` dependency, and missing `backend/tests/smoke-test.js`.
2. **Mobile:** Populate `ProfileScreen` stats (`Contacts`, `Alerts`, `Safe`) from live APIs and replace the 4 "Coming Soon" menu items; add real reverse-geocoding `address` payload; configure a proper release signing keystore in `android/app/build.gradle` and restrict `usesCleartextTraffic` to debug builds only; compress the remaining 2.13 MB (`safeher-home-background.png`) and 1.64 MB (`safeher-background.png`) background PNGs to WebP.
3. **Guardian Web:** Consider server-side phone masking (`••••••3210`) if privacy requirements prohibit exposing full `tel:` numbers in the JSON payload.
4. **Local Untracked Clutter (outside Git — manual cleanup):** Local gitignored `backend/*.md` (5 files), `mobile/*.md` (7 files), `backend/.agents/`, `backend/skills-lock.json`, `mobile/.claude/`, and commented keys inside local `backend/.env` remain untouched on disk — move or scrub them outside the workspace using the commands provided in the final report.

---

## 7. Practical Demo Runbook, Connectivity & Gotchas

### Why Mobile Previously Needed Same Wi-Fi (and How to Avoid It)
1. **Expo Metro Dev Server (LAN mode):** Running `npx expo start` in default LAN mode serves the JS bundle from the laptop's LAN IP (`:8081`), which fails on college Wi-Fi with AP/client isolation.
   - **Avoid it:** Use an installed Android **Preview/Release APK** (bundles JS; needs no Metro), or `adb reverse tcp:8081 tcp:8081` + `npx expo start --dev-client -c` over USB, or `npx expo start --dev-client --tunnel -c` (`@expo/ngrok` is already installed).
2. **Local Backend LAN IP (`mobile/.env`):** Copying `mobile/.env.example` points `EXPO_PUBLIC_API_URL` to a private LAN IP (`http://192.168.x.x:3000/api`).
   - **Current disk state:** `mobile/.env` is intentionally absent, so `mobile/src/utils/constants.js` automatically falls back to the deployed Render backend (`https://safeher-ji7r.onrender.com/api` and `https://safeher-ji7r.onrender.com`), which works over 4G/5G or any Wi-Fi.

### Critical Pre-Demo Gotchas
- **Render Cold Start vs. 10s Axios Timeout:** `mobile/src/services/api.js` has `timeout: 10000`, while Render free tier cold-starts in ~30–60s. Always warm up `curl.exe -i https://safeher-ji7r.onrender.com/` 2–5 minutes before demoing.
- **Native Modules vs. Expo Go:** Voice SOS (`expo-speech-recognition`), Android background service (`react-native-background-actions`), and Google Sign-In require the **custom Android dev/preview build**, not stock Expo Go.
- **Google Sign-In Env:** Without `mobile/.env` setting `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`, Google Sign-In stays unconfigured; use email/password login or create `mobile/.env` with `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` matching backend `GOOGLE_WEB_CLIENT_ID`.
- **1-Hour User JWT & Single Active SOS (`409`):** Re-login right before the demo so the 1h JWT doesn't expire, and resolve any previous `ACTIVE` test SOS in History to prevent HTTP `409`.
- **Guardian CORS (`backend/routes/guardianRoutes.js`):** Only `GUARDIAN_WEB_URL`, `localhost:5173/4173`, and `127.0.0.1:5173/4173` are allowed. Opening Guardian Web via a LAN IP or tunnel URL without matching `GUARDIAN_WEB_URL` triggers a CORS error.
- **WebSocket-Only Transport:** Both `mobile/src/services/socket.js` and `guardian-web/src/services/socketService.js` use `transports: ["websocket"]` (no polling fallback). A phone hotspot avoids college firewall WS blocks.
- **Database Port & Remote MySQL:** `backend/config/database.js` requires `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_HOST` (defaults to port `3306`; `DB_PORT` is not wired). Local `backend/.env` points to a remote MySQL host, so local backend still needs internet.
- **Twilio Voice Fallback:** If `TWILIO_VOICE_NUMBER` is unset, `twilioService.js` falls back to `TWILIO_PHONE_NUMBER`. Verify recipient numbers on Twilio/Vonage trial accounts (and join WhatsApp Sandbox if applicable), or use Demo Mode.
- **NodeMCU Hardware Requirements:**
  - Create gitignored `NodeMCU/secrets.h` from `NodeMCU/secrets.example.h` with a **2.4 GHz** phone hotspot SSID/password (ESP8266 does not support 5 GHz or captive-portal Wi-Fi), matching `IOT_DEVICE_KEY`, and the exact demo `SAFEHER_IOT_USER_ID`, then flash before demoing.
  - `NodeMCU.ino` uses `WiFiClientSecure`, so `SAFEHER_BACKEND_BASE_URL` **must be `https://`** (Render or an HTTPS tunnel, **not** plain `http://192.168.x.x:3000`).
  - If `POST /api/iot/sos` fails, Arduino `STATUS_PIN` never goes `HIGH`, leaving Arduino locked in `sosActive = true` until reset.

### Recommended Demo Modes (Plans A / B / C)
- **Plan A (Primary — Cloud + 2.4 GHz Phone Hotspot):** Warm up Render (`curl.exe -i https://safeher-ji7r.onrender.com/`), use deployed Vercel Guardian Web (`https://safeher-guardian-three.vercel.app`), run Mobile via installed Preview APK (or USB `adb reverse tcp:8081 tcp:8081` / `npx expo start --dev-client --tunnel -c`), and connect NodeMCU to the 2.4 GHz hotspot.
- **Plan B (Local Backend + HTTPS Tunnel):** Run `cd backend && npm start` and expose port `3000` via `cloudflared tunnel --url http://localhost:3000` (or `ngrok http 3000`). Point `mobile/.env`, `guardian-web/.env`, and `NodeMCU/secrets.h` to the HTTPS tunnel URL, set `GUARDIAN_WEB_URL=http://localhost:5173`, and run `cd guardian-web && npm run dev`.
- **Plan C (Safe Fallback — Zero Telecom/Network Risk):** Toggle **Demo Mode** on Mobile Dashboard (`simulate: true`, real DB + Socket.IO stream, no Twilio/Vonage), or open `https://safeher-guardian-three.vercel.app/demo/active` (or `/demo/resolved`, `/demo/cancelled`) for a 100% browser-only interactive walkthrough.

### Demo Summary: Completed vs. In Progress
- **Completed:** JWT email/password & Google OAuth, emergency contacts CRUD, multi-trigger SOS (button, shake, voice, Android foreground service, Arduino+NodeMCU IoT), non-blocking parallel Twilio WhatsApp/Voice + Vonage SMS dispatch, real-time Socket.IO GPS + notification + timeline streaming on Mobile & Guardian Web, public `/qr/:token` emergency card, Admin monitoring views, and isolated Demo Simulation mode.
- **In Progress / Future Hardening:** Refresh tokens (beyond 1h JWT expiry), DB transaction for `createEmergency` race protection, per-device IoT keys & TLS certificate pinning on NodeMCU, live `ProfileScreen` stats + replacing 4 "Coming Soon" menu items + reverse-geocoded addresses, and production DLT/non-trial telecom sender setup.

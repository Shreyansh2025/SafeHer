# SafeHer — Real-Time Women's Safety & Emergency Response Platform

**SafeHer** is a full-stack, multi-client emergency response system uniting a **React Native (Expo) mobile app**, an **Arduino + ESP8266 IoT panic-button prototype**, a **Node.js / Express / MySQL / Socket.IO backend**, and a zero-install **React + Vite Guardian Web portal**.

When a user triggers an SOS—via the in-app button, phone shake, voice keyword, physical IoT button, or the safe **Demo / Simulation Mode**—SafeHer immediately persists the incident, generates unique per-contact Guardian links, dispatches non-blocking parallel alerts (Twilio WhatsApp, Vonage SMS, Twilio Voice), and streams live GPS coordinates, channel delivery statuses, and timeline events in real time to emergency contacts.

> **Prototype Disclaimer:** SafeHer is an academic/prototype safety platform and is **not** a replacement for local emergency services. Alert delivery, live GPS streaming, and background monitoring depend on OS permissions, network connectivity, third-party provider quotas/verification (Twilio, Vonage), and server availability.

---

## Live Deployments & Interactive Demo

- **Backend API:** https://safeher-ji7r.onrender.com
- **Guardian Web:** https://safeher-guardian-three.vercel.app
- **Interactive Guardian Demo (No Account / No Twilio Required):** `https://safeher-guardian-three.vercel.app/demo`
- **Live Guardian Tracking URL Format:** `https://safeher-guardian-three.vercel.app/e/<secure-token>` *(alias: `/emergency/<secure-token>`)*

---

## 4-Client Architecture

| Module | Directory | Responsibility | Core Stack |
|---|---|---|---|
| **Mobile App** | [`mobile/`](./mobile) | User/Admin auth (env-driven Google Sign-In + JWT), contacts CRUD, SOS triggers (button, shake, voice, Android background service, guarded Demo Sandbox), live GPS streaming, alarm siren, history/resolution, personal QR card, and Admin dashboard | React Native, Expo, React Navigation, Axios, Socket.IO Client, Expo Location/Sensors/Audio/Speech Recognition |
| **IoT Hardware** | [`Arduino/`](./Arduino), [`NodeMCU/`](./NodeMCU) | Physical panic button, siren buzzer, and LED indicators (Arduino D2–D8) signaling an ESP8266 NodeMCU over GPIO to trigger SOS and poll active status over Wi-Fi/HTTPS (`secrets.h` pattern) | Arduino C++, ESP8266WiFi, ESP8266HTTPClient |
| **Backend API** | [`backend/`](./backend) | Auth & JWTs, MySQL persistence, single-active-SOS enforcement, tokenized Guardian links, non-blocking parallel Twilio/Vonage alert fan-out, opt-in `DEMO_MODE` simulation, Socket.IO rooms, public `/qr/:token` card, IoT ingestion, and Admin APIs | Node.js, Express 5, Sequelize, MySQL (`mysql2`), Socket.IO, Twilio, Vonage, `qrcode` |
| **Guardian Web** | [`guardian-web/`](./guardian-web) | Token-protected read-only web portal (`/e/:token`) + isolated interactive simulation (`/demo`) with live Leaflet map, per-contact notification status, contact card, and real-time event timeline | React 19, Vite, React Router, Leaflet / React-Leaflet, Socket.IO Client |

### Real-Time SOS Architecture Flow

```mermaid
flowchart LR
    subgraph Triggers["SOS Trigger Clients"]
        MOB["Mobile App<br/>(Button / Shake / Voice / BG / Demo)"]
        IOT["IoT Prototype<br/>(Arduino + ESP8266 NodeMCU)"]
    end

    subgraph Core["SafeHer Backend (Node.js / Express / Socket.IO)"]
        API["REST API<br/>(POST /api/emergency/trigger,<br/>POST /api/iot/sos)"]
        IO["Socket.IO Rooms<br/>(emergency:* & guardian:*)"]
        SIM["Opt-In Demo Simulation<br/>(DEMO_MODE / simulate:true)"]
        DB[("MySQL<br/>(Sequelize ORM)")]
    end

    subgraph Alerts["Non-Blocking Parallel Alerts"]
        TW["Twilio<br/>(WhatsApp Template + Voice Call)"]
        VN["Vonage<br/>(SMS)"]
    end

    subgraph Guardian["Emergency Contact View"]
        WEB["Guardian Web<br/>(/e/:token Live & /demo Simulation)"]
    end

    MOB -- "1a. JWT REST Trigger" --> API
    IOT -- "1b. x-device-key HTTPS" --> API
    API -- "2. Immediate Persist (Emergency, Links, Events)" --> DB
    API -- "3a. Parallel Fan-Out (Promise.allSettled)" --> TW
    API -- "3b. Parallel Fan-Out (Promise.allSettled)" --> VN
    API -. "3c. Optional Demo Bypass" .-> SIM
    SIM -. "Simulated Statuses & GPS" .-> IO
    TW -. "4. Tokenized /e/:token Link" .-> WEB
    VN -. "4. Tokenized /e/:token Link" .-> WEB
    MOB -- "5. JWT Socket.IO (sendLocation)" --> IO
    IO -- "6. Throttled DB Update" --> DB
    IO -- "7. Live Push (location:update,<br/>per-contact notification:update,<br/>timeline:event, emergency:resolved)" --> WEB
    WEB -- "Initial Hydration (GET /api/guardian/emergency/:token)" --> API
```

For full database schemas, exact REST/Socket.IO contracts, and technical notes, see [`PROJECT_CONTEXT.md`](./PROJECT_CONTEXT.md).

---

## Screenshots & Demo

### Try the Interactive Demo (No Account or Twilio Credits Needed)
- **Guardian Web Simulation:** Open [`/demo`](https://safeher-guardian-three.vercel.app/demo) (or `/demo/active`, `/demo/resolved`, `/demo/cancelled`) to watch live GPS progression, simulated WhatsApp / SMS / Voice status transitions, deduplicated timeline events, and one-click **"Simulate Resolve"**.
- **Mobile Safe Demo Mode:** Enable **"Enable Safe Demo Mode"** on the Mobile Dashboard and tap **DEMO** (or set `DEMO_MODE=true` in `backend/.env`) to test the full Mobile → Backend → Socket.IO → Guardian Web pipeline without triggering paid SMS/Voice calls.

### Guardian Web Portal (Captured from `/demo/active` & `/demo/resolved`)

| Live Tracking Map & Active SOS Banner | Alert Delivery Status & Event Timeline |
|---|---|
| ![Guardian Live Tracking Map](./docs/screenshots/guardian-live-map.png) | ![Guardian Alert Delivery & Timeline](./docs/screenshots/guardian-alert-timeline.png) |

<details>
<summary>View full-page Active &amp; Resolved Guardian Web captures</summary>

| Full Active Guardian View (`/demo/active`) | Resolved Emergency View (`/demo/resolved`) |
|---|---|
| ![Full Active Guardian Portal](./docs/screenshots/guardian-demo-active.png) | ![Resolved Guardian Portal](./docs/screenshots/guardian-demo-resolved.png) |

</details>

### Mobile App (SOS Trigger & Live Tracking Map)

| SOS Trigger (`DashboardScreen`) | Mobile Live Tracking Map (`MapScreen`) |
|---|---|
| ![Mobile SOS Trigger & Safe Demo Mode](./docs/screenshots/mobile-sos-dashboard.png) | ![Mobile Live Tracking Map](./docs/screenshots/mobile-live-map.png) |

### IoT Hardware SOS Trigger Prototype (`Arduino/` + `NodeMCU/`)

![SafeHer IoT SOS Trigger Hardware Prototype](./docs/screenshots/hardware-iot-trigger.jpg)

The SafeHer hardware prototype pairs a **5V Arduino Uno/Nano** (handling immediate local panic input, siren audio, and LED status feedback) with a **3.3V ESP8266 NodeMCU** (bridging triggers and backend status updates over Wi-Fi HTTPS to `/api/iot`).

#### Board Roles

| Board | Firmware | Role |
|---|---|---|
| **Arduino Uno / Nano** (ATmega328P, 5V) | [`Arduino/Arduino.ino`](./Arduino/Arduino.ino) | Reads the active-LOW panic button, drives the 5-second dual-tone passive piezo siren (`1800 Hz` / `1000 Hz`), toggles Red/Green status LEDs, pulses `SIGNAL` LOW to trigger the NodeMCU, and monitors `STATUS_PIN` to reset back to Safe once the emergency is resolved. |
| **NodeMCU ESP8266** (ESP-12E, 3.3V) | [`NodeMCU/NodeMCU.ino`](./NodeMCU/NodeMCU.ino) | Connects to 2.4 GHz Wi-Fi (`WiFi.setAutoReconnect(true)`), waits for `SOS_PIN` idle-HIGH readiness, sends authenticated HTTPS `POST /api/iot/sos` requests on active-LOW trigger, and polls `GET /api/iot/status?userId=<id>` every 5 seconds to mirror backend active state on `STATUS_OUT`. |

#### Hardware Pinout & Wiring Table

| Arduino Uno/Nano Pin | Signal / Component | Direction | Level Shifting / Notes | NodeMCU ESP8266 / Peripheral |
|---|---|---|---|---|
| **D2 (`BUTTON`)** | Momentary Tactile SOS Button | Input (`INPUT_PULLUP`) | Active-LOW (`LOW` = pressed) | Push button → `GND` |
| **D3 (`SIGNAL`)** | SOS Trigger Out | Arduino → NodeMCU | **5V → 3.3V voltage divider** (e.g., 1 kΩ + 2 kΩ resistors to `GND`); active-LOW pulse (~5 s) | **D7 (`GPIO13` / `SOS_PIN`)** |
| **D4 (`STATUS_PIN`)** | Backend Active Status In | NodeMCU → Arduino | Direct wire (3.3V `HIGH` is valid on 5V Arduino); active-HIGH | **D6 (`GPIO12` / `STATUS_OUT`)** |
| **D5 (`RED_LED`)** | Active SOS Indicator | Output | Active-HIGH via ~220 Ω current-limiting resistor | Red 5 mm LED → `GND` |
| **D6 (`GREEN_LED`)** | Safe / Idle Indicator | Output | Active-HIGH via ~220 Ω current-limiting resistor (default `HIGH`) | Green 5 mm LED → `GND` |
| **D8 (`BUZZER`)** | Emergency Siren | Output (`tone()`) | Alternating `1800 Hz` / `1000 Hz` (250 ms × 10 cycles = 5 s) | Passive Piezo Buzzer → `GND` |
| **GND** | Common Ground | Shared Reference | Required between both boards and breadboard rail | **NodeMCU `GND`** + Breadboard `GND` |
| **USB / 5V** | Power Supply | Power | Independent USB power (NodeMCU onboard regulator steps 5V → 3.3V) | Arduino USB-B & NodeMCU Micro-USB |

#### End-to-End Hardware & API Workflow

1. **Idle / Ready State:** On boot, the Arduino sets `SIGNAL = HIGH`, `GREEN_LED = HIGH`, and `RED_LED = LOW`. The NodeMCU connects to Wi-Fi (using credentials in gitignored `NodeMCU/secrets.h`), verifies `SOS_PIN` is `HIGH` (`SYSTEM READY`), and performs an initial status sync.
2. **Physical Panic Trigger:** Pressing the tactile button on Arduino `D2` pulls it `LOW`. The Arduino immediately switches `GREEN_LED` off, lights `RED_LED`, pulls `D3 (SIGNAL)` `LOW`, and sounds the 5-second dual-tone piezo siren on `D8` before releasing `D3` back `HIGH`.
3. **Authenticated HTTPS Dispatch:** Detecting `D7 (GPIO13) == LOW` through the 5V→3.3V divider, the NodeMCU sends an HTTPS `POST /api/iot/sos` request with header `x-device-key` (`IOT_DEVICE_KEY`) and JSON payload `{ userId, latitude, longitude, address }`. The backend ([`backend/routes/iotRoutes.js`](./backend/routes/iotRoutes.js)) persists the `IOT` emergency (`201`, or `409` if already active) and starts parallel Guardian alert fan-out.
4. **Closed-Loop Resolution Sync:** The NodeMCU polls `GET /api/iot/status?userId=<id>` every 5 seconds (and immediately after triggering). When the backend returns `"active":true`, NodeMCU drives `D6 (GPIO12)` `HIGH` so Arduino `D4` confirms active state; once resolved in the Mobile App, `"active":false` drops `D6` `LOW`, automatically clearing the Arduino back to `GREEN_LED = HIGH` and `RED_LED = LOW`.

### Android APK Release Download

- Prebuilt Android preview APKs (built via EAS `preview` profile in [`mobile/eas.json`](./mobile/eas.json)) can be downloaded from the repository's **GitHub Releases** page (`Releases → Latest → Assets → safeher-preview.apk`).
- Install on Android by enabling **Install unknown apps** for your browser/file manager, then sign in or toggle **Safe Demo Mode** on the Dashboard to test end-to-end without Twilio/Vonage trial restrictions.

---

## Repository Structure

```text
SafeHer/
├── README.md                  # Project overview, architecture, screenshots & setup guide
├── PROJECT_CONTEXT.md         # Complete technical baseline, DB schema, API & Socket inventory
├── .gitignore
├── docs/
│   └── screenshots/           # Guardian Web, Mobile & IoT hardware images embedded in README.md
├── backend/
│   ├── .env.example           # Backend environment template (including DEMO_MODE)
│   ├── .gitignore
│   ├── config/                # Sequelize / MySQL connection
│   ├── controllers/           # REST controllers (auth, emergency, guardian, iot, qr, admin)
│   ├── middleware/            # User JWT & Admin JWT middleware
│   ├── models/                # 8 Sequelize models + relation.js (including UserQr cascade)
│   ├── routes/                # Express routes (admin-guarded /test-call)
│   ├── services/              # Emergency fan-out, Demo Simulation, Guardian, Twilio, Vonage, QR
│   ├── utils/                 # Validation helpers
│   ├── package.json
│   └── server.js              # Express + Socket.IO entrypoint
├── guardian-web/
│   ├── .env.example           # Vite environment template
│   ├── .gitignore
│   ├── README.md              # Guardian Web docs
│   ├── public/favicon.svg     # SafeHer shield favicon
│   ├── src/
│   │   ├── components/        # StatusCard, LocationMap, Timeline, NotificationStatus, etc.
│   │   ├── mock/              # Isolated demo fixtures (used strictly in /demo or VITE_USE_MOCK)
│   │   ├── pages/             # EmergencyPage & NotFoundPage
│   │   ├── services/          # Guardian REST & Socket.IO clients
│   │   └── utils/             # Formatters & map helpers
│   ├── vercel.json
│   └── package.json
├── mobile/
│   ├── .env.example           # EXPO_PUBLIC_* environment template
│   ├── .gitignore
│   ├── README.md              # Mobile app docs
│   ├── plugins/               # Expo config plugin for Android background SOS service
│   ├── src/
│   │   ├── context/           # AuthContext (with full session/GPS/siren cleanup)
│   │   ├── navigation/        # Auth, Main & safe-area-aware Admin navigators
│   │   ├── screens/           # User & Admin screens (including guarded Demo Mode)
│   │   ├── services/          # API, Socket.IO, GPS lifecycle, shake, siren & background SOS
│   │   └── utils/             # Env-driven constants, validation & admin helpers
│   ├── app.json
│   ├── eas.json
│   └── package.json
├── Arduino/
│   └── Arduino.ino            # Panic button, siren & LEDs sketch (D3 SIGNAL, D4 STATUS_PIN)
└── NodeMCU/
    ├── NodeMCU.ino            # ESP8266 Wi-Fi SOS trigger & status polling sketch
    └── secrets.example.h      # Firmware credentials template (copy to gitignored secrets.h)
```

---

## Local Setup

### Prerequisites
- **Node.js** (LTS) and **npm**
- A running **MySQL** database instance
- **Expo / Android Studio** (native dev build required for background SOS, speech recognition, and Google Sign-In)
- **Twilio** & **Vonage** accounts *(optional — use Demo / Simulation Mode below to test end-to-end without trial restrictions)*
- **Arduino IDE** with ESP8266 board support *(only if flashing the hardware prototype)*

### 1. Backend API (`backend/`)

```bash
cd backend
npm install
cp .env.example .env
```

Edit `backend/.env` with your MySQL credentials, JWT secrets, `GUARDIAN_WEB_URL` (e.g., `http://localhost:5173`), and optional Twilio/Vonage/Google keys. Set `DEMO_MODE=true` if you want all SOS triggers to run in zero-cost simulation mode.

```bash
npm start
# or with auto-reload:
npm run dev
```

Verify health at `http://localhost:3000/`.

### 2. Guardian Web (`guardian-web/`)

```bash
cd guardian-web
npm install
cp .env.example .env
```

Set `VITE_API_URL=http://localhost:3000/api` (must include `/api`) and `VITE_SOCKET_URL=http://localhost:3000` in `guardian-web/.env`, then run:

```bash
npm run dev
```

- Open `http://localhost:5173/demo` (or `/demo/active`, `/demo/resolved`, `/demo/cancelled`) at any time for the standalone interactive simulation without needing a backend token.
- Real `/e/<token>` routes strictly query the backend and never silently fall back to mock data.

### 3. Mobile App (`mobile/`)

```bash
cd mobile
npm install
cp .env.example .env
```

Edit `mobile/.env` to set `EXPO_PUBLIC_API_URL=http://<your-computer-LAN-IP>:3000/api` (use your LAN IP on physical phones; falls back to the deployed Render URL if unset) and `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`, then start Expo:

```bash
npx expo start -c
```

For native modules (Android background SOS, speech recognition, Google Sign-In):

```bash
npx expo run:android
```

### 4. IoT Hardware Prototype (`Arduino/` & `NodeMCU/`)

1. Copy `NodeMCU/secrets.example.h` to `NodeMCU/secrets.h` (gitignored) and enter your Wi-Fi credentials, backend URL, and `IOT_DEVICE_KEY`.
2. Flash `Arduino/Arduino.ino` and `NodeMCU/NodeMCU.ino` via Arduino IDE.
3. Wire Arduino `D3 (SIGNAL)` → NodeMCU `D7 (GPIO13)` through a 5V-to-3.3V voltage divider, and NodeMCU `D6 (GPIO12)` → Arduino `D4 (STATUS_PIN)`.

---

## Demo / Simulation Mode (Testing Without Paid Trial Limits)

Because Twilio and Vonage free trials restrict messages/calls to verified/whitelisted phone numbers, SafeHer includes an opt-in Demo / Simulation flow across all three software modules (defaulting **off** in production):

1. **Guardian Web Standalone Demo:** Visit `/demo` (or `/demo/active`, `/demo/resolved`, `/demo/cancelled`) to observe simulated WhatsApp → SMS → Voice status progression, live moving Leaflet map coordinates, timeline updates, and one-click **"Simulate Resolve"**.
2. **Mobile + Backend Full-Stack Simulation:** Toggle **"Enable Safe Demo Mode"** on the Mobile Dashboard and tap **DEMO** (or set `DEMO_MODE=true` in `backend/.env`). The backend persists the real emergency, generates real tokenized Guardian links, bypasses Twilio/Vonage, and streams simulated channel updates + realistic live GPS coordinates over Socket.IO to any open Guardian Web `/e/<token>` page until resolved.

---

## Deployment & Sub-Project Docs

- **Render (Backend):** Configure variables from [`backend/.env.example`](./backend/.env.example) and match `GUARDIAN_WEB_URL` to your Vercel origin (no trailing slash).
- **Vercel (Guardian Web):** Configure `VITE_API_URL` and `VITE_SOCKET_URL`, then redeploy (`vercel.json` handles SPA rewrites).
- See [`PROJECT_CONTEXT.md`](./PROJECT_CONTEXT.md), [`guardian-web/README.md`](./guardian-web/README.md), and [`mobile/README.md`](./mobile/README.md) for module-specific documentation.

# SafeHer Mobile App

The SafeHer mobile client is built with **React Native** and **Expo** (React Navigation v7). It connects to the SafeHer REST API and Socket.IO server for authentication, emergency contacts, multi-trigger SOS alerts, live GPS tracking, alarm audio, history/resolution, personal QR display, and admin monitoring.

## Features

- **Authentication:** Email/password signup & login, env-driven Google Sign-In (`EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`, safely lazy-loaded so Expo Go does not crash), JWT session persistence, and automatic 401 cleanup.
- **Emergency Contacts:** Full CRUD with Indian phone validation and per-user uniqueness.
- **SOS Triggers:** Primary SOS button, foreground shake detection, foreground voice-keyword recognition, Android foreground background-SOS service, and a guarded **Demo / Simulation Mode** toggle on the Dashboard.
- **Live Tracking & Lifecycle Cleanup:** Both foreground and background-triggered emergencies stream live GPS over Socket.IO (`ensureLiveTrackingForEmergency`), and cleanly stop GPS watchers, sirens, and sockets on resolve, backend `emergencyEnded`, or logout.
- **History, Profile & Admin:** Auto-refreshing History tab, personal QR modal, and safe-area-aware read-only Admin tabs.

## Local Development

```bash
npm install
cp .env.example .env
```

Edit `mobile/.env` (see [`mobile/.env.example`](./.env.example)):

```env
EXPO_PUBLIC_API_URL=http://<your-computer-LAN-IP>:3000/api
EXPO_PUBLIC_SOCKET_URL=http://<your-computer-LAN-IP>:3000
EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=your_google_web_client_id.apps.googleusercontent.com
```

> If `EXPO_PUBLIC_API_URL` is omitted, the app falls back to the deployed Render backend (`https://safeher-ji7r.onrender.com/api`). On a physical device, always use your computer's LAN IP rather than `localhost`.

```bash
npx expo start -c        # Clear cache after changing .env
npx expo run:android     # Required for background SOS, speech recognition & Google Sign-In
```

For full architecture, API/Socket contracts, and Demo Mode instructions, see [`../README.md`](../README.md) and [`../PROJECT_CONTEXT.md`](../PROJECT_CONTEXT.md).

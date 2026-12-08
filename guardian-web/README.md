# SafeHer Guardian Web

A lightweight React + Vite single-page portal that lets an emergency contact open a unique, time-limited link (`/e/<token>` or `/emergency/<token>`) without installing the mobile app—or test the full experience via the isolated interactive simulation at `/demo`.

## Live Deployment

- **Guardian Web:** https://safeher-guardian-three.vercel.app
- **Interactive Demo:** https://safeher-guardian-three.vercel.app/demo
- **Backend API:** https://safeher-ji7r.onrender.com
- **Live URL Pattern:** `/e/<secure-token>` *(also accepts `/emergency/<secure-token>`)*

## Features

- Live Socket.IO tracking with auto-panning Leaflet map and connection status indicator (`Live stream`, `Simulated stream`, `Reconnecting`, `Offline`).
- Per-contact notification status (`contactId`-scoped `notification:update` events for WhatsApp, SMS, and Voice Call).
- Real-time deduplicated event timeline and automatic socket shutdown upon `emergency:resolved`.
- Strictly isolated Demo / Simulation Mode (`/demo`, `/demo/active`, `/demo/resolved`, `/demo/cancelled`) with scenario switcher and one-click **"Simulate Resolve"**; real `/e/:token` links never fall back to mock data on error.

## Local Development

```bash
npm install
cp .env.example .env
```

Edit `.env` (see [`guardian-web/.env.example`](./.env.example)):

```env
VITE_API_URL=http://localhost:3000/api
VITE_SOCKET_URL=http://localhost:3000
VITE_USE_MOCK=false
```

```bash
npm run dev      # Vite dev server (http://localhost:5173)
npm run lint     # Oxlint check
npm run build    # Production build -> dist/
npm run preview  # Preview production build
```

For full architecture and backend setup, see [`../README.md`](../README.md) and [`../PROJECT_CONTEXT.md`](../PROJECT_CONTEXT.md).

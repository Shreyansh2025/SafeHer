# SafeHer Mobile App

The SafeHer mobile application is built with React Native and Expo. It connects to the SafeHer REST API and Socket.IO server for authentication, emergency contact management, SOS alerts, active-emergency location updates, history and profile functions.

## Main features in this repository

- User signup/login and JWT-backed session storage.
- Emergency contacts CRUD.
- SOS from the primary UI button; shake and voice-keyword trigger code paths are also present.
- Active emergency tracking, Socket.IO room joining and foreground location sharing.
- SOS alarm audio and background SOS service code for compatible native builds.
- Emergency history and resolution controls.
- Profile management and a personal QR display.
- Admin sign-in, active emergency list, history and user list screens.

Some features depend on valid server/provider configuration, device permissions, and native build support. The presence of integration code does not guarantee that every feature works in Expo Go or every device/region.

## Tech stack

- React Native and Expo
- React Navigation
- Axios
- AsyncStorage
- Expo Location and Sensors
- Socket.IO Client
- Expo speech-recognition integration and a background service package
- Poppins and Nunito fonts

## Local development

Requirements: Node.js/npm, Expo tooling, and a running SafeHer backend.

```bash
npm install
npx expo start
```

The API base URL is configured in `src/utils/constants.js` and currently points to the deployed backend. For local development, set it to `http://<your-computer-LAN-IP>:3000/api`. A physical phone must use the computer's LAN address rather than `localhost`.

For Android, use a compatible development build for native modules/features such as background actions, Google Sign-In and speech recognition:

```bash
npx expo run:android
```

The project also has `ios` and web scripts in `package.json`; building native iOS locally generally requires macOS/Xcode. Check the Expo SDK and native dependency compatibility before creating a release build.

## Helpful source locations

```text
src/
├── context/AuthContext.js
├── navigation/          # Auth, main and admin navigation
├── screens/             # User and admin screens
├── services/
│   ├── api.js            # Axios client and REST helpers
│   ├── socket.js         # Authenticated Socket.IO client
│   ├── locationService.js
│   ├── shakeDetection.js
│   ├── backgroundSosService.js
│   └── sosAudioService.js
└── utils/                # API URL, styles and validation helpers
```

## Test checklist

Use consenting contacts and a controlled test environment:

1. Register and log in with a test user.
2. Add/edit/remove an emergency contact.
3. Trigger a test SOS and confirm the backend stores the emergency.
4. Confirm a Guardian link is generated when contact notifications are configured.
5. Check location updates, notification status and event timeline on the Guardian page.
6. Resolve the emergency and confirm live tracking/socket behavior stops.
7. Separately validate provider delivery and any native background trigger on a compatible device.

Do not rely on a test run as proof that emergency alerts will always be delivered in production.

For backend setup, environment variables, API endpoints, deployed links and security notes, see the [root project README](../README.md).

#ifndef SAFEHER_NODEMCU_SECRETS_H
#define SAFEHER_NODEMCU_SECRETS_H

// Copy this file to `NodeMCU/secrets.h` and fill in your local/deployed values.
// `NodeMCU/secrets.h` is gitignored — never commit real Wi-Fi or device keys.

#define WIFI_SSID "YOUR_WIFI_SSID"
#define WIFI_PASSWORD "YOUR_WIFI_PASSWORD"

// Base URL of the SafeHer backend WITHOUT a trailing slash
#define SAFEHER_BACKEND_BASE_URL "https://safeher-ji7r.onrender.com"

// Must match `IOT_DEVICE_KEY` in `backend/.env`
#define SAFEHER_IOT_DEVICE_KEY "REPLACE_WITH_IOT_DEVICE_KEY"

// Target SafeHer user ID and fallback device coordinates
#define SAFEHER_IOT_USER_ID 1
#define SAFEHER_DEFAULT_LATITUDE "22.7196"
#define SAFEHER_DEFAULT_LONGITUDE "75.8577"
#define SAFEHER_DEFAULT_ADDRESS "IoT device location"

#endif

#include <ESP8266WiFi.h>
#include <ESP8266HTTPClient.h>
#include <WiFiClientSecure.h>

#if defined(__has_include) && __has_include("secrets.h")
  #include "secrets.h"
#else
  #include "secrets.example.h"
#endif

const char* ssid = WIFI_SSID;
const char* password = WIFI_PASSWORD;
const char* deviceKey = SAFEHER_IOT_DEVICE_KEY;

const String serverUrl =
  String(SAFEHER_BACKEND_BASE_URL) + "/api/iot/sos";

const String statusUrl =
  String(SAFEHER_BACKEND_BASE_URL) + "/api/iot/status?userId=" + String(SAFEHER_IOT_USER_ID);

#define SOS_PIN 13       // D7: SOS input from Arduino D3 (active-LOW)
#define STATUS_OUT 12    // D6: status output to Arduino D4 (active-HIGH)

bool ready = false;
unsigned long lastStatusCheck = 0;

void setup() {
  Serial.begin(115200);

  pinMode(SOS_PIN, INPUT);
  pinMode(STATUS_OUT, OUTPUT);
  digitalWrite(STATUS_OUT, LOW);

  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  WiFi.persistent(false);
  WiFi.begin(ssid, password);

  Serial.print("Connecting");
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }

  Serial.println("\nWiFi Connected!");
  Serial.println(WiFi.localIP());
  checkStatus();
}

void checkStatus() {
  if (WiFi.status() != WL_CONNECTED) return;

  WiFiClientSecure client;
  client.setInsecure();  // Prototype only — configure CA cert / fingerprint for production
  HTTPClient https;

  if (!https.begin(client, statusUrl)) return;

  https.addHeader("x-device-key", deviceKey);

  int code = https.GET();
  if (code == 200) {
    String response = https.getString();
    Serial.println(response);

    // Backend JSON includes "active":true or "active":false.
    if (response.indexOf("\"active\":true") >= 0) {
      digitalWrite(STATUS_OUT, HIGH);
    } else if (response.indexOf("\"active\":false") >= 0) {
      digitalWrite(STATUS_OUT, LOW);
    }
  } else {
    Serial.printf("Status HTTP: %d\n", code);
  }

  https.end();
}

void sendSOS() {
  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("WiFi disconnected; cannot send SOS");
    return;
  }

  WiFiClientSecure client;
  client.setInsecure();  // Prototype only — configure CA cert / fingerprint for production
  HTTPClient https;

  if (!https.begin(client, serverUrl)) {
    Serial.println("HTTPS connection failed");
    return;
  }

  https.addHeader("Content-Type", "application/json");
  https.addHeader("x-device-key", deviceKey);

  String body =
    String("{\"userId\":") + String(SAFEHER_IOT_USER_ID) +
    ",\"latitude\":" + String(SAFEHER_DEFAULT_LATITUDE) +
    ",\"longitude\":" + String(SAFEHER_DEFAULT_LONGITUDE) +
    ",\"address\":\"" + String(SAFEHER_DEFAULT_ADDRESS) + "\"}";

  int code = https.POST(body);

  Serial.printf("SOS HTTP Response: %d\n", code);
  Serial.println(https.getString());

  https.end();

  // Refresh status after triggering.
  checkStatus();
}

void loop() {
  int signal = digitalRead(SOS_PIN);

  if (!ready) {
    if (signal == HIGH) {
      ready = true;
      Serial.println("SYSTEM READY");
    }
    delay(50);
    return;
  }

  if (signal == LOW) {
    Serial.println("SOS RECEIVED!");

    sendSOS();

    while (digitalRead(SOS_PIN) == LOW) {
      delay(50);
    }

    Serial.println("SOS END");
  }

  if (millis() - lastStatusCheck >= 5000) {
    lastStatusCheck = millis();
    checkStatus();
  }

  delay(20);
}

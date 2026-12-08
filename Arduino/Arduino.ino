// SafeHer Arduino Panic Button, Buzzer & Status Indicator Sketch
// Wiring notes:
//   - D2 (BUTTON)     -> Momentary push button to GND (active-LOW)
//   - D3 (SIGNAL)     -> NodeMCU D7 (GPIO13 / SOS_PIN) via 5V-to-3.3V voltage divider
//   - D4 (STATUS_PIN) <- NodeMCU D6 (GPIO12 / STATUS_OUT) (3.3V HIGH is valid on 5V Arduino)
//   - D5 (RED_LED)    -> Active SOS LED (with resistor)
//   - D6 (GREEN_LED)  -> Safe / Idle LED (with resistor)
//   - D8 (BUZZER)     -> Passive piezo buzzer

#define BUTTON 2
#define SIGNAL 3      // Active-LOW SOS trigger output to NodeMCU D7
#define STATUS_PIN 4  // Active-HIGH backend status input from NodeMCU D6 (separated from D3)
#define RED_LED 5
#define GREEN_LED 6
#define BUZZER 8

bool sosActive = false;
bool backendConfirmedActive = false;

void setup() {
  pinMode(BUTTON, INPUT_PULLUP);
  pinMode(BUZZER, OUTPUT);
  pinMode(SIGNAL, OUTPUT);
  pinMode(STATUS_PIN, INPUT);
  pinMode(RED_LED, OUTPUT);
  pinMode(GREEN_LED, OUTPUT);

  digitalWrite(SIGNAL, HIGH);
  digitalWrite(RED_LED, LOW);
  digitalWrite(GREEN_LED, HIGH);
}

void emergencySiren() {
  for (int i = 0; i < 10; i++) {
    tone(BUZZER, 1800);
    delay(250);
    tone(BUZZER, 1000);
    delay(250);
  }
  noTone(BUZZER);
}

void loop() {
  if (!sosActive && digitalRead(BUTTON) == LOW) {
    sosActive = true;
    backendConfirmedActive = false;

    digitalWrite(RED_LED, HIGH);
    digitalWrite(GREEN_LED, LOW);

    digitalWrite(SIGNAL, LOW);
    emergencySiren();
    digitalWrite(SIGNAL, HIGH);

    while (digitalRead(BUTTON) == LOW) {
      delay(20);
    }
  }

  if (sosActive) {
    // Wait until NodeMCU confirms the backend SOS is active.
    if (digitalRead(STATUS_PIN) == HIGH) {
      backendConfirmedActive = true;
    }

    // After active was confirmed, LOW means backend reports resolved.
    if (backendConfirmedActive &&
        digitalRead(STATUS_PIN) == LOW) {
      sosActive = false;
      backendConfirmedActive = false;

      digitalWrite(RED_LED, LOW);
      digitalWrite(GREEN_LED, HIGH);
    }
  }

  delay(20);
}

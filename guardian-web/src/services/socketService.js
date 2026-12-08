import { io } from "socket.io-client";
import { SOCKET_URL, USE_MOCK } from "../config";

/**
 * connectToEmergency(token, handlers, start, options)
 * Returns a disconnect() function.
 *
 * Real mode: read-only Socket.IO connection authenticated by the secret
 * Guardian token. Server events:
 *   location:update          { latitude, longitude, accuracy?, timestamp }
 *   notification:update      { contactId?, whatsapp, sms, voiceCall }
 *   timeline:event           { id, type, label, time }
 *   emergency:resolved       { status, endedAt }
 */
export function connectToEmergency(
  token,
  {
    onLocationUpdate,
    onNotificationUpdate,
    onTimelineEvent,
    onResolved,
    onConnectionChange,
  },
  start,
  { demo = false } = {},
) {
  if (demo || USE_MOCK) {
    onConnectionChange?.("simulated");

    let lat = Number(start?.latitude ?? 22.7196);
    let lng = Number(start?.longitude ?? 75.8577);
    const contactId = start?.contactId ?? start?.contact?.id ?? 101;
    let tick = 0;

    const timers = [];
    const schedule = (ms, fn) => {
      timers.push(setTimeout(fn, ms));
    };

    // Simulate multi-channel alert delivery progression
    schedule(1200, () => {
      onNotificationUpdate?.({ contactId, whatsapp: "SENT" });
      onTimelineEvent?.({
        id: `demo-wa-${Date.now()}`,
        type: "WHATSAPP_SENT",
        time: new Date().toISOString(),
        label: "WhatsApp alert delivered (Simulated)",
      });
    });

    schedule(2400, () => {
      onNotificationUpdate?.({ contactId, sms: "SENT" });
      onTimelineEvent?.({
        id: `demo-sms-${Date.now()}`,
        type: "SMS_SENT",
        time: new Date().toISOString(),
        label: "SMS alert delivered (Simulated)",
      });
    });

    schedule(3600, () => {
      onNotificationUpdate?.({ contactId, voiceCall: "SENT" });
      onTimelineEvent?.({
        id: `demo-call-${Date.now()}`,
        type: "CALL_PLACED",
        time: new Date().toISOString(),
        label: "Automated voice call placed (Simulated)",
      });
    });

    // Simulate realistic urban movement every 3s
    const intervalId = setInterval(() => {
      tick += 1;
      lat = Number((lat + 0.00028 + Math.sin(tick * 0.6) * 0.00005).toFixed(6));
      lng = Number((lng + 0.00021 + Math.cos(tick * 0.5) * 0.00004).toFixed(6));
      const nowIso = new Date().toISOString();

      onLocationUpdate?.({
        latitude: lat,
        longitude: lng,
        accuracy: 7 + (tick % 6),
        timestamp: nowIso,
      });

      if (tick % 3 === 0) {
        onTimelineEvent?.({
          id: `demo-loc-${tick}`,
          type: "LOCATION_UPDATED",
          time: nowIso,
          label: `Live GPS updated (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
        });
      }
    }, 3000);

    return () => {
      timers.forEach((id) => clearTimeout(id));
      clearInterval(intervalId);
    };
  }

  if (!SOCKET_URL) {
    onConnectionChange?.("offline");
    return () => {};
  }

  onConnectionChange?.("connecting");

  const socket = io(SOCKET_URL, {
    auth: { guardianToken: token },
    transports: ["websocket"],
    reconnection: true,
    reconnectionAttempts: 10,
    reconnectionDelay: 1000,
    timeout: 10000,
  });

  socket.on("guardian:joined", (data) => {
    onConnectionChange?.("live");
    console.log("Guardian socket connected:", data?.emergencyId);
  });

  socket.on("location:update", (update) => {
    onLocationUpdate?.(update);
  });

  socket.on("notification:update", (update) => {
    onNotificationUpdate?.(update);
  });

  socket.on("timeline:event", (event) => {
    onTimelineEvent?.(event);
  });

  socket.on("emergency:resolved", (data) => {
    onConnectionChange?.("offline");
    onResolved?.(data);
    // A resolved emergency must not keep a Guardian socket alive.
    socket.disconnect();
  });

  socket.on("disconnect", () => {
    onConnectionChange?.("reconnecting");
  });

  socket.on("connect_error", (error) => {
    onConnectionChange?.("offline");
    console.warn("Guardian socket error:", error.message);
  });

  return () => socket.disconnect();
}

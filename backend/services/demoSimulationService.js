const activeSimulations = new Map();

const isDemoModeEnabled = (options = {}) =>
  String(process.env.DEMO_MODE || "").trim().toLowerCase() === "true" ||
  options?.simulate === true;

const stopSimulation = (emergencyId) => {
  const entry = activeSimulations.get(emergencyId);
  if (!entry) return;

  for (const timer of entry.timeouts) {
    clearTimeout(timer);
  }
  if (entry.interval) {
    clearInterval(entry.interval);
  }

  activeSimulations.delete(emergencyId);
};

const startSimulation = ({
  emergencyId,
  userId,
  contactJobs = [],
  startLat,
  startLng,
  io,
  guardianService,
}) => {
  stopSimulation(emergencyId);

  const entry = { timeouts: [], interval: null };
  activeSimulations.set(emergencyId, entry);

  const schedule = (ms, fn) => {
    const timer = setTimeout(async () => {
      if (!activeSimulations.has(emergencyId)) return;
      try {
        await fn();
      } catch (error) {
        console.warn("⚠️ Demo simulation step error:", error.message);
      }
    }, ms);
    entry.timeouts.push(timer);
  };

  // Simulated multi-channel alert progression (zero Twilio/Vonage calls)
  if (contactJobs.length > 0) {
    schedule(800, async () => {
      await Promise.allSettled(
        contactJobs.map(async ({ guardianLink }) => {
          if (!guardianLink) return;
          await guardianLink.update({ whatsappStatus: "SENT" });
          guardianService.emitNotificationUpdate(guardianLink);
        }),
      );
      await guardianService.logEvent(
        emergencyId,
        "WHATSAPP_SENT",
        "WhatsApp notification sent (Simulated Demo)",
      );
    });

    schedule(1600, async () => {
      await Promise.allSettled(
        contactJobs.map(async ({ guardianLink }) => {
          if (!guardianLink) return;
          await guardianLink.update({ smsStatus: "SENT" });
          guardianService.emitNotificationUpdate(guardianLink);
        }),
      );
      await guardianService.logEvent(
        emergencyId,
        "SMS_SENT",
        "SMS notification sent (Simulated Demo)",
      );
    });

    schedule(2400, async () => {
      await Promise.allSettled(
        contactJobs.map(async ({ guardianLink, notification }) => {
          if (guardianLink) {
            await guardianLink.update({ callStatus: "SENT" });
            guardianService.emitNotificationUpdate(guardianLink);
          }
          if (notification) {
            await notification.update({
              status: "SENT",
              sentAt: new Date(),
              message: "SafeHer Demo SOS Alert (Simulated)",
            });
          }
        }),
      );
      await guardianService.logEvent(
        emergencyId,
        "CALL_PLACED",
        "Voice call placed (Simulated Demo)",
      );
    });
  }

  // Simulated live GPS coordinate progression over Socket.IO
  let lat = Number(startLat);
  let lng = Number(startLng);
  let step = 0;
  const MAX_STEPS = 20;

  entry.interval = setInterval(async () => {
    if (!activeSimulations.has(emergencyId)) return;

    step += 1;
    if (step > MAX_STEPS) {
      stopSimulation(emergencyId);
      return;
    }

    // Gentle realistic movement (~35–45 meters per step)
    lat = Number((lat + 0.00032 + Math.sin(step * 0.5) * 0.00005).toFixed(6));
    lng = Number((lng + 0.00024 + Math.cos(step * 0.4) * 0.00004).toFixed(6));
    const accuracy = 7 + (step % 6);

    try {
      const stillActive = await guardianService.handleLocationUpdate(
        emergencyId,
        lat,
        lng,
      );

      if (!stillActive) {
        stopSimulation(emergencyId);
        return;
      }

      if (io) {
        io.to(`guardian:${emergencyId}`).emit("location:update", {
          latitude: lat,
          longitude: lng,
          accuracy,
          timestamp: new Date().toISOString(),
        });

        io.to(`emergency:${emergencyId}`).emit("receiveLocation", {
          emergencyId,
          userId,
          latitude: lat,
          longitude: lng,
          accuracy,
        });
      }
    } catch (error) {
      console.warn("⚠️ Demo simulation location tick error:", error.message);
    }
  }, 3500);

  return true;
};

module.exports = {
  isDemoModeEnabled,
  startSimulation,
  stopSimulation,
};

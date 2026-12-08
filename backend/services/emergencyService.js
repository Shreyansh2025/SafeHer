const {
  Emergency,
  EmergencyContact,
  Notification,
  User,
} = require("../models/relation");

const guardianService = require("./guardianService");
const demoSimulationService = require("./demoSimulationService");
const { sendWhatsApp ,makeVoiceCall} = require("./twilioService");
const { sendSMS } = require("./vonageService");

let io = null;

const setIo = (ioInstance) => {
  io = ioInstance;
};

const VALID_TRIGGER_TYPES = new Set([
  "SOS_BUTTON",
  "SHAKE",
  "IOT",
  "VOICE",
  "SMARTWATCH",
]);

const normalizeTriggerType = (value) => {
  const type = String(value || "SOS_BUTTON").trim().toUpperCase();
  return VALID_TRIGGER_TYPES.has(type) ? type : "SOS_BUTTON";
};

const validateCoordinates = (latitude, longitude) => {
  const lat = Number(latitude);
  const lng = Number(longitude);

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    const error = new Error("Latitude and longitude must be valid numbers.");
    error.code = "INVALID_COORDINATES";
    throw error;
  }

  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    const error = new Error("Latitude or longitude is outside a valid range.");
    error.code = "INVALID_COORDINATES";
    throw error;
  }

  return { lat, lng };
};

const updateGuardianLinkStatus = async (guardianLink, patch) => {
  if (!guardianLink) return;

  try {
    await guardianLink.update(patch);
    guardianService.emitNotificationUpdate(guardianLink);
  } catch (error) {
    console.error("⚠️ Could not save Guardian channel status:", error.message);
  }
};

const extractSettledResult = (settled, channel) => {
  if (settled.status === "fulfilled" && settled.value) {
    return settled.value;
  }

  const reason =
    settled.status === "rejected"
      ? settled.reason?.message || String(settled.reason || "Provider error")
      : "No provider result";

  console.error(`❌ ${channel} exception:`, reason);
  return { success: false, channel, reason };
};

const dispatchContactAlerts = async ({
  contact,
  notification,
  guardianLink,
  guardianUrl,
  googleMapsLink,
  userName,
}) => {
  const alertMessage = guardianUrl
    ? `🚨 SAFEHER SOS! ${userName} needs help. Guardian: ${guardianUrl} | Maps: ${googleMapsLink}`
    : `🚨 SAFEHER SOS! ${userName} needs help. Maps: ${googleMapsLink}`;

  let whatsappResult = { success: false, reason: "Not attempted" };
  let smsResult = { success: false, reason: "Not attempted" };
  let callResult = { success: false, reason: "Not attempted" };

  if (!contact.phone) {
    console.warn("⚠️ Contact has no phone number:", contact.id);
    await updateGuardianLinkStatus(guardianLink, {
      whatsappStatus: "FAILED",
      smsStatus: "FAILED",
      callStatus: "FAILED",
    });
  } else {
    const [waSettled, smsSettled, callSettled] = await Promise.allSettled([
      Promise.resolve()
        .then(() =>
          sendWhatsApp(
            contact.phone,
            alertMessage,
            userName,
            guardianUrl || googleMapsLink,
          ),
        )
        .then(async (res) => {
          await updateGuardianLinkStatus(guardianLink, {
            whatsappStatus: res?.success ? "SENT" : "FAILED",
          });
          return res;
        })
        .catch(async (err) => {
          await updateGuardianLinkStatus(guardianLink, {
            whatsappStatus: "FAILED",
          });
          throw err;
        }),
      Promise.resolve()
        .then(() => sendSMS(contact.phone, alertMessage))
        .then(async (res) => {
          await updateGuardianLinkStatus(guardianLink, {
            smsStatus: res?.success ? "SENT" : "FAILED",
          });
          return res;
        })
        .catch(async (err) => {
          await updateGuardianLinkStatus(guardianLink, {
            smsStatus: "FAILED",
          });
          throw err;
        }),
      Promise.resolve()
        .then(() => makeVoiceCall(contact.phone, userName))
        .then(async (res) => {
          await updateGuardianLinkStatus(guardianLink, {
            callStatus: res?.success ? "SENT" : "FAILED",
          });
          return res;
        })
        .catch(async (err) => {
          await updateGuardianLinkStatus(guardianLink, {
            callStatus: "FAILED",
          });
          throw err;
        }),
    ]);

    whatsappResult = extractSettledResult(waSettled, "whatsapp");
    smsResult = extractSettledResult(smsSettled, "sms");
    callResult = extractSettledResult(callSettled, "voice");
  }

  const contactNotified = Boolean(
    whatsappResult.success || smsResult.success || callResult.success,
  );

  if (notification) {
    try {
      await notification.update({
        status: contactNotified ? "SENT" : "FAILED",
        sentAt: contactNotified ? new Date() : null,
        message: alertMessage,
      });
    } catch (error) {
      console.error("⚠️ Could not update notification record:", error.message);
    }
  }

  return {
    contactNotified,
    whatsappSuccess: Boolean(whatsappResult.success),
    smsSuccess: Boolean(smsResult.success),
    callSuccess: Boolean(callResult.success),
  };
};

const dispatchAlertsInBackground = async ({
  emergencyId,
  contactJobs,
  googleMapsLink,
  userName,
}) => {
  const settledJobs = await Promise.allSettled(
    contactJobs.map((job) =>
      dispatchContactAlerts({
        ...job,
        googleMapsLink,
        userName,
      }),
    ),
  );

  let whatsappSent = 0;
  let whatsappFailed = 0;
  let smsSent = 0;
  let smsFailed = 0;
  let callsPlaced = 0;
  let callsFailed = 0;
  let contactsNotified = 0;
  let contactsFailed = 0;

  for (const settled of settledJobs) {
    if (settled.status !== "fulfilled") {
      contactsFailed++;
      whatsappFailed++;
      smsFailed++;
      callsFailed++;
      console.error("❌ Contact alert fan-out error:", settled.reason?.message || settled.reason);
      continue;
    }

    const r = settled.value;
    if (r.contactNotified) contactsNotified++;
    else contactsFailed++;

    if (r.whatsappSuccess) whatsappSent++;
    else whatsappFailed++;

    if (r.smsSuccess) smsSent++;
    else smsFailed++;

    if (r.callSuccess) callsPlaced++;
    else callsFailed++;
  }

  const totalSent = whatsappSent + smsSent + callsPlaced;
  const totalFailed = whatsappFailed + smsFailed + callsFailed;

  console.log("\n📊 EMERGENCY ALERT SUMMARY (async fan-out)");
  console.log(`   👥 Contacts: ${contactJobs.length}`);
  console.log(`   ✅ Contacts notified: ${contactsNotified}`);
  console.log(`   ❌ Contacts failed: ${contactsFailed}`);
  console.log(`   💬 WhatsApp: ${whatsappSent} sent, ${whatsappFailed} failed`);
  console.log(`   📩 SMS: ${smsSent} sent, ${smsFailed} failed`);
  console.log(`   📞 Calls: ${callsPlaced} placed, ${callsFailed} failed`);
  console.log(`   📊 Total channels sent: ${totalSent}`);
  console.log(`   📊 Total channels failed: ${totalFailed}`);

  const eventTasks = [];
  if (whatsappSent > 0) {
    eventTasks.push(
      guardianService.logEvent(emergencyId, "WHATSAPP_SENT", "WhatsApp notification sent"),
    );
  }
  if (whatsappFailed > 0) {
    eventTasks.push(
      guardianService.logEvent(emergencyId, "WHATSAPP_FAILED", "WhatsApp notification failed"),
    );
  }
  if (smsSent > 0) {
    eventTasks.push(
      guardianService.logEvent(emergencyId, "SMS_SENT", "SMS notification sent"),
    );
  }
  if (smsFailed > 0) {
    eventTasks.push(
      guardianService.logEvent(emergencyId, "SMS_FAILED", "SMS notification failed"),
    );
  }
  if (callsPlaced > 0) {
    eventTasks.push(
      guardianService.logEvent(emergencyId, "CALL_PLACED", "Voice call placed"),
    );
  }
  if (callsFailed > 0) {
    eventTasks.push(
      guardianService.logEvent(emergencyId, "CALL_FAILED", "Voice call failed"),
    );
  }

  await Promise.allSettled(eventTasks);
};

/* =========================================================
   CREATE EMERGENCY
========================================================= */

const createEmergency = async (
  userId,
  latitude,
  longitude,
  address,
  triggerType = "SOS_BUTTON",
  options = {},
) => {
  try {
    const { lat, lng } = validateCoordinates(latitude, longitude);
    const simulated = demoSimulationService.isDemoModeEnabled(options);

    const user = await User.findByPk(userId);

    if (!user) {
      throw new Error("User not found");
    }

    // One ACTIVE emergency per user.
    const activeEmergency = await Emergency.findOne({
      where: { userId, status: "ACTIVE" },
      order: [["startedAt", "DESC"]],
    });

    if (activeEmergency) {
      const error = new Error("SOS is already active.");
      error.code = "ACTIVE_SOS_EXISTS";
      error.emergency = activeEmergency;
      throw error;
    }

    const normalizedTriggerType = normalizeTriggerType(triggerType);

    const contacts = await EmergencyContact.findAll({
      where: { userId },
      order: [["createdAt", "ASC"]],
    });

    // Guardian links are part of the real notification flow. Do not silently
    // skip link creation because the base URL is missing in live mode.
    const hasGuardianBaseUrl = Boolean((process.env.GUARDIAN_WEB_URL || "").trim());
    if (contacts.length > 0 && !simulated) {
      guardianService.getGuardianBaseUrl();
    }

    const emergency = await Emergency.create({
      userId,
      latitude: lat,
      longitude: lng,
      address,
      triggerType: normalizedTriggerType,
    });

    await guardianService.logEvent(
      emergency.id,
      "SOS_TRIGGERED",
      simulated
        ? `Demo SOS triggered (${normalizedTriggerType})`
        : `SOS triggered (${normalizedTriggerType})`,
    );
    await guardianService.logEvent(
      emergency.id,
      "EMERGENCY_CREATED",
      simulated ? "Simulated emergency created (Demo Mode)" : "Emergency created",
    );

    const notificationData = contacts.map((contact) => ({
      emergencyId: emergency.id,
      contactId: contact.id,
      message: simulated ? "SafeHer Demo SOS alert" : "SafeHer SOS alert",
      type: "SOS_ALERT",
      status: "PENDING",
    }));

    let notificationRecords = [];

    if (notificationData.length > 0) {
      notificationRecords = await Notification.bulkCreate(notificationData);
    }

    const googleMapsLink = `https://maps.google.com/?q=${lat},${lng}`;
    const userName = user.name || "SafeHer User";

    // Create Guardian links upfront so they exist immediately when SOS returns.
    const linkResults = await Promise.allSettled(
      contacts.map((contact) =>
        guardianService.createLink(emergency.id, contact.id),
      ),
    );

    const contactJobs = contacts.map((contact, idx) => {
      const notification = notificationRecords.find(
        (record) => record.contactId === contact.id,
      );
      const linkSettled = linkResults[idx];
      let guardianLink = null;
      if (linkSettled.status === "fulfilled") {
        guardianLink = linkSettled.value;
      } else {
        console.error(
          `❌ Guardian link creation failed for contact ${contact.id}:`,
          linkSettled.reason?.message || linkSettled.reason,
        );
      }

      const guardianUrl =
        guardianLink && hasGuardianBaseUrl
          ? guardianService.buildGuardianUrl(guardianLink.token)
          : null;

      return {
        contact,
        notification,
        guardianLink,
        guardianUrl,
      };
    });

    if (simulated) {
      demoSimulationService.startSimulation({
        emergencyId: emergency.id,
        userId,
        contactJobs,
        startLat: lat,
        startLng: lng,
        io,
        guardianService,
      });
    } else if (contactJobs.length > 0) {
      // Non-blocking multi-channel fan-out: external Twilio/Vonage latency or
      // trial restrictions never block or time out the SOS trigger HTTP response.
      void dispatchAlertsInBackground({
        emergencyId: emergency.id,
        contactJobs,
        googleMapsLink,
        userName,
      }).catch((err) => {
        console.error("❌ Unhandled background alert fan-out error:", err.message);
      });
    }

    const guardianLinks = contactJobs
      .filter((job) => job.guardianUrl)
      .map((job) => ({
        contactId: job.contact.id,
        contactName: job.contact.name,
        url: job.guardianUrl,
      }));

    return {
      emergency,
      notifications: notificationRecords.length,
      simulated,
      dispatchStatus: simulated
        ? "SIMULATED"
        : contactJobs.length > 0
          ? "DISPATCHING"
          : "NO_CONTACTS",
      guardianLinks,
      contactsNotified: 0,
      contactsFailed: 0,
      whatsappSent: 0,
      whatsappFailed: 0,
      smsSent: 0,
      smsFailed: 0,
      callsPlaced: 0,
      callsFailed: 0,
      totalSent: 0,
      totalFailed: 0,
    };
  } catch (error) {
    console.error("❌ Error creating emergency:", error);
    throw error;
  }
};

/* =========================================================
   GET ALL EMERGENCIES
========================================================= */

const getAllEmergencies = async (userId) => {
  try {
    return await Emergency.findAll({
      where: { userId },
      order: [["createdAt", "DESC"]],
    });
  } catch (error) {
    console.error("❌ Error fetching emergencies:", error);
    throw error;
  }
};

/* =========================================================
   RESOLVE EMERGENCY
========================================================= */

const resolveEmergency = async (emergencyId, userId) => {
  try {
    const emergency = await Emergency.findOne({
      where: {
        id: emergencyId,
        userId,
        status: "ACTIVE",
      },
    });

    if (!emergency) {
      throw new Error("Emergency not found or already resolved");
    }

    emergency.status = "RESOLVED";
    emergency.endedAt = new Date();

    await emergency.save();

    await guardianService.logEvent(
      emergency.id,
      "EMERGENCY_RESOLVED",
      "Emergency resolved",
    );

    guardianService.forgetEmergency(emergency.id);
    demoSimulationService.stopSimulation(emergency.id);

    if (io) {
      io.to(`guardian:${emergency.id}`).emit("emergency:resolved", {
        status: "RESOLVED",
        endedAt: emergency.endedAt,
      });
    }

    // Give the resolved event a chance to reach Guardian browsers before
    // closing their server-side sockets. No future location packet is
    // accepted anyway because sendLocation re-checks ACTIVE state.
    setTimeout(() => {
      if (io) {
        io.in(`guardian:${emergency.id}`).disconnectSockets(true);
      }
    }, 250);

    return emergency;
  } catch (error) {
    console.error("❌ Error resolving emergency:", error);
    throw error;
  }
};

module.exports = {
  createEmergency,
  getAllEmergencies,
  resolveEmergency,
  setIo,
};

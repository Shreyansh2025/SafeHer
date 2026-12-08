const emergencyService = require('../services/emergencyService');
const { makeVoiceCall } = require("../services/twilioService");
const trigger = async (req, res) => {
  try {
    const { latitude, longitude, address, triggerType, simulate } = req.body || {};

    const userId = req.user.id;

    // Basic validation
    if (latitude === undefined || longitude === undefined) {
      return res.status(400).json({
        success: false,
        message: "Latitude and longitude are required.",
      });
    }

    const result = await emergencyService.createEmergency(
      userId,
      latitude,
      longitude,
      address,
      triggerType,
      { simulate: simulate === true },
    );

    let message =
      "SOS triggered successfully. Emergency contacts were notified.";

    if (result.simulated) {
      message =
        "Demo SOS simulation started. Simulated alerts and live GPS updates are active.";
    } else if (result.dispatchStatus === "DISPATCHING") {
      message =
        "SOS triggered successfully. Notifying emergency contacts in the background.";
    } else if (result.contactsNotified === 0) {
      if (result.notifications === 0) {
        message = "SOS recorded, but no emergency contacts are configured.";
      } else {
        message = "SOS recorded, but no emergency contact could be notified.";
      }
    } else if (result.contactsFailed > 0) {
      message =
        "SOS triggered. Some emergency contacts were notified, but some notifications failed.";
    }

    return res.status(201).json({
      success: true,
      message,
      emergency: result,
    });
  } catch (error) {
    console.error("❌ Failed to trigger SOS:", error);

  if (error.code === "ACTIVE_SOS_EXISTS") {
    return res.status(409).json({
      success: false,
      message: "SOS is already active.",
      emergency: error.emergency,
    });
  }

  if (error.code === "GUARDIAN_WEB_URL_MISSING") {
    return res.status(503).json({
      success: false,
      message: error.message,
    });
  }

  if (error.code === "INVALID_COORDINATES") {
    return res.status(400).json({
      success: false,
      message: error.message,
    });
  }

  return res.status(500).json({
    success: false,
    message: "Failed to trigger SOS",
  });
  }
};

const getAll = async (req, res) => {
  try {
    const userId = req.user.id;

    const emergencies = await emergencyService.getAllEmergencies(userId);

    return res.status(200).json({
      success: true,
      message: "Emergencies fetched successfully",
      data: emergencies,
    });
  } catch (error) {
    return res.status(500).json({
      error: "Failed to fetch emergencies",
    });
  }
};

const resolve = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    const emergency = await emergencyService.resolveEmergency(id, userId);

    return res.status(200).json({
      message: "SOS resolved successfully",
      emergency,
    });
  } catch (error) {
    if (error.message === "Emergency not found" || error.message === "Emergency not found or already resolved") {
      return res.status(404).json({
        message: "Emergency not found",
      });
    }

    return res.status(500).json({
      error: "Failed to resolve SOS",
    });
  }
};

/* =========================================================
   TEST VOICE CALL
========================================================= */

const testCall = async (req, res) => {
  try {
    const { phone, name } = req.body || {};

    if (!phone || typeof phone !== "string") {
      return res.status(400).json({
        success: false,
        message: "A valid phone number string is required",
      });
    }

    const cleanedPhone = phone.trim().replace(/[\s\-().]/g, "");
    if (!/^(\+?\d{10,15})$/.test(cleanedPhone)) {
      return res.status(400).json({
        success: false,
        message: "Invalid phone number format. Provide 10-15 digits (optional leading +).",
      });
    }

    const safeName =
      typeof name === "string" && name.trim()
        ? name.trim().slice(0, 80)
        : "Test User";

    const result = await makeVoiceCall(cleanedPhone, safeName);

    return res.status(result.success ? 200 : 502).json(result);
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};


module.exports = {
  trigger,
  testCall,
  getAll,
  resolve
};

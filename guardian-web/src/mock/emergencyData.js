const makeBase = (now = Date.now()) => {
  const startedAt = new Date(now - 90 * 1000).toISOString();
  const lastUpdated = new Date(now - 5 * 1000).toISOString();

  return {
    emergencyId: "DEMO-105",
    contactId: 101,
    userName: "Ananya Sharma",
    triggerType: "SOS_BUTTON", // SOS_BUTTON | SHAKE | IOT | VOICE | SMARTWATCH
    latitude: 22.7196,
    longitude: 75.8577,
    locationAccuracy: 9,
    startedAt,
    lastUpdated,
    endedAt: null,
    contact: {
      id: 101,
      name: "Priya Sharma (Mother)",
      phone: "+919800001234",
    },
    notifications: {
      whatsapp: "PENDING", // SENT | FAILED | PENDING | NOT_AVAILABLE
      sms: "PENDING",
      voiceCall: "PENDING",
    },
  };
};

export function getDemoEmergency(scenarioOrToken = "active") {
  const key = String(scenarioOrToken || "active").toLowerCase();
  const now = Date.now();
  const base = makeBase(now);

  if (key === "active" || key === "abc123") {
    return { ...base, status: "ACTIVE" };
  }

  if (key === "resolved" || key === "resolved123") {
    return {
      ...base,
      status: "RESOLVED",
      endedAt: new Date(now - 10 * 1000).toISOString(),
      notifications: {
        whatsapp: "SENT",
        sms: "SENT",
        voiceCall: "SENT",
      },
    };
  }

  if (key === "cancelled" || key === "cancelled123") {
    return {
      ...base,
      status: "CANCELLED",
      endedAt: new Date(now - 30 * 1000).toISOString(),
      notifications: {
        whatsapp: "SENT",
        sms: "SENT",
        voiceCall: "NOT_AVAILABLE",
      },
    };
  }

  return null;
}

export const mockEmergencies = {
  active: getDemoEmergency("active"),
  resolved: getDemoEmergency("resolved"),
  cancelled: getDemoEmergency("cancelled"),
  ABC123: getDemoEmergency("active"),
  RESOLVED123: getDemoEmergency("resolved"),
  CANCELLED123: getDemoEmergency("cancelled"),
};

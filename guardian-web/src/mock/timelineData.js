export function getDemoTimeline(scenarioOrToken = "active") {
  const key = String(scenarioOrToken || "active").toLowerCase();
  const now = Date.now();
  const t = (offsetSec) => new Date(now - offsetSec * 1000).toISOString();

  const items = [
    {
      id: "demo-1",
      type: "SOS_TRIGGERED",
      time: t(90),
      label: "SOS triggered (SOS Button)",
    },
    {
      id: "demo-2",
      type: "EMERGENCY_CREATED",
      time: t(89),
      label: "Emergency created (Demo Simulation)",
    },
    {
      id: "demo-3",
      type: "LOCATION_RECEIVED",
      time: t(82),
      label: "Initial GPS fix received",
    },
  ];

  if (key === "resolved" || key === "resolved123") {
    items.push(
      { id: "demo-4", type: "WHATSAPP_SENT", time: t(80), label: "WhatsApp notification sent (Simulated)" },
      { id: "demo-5", type: "SMS_SENT", time: t(78), label: "SMS notification sent (Simulated)" },
      { id: "demo-6", type: "CALL_PLACED", time: t(76), label: "Voice call placed (Simulated)" },
      { id: "demo-7", type: "EMERGENCY_RESOLVED", time: t(10), label: "Emergency resolved by user" },
    );
  } else if (key === "cancelled" || key === "cancelled123") {
    items.push(
      { id: "demo-4", type: "WHATSAPP_SENT", time: t(80), label: "WhatsApp notification sent (Simulated)" },
      { id: "demo-5", type: "EMERGENCY_CANCELLED", time: t(30), label: "Emergency cancelled" },
    );
  }

  return items;
}

export const mockTimeline = getDemoTimeline("active");

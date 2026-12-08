import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  getEmergencyByToken,
  getTimelineByToken,
} from "../services/emergencyService";
import { connectToEmergency } from "../services/socketService";
import { USE_MOCK } from "../config";
import EmergencyHeader from "../components/EmergencyHeader";
import StatusCard from "../components/StatusCard";
import LocationMap from "../components/LocationMap";
import EmergencyContact from "../components/EmergencyContact";
import NotificationStatus from "../components/NotificationStatus";
import Timeline from "../components/Timeline";
import EmergencyDetails from "../components/EmergencyDetails";
import NotFoundPage from "./NotFoundPage";

export default function EmergencyPage({ demoMode = false }) {
  const { token, scenario } = useParams();
  const isDemo = demoMode || USE_MOCK;
  const activeToken = demoMode ? scenario || "active" : token;

  const [attempt, setAttempt] = useState(0);
  const [loadResult, setLoadResult] = useState({
    key: "",
    status: "loading",
    emergency: null,
    timeline: [],
    errorMessage: "",
  });
  const [live, setLive] = useState(null);
  const [connectionState, setConnectionState] = useState(
    isDemo ? "simulated" : "connecting",
  );

  const requestKey = `${isDemo ? "demo" : "live"}:${activeToken}:${attempt}`;

  useEffect(() => {
    let cancelled = false;

    Promise.all([
      getEmergencyByToken(activeToken, { demo: demoMode }),
      getTimelineByToken(activeToken, { demo: demoMode }),
    ])
      .then(([data, timelineData]) => {
        if (cancelled) return;
        setLive(null);
        setLoadResult({
          key: requestKey,
          status: "ready",
          emergency: data,
          timeline: timelineData,
          errorMessage: "",
        });
      })
      .catch((error) => {
        if (cancelled) return;
        setLoadResult({
          key: requestKey,
          status: error.code === "NOT_FOUND" ? "notfound" : "error",
          emergency: null,
          timeline: [],
          errorMessage: error.message || "Could not load emergency details.",
        });
      });

    return () => {
      cancelled = true;
    };
  }, [activeToken, demoMode, requestKey]);

  const isCurrentRequest = loadResult.key === requestKey;
  const state = isCurrentRequest ? loadResult.status : "loading";
  const emergency = isCurrentRequest ? loadResult.emergency : null;
  const timeline = isCurrentRequest ? loadResult.timeline : [];

  const emergencyId = emergency?.emergencyId;
  const emergencyStatus = emergency?.status;

  useEffect(() => {
    if (state !== "ready" || !emergency || emergencyStatus !== "ACTIVE") {
      return undefined;
    }

    return connectToEmergency(
      activeToken,
      {
        onConnectionChange: (nextState) => {
          setConnectionState(nextState);
        },

        onLocationUpdate: (update) => {
          setLive((previous) => ({
            ...(previous || {}),
            latitude: update.latitude,
            longitude: update.longitude,
            ...(update.accuracy != null
              ? { locationAccuracy: update.accuracy }
              : {}),
            lastUpdated: update.timestamp,
          }));
        },

        onNotificationUpdate: (update) => {
          const currentContactId = emergency.contactId ?? emergency.contact?.id;
          if (
            update?.contactId != null &&
            currentContactId != null &&
            Number(update.contactId) !== Number(currentContactId)
          ) {
            return;
          }

          const { contactId: _contactId, ...channels } = update || {};
          setLive((previous) => ({
            ...(previous || {}),
            notifications: {
              ...(emergency.notifications || {}),
              ...(previous?.notifications || {}),
              ...channels,
            },
          }));
        },

        onTimelineEvent: (event) => {
          setLoadResult((previous) => {
            if (previous.key !== requestKey) return previous;
            const eventKey = `${event.id || ""}|${event.type || ""}|${event.time || ""}|${event.label || ""}`;
            const exists = previous.timeline.some(
              (item) =>
                `${item.id || ""}|${item.type || ""}|${item.time || ""}|${item.label || ""}` ===
                eventKey,
            );
            if (exists) return previous;
            return {
              ...previous,
              timeline: [...previous.timeline, event],
            };
          });
        },

        onResolved: (data) => {
          const resolvedAt = data?.endedAt || new Date().toISOString();

          setLoadResult((previous) =>
            previous.key === requestKey && previous.emergency
              ? {
                  ...previous,
                  emergency: {
                    ...previous.emergency,
                    status: "RESOLVED",
                    endedAt: resolvedAt,
                  },
                }
              : previous,
          );

          setLive((previous) => ({
            ...(previous || {}),
            status: "RESOLVED",
            endedAt: resolvedAt,
          }));
        },
      },
      emergency,
      { demo: demoMode },
    );
    // Reconnect only when the loaded emergency identity or active status changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, emergencyId, emergencyStatus, activeToken, demoMode, requestKey]);

  const handleSimulateResolve = () => {
    if (!isDemo || !emergency || emergency.status !== "ACTIVE") return;
    const resolvedAt = new Date().toISOString();

    setLoadResult((previous) =>
      previous.key === requestKey && previous.emergency
        ? {
            ...previous,
            emergency: {
              ...previous.emergency,
              status: "RESOLVED",
              endedAt: resolvedAt,
            },
            timeline: [
              ...previous.timeline,
              {
                id: `demo-resolved-${Date.now()}`,
                type: "EMERGENCY_RESOLVED",
                time: resolvedAt,
                label: "Emergency marked safe (Simulated)",
              },
            ],
          }
        : previous,
    );

    setLive((previous) => ({
      ...(previous || {}),
      status: "RESOLVED",
      endedAt: resolvedAt,
    }));
  };

  if (state === "loading") {
    return (
      <div className="page">
        <EmergencyHeader />
        <main className="container">
          <section className="card loading-card" aria-busy="true">
            <div className="spinner" aria-hidden="true" />
            <h2>Loading emergency details…</h2>
            <p className="muted-note">
              {isDemo
                ? "Preparing interactive simulation data"
                : "Connecting to SafeHer Guardian stream"}
            </p>
          </section>
        </main>
      </div>
    );
  }

  if (state === "notfound") return <NotFoundPage />;

  if (state === "error") {
    return (
      <div className="page">
        <EmergencyHeader />
        <main className="container">
          <section className="card empty-state">
            <h2>Couldn't load the emergency</h2>
            <p className="muted-note">
              {loadResult.errorMessage ||
                "Please check your internet connection and try again."}
            </p>
            <div className="empty-actions">
              <button
                className="btn btn-primary"
                onClick={() => setAttempt((number) => number + 1)}
              >
                Retry Connection
              </button>
              <Link className="btn btn-outline" to="/demo">
                Open Demo Simulation
              </Link>
            </div>
          </section>
        </main>
      </div>
    );
  }

  const current = {
    ...emergency,
    ...(live || {}),
    notifications: {
      ...(emergency.notifications || {}),
      ...(live?.notifications || {}),
    },
  };

  return (
    <div className="page">
      <EmergencyHeader />
      <main className="container">
        {isDemo ? (
          <section className="demo-banner" role="status">
            <div className="demo-banner-top">
              <span className="demo-badge">DEMO SIMULATION</span>
              <span className="demo-caption">
                No real WhatsApp, SMS, or calls are sent
              </span>
            </div>
            <div className="demo-controls">
              <Link
                className={`demo-chip ${activeToken === "active" || activeToken === "ABC123" ? "active" : ""}`}
                to="/demo/active"
              >
                Active Live
              </Link>
              <Link
                className={`demo-chip ${activeToken === "resolved" || activeToken === "RESOLVED123" ? "active" : ""}`}
                to="/demo/resolved"
              >
                Resolved
              </Link>
              <Link
                className={`demo-chip ${activeToken === "cancelled" || activeToken === "CANCELLED123" ? "active" : ""}`}
                to="/demo/cancelled"
              >
                Cancelled
              </Link>
              {current.status === "ACTIVE" ? (
                <button
                  type="button"
                  className="demo-resolve-btn"
                  onClick={handleSimulateResolve}
                >
                  Simulate Resolve
                </button>
              ) : null}
            </div>
          </section>
        ) : null}

        <StatusCard
          emergency={current}
          connectionState={connectionState}
          isDemo={isDemo}
        />
        <LocationMap
          latitude={current.latitude}
          longitude={current.longitude}
          accuracy={current.locationAccuracy}
          lastUpdated={current.lastUpdated}
          status={current.status}
        />
        <EmergencyContact contact={current.contact} />
        <NotificationStatus notifications={current.notifications} />
        <Timeline items={timeline} />
        <EmergencyDetails emergency={current} />
      </main>
    </div>
  );
}

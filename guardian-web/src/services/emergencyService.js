import { getDemoEmergency } from "../mock/emergencyData";
import { getDemoTimeline } from "../mock/timelineData";
import { API_URL, USE_MOCK } from "../config";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const notFound = () => {
  const err = new Error("Emergency not found");
  err.code = "NOT_FOUND";
  return err;
};

const configError = () => {
  const err = new Error(
    "Guardian Web is missing VITE_API_URL. Set VITE_API_URL in .env or open /demo for Simulation Mode.",
  );
  err.code = "CONFIG_ERROR";
  return err;
};

/* ---------------- REAL BACKEND ----------------
   GET {API_URL}/guardian/emergency/:token
   -> { success, data: { ...emergency, timeline: [...] } }
   Strictly never falls back to mock data on token/network errors. */
const inflight = new Map();

function fetchGuardian(token) {
  if (!API_URL) {
    return Promise.reject(configError());
  }

  if (!inflight.has(token)) {
    const p = fetch(
      `${API_URL}/guardian/emergency/${encodeURIComponent(token)}`,
      {
        headers: { Accept: "application/json" },
      },
    ).then(async (res) => {
      if (res.status === 404) throw notFound();
      if (!res.ok) throw new Error(`Server error (${res.status})`);
      const contentType = res.headers.get("content-type") || "";
      if (!contentType.includes("application/json")) {
        throw new Error("Unexpected non-JSON response from API server");
      }
      const json = await res.json();
      if (!json?.data) throw notFound();
      return json.data;
    });

    inflight.set(token, p);
    setTimeout(() => inflight.delete(token), 3000);
    p.catch(() => inflight.delete(token));
  }
  return inflight.get(token);
}

/* ---------------- PUBLIC API (used by UI) ---------------- */

export async function getEmergencyByToken(token, { demo = false } = {}) {
  if (demo || USE_MOCK) {
    await wait(250);
    const data = getDemoEmergency(token);
    if (!data) throw notFound();
    return data;
  }

  const { timeline: _timeline, ...emergency } = await fetchGuardian(token);
  return emergency;
}

export async function getTimelineByToken(token, { demo = false } = {}) {
  if (demo || USE_MOCK) {
    await wait(150);
    const data = getDemoEmergency(token);
    return data ? getDemoTimeline(token) : [];
  }

  const data = await fetchGuardian(token);
  return data.timeline || [];
}

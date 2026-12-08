import { useEffect } from "react";
import L from "leaflet";
import { MapContainer, TileLayer, Marker, Popup, useMap } from "react-leaflet";
import { googleMapsUrl, formatCoord } from "../services/locationService";
import { formatTimeFull } from "../utils/format";

// Custom divIcon avoids broken Leaflet marker asset URLs under Vite bundling.
const victimIcon = L.divIcon({
  className: "victim-marker",
  html: "📍",
  iconSize: [32, 32],
  iconAnchor: [16, 32],
  popupAnchor: [0, -30],
});

function FollowMarker({ lat, lng }) {
  const map = useMap();
  useEffect(() => {
    map.panTo([lat, lng]);
  }, [lat, lng, map]);
  return null;
}

export default function LocationMap({
  latitude,
  longitude,
  accuracy,
  lastUpdated,
  status,
}) {
  const lat = Number(latitude);
  const lng = Number(longitude);
  const hasValidCoords =
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180;
  const isActive = status === "ACTIVE";

  return (
    <section className="card">
      <div className="card-head">
        <h2>Live Location</h2>
        <span className={`pill ${isActive ? "pill-live" : "pill-off"}`}>
          {isActive ? "● LIVE" : "Last known"}
        </span>
      </div>

      {!isActive && (
        <p className="muted-note">
          Showing last known location. This emergency is no longer active.
        </p>
      )}

      {hasValidCoords ? (
        <div className="map-box">
          <MapContainer
            center={[lat, lng]}
            zoom={16}
            scrollWheelZoom={false}
            style={{ height: "100%", width: "100%" }}
          >
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            <Marker position={[lat, lng]} icon={victimIcon}>
              <Popup>📍 Current Location</Popup>
            </Marker>
            {isActive && <FollowMarker lat={lat} lng={lng} />}
          </MapContainer>
        </div>
      ) : (
        <div className="map-fallback">
          Waiting for a valid GPS coordinate fix…
        </div>
      )}

      <dl className="loc-grid">
        <div>
          <dt>Latitude</dt>
          <dd>{hasValidCoords ? formatCoord(lat) : "—"}</dd>
        </div>
        <div>
          <dt>Longitude</dt>
          <dd>{hasValidCoords ? formatCoord(lng) : "—"}</dd>
        </div>
        <div>
          <dt>Last Updated</dt>
          <dd>{formatTimeFull(lastUpdated)}</dd>
        </div>
        <div>
          <dt>Accuracy</dt>
          <dd>{accuracy != null ? `${accuracy}m` : "—"}</dd>
        </div>
      </dl>

      {hasValidCoords ? (
        <a
          className="btn btn-primary"
          href={googleMapsUrl(lat, lng)}
          target="_blank"
          rel="noopener noreferrer"
        >
          Open in Google Maps
        </a>
      ) : (
        <button className="btn btn-primary" disabled>
          Location unavailable
        </button>
      )}
    </section>
  );
}

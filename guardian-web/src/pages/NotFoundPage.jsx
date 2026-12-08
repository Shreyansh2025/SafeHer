import { Link } from "react-router-dom";
import EmergencyHeader from "../components/EmergencyHeader";

export default function NotFoundPage() {
  return (
    <div className="page">
      <EmergencyHeader />
      <main className="container">
        <section className="card empty-state">
          <h1>Emergency link unavailable</h1>
          <p className="muted-note">
            This Guardian link is invalid, expired, or no emergency token was
            provided in the URL.
          </p>
          <div className="empty-actions">
            <Link className="btn btn-primary" to="/demo">
              Launch Interactive Demo Simulation
            </Link>
          </div>
          <p className="empty-hint">
            Demo mode simulates live GPS updates, multi-channel alert statuses,
            and event timelines without sending real SMS, WhatsApp, or calls.
          </p>
        </section>
      </main>
    </div>
  );
}

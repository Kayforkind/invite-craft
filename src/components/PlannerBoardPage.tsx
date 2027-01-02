import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  ClipboardList,
  Clock,
  Download,
  Printer,
  RefreshCw,
  ShieldCheck,
  Utensils,
} from "lucide-react";
import type { PlannerViewPayload } from "../../shared/schema";
import { formatReadableDateParts } from "../../shared/calendar";
import { apiUrl } from "../lib/apiBase";

export interface PlannerBoardPageProps {
  slug: string;
  plannerToken: string;
}

type PlannerFilter = "all" | "checked_in" | "pending" | "shuttle" | "allergies";

export const PlannerBoardPage: React.FC<PlannerBoardPageProps> = ({ slug, plannerToken }) => {
  const [data, setData] = useState<PlannerViewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<PlannerFilter>("all");

  const loadBoard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(apiUrl(`/invites/${encodeURIComponent(slug)}/planner-view`), {
        headers: { "X-Planner-Token": plannerToken },
      });
      const body = (await res.json().catch(() => ({}))) as PlannerViewPayload & { error?: string };
      if (!res.ok) {
        throw new Error(body.error || "Unable to open Caterer & Event Planner board.");
      }
      setData(body);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not load planner board.");
    } finally {
      setLoading(false);
    }
  }, [slug, plannerToken]);

  useEffect(() => {
    void loadBoard();
  }, [loadBoard]);

  const filteredGuests = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    return data.guests.filter((g) => {
      if (filter === "checked_in" && !g.checkedIn) return false;
      if (filter === "pending" && g.checkedIn) return false;
      if (filter === "shuttle" && !g.shuttleNeeded) return false;
      if (filter === "allergies" && !g.allergies.trim()) return false;
      if (!q) return true;
      return (
        g.guestName.toLowerCase().includes(q) ||
        g.tableLabel.toLowerCase().includes(q) ||
        g.dietary.toLowerCase().includes(q) ||
        g.allergies.toLowerCase().includes(q) ||
        g.attendingEvents.some((ev) => ev.toLowerCase().includes(q))
      );
    });
  }, [data, search, filter]);

  const handleExportCsv = () => {
    if (!data) return;
    const header = ["Table", "Guest / Family", "Seats", "Dietary", "Allergies", "Events", "Shuttle", "Checked In"];
    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const rows = data.guests.map((g) =>
      [
        g.tableLabel || "Unassigned",
        g.guestName,
        g.guestCount,
        g.dietary || "Standard",
        g.allergies || "",
        g.attendingEvents.join("; "),
        g.shuttleNeeded ? "Yes" : "No",
        g.checkedIn ? "Checked In" : "Pending",
      ]
        .map(esc)
        .join(",")
    );
    const csv = [header.join(","), ...rows].join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${data.slug}-catering-seating.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handlePrintSheet = () => {
    if (!data) return;
    const win = window.open("", "_blank", "width=920,height=760");
    if (!win) return;
    const esc = (s: string) =>
      s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

    const grouped = new Map<string, typeof data.guests>();
    for (const g of data.guests) {
      const key = g.tableLabel.trim() || "Unassigned";
      const list = grouped.get(key) ?? [];
      list.push(g);
      grouped.set(key, list);
    }

    const tableSections = Array.from(grouped.entries())
      .map(([table, guests]) => {
        const seats = guests.reduce((acc, g) => acc + g.guestCount, 0);
        const rows = guests
          .map(
            (g) =>
              `<tr><td>${esc(g.guestName)}</td><td>${g.guestCount}</td><td>${esc(
                [g.dietary, g.allergies].filter(Boolean).join(" · ") || "Standard"
              )}</td><td>${esc(g.attendingEvents.join(", ") || "All")}</td><td>${
                g.shuttleNeeded ? "Yes" : "No"
              }</td><td>${g.checkedIn ? "Checked In" : "Pending"}</td></tr>`
          )
          .join("");
        return `<h3>${esc(table)} (${seats} seats)</h3><table><thead><tr><th>Guest / Family</th><th>Seats</th><th>Dietary &amp; Allergies</th><th>Events</th><th>Shuttle</th><th>Arrival</th></tr></thead><tbody>${rows}</tbody></table>`;
      })
      .join("");

    const dietSummary = Object.entries(data.analytics.dietaryCounts)
      .map(([k, v]) => `<li><strong>${esc(k)}:</strong> ${v} guests</li>`)
      .join("");
    const evSummary = Object.entries(data.analytics.eventHeadcounts)
      .map(([k, v]) => `<li><strong>${esc(k)}:</strong> ${v} guests</li>`)
      .join("");

    win.document.write(
      `<!doctype html><html><head><title>${esc(data.headline)} — Caterer & Planner Sheet</title><style>body{font-family:system-ui,sans-serif;padding:28px;color:#0f172a}h1{margin:0 0 6px}h3{margin:20px 0 8px}table{width:100%;border-collapse:collapse;font-size:13px}th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left}th{background:#f1f5f9}.grid{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin:14px 0}</style></head><body><h1>${esc(data.headline)} — Catering &amp; Seating Sheet</h1><p>${esc(data.occasion)} · ${esc(data.venueName)} · Attending: <strong>${data.analytics.totalAttendingGuests}</strong> · Checked In: <strong>${data.analytics.checkedInGuests}</strong> · Shuttle: <strong>${data.analytics.shuttleGuests}</strong></p><div class="grid"><div><h3>Dietary Counts</h3><ul>${dietSummary || "<li>None yet</li>"}</ul></div><div><h3>Per-Event Headcounts</h3><ul>${evSummary || "<li>None yet</li>"}</ul></div></div>${tableSections || "<p>No accepted guests yet.</p>"}</body></html>`
    );
    win.document.close();
    win.print();
  };

  if (loading && !data) {
    return (
      <div className="ic-planner-shell">
        <div className="ic-planner-card" style={{ textAlign: "center", padding: "48px 24px" }}>
          Loading Caterer &amp; Event Planner live board…
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="ic-planner-shell">
        <div className="ic-planner-card" style={{ textAlign: "center", padding: "42px 24px" }}>
          <h1 style={{ margin: "0 0 8px", fontSize: "1.3rem" }}>Planner Link Unavailable</h1>
          <p style={{ margin: "0 0 16px", color: "#475569", fontSize: "0.9rem" }}>
            {error || "This read-only planner link may have been rotated by the host."}
          </p>
          <a href="/invite/" className="ic-planner-btn is-primary">
            Open InviteCraft Studio
          </a>
        </div>
      </div>
    );
  }

  const dateParts = formatReadableDateParts(data.eventDateIso);
  const assignedTablesCount = Object.keys(data.analytics.tableCounts).length;

  return (
    <div className="ic-planner-shell">
      <div className="ic-planner-wrap">
        <header className="ic-planner-header">
          <div>
            <div className="ic-planner-badge">
              <ShieldCheck size={13} />
              READ-ONLY CATERER &amp; EVENT PLANNER BOARD · PERSONAL NOTES REDACTED
            </div>
            <h1>{data.headline}</h1>
            <p className="ic-planner-sub">
              {data.occasion} · {dateParts.fullLine} ({dateParts.time})
              {data.venueName ? ` · ${data.venueName}` : ""}
            </p>
          </div>
          <div className="ic-planner-actions">
            <button type="button" className="ic-planner-btn" onClick={() => void loadBoard()} disabled={loading}>
              <RefreshCw size={14} /> {loading ? "Refreshing..." : "Refresh"}
            </button>
            <button type="button" className="ic-planner-btn" onClick={handleExportCsv}>
              <Download size={14} /> Export CSV
            </button>
            <button type="button" className="ic-planner-btn is-primary" onClick={handlePrintSheet}>
              <Printer size={14} /> Print Seating Sheet
            </button>
          </div>
        </header>

        <section className="ic-planner-stats" aria-label="Headcount metrics">
          <div className="ic-planner-stat">
            <strong>{data.analytics.totalAttendingGuests}</strong>
            <span>Attending Guests</span>
          </div>
          <div className="ic-planner-stat">
            <strong>{data.analytics.acceptedResponses}</strong>
            <span>Confirmed Parties</span>
          </div>
          <div className="ic-planner-stat is-accent">
            <strong>{data.analytics.checkedInGuests}</strong>
            <span>Checked In ({data.analytics.checkedInParties} parties)</span>
          </div>
          <div className="ic-planner-stat">
            <strong>{data.analytics.shuttleGuests}</strong>
            <span>Shuttle Seats</span>
          </div>
          <div className="ic-planner-stat">
            <strong>{assignedTablesCount}</strong>
            <span>Assigned Tables</span>
          </div>
        </section>

        <section className="ic-planner-breakdowns">
          <div className="ic-planner-card">
            <h2>
              <Utensils size={15} /> Dietary &amp; Meal Totals
            </h2>
            <div className="ic-planner-chips">
              {Object.entries(data.analytics.dietaryCounts).length === 0 ? (
                <span className="ic-planner-muted">No dietary totals yet</span>
              ) : (
                Object.entries(data.analytics.dietaryCounts).map(([diet, count]) => (
                  <span key={diet} className="ic-planner-chip">
                    {diet}: <strong>{count}</strong>
                  </span>
                ))
              )}
            </div>
          </div>

          <div className="ic-planner-card">
            <h2>
              <ClipboardList size={15} /> Per-Event &amp; Table Seating Counts
            </h2>
            <div className="ic-planner-chips">
              {Object.entries(data.analytics.eventHeadcounts).map(([ev, count]) => (
                <span key={`ev-${ev}`} className="ic-planner-chip">
                  {ev}: <strong>{count}</strong>
                </span>
              ))}
              {Object.entries(data.analytics.tableCounts).map(([tbl, count]) => (
                <span key={`tbl-${tbl}`} className="ic-planner-chip is-table">
                  {tbl}: <strong>{count}</strong>
                </span>
              ))}
              {Object.keys(data.analytics.eventHeadcounts).length === 0 &&
                Object.keys(data.analytics.tableCounts).length === 0 && (
                  <span className="ic-planner-muted">No event or table assignments yet</span>
                )}
            </div>
          </div>
        </section>

        <section className="ic-planner-card">
          <div className="ic-planner-toolbar">
            <input
              type="search"
              className="ic-planner-search"
              placeholder="Search guest, table, meal, allergy, or event..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <div className="ic-planner-filters">
              {(
                [
                  { id: "all", label: `All (${data.guests.length})` },
                  { id: "checked_in", label: "Checked In" },
                  { id: "pending", label: "Pending" },
                  { id: "shuttle", label: "Shuttle" },
                  { id: "allergies", label: "Allergies" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  className={`ic-planner-pill ${filter === tab.id ? "is-active" : ""}`}
                  onClick={() => setFilter(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {filteredGuests.length === 0 ? (
            <p className="ic-planner-muted" style={{ textAlign: "center", padding: "24px 0" }}>
              No confirmed guests match this filter.
            </p>
          ) : (
            <div className="ic-planner-table-wrap">
              <table className="ic-planner-table">
                <thead>
                  <tr>
                    <th>Table</th>
                    <th>Guest / Family</th>
                    <th>Seats</th>
                    <th>Dietary &amp; Allergies</th>
                    <th>Events</th>
                    <th>Shuttle</th>
                    <th>Door Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredGuests.map((g) => (
                    <tr key={g.id}>
                      <td>
                        <span className="ic-planner-table-tag">
                          {g.tableLabel || "Unassigned"}
                        </span>
                      </td>
                      <td>
                        <strong>{g.guestName}</strong>
                      </td>
                      <td>{g.guestCount}</td>
                      <td>
                        <span>{g.dietary || "Standard"}</span>
                        {g.allergies && (
                          <div className="ic-planner-allergy">Allergy: {g.allergies}</div>
                        )}
                      </td>
                      <td>{g.attendingEvents.join(", ") || "All"}</td>
                      <td>{g.shuttleNeeded ? "Yes" : "No"}</td>
                      <td>
                        {g.checkedIn ? (
                          <span className="ic-planner-status is-in">
                            <CheckCircle2 size={13} /> Checked In
                          </span>
                        ) : (
                          <span className="ic-planner-status">
                            <Clock size={13} /> Pending
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <footer className="ic-planner-footer">
          Powered by <a href="https://navigatorslab.com/invite/">InviteCraft Studio · NavigatorsLab</a> — Read-only catering &amp; seating board (guest messages &amp; host secrets excluded).
        </footer>
      </div>
    </div>
  );
};

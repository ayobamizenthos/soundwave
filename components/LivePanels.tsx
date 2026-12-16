"use client";

import { type AlertRecord, type ReportRecord, type ActivityRecord } from "@/lib/records";
import { ActivityRow, AlertCard, ReportCard } from "./cards";

const alertTabs = ["All", "Pending", "Verified"] as const;
const reportTabs = ["All", "Under Review", "Closed"] as const;

function countAlerts(alerts: AlertRecord[]) {
  return {
    All: alerts.length,
    Pending: alerts.filter((alert) => alert.status === "Pending").length,
    Verified: alerts.filter((alert) => alert.status === "Verified").length,
  };
}

function matchesQuery(alert: AlertRecord, query: string) {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return true;
  const haystack = [alert.type, alert.location, alert.time, alert.id, alert.priority, alert.status]
    .join(" ")
    .toLowerCase();
  return terms.every((term) => haystack.includes(term));
}

export function AlertsTabs({
  alerts,
  filter,
  onFilter,
}: {
  alerts: AlertRecord[];
  filter: string;
  onFilter: (value: string) => void;
}) {
  const counts = countAlerts(alerts);
  const positions = [48, 150, 267];
  return (
    <div className="live-tabs" style={{ top: 229 }}>
      {alertTabs.map((tab, index) => {
        const active = filter === tab;
        const label = `${tab} (${counts[tab] ?? 0})`;
        return (
          <button
            key={tab}
            type="button"
            className={`live-tab${active ? " live-tab-active" : ""}`}
            style={{ left: positions[index] - 8 }}
            onClick={() => onFilter(tab)}
          >
            {label}
            {active ? <span className="live-tab-line" style={{ left: 8, width: label.length * 6.6 }} /> : null}
          </button>
        );
      })}
    </div>
  );
}

export function AlertsPanel({
  alerts,
  filter,
  query,
  onOpen,
}: {
  alerts: AlertRecord[];
  filter: string;
  query: string;
  onOpen: (alert: AlertRecord) => void;
}) {
  const visible = alerts.filter((alert) => {
    if (filter !== "All" && alert.status !== filter) return false;
    return matchesQuery(alert, query);
  });
  return (
    <div className="live-stack" style={{ top: 276, left: 13, gap: 12 }}>
      {visible.map((alert) => (
        <AlertCard key={alert.id} alert={alert} width={348} onOpen={() => onOpen(alert)} />
      ))}
      {visible.length === 0 ? <p className="live-empty">No alerts match your search.</p> : null}
    </div>
  );
}

export function ReportsTabs({
  filter,
  onFilter,
}: {
  filter: string;
  onFilter: (value: string) => void;
}) {
  return (
    <div className="live-segments" style={{ top: 129 }}>
      {reportTabs.map((tab) => (
        <button
          key={tab}
          type="button"
          className={`live-segment${filter === tab ? " live-segment-active" : ""}`}
          onClick={() => onFilter(tab)}
        >
          {tab}
        </button>
      ))}
    </div>
  );
}

export function ReportsPanel({
  reports,
  filter,
  onOpen,
}: {
  reports: ReportRecord[];
  filter: string;
  onOpen: (report: ReportRecord) => void;
}) {
  const visible = filter === "All" ? reports : reports.filter((report) => report.status === filter);
  return (
    <div className="live-stack" style={{ top: 185, left: 16, gap: 16 }}>
      {visible.map((report) => (
        <ReportCard key={report.reference} report={report} onOpen={() => onOpen(report)} />
      ))}
      {visible.length === 0 ? <p className="live-empty">No reports in this view.</p> : null}
    </div>
  );
}

export function HomeAlerts({
  alerts,
  onOpen,
}: {
  alerts: AlertRecord[];
  onOpen: (alert: AlertRecord) => void;
}) {
  return (
    <div className="live-stack" style={{ top: 317, left: 16, gap: 12 }}>
      {alerts.slice(0, 2).map((alert) => (
        <AlertCard key={alert.id} alert={alert} width={346} onOpen={() => onOpen(alert)} />
      ))}
    </div>
  );
}

export function HomeActivity({ activity }: { activity: ActivityRecord[] }) {
  return (
    <div className="live-stack" style={{ top: 746, left: 15, gap: 12 }}>
      {activity.slice(0, 3).map((item) => (
        <ActivityRow key={item.id} item={item} />
      ))}
    </div>
  );
}

export function NotificationsPanel({ activity }: { activity: ActivityRecord[] }) {
  return (
    <div className="live-stack" style={{ top: 128, left: 15, gap: 12 }}>
      {activity.map((item) => (
        <ActivityRow key={item.id} item={item} />
      ))}
    </div>
  );
}

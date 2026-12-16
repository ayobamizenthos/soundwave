"use client";

import type { AlertRecord, ReportRecord, ActivityRecord, Priority } from "@/lib/records";

const priorityStyles: Record<Priority, { background: string; color: string; label: string }> = {
  Low: { background: "#ECFDF3", color: "#027A48", label: "Low" },
  Medium: { background: "#FEF0C7", color: "#FDB022", label: "Medium" },
  High: { background: "rgba(255, 56, 60, 0.14)", color: "#F04438", label: "High priority" },
  Critical: { background: "#FEE4E2", color: "#B42318", label: "Critical" },
};

function PinIcon() {
  return (
    <span className="live-pin" aria-hidden="true">
      <img className="live-pin-body" src="/assets/vec-1-1615.svg" alt="" />
      <img className="live-pin-dot" src="/assets/vec-1-1616.svg" alt="" />
    </span>
  );
}

function ClockIcon() {
  return (
    <span className="live-clock" aria-hidden="true">
      <img className="live-clock-face" src="/assets/vec-1-1620.svg" alt="" />
      <img className="live-clock-hand" src="/assets/vec-1-1621.svg" alt="" />
    </span>
  );
}

export function AlertCard({
  alert,
  width,
  onOpen,
}: {
  alert: AlertRecord;
  width: number;
  onOpen: () => void;
}) {
  const chip = priorityStyles[alert.priority];
  return (
    <article className="live-alert" style={{ width }}>
      <img className="live-alert-photo" src={alert.photo} alt="" loading="eager" decoding="async" />
      <div className="live-chip" style={{ background: chip.background, color: chip.color }}>
        {chip.label}
      </div>
      <h3 className="live-alert-title">{alert.type}</h3>
      <div className="live-meta live-meta-1">
        <PinIcon />
        <span>{alert.location}</span>
      </div>
      <div className="live-meta live-meta-2">
        <ClockIcon />
        <span>{alert.time}</span>
      </div>
      <button type="button" className="live-outline-button" onClick={onOpen}>
        View Incident
      </button>
    </article>
  );
}

export function ReportCard({ report, onOpen }: { report: ReportRecord; onOpen: () => void }) {
  const underReview = report.status === "Under Review";
  return (
    <article className="live-report">
      <div
        className={`live-status${underReview ? " live-status-open" : ""}`}
      >
        {report.status}
      </div>
      <div className="live-reference">ID: {report.reference}</div>
      <h3 className="live-report-title">{report.type}</h3>
      <div className="live-meta live-meta-1">
        <PinIcon />
        <span>{report.location}</span>
      </div>
      <div className="live-meta live-meta-2">
        <ClockIcon />
        <span>{report.date}</span>
      </div>
      <button type="button" className="live-outline-button" onClick={onOpen}>
        View Report
      </button>
    </article>
  );
}

export function ActivityRow({ item }: { item: ActivityRecord }) {
  return (
    <div className="live-activity">
      <span className="live-activity-icon">
        <img src={item.icon} alt="" />
      </span>
      <p>{item.message}</p>
      <span className="live-activity-time">{item.time}</span>
    </div>
  );
}

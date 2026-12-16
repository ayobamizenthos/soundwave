"use client";

import { useEffect, useRef, useState } from "react";
import type { AlertRecord } from "@/lib/records";
import "leaflet/dist/leaflet.css";

type LeafletModule = typeof import("leaflet");
type LeafletMap = ReturnType<LeafletModule["map"]>;
type LayerGroup = ReturnType<LeafletModule["layerGroup"]>;
type LeafletMarker = ReturnType<LeafletModule["marker"]>;

type MapMode = "all" | "incidents" | "tasks";

const INCIDENT_SITES: Record<string, [number, number]> = {
  "SW-1054": [6.57955, 3.32385],
  "SW-1055": [6.5761, 3.32035],
  "SW-1056": [6.581, 3.32128],
};

const TASK_PINS = [
  {
    id: "task-screening-followup",
    title: "Screening Zone Follow-up",
    location: "Terminal 2 · Screening Zone A",
    due: "Due 10:20 AM",
    coords: [6.57825, 3.32255] as [number, number],
  },
  {
    id: "task-camera-check",
    title: "Thermal Camera Check",
    location: "Terminal 1 · Arrivals",
    due: "Due 11:00 AM",
    coords: [6.57545, 3.32175] as [number, number],
  },
  {
    id: "task-queue-review",
    title: "Queue Health Review",
    location: "Terminal 2 · Departures",
    due: "Due 11:30 AM",
    coords: [6.58035, 3.32455] as [number, number],
  },
];

const TILE_URL =
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}";

const ALERT_ICON =
  '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 8.2v5.1"/><path d="M12 16.7h.01"/><path d="M10.3 3.9 2.6 17.2a2 2 0 0 0 1.7 3h15.4a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/></svg>';
const TASK_ICON =
  '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8.5 6.5h11"/><path d="M8.5 12h11"/><path d="M8.5 17.5h11"/><path d="m3.2 6.4 1.5 1.5 2.6-2.8"/><path d="m3.2 12 1.5 1.5 2.6-2.8"/><path d="m3.2 17.5 1.5 1.5 2.6-2.8"/></svg>';

function escapeAttribute(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function pinMarkup(kind: "incident" | "task", label: string, selected = false) {
  return `<button type="button" class="sw-map-pin sw-map-pin--${kind}${selected ? " is-selected" : ""}" aria-label="${escapeAttribute(label)}"><span class="sw-map-pin-pulse" aria-hidden="true"></span><span class="sw-map-pin-shadow" aria-hidden="true"></span><span class="sw-map-pin-body"><span class="sw-map-pin-icon">${
    kind === "incident" ? ALERT_ICON : TASK_ICON
  }</span></span></button>`;
}

function taskPopupMarkup(task: (typeof TASK_PINS)[number]) {
  return `<div class="sw-map-popup-card"><span class="sw-map-popup-tag">Assigned task</span><strong>${escapeAttribute(
    task.title,
  )}</strong><span class="sw-map-popup-line">${escapeAttribute(task.location)}</span><span class="sw-map-popup-meta">${escapeAttribute(
    task.due,
  )}</span></div>`;
}

export function InteractiveMap({
  mode,
  alerts,
  selectedAlertId,
  onOpenAlert,
  onMapClick,
  visibleHeight,
  sheetTop,
}: {
  mode: MapMode;
  alerts: AlertRecord[];
  selectedAlertId: string | null;
  onOpenAlert: (alertId: string) => void;
  onMapClick?: () => void;
  visibleHeight: number;
  sheetTop: number | null;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const layerRef = useRef<LayerGroup | null>(null);
  const fitRef = useRef<() => void>(() => undefined);
  const callbacksRef = useRef({ onOpenAlert, onMapClick });
  const [leaflet, setLeaflet] = useState<LeafletModule | null>(null);

  callbacksRef.current = { onOpenAlert, onMapClick };

  useEffect(() => {
    let cancelled = false;
    let observer: ResizeObserver | null = null;

    void import("leaflet").then((module) => {
      if (cancelled || !containerRef.current) return;
      const L = (module.default ?? module) as LeafletModule;
      const map = L.map(containerRef.current, {
        attributionControl: false,
        zoomControl: false,
        minZoom: 11,
        maxZoom: 18,
        zoomSnap: 0.25,
        zoomDelta: 0.5,
        wheelPxPerZoomLevel: 90,
        wheelDebounceTime: 24,
        bounceAtZoomLimits: false,
        preferCanvas: false,
      }).setView([6.5782, 3.3217], 14.5);

      L.tileLayer(TILE_URL, {
        maxZoom: 19,
        detectRetina: false,
        crossOrigin: true,
      }).addTo(map);

      map.on("click", () => {
        callbacksRef.current.onMapClick?.();
      });

      mapRef.current = map;
      layerRef.current = L.layerGroup().addTo(map);
      setLeaflet(L);

      requestAnimationFrame(() => map.invalidateSize());
      observer = new ResizeObserver(() => map.invalidateSize());
      observer.observe(containerRef.current);
    });

    return () => {
      cancelled = true;
      observer?.disconnect();
      mapRef.current?.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const L = leaflet;
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!L || !map || !layer) return;

    layer.clearLayers();
    const bounds = L.latLngBounds([]);
    const showIncidents = mode !== "tasks";
    const showTasks = mode !== "incidents";
    const openAlert = callbacksRef.current.onOpenAlert;

    if (showIncidents) {
      alerts
        .filter((alert) => alert.id in INCIDENT_SITES)
        .forEach((alert) => {
          const coords = INCIDENT_SITES[alert.id];
          const selected = alert.id === selectedAlertId;
          const marker = L.marker(coords, {
            icon: L.divIcon({
              className: "sw-map-marker",
              html: pinMarkup("incident", `Open incident ${alert.id}: ${alert.type}`, selected),
              iconSize: [44, 50],
              iconAnchor: [22, 46],
            }),
            keyboard: false,
            zIndexOffset: selected ? 700 : 200,
          }).addTo(layer);

          const button = marker.getElement()?.querySelector<HTMLButtonElement>("button");
          button?.addEventListener("click", (event) => {
            event.stopPropagation();
            openAlert(alert.id);
          });
          bounds.extend(coords);
        });
    }

    if (showTasks) {
      TASK_PINS.forEach((task) => {
        const marker = L.marker(task.coords, {
          icon: L.divIcon({
            className: "sw-map-marker",
            html: pinMarkup("task", `Show task: ${task.title}`),
            iconSize: [44, 50],
            iconAnchor: [22, 46],
            popupAnchor: [0, -40],
          }),
          keyboard: false,
          zIndexOffset: 100,
        }).addTo(layer);

        const button = marker.getElement()?.querySelector<HTMLButtonElement>("button");
        button?.addEventListener("click", (event) => {
          event.stopPropagation();
          marker
            .bindPopup(taskPopupMarkup(task), {
              className: "sw-map-popup",
              closeButton: true,
              autoPan: true,
              autoPanPaddingTopLeft: L.point(18, 18),
              autoPanPaddingBottomRight: L.point(18, 18),
              offset: L.point(0, -34),
              maxWidth: 238,
              minWidth: 190,
            })
            .openPopup();
        });
        bounds.extend(task.coords);
      });
    }

    const fit = (animate = false) => {
      if (!bounds.isValid()) return;
      const mapHeight = containerRef.current?.clientHeight || 600;
      const hasSheet = sheetTop !== null;
      const visibleMapHeight = hasSheet ? Math.max(110, sheetTop - 174) : mapHeight;
      const topPad = hasSheet ? 48 : 58;
      const bottomPad = hasSheet ? Math.max(20, mapHeight - visibleMapHeight + 14) : 54;
      map.fitBounds(bounds, {
        paddingTopLeft: L.point(34, topPad),
        paddingBottomRight: L.point(34, bottomPad),
        maxZoom: 15.75,
        animate,
        duration: animate ? 0.45 : undefined,
      });
    };

    fitRef.current = () => fit(true);
    fit(false);
  }, [leaflet, mode, alerts, selectedAlertId, visibleHeight, sheetTop]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !containerRef.current) return;
    const frame = requestAnimationFrame(() => map.invalidateSize());
    const timer = window.setTimeout(() => map.invalidateSize(), 260);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, [visibleHeight, sheetTop]);

  const visibleAlerts = mode === "tasks" ? [] : alerts.filter((alert) => alert.id in INCIDENT_SITES);
  const visibleTaskCount = mode === "incidents" ? 0 : TASK_PINS.length;
  const attributionStyle =
    sheetTop !== null
      ? { bottom: Math.max(10, visibleHeight - sheetTop + 8), right: 8 }
      : { bottom: 8, right: 8 };

  return (
    <div className={`map-shell${sheetTop !== null ? " has-sheet" : ""}`}>
      <div ref={containerRef} className="map-canvas" />

      <div className="map-location-chip" aria-hidden="true">
        <span className="map-location-mark">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 21s7-5.4 7-11a7 7 0 1 0-14 0c0 5.6 7 11 7 11Z" />
            <circle cx="12" cy="10" r="2.4" />
          </svg>
        </span>
        <span>
          <strong>MMIA Lagos</strong>
          <small>Murtala Muhammed Intl</small>
        </span>
      </div>

      <div className="map-controls" role="group" aria-label="Map controls">
        <button
          type="button"
          aria-label="Zoom in"
          onClick={() => mapRef.current?.zoomIn()}
        >
          <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M10 4v12M4 10h12" /></svg>
        </button>
        <button
          type="button"
          aria-label="Zoom out"
          onClick={() => mapRef.current?.zoomOut()}
        >
          <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 10h12" /></svg>
        </button>
        <button
          type="button"
          className="map-control-recenter"
          aria-label="Recenter map"
          onClick={() => fitRef.current()}
        >
          <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="10" r="4.2" /><path d="M10 2.4v3M10 14.6v3M2.4 10h3M14.6 10h3" /></svg>
        </button>
      </div>

      <div className="map-legend" aria-label="Map legend">
        {visibleAlerts.length ? (
          <span><i className="map-legend-dot map-legend-dot-incident" />Incidents <b>{visibleAlerts.length}</b></span>
        ) : null}
        {visibleTaskCount ? (
          <span><i className="map-legend-dot map-legend-dot-task" />Tasks <b>{visibleTaskCount}</b></span>
        ) : null}
      </div>

      <div className="map-attribution" style={attributionStyle}>
        © Esri, HERE, Garmin, © OpenStreetMap contributors
      </div>
    </div>
  );
}

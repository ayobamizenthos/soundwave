"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import payload from "@/data/screens.json";
import type { Priority, ReportRecord } from "@/lib/records";
import type { Hotspot, Payload, ScreenNode, TextNode } from "@/lib/types";
import { searchTasks, taskScreens } from "@/lib/task-search";
import { useApp } from "@/lib/store";
import { playSuccessChime, primeAudio } from "@/lib/sound";
import { renderNode } from "./render-node";
import {
  AlertsPanel,
  AlertsTabs,
  HomeActivity,
  HomeAlerts,
  NotificationsPanel,
  ReportsPanel,
  ReportsTabs,
} from "./LivePanels";
import { EvidenceUploader } from "./EvidenceUploader";
import { InteractiveMap } from "./InteractiveMap";
import { SelectMenu } from "./SelectMenu";
import { VoiceWave } from "./VoiceWave";

const data = payload as unknown as Payload;

const MAP_IDS = new Set(["1:1853", "1:1961", "1:2095", "1:2170"]);
const SPLASH_BRAND_BOTTOM = 679.05;
const NAV_BOTTOM_GAP = 24;

const threatScore: Record<Priority, string> = { Low: "42%", Medium: "76%", High: "98%", Critical: "99%" };
const priorityPalette: Record<Priority, { background: string; color: string }> = {
  Low: { background: "#ECFDF3", color: "#027A48" },
  Medium: { background: "#FEF0C7", color: "#FDB022" },
  High: { background: "rgba(255, 56, 60, 0.14)", color: "#F04438" },
  Critical: { background: "#FEE4E2", color: "#B42318" },
};

function priorityLabel(priority: Priority) {
  return priority === "High" ? "High priority" : priority;
}

function useOnlineStatus() {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    window.addEventListener("focus", update);
    window.addEventListener("pageshow", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
      window.removeEventListener("focus", update);
      window.removeEventListener("pageshow", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);
  return online;
}

function coversNode(spot: Hotspot, node: ScreenNode) {
  return (
    node.x >= spot.x - 1 &&
    node.y >= spot.y - 1 &&
    node.x + node.w <= spot.x + spot.w + 1 &&
    node.y + node.h <= spot.y + spot.h + 1
  );
}

function fitsDock(spot: Hotspot, node: ScreenNode) {
  const pad = 6;
  return (
    node.x >= spot.x - pad &&
    node.y >= spot.y - pad &&
    node.x + node.w <= spot.x + spot.w + pad &&
    node.y + node.h <= spot.y + spot.h + pad
  );
}

const VOICE_WAVE = [4, 10, 6, 16, 8, 14, 6, 18, 10, 7, 15, 9, 5, 12, 7, 16, 9, 5, 11, 7, 14, 6, 10, 5];

function voiceTime(totalSeconds: number) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = Math.floor(totalSeconds % 60);
  return `${minutes.toString().padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`;
}

function PlayGlyph({ playing }: { playing: boolean }) {
  return playing ? (
    <span className="glyph-pause" aria-hidden="true" />
  ) : (
    <svg width="11" height="12" viewBox="0 0 11 12" aria-hidden="true">
      <path d="M1 1.2a.8.8 0 0 1 1.2-.7l8 4.8a.8.8 0 0 1 0 1.4l-8 4.8A.8.8 0 0 1 1 10.8V1.2Z" fill="#02672D" />
    </svg>
  );
}

function DetailEvidence({ report, top }: { report: ReportRecord; top: number }) {
  const voices = useMemo(
    () => report.voices ?? (report.voice ? [report.voice] : []),
    [report.voices, report.voice],
  );
  const photos = report.photos;
  const [viewer, setViewer] = useState<number | null>(null);
  const [voiceSheet, setVoiceSheet] = useState(false);
  const [playing, setPlaying] = useState<number | null>(null);
  const [progress, setProgress] = useState(0);
  const [progressIndex, setProgressIndex] = useState<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const swipeStart = useRef<number | null>(null);

  useEffect(() => () => {
    audioRef.current?.pause();
    audioRef.current = null;
  }, []);

  useEffect(() => {
    if (playing === null) return;
    let frame = 0;
    const tick = () => {
      const clip = audioRef.current;
      if (clip) {
        const total = Number.isFinite(clip.duration) && clip.duration > 0 ? clip.duration : voices[playing]?.duration ?? 0;
        setProgress(total > 0 ? Math.min(1, clip.currentTime / total) : 0);
      }
      frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [playing, voices]);

  if (!photos.length && !voices.length) {
    return (
      <p className="live-detail-empty" style={{ top: top + 3 }}>
        No supporting evidence attached.
      </p>
    );
  }

  const hasVoice = voices.length > 0;
  const thumbs = hasVoice ? photos.slice(0, 1) : photos.slice(0, 2);
  const extraPhotos = photos.length - thumbs.length;
  const totalSeconds = voices.reduce((sum, clip) => sum + clip.duration, 0);

  const stopAudio = () => {
    audioRef.current?.pause();
    audioRef.current = null;
    setPlaying(null);
    setProgress(0);
    setProgressIndex(null);
  };

  const durationOf = (clip: HTMLAudioElement, fallback: number) =>
    Number.isFinite(clip.duration) && clip.duration > 0 ? clip.duration : fallback;

  const placeAt = (clip: HTMLAudioElement, total: number, ratio: number) => {
    try {
      clip.currentTime = Math.max(0, Math.min(total, ratio * total));
      return true;
    } catch {
      return false;
    }
  };

  const startVoice = (index: number, startRatio = 0) => {
    audioRef.current?.pause();
    audioRef.current = null;
    const voice = voices[index];
    const clip = new Audio(voice.url);
    audioRef.current = clip;
    setPlaying(index);
    setProgressIndex(index);
    setProgress(startRatio);

    const begin = () => {
      if (audioRef.current !== clip) return;
      const total = durationOf(clip, voice.duration);
      if (startRatio > 0) placeAt(clip, total, startRatio);
      void clip.play().catch(() => {
        if (audioRef.current !== clip) return;
        audioRef.current = null;
        setPlaying(null);
        setProgress(0);
        setProgressIndex(null);
      });
    };

    clip.onloadedmetadata = begin;
    clip.onended = () => {
      if (audioRef.current !== clip) return;
      audioRef.current = null;
      setPlaying(null);
      setProgress(1);
      setProgressIndex(index);
    };
    clip.onerror = () => {
      if (audioRef.current !== clip) return;
      audioRef.current = null;
      setPlaying(null);
      setProgress(0);
      setProgressIndex(null);
    };
    clip.preload = "auto";
    if (clip.readyState >= 1) begin();
  };

  const toggleVoice = (index: number) => {
    if (playing === index) {
      audioRef.current?.pause();
      setPlaying(null);
      return;
    }
    if (progressIndex === index && audioRef.current && !audioRef.current.ended) {
      const clip = audioRef.current;
      setPlaying(index);
      void clip.play().catch(() => {
        if (audioRef.current !== clip) return;
        setPlaying(null);
      });
      return;
    }
    startVoice(index, 0);
  };

  const seekVoice = (index: number, ratio: number) => {
    if (progressIndex === index && audioRef.current) {
      const clip = audioRef.current;
      const total = durationOf(clip, voices[index].duration);
      if (placeAt(clip, total, ratio)) setProgress(ratio);
      return;
    }
    startVoice(index, ratio);
  };

  const closeVoiceSheet = () => {
    stopAudio();
    setVoiceSheet(false);
  };

  const step = (delta: number) =>
    setViewer((value) => (value === null ? value : (value + delta + photos.length) % photos.length));

  return (
    <>
      <div className="live-detail-evidence" style={{ top }}>
        {thumbs.map((photo, index) => (
          <button
            key={index}
            type="button"
            className="live-detail-photo"
            style={{ left: index * 125 }}
            onClick={() => setViewer(index)}
            aria-label={`View photo ${index + 1} of ${photos.length}`}
          >
            <img src={photo} alt={`Supporting evidence ${index + 1}`} />
            {index === thumbs.length - 1 && extraPhotos > 0 ? (
              <span className="live-detail-more">+{extraPhotos}</span>
            ) : null}
          </button>
        ))}
        {hasVoice ? (
          <button
            type="button"
            className="live-detail-voice"
            style={{ left: thumbs.length ? 125 : 0, width: thumbs.length ? 198 : 343 }}
            onClick={() => setVoiceSheet(true)}
          >
            <span className="live-voice-play">
              <PlayGlyph playing={false} />
            </span>
            <span className="live-voice-time">{voiceTime(totalSeconds)}</span>
            <span>{voices.length === 1 ? "Voice note" : `${voices.length} voice notes`}</span>
            <span className="live-detail-open glyph-chevron-right" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {viewer !== null ? (
        <>
          <button
            type="button"
            className="evidence-lightbox-dismiss"
            aria-label="Close photo"
            onClick={() => setViewer(null)}
          />
          <div
            className="evidence-lightbox"
            role="dialog"
            aria-label="Supporting evidence"
            onTouchStart={(event) => {
              swipeStart.current = event.touches[0]?.clientX ?? null;
            }}
            onTouchEnd={(event) => {
              const start = swipeStart.current;
              swipeStart.current = null;
              if (start === null || photos.length < 2) return;
              const delta = (event.changedTouches[0]?.clientX ?? start) - start;
              if (Math.abs(delta) > 40) step(delta < 0 ? 1 : -1);
            }}
            onClick={(event) => {
              if (event.target === event.currentTarget) setViewer(null);
            }}
          >
            <img src={photos[viewer]} alt={`Supporting evidence ${viewer + 1}`} />
            {photos.length > 1 ? (
              <>
                <button
                  type="button"
                  className="evidence-nav evidence-nav-prev"
                  aria-label="Previous photo"
                  onClick={() => step(-1)}
                >
                  <span className="glyph-chevron glyph-chevron-prev" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="evidence-nav evidence-nav-next"
                  aria-label="Next photo"
                  onClick={() => step(1)}
                >
                  <span className="glyph-chevron glyph-chevron-next" aria-hidden="true" />
                </button>
                <span className="evidence-lightbox-count">{viewer + 1} / {photos.length}</span>
              </>
            ) : null}
            <button
              type="button"
              className="evidence-lightbox-close"
              aria-label="Close photo"
              onClick={() => setViewer(null)}
            >
              <span className="glyph-close" aria-hidden="true" />
            </button>
          </div>
        </>
      ) : null}

      {voiceSheet ? (
        <>
          <button
            type="button"
            className="live-sheet-dismiss"
            aria-label="Close voice notes"
            onClick={closeVoiceSheet}
          />
          <div className="evidence-voice-sheet" role="dialog" aria-label="Voice notes">
            <p>{voices.length === 1 ? "Voice note" : `${voices.length} voice notes`}</p>
            {voices.map((clip, index) => (
              <div className="evidence-voice-row" key={index}>
                <button
                  type="button"
                  className="live-voice-play"
                  onClick={() => toggleVoice(index)}
                  aria-label={playing === index ? "Pause voice note" : "Play voice note"}
                >
                  <PlayGlyph playing={playing === index} />
                </button>
                <span className="live-voice-time">{voiceTime(clip.duration)}</span>
                <VoiceWave
                  heights={VOICE_WAVE}
                  progress={progressIndex === index ? progress : 0}
                  onSeek={(ratio) => seekVoice(index, ratio)}
                  label={`Seek voice note ${index + 1}`}
                />
              </div>
            ))}
            <button type="button" className="evidence-voice-close" onClick={closeVoiceSheet}>
              Close
            </button>
          </div>
        </>
      ) : null}
    </>
  );
}

export function ScreenView({
  id,
  visibleHeight,
  topInset,
  bottomInset,
}: {
  id: string;
  visibleHeight: number;
  topInset: number;
  bottomInset: number;
}) {
  const go = useApp((state) => state.go);
  const back = useApp((state) => state.back);
  const reports = useApp((state) => state.reports);
  const alerts = useApp((state) => state.alerts);
  const activity = useApp((state) => state.activity);
  const draft = useApp((state) => state.draft);
  const setDraft = useApp((state) => state.setDraft);
  const activeReportRef = useApp((state) => state.activeReport);
  const activeAlertId = useApp((state) => state.activeAlertId);
  const openAlert = useApp((state) => state.openAlert);
  const openReport = useApp((state) => state.openReport);
  const submitReport = useApp((state) => state.submitReport);
  const verifyAlert = useApp((state) => state.verifyAlert);
  const isOnline = useOnlineStatus();

  const screen = data.screens[id];
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [openId, setOpenId] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [filled, setFilled] = useState(false);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [query, setQuery] = useState("");
  const [alertFilter, setAlertFilter] = useState("All");
  const [reportFilter, setReportFilter] = useState("All");
  useEffect(() => {
    setQuery("");
    setAlertFilter("All");
    setReportFilter("All");
  }, [id]);
  const [selectKind, setSelectKind] = useState<"airport" | "terminal" | null>(null);
  const [descriptionHeight, setDescriptionHeight] = useState(51);
  const viewportRef = useRef<HTMLDivElement>(null);
  const lockedScreen =
    id === "1:1315" ||
    id === "1:1297" ||
    id === "1:1337" ||
    id === "1:1445" ||
    id === "1:1480" ||
    id === "1:2337" ||
    MAP_IDS.has(id);

  const choiceTargets = useMemo(() => {
    if (!screen) return [];
    return Object.entries(choices)
      .map(([spotId, value]) => {
        const spot = screen.hotspots.find((item) => item.id === spotId);
        return spot ? { spot, value } : null;
      })
      .filter((entry): entry is { spot: Hotspot; value: string } => entry !== null);
  }, [choices, screen]);

  const activeReport = useMemo(
    () => reports.find((report) => report.reference === activeReportRef) ?? reports[0],
    [reports, activeReportRef],
  );
  const activeAlert = useMemo(
    () =>
      alerts.find((alert) => alert.id === activeAlertId) ??
      (id === "1:1961" ? alerts.find((alert) => alert.id === "SW-1054") : undefined) ??
      alerts[0],
    [alerts, activeAlertId, id],
  );

  useEffect(() => {
    if (screen?.detail !== "report") return;
    setDescriptionHeight(51);
  }, [screen?.detail, activeReport?.reference]);

  useEffect(() => {
    if (screen?.detail !== "report") return;
    const element = viewportRef.current?.querySelector<HTMLElement>('[data-node-id="1:1714"]');
    if (!element) return;
    const full = element.scrollHeight;
    if (full > 51 && Math.abs(full - descriptionHeight) > 1) setDescriptionHeight(full);
  }, [screen?.detail, activeReport?.reference, activeReport?.description, descriptionHeight]);

  useEffect(() => {
    if (screen?.detail !== "report") return;
    let cancelled = false;
    void document.fonts?.ready.then(() => {
      if (cancelled) return;
      const element = viewportRef.current?.querySelector<HTMLElement>('[data-node-id="1:1714"]');
      if (!element) return;
      const full = element.scrollHeight;
      if (full > 51) {
        setDescriptionHeight((current) => (Math.abs(full - current) > 1 ? full : current));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [screen?.detail, activeReport?.reference]);

  useEffect(() => {
    if (!screen?.timer) return;
    if (window.location.search.includes("freeze")) return;
    const destination = screen.timer.destination;
    const timeout = window.setTimeout(() => go(destination, { replace: true }), screen.timer.after);
    return () => window.clearTimeout(timeout);
  }, [id, screen?.timer, go]);

  useEffect(() => {
    if (screen?.success) playSuccessChime();
  }, [screen?.success]);

  useEffect(() => {
    if (!lockedScreen) return;
    const viewport = viewportRef.current;
    if (!viewport) return;
    const reset = () => {
      if (viewport.scrollTop !== 0) viewport.scrollTop = 0;
    };
    viewport.addEventListener("scroll", reset, { passive: true });
    viewport.addEventListener("focusin", reset);
    reset();
    return () => {
      viewport.removeEventListener("scroll", reset);
      viewport.removeEventListener("focusin", reset);
    };
  }, [lockedScreen, id]);

  if (!screen) return null;

  const isAlerts = screen.list?.kind === "alerts";
  const isReports = screen.list?.kind === "reports";
  const isNotifications = Boolean(screen.notifications);
  const isMap = MAP_IDS.has(id);
  const nav = screen.nav ?? null;
  const manualSpots: Hotspot[] =
    id === "1:2413" && !screen.hotspots.some((spot) => spot.id === "manual-1:2413-tasks")
      ? [
          {
            id: "manual-1:2413-tasks",
            x: 16,
            y: 207,
            w: 165,
            h: 52,
            destination: "1:2736",
            back: false,
            url: null,
          },
        ]
      : [];
  const allHotspots = manualSpots.length ? [...screen.hotspots, ...manualSpots] : screen.hotspots;
  const openSpot = openId ? allHotspots.find((spot) => spot.id === openId) : null;

  const fixedHeaderHeight = isAlerts
    ? 0
    : isReports
      ? 185
      : isNotifications
        ? 128
        : isMap
          ? 174
          : id === "1:2413" || screen.home
            ? 276
            : 0;

  const hiddenZone = (y: number) => {
    if (isAlerts) return y >= 225;
    if (isMap) return id === "1:1961" ? y >= 174 && y < 516 : y >= 174;
    if (isReports || isNotifications) return y >= 120;
    if (screen.home) return (y >= 300 && y < 690) || y >= 730;
    if (screen.evidence) return y >= screen.evidence.top;
    if (screen.detail === "report") return y >= 640 && y < 780;
    return false;
  };

  const visibleNodes = screen.nodes.filter(
    (node) =>
      !hiddenZone(node.y) &&
      !(screen.detail === "report" && node.id === "1:1703" && (activeReport?.location.length ?? 0) > 38),
  );
  const visibleHotspots = allHotspots.filter((spot) => !hiddenZone(spot.y) || spot.pinned);
  const detailHeaderNodes =
    screen.detail === "report"
      ? screen.nodes.filter((node) => node.y < 120 && node.h <= 120)
      : [];
  const detailHeaderSpots =
    screen.detail === "report" ? allHotspots.filter((spot) => spot.y < 120) : [];
  const alertsHeaderNodes = isAlerts ? screen.nodes.filter((node) => node.y < 225 && !node.pinned) : [];
  const alertsHeaderSpots = isAlerts
    ? allHotspots.filter((spot) => spot.y < 225 && !spot.pinned && !spot.filter)
    : [];
  const fixedHeaderNodes = fixedHeaderHeight
    ? screen.nodes.filter(
        (node) =>
          !node.pinned &&
          node.y < fixedHeaderHeight &&
          !(isReports && node.y >= 120),
      )
    : [];
  const fixedHeaderSpots = fixedHeaderHeight
    ? allHotspots.filter(
        (spot) =>
          !spot.pinned &&
          spot.y + spot.h <= fixedHeaderHeight &&
          !(isReports && spot.y >= 120),
      )
    : [];
  const flowNodes = (nav ? visibleNodes.filter((node) => !node.pinned) : visibleNodes)
    .filter((node) => !detailHeaderNodes.includes(node))
    .filter((node) => !alertsHeaderNodes.includes(node))
    .filter((node) => !fixedHeaderNodes.includes(node));
  const flowHotspots = (nav ? visibleHotspots.filter((spot) => !spot.pinned) : visibleHotspots)
    .filter((spot) => !detailHeaderSpots.includes(spot))
    .filter((spot) => !alertsHeaderSpots.includes(spot))
    .filter((spot) => !fixedHeaderSpots.includes(spot));
  const navHotspots = nav ? allHotspots.filter((spot) => spot.pinned) : [];
  const navNodes = nav ? screen.nodes.filter((node) => node.pinned) : [];
  const accountParts = navNodes.filter(
    (node) =>
      node.kind === "asset" &&
      ((Math.abs(node.w - 16) < 0.5 && Math.abs(node.h - 6) < 0.5) ||
        (Math.abs(node.w - 6) < 0.5 && Math.abs(node.h - 6) < 0.5)),
  );
  const accountBox = accountParts.length
    ? {
        left: Math.min(...accountParts.map((node) => node.x)),
        top: Math.min(...accountParts.map((node) => node.y)),
      }
    : null;

  const detailShift = screen.detail === "report" ? Math.max(0, descriptionHeight - 51) : 0;
  const evidenceSubmitNodes = screen.evidence ? screen.nodes.filter((node) => node.y >= 700) : [];
  const evidenceSubmitSpots = screen.evidence ? allHotspots.filter((spot) => spot.y >= 700) : [];
  const evidenceSubmitTop = evidenceSubmitNodes.length
    ? Math.min(
        ...evidenceSubmitNodes.map((node) => node.y),
        ...evidenceSubmitSpots.map((spot) => spot.y),
      )
    : 0;
  const evidenceSubmitBottom = screen.evidence
    ? Math.max(0, Math.max(16, screen.height - (evidenceSubmitTop + 40)) - bottomInset)
    : 0;

  const dockSpots = !nav && !screen.evidence
    ? flowHotspots.filter(
        (spot) => (spot.destination || spot.back) && spot.y >= screen.height - 112,
      )
    : [];
  const dockNodes = dockSpots.length
    ? flowNodes.filter((node) => dockSpots.some((spot) => fitsDock(spot, node)))
    : [];
  const dockTop = dockSpots.length ? Math.min(...dockSpots.map((spot) => spot.y)) : 0;
  const dockBottom = dockSpots.length
    ? Math.max(...dockSpots.map((spot) => spot.y + spot.h))
    : 0;
  const bodyNodes = dockNodes.length
    ? flowNodes.filter((node) => !dockNodes.includes(node))
    : flowNodes;
  const rawBodyHotspots = dockSpots.length
    ? flowHotspots.filter((spot) => !dockSpots.includes(spot))
    : flowHotspots;
  const navBottom = nav ? Math.max(0, NAV_BOTTOM_GAP - bottomInset) : 0;
  const welcomeShift =
    id === "1:1315" ? Math.max(0, screen.height - visibleHeight - topInset - bottomInset) : 0;
  const splashBrandShift =
    id === "1:1297"
      ? Math.max(-400, Math.min(200, visibleHeight - bottomInset - 40 - SPLASH_BRAND_BOTTOM))
      : 0;
  const sheetTop =
    id === "1:1961" ? Math.min(516, Math.max(324, visibleHeight - bottomInset - 296)) : null;
  const sheetShift = sheetTop !== null ? sheetTop - 516 : 0;
  const ctaBottom = dockSpots.length
    ? Math.max(0, screen.height - dockBottom - bottomInset)
    : 0;
  const shiftedBodyHotspots = rawBodyHotspots.map((spot) => {
    let y = spot.y;
    if (welcomeShift) y -= welcomeShift;
    if (sheetShift && id === "1:1961" && spot.y >= 516) y += sheetShift;
    return y === spot.y ? spot : { ...spot, y };
  });
  const taskLayout = taskScreens.has(id) ? searchTasks(screen, query) : null;
  const visibleBodyNodes = taskLayout
    ? bodyNodes
        .filter((node) => !taskLayout.hidden.has(node.id))
        .map((node) => {
          const dy = taskLayout.offset.get(node.id);
          if (!dy) return node;
          return {
            ...node,
            y: node.y + dy,
            clip: node.clip ? { ...node.clip, y: node.clip.y + dy } : node.clip,
          };
        })
    : bodyNodes;
  const bodyHotspots = taskLayout
    ? shiftedBodyHotspots
        .filter((spot) => !taskLayout.hidden.has(spot.id))
        .map((spot) => {
          const dy = taskLayout.offset.get(spot.id);
          return dy ? { ...spot, y: spot.y + dy } : spot;
        })
    : shiftedBodyHotspots;

  const shiftNode = (node: ScreenNode): ScreenNode => {
    let next = node;
    if (welcomeShift && !dockNodes.includes(node)) {
      next = {
        ...next,
        y: next.y - welcomeShift,
        clip: next.clip ? { ...next.clip, y: next.clip.y - welcomeShift } : next.clip,
      };
    }
    if (splashBrandShift && (node.id === "1:1310" || node.id === "1:1311")) {
      next = { ...next, y: next.y + splashBrandShift };
    }
    if (sheetShift && id === "1:1961" && next.y >= 516) {
      next = {
        ...next,
        y: next.y + sheetShift,
        clip: next.clip ? { ...next.clip, y: next.clip.y + sheetShift } : next.clip,
      };
    }
    if (
      screen.detail === "report" &&
      next.clip &&
      (next.y + next.h > screen.height ||
        next.y >= next.clip.y + next.clip.h ||
        next.y + next.h <= next.clip.y)
    ) {
      next = { ...next, clip: null };
    }
    if (detailShift && next.y >= 609) {
      next = {
        ...next,
        y: next.y + detailShift,
        clip: next.clip ? { ...next.clip, y: next.clip.y + detailShift } : next.clip,
      };
    }
    return next;
  };

  const fillDemo = () => {
    const fields = Array.from(document.querySelectorAll<HTMLInputElement>(".canvas .field"));
    if (screen.demo) {
      for (const field of fields) {
        const value = screen.demo[field.dataset.nodeId ?? ""];
        if (value && !field.value) field.value = value;
      }
    }
    setFilled(fields.length > 0 && fields.every((field) => field.value.trim().length > 0));
  };

  const syncInputs = (event: React.FormEvent<HTMLDivElement>) => {
    const target = event.target as HTMLInputElement | HTMLTextAreaElement;
    if (!("placeholder" in target)) return;
    const placeholder = target.placeholder;
    if (placeholder.startsWith("Search")) {
      setQuery(target.value);
    } else if (placeholder === "Describe what you observed") {
      setDraft({ description: target.value });
    } else if (placeholder.startsWith("Add a brief") || placeholder === "Describe the actions taken") {
      setDraft({ notes: target.value });
    } else if (placeholder === "Enter specific location") {
      setDraft({ location: target.value });
    }
    const fields = Array.from(document.querySelectorAll<HTMLInputElement>(".canvas .field"));
    setFilled(fields.length > 0 && fields.every((field) => field.value.trim().length > 0));
  };

  const commit = () => {
    if (screen.commit === "report") {
      primeAudio();
      submitReport();
      return true;
    }
    if (screen.commit === "verify") {
      primeAudio();
      verifyAlert(activeAlertId);
      setDraft({ photos: [], voices: [], notes: "" });
      return true;
    }
    return false;
  };

  const activate = (spot: Hotspot) => {
    primeAudio();
    if (spot.filter) {
      if (isAlerts) setAlertFilter(spot.filter);
      else setReportFilter(spot.filter);
    } else if (spot.select) {
      setSelectKind(spot.select);
    } else if (spot.reveal) {
      setRevealed((current) => !current);
    } else if (spot.requireInputs) {
      const fields = Array.from(document.querySelectorAll<HTMLInputElement>(".canvas .field"));
      const empty = fields.find((field) => !field.value.trim());
      if (empty) {
        empty.focus();
        return;
      }
      if (spot.destination && data.screens[spot.destination]) {
        go(spot.destination);
      }
    } else if (spot.toggle) {
      const label = screen.nodes.find(
        (node): node is TextNode =>
          node.kind === "text" && coversNode(spot, node) && ["Low", "Medium", "High", "Critical"].includes(node.text.value),
      );
      if (label) setDraft({ priority: label.text.value as Priority });
    } else if (spot.choice) {
      setSelected((current) => ({ ...current, [spot.id]: !current[spot.id] }));
    } else if (spot.signOut) {
      useApp.getState().signOut();
    } else if (spot.attach) {
      const picker = document.createElement("input");
      picker.type = "file";
      picker.accept = "image/*";
      picker.multiple = true;
      picker.click();
    } else if (spot.overlay) {
      setOpenId((previous) => (previous === spot.id ? null : spot.id));
    } else if (spot.back) {
      back();
    } else if (spot.url) {
      window.open(spot.url, "_blank", "noopener");
    } else if (spot.destination === "1:1548" && screen.commit === "report") {
      commit();
      go(spot.destination);
    } else if (spot.destination === "1:3567" && screen.commit === "verify") {
      commit();
      go(spot.destination);
    } else if (spot.destination && data.screens[spot.destination]) {
      if (spot.destination === "1:3245" || spot.destination === "1:3335") openAlert(activeAlert.id);
      go(spot.destination);
    }
  };

  const overrideText = (node: TextNode): string => {
    const value = node.text.value;
    if (id === "1:1445" && value === "Select incident type" && draft.type) return draft.type;
    if (id === "1:1480" && value === "Select airport") return draft.airport || value;
    if (id === "1:1480" && value === "Select terminal") return draft.terminal || value;
    if (id === "1:1554") {
      if (node.id === "1:1564" && activeReport) {
        return `Your report ${activeReport.reference} has been received and sent for review.`;
      }
    }
    if (screen.detail === "report" && activeReport) {
      const fields: Record<string, string> = {
        "1:1694": activeReport.reference,
        "1:1698": activeReport.type,
        "1:1702": activeReport.location,
        "1:1706": activeReport.priority,
        "1:1710": activeReport.date,
        "1:1714": activeReport.description,
        "1:1730": activeReport.status,
      };
      const key = Object.keys(fields).find((field) => node.id.startsWith(field));
      if (key) return fields[key];
    }
    if (screen.detail === "alert" && activeAlert) {
      const fields: Record<string, string> = {
        "1:3260": activeAlert.type,
        "1:3264": activeAlert.id,
        "1:3269": priorityLabel(activeAlert.priority),
        "1:3275": threatScore[activeAlert.priority],
        "1:3283": activeAlert.time.split(",")[0].replace(" ", "").toLowerCase(),
        "1:3287": activeAlert.location,
      };
      const key = Object.keys(fields).find((field) => node.id.startsWith(field));
      if (key) return fields[key];
    }
    if ((id === "1:3335" || id === "1:3383") && activeAlert) {
      const fields: Record<string, string> =
        id === "1:3335"
          ? {
              "1:3350": activeAlert.type,
              "1:3354": activeAlert.id,
              "I1:3359": priorityLabel(activeAlert.priority),
              "1:3365": threatScore[activeAlert.priority],
              "1:3373": activeAlert.time.split(",")[0],
              "1:3377": activeAlert.location,
            }
          : {
              "1:3397": activeAlert.type,
              "1:3401": activeAlert.id,
              "I1:3406": priorityLabel(activeAlert.priority),
              "1:3412": threatScore[activeAlert.priority],
              "1:3420": activeAlert.time,
              "1:3424": activeAlert.location,
              "1:3428": "Verified",
            };
      const key = Object.keys(fields).find((field) => node.id.startsWith(field));
      if (key) return fields[key];
    }
    if (id === "1:1961" && activeAlert) {
      const fields: Record<string, string> = {
        "I1:2079": priorityLabel(activeAlert.priority),
        "1:2080": activeAlert.type,
        "1:2086": activeAlert.location,
        "1:2091": activeAlert.time,
      };
      const key = Object.keys(fields).find((field) => node.id.startsWith(field));
      if (key) return fields[key];
    }
    return value;
  };

  const renderWithChoice = (node: ScreenNode, index: number) => {
    if (
      node.kind === "box" &&
      ((id === "1:2337" && node.id === "1:2352") ||
        (id === "1:2413" && node.id === "1:2436") ||
        (screen.home && node.id === "1:4094"))
    ) {
      return renderNode(
        { ...node, background: isOnline ? "rgb(164, 240, 0)" : "rgb(217, 45, 32)" },
        index,
      );
    }
    if (node.kind === "text") {
      const statusNode =
        (id === "1:2337" && node.id === "1:2353") ||
        (id === "1:2413" && node.id === "1:2437") ||
        (screen.home && node.id === "1:4095");
      if (statusNode) {
        const value = isOnline
          ? node.id === "1:4095"
            ? "Online, last synced 10:00am"
            : "Online"
          : "Offline";
        return renderNode(
          {
            ...node,
            text: {
              ...node.text,
              value,
              color: isOnline ? node.text.color : "rgb(217, 45, 32)",
            },
          },
          index,
        );
      }
      if (id === "1:1961" && activeAlert && node.id.startsWith("I1:2079")) {
        const palette = priorityPalette[activeAlert.priority];
        return renderNode(
          {
            ...node,
            text: { ...node.text, value: priorityLabel(activeAlert.priority), color: palette.color },
          },
          index,
        );
      }
      if (
        (id === "1:3335" || id === "1:3383") &&
        activeAlert &&
        node.id.includes("190:10133")
      ) {
        const palette = priorityPalette[activeAlert.priority];
        return renderNode(
          {
            ...node,
            text: { ...node.text, value: priorityLabel(activeAlert.priority), color: palette.color },
          },
          index,
        );
      }
    }
    if (id === "1:1961" && activeAlert && node.kind === "box" && node.id === "1:2079") {
      return renderNode(
        { ...node, background: priorityPalette[activeAlert.priority].background },
        index,
      );
    }
    if (node.kind === "input") {
      const placeholder = node.placeholder;
      const stored =
        placeholder === "Describe what you observed"
          ? draft.description
          : placeholder === "Enter specific location"
            ? draft.location
            : placeholder.startsWith("Add a brief") || placeholder === "Describe the actions taken"
              ? draft.notes
              : "";
      if (stored && stored !== node.value) {
        return renderNode({ ...node, value: stored }, index, { revealed });
      }
    }
    if (node.kind === "text") {
      if (screen.detail === "report" && node.id === "1:1714") {
        return renderNode(
          {
            ...node,
            h: descriptionHeight,
            clip: null,
            text: { ...node.text, value: activeReport?.description ?? node.text.value },
          },
          index,
        );
      }
      if (node.text.value.startsWith("Select ")) {
        const match = choiceTargets.find(({ spot }) => coversNode(spot, node));
        if (match) {
          const width = Math.max(node.w, match.spot.x + match.spot.w - node.x - 16);
          return renderNode({ ...node, w: width, text: { ...node.text, value: match.value } }, index);
        }
      }
      const override = overrideText(node);
      if (override !== node.text.value) {
        const width =
          screen.detail === "report" && node.id === "1:1706"
            ? Math.max(node.w, Math.ceil(override.length * 9) + 4)
            : node.id === "1:1499" || node.id === "1:1508" || node.id.startsWith("I1:1458")
              ? 300
              : node.w;
        const height =
          screen.detail === "report" && node.id === "1:1702"
            ? 34
            : screen.detail === "report" && node.id === "1:1714"
              ? descriptionHeight
              : node.h;
        return renderNode(
          { ...node, w: width, h: height, text: { ...node.text, value: override } },
          index,
        );
      }
    }
    return renderNode(node, index, { revealed });
  };

  let contentHeight = screen.height;
  if (isAlerts) contentHeight = 276 + alerts.length * 193 + 8;
  if (isReports) contentHeight = 185 + reports.length * 205 + 8;
  if (isNotifications) contentHeight = 128 + activity.length * 94 + 8;
  if (screen.home) contentHeight = Math.max(screen.height, 746 + Math.min(3, activity.length) * 94 + 40);
  if (screen.evidence) {
    contentHeight = Math.max(visibleHeight, 560);
  }
  if (screen.detail === "report") {
    contentHeight = Math.max(screen.height, 856 + detailShift);
  }

  const mapMode: "all" | "incidents" | "tasks" =
    id === "1:2170" ? "tasks" : id === "1:2095" ? "incidents" : "all";

  return (
    <div className={`screen${filled ? " filled" : ""}`} data-screen={id} style={{ background: screen.background ?? "#ffffff" }}>
      {isMap ? (
        <InteractiveMap
          mode={mapMode}
          alerts={alerts}
          selectedAlertId={id === "1:1961" ? (activeAlert?.id ?? null) : null}
          onOpenAlert={(alertId) => {
            openAlert(alertId);
            if (id !== "1:1961") go("1:1961");
          }}
          onMapClick={id === "1:1961" ? () => go("1:1853") : undefined}
          visibleHeight={visibleHeight}
          sheetTop={sheetTop}
        />
      ) : null}
      {id === "1:1961" && sheetTop !== null ? (
        <div className="map-sheet-surface" style={{ top: sheetTop - topInset }} />
      ) : null}
      <div
        ref={viewportRef}
        className={`viewport${isMap ? " map-viewport" : ""}`}
        style={{ paddingBottom: (nav ? NAV_BOTTOM_GAP + nav.h + 8 : 0) + (dockSpots.length ? 112 : 0) }}
      >
        <div
          className={`canvas${filled ? " filled" : ""}`}
          style={{ width: screen.width, height: contentHeight + topInset, top: -topInset }}
          onFocusCapture={fillDemo}
          onInputCapture={syncInputs}
        >
          {visibleBodyNodes.map((node, index) => renderWithChoice(shiftNode(node), index))}
          {taskLayout?.empty ? (
            <p className="live-empty" style={{ position: "absolute", left: 13, top: 300, margin: 0 }}>
              No tasks match your search.
            </p>
          ) : null}
          {bodyHotspots
            .filter((spot) => spot.choice && selected[spot.id] && spot.choiceMark)
            .map((spot) => (
              <span
                key={`choice-${spot.id}`}
                className="choice-mark"
                style={{
                  left: spot.choiceMark!.x,
                  top: spot.choiceMark!.y,
                  width: spot.choiceMark!.w,
                  height: spot.choiceMark!.h,
                }}
              />
            ))}
          {bodyHotspots
            .filter((spot) => {
              if (!spot.toggle || !draft.priority) return false;
              const label = screen.nodes.find(
                (node): node is TextNode =>
                  node.kind === "text" &&
                  coversNode(spot, node) &&
                  ["Low", "Medium", "High", "Critical"].includes(node.text.value),
              );
              return label?.text.value === draft.priority;
            })
            .map((spot) => (
              <div key={`selected-${spot.id}`}>
                <div
                  className="chip-selected"
                  style={{ left: spot.x, top: spot.y, width: spot.w, height: spot.h }}
                />
                {screen.nodes
                  .filter((node): node is TextNode => node.kind === "text" && coversNode(spot, node))
                  .map((node, index) =>
                    renderNode({ ...node, text: { ...node.text, color: "#ffffff" } }, index, { zIndex: 3 }),
                  )}
              </div>
            ))}
          {screen.list?.kind === "alerts" ? (
            <AlertsPanel
              alerts={alerts}
              filter={alertFilter}
              query={query}
              onOpen={(alert) => {
                openAlert(alert.id);
                go("1:3245");
              }}
            />
          ) : null}
          {isReports ? (
            <ReportsPanel
              reports={reports}
              filter={reportFilter}
              onOpen={(report) => {
                openReport(report.reference);
                go("1:1685");
              }}
            />
          ) : null}
          {screen.home ? (
            <>
              <HomeAlerts
                alerts={alerts}
                onOpen={(alert) => {
                  openAlert(alert.id);
                  go("1:3245");
                }}
              />
              <HomeActivity activity={activity} />
            </>
          ) : null}
          {isNotifications ? <NotificationsPanel activity={activity} /> : null}
          {screen.evidence ? (
            <EvidenceUploader
              listTop={screen.evidence.top + 8}
              listBottom={230}
              maxPhotos={15}
            />
          ) : null}
          {screen.detail === "report" && activeReport ? (
            <DetailEvidence report={activeReport} top={651 + detailShift} />
          ) : null}
          {bodyHotspots.map((spot, index) => (
            <button
              key={`${spot.id}-${index}`}
              type="button"
              className="hotspot"
              aria-label={spot.id}
              data-hotspot={spot.id}
              style={{
                left: spot.x,
                top: spot.y,
                width: spot.w,
                height: spot.h,
              }}
              onClick={() => activate(spot)}
            />
          ))}
          {screen.evidence ? (
            <div
              className="evidence-submit-dock"
              style={{ bottom: evidenceSubmitBottom, height: 40 }}
            >
              {evidenceSubmitNodes.map((node, index) =>
                renderNode({ ...node, y: node.y - evidenceSubmitTop, clip: null }, index),
              )}
              {evidenceSubmitSpots.map((spot, index) => (
                <button
                  key={`submit-${spot.id}-${index}`}
                  type="button"
                  className="hotspot"
                  aria-label={spot.id}
                  data-hotspot={spot.id}
                  style={{
                    left: spot.x,
                    top: spot.y - evidenceSubmitTop,
                    width: spot.w,
                    height: spot.h,
                  }}
                  onClick={() => activate(spot)}
                />
              ))}
            </div>
          ) : null}
          {openSpot?.overlay ? (
            <>
              <button
                type="button"
                className="overlay-dismiss"
                aria-label="Close"
                style={{ width: screen.width, height: screen.height }}
                onClick={() => setOpenId(null)}
              />
              <div
                className="overlay"
                style={{
                  left: openSpot.overlay.x,
                  top: openSpot.overlay.y,
                  width: openSpot.overlay.w,
                  height: openSpot.overlay.h,
                }}
              >
                {openSpot.overlay.rows.map((row) => (
                  <button
                    key={`${row.x}-${row.y}`}
                    type="button"
                    className="overlay-row"
                    style={{ left: row.x, top: row.y, width: row.w, height: row.h }}
                    onClick={() => {
                      if (row.text) {
                        setChoices((current) => ({ ...current, [openSpot.id]: row.text }));
                        if (id === "1:1445") setDraft({ type: row.text });
                      }
                      setOpenId(null);
                    }}
                  >
                    {row.nodes.map((node, index) => renderNode(node, index))}
                  </button>
                ))}
              </div>
            </>
          ) : null}
          {selectKind ? (
            <SelectMenu
              kind={selectKind}
              top={selectKind === "airport" ? 281 : 366}
              onClose={() => setSelectKind(null)}
            />
          ) : null}
        </div>
      </div>
      {alertsHeaderNodes.length ? (
        <div
          className="alerts-header"
          style={{
            height: 276 + topInset,
            top: -topInset,
            background: screen.background ?? "#f9fafb",
          }}
          onInputCapture={syncInputs}
        >
          {alertsHeaderNodes.map((node, index) => renderNode(node, index, { revealed }))}
          <AlertsTabs alerts={alerts} filter={alertFilter} onFilter={setAlertFilter} />
          {alertsHeaderSpots.map((spot, index) => (
            <button
              key={`alerts-header-${spot.id}-${index}`}
              type="button"
              className="hotspot"
              aria-label={spot.id}
              data-hotspot={spot.id}
              style={{ left: spot.x, top: spot.y, width: spot.w, height: spot.h }}
              onClick={() => activate(spot)}
            />
          ))}
        </div>
      ) : null}
      {detailHeaderNodes.length ? (
        <div
          className="detail-header"
          style={{ height: 120 + topInset, top: -topInset, background: screen.background ?? "#ffffff" }}
        >
          {detailHeaderNodes.map((node, index) => renderNode(node, index, { revealed }))}
          {detailHeaderSpots.map((spot, index) => (
            <button
              key={`detail-header-${spot.id}-${index}`}
              type="button"
              className="hotspot"
              aria-label={spot.id}
              data-hotspot={spot.id}
              style={{ left: spot.x, top: spot.y, width: spot.w, height: spot.h }}
              onClick={() => activate(spot)}
            />
          ))}
        </div>
      ) : null}
      {fixedHeaderHeight ? (
        <div
          className="fixed-header"
          style={{
            height: fixedHeaderHeight + topInset,
            top: -topInset,
            background: screen.background ?? "#f9fafb",
          }}
        >
          {fixedHeaderNodes.map((node, index) => renderWithChoice(node, index))}
          {isReports ? <ReportsTabs filter={reportFilter} onFilter={setReportFilter} /> : null}
          {fixedHeaderSpots.map((spot, index) => (
            <button
              key={`fixed-header-${spot.id}-${index}`}
              type="button"
              className="hotspot"
              aria-label={spot.id}
              data-hotspot={spot.id}
              style={{ left: spot.x, top: spot.y, width: spot.w, height: spot.h }}
              onClick={() => activate(spot)}
            />
          ))}
        </div>
      ) : null}
      {dockSpots.length ? (
        <div
          className="cta-dock"
          style={{ bottom: ctaBottom, height: dockBottom - dockTop }}
        >
          <div
            className="cta-dock-shade"
            style={{
              top: -24,
              bottom: -ctaBottom,
              background: `linear-gradient(180deg, transparent 0%, ${screen.background ?? "#ffffff"} 34%)`,
            }}
          />
          {dockNodes.map((node, index) =>
            renderNode({ ...node, y: node.y - dockTop, clip: null }, index, {
              revealed,
              zIndex: 1,
            }),
          )}
          {dockSpots.map((spot, index) => (
            <button
              key={`dock-${spot.id}-${index}`}
              type="button"
              className="hotspot"
              aria-label={spot.id}
              data-hotspot={spot.id}
              style={{ left: spot.x, top: spot.y - dockTop, width: spot.w, height: spot.h, zIndex: 2 }}
              onClick={() => activate(spot)}
            />
          ))}
        </div>
      ) : null}
      {nav ? (
        <div className="nav-dock" style={{ bottom: navBottom, height: nav.h }}>
          {navNodes
            .filter((node) => !accountParts.includes(node))
            .map((node, index) => renderNode({ ...node, y: node.y - nav.y, clip: null }, index, { revealed }))}
          {accountBox ? (
            <img
              className="nav-account"
              src={id === "1:2337" ? "/assets/nav-account-active.svg" : "/assets/nav-account.svg"}
              alt=""
              style={{ left: accountBox.left - 1, top: accountBox.top - nav.y - 1, width: 18, height: 18 }}
            />
          ) : null}
          {navHotspots.map((spot, index) => (
            <button
              key={`${spot.id}-${index}`}
              type="button"
              className="hotspot"
              aria-label={spot.id}
              data-hotspot={spot.id}
              style={{ left: spot.x, top: spot.y - nav.y, width: spot.w, height: spot.h }}
              onClick={() => activate(spot)}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

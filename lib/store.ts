"use client";

import { create } from "zustand";
import screensData from "@/data/screens.json";
import {
  type ActivityRecord,
  type AlertRecord,
  type Priority,
  type ReportRecord,
  type VoiceClip,
  seedActivity,
  seedAlerts,
  seedReports,
} from "@/lib/records";

interface Draft {
  type: string;
  priority: Priority | "";
  airport: string;
  terminal: string;
  location: string;
  description: string;
  notes: string;
  photos: string[];
  voices: VoiceClip[];
}

interface HistorySnapshot {
  current: string;
  history: string[];
  activeReport: string | null;
}

interface AppState {
  current: string;
  history: string[];
  reports: ReportRecord[];
  alerts: AlertRecord[];
  activity: ActivityRecord[];
  draft: Draft;
  activeAlertId: string | null;
  activeReport: string | null;
  go: (id: string, options?: { replace?: boolean }) => void;
  back: () => void;
  signOut: () => void;
  hydrate: () => void;
  restoreHistory: (entry: HistorySnapshot) => void;
  setDraft: (values: Partial<Draft>) => void;
  addPhotos: (photos: string[]) => void;
  removePhoto: (index: number) => void;
  addVoice: (voice: VoiceClip) => void;
  removeVoice: (index: number) => void;
  submitReport: () => string;
  verifyAlert: (id: string | null) => void;
  openAlert: (id: string) => void;
  openReport: (reference: string) => void;
}

const emptyDraft: Draft = {
  type: "",
  priority: "",
  airport: "",
  terminal: "",
  location: "",
  description: "",
  notes: "",
  photos: [],
  voices: [],
};

const storageKey = "soundwave-state";
const screenTimers = (
  screensData as unknown as { screens: Record<string, { timer?: unknown }> }
).screens;
let browserHistoryActive = false;
let applyingBrowserEntry = false;

type BrowserHistoryEntry = HistorySnapshot & {
  __soundwave?: true;
  __NA?: boolean;
  __PRIVATE_NEXTJS_INTERNALS_TREE?: unknown;
};

function readBrowserHistoryEntry(value: unknown): HistorySnapshot | null {
  if (!value || typeof value !== "object") return null;
  const entry = value as Record<string, unknown>;
  if (entry.__soundwave !== true || typeof entry.current !== "string") return null;
  if (
    !Array.isArray(entry.history) ||
    !entry.history.every((item): item is string => typeof item === "string")
  ) {
    return null;
  }
  if (entry.activeReport !== null && typeof entry.activeReport !== "string") return null;
  return {
    current: entry.current,
    history: [...entry.history],
    activeReport: entry.activeReport,
  };
}

function createBrowserHistoryEntry(snapshot: HistorySnapshot): BrowserHistoryEntry {
  const entry: BrowserHistoryEntry = {
    __soundwave: true,
    current: snapshot.current,
    history: [...snapshot.history],
    activeReport: snapshot.activeReport,
  };
  const currentState = window.history.state as Record<string, unknown> | null;
  if (currentState?.__NA) {
    entry.__NA = true;
    entry.__PRIVATE_NEXTJS_INTERNALS_TREE = currentState.__PRIVATE_NEXTJS_INTERNALS_TREE;
  }
  return entry;
}

function writeBrowserHistory(mode: "push" | "replace", snapshot: HistorySnapshot) {
  if (typeof window === "undefined" || !browserHistoryActive || applyingBrowserEntry) return;
  const entry = createBrowserHistoryEntry(snapshot);
  if (mode === "push") window.history.pushState(entry, "");
  else window.history.replaceState(entry, "");
}

function matchesHistory(
  entry: HistorySnapshot,
  state: Pick<AppState, "current" | "history" | "activeReport">,
) {
  return (
    entry.current === state.current &&
    entry.activeReport === state.activeReport &&
    entry.history.length === state.history.length &&
    entry.history.every((screen, index) => screen === state.history[index])
  );
}

export function startBrowserHistorySync() {
  if (typeof window === "undefined") return () => {};
  let state = useApp.getState();
  const existing = readBrowserHistoryEntry(window.history.state);
  const url = new URL(window.location.href);
  url.searchParams.delete("screen");
  const urlValue = `${url.pathname}${url.search}${url.hash}`;
  if (!existing || !matchesHistory(existing, state)) {
    const history = state.history.filter((id) => !screenTimers[id]?.timer);
    if (history.length !== state.history.length) {
      state.restoreHistory({ current: state.current, history, activeReport: state.activeReport });
      state = useApp.getState();
    }
    const stack = [...state.history, state.current];
    const first = createBrowserHistoryEntry({
      current: stack[0],
      history: [],
      activeReport: state.activeReport,
    });
    window.history.replaceState(first, "", urlValue);
    for (let index = 1; index < stack.length; index += 1) {
      const entry = createBrowserHistoryEntry({
        current: stack[index],
        history: stack.slice(0, index),
        activeReport: state.activeReport,
      });
      window.history.pushState(entry, "", urlValue);
    }
  } else if (url.searchParams.has("screen")) {
    window.history.replaceState(window.history.state, "", urlValue);
  }
  browserHistoryActive = true;
  const handlePopState = (event: PopStateEvent) => {
    const entry = readBrowserHistoryEntry(event.state);
    if (!entry) return;
    applyingBrowserEntry = true;
    try {
      useApp.getState().restoreHistory(entry);
    } finally {
      applyingBrowserEntry = false;
    }
  };
  window.addEventListener("popstate", handlePopState);
  return () => {
    window.removeEventListener("popstate", handlePopState);
    browserHistoryActive = false;
  };
}

function persist(
  state: Pick<AppState, "reports" | "alerts" | "activity" | "current" | "history" | "activeReport">,
) {
  try {
    localStorage.setItem(
      storageKey,
      JSON.stringify({
        reports: state.reports,
        alerts: state.alerts,
        activity: state.activity,
        current: state.current,
        history: state.history,
        activeReport: state.activeReport,
      }),
    );
  } catch {
  }
}

function timeStamp() {
  return new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

function nextReference(reports: ReportRecord[]) {
  const highest = reports.reduce((max, report) => {
    const value = Number(report.reference.replace(/\D/g, ""));
    return Number.isFinite(value) && value > max ? value : max;
  }, 1056);
  return `SW-${highest + 1}`;
}

export const useApp = create<AppState>((set, get) => ({
  current: "1:1297",
  history: [],
  reports: seedReports,
  alerts: seedAlerts,
  activity: seedActivity,
  draft: emptyDraft,
  activeAlertId: null,
  activeReport: null,
  go: (id, options) => {
    const state = get();
    if (state.current === id) return;
    const replace = options?.replace === true;
    const next = {
      current: id,
      history: replace ? [...state.history] : [...state.history, state.current],
    };
    set(next);
    persist({ ...state, ...next });
    writeBrowserHistory(replace ? "replace" : "push", {
      current: id,
      history: next.history,
      activeReport: state.activeReport,
    });
  },
  back: () => {
    const state = get();
    if (!state.history.length) return;
    if (browserHistoryActive) {
      window.history.back();
      return;
    }
    const previous = state.history[state.history.length - 1];
    const next = { current: previous, history: state.history.slice(0, -1) };
    set(next);
    persist({ ...state, ...next });
  },
  signOut: () => {
    const state = get();
    const next = { current: "1:1337", history: [] };
    set(next);
    persist({ ...state, ...next });
    writeBrowserHistory("replace", {
      current: next.current,
      history: [],
      activeReport: state.activeReport,
    });
  },
  hydrate: () => {
    try {
      const stored = localStorage.getItem(storageKey);
      if (!stored) return;
      const parsed = JSON.parse(stored) as Partial<
        Pick<AppState, "reports" | "alerts" | "activity" | "current" | "history" | "activeReport">
      >;
      const seedsByReference = new Map(seedReports.map((report) => [report.reference, report]));
      const storedReports = parsed.reports?.length
        ? parsed.reports.map((report) => {
            const seed = seedsByReference.get(report.reference);
            const legacyVoices = report.voices?.length ? report.voices : report.voice ? [report.voice] : [];
            return {
              ...report,
              photos: report.photos?.length ? report.photos : (seed?.photos ?? []),
              voices: legacyVoices.length ? legacyVoices : (seed?.voices ?? []),
            };
          })
        : seedReports;
      const session: Partial<Pick<AppState, "current" | "history" | "activeReport">> = {};
      if (typeof parsed.current === "string" && parsed.current) session.current = parsed.current;
      if (Array.isArray(parsed.history)) {
        session.history = parsed.history.filter((item): item is string => typeof item === "string");
      }
      if (typeof parsed.activeReport === "string" || parsed.activeReport === null) {
        session.activeReport = parsed.activeReport;
      }
      set({
        reports: storedReports,
        alerts: parsed.alerts?.length ? parsed.alerts : seedAlerts,
        activity: parsed.activity?.length ? parsed.activity : seedActivity,
        ...session,
      });
    } catch {
    }
  },
  restoreHistory: (entry) => {
    const state = get();
    if (matchesHistory(entry, state)) return;
    const next = {
      current: entry.current,
      history: [...entry.history],
      activeReport: entry.activeReport,
    };
    set(next);
    persist({ ...state, ...next });
  },
  setDraft: (values) => set((state) => ({ draft: { ...state.draft, ...values } })),
  addPhotos: (photos) =>
    set((state) => ({ draft: { ...state.draft, photos: [...state.draft.photos, ...photos].slice(0, 15) } })),
  removePhoto: (index) =>
    set((state) => ({
      draft: { ...state.draft, photos: state.draft.photos.filter((_, position) => position !== index) },
    })),
  addVoice: (voice) =>
    set((state) =>
      state.draft.voices.length >= 15
        ? state
        : { draft: { ...state.draft, voices: [...state.draft.voices, voice] } },
    ),
  removeVoice: (index) =>
    set((state) => ({
      draft: { ...state.draft, voices: state.draft.voices.filter((_, position) => position !== index) },
    })),
  submitReport: () => {
    const state = get();
    const reference = nextReference(state.reports);
    const report: ReportRecord = {
      reference,
      type: state.draft.type || "Unusual Illness Observation",
      priority: (state.draft.priority || "Medium") as Priority,
      location: [state.draft.airport, state.draft.terminal, state.draft.location]
        .filter(Boolean)
        .join(" · "),
      date: `Today · ${timeStamp()}`,
      submittedAt: Date.now(),
      description: state.draft.description || state.draft.notes || "Field report submitted for review.",
      status: "Under Review",
      photos: state.draft.photos,
      voices: state.draft.voices,
    };
    const activity: ActivityRecord = {
      id: `act-${Date.now()}`,
      message: `Your field report ${reference} was submitted and is awaiting review.`,
      time: "Just now",
      icon: "/assets/fill-3af5c5588b1e1228564e869a00c93a7d3114202f.png",
    };
    const next = {
      reports: [report, ...state.reports],
      activity: [activity, ...state.activity].slice(0, 12),
    };
    set({ ...next, activeReport: reference, draft: emptyDraft });
    persist({ ...state, ...next });
    return reference;
  },
  verifyAlert: (id) => {
    const state = get();
    const target = id ?? state.activeAlertId ?? state.alerts.find((alert) => alert.status === "Pending")?.id ?? null;
    if (!target) return;
    const alerts = state.alerts.map((alert) =>
      alert.id === target ? { ...alert, status: "Verified" as const } : alert,
    );
    const activity: ActivityRecord = {
      id: `act-${Date.now()}`,
      message: `Verification for ${target} submitted. The alert is now marked verified.`,
      time: "Just now",
      icon: "/assets/fill-782b30abde3e580340808df2ad73a1df1d8acce8.png",
    };
    const next = { alerts, activity: [activity, ...state.activity].slice(0, 12) };
    set(next);
    persist({ ...state, ...next });
  },
  openAlert: (id) => set({ activeAlertId: id }),
  openReport: (reference) => {
    const state = get();
    const next = { activeReport: reference };
    set(next);
    persist({ ...state, ...next });
  },
}));

"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import screens from "@/data/screens.json";
import { startBrowserHistorySync, useApp } from "@/lib/store";
import { ScreenView } from "./ScreenView";

const DESIGN_WIDTH = 375;
const DESIGN_HEIGHT = 812;
const STATUS_BAR_FALLBACK = 24;
const MAX_INSET = 64;
const EASE_OUT = [0, 0, 0.58, 1] as const;

type ScreenMeta = {
  background?: string;
  nodes?: { kind: string; y: number; w: number; h: number; background?: string }[];
};

const SCREEN_DATA = screens as unknown as { screens: Record<string, ScreenMeta> };

function readSafeAreaInsets() {
  const probe = document.createElement("div");
  probe.setAttribute("aria-hidden", "true");
  probe.style.cssText =
    "position:fixed;left:-1px;top:-1px;visibility:hidden;pointer-events:none;padding-top:env(safe-area-inset-top, 0px);padding-bottom:env(safe-area-inset-bottom, 0px);";
  document.body.appendChild(probe);
  const style = window.getComputedStyle(probe);
  const top = Number.parseFloat(style.paddingTop) || 0;
  const bottom = Number.parseFloat(style.paddingBottom) || 0;
  probe.remove();
  return { top, bottom };
}

function isFullscreenDisplay() {
  return window.matchMedia("(display-mode: fullscreen)").matches;
}

function isStandaloneDisplay() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: minimal-ui)").matches ||
    window.matchMedia("(display-mode: fullscreen)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function toHexColor(value: string) {
  const match = /^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/.exec(value.trim());
  if (!match) return value;
  return `#${match
    .slice(1)
    .map((part) => Number(part).toString(16).padStart(2, "0"))
    .join("")}`;
}

function resolveInsets(visibleHeight: number, scale: number) {
  const env = readSafeAreaInsets();
  const envTop = env.top / scale;
  const fullscreen = isFullscreenDisplay();
  const standalone = isStandaloneDisplay();

  if (!standalone || fullscreen) {
    return {
      top: Math.min(Math.max(STATUS_BAR_FALLBACK - envTop, 0), MAX_INSET),
      bottom: 0,
    };
  }

  const overflow = Math.max(0, DESIGN_HEIGHT - visibleHeight);
  if (overflow < 4) return { top: 0, bottom: 0 };

  let top = envTop;
  let bottom = env.bottom / scale;
  if (top + bottom > overflow + 2) {
    top = 0;
    bottom = 0;
  }

  const missing = Math.max(0, overflow - top - bottom);
  if (missing > 0) {
    if (top === 0) {
      top = Math.min(STATUS_BAR_FALLBACK, missing);
      bottom += missing - top;
    } else {
      bottom += missing;
    }
  }

  return {
    top: Math.min(Math.max(top, 0), MAX_INSET),
    bottom: Math.min(Math.max(bottom, 0), MAX_INSET),
  };
}

export function AppShell() {
  const current = useApp((state) => state.current);
  const [layout, setLayout] = useState({
    scale: 1,
    height: DESIGN_HEIGHT,
    topInset: 0,
    bottomInset: 0,
  });
  const lockedHeightRef = useRef({ width: 0, height: 0 });
  const currentScreen = SCREEN_DATA.screens[current];
  const screenBackground = currentScreen?.background ?? "#f9fafb";
  const hasGreenHeader =
    currentScreen?.nodes?.some(
      (node) =>
        node.kind === "box" &&
        node.y <= 1 &&
        node.w >= 370 &&
        node.h >= 100 &&
        node.background === "rgb(2, 103, 45)",
    ) ?? false;
  const themeColor = hasGreenHeader ? "#02672d" : screenBackground;

  useEffect(() => {
    const resize = () => {
      const width = document.documentElement.clientWidth || window.innerWidth;
      const height = Math.max(
        window.innerHeight || 0,
        window.visualViewport?.height ?? 0,
        document.documentElement.clientHeight || 0,
      );
      const isPhone = width <= 640;
      const scale = isPhone
        ? Math.min(width / DESIGN_WIDTH, 2)
        : Math.min(width / DESIGN_WIDTH, height / DESIGN_HEIGHT, 2);
      let visibleHeight = isPhone ? height / scale : DESIGN_HEIGHT;
      if (isPhone && isFullscreenDisplay()) {
        const locked = lockedHeightRef.current;
        if (locked.width !== width) {
          locked.width = width;
          locked.height = visibleHeight;
        } else if (visibleHeight > locked.height) {
          locked.height = visibleHeight;
        }
        visibleHeight = Math.max(DESIGN_HEIGHT, locked.height);
      }
      const insets = isPhone ? resolveInsets(visibleHeight, scale) : { top: 0, bottom: 0 };
      setLayout((previous) => {
        if (
          Math.abs(previous.scale - scale) < 0.0001 &&
          Math.abs(previous.height - visibleHeight) < 0.01 &&
          Math.abs(previous.topInset - insets.top) < 0.01 &&
          Math.abs(previous.bottomInset - insets.bottom) < 0.01
        ) {
          return previous;
        }
        return {
          scale,
          height: visibleHeight,
          topInset: insets.top,
          bottomInset: insets.bottom,
        };
      });
    };
    resize();
    window.addEventListener("resize", resize);
    window.addEventListener("orientationchange", resize);
    window.visualViewport?.addEventListener("resize", resize);
    return () => {
      window.removeEventListener("resize", resize);
      window.removeEventListener("orientationchange", resize);
      window.visualViewport?.removeEventListener("resize", resize);
    };
  }, []);

  useEffect(() => {
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (!meta) return;
    meta.content = isStandaloneDisplay() ? toHexColor(themeColor) : "#f9fafb";
  }, [themeColor]);

  useEffect(() => {
    if (isStandaloneDisplay() || !window.matchMedia("(pointer: coarse)").matches) return;
    if (window.innerWidth > 768 || !document.fullscreenEnabled) return;
    const requestFullscreen = () => {
      document.documentElement.requestFullscreen?.({ navigationUI: "hide" }).catch(() => {});
    };
    window.addEventListener("pointerup", requestFullscreen, { once: true, capture: true });
    return () => window.removeEventListener("pointerup", requestFullscreen, { capture: true });
  }, []);

  useEffect(() => {
    useApp.getState().hydrate();
    const requested = new URLSearchParams(window.location.search).get("screen");
    const available = screens as unknown as { screens: Record<string, unknown> };
    if (requested && requested in available.screens) {
      useApp.getState().go(requested);
    }
    return startBrowserHistorySync();
  }, []);

  return (
    <main className="stage" style={{ background: screenBackground }}>
      <div
        className="device"
        style={{
          height: layout.height,
          translate: "-50% 0",
          scale: layout.scale,
          background: screenBackground,
        }}
      >
        <AnimatePresence mode="sync" initial={false}>
          <motion.div
            key={current}
            className="layer"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3, ease: EASE_OUT }}
          >
            <ScreenView
              id={current}
              visibleHeight={layout.height}
              topInset={layout.topInset}
              bottomInset={layout.bottomInset}
            />
          </motion.div>
        </AnimatePresence>
      </div>
    </main>
  );
}

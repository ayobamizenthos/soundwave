"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useApp } from "@/lib/store";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

type InstallMode = "native" | "ios-safari" | "ios-other";

const DISMISS_KEY = "soundwave-install-dismissed-at";
const SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;
const WELCOME_SCREENS = new Set([
  "1:1192",
  "1:1297",
  "1:1315",
  "1:1337",
  "1:1361",
  "1:1385",
  "1:1410",
]);

function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function isIos() {
  const ua = navigator.userAgent;
  return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

function iosMode(): InstallMode {
  const ua = navigator.userAgent;
  return /CriOS|FxiOS|EdgiOS|OPiOS|FBAN|FBAV|Instagram|LinkedInApp/.test(ua) ? "ios-other" : "ios-safari";
}

function recentlyDismissed() {
  try {
    const dismissedAt = Number(localStorage.getItem(DISMISS_KEY));
    return Number.isFinite(dismissedAt) && dismissedAt > 0 && Date.now() - dismissedAt < SNOOZE_MS;
  } catch {
    return false;
  }
}

function snooze() {
  try {
    localStorage.setItem(DISMISS_KEY, String(Date.now()));
  } catch {
  }
}

export function InstallPrompt() {
  const current = useApp((state) => state.current);
  const [mode, setMode] = useState<InstallMode>("native");
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [armed, setArmed] = useState(false);
  const [visible, setVisible] = useState(false);
  const actionRef = useRef<HTMLButtonElement>(null);

  const eligible = !WELCOME_SCREENS.has(current);

  const close = useCallback(() => {
    snooze();
    setArmed(false);
    setVisible(false);
  }, []);

  useEffect(() => {
    if (isStandalone() || recentlyDismissed()) return;

    if (isIos()) {
      setMode(iosMode());
      setArmed(true);
    }

    const onPrompt = (promptEvent: Event) => {
      promptEvent.preventDefault();
      setInstallEvent(promptEvent as BeforeInstallPromptEvent);
      setArmed(true);
    };
    const onInstalled = () => {
      snooze();
      setVisible(false);
      setArmed(false);
    };

    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  useEffect(() => {
    if (!armed || !eligible || visible) return;
    const timer = window.setTimeout(() => setVisible(true), 2400);
    return () => window.clearTimeout(timer);
  }, [armed, eligible, visible]);

  useEffect(() => {
    if (!visible) return;
    actionRef.current?.focus();
    const onKey = (keyEvent: KeyboardEvent) => {
      if (keyEvent.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [visible, close]);

  const install = useCallback(async () => {
    if (!installEvent) return;
    try {
      await installEvent.prompt();
      await installEvent.userChoice;
      snooze();
    } catch {
    } finally {
      setArmed(false);
      setVisible(false);
      setInstallEvent(null);
    }
  }, [installEvent]);

  if (!visible) return null;

  return (
    <div className="install-overlay" role="dialog" aria-modal="true" aria-labelledby="install-title">
      <button className="install-scrim" aria-label="Close install prompt" onClick={close} />
      <div className="install-sheet">
        <button className="install-close" aria-label="Close install prompt" onClick={close}>
          ×
        </button>
        <img className="install-icon" src="/icons/icon-192.png" alt="" width={56} height={56} />
        <h2 id="install-title">Install Sound Wave</h2>
        {mode === "native" ? (
          <>
            <p>Keep your alerts one tap away. Sound Wave installs full-screen and works offline.</p>
            <button ref={actionRef} className="install-action" type="button" onClick={install}>
              Install app
            </button>
          </>
        ) : (
          <>
            <p>iPhone installs from Safari&apos;s Share menu:</p>
            <ol className="install-steps">
              <li>
                <span className="install-step-number">1</span>
                <span className="install-step-copy">Tap the Share icon in Safari&apos;s toolbar.</span>
              </li>
              <li>
                <span className="install-step-number">2</span>
                <span className="install-step-copy">
                  Choose <strong>Add to Home Screen</strong>.
                </span>
              </li>
              <li>
                <span className="install-step-number">3</span>
                <span className="install-step-copy">
                  Tap <strong>Add</strong>; Sound Wave opens full-screen.
                </span>
              </li>
            </ol>
            {mode === "ios-other" ? (
              <p className="install-note">You&apos;re in another iOS browser. Open this page in Safari to install it.</p>
            ) : null}
            <button ref={actionRef} className="install-action" type="button" onClick={close}>
              Got it
            </button>
          </>
        )}
      </div>
    </div>
  );
}

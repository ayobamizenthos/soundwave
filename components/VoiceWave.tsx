"use client";

import { useRef } from "react";

export function VoiceWave({
  heights,
  progress,
  onSeek,
  label = "Voice note progress",
}: {
  heights: readonly number[];
  progress: number;
  onSeek?: (ratio: number) => void;
  label?: string;
}) {
  const dragging = useRef(false);
  const filled = Math.round(Math.max(0, Math.min(1, progress)) * heights.length);

  const ratioAt = (clientX: number, element: HTMLElement) => {
    const rect = element.getBoundingClientRect();
    if (!rect.width) return 0;
    return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
  };

  return (
    <div
      className="live-voice-wave"
      role={onSeek ? "slider" : undefined}
      aria-label={onSeek ? label : undefined}
      aria-valuemin={onSeek ? 0 : undefined}
      aria-valuemax={onSeek ? 100 : undefined}
      aria-valuenow={onSeek ? Math.round(progress * 100) : undefined}
      tabIndex={onSeek ? 0 : undefined}
      onPointerDown={
        onSeek
          ? (event) => {
              event.preventDefault();
              dragging.current = true;
              event.currentTarget.setPointerCapture(event.pointerId);
              onSeek(ratioAt(event.clientX, event.currentTarget));
            }
          : undefined
      }
      onPointerMove={
        onSeek
          ? (event) => {
              if (!dragging.current) return;
              onSeek(ratioAt(event.clientX, event.currentTarget));
            }
          : undefined
      }
      onPointerUp={
        onSeek
          ? (event) => {
              dragging.current = false;
              if (event.currentTarget.hasPointerCapture(event.pointerId)) {
                event.currentTarget.releasePointerCapture(event.pointerId);
              }
            }
          : undefined
      }
      onPointerCancel={
        onSeek
          ? () => {
              dragging.current = false;
            }
          : undefined
      }
      onKeyDown={
        onSeek
          ? (event) => {
              const step = event.key === "ArrowRight" ? 0.05 : event.key === "ArrowLeft" ? -0.05 : 0;
              const jump = event.key === "Home" ? -1 : event.key === "End" ? 1 : 0;
              if (!step && !jump) return;
              event.preventDefault();
              const next = jump ? (jump > 0 ? 1 : 0) : progress + step;
              onSeek(Math.max(0, Math.min(1, next)));
            }
          : undefined
      }
    >
      {heights.map((height, bar) => (
        <span key={bar} className={bar < filled ? "filled" : undefined} style={{ height }} />
      ))}
    </div>
  );
}

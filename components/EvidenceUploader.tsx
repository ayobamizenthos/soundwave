"use client";

import { useEffect, useRef, useState } from "react";
import { useApp } from "@/lib/store";
import { VoiceWave } from "./VoiceWave";

const waveform = [4, 10, 6, 16, 8, 14, 6, 18, 10, 7, 15, 9, 5, 12, 7, 16, 9, 5, 11, 7, 14, 6, 10, 5, 8, 13, 6, 9];

function secondsLabel(value: number) {
  const minutes = Math.floor(value / 60);
  const seconds = Math.floor(value % 60);
  return `${minutes.toString().padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`;
}

async function compressPhoto(file: File) {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const element = new Image();
    element.onload = () => resolve(element);
    element.onerror = reject;
    element.src = dataUrl;
  });
  const max = 1400;
  const ratio = Math.min(1, max / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * ratio);
  canvas.height = Math.round(image.height * ratio);
  const context = canvas.getContext("2d");
  if (!context) return dataUrl;
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.78);
}

export function EvidenceUploader({
  listTop,
  listBottom,
  maxPhotos,
}: {
  listTop: number;
  listBottom: number;
  maxPhotos: number;
}) {
  const photos = useApp((state) => state.draft.photos);
  const voices = useApp((state) => state.draft.voices);
  const addPhotos = useApp((state) => state.addPhotos);
  const removePhoto = useApp((state) => state.removePhoto);
  const addVoice = useApp((state) => state.addVoice);
  const removeVoice = useApp((state) => state.removeVoice);
  const [sheet, setSheet] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recorded, setRecorded] = useState(0);
  const [notice, setNotice] = useState("");
  const [playingIndex, setPlayingIndex] = useState<number | null>(null);
  const [progress, setProgress] = useState(0);
  const [progressIndex, setProgressIndex] = useState<number | null>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const ticker = useRef<number | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const startedAt = useRef(0);

  const voiceY = 12;
  const photosY = voiceY + voices.length * 60;
  const mediaHeight = photosY + Math.ceil(photos.length / 2) * 138 + 12;

  const closeMenus = () => {
    setSheet(false);
    setNotice("");
  };

  useEffect(
    () => () => {
      if (ticker.current) window.clearInterval(ticker.current);
      recorder.current?.stream.getTracks().forEach((track) => track.stop());
      audio.current?.pause();
      audio.current = null;
    },
    [],
  );

  useEffect(() => {
    if (playingIndex === null) return;
    let frame = 0;
    const tick = () => {
      const clip = audio.current;
      if (clip) {
        const total = Number.isFinite(clip.duration) && clip.duration > 0 ? clip.duration : voices[playingIndex]?.duration ?? 0;
        setProgress(total > 0 ? Math.min(1, clip.currentTime / total) : 0);
      }
      frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [playingIndex, voices]);

  const pick = async (files: FileList | null) => {
    if (!files?.length) return;
    const room = maxPhotos - photos.length;
    const chosen = Array.from(files).slice(0, room);
    const encoded = await Promise.all(chosen.map(compressPhoto));
    addPhotos(encoded);
    setSheet(false);
    if (files.length > room) setNotice(`Up to ${maxPhotos} photos can be attached.`);
  };

  const startRecording = async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setNotice("Voice recording is not available on this device.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "";
      const media = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      chunks.current = [];
      media.ondataavailable = (event) => {
        if (event.data.size) chunks.current.push(event.data);
      };
      media.onstop = () => {
        const blob = new Blob(chunks.current, { type: media.mimeType || "audio/webm" });
        const duration = Math.max(1, Math.round((Date.now() - startedAt.current) / 1000));
        const reader = new FileReader();
        reader.onload = () => addVoice({ url: String(reader.result), duration });
        reader.onerror = () => addVoice({ url: URL.createObjectURL(blob), duration });
        reader.readAsDataURL(blob);
        audio.current?.pause();
        audio.current = null;
        setPlayingIndex(null);
        setProgress(0);
        setProgressIndex(null);
        stream.getTracks().forEach((track) => track.stop());
        setRecording(false);
      };
      startedAt.current = Date.now();
      media.start();
      recorder.current = media;
      setRecording(true);
      setRecorded(0);
      ticker.current = window.setInterval(() => {
        setRecorded(Math.floor((Date.now() - startedAt.current) / 1000));
      }, 250);
    } catch {
      setNotice("Microphone access was blocked. Allow it and try again.");
    }
  };

  const stopRecording = () => {
    if (ticker.current) window.clearInterval(ticker.current);
    ticker.current = null;
    recorder.current?.stop();
    recorder.current = null;
  };

  const cancelRecording = () => {
    if (ticker.current) window.clearInterval(ticker.current);
    ticker.current = null;
    if (recorder.current) {
      recorder.current.onstop = null;
      recorder.current.stop();
      recorder.current.stream.getTracks().forEach((track) => track.stop());
      recorder.current = null;
    }
    setRecording(false);
    setRecorded(0);
  };

  const stopPlayback = () => {
    audio.current?.pause();
    audio.current = null;
    setPlayingIndex(null);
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

  const startAudio = (index: number, startRatio = 0) => {
    audio.current?.pause();
    audio.current = null;
    const voice = voices[index];
    const clip = new Audio(voice.url);
    audio.current = clip;
    setPlayingIndex(index);
    setProgressIndex(index);
    setProgress(startRatio);

    const begin = () => {
      if (audio.current !== clip) return;
      const total = durationOf(clip, voice.duration);
      if (startRatio > 0) placeAt(clip, total, startRatio);
      void clip.play().catch(() => {
        if (audio.current !== clip) return;
        audio.current = null;
        setPlayingIndex(null);
        setProgress(0);
        setProgressIndex(null);
      });
    };

    clip.onloadedmetadata = begin;
    clip.onended = () => {
      if (audio.current !== clip) return;
      audio.current = null;
      setPlayingIndex(null);
      setProgress(1);
      setProgressIndex(index);
    };
    clip.onerror = () => {
      if (audio.current !== clip) return;
      audio.current = null;
      setPlayingIndex(null);
      setProgress(0);
      setProgressIndex(null);
    };
    clip.preload = "auto";
    if (clip.readyState >= 1) begin();
  };

  const togglePlay = (index: number) => {
    if (playingIndex === index) {
      audio.current?.pause();
      setPlayingIndex(null);
      return;
    }
    if (progressIndex === index && audio.current && !audio.current.ended) {
      const clip = audio.current;
      setPlayingIndex(index);
      void clip.play().catch(() => {
        if (audio.current !== clip) return;
        setPlayingIndex(null);
      });
      return;
    }
    startAudio(index, 0);
  };

  const seekVoice = (index: number, ratio: number) => {
    if (progressIndex === index && audio.current) {
      const clip = audio.current;
      const total = durationOf(clip, voices[index].duration);
      if (placeAt(clip, total, ratio)) setProgress(ratio);
      return;
    }
    startAudio(index, ratio);
  };

  const removeVoiceClip = (index: number) => {
    stopPlayback();
    removeVoice(index);
  };

  return (
    <>
      <div className="evidence-media" style={{ top: listTop, bottom: listBottom }}>
        <div className="evidence-media-inner" style={{ height: mediaHeight }}>
          {voices.map((clip, index) => (
            <div className="live-voice" key={`${clip.url}-${index}`} style={{ top: voiceY + index * 60 }}>
              <button
                type="button"
                className="live-voice-play"
                onClick={() => togglePlay(index)}
                aria-label={playingIndex === index ? "Pause voice note" : "Play voice note"}
              >
                {playingIndex === index ? (
                  <span className="glyph-pause" aria-hidden="true" />
                ) : (
                  <svg width="11" height="12" viewBox="0 0 11 12" aria-hidden="true">
                    <path d="M1 1.2a.8.8 0 0 1 1.2-.7l8 4.8a.8.8 0 0 1 0 1.4l-8 4.8A.8.8 0 0 1 1 10.8V1.2Z" fill="#02672D" />
                  </svg>
                )}
              </button>
              <span className="live-voice-time">{secondsLabel(clip.duration)}</span>
              <VoiceWave
                heights={waveform}
                progress={progressIndex === index ? progress : 0}
                onSeek={(ratio) => seekVoice(index, ratio)}
                label={`Seek voice note ${index + 1}`}
              />
              <button
                type="button"
                className="live-remove"
                aria-label="Remove voice note"
                onClick={() => removeVoiceClip(index)}
              >
                <span className="glyph-close" aria-hidden="true" />
              </button>
            </div>
          ))}
          {photos.length ? (
            <div className="live-photo-grid" style={{ top: photosY }}>
              {photos.map((photo, index) => (
                <div className="live-photo" key={`${photo.slice(-24)}-${index}`}>
                  <img src={photo} alt={`Attachment ${index + 1}`} />
                  <button
                    type="button"
                    className="live-remove live-photo-remove"
                    aria-label={`Remove photo ${index + 1}`}
                    onClick={() => removePhoto(index)}
                  >
                    <span className="glyph-close" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      </div>
      <div className="evidence-footer">
        {recording ? (
          <div className="live-voice live-recording" style={{ top: 0 }}>
            <span className="live-record-dot" />
            <span className="live-voice-time">Recording {secondsLabel(recorded)}</span>
            <div className="live-voice-wave" aria-hidden="true">
              {waveform.map((height, index) => (
                <span key={index} style={{ height: Math.max(4, (height * (1 + (index % 3) * 0.2)) % 18) }} />
              ))}
            </div>
            <button type="button" className="live-record-stop" onClick={stopRecording} aria-label="Stop recording" />
            <button type="button" className="live-record-cancel" onClick={cancelRecording} aria-label="Cancel recording">
              <span className="glyph-close" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <div className="live-evidence-actions" style={{ top: 0 }}>
            <div className="live-evidence-action">
              <button
                type="button"
                className="live-evidence-circle"
                disabled={photos.length >= maxPhotos}
                onClick={() => setSheet(true)}
                aria-label="Add photo"
              >
                <span className="evidence-icon evidence-icon-camera" aria-hidden="true">
                  <img src="/assets/vec-1-1532.svg" alt="" />
                  <img src="/assets/vec-1-1533.svg" alt="" />
                </span>
              </button>
              <span>{photos.length >= maxPhotos ? "Photo limit" : "Add Photo"}</span>
            </div>
            <div className="live-evidence-action">
              <button
                type="button"
                className="live-evidence-circle"
                disabled={voices.length >= 15}
                onClick={startRecording}
                aria-label="Record voice note"
              >
                <span className="evidence-icon evidence-icon-mic" aria-hidden="true">
                  <img className="mic-body" src="/assets/vec-1-1538.svg" alt="" />
                  <img className="mic-cradle" src="/assets/vec-1-1539.svg" alt="" />
                  <img className="mic-stem" src="/assets/vec-1-1540.svg" alt="" />
                  <img className="mic-base" src="/assets/vec-1-1541.svg" alt="" />
                </span>
              </button>
              <span>{voices.length >= 15 ? "Voice limit" : voices.length ? "Add voice note" : "Voice note"}</span>
            </div>
          </div>
        )}
        {notice ? (
          <div className="live-notice" style={{ top: 94 }}>
            {notice}
          </div>
        ) : null}
      </div>
      <input
        ref={gallery}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(event) => {
          void pick(event.target.files);
          event.target.value = "";
        }}
      />
      <input
        ref={camera}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        onChange={(event) => {
          void pick(event.target.files);
          event.target.value = "";
        }}
      />
      {sheet ? (
        <>
          <button type="button" className="live-sheet-dismiss" aria-label="Close photo options" onClick={closeMenus} />
          <div className="live-sheet">
            <p>Add photo</p>
            <button
              type="button"
              onClick={() => {
                setSheet(false);
                camera.current?.click();
              }}
            >
              Take Photo
            </button>
            <button
              type="button"
              onClick={() => {
                setSheet(false);
                gallery.current?.click();
              }}
            >
              Choose from Library
            </button>
            <button type="button" className="live-sheet-cancel" onClick={closeMenus}>
              Cancel
            </button>
          </div>
        </>
      ) : null}
    </>
  );
}

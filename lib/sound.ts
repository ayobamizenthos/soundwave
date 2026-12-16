"use client";

let context: AudioContext | null = null;

function audioContext() {
  if (!context) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    context = new Ctor();
  }
  return context;
}

export function primeAudio() {
  const ctx = audioContext();
  if (ctx?.state === "suspended") void ctx.resume();
}

function bell(
  ctx: AudioContext,
  target: AudioNode,
  frequency: number,
  at: number,
  length: number,
  level: number,
  pan: number,
) {
  const carrier = ctx.createOscillator();
  carrier.type = "sine";
  carrier.frequency.setValueAtTime(frequency, at);

  const modulator = ctx.createOscillator();
  modulator.type = "sine";
  modulator.frequency.setValueAtTime(frequency * 2.01, at);

  const index = ctx.createGain();
  index.gain.setValueAtTime(frequency * 2.4, at);
  index.gain.exponentialRampToValueAtTime(frequency * 0.18, at + length * 0.5);

  modulator.connect(index);
  index.connect(carrier.frequency);

  const body = ctx.createGain();
  body.gain.setValueAtTime(0.0001, at);
  body.gain.exponentialRampToValueAtTime(level, at + 0.012);
  body.gain.exponentialRampToValueAtTime(level * 0.22, at + length * 0.28);
  body.gain.exponentialRampToValueAtTime(0.0001, at + length);

  const panner = ctx.createStereoPanner();
  panner.pan.setValueAtTime(pan, at);

  carrier.connect(body);
  body.connect(panner);
  panner.connect(target);

  carrier.start(at);
  modulator.start(at);
  carrier.stop(at + length + 0.05);
  modulator.stop(at + length + 0.05);
}

export function playSuccessChime() {
  const ctx = audioContext();
  if (!ctx) return;
  if (ctx.state === "suspended") void ctx.resume();

  const start = ctx.currentTime + 0.04;

  const master = ctx.createGain();
  master.gain.setValueAtTime(0.92, start);

  const punch = ctx.createDynamicsCompressor();
  punch.threshold.setValueAtTime(-14, start);
  punch.knee.setValueAtTime(8, start);
  punch.ratio.setValueAtTime(9, start);
  punch.attack.setValueAtTime(0.003, start);
  punch.release.setValueAtTime(0.24, start);

  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.setValueAtTime(-1.5, start);
  limiter.knee.setValueAtTime(0, start);
  limiter.ratio.setValueAtTime(20, start);
  limiter.attack.setValueAtTime(0.001, start);
  limiter.release.setValueAtTime(0.1, start);

  master.connect(punch);
  punch.connect(limiter);
  limiter.connect(ctx.destination);

  const impact = ctx.createOscillator();
  impact.type = "sine";
  impact.frequency.setValueAtTime(130, start);
  impact.frequency.exponentialRampToValueAtTime(52, start + 0.26);
  const impactGain = ctx.createGain();
  impactGain.gain.setValueAtTime(0.0001, start);
  impactGain.gain.exponentialRampToValueAtTime(0.85, start + 0.015);
  impactGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.4);
  impact.connect(impactGain);
  impactGain.connect(master);
  impact.start(start);
  impact.stop(start + 0.45);

  const arpeggio = [
    { frequency: 392, at: 0, length: 1.7, level: 0.55, pan: -0.22 },
    { frequency: 523.25, at: 0.08, length: 1.6, level: 0.62, pan: 0.16 },
    { frequency: 659.25, at: 0.16, length: 1.5, level: 0.58, pan: -0.12 },
    { frequency: 783.99, at: 0.24, length: 1.4, level: 0.52, pan: 0.2 },
    { frequency: 1046.5, at: 0.32, length: 1.5, level: 0.46, pan: 0 },
  ];

  for (const note of arpeggio) {
    bell(ctx, master, note.frequency, start + note.at, note.length, note.level, note.pan);
    bell(ctx, master, note.frequency * 2, start + note.at, note.length * 0.55, note.level * 0.16, -note.pan);
  }

  const sparkle = ctx.createOscillator();
  sparkle.type = "sine";
  sparkle.frequency.setValueAtTime(2637.02, start + 0.44);
  sparkle.frequency.exponentialRampToValueAtTime(3135.96, start + 0.9);
  const sparkleGain = ctx.createGain();
  sparkleGain.gain.setValueAtTime(0.0001, start + 0.44);
  sparkleGain.gain.exponentialRampToValueAtTime(0.16, start + 0.48);
  sparkleGain.gain.exponentialRampToValueAtTime(0.0001, start + 1.6);
  sparkle.connect(sparkleGain);
  sparkleGain.connect(master);
  sparkle.start(start + 0.44);
  sparkle.stop(start + 1.65);
}

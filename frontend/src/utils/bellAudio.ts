/* Digital Bell audio: file playback + synthesized default tones + autoplay-safe unlock. */

let ctx: AudioContext | null = null;
let unlocked = false;
let currentEl: HTMLAudioElement | null = null;
let currentNodes: { osc: OscillatorNode; gain: GainNode }[] = [];

export function isBellAudioUnlocked() {
  return unlocked;
}

export function unlockBellAudio(): AudioContext | null {
  try {
    if (!ctx) {
      const AC = window.AudioContext || (window as any).webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') void ctx.resume();
    // play 1ms silent buffer to fully unlock on iOS
    const buf = ctx.createBuffer(1, 1, 22050);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    src.start(0);
    unlocked = true;
    return ctx;
  } catch {
    return null;
  }
}

export function stopBellAudio() {
  try {
    currentEl?.pause();
  } catch { /* noop */ }
  currentEl = null;
  try {
    const now = ctx ? ctx.currentTime : 0;
    currentNodes.forEach(({ osc, gain }) => {
      try { gain.gain.setTargetAtTime(0, now, 0.02); } catch { /* noop */ }
      try { osc.stop(now + 0.1); } catch { /* noop */ }
    });
  } catch { /* noop */ }
  currentNodes = [];
}

/** Synthesized bell tone (no mp3 needed). Pattern varies by bell type. */
function synthBell(kind: string, durationSec: number, volume: number) {
  if (!ctx) unlockBellAudio();
  if (!ctx) return;
  stopBellAudio();
  const vol = Math.max(0, Math.min(100, volume)) / 100;
  const t0 = ctx.currentTime + 0.02;
  // classic school-bell: metallic ~880/1320Hz square-ish; emergency: alternating siren
  const mkStrike = (at: number, freq: number, len: number) => {
    const osc = ctx!.createOscillator();
    const gain = ctx!.createGain();
    osc.type = freq > 1200 ? 'square' : 'triangle';
    osc.frequency.setValueAtTime(freq, at);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.5 * vol + 0.001, at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, at + len);
    osc.connect(gain).connect(ctx!.destination);
    osc.start(at);
    osc.stop(at + len + 0.05);
    currentNodes.push({ osc, gain });
  };
  if (kind === 'EMERGENCY') {
    const end = t0 + durationSec;
    let at = t0;
    let hi = true;
    while (at < end) {
      mkStrike(at, hi ? 660 : 520, 0.45);
      at += 0.5;
      hi = !hi;
    }
    return;
  }
  const freq = kind === 'BREAK' ? 740 : kind === 'START' || kind === 'END' ? 988 : 880;
  const strikeLen = kind === 'BREAK' ? 0.9 : 0.6;
  const gap = kind === 'BREAK' ? 1.0 : 0.75;
  let at = t0;
  const end = t0 + durationSec;
  while (at < end) {
    mkStrike(at, freq, strikeLen);
    mkStrike(at, freq * 1.5, strikeLen * 0.8);
    at += gap;
  }
}

export async function playBellSound(opts: {
  fileUrl?: string | null;
  bellType?: string;
  soundName?: string;
  durationSec?: number;
  volume?: number;
}): Promise<'file' | 'synth'> {
  const { fileUrl, bellType = 'PERIOD', durationSec = 5, volume = 80 } = opts;
  stopBellAudio();
  if (fileUrl) {
    try {
      const el = new Audio(fileUrl);
      currentEl = el;
      el.volume = Math.max(0, Math.min(100, volume)) / 100;
      el.preload = 'auto';
      await el.play();
      const ms = Math.max(1000, durationSec * 1000);
      window.setTimeout(() => {
        try {
          if (currentEl === el) {
            el.pause();
            currentEl = null;
          }
        } catch { /* noop */ }
      }, ms);
      el.onended = () => {
        if (currentEl === el) currentEl = null;
      };
      return 'file';
    } catch {
      // fall through to synth
    }
  }
  synthBell(bellType, durationSec, volume);
  return 'synth';
}

export function previewBell(kindOrName: string, volume = 80) {
  const upper = (kindOrName || '').toUpperCase();
  const kind = ['NORMAL', 'PERIOD', 'BREAK', 'START', 'END', 'EMERGENCY', 'EXAM', 'CUSTOM'].includes(upper)
    ? upper : 'PERIOD';
  unlockBellAudio();
  synthBell(kind, 3, volume);
}

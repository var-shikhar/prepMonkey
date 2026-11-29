'use client';

// Optional sound effects, off by default and remembered on the device. Tones are made with
// the Web Audio API, so there are no audio files to download.

import { useSyncExternalStore } from 'react';

const KEY = 'pm-sound';
const EVENT = 'pm-sound-change';

export type Cue = 'correct' | 'wrong' | 'combo' | 'complete';

const NOTES: Record<Cue, [freq: number, start: number, length: number][]> = {
  correct: [[660, 0, 0.12], [880, 0.1, 0.18]],
  wrong: [[300, 0, 0.16], [240, 0.12, 0.22]],
  combo: [[660, 0, 0.1], [880, 0.08, 0.1], [1175, 0.16, 0.22]],
  complete: [[523, 0, 0.14], [659, 0.12, 0.14], [784, 0.24, 0.14], [1047, 0.36, 0.34]],
};

let ctx: AudioContext | null = null;

export function soundOn(): boolean {
  try { return localStorage.getItem(KEY) === '1'; } catch { return false; }
}

export function setSoundOn(on: boolean) {
  try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* private mode: stay silent */ }
  window.dispatchEvent(new Event(EVENT));
  if (on) playCue('correct');
}

export function playCue(cue: Cue) {
  if (typeof window === 'undefined' || !soundOn()) return;
  try {
    ctx ??= new AudioContext();
    const now = ctx.currentTime;
    for (const [freq, start, length] of NOTES[cue]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = cue === 'wrong' ? 'triangle' : 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, now + start);
      gain.gain.exponentialRampToValueAtTime(0.12, now + start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + start + length);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + start);
      osc.stop(now + start + length + 0.02);
    }
  } catch { /* no audio available */ }
}

const subscribe = (fn: () => void) => {
  window.addEventListener(EVENT, fn);
  window.addEventListener('storage', fn);
  return () => { window.removeEventListener(EVENT, fn); window.removeEventListener('storage', fn); };
};

/** Whether sound effects are on; false during server rendering. */
export function useSoundOn() {
  return useSyncExternalStore(subscribe, soundOn, () => false);
}

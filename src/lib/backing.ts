import type { BackingTrackId } from './types';
import { beatsToSeconds, clamp, midiToFreq } from './music';

export interface BackingTrackInfo {
  id: BackingTrackId;
  name: string;
  blurb: string;
  lite: boolean;
}

export const BACKING_TRACKS: BackingTrackInfo[] = [
  { id: 'none', name: 'No backing', blurb: 'Vocals only', lite: true },
  { id: 'warm-pad', name: 'Warm Pad', blurb: 'Soft chords', lite: true },
  { id: 'night-pulse', name: 'Night Pulse', blurb: 'Bass and arpeggio', lite: false },
  { id: 'soft-keys', name: 'Soft Keys', blurb: 'Plucked keys', lite: false },
];

export const LITE_BACKING_TRACKS = BACKING_TRACKS.filter((track) => track.lite);
export const DEFAULT_BACKING_TRACK: BackingTrackId = 'warm-pad';
export const DEFAULT_BACKING_VOLUME = 30;

export function isBackingTrackId(value: unknown): value is BackingTrackId {
  return typeof value === 'string' && BACKING_TRACKS.some((track) => track.id === value);
}

export function getBackingTrack(id: string): BackingTrackInfo {
  return BACKING_TRACKS.find((track) => track.id === id) ?? BACKING_TRACKS[0];
}

interface Chord {
  root: number;
  notes: readonly number[];
}

// Four bars in C major: Cmaj7, Am7, Fmaj7, G7.
const CHORDS: readonly Chord[] = [
  { root: 48, notes: [60, 64, 67, 71] },
  { root: 45, notes: [57, 60, 64, 67] },
  { root: 41, notes: [53, 57, 60, 64] },
  { root: 43, notes: [55, 59, 62, 67] },
];

const TAU = Math.PI * 2;

function smooth(value: number): number {
  const x = clamp(value, 0, 1);
  return x * x * (3 - 2 * x);
}

interface ToneOptions {
  startSec: number;
  durSec: number;
  freq: number;
  gain: number;
  pan: number;
  partials: readonly number[];
  attack: number;
  release: number;
  decay?: number;
}

function addTone(
  left: Float32Array,
  right: Float32Array,
  sampleRate: number,
  options: ToneOptions,
): void {
  const start = Math.max(0, Math.round(options.startSec * sampleRate));
  const length = Math.min(
    Math.round(options.durSec * sampleRate),
    left.length - start,
  );
  if (length <= 0) return;

  const angle = ((clamp(options.pan, -1, 1) + 1) * Math.PI) / 4;
  const leftGain = Math.cos(angle);
  const rightGain = Math.sin(angle);
  const attack = clamp(options.attack, 0.002, options.durSec * 0.5);
  const release = clamp(options.release, 0.004, options.durSec * 0.5);
  const decay = options.decay ?? 0;
  const duration = length / sampleRate;

  for (let i = 0; i < length; i += 1) {
    const t = i / sampleRate;
    let envelope = 1;
    if (t < attack) envelope = smooth(t / attack);
    else if (t > duration - release) envelope = smooth((duration - t) / release);
    if (decay > 0) envelope *= Math.exp(-t * decay);

    let sample = 0;
    for (let h = 0; h < options.partials.length; h += 1) {
      const amplitude = options.partials[h];
      if (amplitude === 0) continue;
      sample += amplitude * Math.sin(TAU * options.freq * (h + 1) * t);
    }
    sample *= options.gain * envelope;
    left[start + i] += sample * leftGain;
    right[start + i] += sample * rightGain;
  }
}

export interface RenderBackingOptions {
  track: BackingTrackId;
  bpm: number;
  totalBeats: number;
  volume: number;
  sampleRate: number;
  left: Float32Array;
  right: Float32Array;
}

/**
 * Add a small procedural backing track to a stereo buffer. The tracks use
 * simple oscillators and envelopes, so they work offline and need no samples.
 */
export function renderBackingTrack(options: RenderBackingOptions): void {
  const { track, sampleRate, left, right } = options;
  if (track === 'none') return;

  const master = clamp(options.volume, 0, 100) / 100;
  if (master <= 0) return;

  const bpm = clamp(options.bpm, 40, 240);
  const totalBeats = Math.max(1, options.totalBeats);
  const beatSec = 60 / bpm;
  const barCount = Math.ceil(totalBeats / 4);

  const add = (startSec: number, durSec: number, midi: number, gain: number, pan: number, partials: readonly number[], attack: number, release: number, decay = 0) => {
    addTone(left, right, sampleRate, {
      startSec,
      durSec,
      freq: midiToFreq(midi),
      gain: gain * master,
      pan,
      partials,
      attack,
      release,
      decay,
    });
  };

  if (track === 'warm-pad') {
    for (let bar = 0; bar < barCount; bar += 1) {
      const chord = CHORDS[bar % CHORDS.length];
      const start = bar * 4 * beatSec;
      const dur = 4 * beatSec + 0.7;
      add(start, dur, chord.root - 12, 0.03, 0, [1, 0.22], 0.55, 0.9);
      chord.notes.forEach((note, index) => {
        const pan = [-0.38, 0.28, -0.16, 0.4][index] ?? 0;
        add(start, dur, note, 0.034, pan, [1, 0.3, 0.1], 0.6, 0.9);
      });
    }
    return;
  }

  if (track === 'night-pulse') {
    for (let bar = 0; bar < barCount; bar += 1) {
      const chord = CHORDS[bar % CHORDS.length];
      const barStart = bar * 4 * beatSec;
      for (let beat = 0; beat < 4; beat += 1) {
        add(
          barStart + beat * beatSec,
          beatSec * 0.9,
          chord.root - 12,
          0.085,
          0,
          [1, 0.35, 0.12],
          0.012,
          0.08,
          4.2,
        );
      }
      for (let step = 0; step < 8; step += 1) {
        const note = chord.notes[step % chord.notes.length] + 12;
        add(
          barStart + step * beatSec * 0.5,
          beatSec * 0.46,
          note,
          0.032,
          step % 2 === 0 ? -0.32 : 0.32,
          [1, 0.2],
          0.008,
          0.05,
          6.5,
        );
      }
      chord.notes.forEach((note, index) => {
        add(
          barStart,
          4 * beatSec + 0.4,
          note,
          0.012,
          [-0.3, 0.3, -0.12, 0.12][index] ?? 0,
          [1, 0.2],
          0.5,
          0.7,
        );
      });
    }
    return;
  }

  // soft-keys
  for (let bar = 0; bar < barCount; bar += 1) {
    const chord = CHORDS[bar % CHORDS.length];
    const barStart = bar * 4 * beatSec;
    for (let step = 0; step < 8; step += 1) {
      const note = chord.notes[step % chord.notes.length];
      add(
        barStart + step * beatSec * 0.5,
        beatSec * 0.9,
        note,
        0.052,
        step % 2 === 0 ? 0.28 : -0.28,
        [1, 0.28, 0.08],
        0.006,
        0.12,
        5.2,
      );
    }
    chord.notes.forEach((note, index) => {
      add(
        barStart,
        4 * beatSec + 0.5,
        note,
        0.016,
        [-0.35, 0.35, -0.15, 0.15][index] ?? 0,
        [1, 0.25],
        0.45,
        0.8,
      );
    });
  }
}

export function backingDurationSec(totalBeats: number, bpm: number): number {
  return beatsToSeconds(totalBeats, bpm);
}

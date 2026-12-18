export const TOTAL_BEATS = 32;
export const BEATS_PER_BAR = 4;
export const BAR_COUNT = TOTAL_BEATS / BEATS_PER_BAR;
export const MIN_MIDI = 60;
export const MAX_MIDI = 83;
export const MIDI_ROWS = MAX_MIDI - MIN_MIDI + 1;
export const ROW_H = 20;
export const RULER_H = 28;
export const MIN_NOTE_BEATS = 0.25;
export const DEFAULT_NOTE_BEATS = 1;
export const TAIL_SECONDS = 1.3;
export const MIN_BPM = 60;
export const MAX_BPM = 180;
export const MIN_BEAT_WIDTH = 21.5;
export const DEFAULT_TWEAKS = { brightness: 50, breath: 50, vibrato: 50 } as const;

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function midiToName(midi: number): string {
  const pitchClass = ((Math.round(midi) % 12) + 12) % 12;
  return `${NOTE_NAMES[pitchClass]}${Math.floor(Math.round(midi) / 12) - 1}`;
}

export function midiToFreq(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

export function isBlackKey(midi: number): boolean {
  return NOTE_NAMES[((midi % 12) + 12) % 12].includes('#');
}

export function beatsToSeconds(beats: number, bpm: number): number {
  return (beats * 60) / bpm;
}

export function formatTime(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds + 0.0001));
  return `${String(Math.floor(whole / 60)).padStart(2, '0')}:${String(whole % 60).padStart(2, '0')}`;
}

export function formatBeat(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
}

export function snapToGrid(value: number, step = 0.25): number {
  const snapped = Math.round(value / step) * step;
  return Number(snapped.toFixed(4));
}

export function slugify(value: string): string {
  const slug = value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return slug || 'lumavox-song';
}

export function pitchOptions(): number[] {
  const options: number[] = [];
  for (let midi = MAX_MIDI; midi >= MIN_MIDI; midi -= 1) options.push(midi);
  return options;
}

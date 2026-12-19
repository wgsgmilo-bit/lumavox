import type { SampleVoiceBank } from './voicebank';

export interface Note {
  id: string;
  pitch: number;
  /** Start position in beats from the beginning of the song. */
  start: number;
  /** Length in beats. */
  dur: number;
  /** One syllable of text for the singer. */
  lyric: string;
}

export interface VoiceTweaks {
  brightness: number;
  breath: number;
  vibrato: number;
}

export interface VoiceProfile {
  id: string;
  name: string;
  badge: string;
  title: string;
  blurb: string;
  color: string;
  rgb: string;
  lite: boolean;
  /** Formant scaling. Higher values sound smaller and brighter. */
  formantScale: number;
  /** Glottal source roll-off point in Hz. Higher values sound brighter. */
  tiltHz: number;
  /** Highest harmonic to synthesize. */
  maxHz: number;
  /** Overall level multiplier. */
  level: number;
  breathBase: number;
  attack: number;
  release: number;
  vibratoCents: number;
  vibratoRate: number;
  vibratoDelay: number;
  vibratoRamp: number;
  /** True for a voicebank imported from a .zip or .rar file. */
  imported?: boolean;
  /** Recorded samples for an imported UTAU/OpenUtau voicebank. */
  bank?: SampleVoiceBank;
}

export type BackingTrackId = 'none' | 'warm-pad' | 'night-pulse' | 'soft-keys';

export type Edition = 'lite' | 'full';

export type NoticeTone = 'ok' | 'warn' | 'error';

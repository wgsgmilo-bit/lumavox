import type { BackingTrackId, Note, VoiceProfile, VoiceTweaks } from './types';
import { parseSyllable, type ConsonantPlan, type SyllablePlan, type VowelKey } from './lyrics';
import { beatsToSeconds, clamp, midiToFreq, TAIL_SECONDS, TOTAL_BEATS } from './music';
import { renderBackingTrack } from './backing';
import { renderSampleNote } from './voicebank';

export interface RenderOptions {
  notes: Note[];
  bpm: number;
  voice: VoiceProfile;
  tweaks: VoiceTweaks;
  harmony: boolean;
  backingTrack?: BackingTrackId;
  backingVolume?: number;
  totalBeats?: number;
  sampleRate?: number;
  tailSeconds?: number;
}

export interface RenderedSong {
  sampleRate: number;
  duration: number;
  left: Float32Array;
  right: Float32Array;
  peak: number;
}

type Formant = readonly [freq: number, bandwidth: number, amplitude: number];
type FormantSet = readonly Formant[];

const TAU = Math.PI * 2;
const LEAD_RMS = 0.12;
const HARMONY_GAIN = 0.34;
const HARMONY_DELAY = 0.011;

const VOWEL_FORMANTS: Record<VowelKey, FormantSet> = {
  a: [
    [850, 100, 1],
    [1220, 110, 0.64],
    [2810, 170, 0.24],
    [3900, 230, 0.07],
  ],
  e: [
    [560, 90, 1],
    [2050, 120, 0.52],
    [2850, 170, 0.24],
    [3900, 230, 0.07],
  ],
  i: [
    [320, 70, 1],
    [2650, 140, 0.48],
    [3300, 190, 0.22],
    [4300, 250, 0.06],
  ],
  o: [
    [520, 90, 1],
    [930, 110, 0.58],
    [2750, 170, 0.19],
    [3700, 230, 0.06],
  ],
  u: [
    [380, 80, 1],
    [860, 110, 0.42],
    [2550, 170, 0.15],
    [3500, 230, 0.05],
  ],
  uh: [
    [660, 100, 1],
    [1350, 120, 0.55],
    [2750, 170, 0.21],
    [3800, 230, 0.06],
  ],
  schwa: [
    [520, 100, 1],
    [1450, 130, 0.5],
    [2700, 170, 0.2],
    [3800, 230, 0.06],
  ],
};

const NASAL_FORMANTS: Record<string, FormantSet> = {
  m: [
    [280, 70, 1],
    [900, 110, 0.12],
    [2300, 180, 0.04],
  ],
  n: [
    [300, 80, 1],
    [1500, 130, 0.18],
    [2600, 180, 0.07],
  ],
  ng: [
    [300, 80, 1],
    [1050, 130, 0.14],
    [2400, 180, 0.05],
  ],
};

const LIQUID_FORMANTS: Record<string, FormantSet> = {
  l: [
    [360, 80, 1],
    [1050, 120, 0.4],
    [2700, 180, 0.16],
  ],
  r: [
    [430, 90, 1],
    [1100, 130, 0.44],
    [1650, 160, 0.26],
  ],
  w: [
    [330, 80, 1],
    [760, 110, 0.35],
    [2500, 170, 0.1],
  ],
  y: [
    [300, 70, 1],
    [2350, 140, 0.4],
    [3100, 190, 0.22],
  ],
};

function smooth(value: number): number {
  const x = clamp(value, 0, 1);
  return x * x * (3 - 2 * x);
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** A small two-pole band-pass filter for noise shaping. */
class Biquad {
  private b0 = 1;
  private b1 = 0;
  private b2 = 0;
  private a1 = 0;
  private a2 = 0;
  private x1 = 0;
  private x2 = 0;
  private y1 = 0;
  private y2 = 0;

  setBandpass(frequency: number, q: number, gain: number, sampleRate: number): void {
    const freq = clamp(frequency, 30, sampleRate * 0.45);
    const w0 = (TAU * freq) / sampleRate;
    const alpha = Math.sin(w0) / (2 * Math.max(0.1, q));
    const a0 = 1 + alpha;
    this.b0 = (alpha * gain) / a0;
    this.b1 = 0;
    this.b2 = (-alpha * gain) / a0;
    this.a1 = (-2 * Math.cos(w0)) / a0;
    this.a2 = (1 - alpha) / a0;
  }

  process(input: number): number {
    const output =
      this.b0 * input + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1;
    this.x1 = input;
    this.y2 = this.y1;
    this.y1 = output;
    return output;
  }
}

interface VocalContext {
  sr: number;
  voice: VoiceProfile;
  f0: number;
  formantScale: number;
  tiltHz: number;
  maxHz: number;
  vibCents: number;
  vibRate: number;
  vibDelay: number;
  vibRamp: number;
  breath: number;
  layerGain: number;
  ampScale: number;
  seed: number;
}

type Layer = 'lead' | 'harmony';

function makeContext(
  voice: VoiceProfile,
  tweaks: VoiceTweaks,
  midi: number,
  layer: Layer,
  seed: number,
  sr: number,
): VocalContext {
  const brightness = clamp((tweaks.brightness - 50) / 50, -1, 1);
  const breath = clamp((tweaks.breath - 50) / 50, -1, 1);
  const vibrato = clamp((tweaks.vibrato - 50) / 50, -1, 1);
  const layerGain = layer === 'harmony' ? HARMONY_GAIN : 1;

  return {
    sr,
    voice,
    f0: midiToFreq(midi - (layer === 'harmony' ? 12 : 0)),
    formantScale: voice.formantScale * (layer === 'harmony' ? 0.985 : 1),
    tiltHz: voice.tiltHz * 2 ** (brightness * 0.45) * (layer === 'harmony' ? 0.82 : 1),
    maxHz: voice.maxHz * (0.86 + 0.14 * (brightness + 1)),
    vibCents: voice.vibratoCents * (1 + 0.8 * vibrato) * (layer === 'harmony' ? 0.8 : 1),
    vibRate: voice.vibratoRate,
    vibDelay: voice.vibratoDelay,
    vibRamp: voice.vibratoRamp,
    breath: clamp(voice.breathBase * (1 + 0.75 * breath), 0, 0.95),
    layerGain,
    ampScale: LEAD_RMS * voice.level * Math.SQRT2 * layerGain,
    seed,
  };
}

/**
 * Build a set of harmonic amplitudes shaped by vowel formants. The result is
 * normalized so the sum of squares is one.
 */
function buildHarmonicBank(ctx: VocalContext, formants: FormantSet): Float64Array {
  const limit = Math.min(ctx.maxHz, ctx.sr * 0.45);
  const count = Math.max(1, Math.min(36, Math.floor(limit / ctx.f0)));
  const bank = new Float64Array(count + 1);
  let sumSquares = 0;

  for (let k = 1; k <= count; k += 1) {
    const frequency = k * ctx.f0;
    let resonance = 0;
    for (const [center, bandwidth, amplitude] of formants) {
      const f = center * ctx.formantScale;
      const bw = bandwidth * ctx.formantScale;
      const detune = (frequency * frequency - f * f) / (frequency * bw);
      resonance += amplitude / Math.sqrt(1 + detune * detune);
    }
    resonance += 0.012;
    const tilt = 1 / (1 + (frequency / ctx.tiltHz) ** 1.8);
    const amplitude = resonance * tilt;
    bank[k] = amplitude;
    sumSquares += amplitude * amplitude;
  }

  const scale = 1 / Math.sqrt(sumSquares || 1);
  for (let k = 1; k <= count; k += 1) bank[k] *= scale;
  return bank;
}

interface ToneOptions {
  amp: number;
  attack: number;
  release: number;
  vibrato: boolean;
  noise?: number;
  glideStart?: number;
  seedSalt?: number;
}

/**
 * Add one voiced segment to a buffer. Harmonics are summed directly and shaped
 * by formant resonances, which gives a compact singing-voice synthesizer that
 * runs offline without samples or a network connection.
 */
function addTone(
  out: Float32Array,
  start: number,
  length: number,
  ctx: VocalContext,
  formantsA: FormantSet,
  formantsB: FormantSet | null,
  options: ToneOptions,
): void {
  if (length <= 0) return;
  const { sr } = ctx;
  const duration = length / sr;
  const bankA = buildHarmonicBank(ctx, formantsA);
  const bankB = formantsB ? buildHarmonicBank(ctx, formantsB) : null;
  const count = Math.max(bankA.length, bankB?.length ?? 0);
  const attack = clamp(options.attack, 0.002, duration * 0.5);
  const release = clamp(options.release, 0.003, duration * 0.5);
  const glideStart = options.glideStart ?? 0.42;
  const noiseAmount = options.noise ?? 0;

  const rng = mulberry32((ctx.seed ^ (options.seedSalt ?? 0x13579bdf)) >>> 0);
  const seedMix = (ctx.seed >>> 0) * 0.61803398875;
  let phase = (seedMix % 1) * TAU;
  const driftPhase = (seedMix * 2.3 % 1) * TAU;
  const vibratoPhase = (seedMix * 3.7 % 1) * TAU;
  const useVibrato = options.vibrato && ctx.vibCents > 0.1;

  let lowNoise: Biquad | null = null;
  let highNoise: Biquad | null = null;
  if (noiseAmount > 0 && formantsA.length > 2) {
    lowNoise = new Biquad();
    lowNoise.setBandpass(formantsA[1][0] * ctx.formantScale, 1.15, 0.38, sr);
    highNoise = new Biquad();
    highNoise.setBandpass(formantsA[2][0] * ctx.formantScale, 1.2, 0.34, sr);
  }

  for (let i = 0; i < length; i += 1) {
    const t = i / sr;
    let cents = 3.2 * Math.sin(TAU * 0.31 * t + driftPhase);
    if (useVibrato) {
      const vibratoEnv = smooth((t - ctx.vibDelay) / ctx.vibRamp);
      cents += ctx.vibCents * vibratoEnv * Math.sin(TAU * ctx.vibRate * t + vibratoPhase);
    }

    const frequency = ctx.f0 * 2 ** (cents / 1200);
    phase += (TAU * frequency) / sr;
    if (phase >= TAU) phase -= TAU;

    let sample = 0;
    if (bankB) {
      const progress = clamp((t / duration - glideStart) / (1 - glideStart), 0, 1);
      const mix = smooth(progress);
      for (let k = 1; k < count; k += 1) {
        const a = bankA[k] ?? 0;
        const b = bankB[k] ?? 0;
        sample += (a + (b - a) * mix) * Math.sin(k * phase);
      }
    } else {
      for (let k = 1; k < count; k += 1) {
        sample += bankA[k] * Math.sin(k * phase);
      }
    }
    sample *= ctx.ampScale * options.amp;

    if (noiseAmount > 0 && lowNoise && highNoise) {
      const white = rng() * 2 - 1;
      const air = lowNoise.process(white) * 0.62 + highNoise.process(white) * 0.38 + white * 0.05;
      sample += air * ctx.breath * noiseAmount * 1.8 * ctx.layerGain;
    }

    let envelope = 1;
    if (t < attack) envelope = smooth(t / attack);
    else if (t > duration - release) envelope = smooth((duration - t) / release);
    envelope *= 1 - 0.05 * (t / duration);
    out[start + i] += sample * envelope;
  }
}

function baseOnset(kind: ConsonantPlan['kind']): number {
  if (kind === 'plosive') return 0.05;
  if (kind === 'fricative') return 0.07;
  if (kind === 'nasal') return 0.058;
  return 0.046;
}

function baseCoda(kind: ConsonantPlan['kind']): number {
  if (kind === 'plosive') return 0.042;
  if (kind === 'fricative') return 0.06;
  if (kind === 'nasal') return 0.055;
  return 0.05;
}

function addFricative(
  out: Float32Array,
  start: number,
  length: number,
  plan: ConsonantPlan,
  ctx: VocalContext,
  salt: number,
): void {
  let center = 4200;
  let q = 1;
  let gain = 0.2;
  let secondCenter: number | null = null;
  let secondGain = 0;

  switch (plan.symbol) {
    case 's':
      center = 6400;
      q = 1.25;
      gain = 0.34;
      break;
    case 'sh':
      center = 3000;
      q = 1.1;
      gain = 0.31;
      secondCenter = 4300;
      secondGain = 0.12;
      break;
    case 'ch':
      center = 3300;
      q = 1.2;
      gain = 0.28;
      secondCenter = 4600;
      secondGain = 0.1;
      break;
    case 'j':
      center = 3000;
      q = 1.2;
      gain = 0.2;
      break;
    case 'th':
      center = 5200;
      q = 0.55;
      gain = 0.11;
      break;
    case 'f':
      center = 4600;
      q = 0.5;
      gain = 0.1;
      break;
    case 'v':
      center = 4200;
      q = 0.5;
      gain = 0.055;
      break;
    case 'h':
      center = 1250;
      q = 0.45;
      gain = 0.14;
      break;
    case 'z':
      center = 6200;
      q = 1.1;
      gain = 0.08;
      break;
    default:
      break;
  }

  const primary = new Biquad();
  primary.setBandpass(center, q, gain, ctx.sr);
  const secondary = secondCenter ? new Biquad() : null;
  if (secondary && secondCenter) secondary.setBandpass(secondCenter, 1.1, secondGain, ctx.sr);

  const cluster = plan.cluster;
  const burst = cluster ? new Biquad() : null;
  if (burst && cluster) {
    const burstCenter = cluster === 't' ? 4200 : cluster === 'k' ? 2400 : 1000;
    burst.setBandpass(burstCenter, 1, cluster === 'p' ? 0.18 : 0.24, ctx.sr);
  }
  const burstStart = Math.floor(length * 0.7);
  const burstLength = Math.max(1, Math.floor(length * 0.22));

  const rng = mulberry32((ctx.seed ^ salt) >>> 0);
  const duration = length / ctx.sr;
  const fadeIn = Math.min(0.008, duration * 0.25);
  const fadeOut = Math.min(0.016, duration * 0.35);

  for (let i = 0; i < length; i += 1) {
    const t = i / ctx.sr;
    const white = rng() * 2 - 1;
    let sample = primary.process(white) + (secondary ? secondary.process(white) : 0);
    if (t < fadeIn) sample *= smooth(t / fadeIn);
    if (t > duration - fadeOut) sample *= smooth((duration - t) / fadeOut);

    if (burst && cluster && i >= burstStart) {
      const progress = (i - burstStart) / burstLength;
      if (progress < 1) {
        const envelope = smooth(progress / 0.08) * Math.exp(-progress * 4.2);
        sample += burst.process(rng() * 2 - 1) * envelope * 0.9;
      }
    }
    out[start + i] += sample * ctx.layerGain;
  }
}

function addPlosive(
  out: Float32Array,
  start: number,
  length: number,
  plan: ConsonantPlan,
  ctx: VocalContext,
  isOnset: boolean,
  salt: number,
): void {
  let center = 3000;
  let gain = 0.26;
  let q = 1;
  switch (plan.symbol) {
    case 'p':
      center = 1100;
      gain = 0.25;
      q = 0.8;
      break;
    case 't':
      center = 4300;
      gain = 0.28;
      q = 1;
      break;
    case 'k':
      center = 2400;
      gain = 0.28;
      q = 1.1;
      break;
    case 'b':
      center = 800;
      gain = 0.15;
      q = 0.8;
      break;
    case 'd':
      center = 3000;
      gain = 0.17;
      q = 1;
      break;
    case 'g':
      center = 1700;
      gain = 0.19;
      q = 0.95;
      break;
    default:
      break;
  }

  const filter = new Biquad();
  filter.setBandpass(center, q, gain, ctx.sr);
  const closureSamples = Math.floor(length * (isOnset ? 0.34 : 0.12));
  const burstLength = Math.max(1, Math.min(length - closureSamples, Math.floor(ctx.sr * 0.03)));
  const rng = mulberry32((ctx.seed ^ salt) >>> 0);

  for (let i = closureSamples; i < closureSamples + burstLength; i += 1) {
    const progress = (i - closureSamples) / burstLength;
    const envelope = smooth(progress / 0.08) * Math.exp(-progress * 4.6);
    out[start + i] += filter.process(rng() * 2 - 1) * envelope * ctx.layerGain;
  }
}

function addConsonant(
  out: Float32Array,
  start: number,
  length: number,
  plan: ConsonantPlan,
  ctx: VocalContext,
  isOnset: boolean,
): void {
  if (length <= 0) return;
  const salt = 0x51ed270b + (isOnset ? 17 : 43) + plan.symbol.charCodeAt(0);
  const duration = length / ctx.sr;

  if (plan.kind === 'nasal' || plan.kind === 'liquid') {
    const formants =
      plan.kind === 'nasal'
        ? (NASAL_FORMANTS[plan.symbol] ?? NASAL_FORMANTS.n)
        : (LIQUID_FORMANTS[plan.symbol] ?? LIQUID_FORMANTS.l);
    addTone(out, start, length, ctx, formants, null, {
      amp: plan.kind === 'nasal' ? 0.52 : 0.72,
      attack: Math.min(0.011, duration * 0.3),
      release: Math.min(0.015, duration * 0.4),
      vibrato: false,
      seedSalt: salt,
    });
    return;
  }

  if (plan.kind === 'fricative') {
    addFricative(out, start, length, plan, ctx, salt);
    return;
  }

  addPlosive(out, start, length, plan, ctx, isOnset, salt);
}

interface NoteShape {
  plan: SyllablePlan;
  onsetSamples: number;
  codaSamples: number;
  vowelSamples: number;
}

function shapeNote(length: number, plan: SyllablePlan, sr: number): NoteShape {
  const duration = length / sr;
  const onsetBase = plan.onset ? baseOnset(plan.onset.kind) : 0;
  const codaBase = plan.coda ? baseCoda(plan.coda.kind) : 0;
  let onsetSec = plan.onset ? Math.min(onsetBase, duration * 0.3) : 0;
  let codaSec = plan.coda ? Math.min(codaBase, duration * 0.24) : 0;

  if (duration - onsetSec - codaSec < 0.045) {
    const budget = Math.max(0, duration - 0.045);
    const total = onsetSec + codaSec;
    if (total > 0) {
      const scale = budget / total;
      onsetSec *= scale;
      codaSec *= scale;
    }
  }

  let onsetSamples = Math.floor(onsetSec * sr);
  let codaSamples = Math.floor(codaSec * sr);
  let vowelSamples = length - onsetSamples - codaSamples;
  if (vowelSamples < 8) {
    onsetSamples = 0;
    codaSamples = 0;
    vowelSamples = length;
  }
  return { plan, onsetSamples, codaSamples, vowelSamples };
}

function renderNote(local: Float32Array, note: Note, ctx: VocalContext): void {
  const plan = parseSyllable(note.lyric);
  const part = shapeNote(local.length, plan, ctx.sr);

  if (plan.onset && part.onsetSamples > 0) {
    addConsonant(local, 0, part.onsetSamples, plan.onset, ctx, true);
  }

  const vowelStart = part.onsetSamples;
  addTone(local, vowelStart, part.vowelSamples, ctx, VOWEL_FORMANTS[plan.vowel], plan.glide ? VOWEL_FORMANTS[plan.glide] : null, {
    amp: 1,
    attack: ctx.voice.attack * (plan.onset ? 0.55 : 1),
    release: ctx.voice.release * (plan.coda ? 0.45 : 1),
    vibrato: true,
    noise: 1,
    glideStart: 0.44,
  });

  if (plan.coda && part.codaSamples > 0) {
    addConsonant(local, vowelStart + part.vowelSamples, part.codaSamples, plan.coda, ctx, false);
  }
}

function renderLayer(
  dry: Float32Array,
  notes: Note[],
  bpm: number,
  voice: VoiceProfile,
  tweaks: VoiceTweaks,
  layer: Layer,
  sr: number,
): void {
  const delay = layer === 'harmony' ? HARMONY_DELAY : 0;

  for (const note of notes) {
    const startSec = beatsToSeconds(note.start, bpm) + delay;
    const startIndex = Math.round(startSec * sr);
    if (startIndex >= dry.length) continue;
    const length = Math.min(Math.round(beatsToSeconds(note.dur, bpm) * sr), dry.length - startIndex);
    if (length < 16) continue;

    const local = new Float32Array(length);
    const targetMidi = note.pitch - (layer === 'harmony' ? 12 : 0);
    let rendered = false;
    if (voice.bank) {
      rendered = renderSampleNote(
        local,
        note,
        voice.bank,
        targetMidi,
        layer === 'harmony' ? HARMONY_GAIN : 1,
        sr,
      );
    }
    if (!rendered) {
      const seed = hashString(`${note.id}|${note.pitch}|${note.lyric}|${voice.id}|${layer}`);
      const ctx = makeContext(voice, tweaks, note.pitch, layer, seed, sr);
      renderNote(local, note, ctx);
    }

    // Guard against clicks at both ends of the note.
    const fadeIn = Math.min(Math.floor(sr * 0.004), Math.floor(length * 0.25));
    const fadeOut = Math.min(Math.floor(sr * 0.012), Math.floor(length * 0.3));
    for (let i = 0; i < fadeIn; i += 1) local[i] *= smooth(i / fadeIn);
    for (let i = 0; i < fadeOut; i += 1) local[length - 1 - i] *= smooth(i / fadeOut);

    for (let i = 0; i < length; i += 1) dry[startIndex + i] += local[i];
  }
}

function reverbChannel(
  input: Float32Array,
  sr: number,
  combDelays: readonly number[],
  allpassDelays: readonly number[],
): Float32Array {
  const n = input.length;
  const feedback = 0.72;
  const damping = 0.24;
  let signal = new Float32Array(n);

  for (const delaySec of combDelays) {
    const delay = Math.max(1, Math.round(delaySec * sr));
    const buffer = new Float32Array(delay);
    let index = 0;
    let lowpass = 0;
    for (let i = 0; i < n; i += 1) {
      const delayed = buffer[index];
      lowpass = delayed * (1 - damping) + lowpass * damping;
      buffer[index] = input[i] + lowpass * feedback;
      index = (index + 1) % delay;
      signal[i] += delayed / combDelays.length;
    }
  }

  for (const delaySec of allpassDelays) {
    const delay = Math.max(1, Math.round(delaySec * sr));
    const buffer = new Float32Array(delay);
    const output = new Float32Array(n);
    let index = 0;
    for (let i = 0; i < n; i += 1) {
      const stored = buffer[index];
      const current = signal[i];
      output[i] = -current + stored;
      buffer[index] = current + stored * 0.5;
      index = (index + 1) % delay;
    }
    signal = output;
  }

  return signal;
}

/** Render a full song to stereo PCM. It includes a short room reverb and tail. */
export function renderSong(options: RenderOptions): RenderedSong {
  const sr = options.sampleRate ?? 44100;
  const bpm = clamp(options.bpm, 40, 240);
  const totalBeats = Math.max(TOTAL_BEATS, options.totalBeats ?? TOTAL_BEATS);
  const lastEnd = options.notes.reduce((max, note) => Math.max(max, note.start + note.dur), 0);
  const songBeats = Math.max(totalBeats, lastEnd);
  const duration = beatsToSeconds(songBeats, bpm) + (options.tailSeconds ?? TAIL_SECONDS);
  const samples = Math.max(1, Math.ceil(duration * sr));
  const dry = new Float32Array(samples);

  if (options.notes.length > 0) {
    renderLayer(dry, options.notes, bpm, options.voice, options.tweaks, 'lead', sr);
    if (options.harmony) {
      renderLayer(dry, options.notes, bpm, options.voice, options.tweaks, 'harmony', sr);
    }
  }

  const left = new Float32Array(samples);
  const right = new Float32Array(samples);
  let peak = 0;

  if (options.notes.length > 0) {
    const combLeft = [0.0297, 0.0371, 0.0411, 0.0437];
    const combRight = [0.0307, 0.0383, 0.0423, 0.0451];
    const allpass = [0.005, 0.0017];
    const wetLeft = reverbChannel(dry, sr, combLeft, allpass);
    const wetRight = reverbChannel(dry, sr, combRight, allpass);

    for (let i = 0; i < samples; i += 1) {
      left[i] = dry[i] * 0.88 + wetLeft[i] * 0.2;
      right[i] = dry[i] * 0.88 + wetRight[i] * 0.2;
    }

    if (options.backingTrack && options.backingTrack !== 'none' && (options.backingVolume ?? 0) > 0) {
      renderBackingTrack({
        track: options.backingTrack,
        bpm,
        totalBeats: songBeats,
        volume: options.backingVolume ?? 0,
        sampleRate: sr,
        left,
        right,
      });
    }

    for (let i = 0; i < samples; i += 1) {
      const magnitude = Math.max(Math.abs(left[i]), Math.abs(right[i]));
      if (magnitude > peak) peak = magnitude;
    }
  }

  if (peak > 0) {
    const scale = 0.9 / peak;
    for (let i = 0; i < samples; i += 1) {
      left[i] *= scale;
      right[i] *= scale;
    }
    peak = 0.9;
  }

  return { sampleRate: sr, duration: samples / sr, left, right, peak };
}

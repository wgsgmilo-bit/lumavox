import type { Note, VoiceProfile } from './types';
import { parseSyllable, type VowelKey } from './lyrics';
import { clamp, midiToFreq } from './music';
import { denoiseSample } from './denoise';
import {
  normalizeArchivePath,
  openVoiceArchive,
  type ArchiveEntry,
  type VoiceArchive,
} from './archive';

export interface OtoEntry {
  alias: string;
  aliasKey: string;
  file: string;
  offset: number;
  consonant: number;
  cutoff: number;
  preutterance: number;
  overlap: number;
  folderMidi: number | null;
  /** True when the alias was built from a WAV file name instead of oto.ini. */
  auto?: boolean;
}

export interface DecodedSample {
  sampleRate: number;
  data: Float32Array;
  gain: number;
  baseMidi: number;
}

export interface SelectedSample {
  entry: OtoEntry;
  sample: DecodedSample;
}

interface RawOtoLine {
  wavName: string;
  alias: string;
  offset: number;
  consonant: number;
  cutoff: number;
  preutterance: number;
  overlap: number;
}

const IMPORT_COLORS: ReadonlyArray<readonly [string, string]> = [
  ['#55e0d1', '85, 224, 209'],
  ['#b79bff', '183, 155, 255'],
  ['#ffd166', '255, 209, 102'],
  ['#7cc7ff', '124, 199, 255'],
  ['#ff8fb8', '255, 143, 184'],
];

const ROMAJI_KANA: Record<string, string> = {
  a: 'あ',
  i: 'い',
  u: 'う',
  e: 'え',
  o: 'お',
  ka: 'か',
  ki: 'き',
  ku: 'く',
  ke: 'け',
  ko: 'こ',
  sa: 'さ',
  shi: 'し',
  si: 'し',
  su: 'す',
  se: 'せ',
  so: 'そ',
  ta: 'た',
  chi: 'ち',
  ti: 'ち',
  tsu: 'つ',
  tu: 'つ',
  te: 'て',
  to: 'と',
  na: 'な',
  ni: 'に',
  nu: 'ぬ',
  ne: 'ね',
  no: 'の',
  ha: 'は',
  hi: 'ひ',
  fu: 'ふ',
  hu: 'ふ',
  he: 'へ',
  ho: 'ほ',
  ma: 'ま',
  mi: 'み',
  mu: 'む',
  me: 'め',
  mo: 'も',
  ya: 'や',
  yu: 'ゆ',
  yo: 'よ',
  ra: 'ら',
  ri: 'り',
  ru: 'る',
  re: 'れ',
  ro: 'ろ',
  wa: 'わ',
  wo: 'を',
  n: 'ん',
  ga: 'が',
  gi: 'ぎ',
  gu: 'ぐ',
  ge: 'げ',
  go: 'ご',
  za: 'ざ',
  ji: 'じ',
  zi: 'じ',
  zu: 'ず',
  ze: 'ぜ',
  zo: 'ぞ',
  da: 'だ',
  di: 'ぢ',
  du: 'づ',
  de: 'で',
  do: 'ど',
  ba: 'ば',
  bi: 'び',
  bu: 'ぶ',
  be: 'べ',
  bo: 'ぼ',
  pa: 'ぱ',
  pi: 'ぴ',
  pu: 'ぷ',
  pe: 'ぺ',
  po: 'ぽ',
  kya: 'きゃ',
  kyu: 'きゅ',
  kyo: 'きょ',
  sha: 'しゃ',
  shu: 'しゅ',
  sho: 'しょ',
  sya: 'しゃ',
  syu: 'しゅ',
  syo: 'しょ',
  cha: 'ちゃ',
  chu: 'ちゅ',
  cho: 'ちょ',
  tya: 'ちゃ',
  tyu: 'ちゅ',
  tyo: 'ちょ',
  nya: 'にゃ',
  nyu: 'にゅ',
  nyo: 'にょ',
  hya: 'ひゃ',
  hyu: 'ひゅ',
  hyo: 'ひょ',
  mya: 'みゃ',
  myu: 'みゅ',
  myo: 'みょ',
  rya: 'りゃ',
  ryu: 'りゅ',
  ryo: 'りょ',
  gya: 'ぎゃ',
  gyu: 'ぎゅ',
  gyo: 'ぎょ',
  ja: 'じゃ',
  ju: 'じゅ',
  jo: 'じょ',
  jya: 'じゃ',
  jyu: 'じゅ',
  jyo: 'じょ',
  bya: 'びゃ',
  byu: 'びゅ',
  byo: 'びょ',
  pya: 'ぴゃ',
  pyu: 'ぴゅ',
  pyo: 'ぴょ',
};

const VOWEL_SOUNDS: Record<VowelKey, string[]> = {
  a: ['a', 'A', 'aa', 'ah'],
  e: ['e', 'E', 'eh'],
  i: ['i', 'I', 'iy', 'ih'],
  o: ['o', 'O', 'ao', 'oh'],
  u: ['u', 'U', 'uw'],
  uh: ['V', 'uh', 'ah', 'ax', '@', 'schwa'],
  schwa: ['@', 'ax', 'schwa', 'uh', 'V'],
};

const DIPHTHONG_SOUNDS: Record<string, string[]> = {
  ai: ['aI', 'ay', 'ai', 'aɪ'],
  ei: ['eI', 'ey', 'ei', 'eɪ'],
  oi: ['OI', 'oy', 'oi', 'oɪ'],
  au: ['aU', 'aw', 'au', 'aʊ'],
  ou: ['oU', 'ow', 'ou', 'oʊ'],
  eu: ['u', 'uw'],
  iu: ['u', 'uw'],
};

const CONSONANT_SOUNDS: Record<string, string[]> = {
  p: ['p'],
  b: ['b'],
  t: ['t'],
  d: ['d'],
  k: ['k'],
  g: ['g'],
  f: ['f'],
  v: ['v'],
  s: ['s'],
  z: ['z'],
  sh: ['S', 'sh'],
  ch: ['tS', 'ch'],
  j: ['dZ', 'jh', 'j'],
  th: ['T', 'th'],
  h: ['h', 'hh'],
  m: ['m'],
  n: ['n'],
  l: ['l', 'l0'],
  r: ['r'],
  w: ['w'],
  y: ['j', 'y'],
  ng: ['N', 'ng'],
};

const KANA_CONSONANT: Record<string, string> = {
  p: 'p',
  b: 'b',
  t: 't',
  d: 'd',
  k: 'k',
  g: 'g',
  f: 'h',
  v: 'b',
  s: 's',
  z: 'z',
  sh: 'sh',
  ch: 'ch',
  j: 'j',
  th: 's',
  h: 'h',
  m: 'm',
  n: 'n',
  l: 'r',
  r: 'r',
  w: 'w',
  y: 'y',
  ng: 'n',
};

const NOTE_PITCH_CLASSES: Record<string, number> = {
  C: 0,
  'C#': 1,
  Db: 1,
  D: 2,
  'D#': 3,
  Eb: 3,
  E: 4,
  F: 5,
  'F#': 6,
  Gb: 6,
  G: 7,
  'G#': 8,
  Ab: 8,
  A: 9,
  'A#': 10,
  Bb: 10,
  B: 11,
};

function smooth(value: number): number {
  const x = clamp(value, 0, 1);
  return x * x * (3 - 2 * x);
}

function decodeText(bytes: Uint8Array): string {
  let text: string;
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    text = new TextDecoder('utf-16le').decode(bytes);
  } else if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    text = new TextDecoder('utf-16be').decode(bytes);
  } else {
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      try {
        text = new TextDecoder('shift_jis').decode(bytes);
      } catch {
        text = new TextDecoder().decode(bytes);
      }
    }
  }
  return text.replace(/^\uFEFF/, '');
}

/** Decode a PCM or float WAV file to mono samples. */
export function decodeWav(bytes: Uint8Array): { sampleRate: number; data: Float32Array } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (offset: number) =>
    String.fromCharCode(bytes[offset], bytes[offset + 1], bytes[offset + 2], bytes[offset + 3]);
  if (bytes.length < 44 || tag(0) !== 'RIFF' || tag(8) !== 'WAVE') {
    throw new Error('The sample is not a valid WAV file.');
  }

  let format = 1;
  let channels = 1;
  let sampleRate = 44100;
  let bits = 16;
  let dataOffset = -1;
  let dataLength = 0;
  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const id = tag(offset);
    const size = view.getUint32(offset + 4, true);
    const body = offset + 8;
    if (id === 'fmt ' && size >= 16) {
      format = view.getUint16(body, true);
      channels = view.getUint16(body + 2, true);
      sampleRate = view.getUint32(body + 4, true);
      bits = view.getUint16(body + 14, true);
      if (format === 0xfffe && size >= 40) format = view.getUint16(body + 24, true);
    } else if (id === 'data') {
      dataOffset = body;
      dataLength = Math.min(size, bytes.length - body);
      break;
    }
    offset = body + size + (size % 2);
  }

  if (dataOffset < 0 || channels < 1 || sampleRate < 4000 || bits < 8) {
    throw new Error('The WAV file has no usable audio.');
  }

  const bytesPerSample = bits / 8;
  const frameSize = bytesPerSample * channels;
  const frames = Math.floor(dataLength / frameSize);
  if (frames < 1) throw new Error('The WAV file is empty.');
  const data = new Float32Array(frames);
  const readSample = (pos: number): number => {
    if (format === 3) {
      if (bits === 32) return view.getFloat32(pos, true);
      if (bits === 64) return view.getFloat64(pos, true);
      return 0;
    }
    if (bits === 8) return (bytes[pos] - 128) / 128;
    if (bits === 16) return view.getInt16(pos, true) / 32768;
    if (bits === 24) {
      const raw = bytes[pos] | (bytes[pos + 1] << 8) | (bytes[pos + 2] << 16);
      return (raw & 0x800000 ? raw - 0x1000000 : raw) / 8388608;
    }
    if (bits === 32) return view.getInt32(pos, true) / 2147483648;
    return 0;
  };

  for (let i = 0; i < frames; i += 1) {
    let sum = 0;
    const frame = dataOffset + i * frameSize;
    for (let c = 0; c < channels; c += 1) sum += readSample(frame + c * bytesPerSample);
    data[i] = sum / channels;
  }
  return { sampleRate, data };
}

function computeGain(data: Float32Array, start: number, end: number): number {
  const from = clamp(start, 0, data.length - 1);
  const to = clamp(end, from + 1, data.length);
  const stride = Math.max(1, Math.floor((to - from) / 24000));
  let peak = 0;
  for (let i = from; i < to; i += stride) {
    const value = Math.abs(data[i]);
    if (value > peak) peak = value;
  }
  if (peak < 0.002) return 1;
  return clamp(0.5 / peak, 0.2, 6);
}

function detectBaseMidi(data: Float32Array, sr: number, startSec: number, endSec: number): number {
  const total = data.length / sr;
  const start = clamp(startSec, 0, Math.max(0, total - 0.05));
  const end = clamp(endSec, start + 0.05, total);
  const step = Math.max(1, Math.floor(sr / 12000));
  const dsr = sr / step;
  const startIdx = Math.floor((start + Math.min(0.06, (end - start) * 0.2)) * sr);
  const maxSamples = Math.min(4096, Math.floor(((end - start) * sr) / step));
  if (maxSamples < 512) return 60;

  const x = new Float32Array(maxSamples);
  let mean = 0;
  for (let i = 0; i < maxSamples; i += 1) {
    const value = data[startIdx + i * step] ?? 0;
    x[i] = value;
    mean += value;
  }
  mean /= maxSamples;
  let energy = 0;
  for (let i = 0; i < maxSamples; i += 1) {
    x[i] -= mean;
    energy += x[i] * x[i];
  }
  if (energy < 1e-5) return 60;

  const minLag = Math.max(2, Math.floor(dsr / 750));
  const maxLag = Math.min(maxSamples - 100, Math.floor(dsr / 65));
  if (maxLag <= minLag) return 60;

  const scores = new Float32Array(maxLag + 1);
  let bestLag = 0;
  let bestScore = 0;
  for (let lag = minLag; lag <= maxLag; lag += 1) {
    let corr = 0;
    let e1 = 0;
    let e2 = 0;
    const n = maxSamples - lag;
    for (let i = 0; i < n; i += 1) {
      const a = x[i];
      const b = x[i + lag];
      corr += a * b;
      e1 += a * a;
      e2 += b * b;
    }
    const score = corr / Math.sqrt(e1 * e2 + 1e-9);
    scores[lag] = score;
    if (score > bestScore) {
      bestScore = score;
      bestLag = lag;
    }
  }
  if (bestLag === 0 || bestScore < 0.35) return 60;

  let chosen = bestLag;
  for (let lag = minLag + 1; lag < bestLag; lag += 1) {
    if (
      scores[lag] >= bestScore * 0.88 &&
      scores[lag] >= scores[lag - 1] &&
      scores[lag] >= scores[lag + 1]
    ) {
      chosen = lag;
      break;
    }
  }
  const frequency = dsr / chosen;
  const midi = 69 + 12 * Math.log2(frequency / 440);
  return clamp(midi, 36, 88);
}

function parseOtoLines(text: string): RawOtoLine[] {
  const lines: RawOtoLine[] = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith(';')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const wavName = line.slice(0, eq).trim().replace(/^"|"$/g, '');
    const parts = line.slice(eq + 1).split(',');
    // Some banks leave out the number fields. Keep the line and use zeros.
    const alias = parts[0].trim().replace(/^"|"$/g, '');
    if (!alias) continue;
    const numbers = [1, 2, 3, 4, 5].map((index) => Number.parseFloat(parts[index] ?? ''));
    const ms = (value: number, fallback = 0) => (Number.isFinite(value) ? value / 1000 : fallback);
    lines.push({
      wavName,
      alias,
      offset: Math.max(0, ms(numbers[0])),
      consonant: ms(numbers[1]),
      cutoff: ms(numbers[2]),
      preutterance: ms(numbers[3]),
      overlap: ms(numbers[4]),
    });
  }
  return lines;
}

function normalizeAlias(value: string): string {
  return value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
}

function createAutoEntries(wavPaths: string[]): OtoEntry[] {
  const entries: OtoEntry[] = [];
  for (const path of wavPaths) {
    const base = path.split('/').pop()?.replace(/\.wav$/i, '') ?? '';
    const stem = base.normalize('NFKC').trim();
    if (!stem) continue;
    const cleaned = stem
      .replace(/^\d{1,3}[\s._-]+/, '')
      .replace(/[_\-\s]+(?:[A-Ga-g][#b]?[-_]?\d)$/, '')
      .replace(/\s*\(\d+\)$/, '')
      .trim();
    const candidates = [cleaned || stem];
    const folder = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '';
    const folderMidi = parsePitchFromFolder(folder);
    const seen = new Set<string>();
    for (const alias of candidates) {
      const aliasKey = normalizeAlias(alias);
      if (!aliasKey || seen.has(aliasKey)) continue;
      seen.add(aliasKey);
      entries.push({
        alias,
        aliasKey,
        file: path,
        offset: 0,
        consonant: 0,
        cutoff: 0,
        preutterance: 0.06,
        overlap: 0,
        folderMidi,
        auto: true,
      });
    }
  }
  return entries;
}

function otoRange(entry: OtoEntry, duration: number): { startSec: number; endSec: number } {
  const startSec = clamp(entry.offset, 0, Math.max(0, duration - 0.02));
  const rawEnd =
    entry.cutoff === 0
      ? duration
      : entry.cutoff > 0
        ? entry.cutoff
        : duration + entry.cutoff;
  const endSec = clamp(rawEnd, Math.min(duration, startSec + 0.03), duration);
  return { startSec, endSec };
}

/** Find the first and last audible part of a sample so auto aliases skip silence. */
function findActiveRange(
  data: Float32Array,
  sampleRate: number,
): { startSec: number; endSec: number } | null {
  let peak = 0;
  for (let i = 0; i < data.length; i += 1) {
    const value = Math.abs(data[i]);
    if (value > peak) peak = value;
  }
  if (peak < 0.003) return null;
  const threshold = peak * 0.035;
  let first = 0;
  while (first < data.length && Math.abs(data[first]) < threshold) first += 1;
  let last = data.length - 1;
  while (last > first && Math.abs(data[last]) < threshold) last -= 1;
  if (last <= first) return null;
  const start = Math.max(0, first - Math.floor(sampleRate * 0.012));
  const end = Math.min(data.length, last + Math.floor(sampleRate * 0.035));
  return { startSec: start / sampleRate, endSec: end / sampleRate };
}

function parsePitchFromFolder(folder: string): number | null {
  if (!folder) return null;
  const matches = [...folder.matchAll(/([A-Ga-g])([#b]?)(-?\d)/g)];
  if (matches.length === 0) return null;
  const match = matches[matches.length - 1];
  const name = `${match[1].toUpperCase()}${match[2]}`;
  const pitchClass = NOTE_PITCH_CLASSES[name];
  if (pitchClass === undefined) return null;
  const octave = Number.parseInt(match[3], 10);
  return (octave + 1) * 12 + pitchClass;
}

function vowelRomaji(vowel: VowelKey): string {
  if (vowel === 'e') return 'e';
  if (vowel === 'i') return 'i';
  if (vowel === 'o') return 'o';
  if (vowel === 'u') return 'u';
  return 'a';
}

function vowelKana(vowel: VowelKey): string {
  if (vowel === 'e') return 'え';
  if (vowel === 'i') return 'い';
  if (vowel === 'o') return 'お';
  if (vowel === 'u') return 'う';
  return 'あ';
}

function vowelAliases(vowel: VowelKey, glide?: VowelKey): string[] {
  const base = VOWEL_SOUNDS[vowel];
  if (!glide) return base;
  const diphthong = DIPHTHONG_SOUNDS[`${vowel}${glide}`];
  return diphthong ? [...diphthong, ...base] : base;
}

function buildCandidateKeys(lyric: string): string[] {
  const raw = lyric.trim();
  if (!raw) return [];
  const norm = normalizeAlias(raw);
  const out: string[] = [];
  const push = (value: string) => {
    const key = normalizeAlias(value);
    if (key && !out.includes(key)) out.push(key);
  };

  // Exact lyric and VCV / CVVC phrase-start forms.
  push(norm);
  push(`- ${norm}`);
  push(`_${norm}`);
  push(`${norm} -`);

  if (!/^[a-z]+$/.test(norm)) return out;

  const kana = ROMAJI_KANA[norm];
  if (kana) {
    push(kana);
    push(`- ${kana}`);
    push(`_${kana}`);
    push(`${kana} -`);
  }

  const plan = parseSyllable(norm);
  const vowels = vowelAliases(plan.vowel, plan.glide);

  if (plan.onset) {
    const consonants = CONSONANT_SOUNDS[plan.onset.symbol] ?? [plan.onset.symbol];
    const kanaConsonant = KANA_CONSONANT[plan.onset.symbol] ?? plan.onset.symbol;
    const kanaCv = ROMAJI_KANA[`${kanaConsonant}${vowelRomaji(plan.vowel)}`];

    for (const consonant of consonants) {
      for (const vowel of vowels) {
        push(`${consonant}${vowel}`);
        push(`${consonant} ${vowel}`);
        push(`${consonant}_${vowel}`);
        push(`- ${consonant}${vowel}`);
      }
    }

    if (kanaCv) {
      push(kanaCv);
      push(`- ${kanaCv}`);
      push(`_${kanaCv}`);
    }

    if (plan.onset.cluster) {
      const clusterConsonants = CONSONANT_SOUNDS[plan.onset.cluster] ?? [plan.onset.cluster];
      const firstConsonants = consonants;
      for (const first of firstConsonants) {
        for (const second of clusterConsonants) {
          push(`${first}${second}`);
          push(`- ${first}${second}`);
          for (const vowel of vowels) {
            push(`${first}${second}${vowel}`);
            push(`${second}${vowel}`);
            push(`${first} ${second} ${vowel}`);
          }
        }
      }
    }

    if (plan.glide) {
      const glideConsonants = plan.glide === 'i' ? ['j', 'y'] : plan.glide === 'u' ? ['w'] : [];
      for (const consonant of consonants) {
        for (const glideConsonant of glideConsonants) {
          const glideSound = glideConsonant === 'j' ? 'j' : 'w';
          push(`${consonant}${glideSound}${vowelRomaji(plan.vowel)}`);
          push(`${consonant}${glideSound}`);
        }
      }
    }
  }

  for (const vowel of vowels) {
    push(`- ${vowel}`);
    push(vowel);
    push(`_${vowel}`);
    push(`${vowel} -`);
  }

  const kanaVowel = vowelKana(plan.vowel);
  push(`- ${kanaVowel}`);
  push(kanaVowel);

  return out;
}

export class SampleVoiceBank {
  readonly id: string;
  readonly name: string;
  readonly fileName: string;
  aliasCount: number;
  wavCount: number;

  private readonly archive: VoiceArchive;
  private entries: OtoEntry[] | null = null;
  private aliasMap = new Map<string, OtoEntry[]>();
  private fallbackEntry: OtoEntry | null = null;
  private readonly decoded = new Map<string, DecodedSample>();
  private readonly failed = new Set<string>();
  private readonly pending = new Map<string, Promise<DecodedSample | null>>();
  private parsePromise: Promise<void> | null = null;

  constructor(
    id: string,
    name: string,
    fileName: string,
    archive: VoiceArchive,
    aliasCount = 0,
    wavCount = 0,
  ) {
    this.id = id;
    this.name = name;
    this.fileName = fileName;
    this.archive = archive;
    this.aliasCount = aliasCount;
    this.wavCount = wavCount;
  }

  async load(): Promise<{ aliasCount: number; wavCount: number }> {
    await this.ensureParsed();
    return { aliasCount: this.aliasCount, wavCount: this.wavCount };
  }

  async prepare(notes: Note[]): Promise<void> {
    await this.ensureParsed();
    const files = new Map<string, OtoEntry>();
    for (const note of notes) {
      const entry = this.findEntry(note.lyric, note.pitch) ?? this.fallbackEntry;
      if (entry) files.set(entry.file, entry);
    }
    if (this.fallbackEntry) files.set(this.fallbackEntry.file, this.fallbackEntry);
    const list = [...files.values()];
    for (let i = 0; i < list.length; i += 4) {
      await Promise.all(list.slice(i, i + 4).map((entry) => this.ensureSample(entry)));
    }
  }

  pick(lyric: string, midi: number): SelectedSample | null {
    const entries = this.entries ?? [];
    if (entries.length === 0) return null;
    let entry = this.findEntry(lyric, midi) ?? this.fallbackEntry;
    if (!entry) return null;
    let sample = this.decoded.get(entry.file);
    if (!sample) {
      const fallback = this.fallbackEntry ? this.decoded.get(this.fallbackEntry.file) : undefined;
      if (fallback && this.fallbackEntry) {
        entry = this.fallbackEntry;
        sample = fallback;
      } else {
        for (const candidate of entries) {
          const decoded = this.decoded.get(candidate.file);
          if (decoded) {
            entry = candidate;
            sample = decoded;
            break;
          }
        }
      }
    }
    return sample ? { entry, sample } : null;
  }

  private async ensureParsed(): Promise<void> {
    if (this.entries) return;
    if (!this.parsePromise) {
      this.parsePromise = this.parse().catch((error: unknown) => {
        this.parsePromise = null;
        throw error;
      });
    }
    await this.parsePromise;
  }

  private async parse(): Promise<void> {
    const files = await this.archive.list();
    const wavs = files.filter(
      (path) =>
        /\.wav$/i.test(path) &&
        !/(^|\/)__MACOSX\//i.test(path) &&
        !/(^|\/)\._/.test(path),
    );
    const otoFiles = files.filter(
      (path) => /(^|\/)oto\.ini$/i.test(path) && !/(^|\/)__MACOSX\//i.test(path),
    );
    if (wavs.length === 0) {
      throw new Error('No WAV samples were found in this voicebank.');
    }

    const basenameMap = new Map<string, string>();
    for (const path of wavs) {
      const base = path.split('/').pop()?.toLowerCase();
      if (base && !basenameMap.has(base)) basenameMap.set(base, path);
    }

    const entries: OtoEntry[] = [];
    const matchedFiles = new Set<string>();
    for (const otoPath of otoFiles) {
      let text: string;
      try {
        text = decodeText(await this.archive.extract(otoPath));
      } catch {
        continue;
      }
      const lines = parseOtoLines(text);
      if (lines.length === 0) continue;
      const folder = otoPath.includes('/') ? otoPath.slice(0, otoPath.lastIndexOf('/')) : '';
      const folderMidi = parsePitchFromFolder(folder);
      for (const line of lines) {
        let wav: ArchiveEntry | undefined;
        const relative = normalizeArchivePath(folder ? `${folder}/${line.wavName}` : line.wavName);
        if (relative) wav = this.archive.find(relative);
        if (!wav) {
          const base = line.wavName.replace(/\\/g, '/').split('/').pop()?.toLowerCase();
          const fallbackPath = base ? basenameMap.get(base) : undefined;
          if (fallbackPath) wav = this.archive.find(fallbackPath);
        }
        if (!wav) continue;
        const aliasKey = normalizeAlias(line.alias);
        if (!aliasKey) continue;
        matchedFiles.add(wav.path);
        entries.push({
          alias: line.alias,
          aliasKey,
          file: wav.path,
          offset: line.offset,
          consonant: line.consonant,
          cutoff: line.cutoff,
          preutterance: line.preutterance,
          overlap: line.overlap,
          folderMidi,
        });
      }
    }

    // Improper banks may have no oto.ini, a partial oto.ini, or an oto.ini that
    // does not match the WAV names. Build aliases from the WAV names instead.
    if (entries.length === 0) {
      entries.push(...createAutoEntries(wavs));
    } else {
      const unreferenced = wavs.filter((path) => !matchedFiles.has(path));
      if (unreferenced.length > 0) entries.push(...createAutoEntries(unreferenced));
    }
    if (entries.length === 0) {
      throw new Error('This voicebank has no files that can be used as singing samples.');
    }

    this.aliasMap = new Map();
    for (const entry of entries) {
      const group = this.aliasMap.get(entry.aliasKey);
      if (group) group.push(entry);
      else this.aliasMap.set(entry.aliasKey, [entry]);
    }
    this.entries = entries;
    this.aliasCount = this.aliasMap.size;
    this.wavCount = new Set(entries.map((entry) => entry.file)).size;
    this.fallbackEntry =
      this.findEntry('a', 60) ?? this.findEntry('la', 60) ?? entries[0] ?? null;
  }

  private findEntry(lyric: string, midi: number): OtoEntry | null {
    for (const key of buildCandidateKeys(lyric)) {
      const group = this.aliasMap.get(key);
      if (group && group.length > 0) return this.chooseEntry(group, midi);
    }
    return null;
  }

  private chooseEntry(group: OtoEntry[], midi: number): OtoEntry {
    let best = group[0];
    let bestDistance = Number.POSITIVE_INFINITY;
    let foundFolderPitch = false;
    for (const entry of group) {
      if (entry.folderMidi === null) continue;
      foundFolderPitch = true;
      const distance = Math.abs(entry.folderMidi - midi);
      if (distance < bestDistance) {
        best = entry;
        bestDistance = distance;
      }
    }
    if (!foundFolderPitch) return group[0];
    return best;
  }

  private ensureSample(entry: OtoEntry): Promise<DecodedSample | null> {
    const cached = this.decoded.get(entry.file);
    if (cached) return Promise.resolve(cached);
    if (this.failed.has(entry.file)) return Promise.resolve(null);
    const running = this.pending.get(entry.file);
    if (running) return running;

    const promise = (async () => {
      try {
        const wavEntry = this.archive.find(entry.file);
        if (!wavEntry) throw new Error('Missing WAV.');
        const bytes = await this.archive.extract(wavEntry);
        const wav = decodeWav(bytes);
        const duration = wav.data.length / wav.sampleRate;
        // Reduce background noise before the sample is measured or played.
        const cleaned = denoiseSample(wav.data, wav.sampleRate);
        if (entry.auto) {
          const active = findActiveRange(cleaned, wav.sampleRate);
          if (active) {
            for (const candidate of this.entries ?? []) {
              if (candidate.file === entry.file && candidate.auto) {
                candidate.offset = Math.max(0, active.startSec - 0.01);
                candidate.cutoff = Math.min(duration, active.endSec + 0.02);
              }
            }
          }
        }
        const { startSec, endSec } = otoRange(entry, duration);
        const baseMidi = detectBaseMidi(cleaned, wav.sampleRate, startSec, endSec);
        const gain = computeGain(
          cleaned,
          Math.floor(startSec * wav.sampleRate),
          Math.floor(endSec * wav.sampleRate),
        );
        const sample: DecodedSample = {
          sampleRate: wav.sampleRate,
          data: cleaned,
          gain,
          baseMidi,
        };
        this.decoded.set(entry.file, sample);
        return sample;
      } catch {
        this.failed.add(entry.file);
        return null;
      } finally {
        this.pending.delete(entry.file);
      }
    })();

    this.pending.set(entry.file, promise);
    return promise;
  }
}

function colorForId(id: string): readonly [string, string] {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  return IMPORT_COLORS[hash % IMPORT_COLORS.length];
}

export function makeImportedVoiceProfile(
  bank: SampleVoiceBank,
  counts: { aliasCount: number; wavCount: number },
): VoiceProfile {
  const [color, rgb] = colorForId(bank.id);
  return {
    id: bank.id,
    name: bank.name.slice(0, 40),
    badge: 'IMPORTED',
    title: 'UTAU / OpenUtau voicebank',
    blurb: `${counts.aliasCount} aliases · ${counts.wavCount} WAVs`,
    color,
    rgb,
    lite: false,
    imported: true,
    bank,
    formantScale: 0.97,
    tiltHz: 430,
    maxHz: 9800,
    level: 0.96,
    breathBase: 0.28,
    attack: 0.034,
    release: 0.085,
    vibratoCents: 23,
    vibratoRate: 5.25,
    vibratoDelay: 0.16,
    vibratoRamp: 0.2,
  };
}

export interface ImportedVoiceRecord {
  id: string;
  name: string;
  fileName: string;
  importedAt: number;
  aliasCount: number;
  wavCount: number;
  /** Original archive bytes. Older saved records keep ZIP data in this field. */
  zip: ArrayBuffer;
}

export interface ImportedVoiceResult {
  voice: VoiceProfile;
  bank: SampleVoiceBank;
  record: ImportedVoiceRecord;
  aliasCount: number;
  wavCount: number;
}

export async function importVoicebankFile(file: File): Promise<ImportedVoiceResult> {
  if (file.size < 22) throw new Error('That file is empty.');

  let buffer: ArrayBuffer;
  try {
    buffer = await file.arrayBuffer();
  } catch {
    throw new Error('The device could not load this file. It may be too large for free memory.');
  }
  const archive = await openVoiceArchive(buffer, file.name);
  // Load the file list first, then find() works for both ZIP and RAR files.
  const archiveFiles = await archive.list();
  const fallbackName = file.name.replace(/\.(zip|rar)$/i, '').trim() || 'Imported voice';
  let name = fallbackName;

  // character.txt may sit in a subfolder in less tidy banks.
  const characterPath =
    archiveFiles.find((path) => path.toLowerCase() === 'character.txt') ??
    archiveFiles
      .filter(
        (path) => /(^|\/)character\.txt$/i.test(path) && !/(^|\/)__MACOSX\//i.test(path),
      )
      .sort((a, b) => a.split('/').length - b.split('/').length)[0];
  const character = characterPath ? archive.find(characterPath) : undefined;
  if (character) {
    try {
      const text = decodeText(await archive.extract(character));
      const match = text.match(/^\s*name\s*=\s*(.+)$/im);
      if (match && match[1].trim()) name = match[1].trim().slice(0, 40);
    } catch {
      // The name in character.txt is optional.
    }
  }

  const id = `imported-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const bank = new SampleVoiceBank(id, name, file.name, archive);
  const counts = await bank.load();
  const voice = makeImportedVoiceProfile(bank, counts);
  const record: ImportedVoiceRecord = {
    id,
    name,
    fileName: file.name,
    importedAt: Date.now(),
    aliasCount: counts.aliasCount,
    wavCount: counts.wavCount,
    zip: buffer,
  };
  return { voice, bank, record, ...counts };
}

const DB_NAME = 'lumavox-voicebanks';
const STORE_NAME = 'voicebanks';

function openVoiceDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('Voice storage is not available here.'));
      return;
    }
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Could not open voice storage.'));
  });
}

export async function saveImportedVoice(record: ImportedVoiceRecord): Promise<void> {
  const db = await openVoiceDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Could not save the voice.'));
      tx.onabort = () => reject(tx.error ?? new Error('Could not save the voice.'));
    });
  } finally {
    db.close();
  }
}

export async function loadImportedVoices(): Promise<VoiceProfile[]> {
  try {
    const db = await openVoiceDb();
    const records = await new Promise<ImportedVoiceRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const request = tx.objectStore(STORE_NAME).getAll();
      request.onsuccess = () => resolve(request.result as ImportedVoiceRecord[]);
      request.onerror = () => reject(request.error ?? new Error('Could not read voice storage.'));
    });
    db.close();
    const voices = await Promise.all(
      records
        .sort((a, b) => a.importedAt - b.importedAt)
        .map(async (record) => {
          try {
            const archive = await openVoiceArchive(record.zip, record.fileName);
            const bank = new SampleVoiceBank(
              record.id,
              record.name,
              record.fileName,
              archive,
              record.aliasCount,
              record.wavCount,
            );
            return makeImportedVoiceProfile(bank, {
              aliasCount: record.aliasCount,
              wavCount: record.wavCount,
            });
          } catch {
            return null;
          }
        }),
    );
    return voices.filter((voice): voice is VoiceProfile => voice !== null);
  } catch {
    return [];
  }
}

export async function deleteImportedVoice(id: string): Promise<void> {
  try {
    const db = await openVoiceDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Could not remove the voice.'));
      tx.onabort = () => reject(tx.error ?? new Error('Could not remove the voice.'));
    });
    db.close();
  } catch {
    // Removing the in-memory voice still works when storage is unavailable.
  }
}

export function renderSampleNote(
  out: Float32Array,
  note: Note,
  bank: SampleVoiceBank,
  targetMidi: number,
  layerGain: number,
  sr: number,
): boolean {
  const selected = bank.pick(note.lyric, targetMidi);
  if (!selected) return false;
  const { entry, sample } = selected;
  const { data, sampleRate } = sample;
  const { startSec, endSec } = otoRange(entry, data.length / sampleRate);
  const rate = clamp(midiToFreq(targetMidi) / midiToFreq(sample.baseMidi), 0.25, 4);
  const length = out.length;
  const fadeIn = Math.min(Math.floor(sr * 0.012), Math.floor(length * 0.2));
  const fadeOut = Math.min(Math.floor(sr * 0.05), Math.floor(length * 0.3));
  const loopStart = Math.max(
    startSec,
    Math.min(startSec + Math.max(entry.preutterance, 0.06), endSec - 0.12),
  );
  const loopEnd = Math.max(loopStart + 0.04, endSec - 0.03);
  const canLoop = loopEnd - loopStart > 0.08;
  const loopFade = 0.008;
  const gain = sample.gain * layerGain;
  let position = startSec;
  let wrapped = false;

  for (let i = 0; i < length; i += 1) {
    const index = position * sampleRate;
    const i0 = Math.floor(index);
    const fraction = index - i0;
    const a = data[i0] ?? 0;
    const b = data[i0 + 1] ?? 0;
    let envelope = 1;
    if (i < fadeIn) envelope *= smooth(i / fadeIn);
    if (i >= length - fadeOut) envelope *= smooth((length - i) / fadeOut);
    if (canLoop) {
      if (position > loopEnd - loopFade) {
        envelope *= smooth(Math.max(0, (loopEnd - position) / loopFade));
      } else if (wrapped && position < loopStart + loopFade) {
        envelope *= smooth(Math.max(0, (position - loopStart) / loopFade));
      }
    }
    out[i] += (a + (b - a) * fraction) * gain * envelope;
    position += rate / sr;
    if (canLoop && position >= loopEnd) {
      position = loopStart + ((position - loopStart) % (loopEnd - loopStart));
      wrapped = true;
    } else if (!canLoop && position >= endSec) {
      break;
    }
  }
  return true;
}

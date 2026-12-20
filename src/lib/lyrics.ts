import type { Note } from './types';

export type VowelKey = 'a' | 'e' | 'i' | 'o' | 'u' | 'uh' | 'schwa';
export type ConsonantKind = 'plosive' | 'fricative' | 'nasal' | 'liquid';

export interface ConsonantPlan {
  kind: ConsonantKind;
  symbol: string;
  /** Second sound in an s + stop cluster, such as "st" in "star". */
  cluster?: string | null;
}

export interface SyllablePlan {
  onset: ConsonantPlan | null;
  vowel: VowelKey;
  glide?: VowelKey;
  coda: ConsonantPlan | null;
}

type VowelShape = [VowelKey, VowelKey?];

const VOWEL_SHAPES: Record<string, VowelShape> = {
  a: ['a'],
  e: ['e'],
  i: ['i'],
  o: ['o'],
  u: ['u'],
  y: ['i'],
  aa: ['a'],
  ee: ['i'],
  ea: ['i'],
  ie: ['i'],
  ei: ['e', 'i'],
  ey: ['e', 'i'],
  ai: ['e', 'i'],
  ay: ['e', 'i'],
  oo: ['u'],
  ou: ['a', 'u'],
  ow: ['a', 'u'],
  oa: ['o', 'u'],
  oe: ['o', 'u'],
  ue: ['u'],
  ui: ['u'],
  ew: ['u'],
  eu: ['u'],
  oi: ['o', 'i'],
  oy: ['o', 'i'],
  au: ['o'],
  aw: ['o'],
  uy: ['a', 'i'],
};

/** Words whose spelling hides the vowel sound. */
const WHOLE_WORD_SHAPES: Record<string, VowelShape> = {
  the: ['schwa'],
  a: ['schwa'],
  to: ['u'],
  do: ['u'],
  who: ['u'],
  you: ['u'],
  through: ['u'],
  i: ['a', 'i'],
  my: ['a', 'i'],
  by: ['a', 'i'],
  why: ['a', 'i'],
  fly: ['a', 'i'],
  try: ['a', 'i'],
  cry: ['a', 'i'],
  dry: ['a', 'i'],
  sky: ['a', 'i'],
  spy: ['a', 'i'],
  shy: ['a', 'i'],
  high: ['a', 'i'],
  sigh: ['a', 'i'],
  rhy: ['i'],
  oh: ['o', 'u'],
  me: ['i'],
  be: ['i'],
  he: ['i'],
  we: ['i'],
  she: ['i'],
  see: ['i'],
  sea: ['i'],
};

/** Handy splits for common English words. Users can also add hyphens themselves. */
const SYLLABLE_HINTS: Record<string, string> = {
  every: 'ev-ery',
  everyone: 'ev-ery-one',
  everything: 'ev-ery-thing',
  forever: 'for-ev-er',
  starlight: 'star-light',
  tonight: 'to-night',
  calling: 'call-ing',
  falling: 'fall-ing',
  rising: 'ris-ing',
  shining: 'shin-ing',
  singing: 'sing-ing',
  music: 'mu-sic',
  signal: 'sig-nal',
  before: 'be-fore',
  because: 'be-cause',
  hello: 'hel-lo',
  into: 'in-to',
  open: 'o-pen',
  over: 'o-ver',
  only: 'on-ly',
  baby: 'ba-by',
  honey: 'hon-ey',
  happy: 'hap-py',
  story: 'sto-ry',
  morning: 'morn-ing',
  evening: 'eve-ning',
  wonder: 'won-der',
  beautiful: 'beau-ti-ful',
  together: 'to-geth-er',
  believe: 'be-lieve',
  dreamer: 'dream-er',
  melody: 'mel-o-dy',
  harmony: 'har-mo-ny',
  desire: 'de-sire',
  fire: 'fi-re',
  higher: 'high-er',
  power: 'pow-er',
  flower: 'flow-er',
  maybe: 'may-be',
  maybe_not: 'may-be-not',
};

function cleanWord(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z]/g, '');
}

function onsetFromLetters(letters: string, following = ''): ConsonantPlan | null {
  let raw = letters;
  if (!raw) return null;

  if (/^qu(?=[aeiou])/.test(raw)) return { kind: 'plosive', symbol: 'k' };
  if (/^(kn|gn)/.test(raw)) raw = raw.slice(1);
  if (/^wr/.test(raw)) raw = `r${raw.slice(2)}`;
  if (/^wh/.test(raw)) raw = `w${raw.slice(2)}`;
  if (/^rh/.test(raw)) raw = `r${raw.slice(2)}`;
  if (/^ps/.test(raw)) raw = `s${raw.slice(2)}`;
  if (/^pn/.test(raw)) raw = `n${raw.slice(2)}`;
  if (!raw) return null;

  // "st", "sp" and "sk" start with a hiss, then a small burst.
  if (raw.length >= 2 && raw[0] === 's' && 'ptk'.includes(raw[1])) {
    return { kind: 'fricative', symbol: 's', cluster: raw[1] };
  }

  const digraph = raw.slice(0, 2);
  if (digraph === 'sh') return { kind: 'fricative', symbol: 'sh' };
  if (digraph === 'ch') return { kind: 'fricative', symbol: 'ch' };
  if (digraph === 'th') return { kind: 'fricative', symbol: 'th' };
  if (digraph === 'ph') return { kind: 'fricative', symbol: 'f' };

  const first = raw[0];
  const second = raw[1] ?? '';
  // A lone c or g is soft before e, i or y: city, cent, gem. A cluster keeps its hard sound: cry, glow.
  const softSound = raw.length === 1 ? 'eiy'.includes(following) : 'eiy'.includes(second);
  if (first === 'c') {
    return softSound ? { kind: 'fricative', symbol: 's' } : { kind: 'plosive', symbol: 'k' };
  }
  if (first === 'g') {
    return softSound ? { kind: 'fricative', symbol: 'j' } : { kind: 'plosive', symbol: 'g' };
  }
  if ('ptk'.includes(first)) return { kind: 'plosive', symbol: first };
  if ('bd'.includes(first)) return { kind: 'plosive', symbol: first };
  if ('fhvsz'.includes(first)) return { kind: 'fricative', symbol: first };
  if (first === 'j') return { kind: 'fricative', symbol: 'j' };
  if (first === 'x') return { kind: 'fricative', symbol: 's' };
  if ('mn'.includes(first)) return { kind: 'nasal', symbol: first };
  if ('lrwy'.includes(first)) return { kind: 'liquid', symbol: first };
  if (first === 'q') return { kind: 'plosive', symbol: 'k' };
  return null;
}

function codaFromLetters(letters: string): ConsonantPlan | null {
  if (!letters) return null;
  const raw = letters.replace(/[^a-z]/g, '');
  if (!raw) return null;

  if (raw.startsWith('ng') || raw.endsWith('ng')) return { kind: 'nasal', symbol: 'ng' };
  if (raw[0] === 'm') return { kind: 'nasal', symbol: 'm' };
  if (raw[0] === 'n') return { kind: 'nasal', symbol: 'n' };

  if (/(sh|ch|s|z|x|ce|se)$/.test(raw)) return { kind: 'fricative', symbol: 's' };
  if (/(th|f)$/.test(raw)) return { kind: 'fricative', symbol: 'f' };
  if (raw.endsWith('v')) return { kind: 'fricative', symbol: 'v' };

  if (raw.includes('r')) return { kind: 'liquid', symbol: 'r' };
  if (raw.includes('l')) return { kind: 'liquid', symbol: 'l' };

  const last = raw[raw.length - 1];
  if ('ptkbdg'.includes(last)) return { kind: 'plosive', symbol: last };
  if (last === 'c') return { kind: 'plosive', symbol: 'k' };
  return null;
}

/**
 * Turn one written syllable into a small sound plan: start consonant, vowel
 * (plus an optional glide), and end consonant.
 */
export function parseSyllable(input: string): SyllablePlan {
  let word = cleanWord(input);
  if (!word) return { onset: null, vowel: 'a', coda: null };
  if (word === 'y') return { onset: null, vowel: 'i', coda: null };
  if (/^qu(?=[aeiou])/.test(word)) word = `kw${word.slice(2)}`;

  // Find the first vowel group. Letter Y counts as a vowel away from the start.
  let vowelStart = -1;
  for (let i = 0; i < word.length; i += 1) {
    if ('aeiou'.includes(word[i])) {
      vowelStart = i;
      break;
    }
  }
  if (vowelStart === -1) {
    const yIndex = word.indexOf('y', 1);
    if (yIndex > 0) vowelStart = yIndex;
  }
  if (vowelStart === -1) {
    const letters = word.replace(/[aeiou]/g, '');
    return { onset: onsetFromLetters(letters), vowel: 'uh', coda: null };
  }

  let vowelEnd = vowelStart + 1;
  if ('aeiou'.includes(word[vowelStart])) {
    while (vowelEnd < word.length && 'aeiou'.includes(word[vowelEnd])) vowelEnd += 1;
    if (
      vowelEnd < word.length &&
      word[vowelEnd] === 'y' &&
      (vowelEnd + 1 >= word.length || !'aeiou'.includes(word[vowelEnd + 1]))
    ) {
      vowelEnd += 1;
    }
  }

  let group = word.slice(vowelStart, vowelEnd);
  let codaLetters = word.slice(vowelEnd);
  let shape: VowelShape | undefined = WHOLE_WORD_SHAPES[word];
  let isIgh = false;
  let silentE = false;

  // "igh" sounds like the long i in light, night and high.
  if (!shape && word.startsWith('igh', vowelStart)) {
    group = 'igh';
    codaLetters = word.slice(vowelStart + 3);
    isIgh = true;
  }

  // A silent e at the end makes the vowel long: name, shine, more.
  if (
    !shape &&
    !isIgh &&
    /^[aeiou]$/.test(group) &&
    word.length > 2 &&
    /^[bcdfghjklmnpqrstvwxz]e$/.test(codaLetters)
  ) {
    silentE = true;
    codaLetters = codaLetters[0];
  }

  if (!shape) {
    if (isIgh) shape = ['a', 'i'];
    else if (silentE) {
      if (group === 'a') shape = ['e', 'i'];
      else if (group === 'e') shape = ['i'];
      else if (group === 'i') shape = ['a', 'i'];
      else if (group === 'o') shape = ['o', 'u'];
      else shape = ['u'];
    } else if (group === 'a' && /^(ll|lk|ld|lt|lf|lm)/.test(codaLetters)) {
      shape = ['o']; // call, talk, fall
    } else if (group === 'e' && codaLetters === '' && word.length > 1) {
      shape = ['i']; // me, we, be
    } else if (group === 'o' && codaLetters === '' && word.length <= 3) {
      shape = ['o', 'u']; // go, so, no
    } else if (group === 'y') {
      // A short word that ends in y usually has the long i sound: sky, my, fly.
      const hasEarlierVowel = /[aeiou]/.test(word.slice(0, vowelStart));
      const shortWord = word.length <= 5 && !codaLetters && !hasEarlierVowel;
      shape = shortWord ? ['a', 'i'] : ['i'];
    } else {
      shape = VOWEL_SHAPES[group] ?? VOWEL_SHAPES[group[0]] ?? ['uh'];
    }
  }

  if (!shape) shape = ['uh'];

  return {
    onset: onsetFromLetters(word.slice(0, vowelStart), word[vowelStart] ?? ''),
    vowel: shape[0],
    glide: shape[1],
    coda: codaFromLetters(codaLetters),
  };
}

function syllableSpans(word: string): Array<[number, number]> {
  const spans: Array<[number, number]> = [];
  let i = 0;
  while (i < word.length) {
    const char = word[i];
    if ('aeiou'.includes(char)) {
      let end = i + 1;
      while (end < word.length && 'aeiou'.includes(word[end])) end += 1;
      if (
        end < word.length &&
        word[end] === 'y' &&
        (end + 1 >= word.length || !'aeiou'.includes(word[end + 1]))
      ) {
        end += 1;
      }
      spans.push([i, end]);
      i = end;
    } else if (char === 'y' && i > 0) {
      const next = word[i + 1] ?? '';
      if (next === '' || !'aeiou'.includes(next)) spans.push([i, i + 1]);
      i += 1;
    } else {
      i += 1;
    }
  }

  // Drop a silent final e when another vowel comes before it: name, shine.
  if (spans.length >= 2 && word.endsWith('e')) {
    const last = spans[spans.length - 1];
    if (last[0] === word.length - 1 && last[1] === word.length) spans.pop();
  }
  return spans;
}

function splitWord(word: string): string[] {
  if (word.length <= 3) return [word];
  const hint = SYLLABLE_HINTS[word];
  if (hint) return hint.split('-');

  const spans = syllableSpans(word);
  if (spans.length <= 1) return [word];

  const boundaries: number[] = [0];
  for (let k = 0; k < spans.length - 1; k += 1) {
    const [, leftEnd] = spans[k];
    const [rightStart, rightEnd] = spans[k + 1];
    const between = word.slice(leftEnd, rightStart);
    let boundary: number;

    const finalY =
      rightStart === word.length - 1 &&
      rightEnd === word.length &&
      word[word.length - 1] === 'y' &&
      rightEnd - rightStart === 1;

    if (finalY && between.length >= 1) {
      // hap-py, ba-by, sto-ry
      boundary = rightStart - 1;
    } else if (between.length <= 1) {
      // "music" becomes mus-ic here; the hints above keep common words natural.
      boundary = rightStart;
    } else {
      // Split a consonant cluster down the middle: sig-nal, star-light.
      boundary = leftEnd + Math.floor(between.length / 2);
    }
    boundaries.push(Math.max(boundaries[boundaries.length - 1] + 1, boundary));
  }
  boundaries.push(word.length);

  const parts: string[] = [];
  for (let k = 0; k < boundaries.length - 1; k += 1) {
    const part = word.slice(boundaries[k], boundaries[k + 1]);
    if (part) parts.push(part);
  }
  return parts.length ? parts : [word];
}

/** Split a line into one token per sung syllable. Hyphens force a break. */
export function splitLyricLine(text: string): string[] {
  const words = text
    .toLowerCase()
    .replace(/['\u2019]/g, '')
    .replace(/[^a-z\s-]/g, ' ')
    .split(/\s+/)
    .filter((word) => /[a-z]/.test(word));

  const tokens: string[] = [];
  for (const word of words) {
    if (word.includes('-')) {
      for (const part of word.split('-')) {
        const clean = cleanWord(part);
        if (clean) tokens.push(clean);
      }
    } else {
      tokens.push(...splitWord(cleanWord(word)));
    }
  }
  return tokens;
}

export interface FitResult {
  notes: Note[];
  assigned: number;
  extra: number;
  unfilled: number;
}

/** Spread lyric tokens over notes in time order. Extra notes keep their lyrics. */
export function fitLyrics(text: string, notes: Note[]): FitResult {
  const tokens = splitLyricLine(text);
  const sorted = [...notes].sort((a, b) => a.start - b.start || a.pitch - b.pitch);
  const updated = new Map<string, Note>();
  sorted.forEach((note, index) => {
    if (index < tokens.length) updated.set(note.id, { ...note, lyric: tokens[index] });
  });
  return {
    notes: notes.map((note) => updated.get(note.id) ?? note),
    assigned: Math.min(tokens.length, notes.length),
    extra: Math.max(0, tokens.length - notes.length),
    unfilled: Math.max(0, notes.length - tokens.length),
  };
}

export { cleanWord };

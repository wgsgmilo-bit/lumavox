import type { Note } from '../lib/types';

export const DEMO_NAME = 'Daisy Bell Meets Hello Ma Baby';
export const DEMO_BPM = 126;
export const DEMO_VOICE_ID = 'luma';
export const DEMO_LYRIC_TEXT =
  "Dai-sy, Dai-sy, give me your an-swer do / I'm half cra-zy, all for the love of you / Hel-lo, ma ba-by, Hel-lo, ma hon-ey, Hel-lo, ma rag-time gal";

const rows: Array<[string, number, number, number]> = [
  // Bars 1-2 · Daisy Bell: "Daisy, Daisy, give me your answer do"
  ['dai', 74, 0, 0.75],
  ['sy', 71, 0.75, 0.75],
  ['dai', 67, 1.5, 0.75],
  ['sy', 62, 2.25, 0.75],
  ['give', 64, 3, 0.5],
  ['me', 66, 3.5, 0.5],
  ['your', 67, 4, 0.5],
  ['an', 64, 4.5, 0.5],
  ['swer', 67, 5, 0.5],
  ['do', 62, 5.5, 2.5],

  // Bars 3-4 · Daisy Bell: "I'm half crazy, all for the love of you"
  ["i'm", 69, 8, 0.75],
  ['half', 74, 8.75, 0.75],
  ['cra', 71, 9.5, 0.75],
  ['zy', 67, 10.25, 0.75],
  ['all', 64, 11, 0.5],
  ['for', 66, 11.5, 0.5],
  ['the', 67, 12, 0.5],
  ['love', 69, 12.5, 0.5],
  ['of', 71, 13, 0.5],
  ['you', 69, 13.5, 2.5],

  // Bars 5-6 · Hello! Ma Baby: "Hello, ma baby, hello, ma honey"
  ['hel', 72, 16, 0.75],
  ['lo', 74, 16.75, 0.75],
  ['ma', 72, 17.5, 0.5],
  ['ba', 74, 18, 0.75],
  ['by', 72, 18.75, 1.25],
  ['hel', 69, 20, 0.75],
  ['lo', 70, 20.75, 0.75],
  ['ma', 69, 21.5, 0.5],
  ['hon', 70, 22, 0.75],
  ['ey', 69, 22.75, 1.25],

  // Bars 7-8 · Hello! Ma Baby: "Hello, ma ragtime gal"
  ['hel', 67, 24, 0.75],
  ['lo', 69, 24.75, 0.75],
  ['ma', 67, 25.5, 0.5],
  ['rag', 69, 26, 0.75],
  ['time', 67, 26.75, 1.25],
  ['gal', 62, 28, 3.25],
];

export const DEMO_NOTES: Note[] = rows.map(([lyric, pitch, start, dur], index) => ({
  id: `demo-${index + 1}`,
  lyric,
  pitch,
  start,
  dur,
}));

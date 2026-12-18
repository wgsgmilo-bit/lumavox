import type { Note } from '../lib/types';

export const DEMO_NAME = 'Starlight Signal';
export const DEMO_BPM = 112;
export const DEMO_VOICE_ID = 'luma';
export const DEMO_LYRIC_TEXT =
  'star-light sig-nal, call-ing out your name / feel the mu-sic ris-ing, let it light the sky / ev-ery voice can shine to-night, oh-oh-oh / star-light sig-nal, we will sing for ev-er more';

const rows: Array<[string, number, number, number]> = [
  // Bars 1-2 · "Starlight signal, calling out your name"
  ['star', 67, 0, 0.75],
  ['light', 69, 0.75, 0.75],
  ['sig', 72, 1.5, 0.75],
  ['nal', 74, 2.25, 0.75],
  ['call', 76, 3, 1],
  ['ing', 74, 4, 0.75],
  ['out', 72, 5, 0.5],
  ['your', 74, 5.5, 0.5],
  ['name', 76, 6, 2],

  // Bars 3-4 · "Feel the music rising, let it light the sky"
  ['feel', 67, 8, 0.5],
  ['the', 69, 8.5, 0.5],
  ['mu', 72, 9, 0.5],
  ['sic', 74, 9.5, 0.5],
  ['ris', 76, 10, 0.5],
  ['ing', 77, 10.5, 0.75],
  ['let', 76, 11.5, 0.5],
  ['it', 74, 12, 0.5],
  ['light', 72, 12.5, 0.5],
  ['the', 74, 13.25, 0.5],
  ['sky', 76, 14, 2],

  // Bars 5-6 · "Every voice can shine tonight, oh-oh-oh"
  ['ev', 81, 16, 0.5],
  ['ery', 79, 16.5, 0.5],
  ['voice', 76, 17, 0.75],
  ['can', 74, 18, 0.5],
  ['shine', 76, 18.5, 0.75],
  ['to', 79, 19.5, 0.5],
  ['night', 76, 20, 2],
  ['oh', 79, 22.25, 0.5],
  ['oh', 76, 22.75, 0.5],
  ['oh', 74, 23.5, 0.5],

  // Bars 7-8 · "Starlight signal, we will sing for ever more"
  ['star', 72, 24, 0.5],
  ['light', 74, 24.5, 0.5],
  ['sig', 76, 25, 0.5],
  ['nal', 77, 25.5, 0.75],
  ['we', 79, 26.5, 0.5],
  ['will', 77, 27, 0.5],
  ['sing', 76, 27.5, 0.5],
  ['for', 74, 28, 0.5],
  ['ev', 76, 28.5, 0.5],
  ['er', 74, 29, 0.5],
  ['more', 72, 29.5, 2.5],
];

export const DEMO_NOTES: Note[] = rows.map(([lyric, pitch, start, dur], index) => ({
  id: `demo-${index + 1}`,
  lyric,
  pitch,
  start,
  dur,
}));


import { DEMO_BPM, DEMO_LYRIC_TEXT, DEMO_NOTES } from '../src/data/demo';
import { VOICES } from '../src/data/voices';
import { CATALOG_SINGER_COUNT, CATALOG_VARIANT_COUNT } from '../src/data/catalog';
import { BACKING_TRACKS, LITE_BACKING_TRACKS } from '../src/lib/backing';
import { fitLyrics, parseSyllable, splitLyricLine } from '../src/lib/lyrics';
import { DEFAULT_TWEAKS, midiToName, TAIL_SECONDS, beatsToSeconds, TOTAL_BEATS } from '../src/lib/music';
import { renderSong } from '../src/lib/synth';
import { encodeWav } from '../src/lib/wav';

function fail(message: string): never {
  console.error(`FAIL: ${message}`);
  process.exit(1);
}

if (VOICES.length !== 1 || VOICES[0].id !== 'luma') {
  fail('Luma must be the only built-in voice.');
}
if (CATALOG_SINGER_COUNT < 100 || CATALOG_VARIANT_COUNT < 300) {
  fail('The GitHub voice catalog is missing or incomplete.');
}
if (LITE_BACKING_TRACKS.length !== 2 || BACKING_TRACKS.length !== 4) {
  fail('Backing track lists do not match the edition limits.');
}
console.log(
  `catalog: ${CATALOG_SINGER_COUNT} singers, ${CATALOG_VARIANT_COUNT} variants; backing tracks: ${BACKING_TRACKS.length} (lite ${LITE_BACKING_TRACKS.length})`,
);

const tokens = splitLyricLine(DEMO_LYRIC_TEXT);
console.log(`demo syllables: ${tokens.length} (notes: ${DEMO_NOTES.length})`);
if (tokens.length !== DEMO_NOTES.length) fail('Hyphenated demo lyric does not line up with the demo melody.');

const plainText =
  'Starlight signal, calling out your name. Feel the music rising, let it light the sky. Every voice can shine tonight, oh-oh-oh. Starlight signal, we will sing for ever more.';
const plainTokens = splitLyricLine(plainText);
console.log(`plain-text syllables: ${plainTokens.length}`);
if (plainTokens.length !== DEMO_NOTES.length) {
  console.log(plainTokens.join(' '));
  fail('Automatic syllable splitting changed the demo syllable count.');
}

const fitted = fitLyrics(plainText, DEMO_NOTES);
console.log(`fit check: assigned=${fitted.assigned} extra=${fitted.extra} unfilled=${fitted.unfilled}`);
if (fitted.extra !== 0 || fitted.unfilled !== 0 || fitted.assigned !== DEMO_NOTES.length) {
  fail('fitLyrics did not fill every demo note.');
}

const seen = new Set<string>();
for (const note of DEMO_NOTES) {
  if (seen.has(note.lyric)) continue;
  seen.add(note.lyric);
  const plan = parseSyllable(note.lyric);
  const cons = (value: typeof plan.onset) =>
    value ? `${value.symbol}${value.cluster ? `+${value.cluster}` : ''}(${value.kind})` : '—';
  console.log(
    `  ${note.lyric.padEnd(6)} onset=${cons(plan.onset).padEnd(16)} vowel=${plan.vowel}${plan.glide ? `→${plan.glide}` : ''} coda=${cons(plan.coda)}`,
  );
}
if (parseSyllable('name').vowel !== 'e' || parseSyllable('name').glide !== 'i') fail('Silent-e rule failed for "name".');
if (parseSyllable('light').vowel !== 'a' || parseSyllable('light').glide !== 'i') fail('"igh" rule failed for "light".');
if (parseSyllable('call').vowel !== 'o') fail('"all" rule failed for "call".');

const sampleRate = 44100;
const expectedDuration = beatsToSeconds(TOTAL_BEATS, DEMO_BPM) + TAIL_SECONDS;
const signatures = new Map<string, string>();

for (const voice of VOICES) {
  const started = performance.now();
  const song = renderSong({
    notes: fitted.notes,
    bpm: DEMO_BPM,
    voice,
    tweaks: { ...DEFAULT_TWEAKS },
    harmony: voice.id === 'luma',
    sampleRate,
  });
  const elapsed = Math.round(performance.now() - started);

  let sumSquares = 0;
  let peak = 0;
  let bad = 0;
  for (let i = 0; i < song.left.length; i += 1) {
    const left = song.left[i];
    const right = song.right[i];
    if (!Number.isFinite(left) || !Number.isFinite(right)) bad += 1;
    const magnitude = Math.max(Math.abs(left), Math.abs(right));
    if (magnitude > peak) peak = magnitude;
    sumSquares += (left * left + right * right) / 2;
  }
  const rms = Math.sqrt(sumSquares / song.left.length);
  const wav = encodeWav(song);
  const wavView = new DataView(wav);
  const riff = String.fromCharCode(wavView.getUint8(0), wavView.getUint8(1), wavView.getUint8(2), wavView.getUint8(3));
  const expectedBytes = 44 + song.left.length * 4;

  console.log(
    `${voice.name.padEnd(5)} render=${String(elapsed).padStart(4)}ms duration=${song.duration.toFixed(2)}s rms=${rms.toFixed(4)} peak=${peak.toFixed(3)} wav=${wav.byteLength}B`,
  );

  if (bad > 0) fail(`${voice.name} output has ${bad} non-finite samples.`);
  if (song.duration < expectedDuration - 0.05) fail(`${voice.name} rendered too short.`);
  if (rms < 0.025) fail(`${voice.name} output is too quiet (rms ${rms}).`);
  if (peak < 0.85 || peak > 0.9001) fail(`${voice.name} was not normalized to a safe peak.`);
  if (riff !== 'RIFF' || wavView.getUint32(4, true) !== wav.byteLength - 8) fail('WAV header is malformed.');
  if (wav.byteLength !== expectedBytes) fail('WAV length is wrong.');

  let fingerprint = '';
  for (let i = 0; i < 4000; i += 1) fingerprint += Math.round(song.left[i * 17 + 2000] * 1000).toString(36) + '|';
  signatures.set(voice.id, fingerprint);
}

if (new Set(signatures.values()).size !== VOICES.length) fail('Voices sound identical in the smoke test.');

const luma = VOICES[0];
const vocalOnly = renderSong({
  notes: fitted.notes,
  bpm: DEMO_BPM,
  voice: luma,
  tweaks: { ...DEFAULT_TWEAKS },
  harmony: false,
  sampleRate,
});

for (const track of BACKING_TRACKS) {
  if (track.id === 'none') continue;
  const song = renderSong({
    notes: fitted.notes,
    bpm: DEMO_BPM,
    voice: luma,
    tweaks: { ...DEFAULT_TWEAKS },
    harmony: false,
    backingTrack: track.id,
    backingVolume: 30,
    sampleRate,
  });
  let bad = 0;
  let peak = 0;
  let difference = 0;
  for (let i = 0; i < song.left.length; i += 1) {
    if (!Number.isFinite(song.left[i]) || !Number.isFinite(song.right[i])) bad += 1;
    peak = Math.max(peak, Math.abs(song.left[i]), Math.abs(song.right[i]));
    difference += Math.abs(song.left[i] - vocalOnly.left[i]);
  }
  console.log(
    `backing ${track.id.padEnd(11)} peak=${peak.toFixed(3)} diff=${difference.toFixed(1)}`,
  );
  if (bad > 0) fail(`${track.name} has non-finite samples.`);
  if (peak < 0.85 || peak > 0.9001) fail(`${track.name} was not normalized to a safe peak.`);
  if (difference < 1) fail(`${track.name} did not change the mix.`);
}

console.log(`demo range: ${midiToName(60)}–${midiToName(83)}; all smoke checks passed.`);

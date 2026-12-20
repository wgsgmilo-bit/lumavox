import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { DEMO_BPM, DEMO_LYRIC_TEXT, DEMO_NAME, DEMO_NOTES, DEMO_VOICE_ID } from './data/demo';
import { LITE_VOICES, VOICES } from './data/voices';
import { CATALOG_SINGER_COUNT } from './data/catalog';
import {
  BACKING_TRACKS,
  DEFAULT_BACKING_TRACK,
  DEFAULT_BACKING_VOLUME,
  LITE_BACKING_TRACKS,
  isBackingTrackId,
} from './lib/backing';
import { fitLyrics, splitLyricLine } from './lib/lyrics';
import {
  DEFAULT_TWEAKS,
  MAX_BPM,
  MAX_MIDI,
  MIN_BPM,
  MIN_MIDI,
  MIN_NOTE_BEATS,
  TAIL_SECONDS,
  TOTAL_BEATS,
  beatsToSeconds,
  clamp,
  formatTime,
  snapToGrid,
  slugify,
} from './lib/music';
import { useSinger } from './hooks/useSinger';
import type { BackingTrackId, Edition, Note, NoticeTone, VoiceProfile, VoiceTweaks } from './lib/types';
import { exportSongAsWav } from './lib/export-audio';
import { Inspector } from './components/Inspector';
import { PianoRoll } from './components/PianoRoll';
import { VoicePicker } from './components/VoicePicker';
import { VoiceLibrary } from './components/VoiceLibrary';
import { VoiceImport } from './components/VoiceImport';
import {
  deleteImportedVoice,
  importVoicebankFile,
  loadImportedVoices,
  saveImportedVoice,
} from './lib/voicebank';
import {
  DownloadIcon,
  LogoMark,
  LoopIcon,
  PauseIcon,
  PencilIcon,
  PlayIcon,
  SkipBackIcon,
  SparkleIcon,
} from './components/Icons';

const EDITION: Edition = __EDITION__ === 'lite' ? 'lite' : 'full';
const IS_LITE = EDITION === 'lite';
const STORAGE_KEY = `lumavox:v1:${EDITION}`;
const LITE_TWEAKS: VoiceTweaks = { brightness: 50, breath: 50, vibrato: 50 };

interface StoredProject {
  version: 1;
  name: string;
  notes: Note[];
  bpm: number;
  voiceId: string;
  tweaks: VoiceTweaks;
  harmony: boolean;
  backingTrack: BackingTrackId;
  backingVolume: number;
  lyricText: string;
}

interface InitialState {
  name: string;
  notes: Note[];
  bpm: number;
  voiceId: string;
  tweaks: VoiceTweaks;
  harmony: boolean;
  backingTrack: BackingTrackId;
  backingVolume: number;
  lyricText: string;
}

interface Notice {
  id: number;
  tone: NoticeTone;
  message: string;
}

function cleanTweak(value: unknown, fallback = 50): number {
  const number = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(number) ? clamp(number, 0, 100) : fallback;
}

function makeInitialState(): InitialState {
  const fallback: InitialState = {
    name: DEMO_NAME,
    notes: DEMO_NOTES.map((note) => ({ ...note })),
    bpm: DEMO_BPM,
    voiceId: DEMO_VOICE_ID,
    tweaks: { ...DEFAULT_TWEAKS },
    harmony: false,
    backingTrack: DEFAULT_BACKING_TRACK,
    backingVolume: DEFAULT_BACKING_VOLUME,
    lyricText: DEMO_LYRIC_TEXT,
  };

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const stored = JSON.parse(raw) as Partial<StoredProject> | null;
    if (!stored || stored.version !== 1 || !Array.isArray(stored.notes)) return fallback;

    const allowedVoices = IS_LITE ? LITE_VOICES : VOICES;
    const storedVoiceId = typeof stored.voiceId === 'string' ? stored.voiceId : '';
    const voiceId = IS_LITE
      ? allowedVoices.some((voice) => voice.id === storedVoiceId)
        ? storedVoiceId
        : DEMO_VOICE_ID
      : storedVoiceId || DEMO_VOICE_ID;
    const allowedBackingTracks = IS_LITE ? LITE_BACKING_TRACKS : BACKING_TRACKS;
    const backingTrack =
      isBackingTrackId(stored.backingTrack) &&
      allowedBackingTracks.some((track) => track.id === stored.backingTrack)
        ? stored.backingTrack
        : DEFAULT_BACKING_TRACK;

    const notes: Note[] = [];
    for (const item of stored.notes) {
      if (!item || typeof item !== 'object') continue;
      const candidate = item as Partial<Note>;
      if (
        typeof candidate.id !== 'string' ||
        typeof candidate.lyric !== 'string' ||
        typeof candidate.pitch !== 'number' ||
        typeof candidate.start !== 'number' ||
        typeof candidate.dur !== 'number' ||
        !Number.isFinite(candidate.pitch) ||
        !Number.isFinite(candidate.start) ||
        !Number.isFinite(candidate.dur)
      ) {
        continue;
      }
      const dur = clamp(snapToGrid(candidate.dur, 0.25), MIN_NOTE_BEATS, TOTAL_BEATS);
      const start = clamp(snapToGrid(candidate.start, 0.25), 0, TOTAL_BEATS - dur);
      notes.push({
        id: candidate.id,
        lyric: candidate.lyric.slice(0, 18),
        pitch: clamp(Math.round(candidate.pitch), MIN_MIDI, MAX_MIDI),
        start,
        dur,
      });
    }

    return {
      name: typeof stored.name === 'string' ? stored.name.slice(0, 40) : DEMO_NAME,
      notes,
      bpm:
        typeof stored.bpm === 'number' && Number.isFinite(stored.bpm)
          ? clamp(Math.round(stored.bpm), MIN_BPM, MAX_BPM)
          : DEMO_BPM,
      voiceId,
      tweaks: {
        brightness: cleanTweak(stored.tweaks?.brightness),
        breath: cleanTweak(stored.tweaks?.breath),
        vibrato: cleanTweak(stored.tweaks?.vibrato),
      },
      harmony: !IS_LITE && stored.harmony === true,
      backingTrack,
      backingVolume: cleanTweak(stored.backingVolume, DEFAULT_BACKING_VOLUME),
      lyricText: typeof stored.lyricText === 'string' ? stored.lyricText.slice(0, 600) : DEMO_LYRIC_TEXT,
    };
  } catch {
    return fallback;
  }
}

function BpmInput({
  value,
  onChange,
}: {
  value: number;
  onChange: (value: number) => void;
}) {
  const [draft, setDraft] = useState(String(value));

  useEffect(() => {
    setDraft(String(value));
  }, [value]);

  const commit = () => {
    const parsed = Number(draft);
    if (draft.trim() !== '' && Number.isFinite(parsed)) {
      const next = clamp(Math.round(parsed), MIN_BPM, MAX_BPM);
      onChange(next);
      setDraft(String(next));
    } else {
      setDraft(String(value));
    }
  };

  return (
    <input
      id="bpm-input"
      className="bpm-input"
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      maxLength={3}
      value={draft}
      aria-label="Tempo in beats per minute"
      onChange={(event) => {
        const digits = event.target.value.replace(/[^0-9]/g, '').slice(0, 3);
        setDraft(digits);
        const parsed = Number(digits);
        if (digits !== '' && parsed >= MIN_BPM && parsed <= MAX_BPM) onChange(parsed);
      }}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur();
      }}
    />
  );
}

export default function App() {
  const [initial] = useState(makeInitialState);
  const [importedVoices, setImportedVoices] = useState<VoiceProfile[]>([]);
  const [voicesReady, setVoicesReady] = useState(IS_LITE);
  const [importingVoice, setImportingVoice] = useState(false);
  const [projectName, setProjectName] = useState(initial.name);
  const [notes, setNotes] = useState<Note[]>(initial.notes);
  const [selectedId, setSelectedId] = useState<string | null>(initial.notes[0]?.id ?? null);
  const [voiceId, setVoiceId] = useState(initial.voiceId);
  const [bpm, setBpm] = useState(initial.bpm);
  const [tweaks, setTweaks] = useState<VoiceTweaks>(initial.tweaks);
  const [harmony, setHarmony] = useState(initial.harmony);
  const [backingTrack, setBackingTrack] = useState<BackingTrackId>(initial.backingTrack);
  const [backingVolume, setBackingVolume] = useState(initial.backingVolume);
  const [lyricText, setLyricText] = useState(initial.lyricText);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [exporting, setExporting] = useState(false);
  const noticeTimer = useRef<number | undefined>(undefined);
  const noteCounter = useRef(1);

  const availableVoices = useMemo(
    () => (IS_LITE ? LITE_VOICES : [...VOICES, ...importedVoices]),
    [importedVoices],
  );
  const availableBackingTracks = IS_LITE ? LITE_BACKING_TRACKS : BACKING_TRACKS;
  const voice = availableVoices.find((item) => item.id === voiceId) ?? VOICES[0];
  const effectiveTweaks = IS_LITE ? LITE_TWEAKS : tweaks;
  const effectiveHarmony = IS_LITE ? false : harmony;
  const effectiveBackingTrack = availableBackingTracks.some((track) => track.id === backingTrack)
    ? backingTrack
    : DEFAULT_BACKING_TRACK;
  const effectiveBackingVolume = clamp(backingVolume, 0, 100);

  const player = useSinger({
    notes,
    bpm,
    voice,
    tweaks: effectiveTweaks,
    harmony: effectiveHarmony,
    backingTrack: effectiveBackingTrack,
    backingVolume: effectiveBackingVolume,
  });

  const showNotice = useCallback((message: string, tone: NoticeTone = 'ok') => {
    setNotice({ id: Date.now(), tone, message });
    window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(null), 4600);
  }, []);

  useEffect(() => () => window.clearTimeout(noticeTimer.current), []);

  useEffect(() => {
    if (IS_LITE) return undefined;
    let cancelled = false;
    void loadImportedVoices()
      .then((stored) => {
        if (cancelled) return;
        setImportedVoices(stored);
        setVoicesReady(true);
      })
      .catch(() => {
        if (!cancelled) setVoicesReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!voicesReady) return;
    const stored: StoredProject = {
      version: 1,
      name: projectName,
      notes,
      bpm,
      voiceId: voice.id,
      tweaks: effectiveTweaks,
      harmony: effectiveHarmony,
      backingTrack: effectiveBackingTrack,
      backingVolume: effectiveBackingVolume,
      lyricText,
    };
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
    } catch {
      // Private browsing or full storage: the app still works for this session.
    }
  }, [
    bpm,
    effectiveBackingTrack,
    effectiveBackingVolume,
    effectiveHarmony,
    effectiveTweaks,
    lyricText,
    notes,
    projectName,
    voice.id,
    voicesReady,
  ]);

  useEffect(() => {
    document.title = projectName.trim()
      ? `${projectName.trim()} — LumaVox`
      : 'LumaVox — Singing Voice Studio';
  }, [projectName]);

  const updateNote = useCallback((id: string, patch: Partial<Note>) => {
    setNotes((previous) =>
      previous.map((note) => {
        if (note.id !== id) return note;
        const nextLyric =
          patch.lyric !== undefined ? patch.lyric.slice(0, 18) : note.lyric;
        const nextPitch =
          patch.pitch !== undefined
            ? clamp(Math.round(patch.pitch), MIN_MIDI, MAX_MIDI)
            : note.pitch;
        const nextDur =
          patch.dur !== undefined
            ? clamp(snapToGrid(patch.dur, 0.25), MIN_NOTE_BEATS, TOTAL_BEATS)
            : note.dur;
        const nextStart =
          patch.start !== undefined
            ? clamp(snapToGrid(patch.start, 0.25), 0, Math.max(0, TOTAL_BEATS - nextDur))
            : note.start;
        return { ...note, lyric: nextLyric, pitch: nextPitch, start: nextStart, dur: nextDur };
      }),
    );
  }, []);

  const addNote = useCallback((pitch: number, start: number) => {
    noteCounter.current += 1;
    const id = `note-${Date.now().toString(36)}-${noteCounter.current}`;
    const note: Note = {
      id,
      pitch: clamp(Math.round(pitch), MIN_MIDI, MAX_MIDI),
      start: clamp(snapToGrid(start, 0.25), 0, TOTAL_BEATS - 1),
      dur: 1,
      lyric: 'la',
    };
    setNotes((previous) => [...previous, note]);
    setSelectedId(id);
  }, []);

  const deleteNote = useCallback(
    (id: string) => {
      const index = notes.findIndex((note) => note.id === id);
      if (index === -1) return;
      const next = notes.filter((note) => note.id !== id);
      setNotes(next);
      if (selectedId === id) {
        setSelectedId(next[Math.min(index, next.length - 1)]?.id ?? null);
      }
    },
    [notes, selectedId],
  );

  const selectVoice = useCallback((id: string) => {
    if (!availableVoices.some((item) => item.id === id)) return;
    setVoiceId(id);
  }, [availableVoices]);

  const changeTweaks = useCallback((key: keyof VoiceTweaks, value: number) => {
    if (IS_LITE) return;
    setTweaks((previous) => ({ ...previous, [key]: clamp(value, 0, 100) }));
  }, []);

  const changeBackingTrack = useCallback(
    (value: BackingTrackId) => {
      if (!availableBackingTracks.some((track) => track.id === value)) return;
      setBackingTrack(value);
    },
    [availableBackingTracks],
  );

  const changeBackingVolume = useCallback((value: number) => {
    setBackingVolume(clamp(value, 0, 100));
  }, []);

  const fitLyricsToMelody = useCallback(() => {
    if (notes.length === 0) {
      showNotice('Add a note or two first, then fit your lyrics.', 'warn');
      return;
    }
    if (splitLyricLine(lyricText).length === 0) {
      showNotice('Type some lyrics first.', 'warn');
      return;
    }
    const result = fitLyrics(lyricText, notes);
    setNotes(result.notes);
    if (result.extra > 0) {
      showNotice(
        `Fitted ${result.assigned} syllables. ${result.extra} extra ${result.extra === 1 ? 'syllable' : 'syllables'} did not fit.`,
        'warn',
      );
    } else if (result.unfilled > 0) {
      showNotice(
        `Fitted ${result.assigned} syllables. ${result.unfilled} ${result.unfilled === 1 ? 'note kept its' : 'notes kept their'} old lyrics.`,
        'ok',
      );
    } else {
      showNotice(`Fitted ${result.assigned} syllables across the melody.`, 'ok');
    }
  }, [lyricText, notes, showNotice]);

  const resetDemo = useCallback(() => {
    setProjectName(DEMO_NAME);
    setNotes(DEMO_NOTES.map((note) => ({ ...note })));
    setSelectedId(DEMO_NOTES[0]?.id ?? null);
    setVoiceId(DEMO_VOICE_ID);
    setBpm(DEMO_BPM);
    setTweaks({ ...DEFAULT_TWEAKS });
    setHarmony(false);
    setBackingTrack(DEFAULT_BACKING_TRACK);
    setBackingVolume(DEFAULT_BACKING_VOLUME);
    setLyricText(DEMO_LYRIC_TEXT);
    showNotice('Demo song restored.', 'ok');
  }, [showNotice]);

  const clearMelody = useCallback(() => {
    if (notes.length === 0) return;
    setNotes([]);
    setSelectedId(null);
    showNotice('Melody cleared. Tap the grid to add notes.', 'ok');
  }, [notes.length, showNotice]);

  const handleExport = useCallback(async () => {
    if (IS_LITE || exporting) return;
    if (notes.length === 0) {
      showNotice('Add at least one note before exporting.', 'warn');
      return;
    }
    setExporting(true);
    try {
      // Let the button repaint in its busy state before the offline render starts.
      await new Promise<void>((resolve) => window.setTimeout(resolve, 30));
      const song = await player.getSongAsync();
      if (!song) return;
      const result = await exportSongAsWav(song, slugify(projectName));
      showNotice(
        result === 'shared'
          ? 'Audio is ready. Pick an app to save or share it.'
          : 'WAV export started. Check your downloads.',
        'ok',
      );
    } catch (error) {
      console.error(error);
      showNotice('The WAV export failed. Try again.', 'error');
    } finally {
      setExporting(false);
    }
  }, [exporting, notes.length, player, projectName, showNotice]);

  const handleImportVoice = useCallback(
    async (file: File) => {
      if (IS_LITE || importingVoice) return;
      setImportingVoice(true);
      try {
        const result = await importVoicebankFile(file);
        setImportedVoices((previous) => [
          ...previous.filter((item) => item.id !== result.voice.id),
          result.voice,
        ]);
        setVoiceId(result.voice.id);
        let saved = true;
        try {
          await saveImportedVoice(result.record);
        } catch {
          saved = false;
        }
        showNotice(
          saved
            ? `Imported "${result.voice.name}" with ${result.aliasCount} aliases and ${result.wavCount} samples.`
            : `Imported "${result.voice.name}" for this session. It is too large for app storage, or storage is full. It works until you reload.`,
          saved ? 'ok' : 'warn',
        );
      } catch (error) {
        console.error(error);
        showNotice(
          error instanceof Error ? error.message : 'The voicebank could not be imported.',
          'error',
        );
      } finally {
        setImportingVoice(false);
      }
    },
    [importingVoice, showNotice],
  );

  const handleRemoveImportedVoice = useCallback(
    async (id: string) => {
      const target = importedVoices.find((item) => item.id === id && item.imported);
      if (!target) return;
      await deleteImportedVoice(id);
      setImportedVoices((previous) => previous.filter((item) => item.id !== id));
      if (voiceId === id) setVoiceId(DEMO_VOICE_ID);
      showNotice(`Deleted "${target.name}".`, 'ok');
    },
    [importedVoices, showNotice, voiceId],
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, button, a, [contenteditable="true"]')) return;

      if (event.code === 'Space') {
        event.preventDefault();
        player.togglePlay();
        return;
      }
      if ((event.key === 'Delete' || event.key === 'Backspace') && selectedId) {
        event.preventDefault();
        deleteNote(selectedId);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [deleteNote, player, selectedId]);

  const secondsPerBeat = 60 / Math.max(1, bpm);
  const rawBeat = player.playheadSec / secondsPerBeat;
  const playheadBeat = clamp(rawBeat, 0, TOTAL_BEATS);
  const activeNote = player.isPlaying
    ? notes.find((note) => rawBeat >= note.start && rawBeat < note.start + note.dur)
    : undefined;
  const noteProgress = activeNote
    ? clamp((rawBeat - activeNote.start) / Math.max(0.05, activeNote.dur), 0, 1)
    : 0;
  const selectedNote = notes.find((note) => note.id === selectedId) ?? null;
  const songTotalBeats = Math.max(
    TOTAL_BEATS,
    notes.reduce((max, note) => Math.max(max, note.start + note.dur), 0),
  );
  const displayDuration = beatsToSeconds(songTotalBeats, bpm) + TAIL_SECONDS;

  const appStyle = {
    '--voice': voice.color,
    '--voice-rgb': voice.rgb,
  } as CSSProperties;

  const liveChip = player.isRendering ? (
    <>
      <span className="button-spinner" aria-hidden="true" />
      <span>Rendering vocals…</span>
    </>
  ) : player.isPlaying && activeNote ? (
    <>
      <span className="live-eq" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      <span>Singing</span>
      <strong>“{activeNote.lyric || '…'}”</strong>
    </>
  ) : player.isPlaying ? (
    <>
      <span className="live-eq" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      <span>Breath…</span>
    </>
  ) : (
    <>
      <span>{voice.name}</span>
      <span className="live-ready">ready</span>
    </>
  );

  return (
    <div className="app" style={appStyle}>
      <header className="topbar">
        <div className="brand">
          <LogoMark className="logo" />
          <div className="brand-text">
            <span className="brand-name">LumaVox</span>
            <span className="brand-sub">Singing voice studio</span>
          </div>
          <span className={`edition-badge${IS_LITE ? ' is-lite' : ''}`}>
            {IS_LITE ? 'WEB LITE' : 'STUDIO'}
          </span>
        </div>

        <div className="transport" role="group" aria-label="Transport controls">
          <button
            type="button"
            className="round-button"
            onClick={player.stop}
            aria-label="Back to start"
            title="Back to start"
          >
            <SkipBackIcon size={17} />
          </button>

          <button
            type="button"
            className="play-button"
            onClick={player.togglePlay}
            disabled={notes.length === 0}
            aria-label={
              notes.length === 0 ? 'Add notes to play' : player.isPlaying ? 'Pause' : 'Play'
            }
            title={
              notes.length === 0
                ? 'Add notes to play'
                : player.isPlaying
                  ? 'Pause (Space)'
                  : 'Play (Space)'
            }
          >
            {player.isPlaying ? <PauseIcon size={21} /> : <PlayIcon size={21} />}
          </button>

          <div className="time-display" aria-label="Playback time">
            <span>{formatTime(player.playheadSec)}</span>
            <small>/ {formatTime(displayDuration)}</small>
          </div>

          <span className="transport-divider" aria-hidden="true" />

          <button
            type="button"
            className={`round-button loop-button${player.loop ? ' is-active' : ''}`}
            onClick={player.toggleLoop}
            aria-pressed={player.loop}
            aria-label="Loop song"
            title="Loop song"
          >
            <LoopIcon size={17} />
          </button>
        </div>

        <div className="top-actions">
          {IS_LITE ? (
            <>
              <a
                className="android-download"
                href="./LumaVox-Android.apk"
                download="LumaVox-Android.apk"
                aria-label="Download the LumaVox Android APK"
                title="Download the LumaVox Android APK"
              >
                <DownloadIcon size={15} />
                <span className="android-download-text">Android APK</span>
                <span className="android-download-short" aria-hidden="true">APK</span>
              </a>
              <span
                className="lite-chip"
                title="Web Lite has Luma, the GitHub voice library, and one backing track."
              >
                <SparkleIcon size={12} />
                {CATALOG_SINGER_COUNT} in library
              </span>
            </>
          ) : (
            <button
              type="button"
              className="export-button"
              onClick={() => void handleExport()}
              disabled={exporting || notes.length === 0}
              aria-label="Export WAV"
              title={notes.length === 0 ? 'Add notes to export' : 'Export a WAV file'}
            >
              {exporting ? (
                <span className="button-spinner" aria-hidden="true" />
              ) : (
                <DownloadIcon size={16} />
              )}
              <span className="export-text">{exporting ? 'Exporting…' : 'Export WAV'}</span>
            </button>
          )}
        </div>
      </header>

      <main className="layout">
        <section className="stage" aria-label="Studio">
          <div className="stage-head">
            <div className="project-block">
              <label className="eyebrow" htmlFor="project-name">
                PROJECT
              </label>
              <div className="project-field">
                <input
                  id="project-name"
                  className="project-input"
                  type="text"
                  value={projectName}
                  maxLength={40}
                  placeholder="Untitled song"
                  autoComplete="off"
                  spellCheck={false}
                  onChange={(event) => setProjectName(event.target.value.slice(0, 40))}
                />
                <PencilIcon size={14} className="project-pencil" />
              </div>
            </div>

            <div className="stage-meta" aria-label="Song settings">
              <span className="meta-chip">8 bars</span>
              <span className="meta-chip">4/4</span>
              <label className="bpm-control" htmlFor="bpm-input">
                <span>BPM</span>
                <BpmInput value={bpm} onChange={setBpm} />
              </label>
            </div>
          </div>

          <VoicePicker
            voices={availableVoices}
            selectedId={voice.id}
            isPlaying={player.isPlaying}
            onSelect={selectVoice}
          />

          {!IS_LITE && (
            <VoiceImport
              importing={importingVoice}
              importedVoices={importedVoices}
              selectedId={voice.id}
              onImport={(file) => void handleImportVoice(file)}
              onRemove={(id) => void handleRemoveImportedVoice(id)}
            />
          )}

          <p className="voice-note">
            <span className="voice-note-dot" aria-hidden="true" />
            <span>
              Luma is the only built-in voice. The Voice Library lists {CATALOG_SINGER_COUNT}{' '}
              existing singing voices from GitHub.{' '}
              <a href="#voice-library">Browse the library</a>
            </span>
          </p>

          <section className="roll-section" aria-label="Melody editor">
            <div className="roll-toolbar">
              <div className="roll-title">
                <span className="title-dot" aria-hidden="true" />
                <span>Melody</span>
                <span className="roll-count">
                  {notes.length} {notes.length === 1 ? 'note' : 'notes'}
                </span>
              </div>
              <div className={`live-chip${player.isPlaying ? ' is-playing' : ''}`}>{liveChip}</div>
            </div>

            <PianoRoll
              notes={notes}
              selectedId={selectedId}
              activeNoteId={activeNote?.id ?? null}
              activeLyric={activeNote?.lyric ?? ''}
              noteProgress={noteProgress}
              playheadBeat={playheadBeat}
              isPlaying={player.isPlaying}
              onSelect={setSelectedId}
              onAdd={addNote}
              onUpdate={updateNote}
            />

            <div className="roll-footer">
              <p className="roll-hint">
                Tap the grid to add a note. Drag notes to move them. Drag the right edge to resize.
              </p>
              <p className="shortcut-hint">
                <kbd>Space</kbd> play <kbd>Del</kbd> delete note
              </p>
            </div>
          </section>

          <VoiceLibrary />
        </section>

        <Inspector
          edition={EDITION}
          notes={notes}
          selectedNote={selectedNote}
          voice={voice}
          tweaks={effectiveTweaks}
          harmony={effectiveHarmony}
          backingTracks={availableBackingTracks}
          backingTrack={effectiveBackingTrack}
          backingVolume={effectiveBackingVolume}
          lyricText={lyricText}
          onUpdateNote={updateNote}
          onDeleteNote={deleteNote}
          onTweakChange={changeTweaks}
          onHarmonyChange={setHarmony}
          onBackingTrackChange={changeBackingTrack}
          onBackingVolumeChange={changeBackingVolume}
          onLyricTextChange={setLyricText}
          onFitLyrics={fitLyricsToMelody}
          onResetDemo={resetDemo}
          onClearMelody={clearMelody}
        />
      </main>

      {notice && (
        <div
          key={notice.id}
          className={`toast is-${notice.tone}`}
          role="status"
          aria-live="polite"
        >
          <span className="toast-dot" aria-hidden="true" />
          <span>{notice.message}</span>
        </div>
      )}
    </div>
  );
}

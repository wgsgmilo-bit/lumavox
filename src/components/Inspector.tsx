import type { CSSProperties } from 'react';
import type { BackingTrackId, Edition, Note, VoiceProfile, VoiceTweaks } from '../lib/types';
import type { BackingTrackInfo } from '../lib/backing';
import {
  MIN_NOTE_BEATS,
  TOTAL_BEATS,
  clamp,
  formatBeat,
  midiToName,
  pitchOptions,
  snapToGrid,
} from '../lib/music';
import { splitLyricLine } from '../lib/lyrics';
import {
  ArrowRightIcon,
  DownloadIcon,
  LockIcon,
  MinusIcon,
  MusicNoteIcon,
  PencilIcon,
  PlusIcon,
  ResetIcon,
  SlidersIcon,
  SparkleIcon,
  TrashIcon,
} from './Icons';

const PITCHES = pitchOptions();

interface InspectorProps {
  edition: Edition;
  notes: Note[];
  selectedNote: Note | null;
  voice: VoiceProfile;
  tweaks: VoiceTweaks;
  harmony: boolean;
  backingTracks: BackingTrackInfo[];
  backingTrack: BackingTrackId;
  backingVolume: number;
  lyricText: string;
  onUpdateNote: (id: string, patch: Partial<Note>) => void;
  onDeleteNote: (id: string) => void;
  onTweakChange: (key: keyof VoiceTweaks, value: number) => void;
  onHarmonyChange: (value: boolean) => void;
  onBackingTrackChange: (value: BackingTrackId) => void;
  onBackingVolumeChange: (value: number) => void;
  onLyricTextChange: (value: string) => void;
  onFitLyrics: () => void;
  onResetDemo: () => void;
  onClearMelody: () => void;
}

interface TweakSliderProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
}

function TweakSlider({ label, value, onChange }: TweakSliderProps) {
  const style = { '--fill': `${value}%` } as CSSProperties;
  return (
    <label className="slider-field">
      <span className="slider-head">
        <span>{label}</span>
        <output>{Math.round(value)}</output>
      </span>
      <input
        type="range"
        min="0"
        max="100"
        step="1"
        value={value}
        style={style}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  );
}

export function Inspector({
  edition,
  notes,
  selectedNote,
  voice,
  tweaks,
  harmony,
  backingTracks,
  backingTrack,
  backingVolume,
  lyricText,
  onUpdateNote,
  onDeleteNote,
  onTweakChange,
  onHarmonyChange,
  onBackingTrackChange,
  onBackingVolumeChange,
  onLyricTextChange,
  onFitLyrics,
  onResetDemo,
  onClearMelody,
}: InspectorProps) {
  const isLite = edition === 'lite';
  const isImported = Boolean(voice.imported || voice.bank);
  const tokenCount = splitLyricLine(lyricText).length;

  const changeStart = (delta: number) => {
    if (!selectedNote) return;
    const start = clamp(
      snapToGrid(selectedNote.start + delta, 0.25),
      0,
      TOTAL_BEATS - selectedNote.dur,
    );
    onUpdateNote(selectedNote.id, { start });
  };

  const changeLength = (delta: number) => {
    if (!selectedNote) return;
    const dur = clamp(
      snapToGrid(selectedNote.dur + delta, 0.25),
      MIN_NOTE_BEATS,
      TOTAL_BEATS - selectedNote.start,
    );
    onUpdateNote(selectedNote.id, { dur });
  };

  const canStartUp = selectedNote ? selectedNote.start + selectedNote.dur < TOTAL_BEATS - 0.001 : false;
  const canLengthUp = selectedNote ? selectedNote.start + selectedNote.dur < TOTAL_BEATS - 0.001 : false;

  return (
    <aside className="inspector" aria-label="Inspector">
      <section className="inspector-card note-card" aria-label="Note editor">
        <div className="card-head">
          <span className="card-kicker">
            <PencilIcon size={13} />
            NOTE
          </span>
          <span className="card-meta">
            {selectedNote
              ? `${midiToName(selectedNote.pitch)} · bar ${Math.floor(Math.min(selectedNote.start, TOTAL_BEATS - 0.001) / 4) + 1}`
              : 'Nothing selected'}
          </span>
        </div>

        {selectedNote ? (
          <>
            <label className="field">
              <span className="field-label">Lyric / syllable</span>
              <input
                className="text-input lyric-input"
                type="text"
                value={selectedNote.lyric}
                maxLength={18}
                placeholder="la"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                onChange={(event) => onUpdateNote(selectedNote.id, { lyric: event.target.value })}
              />
            </label>

            <label className="field">
              <span className="field-label">Pitch</span>
              <span className="select-wrap">
                <select
                  className="select-input"
                  value={selectedNote.pitch}
                  onChange={(event) =>
                    onUpdateNote(selectedNote.id, { pitch: Number(event.target.value) })
                  }
                >
                  {PITCHES.map((pitch) => (
                    <option key={pitch} value={pitch}>
                      {midiToName(pitch)}
                    </option>
                  ))}
                </select>
              </span>
            </label>

            <div className="field-row">
              <div className="field">
                <span className="field-label">
                  Start <em>beats</em>
                </span>
                <div className="stepper">
                  <button
                    type="button"
                    aria-label="Move note earlier"
                    disabled={!selectedNote || selectedNote.start <= 0}
                    onClick={() => changeStart(-0.25)}
                  >
                    <MinusIcon size={14} />
                  </button>
                  <output>{formatBeat(selectedNote.start)}</output>
                  <button
                    type="button"
                    aria-label="Move note later"
                    disabled={!canStartUp}
                    onClick={() => changeStart(0.25)}
                  >
                    <PlusIcon size={14} />
                  </button>
                </div>
              </div>

              <div className="field">
                <span className="field-label">
                  Length <em>beats</em>
                </span>
                <div className="stepper">
                  <button
                    type="button"
                    aria-label="Make note shorter"
                    disabled={!selectedNote || selectedNote.dur <= MIN_NOTE_BEATS}
                    onClick={() => changeLength(-0.25)}
                  >
                    <MinusIcon size={14} />
                  </button>
                  <output>{formatBeat(selectedNote.dur)}</output>
                  <button
                    type="button"
                    aria-label="Make note longer"
                    disabled={!canLengthUp}
                    onClick={() => changeLength(0.25)}
                  >
                    <PlusIcon size={14} />
                  </button>
                </div>
              </div>
            </div>

            <button
              type="button"
              className="delete-button"
              onClick={() => onDeleteNote(selectedNote.id)}
            >
              <TrashIcon size={15} />
              Delete note
            </button>
          </>
        ) : (
          <div className="empty-note">
            <span className="empty-note-icon" aria-hidden="true">
              <MusicNoteIcon size={20} />
            </span>
            <p>Select a note on the grid to edit its lyric, pitch, and timing. Tap empty space to add one.</p>
          </div>
        )}
      </section>

      {isImported ? (
        <section className="inspector-card lab-card" aria-label="Sample voice">
          <div className="card-head">
            <span className="card-kicker">
              <SlidersIcon size={14} />
              SAMPLE VOICE
            </span>
            <span className="card-meta">{voice.name}</span>
          </div>

          <p className="field-help">
            This imported voicebank uses its own recorded samples. The Voice Lab sliders work on
            Luma only.
          </p>

          <div className="lab-divider" />

          <button
            type="button"
            role="switch"
            aria-checked={harmony}
            className={`switch-row${harmony ? ' is-on' : ''}`}
            onClick={() => onHarmonyChange(!harmony)}
          >
            <span className="switch-copy">
              <strong>Octave double</strong>
              <small>Adds a low octave layer for a thicker voice.</small>
            </span>
            <span className="switch" aria-hidden="true">
              <i />
            </span>
          </button>
        </section>
      ) : isLite ? (
        <section className="inspector-card upsell-card" aria-label="Full app features">
          <span className="upsell-icon" aria-hidden="true">
            <LockIcon size={17} />
          </span>
          <div>
            <span className="card-kicker">STUDIO FEATURES</span>
            <h2>More in the full app</h2>
            <p>
              Web Lite keeps Luma, the GitHub voice library, and one backing track. The Android,
              Windows, and Linux apps add Voice Lab, octave doubling, more backing tracks, and WAV
              export.
            </p>
            <a
              className="upsell-download"
              href="./LumaVox-Android.apk"
              download="LumaVox-Android.apk"
              aria-label="Download the LumaVox Android APK"
            >
              <DownloadIcon size={15} />
              <span>Download Android APK</span>
            </a>
          </div>
        </section>
      ) : (
        <section className="inspector-card lab-card" aria-label="Voice Lab">
          <div className="card-head">
            <span className="card-kicker">
              <SlidersIcon size={14} />
              VOICE LAB
            </span>
            <span className="card-meta">{voice.name}</span>
          </div>

          <div className="slider-list">
            <TweakSlider
              label="Brightness"
              value={tweaks.brightness}
              onChange={(value) => onTweakChange('brightness', value)}
            />
            <TweakSlider
              label="Breath"
              value={tweaks.breath}
              onChange={(value) => onTweakChange('breath', value)}
            />
            <TweakSlider
              label="Vibrato"
              value={tweaks.vibrato}
              onChange={(value) => onTweakChange('vibrato', value)}
            />
          </div>

          <div className="lab-divider" />

          <button
            type="button"
            role="switch"
            aria-checked={harmony}
            className={`switch-row${harmony ? ' is-on' : ''}`}
            onClick={() => onHarmonyChange(!harmony)}
          >
            <span className="switch-copy">
              <strong>Octave double</strong>
              <small>Adds a low octave layer for a thicker voice.</small>
            </span>
            <span className="switch" aria-hidden="true">
              <i />
            </span>
          </button>
        </section>
      )}

      <section className="inspector-card backing-card" aria-label="Backing track">
        <div className="card-head">
          <span className="card-kicker">
            <MusicNoteIcon size={13} />
            BACKING TRACK
          </span>
          <span className="card-meta">{isLite ? 'LITE · 1 TRACK' : 'MIXED INTO WAV'}</span>
        </div>

        <label className="field">
          <span className="field-label">Track</span>
          <span className="select-wrap">
            <select
              className="select-input"
              value={backingTrack}
              onChange={(event) => onBackingTrackChange(event.target.value as BackingTrackId)}
            >
              {backingTracks.map((track) => (
                <option key={track.id} value={track.id}>
                  {track.name} — {track.blurb}
                </option>
              ))}
            </select>
          </span>
        </label>

        <div className="backing-volume">
          <TweakSlider label="Volume" value={backingVolume} onChange={onBackingVolumeChange} />
        </div>

        <p className="field-help">
          {isLite
            ? 'Web Lite has one backing track. Studio adds more tracks and mixes the backing into WAV export.'
            : 'The backing track plays with the song and is mixed into WAV export.'}
        </p>
      </section>

      <section className="inspector-card lyrics-card" aria-label="Fit lyrics">
        <div className="card-head">
          <span className="card-kicker">FIT LYRICS</span>
          <span className="card-meta">
            {tokenCount} {tokenCount === 1 ? 'syllable' : 'syllables'}
          </span>
        </div>
        <textarea
          className="lyrics-input"
          rows={3}
          value={lyricText}
          placeholder="Type a line, for example: star-light sig-nal"
          aria-label="Lyrics to spread over the melody"
          spellCheck={false}
          onChange={(event) => onLyricTextChange(event.target.value)}
        />
        <p className="field-help">Use spaces or hyphens between syllables. Notes stay in time order.</p>
        <button
          type="button"
          className="action-button"
          disabled={notes.length === 0 || tokenCount === 0}
          onClick={onFitLyrics}
        >
          <SparkleIcon size={15} />
          <span>Spread over melody</span>
          <ArrowRightIcon size={14} className="action-arrow" />
        </button>
      </section>

      <div className="inspector-footer">
        <button type="button" className="text-button" onClick={onResetDemo}>
          <ResetIcon size={14} />
          Reset demo
        </button>
        <button
          type="button"
          className="text-button is-danger"
          onClick={onClearMelody}
          disabled={notes.length === 0}
        >
          <TrashIcon size={14} />
          Clear melody
        </button>
      </div>
    </aside>
  );
}

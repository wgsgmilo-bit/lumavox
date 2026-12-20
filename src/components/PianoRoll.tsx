import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react';
import type { Note } from '../lib/types';
import {
  BAR_COUNT,
  DEFAULT_NOTE_BEATS,
  MAX_MIDI,
  MIDI_ROWS,
  MIN_BEAT_WIDTH,
  MIN_MIDI,
  MIN_NOTE_BEATS,
  ROW_H,
  RULER_H,
  TOTAL_BEATS,
  clamp,
  formatBeat,
  isBlackKey,
  midiToName,
  snapToGrid,
} from '../lib/music';
import { MusicNoteIcon } from './Icons';
import { SingingMouth } from './SingingMouth';

interface PianoRollProps {
  notes: Note[];
  selectedId: string | null;
  activeNoteId: string | null;
  activeLyric: string;
  noteProgress: number;
  playheadBeat: number;
  isPlaying: boolean;
  onSelect: (id: string | null) => void;
  onAdd: (pitch: number, start: number) => void;
  onUpdate: (id: string, patch: Partial<Note>) => void;
}

interface DragState {
  id: string;
  mode: 'move' | 'resize';
  pointerId: number;
  startX: number;
  startY: number;
  originalStart: number;
  originalPitch: number;
  originalDur: number;
  beatWidth: number;
  moved: boolean;
}

const pitches: number[] = [];
for (let pitch = MAX_MIDI; pitch >= MIN_MIDI; pitch -= 1) pitches.push(pitch);

const blackRows = pitches.filter((pitch) => isBlackKey(pitch));
const bars = Array.from({ length: BAR_COUNT }, (_, index) => index);
const beats = Array.from({ length: TOTAL_BEATS }, (_, index) => index);
const gridHeight = MIDI_ROWS * ROW_H;

export function PianoRoll({
  notes,
  selectedId,
  activeNoteId,
  activeLyric,
  noteProgress,
  playheadBeat,
  isPlaying,
  onSelect,
  onAdd,
  onUpdate,
}: PianoRollProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const pressRef = useRef<{ x: number; y: number } | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const lastFollowRef = useRef(0);
  const [beatWidth, setBeatWidth] = useState(32);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return undefined;

    const measure = () => {
      const width = viewport.clientWidth;
      if (width <= 0) return;
      const next = Math.max(MIN_BEAT_WIDTH, width / TOTAL_BEATS);
      setBeatWidth((previous) => (Math.abs(previous - next) > 0.05 ? next : previous));
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    return () => observer.disconnect();
  }, []);

  // Keep the playhead in view when the piano roll scrolls sideways on small screens.
  useEffect(() => {
    if (!isPlaying) return;
    const viewport = viewportRef.current;
    if (!viewport || viewport.scrollWidth <= viewport.clientWidth + 2) return;
    const now = performance.now();
    if (now - lastFollowRef.current < 450) return;
    const x = clamp(playheadBeat, 0, TOTAL_BEATS) * beatWidth;
    const left = viewport.scrollLeft;
    const width = viewport.clientWidth;
    if (x < left + 28 || x > left + width - 42) {
      lastFollowRef.current = now;
      viewport.scrollTo({ left: Math.max(0, x - width * 0.3), behavior: 'smooth' });
    }
  }, [playheadBeat, isPlaying, beatWidth]);

  const handleGridPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    pressRef.current = { x: event.clientX, y: event.clientY };
  };

  const handleGridPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    const press = pressRef.current;
    pressRef.current = null;
    if (!press) return;
    if (Math.hypot(event.clientX - press.x, event.clientY - press.y) > 7) return;

    const rect = event.currentTarget.getBoundingClientRect();
    const x = clamp(event.clientX - rect.left, 0, rect.width - 1);
    const y = clamp(event.clientY - rect.top, 0, rect.height - 1);
    const start = clamp(snapToGrid(x / beatWidth, 0.5), 0, TOTAL_BEATS - DEFAULT_NOTE_BEATS);
    const row = clamp(Math.floor(y / ROW_H), 0, MIDI_ROWS - 1);
    const pitch = MAX_MIDI - row;
    onAdd(pitch, start);
  };

  const handleNotePointerDown = (event: ReactPointerEvent<HTMLDivElement>, note: Note) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.stopPropagation();
    event.preventDefault();

    const target = event.target as HTMLElement;
    const mode = target.dataset.resize === 'true' ? 'resize' : 'move';
    onSelect(note.id);
    dragRef.current = {
      id: note.id,
      mode,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originalStart: note.start,
      originalPitch: note.pitch,
      originalDur: note.dur,
      beatWidth,
      moved: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handleNotePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) < 3) return;
    drag.moved = true;

    if (drag.mode === 'resize') {
      const nextDur = clamp(
        snapToGrid(drag.originalDur + dx / drag.beatWidth, 0.25),
        MIN_NOTE_BEATS,
        TOTAL_BEATS - drag.originalStart,
      );
      onUpdate(drag.id, { dur: nextDur });
    } else {
      const nextStart = clamp(
        snapToGrid(drag.originalStart + dx / drag.beatWidth, 0.25),
        0,
        TOTAL_BEATS - drag.originalDur,
      );
      const nextPitch = clamp(drag.originalPitch - Math.round(dy / ROW_H), MIN_MIDI, MAX_MIDI);
      onUpdate(drag.id, { start: nextStart, pitch: nextPitch });
    }
  };

  const handleNotePointerEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // Pointer capture may already be released.
    }
  };

  const qwertyStyle = {
    '--beat-w': `${beatWidth}px`,
    width: `${TOTAL_BEATS * beatWidth}px`,
    height: `${RULER_H + gridHeight}px`,
  } as CSSProperties;

  const gridStyle = { height: `${gridHeight}px` } as CSSProperties;
  const playheadX = clamp(playheadBeat, 0, TOTAL_BEATS) * beatWidth;

  return (
    <div className="roll-shell">
      <SingingMouth isPlaying={isPlaying} lyric={activeLyric} progress={noteProgress} />

      <div className="piano-keys" aria-hidden="true">
        <div className="keys-corner">PITCH</div>
        {pitches.map((pitch) => {
          const black = isBlackKey(pitch);
          const isC = pitch % 12 === 0;
          return (
            <div
              key={pitch}
              className={`key-row${black ? ' is-black' : ''}${isC ? ' is-c' : ''}`}
              style={{ height: ROW_H }}
            >
              <span>{midiToName(pitch)}</span>
            </div>
          );
        })}
      </div>

      <div className="roll-viewport" ref={viewportRef}>
        <div className="roll-inner" style={qwertyStyle}>
          <div className="ruler" style={{ height: RULER_H }}>
            {beats.map((beat) =>
              beat % 4 === 0 ? null : (
                <span
                  key={beat}
                  className="beat-tick"
                  style={{ left: `${beat * beatWidth}px` }}
                />
              ),
            )}
            {bars.map((bar) => (
              <div
                key={bar}
                className="bar-mark"
                style={{ left: `${bar * 4 * beatWidth}px` }}
              >
                <span>{bar + 1}</span>
              </div>
            ))}
          </div>

          <div
            className="grid-area"
            style={gridStyle}
            onPointerDown={handleGridPointerDown}
            onPointerUp={handleGridPointerUp}
            onPointerCancel={() => {
              pressRef.current = null;
            }}
          >
            {blackRows.map((pitch) => (
              <div
                key={pitch}
                className="black-row"
                style={{ top: (MAX_MIDI - pitch) * ROW_H, height: ROW_H }}
              />
            ))}
            {notes.length === 0 && (
              <div className="empty-roll">
                <MusicNoteIcon size={22} />
                <span>Tap the grid to add your first note.</span>
              </div>
            )}
          </div>

          <div className="notes-layer" style={{ top: RULER_H, height: gridHeight }}>
            {notes.map((note) => {
              const width = Math.max(10, note.dur * beatWidth - 1);
              const top = (MAX_MIDI - note.pitch) * ROW_H + 1.5;
              const active = activeNoteId === note.id;
              const selected = selectedId === note.id;
              const tiny = width < 15;
              const compact = !tiny && width < 24;
              return (
                <div
                  key={note.id}
                  className={`note${selected ? ' is-selected' : ''}${active ? ' is-singing' : ''}${compact ? ' is-compact' : ''}${tiny ? ' is-tiny' : ''}`}
                  style={{
                    left: note.start * beatWidth + 1,
                    top,
                    width,
                    height: ROW_H - 3,
                  }}
                  title={`${note.lyric || '…'} · ${midiToName(note.pitch)} · ${formatBeat(note.start)}–${formatBeat(note.start + note.dur)} beats`}
                  onPointerDown={(event) => handleNotePointerDown(event, note)}
                  onPointerMove={handleNotePointerMove}
                  onPointerUp={handleNotePointerEnd}
                  onPointerCancel={handleNotePointerEnd}
                >
                  <span className="note-lyric">{note.lyric || '·'}</span>
                  <span className="note-resize" data-resize="true" aria-hidden="true" />
                </div>
              );
            })}
          </div>

          <div
            className={`playhead${isPlaying ? ' is-active' : ''}`}
            style={{ left: playheadX, height: RULER_H + gridHeight }}
            aria-hidden="true"
          />
        </div>
      </div>
    </div>
  );
}

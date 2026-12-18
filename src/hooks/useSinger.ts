import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { BackingTrackId, Note, VoiceProfile, VoiceTweaks } from '../lib/types';
import { renderSong, type RenderedSong } from '../lib/synth';
import { beatsToSeconds, clamp, TAIL_SECONDS, TOTAL_BEATS } from '../lib/music';

export interface SingerOptions {
  notes: Note[];
  bpm: number;
  voice: VoiceProfile;
  tweaks: VoiceTweaks;
  harmony: boolean;
  backingTrack: BackingTrackId;
  backingVolume: number;
}

export interface SingerPlayer {
  isRendering: boolean;
  isPlaying: boolean;
  loop: boolean;
  playheadSec: number;
  durationSec: number;
  togglePlay: () => void;
  stop: () => void;
  toggleLoop: () => void;
  getSongAsync: () => Promise<RenderedSong | null>;
}

interface CachedSong {
  signature: string;
  song: RenderedSong;
}

function makeSignature(options: SingerOptions): string {
  return JSON.stringify({
    notes: options.notes,
    bpm: options.bpm,
    voiceId: options.voice.id,
    tweaks: options.tweaks,
    harmony: options.harmony,
    backingTrack: options.backingTrack,
    backingVolume: options.backingVolume,
  });
}

export function useSinger(options: SingerOptions): SingerPlayer {
  const { notes, bpm, voice, tweaks, harmony, backingTrack, backingVolume } = options;
  const signature = useMemo(
    () => makeSignature({ notes, bpm, voice, tweaks, harmony, backingTrack, backingVolume }),
    [notes, bpm, voice, tweaks, harmony, backingTrack, backingVolume],
  );
  const optionsRef = useRef(options);
  optionsRef.current = options;
  const signatureRef = useRef(signature);
  signatureRef.current = signature;

  const [, setCached] = useState<CachedSong | null>(null);
  const cachedRef = useRef<CachedSong | null>(null);
  const [isRendering, setIsRendering] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [loop, setLoop] = useState(false);
  const [playheadSec, setPlayheadSec] = useState(0);

  const playingRef = useRef(false);
  const startingRef = useRef(false);
  const loopRef = useRef(false);
  const playheadRef = useRef(0);
  const offsetRef = useRef(0);
  const startedAtRef = useRef(0);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);
  const songRef = useRef<RenderedSong | null>(null);
  const rafRef = useRef(0);

  const getAudioContext = useCallback((): AudioContext => {
    let context = audioCtxRef.current;
    if (!context || context.state === 'closed') {
      const Ctor =
        window.AudioContext ??
        (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) throw new Error('Web Audio is not available in this browser.');
      context = new Ctor();
      audioCtxRef.current = context;
    }
    return context;
  }, []);

  const pauseInternal = useCallback(() => {
    const source = sourceRef.current;
    const context = audioCtxRef.current;
    const song = songRef.current;

    if (source && context && song) {
      const raw = Math.max(0, context.currentTime - startedAtRef.current);
      const seconds = source.loop ? raw % song.duration : Math.min(raw, song.duration);
      offsetRef.current = seconds >= song.duration - 0.04 ? 0 : seconds;
      playheadRef.current = offsetRef.current;
      setPlayheadSec(offsetRef.current);
      sourceRef.current = null;
      source.onended = null;
      try {
        source.stop();
      } catch {
        // The source may already have ended.
      }
    }

    playingRef.current = false;
    startingRef.current = false;
    cancelAnimationFrame(rafRef.current);
    setIsPlaying(false);
  }, []);

  const stop = useCallback(() => {
    pauseInternal();
    offsetRef.current = 0;
    playheadRef.current = 0;
    setPlayheadSec(0);
  }, [pauseInternal]);

  const getSongAsync = useCallback(async (): Promise<RenderedSong | null> => {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const current = optionsRef.current;
      if (current.notes.length === 0) return null;

      const sig = signatureRef.current;
      if (cachedRef.current?.signature === sig) return cachedRef.current.song;

      setIsRendering(true);
      try {
        if (current.voice.bank) await current.voice.bank.prepare(current.notes);
        if (signatureRef.current !== sig) continue;
        const song = renderSong({
          notes: current.notes,
          bpm: current.bpm,
          voice: current.voice,
          tweaks: current.tweaks,
          harmony: current.harmony,
          backingTrack: current.backingTrack,
          backingVolume: current.backingVolume,
        });
        const next = { signature: sig, song };
        cachedRef.current = next;
        setCached(next);
        return song;
      } finally {
        setIsRendering(false);
      }
    }
    return null;
  }, []);

  // Re-render in the background after edits, with a small debounce.
  useEffect(() => {
    pauseInternal();
    offsetRef.current = 0;
    playheadRef.current = 0;
    setPlayheadSec(0);

    if (optionsRef.current.notes.length === 0) {
      cachedRef.current = null;
      setCached(null);
      setIsRendering(false);
      return undefined;
    }

    let cancelled = false;
    setIsRendering(true);
    const timer = window.setTimeout(() => {
      const run = async () => {
        if (cancelled || signatureRef.current !== signature) return;
        const current = optionsRef.current;
        if (current.voice.bank) {
          try {
            await current.voice.bank.prepare(current.notes);
          } catch {
            // If samples cannot load, renderSong falls back to its built-in tone.
          }
        }
        if (cancelled || signatureRef.current !== signature) return;
        const song = renderSong({
          notes: current.notes,
          bpm: current.bpm,
          voice: current.voice,
          tweaks: current.tweaks,
          harmony: current.harmony,
          backingTrack: current.backingTrack,
          backingVolume: current.backingVolume,
        });
        const next = { signature, song };
        cachedRef.current = next;
        setCached(next);
        setIsRendering(false);
      };
      void run();
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [signature, pauseInternal]);

  const play = useCallback(() => {
    if (playingRef.current || startingRef.current) return;

    let context: AudioContext;
    try {
      context = getAudioContext();
    } catch {
      return;
    }

    startingRef.current = true;

    const start = async () => {
      let song: RenderedSong | null;
      try {
        song = await getSongAsync();
      } catch {
        startingRef.current = false;
        return;
      }
      if (!song) {
        startingRef.current = false;
        return;
      }
      startingRef.current = false;
      if (playingRef.current) return;

      const offset = offsetRef.current >= song.duration - 0.06 ? 0 : offsetRef.current;
      const buffer = context.createBuffer(2, song.left.length, song.sampleRate);
      buffer.getChannelData(0).set(song.left);
      buffer.getChannelData(1).set(song.right);

      const source = context.createBufferSource();
      source.buffer = buffer;
      source.loop = loopRef.current;
      source.connect(context.destination);

      sourceRef.current = source;
      songRef.current = song;
      offsetRef.current = offset;
      playheadRef.current = offset;
      startedAtRef.current = context.currentTime - offset;

      source.onended = () => {
        if (sourceRef.current !== source) return;
        sourceRef.current = null;
        playingRef.current = false;
        cancelAnimationFrame(rafRef.current);
        offsetRef.current = 0;
        playheadRef.current = 0;
        setPlayheadSec(0);
        setIsPlaying(false);
      };

      source.start(0, offset);
      playingRef.current = true;
      setIsPlaying(true);

      let lastPaint = 0;
      const tick = () => {
        const activeSource = sourceRef.current;
        if (!playingRef.current || activeSource !== source) return;

        const raw = Math.max(0, context.currentTime - startedAtRef.current);
        const seconds = activeSource.loop ? raw % song.duration : Math.min(raw, song.duration);
        playheadRef.current = seconds;

        const now = performance.now();
        if (now - lastPaint > 32) {
          setPlayheadSec(seconds);
          lastPaint = now;
        }

        if (!activeSource.loop && raw >= song.duration - 0.015) {
          sourceRef.current = null;
          source.onended = null;
          try {
            source.stop();
          } catch {
            // Already stopped.
          }
          playingRef.current = false;
          offsetRef.current = 0;
          playheadRef.current = 0;
          setPlayheadSec(0);
          setIsPlaying(false);
          return;
        }

        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    };

    if (context.state === 'suspended') {
      void context
        .resume()
        .then(() => void start())
        .catch(() => {
          startingRef.current = false;
        });
    } else {
      void start();
    }
  }, [getAudioContext, getSongAsync]);

  const togglePlay = useCallback(() => {
    if (playingRef.current) pauseInternal();
    else play();
  }, [pauseInternal, play]);

  const toggleLoop = useCallback(() => {
    const next = !loopRef.current;
    loopRef.current = next;
    setLoop(next);

    const source = sourceRef.current;
    const context = audioCtxRef.current;
    const song = songRef.current;
    if (!source || !context || !song) return;

    if (next) {
      source.loop = true;
      return;
    }

    const raw = Math.max(0, context.currentTime - startedAtRef.current);
    if (raw >= song.duration) {
      const seconds = raw % song.duration;
      startedAtRef.current = context.currentTime - seconds;
      source.loop = false;
    } else {
      source.loop = false;
    }
  }, []);

  useEffect(
    () => () => {
      playingRef.current = false;
      cancelAnimationFrame(rafRef.current);
      const source = sourceRef.current;
      sourceRef.current = null;
      if (source) {
        source.onended = null;
        try {
          source.stop();
        } catch {
          // Already stopped.
        }
      }
      const context = audioCtxRef.current;
      audioCtxRef.current = null;
      if (context) void context.close();
    },
    [],
  );

  const lastEnd = options.notes.reduce((max, note) => Math.max(max, note.start + note.dur), 0);
  const safeBpm = clamp(options.bpm, 40, 240);
  const durationSec = beatsToSeconds(Math.max(TOTAL_BEATS, lastEnd), safeBpm) + TAIL_SECONDS;

  return {
    isRendering,
    isPlaying,
    loop,
    playheadSec,
    durationSec,
    togglePlay,
    stop,
    toggleLoop,
    getSongAsync,
  };
}

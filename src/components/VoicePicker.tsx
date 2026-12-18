import type { CSSProperties } from 'react';
import type { VoiceProfile } from '../lib/types';

interface VoicePickerProps {
  voices: VoiceProfile[];
  selectedId: string;
  isPlaying: boolean;
  isLite: boolean;
  onSelect: (id: string) => void;
}

export function VoicePicker({ voices, selectedId, isPlaying, isLite, onSelect }: VoicePickerProps) {
  return (
    <div
      className={`voice-grid${isLite ? ' is-lite' : ''}`}
      role="radiogroup"
      aria-label="Voicebank"
    >
      {voices.map((voice) => {
        const active = voice.id === selectedId;
        const style = {
          '--voice': voice.color,
          '--voice-rgb': voice.rgb,
        } as CSSProperties;
        const classes = [
          'voice-card',
          active ? 'is-active' : '',
          active && isPlaying ? 'is-singing' : '',
        ]
          .filter(Boolean)
          .join(' ');

        return (
          <button
            key={voice.id}
            type="button"
            role="radio"
            aria-checked={active}
            className={classes}
            style={style}
            onClick={() => onSelect(voice.id)}
          >
            <span className="voice-avatar" aria-hidden="true">
              <span className="voice-bars">
                <i />
                <i />
                <i />
                <i />
              </span>
              <span className="voice-check">
                <svg viewBox="0 0 12 12" width="10" height="10">
                  <path
                    d="m2.4 6.2 2.2 2.2 4.9-5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </span>
            </span>
            <span className="voice-copy">
              <span className="voice-top">
                <strong>{voice.name}</strong>
                <span className="voice-badge">{voice.badge}</span>
              </span>
              <span className="voice-role">
                {voice.title} <span aria-hidden="true">·</span> {voice.blurb}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

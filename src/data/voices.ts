import type { VoiceProfile } from '../lib/types';

/**
 * Luma is the only built-in voice. All other singers live in the GitHub voice
 * library (see src/data/catalog.ts) and are not synthesized by LumaVox.
 */
export const VOICES: VoiceProfile[] = [
  {
    id: 'luma',
    name: 'Luma',
    badge: 'ORIGINAL',
    title: 'Warm alto',
    blurb: 'soft and steady',
    color: '#ff9279',
    rgb: '255, 146, 121',
    lite: true,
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
  },
];

export const LITE_VOICES = VOICES.filter((voice) => voice.lite);

export function getVoice(id: string): VoiceProfile {
  return VOICES.find((voice) => voice.id === id) ?? VOICES[0];
}

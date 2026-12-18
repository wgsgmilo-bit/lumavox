import type { RenderedSong } from './synth';

/** Encode stereo 16-bit PCM WAV data. */
export function encodeWav(song: RenderedSong): ArrayBuffer {
  const channels = 2;
  const bytesPerSample = 2;
  const frames = Math.min(song.left.length, song.right.length);
  const dataLength = frames * channels * bytesPerSample;
  const buffer = new ArrayBuffer(44 + dataLength);
  const view = new DataView(buffer);
  const { sampleRate } = song;

  const writeText = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i += 1) view.setUint8(offset + i, text.charCodeAt(i));
  };

  writeText(0, 'RIFF');
  view.setUint32(4, 36 + dataLength, true);
  writeText(8, 'WAVE');
  writeText(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * channels * bytesPerSample, true);
  view.setUint16(32, channels * bytesPerSample, true);
  view.setUint16(34, 16, true);
  writeText(36, 'data');
  view.setUint32(40, dataLength, true);

  let offset = 44;
  for (let i = 0; i < frames; i += 1) {
    const left = Math.max(-1, Math.min(1, song.left[i]));
    const right = Math.max(-1, Math.min(1, song.right[i]));
    view.setInt16(offset, Math.round(left * 32767), true);
    view.setInt16(offset + 2, Math.round(right * 32767), true);
    offset += 4;
  }
  return buffer;
}

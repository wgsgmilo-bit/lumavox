import { Capacitor } from '@capacitor/core';
import type { RenderedSong } from './synth';
import { encodeWav } from './wav';

export type ExportResult = 'downloaded' | 'shared';

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

/**
 * Save a WAV file. On the web and in Electron this opens a normal download.
 * In the Android app it writes to the cache and opens the system share sheet.
 */
export async function exportSongAsWav(song: RenderedSong, baseName: string): Promise<ExportResult> {
  const wav = encodeWav(song);
  const fileName = `${baseName}.wav`;

  if (Capacitor.isNativePlatform()) {
    const [{ Filesystem, Directory }, { Share }] = await Promise.all([
      import('@capacitor/filesystem'),
      import('@capacitor/share'),
    ]);
    const written = await Filesystem.writeFile({
      path: fileName,
      data: arrayBufferToBase64(wav),
      directory: Directory.Cache,
    });
    await Share.share({
      title: 'LumaVox vocal track',
      text: 'Made with LumaVox',
      files: [written.uri],
      dialogTitle: 'Share or save your song',
    });
    return 'shared';
  }

  const blob = new Blob([wav], { type: 'audio/wav' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
  return 'downloaded';
}

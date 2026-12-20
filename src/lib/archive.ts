export interface ArchiveEntry {
  /** Normalized path with forward slashes. */
  path: string;
}

/** Read-only view of a voicebank archive (ZIP or RAR). */
export interface VoiceArchive {
  readonly buffer: ArrayBuffer;
  list(): Promise<string[]>;
  find(path: string): ArchiveEntry | undefined;
  extract(entryOrPath: ArchiveEntry | string): Promise<Uint8Array>;
}

export type ArchiveKind = 'zip' | 'rar';

export function normalizeArchivePath(input: string): string {
  const parts = input.replace(/\\/g, '/').split('/');
  const out: string[] = [];
  for (const part of parts) {
    // Untidy archives often have stray spaces around folder and file names.
    const trimmed = part.trim();
    if (!trimmed || trimmed === '.') continue;
    if (trimmed === '..') {
      out.pop();
      continue;
    }
    out.push(trimmed);
  }
  return out.join('/');
}

const ZIP_MAGIC = [0x50, 0x4b];
const RAR4_MAGIC = [0x52, 0x61, 0x72, 0x21, 0x1a, 0x07, 0x00];
const RAR5_MAGIC = [0x52, 0x61, 0x72, 0x21, 0x1a, 0x07, 0x01, 0x00];

function startsWith(bytes: Uint8Array, prefix: number[]): boolean {
  if (bytes.length < prefix.length) return false;
  for (let i = 0; i < prefix.length; i += 1) {
    if (bytes[i] !== prefix[i]) return false;
  }
  return true;
}

/** Detect ZIP or RAR from the file signature, then from the file name. */
export function detectArchiveKind(buffer: ArrayBuffer, fileName = ''): ArchiveKind | null {
  const head = new Uint8Array(buffer, 0, Math.min(buffer.byteLength, 8));
  if (startsWith(head, RAR4_MAGIC) || startsWith(head, RAR5_MAGIC)) return 'rar';
  if (startsWith(head, ZIP_MAGIC)) return 'zip';
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.rar')) return 'rar';
  if (lower.endsWith('.zip')) return 'zip';
  return null;
}

export async function openVoiceArchive(buffer: ArrayBuffer, fileName = ''): Promise<VoiceArchive> {
  const kind = detectArchiveKind(buffer, fileName);
  if (kind === 'rar') {
    const { RarArchive } = await import('./rar');
    return RarArchive.open(buffer);
  }
  if (kind === 'zip') {
    const { ZipArchive } = await import('./zip');
    return new ZipArchive(buffer);
  }
  throw new Error('Use a .zip or .rar voicebank file.');
}

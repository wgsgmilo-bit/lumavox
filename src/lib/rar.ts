import type { Extractor } from 'node-unrar-js';
import {
  normalizeArchivePath,
  type ArchiveEntry,
  type VoiceArchive,
} from './archive';

interface RarEntry extends ArchiveEntry {
  rawName: string;
}

interface ActiveExtractor {
  archive: RarArchive;
  extractor: Extractor<Uint8Array>;
}

let unrarPromise: Promise<typeof import('node-unrar-js')> | null = null;
let wasmBinaryPromise: Promise<ArrayBuffer | undefined> | null = null;
let active: ActiveExtractor | null = null;
let queue: Promise<unknown> = Promise.resolve();

function loadUnrar(): Promise<typeof import('node-unrar-js')> {
  if (!unrarPromise) {
    unrarPromise = import('node-unrar-js').catch((error: unknown) => {
      unrarPromise = null;
      throw error;
    });
  }
  return unrarPromise;
}

function loadWasmBinary(): Promise<ArrayBuffer | undefined> {
  // In Node (test scripts) the package reads its own unrar.wasm from disk.
  if (typeof window === 'undefined') return Promise.resolve(undefined);
  if (!wasmBinaryPromise) {
    wasmBinaryPromise = (async () => {
      const { default: dataUrl } = await import('./unrar-wasm');
      const comma = dataUrl.indexOf(',');
      if (comma < 0) throw new Error('The RAR reader could not be loaded.');
      const binary = atob(dataUrl.slice(comma + 1));
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
      return bytes.buffer;
    })().catch((error: unknown) => {
      wasmBinaryPromise = null;
      throw error;
    });
  }
  return wasmBinaryPromise;
}

async function createExtractor(buffer: ArrayBuffer): Promise<Extractor<Uint8Array>> {
  const { createExtractorFromData } = await loadUnrar();
  const wasmBinary = await loadWasmBinary();
  return createExtractorFromData(wasmBinary ? { data: buffer, wasmBinary } : { data: buffer });
}

// The UnRAR module keeps one active extractor at a time, so all RAR work runs
// through this queue. Reuse the extractor while the same archive stays active.
function withLock<T>(task: () => Promise<T> | T): Promise<T> {
  const run = queue.then(task, task);
  queue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

function translateRarError(error: unknown): Error {
  const reason =
    error && typeof error === 'object' && 'reason' in error
      ? String((error as { reason?: unknown }).reason)
      : '';
  if (reason === 'ERAR_MISSING_PASSWORD' || reason === 'ERAR_BAD_PASSWORD') {
    return new Error('This RAR file needs a password. Remove the password and try again.');
  }
  if (reason === 'ERAR_NO_MEMORY') {
    return new Error('The device does not have enough memory for this RAR file.');
  }
  if (reason === 'ERAR_BAD_ARCHIVE' || reason === 'ERAR_UNKNOWN_FORMAT') {
    return new Error('The RAR file is not valid.');
  }
  if (
    reason === 'ERAR_BAD_DATA' ||
    reason === 'ERAR_EREAD' ||
    reason === 'ERAR_EREFERENCE'
  ) {
    return new Error(
      'The RAR file is damaged or not complete. Multi-part RAR files are not supported.',
    );
  }
  return error instanceof Error ? error : new Error('The RAR file could not be read.');
}

function withExtractor<T>(
  archive: RarArchive,
  task: (extractor: Extractor<Uint8Array>) => T,
): Promise<T> {
  return withLock(async () => {
    try {
      if (!active || active.archive !== archive) {
        active = { archive, extractor: await createExtractor(archive.buffer) };
      }
      return task(active.extractor);
    } catch (error) {
      active = null;
      throw translateRarError(error);
    }
  });
}

/** Read-only view of a RAR or RAR5 file. Headers load on first use. */
export class RarArchive implements VoiceArchive {
  readonly buffer: ArrayBuffer;
  private entries: RarEntry[] | null = null;
  private files = new Map<string, RarEntry>();
  private loading: Promise<void> | null = null;

  private constructor(buffer: ArrayBuffer) {
    this.buffer = buffer;
  }

  static async open(buffer: ArrayBuffer): Promise<RarArchive> {
    return new RarArchive(buffer);
  }

  private async ensureLoaded(): Promise<void> {
    if (this.entries) return;
    if (!this.loading) {
      this.loading = this.load().catch((error: unknown) => {
        this.loading = null;
        throw error;
      });
    }
    await this.loading;
  }

  private async load(): Promise<void> {
    const entries = await withExtractor(this, (extractor) => {
      const list = extractor.getFileList();
      const found: RarEntry[] = [];
      for (const header of list.fileHeaders) {
        if (header.flags.directory) continue;
        const path = normalizeArchivePath(header.name);
        if (!path) continue;
        found.push({ path, rawName: header.name });
      }
      return found;
    });
    if (entries.length === 0) throw new Error('The RAR file has no files.');
    const files = new Map<string, RarEntry>();
    for (const entry of entries) files.set(entry.path.toLowerCase(), entry);
    this.entries = entries;
    this.files = files;
  }

  async list(): Promise<string[]> {
    await this.ensureLoaded();
    return (this.entries ?? []).map((entry) => entry.path);
  }

  find(path: string): ArchiveEntry | undefined {
    return this.files.get(normalizeArchivePath(path).toLowerCase());
  }

  async extract(entryOrPath: ArchiveEntry | string): Promise<Uint8Array> {
    await this.ensureLoaded();
    const rawPath = typeof entryOrPath === 'string' ? entryOrPath : entryOrPath.path;
    const entry = this.files.get(normalizeArchivePath(rawPath).toLowerCase());
    if (!entry) throw new Error('The file is not in the RAR.');

    const data = await withExtractor(this, (extractor) => {
      const result = extractor.extract({ files: [entry.rawName] });
      let bytes: Uint8Array | undefined;
      for (const file of result.files) {
        if (file.fileHeader.name === entry.rawName && file.extraction) {
          bytes = file.extraction;
        }
      }
      return bytes;
    });
    if (!data) throw new Error(`The RAR entry "${entry.path}" is damaged.`);
    return data;
  }
}

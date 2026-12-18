const EOCD_SIGNATURE = 0x06054b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const LOCAL_SIGNATURE = 0x04034b50;

export interface ZipEntry {
  /** Normalized path with forward slashes. */
  path: string;
  compression: number;
  compressedSize: number;
  uncompressedSize: number;
  localHeaderOffset: number;
}

export function normalizeZipPath(input: string): string {
  const parts = input.replace(/\\/g, '/').split('/');
  const out: string[] = [];
  for (const part of parts) {
    if (!part || part === '.') continue;
    if (part === '..') {
      out.pop();
      continue;
    }
    out.push(part);
  }
  return out.join('/');
}

function decodeZipName(bytes: Uint8Array, flags: number): string {
  if (flags & 0x800) return new TextDecoder('utf-8').decode(bytes);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    try {
      return new TextDecoder('shift_jis').decode(bytes);
    } catch {
      return new TextDecoder().decode(bytes);
    }
  }
}

async function inflateRaw(bytes: Uint8Array): Promise<Uint8Array> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const stream = new Blob([copy.buffer])
    .stream()
    .pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Read-only view of a ZIP file. Files are decompressed only when extracted. */
export class ZipArchive {
  readonly entries: ZipEntry[] = [];
  private readonly files = new Map<string, ZipEntry>();
  private readonly bytes: Uint8Array;
  private readonly view: DataView;
  readonly buffer: ArrayBuffer;

  constructor(buffer: ArrayBuffer) {
    this.buffer = buffer;
    this.bytes = new Uint8Array(buffer);
    this.view = new DataView(buffer);
    this.readCentralDirectory();
  }

  private readCentralDirectory(): void {
    const { bytes, view } = this;
    if (bytes.length < 22) throw new Error('The ZIP file is empty or damaged.');

    let eocd = -1;
    const lowest = Math.max(0, bytes.length - 65557);
    for (let i = bytes.length - 22; i >= lowest; i -= 1) {
      if (view.getUint32(i, true) === EOCD_SIGNATURE) {
        eocd = i;
        break;
      }
    }
    if (eocd < 0) throw new Error('The ZIP file is not valid.');

    const totalEntries = view.getUint16(eocd + 10, true);
    const cdSize = view.getUint32(eocd + 12, true);
    const cdOffset = view.getUint32(eocd + 16, true);
    if (cdOffset === 0xffffffff || cdSize === 0xffffffff || totalEntries === 0xffff) {
      throw new Error('ZIP64 voicebanks are not supported.');
    }
    if (cdOffset + cdSize > bytes.length) throw new Error('The ZIP directory is damaged.');

    let offset = cdOffset;
    let count = 0;
    while (offset + 46 <= bytes.length && count < totalEntries) {
      if (view.getUint32(offset, true) !== CENTRAL_SIGNATURE) break;
      const flags = view.getUint16(offset + 8, true);
      const compression = view.getUint16(offset + 10, true);
      const compressedSize = view.getUint32(offset + 20, true);
      const uncompressedSize = view.getUint32(offset + 24, true);
      const nameLength = view.getUint16(offset + 28, true);
      const extraLength = view.getUint16(offset + 30, true);
      const commentLength = view.getUint16(offset + 32, true);
      const localHeaderOffset = view.getUint32(offset + 42, true);
      const nameBytes = bytes.subarray(offset + 46, offset + 46 + nameLength);
      const originalName = decodeZipName(nameBytes, flags);
      const path = normalizeZipPath(originalName);
      const isDirectory = originalName.endsWith('/') || originalName.endsWith('\\');

      if (path && !isDirectory) {
        const entry: ZipEntry = {
          path,
          compression,
          compressedSize,
          uncompressedSize,
          localHeaderOffset,
        };
        this.entries.push(entry);
        this.files.set(path.toLowerCase(), entry);
      }

      offset += 46 + nameLength + extraLength + commentLength;
      count += 1;
    }

    if (this.entries.length === 0) throw new Error('The ZIP file has no files.');
  }

  find(path: string): ZipEntry | undefined {
    return this.files.get(normalizeZipPath(path).toLowerCase());
  }

  has(path: string): boolean {
    return this.files.has(normalizeZipPath(path).toLowerCase());
  }

  list(): string[] {
    return this.entries.map((entry) => entry.path);
  }

  async extract(entryOrPath: ZipEntry | string): Promise<Uint8Array> {
    const entry =
      typeof entryOrPath === 'string' ? this.files.get(normalizeZipPath(entryOrPath).toLowerCase()) : entryOrPath;
    if (!entry) throw new Error('The file is not in the ZIP.');

    const { bytes, view } = this;
    const local = entry.localHeaderOffset;
    if (local + 30 > bytes.length || view.getUint32(local, true) !== LOCAL_SIGNATURE) {
      throw new Error(`The ZIP entry "${entry.path}" is damaged.`);
    }
    const nameLength = view.getUint16(local + 26, true);
    const extraLength = view.getUint16(local + 28, true);
    const start = local + 30 + nameLength + extraLength;
    const end = start + entry.compressedSize;
    if (end > bytes.length) throw new Error(`The ZIP entry "${entry.path}" is cut off.`);
    const data = bytes.subarray(start, end);

    if (entry.compression === 0) return data;
    if (entry.compression === 8) return inflateRaw(data);
    throw new Error(`Unsupported ZIP compression (${entry.compression}) in "${entry.path}".`);
  }
}

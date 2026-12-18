import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = 'https://github.com/openutau/svs-index';
const RAW = 'https://raw.githubusercontent.com/openutau/svs-index/main';
const LETTERS = 'abcdefghijklmnopqrstuvwxyz'.split('');

function cleanUrl(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
}

function cleanNames(value) {
  if (!value || typeof value !== 'object') return {};
  const names = {};
  for (const key of ['en', 'ja', 'zh']) {
    if (typeof value[key] === 'string' && value[key].trim()) names[key] = value[key].trim();
  }
  return names;
}

function cleanList(value) {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item) => typeof item === 'string' && item.trim())
    .map((item) => item.trim());
}

function normalizeSinger(raw) {
  const names = cleanNames(raw.names);
  const variants = Array.isArray(raw.variants)
    ? raw.variants
        .filter((variant) => variant && typeof variant.id === 'string')
        .map((variant) => {
          const variantNames = cleanNames(variant.names);
          return {
            id: variant.id,
            name: variantNames.en || variantNames.ja || variantNames.zh || variant.id,
            names: variantNames,
            fileUrl: cleanUrl(variant.file_url),
            downloadPageUrl: cleanUrl(variant.download_page_url),
            tags: cleanList(variant.tags),
          };
        })
    : [];

  return {
    id: typeof raw.id === 'string' ? raw.id : names.en?.toLowerCase().replace(/[^a-z0-9]+/g, '-') ?? 'unknown',
    name: names.en || names.ja || names.zh || 'Unknown singer',
    names,
    owners: cleanList(raw.owners),
    authors: cleanList(raw.authors),
    homepageUrl: cleanUrl(raw.homepage_url),
    variants,
  };
}

async function fetchText(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${response.status} ${response.statusText} for ${url}`);
  return response.text();
}

const singers = [];
for (const letter of LETTERS) {
  const response = await fetch(`${RAW}/data/singers/${letter}.json`);
  if (response.status === 404) continue;
  if (!response.ok) throw new Error(`${response.status} ${response.statusText} for ${letter}.json`);
  const data = await response.json();
  if (!Array.isArray(data)) throw new Error(`${letter}.json is not an array`);
  for (const item of data) {
    if (item && typeof item === 'object') singers.push(normalizeSinger(item));
  }
}

singers.sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));

const variantCount = singers.reduce((total, singer) => total + singer.variants.length, 0);
const catalog = {
  source: SOURCE,
  sourceName: 'OpenUtau SVS Index',
  license: 'MIT',
  updated: new Date().toISOString().slice(0, 10),
  singerCount: singers.length,
  variantCount,
  singers,
};

const outDir = resolve(ROOT, 'src/data');
await mkdir(outDir, { recursive: true });
await writeFile(resolve(outDir, 'voice-catalog.json'), `${JSON.stringify(catalog, null, 2)}\n`);

try {
  const license = await fetchText(`${RAW}/LICENSE`);
  await writeFile(resolve(outDir, 'svs-index-LICENSE.txt'), license);
} catch (error) {
  console.warn(`Could not fetch the SVS Index license: ${error.message}`);
}

console.log(`Wrote ${singers.length} singers and ${variantCount} variants to src/data/voice-catalog.json`);

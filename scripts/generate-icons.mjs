import { access, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const root = process.cwd();
const gradient = `
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#ff9279"/>
      <stop offset="1" stop-color="#55e0d1"/>
    </linearGradient>
  </defs>`;

const glyph = `
  <rect x="24" y="24" width="464" height="464" rx="150" fill="url(#g)"/>
  <path d="M112 302c32-108 64-108 96 0s64 108 96 0 64-108 96 0" fill="none" stroke="#09121a" stroke-width="40" stroke-linecap="round"/>
  <circle cx="402" cy="128" r="25" fill="#09121a"/>`;

const standardSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${gradient}${glyph}</svg>`;

const maskableSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${gradient}
  <rect width="512" height="512" fill="#0b0f1a"/>
  <g transform="translate(72 72) scale(0.72)">${glyph}</g>
</svg>`;

const foregroundSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${gradient}
  <g transform="translate(98 98) scale(0.617)">${glyph}</g>
</svg>`;

function splashSvg(width, height) {
  const size = Math.min(width, height) * 0.32;
  const scale = size / 512;
  const tx = (width - size) / 2 - 24 * scale;
  const ty = (height - size) / 2 - 24 * scale;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  ${gradient}
  <defs>
    <radialGradient id="splash-a" cx="12%" cy="8%" r="70%">
      <stop offset="0" stop-color="#ff9279" stop-opacity=".22"/>
      <stop offset="1" stop-color="#ff9279" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="splash-b" cx="90%" cy="94%" r="70%">
      <stop offset="0" stop-color="#55e0d1" stop-opacity=".2"/>
      <stop offset="1" stop-color="#55e0d1" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="${width}" height="${height}" fill="#080a11"/>
  <rect width="${width}" height="${height}" fill="url(#splash-a)"/>
  <rect width="${width}" height="${height}" fill="url(#splash-b)"/>
  <g transform="translate(${tx} ${ty}) scale(${scale})">${glyph}</g>
</svg>`;
}

async function exists(target) {
  try {
    await access(target);
    return true;
  } catch {
    return false;
  }
}

async function renderPng(svg, size, destination) {
  await mkdir(path.dirname(destination), { recursive: true });
  await sharp(Buffer.from(svg)).resize(size, size).png().toFile(destination);
}

async function makeIco(svg, sizes, destination) {
  const images = await Promise.all(
    sizes.map((size) => sharp(Buffer.from(svg)).resize(size, size).png().toBuffer()),
  );
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(sizes.length, 4);

  const entries = Buffer.alloc(16 * sizes.length);
  let offset = 6 + 16 * sizes.length;
  sizes.forEach((size, index) => {
    const image = images[index];
    const start = index * 16;
    entries.writeUInt8(size >= 256 ? 0 : size, start);
    entries.writeUInt8(size >= 256 ? 0 : size, start + 1);
    entries.writeUInt8(0, start + 2);
    entries.writeUInt8(0, start + 3);
    entries.writeUInt16LE(1, start + 4);
    entries.writeUInt16LE(32, start + 6);
    entries.writeUInt32LE(image.length, start + 8);
    entries.writeUInt32LE(offset, start + 12);
    offset += image.length;
  });

  await mkdir(path.dirname(destination), { recursive: true });
  await writeFile(destination, Buffer.concat([header, entries, ...images]));
}

// Web app icons
await renderPng(standardSvg, 180, path.join(root, 'public/icons/apple-touch-icon.png'));
await renderPng(standardSvg, 192, path.join(root, 'public/icons/icon-192.png'));
await renderPng(standardSvg, 512, path.join(root, 'public/icons/icon-512.png'));
await renderPng(maskableSvg, 512, path.join(root, 'public/icons/maskable-512.png'));

// Electron / desktop packaging
await renderPng(standardSvg, 512, path.join(root, 'build/icon.png'));
await makeIco(standardSvg, [16, 24, 32, 48, 64, 128, 256], path.join(root, 'build/icon.ico'));
await mkdir(path.join(root, 'build'), { recursive: true });
await writeFile(path.join(root, 'build/icon.svg'), standardSvg);

// Android launcher icons and splash screens, only after the Android project exists.
const androidMain = path.join(root, 'android/app/src/main');
if (await exists(path.join(androidMain, 'AndroidManifest.xml'))) {
  const androidRes = path.join(androidMain, 'res');
  const density = [
    ['mdpi', 48, 108],
    ['hdpi', 72, 162],
    ['xhdpi', 96, 216],
    ['xxhdpi', 144, 324],
    ['xxxhdpi', 192, 432],
  ];

  for (const [name, legacySize, foregroundSize] of density) {
    await renderPng(standardSvg, legacySize, path.join(androidRes, `mipmap-${name}/ic_launcher.png`));
    await renderPng(standardSvg, legacySize, path.join(androidRes, `mipmap-${name}/ic_launcher_round.png`));
    await renderPng(
      foregroundSvg,
      foregroundSize,
      path.join(androidRes, `mipmap-${name}/ic_launcher_foreground.png`),
    );
  }

  const splashSizes = {
    drawable: [480, 320],
    'drawable-land-mdpi': [480, 320],
    'drawable-land-hdpi': [800, 480],
    'drawable-land-xhdpi': [1280, 720],
    'drawable-land-xxhdpi': [1600, 960],
    'drawable-land-xxxhdpi': [1920, 1280],
    'drawable-port-mdpi': [320, 480],
    'drawable-port-hdpi': [480, 800],
    'drawable-port-xhdpi': [720, 1280],
    'drawable-port-xxhdpi': [960, 1600],
    'drawable-port-xxxhdpi': [1280, 1920],
  };
  for (const [folder, [width, height]] of Object.entries(splashSizes)) {
    const destination = path.join(androidRes, folder, 'splash.png');
    await mkdir(path.dirname(destination), { recursive: true });
    await sharp(Buffer.from(splashSvg(width, height)))
      .png({ compressionLevel: 9 })
      .toFile(destination);
  }
  console.log('Icons generated: web, desktop, Android launcher and splash.');
} else {
  console.log('Icons generated: web and desktop. Run again after adding the Android project.');
}

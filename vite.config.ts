import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const androidApkSource = resolve(process.cwd(), 'downloads/LumaVox-Android.apk');
const unrarWasmSource = resolve(process.cwd(), 'node_modules/node-unrar-js/esm/js/unrar.wasm');

// Inline the UnRAR WebAssembly binary as a data URL. This loads from http(s),
// Capacitor, and Electron's file:// page, and keeps the RAR reader in its own
// lazy chunk for Studio builds.
function unrarWasmDataUrl(): Plugin {
  const id = 'virtual:unrar-wasm';
  const resolved = `\0${id}`;
  return {
    name: 'lumavox-unrar-wasm',
    resolveId(source) {
      return source === id ? resolved : null;
    },
    load(source) {
      if (source !== resolved) return null;
      const base64 = readFileSync(unrarWasmSource).toString('base64');
      return `export default ${JSON.stringify(`data:application/wasm;base64,${base64}`)};`;
    },
  };
}

function copyAndroidApk(): Plugin {
  return {
    name: 'lumavox-copy-android-apk',
    apply: 'build',
    closeBundle() {
      if (!existsSync(androidApkSource)) return;
      const outDir = resolve(process.cwd(), 'dist-lite');
      mkdirSync(outDir, { recursive: true });
      copyFileSync(androidApkSource, resolve(outDir, 'LumaVox-Android.apk'));
    },
  };
}

export default defineConfig(({ mode }) => {
  const lite = mode === 'lite';

  return {
    base: './',
    plugins: [react(), unrarWasmDataUrl(), ...(lite ? [copyAndroidApk()] : [])],
    define: {
      __EDITION__: JSON.stringify(lite ? 'lite' : 'full'),
    },
    server: {
      host: '0.0.0.0',
      port: 3003,
      strictPort: true,
    },
    preview: {
      host: '0.0.0.0',
      port: 4173,
      strictPort: false,
    },
    build: {
      target: 'es2022',
      outDir: lite ? 'dist-lite' : 'dist',
      emptyOutDir: true,
    },
  };
});

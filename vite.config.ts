import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const androidApkSource = resolve(process.cwd(), 'downloads/LumaVox-Android.apk');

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
    plugins: [react(), ...(lite ? [copyAndroidApk()] : [])],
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

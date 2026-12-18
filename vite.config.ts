import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const lite = mode === 'lite';

  return {
    base: './',
    plugins: [react()],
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

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api/seprator': 'http://127.0.0.1:8443',
      '/seprator-media': 'http://127.0.0.1:8443',
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});

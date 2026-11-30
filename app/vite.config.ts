/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { goatCounterPlugin } from './build/goatCounter.ts';
import { leaveOutLocalPhotos } from './build/leaveOutLocalPhotos.ts';
import { PAGES_BASE } from './build/pagesBase.ts';
import { stampServiceWorkerPlugin } from './build/serviceWorker.ts';
import { landmarksDevServer } from './dev/landmarksServer.ts';
import { linkFitDevServer } from './dev/linkFitServer.ts';

export default defineConfig(({ command, isPreview }) => ({
  // The dev server stays at /; the build, and vite preview of it, are for GitHub Pages.
  base: command === 'build' || isPreview ? PAGES_BASE : '/',
  plugins: [react(), landmarksDevServer(), linkFitDevServer(), goatCounterPlugin(), leaveOutLocalPhotos(), stampServiceWorkerPlugin()],
  server: { host: true }, // expose on LAN so you can open it on a phone
  test: {
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx', 'build/**/*.test.ts', 'scripts/**/*.test.mjs'],
    environment: 'node',
  },
}));

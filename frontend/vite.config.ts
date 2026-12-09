import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Safari 15.4 (iPhone 6s) is the floor. Vite 8 defaults to Safari 16.4, so the target is explicit.
// See .claude/skills/device-compat and docs/ARCHITECTURE.md §6.
export const BUILD_TARGET = ['es2020', 'safari15', 'ios15', 'chrome120', 'edge120'];

export default defineConfig({
  plugins: [react()],
  build: {
    target: BUILD_TARGET,
    cssTarget: ['safari15', 'ios15', 'chrome120', 'edge120'],
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false,
  },
  server: {
    port: 5173,
    proxy: { '/api': 'http://127.0.0.1:8420', '/healthz': 'http://127.0.0.1:8420' },
    // Personal data folders live at the repo root; never watch or crawl them.
    watch: { ignored: ['**/vault/**', '**/data/**', '**/.venv/**'] },
    fs: { deny: ['../vault/**', '../data/**'] },
  },
});

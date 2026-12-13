import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react()],
  // Vite 8 transforms with Oxc (the `esbuild` option it replaced is ignored):
  // this is what lets the .js files of this project contain JSX.
  oxc: {
    lang: 'jsx',
    include: /\.[jt]sx?$/,
    exclude: /node_modules/,
  },
  test: {
    environment: 'jsdom',
    // Node 25+ ships its own localStorage global, which shadows jsdom's and
    // is unusable without a storage file - every persisted store then fails.
    execArgv: Number(process.versions.node.split('.')[0]) >= 25 ? ['--no-experimental-webstorage'] : [],
    setupFiles: ['./vitest.setup.js'],
    globals: false,
    exclude: ['**/node_modules/**', '**/tests/e2e/**', '**/.claude/**'],
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
  },
});

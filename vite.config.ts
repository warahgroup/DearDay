import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { fileURLToPath } from 'node:url';
import { practiceBackend } from './server/practiceBackend';

// `npm run build:pages` makes the website demo. It has no server behind it and lives in a folder.
const demo = process.argv.includes('pages');
if (demo) process.env.VITE_DEMO = '1';
const base = demo ? `/${process.env.DEARDAY_SITE ?? 'DearDay'}/` : '/';

export default defineConfig({
  base,
  // A test server keeps its own cache, so it can run beside the one in use.
  cacheDir: process.env.DEARDAY_DEV_DIR ? 'node_modules/.vite-test' : undefined,
  plugins: [
    react(),
    tailwindcss(),
    !demo && practiceBackend(),
    VitePWA({
      registerType: 'prompt',
      strategies: 'generateSW',
      includeAssets: ['icon.svg', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'push-sw.js'],
      manifest: {
        name: 'DearDay',
        short_name: 'DearDay',
        description: 'Your life, beautifully remembered.',
        theme_color: '#37462f',
        background_color: '#c8c4a3',
        display: 'standalone',
        start_url: base,
        scope: base,
        categories: ['lifestyle', 'productivity'],
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: 'Write an entry', url: `${base}diary/new` },
          { name: 'Calendar', url: `${base}calendar` },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webp,woff2}'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        navigateFallback: `${base}index.html`,
        navigateFallbackDenylist: [/^\/api\//],
        importScripts: ['push-sw.js'],
        cleanupOutdatedCaches: true,
      },
      devOptions: { enabled: false },
    }),
  ],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: { port: 5173 },
  preview: { port: 4173 },
  build: { outDir: demo ? 'dist-pages' : 'dist' },
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
} as Parameters<typeof defineConfig>[0]);

import { defineConfig } from 'vitest/config';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { VitePWA } from 'vite-plugin-pwa';
import legacy from '@vitejs/plugin-legacy';
import { legacyStyles } from './legacy-css';

// BASE_PATH lets the app live under a sub-path, e.g. /blackwood-hub/ on GitHub Pages.
const base = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.BASE_PATH ?? '/';

export default defineConfig({
  base,
  plugins: [
    svelte(),
    // A second copy of the app for old browsers (Samsung Family Hub fridges). Phones still load the normal one.
    legacy({ targets: ['chrome >= 49'], modernPolyfills: false }),
    legacyStyles(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Blackwood Hub',
        short_name: 'Blackwood',
        description: 'The Blackwood family dashboard: calendar, lists and home.',
        theme_color: '#ff5a3c',
        background_color: '#ffffff',
        display: 'standalone',
        start_url: base,
        scope: base,
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      workbox: {
        // Never cache Google API calls: the app shows its own "last updated" state instead.
        navigateFallback: 'index.html',
        // The games are pages of their own, not part of the app.
        navigateFallbackDenylist: [/\/games\//],
        runtimeCaching: [],
        importScripts: ['reminders-sw.js'],
        // Phones never use the old-browser files, so don't download them.
        globIgnores: ['**/*legacy*', 'fridge.html', 'games/**']
      }
    })
  ],
  test: { environment: 'node' }
});

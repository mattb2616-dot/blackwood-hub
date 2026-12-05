import { defineConfig } from 'vitest/config';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { VitePWA } from 'vite-plugin-pwa';

// BASE_PATH lets the app live under a sub-path, e.g. /blackwood-hub/ on GitHub Pages.
const base = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.BASE_PATH ?? '/';

export default defineConfig({
  base,
  plugins: [
    svelte(),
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
        runtimeCaching: []
      }
    })
  ],
  test: { environment: 'node' }
});

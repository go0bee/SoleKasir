import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { resolveFirebaseWebConfig, validateFirebaseBuild } from './src/lib/firebase-config.ts'

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  if (command === 'build') validateFirebaseBuild(env)
  return {
    define: { __SOLEKASIR_FIREBASE_CONFIG__: JSON.stringify(resolveFirebaseWebConfig(env)) },
    plugins: [vue(), tailwindcss(), VitePWA({
      registerType: 'prompt', injectRegister: 'script-defer', includeAssets: ['icons/*.{png,svg}'],
      manifest: {
        name: 'SoleKasir', short_name: 'SoleKasir',
        description: 'Kasir layanan, bundling, produk, outlet, dan shift usaha jasa',
        theme_color: '#fafafa', background_color: '#fafafa', display: 'standalone', id: '/', start_url: '/app',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
          { src: '/icons/icon-1024.png', sizes: '1024x1024', type: 'image/png' },
        ],
      },
      workbox: { globPatterns: ['**/*.{js,css,html,png,svg,woff2}'], globIgnores: ['og-*.png'], navigateFallbackDenylist: [/^\/__/], cleanupOutdatedCaches: true },
    })],
    build: { chunkSizeWarningLimit: 650 },
    server: { port: 5173 },
  }
})

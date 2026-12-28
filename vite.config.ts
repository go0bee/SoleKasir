import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { validateApiBuild } from './src/lib/api-config.ts'
import { resolveFirebaseWebConfig, validateFirebaseBuild } from './src/lib/firebase-config.ts'

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  if (command === 'build') { validateFirebaseBuild(env); validateApiBuild(env) }
  // Aplikasi memanggil /api di alamatnya sendiri; Vite meneruskannya ke backend lokal.
  const proxy = { '/api': env.API_PROXY_TARGET || 'http://127.0.0.1:8080' }
  return {
    define: { __SOLEKASIR_FIREBASE_CONFIG__: JSON.stringify(resolveFirebaseWebConfig(env)) },
    plugins: [vue(), tailwindcss(), VitePWA({
      registerType: 'prompt', injectRegister: 'script-defer', includeAssets: ['icons/*.png'],
      manifest: {
        name: 'SoleKasir', short_name: 'SoleKasir',
        description: 'Kasir layanan, bundling, produk, outlet, dan shift usaha jasa',
        theme_color: '#fafafa', background_color: '#fafafa', display: 'standalone', id: '/', start_url: '/app',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
      },
      workbox: { globPatterns: ['**/*.{js,css,html,png,svg,woff2}'], navigateFallbackDenylist: [/^\/__/, /^\/api\//], cleanupOutdatedCaches: true },
    })],
    build: { chunkSizeWarningLimit: 650 },
    server: { port: 5173, proxy },
    preview: { proxy },
  }
})

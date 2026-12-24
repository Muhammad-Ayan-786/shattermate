import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss()],
  // Vite allows one dev server per cache folder. The app's preview pane gets its own, so `npm run dev` still works beside it.
  cacheDir: mode === 'pane' ? 'node_modules/.vite-pane' : 'node_modules/.vite',
  resolve: { tsconfigPaths: true, dedupe: ['three', 'react', 'react-dom'] },
  build: { chunkSizeWarningLimit: 1300 },     // three.js is one large chunk, loaded after the first screen
}))

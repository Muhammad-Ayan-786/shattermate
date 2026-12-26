import { defineConfig } from '@playwright/test'

/* Plays the finished game in the Chrome that is already on this computer: npm run test:browser (it builds first). */
export default defineConfig({
  testDir: 'tests/browser', testMatch: '*.play.ts', outputDir: 'node_modules/.playwright',
  // online tests draw two boards at once: 40 to 80 seconds each when this laptop is busy or warm
  workers: 1,                     // one 3D page at a time, or the graphics card may drop one
  timeout: 100_000, expect: { timeout: 12_000 }, reporter: 'list',
  use: {
    baseURL: 'http://localhost:5184', channel: 'chrome', viewport: { width: 1280, height: 800 },
    launchOptions: { args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] },
  },
  webServer: [
    { command: 'npx vite preview --port 5184 --strictPort', url: 'http://localhost:5184', reuseExistingServer: false },
    { command: 'npx tsx server/index.ts', url: 'http://localhost:3001/health', reuseExistingServer: true },      // or the one that npm run server started
  ],
})

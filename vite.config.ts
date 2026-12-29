import { defineConfig } from 'vitest/config'

export default defineConfig({
  // Both dev and preview serve index.html for /callback, alongside the real spotify.html.
  appType: 'spa',
  server: {
    port: 5173,
    // Both npm and browser QA use project-local caches. Chromium locks parts
    // of its temporary profile on Windows, so never attach file watchers there.
    watch: { ignored: ['**/.cache/**'] },
  },
  build: {
    target: 'es2022',
    rollupOptions: {
      input: ['index.html', 'spotify.html'],
      output: {
        manualChunks(id) {
          return id.includes('node_modules/three/') ? 'three' : undefined
        },
      },
    },
    chunkSizeWarningLimit: 650,
  },
  test: { include: ['src/**/*.test.ts'] },
})

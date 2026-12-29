import { defineConfig } from 'vitest/config'

// Separate from vite.config.ts, so that tests never start the local bridge with the real home folder.
export default defineConfig({
  test: { include: ['tests/**/*.test.ts'], environment: 'node', testTimeout: 20000 },
})

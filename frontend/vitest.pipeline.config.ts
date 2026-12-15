import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

// frontend -> backend pipeline tests: run with `npm run test:pipeline`
// the normal `npm test` ignores these (their names end in .pipeline.ts / .pipeline.tsx)
export default defineConfig({
  plugins: [react()],
  test: {
    include: ['src/pipeline/**/*.pipeline.{ts,tsx}'],
    environment: 'jsdom',
    globals: true,
    globalSetup: './src/pipeline/globalSetup.ts', // starts the real backend on a throwaway database
    setupFiles: ['./src/tests/setupTests.ts', './src/pipeline/setup.ts'],
    fileParallelism: false, // one backend, run the files one after another
    testTimeout: 20000,
    hookTimeout: 60000,
    env: {
      VITE_API_URL: 'http://127.0.0.1:8765',
      VITE_SUPABASE_URL: 'http://localhost:54321',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'test-key',
    },
  },
})

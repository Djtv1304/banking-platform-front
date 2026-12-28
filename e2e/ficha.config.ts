import { defineConfig } from '@playwright/test'

const baseURL = 'http://127.0.0.1:5197'
export default defineConfig({
  testMatch: '**/ficha-socio.spec.ts',
  workers: 1,
  use: { baseURL, channel: 'chrome' },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 5197 --strictPort',
    cwd: process.cwd(), url: baseURL, timeout: 90000,
  },
})

import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: '.',
  globalSetup: './servidor-preview.ts',
  workers: 1,
  reporter: 'list',
  use: { channel: 'chrome', locale: 'es-EC', timezoneId: 'America/Guayaquil', trace: 'retain-on-failure' },
})

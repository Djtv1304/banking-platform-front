import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: '.',
  testMatch: ['caja-integracion.spec.ts', 'caja-dotacion.spec.ts', 'caja-bandejas-agencia.spec.ts', 'depositos.spec.ts', 'reversos.spec.ts'],
  outputDir: '../test-results/caja-integracion',
  workers: 1,
  reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:5183', channel: 'chrome', locale: 'es-EC', trace: 'retain-on-failure' },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 5183 --strictPort',
    cwd: '..',
    url: 'http://127.0.0.1:5183',
    timeout: 30000,
  },
})

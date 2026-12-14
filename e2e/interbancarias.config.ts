import { defineConfig } from '@playwright/test'

/*
 * E7-14 y E7-15 con respuestas controladas que reproducen el contrato de la rama backend
 * feat/e7-transferencias-interbancarias (c10b6e52). No sustituye la prueba de extremo a extremo con el backend
 * desplegado. Requiere `npm run build` antes: sirve `dist` con un servidor propio y limpio.
 */
export default defineConfig({
  testDir: '.',
  testMatch: ['interbancarias.spec.ts'],
  outputDir: '../test-results/interbancarias',
  workers: 1,
  reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:5184', channel: 'chrome', locale: 'es-EC', timezoneId: 'America/Guayaquil', trace: 'retain-on-failure' },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 5184 --strictPort',
    cwd: '..',
    url: 'http://127.0.0.1:5184',
    reuseExistingServer: false,
    timeout: 30000,
  },
})

import { defineConfig } from '@playwright/test'

import base from './interbancarias.config'

/*
 * E7-05 / E1-12 con respuestas controladas que reproducen el contrato de develop (parametros/router.py).
 * Igual que interbancarias: requiere `npm run build` y sirve `dist` en su propio puerto.
 */
const URL = 'http://127.0.0.1:5186'

export default defineConfig({
  ...base,
  testMatch: ['comisiones-exoneraciones.spec.ts'],
  outputDir: '../test-results/comisiones-exoneraciones',
  use: { ...base.use, baseURL: URL },
  webServer: { command: 'npm run preview -- --host 127.0.0.1 --port 5186 --strictPort', cwd: '..', url: URL, reuseExistingServer: false, timeout: 30000 },
})

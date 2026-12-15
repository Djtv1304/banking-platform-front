import { defineConfig } from '@playwright/test'

import base from './interbancarias.config'

/*
 * E1-11 (#368) con respuestas controladas que reproducen el contrato de develop (parametros/limites_api.py).
 * Igual que interbancarias: requiere `npm run build` y sirve `dist` en su propio puerto.
 */
const URL = 'http://127.0.0.1:5185'

export default defineConfig({
  ...base,
  testMatch: ['limites-operacion.spec.ts'],
  outputDir: '../test-results/limites-operacion',
  use: { ...base.use, baseURL: URL },
  webServer: { command: 'npm run preview -- --host 127.0.0.1 --port 5185 --strictPort', cwd: '..', url: URL, reuseExistingServer: false, timeout: 30000 },
})

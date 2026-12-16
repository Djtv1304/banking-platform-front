import { defineConfig } from '@playwright/test'

import base from './preview.config'

/*
 * E7-05 / E1-12 con respuestas controladas que reproducen el contrato de develop (parametros/router.py).
 */
const URL = 'http://127.0.0.1:5186'

export default defineConfig({
  ...base,
  testMatch: ['comisiones-exoneraciones.spec.ts'],
  outputDir: '../test-results/comisiones-exoneraciones',
  use: { ...base.use, baseURL: URL },
})

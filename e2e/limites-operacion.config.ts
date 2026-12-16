import { defineConfig } from '@playwright/test'

import base from './preview.config'

/*
 * E1-11 (#368) con respuestas controladas que reproducen el contrato de develop (parametros/limites_api.py).
 */
const URL = 'http://127.0.0.1:5185'

export default defineConfig({
  ...base,
  testMatch: ['limites-operacion.spec.ts'],
  outputDir: '../test-results/limites-operacion',
  use: { ...base.use, baseURL: URL },
})

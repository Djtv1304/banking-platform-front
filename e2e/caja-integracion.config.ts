import { defineConfig } from '@playwright/test'

import base from './preview.config'

export default defineConfig({
  ...base,
  testMatch: ['caja-integracion.spec.ts', 'caja-dotacion.spec.ts', 'caja-bandejas-agencia.spec.ts', 'depositos.spec.ts', 'reversos.spec.ts'],
  outputDir: '../test-results/caja-integracion',
  use: { baseURL: 'http://127.0.0.1:5183', channel: 'chrome', locale: 'es-EC', trace: 'retain-on-failure' },
})

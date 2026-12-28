import { defineConfig } from '@playwright/test'

import base from './preview.config'

export default defineConfig({
  ...base,
  testMatch: ['limites-operacion.spec.ts', 'caja-integracion.spec.ts'],
  grep: /límite diario compartido y consulta|transferencia rechazada por Bitácora/,
  outputDir: '../test-results/seg-local',
  use: { ...base.use, baseURL: 'http://127.0.0.1:5187' },
})

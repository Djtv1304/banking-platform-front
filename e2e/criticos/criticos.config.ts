import { defineConfig } from '@playwright/test'

/*
 * E11-03 (#425) · Flujos críticos contra un ambiente real, con el backend de desarrollo.
 * Nunca contra producción: solo se admite el equipo local o una preview con prefijo de rama.
 */
const DESARROLLO = 'https://develop-banking-platform-front.diegosebastia94.workers.dev'
const PREVIEW = /^(?!master-)[a-z0-9][a-z0-9-]*-banking-platform-front\.diegosebastia94\.workers\.dev$/

function ambiente(direccion: string) {
  const { protocol, hostname, origin } = new URL(direccion)
  const local = hostname === 'localhost' || hostname === '127.0.0.1'
  if (!local && !(protocol === 'https:' && PREVIEW.test(hostname))) {
    throw new Error(`Los flujos críticos solo corren en desarrollo o en una preview, no en ${hostname}.`)
  }
  return origin
}

export default defineConfig({
  testDir: '.',
  globalSetup: './sesion.ts',
  outputDir: '../../test-results/criticos',
  workers: 1,
  retries: 0,
  timeout: 120_000,
  expect: { timeout: 20_000 },
  reporter: [
    ['list'],
    ['html', { outputFolder: '../../playwright-report/criticos', open: 'never' }],
    ['json', { outputFile: '../../playwright-report/criticos.json' }],
  ],
  use: {
    baseURL: ambiente(process.env.E2E_URL ?? DESARROLLO),
    channel: 'chrome',
    locale: 'es-EC',
    timezoneId: 'America/Guayaquil',
    actionTimeout: 20_000,
    // La traza guardaría las cookies de la sesión: el informe lleva la captura y la correlación (flujo.ts)
    trace: 'off',
  },
})

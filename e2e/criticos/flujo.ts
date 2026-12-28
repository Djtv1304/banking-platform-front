import { test as base, type BrowserContext, type Response } from '@playwright/test'

interface Fallo {
  metodo: string
  ruta: string
  estado: number
  /** X-Request-Id: con él se busca el error en los registros del backend */
  correlacion: string | null
}

/**
 * Un solo contexto para toda la corrida: la sesión rota al renovarse y una copia anterior dejaría de servir.
 * Tras cada flujo se guarda la sesión vigente, por si un fallo obliga a abrir otro navegador.
 */
export const test = base.extend<object, { sesion: BrowserContext }>({
  sesion: [
    async ({ browser }, usar, info) => {
      const { baseURL, locale, timezoneId } = info.project.use
      const sesion = await browser.newContext({
        baseURL, locale, timezoneId, storageState: process.env.E2E_SESION, viewport: { width: 1366, height: 900 },
      })
      await sesion.addInitScript(() => localStorage.setItem('enquocoop-language', 'es'))
      await usar(sesion)
      await sesion.close()
    },
    { scope: 'worker' },
  ],
  page: async ({ sesion }, usar, info) => {
    const page = await sesion.newPage()
    const fallos: Fallo[] = []
    page.on('response', (respuesta: Response) => {
      const { pathname } = new URL(respuesta.url())
      if (!pathname.startsWith('/api/') || respuesta.status() < 400) return
      fallos.push({
        metodo: respuesta.request().method(),
        ruta: pathname,
        estado: respuesta.status(),
        correlacion: respuesta.headers()['x-request-id'] ?? null,
      })
    })
    await usar(page)
    if (fallos.length > 0) {
      await info.attach('errores-del-api.json', { body: JSON.stringify(fallos, null, 2), contentType: 'application/json' })
    }
    if (info.status !== info.expectedStatus) {
      // El contenido se desplaza dentro de la página: con más alto, la captura incluye el mensaje de error
      await page.setViewportSize({ width: 1366, height: 2000 })
      await info.attach('captura', { body: await page.screenshot(), contentType: 'image/png' })
    }
    await page.close()
    await sesion.storageState({ path: process.env.E2E_SESION })
  },
})

export { expect } from '@playwright/test'

import { expect, test, type Page } from '@playwright/test'
import { access } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const dist = fileURLToPath(new URL('../../dist/', import.meta.url))
const origin = 'https://enquo-idioma.test'
const agencia = { idAgencia: '001', codigo: 'QA', nombre: 'Matriz QA', tipoAgencia: 'Matriz', provincia: 'Pichincha', ciudad: 'Quito', estado: 'A', principal: true }

/** Intercepts every request; endpoint fixtures are read-only GET responses. */
export async function installSimulatedApp(page: Page, fixtures: Record<string, unknown> = {}, roles: string[] = ['ADMIN']) {
  await access(path.join(dist, 'index.html'))
  const writes: string[] = []
  await page.addInitScript(() => {
    localStorage.setItem('enquocoop-language', 'es')
  })
  await page.route('**/*', async route => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.origin !== origin) return route.abort('blockedbyclient')
    if (url.pathname.startsWith('/api/')) {
      if (request.method() !== 'GET') {
        if (url.pathname === '/api/v1/auth/refresh' && request.method() === 'POST') return route.fulfill({ status: 204 })
        writes.push(`${request.method()} ${url.pathname}`)
        return route.fulfill({ status: 405, json: { code: 'ESCRITURA_PROHIBIDA_EN_PRUEBA' } })
      }
      if (Object.hasOwn(fixtures, url.pathname)) return route.fulfill({ json: fixtures[url.pathname] })
      switch (url.pathname) {
        case '/api/v1/auth/me': return route.fulfill({ json: { idUsuario: 'qa-idioma', nombre: 'Operador QA', email: 'operador@example.invalid', roles, permisos: [], idOrganizacion: null, idAgencia: '001' } })
        case '/api/v1/auth/agencias': return route.fulfill({ json: { idAgencia: '001', idAgenciaPrincipal: '001', agenciasAsignadas: [agencia], agenciasPermitidas: [agencia], requiereSeleccionAgencia: false, alcanceGlobal: false, accesoTodasAgencias: false, agenciaEsMatriz: true } })
        case '/api/v1/aprobaciones/accesos': return route.fulfill({ json: { puedeVer: true, puedeSolicitar: false, pendientesParaMi: 0, diasResaltar: 3 } })
        case '/api/v1/aprobaciones': return route.fulfill({ json: { items: [], total: 0, page: 1, pageSize: 20, pendientesParaMi: 0, diasResaltar: 3 } })
        case '/api/v1/catalogos/agencias': return route.fulfill({ json: [agencia] })
        default: return route.fulfill({ status: 404, json: { code: 'RUTA_AJENA_AL_ESCENARIO' } })
      }
    }
    if (request.method() !== 'GET') { writes.push(`${request.method()} ${url.pathname}`); return route.fulfill({ status: 405 }) }
    const asset = /^\/assets\/[a-zA-Z0-9._-]+$/.test(url.pathname) ? path.join(dist, url.pathname.slice(1)) : path.join(dist, 'index.html')
    return route.fulfill({ path: asset })
  })
  return { writes }
}

/** With a modal open this verifies simulated state reactivity, not an available UI action. */
export async function switchLanguage(page: Page, target: 'es' | 'en') {
  const dialog = page.getByRole('dialog').filter({ visible: true }).last()
  if (await dialog.count()) {
    await test.step('SIMULACIÓN: cambiar estado de idioma con diálogo abierto; sin interacción con el encabezado', async () => {
      await page.evaluate(async language => {
        const storePath = '/src/shared/i18n/language-store.ts'
        const { useLanguageStore } = await import(/* @vite-ignore */ storePath)
        useLanguageStore.getState().setPreference(language)
      }, target)
    })
  } else {
    await page.getByRole('banner').getByRole('button', { name: /^(Idioma|Language)$/, exact: true }).click()
    await page.getByRole('menuitemradio', { name: target === 'es' ? 'Español' : 'English' }).click()
    await expect(page.getByRole('banner').getByRole('button', {
      name: target === 'en' ? 'Language' : 'Idioma', exact: true,
    })).toBeVisible()
  }
  await expect(page.locator('html')).toHaveAttribute('lang', target)
}

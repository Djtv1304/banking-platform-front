import { expect, test, type Page } from '@playwright/test'
import { switchLanguage } from './helpers/idioma-simulado'

test.use({ locale: 'es-EC' })
const entidadQA = {
  idEntidad: 1, ruc: '1790000000001', razonSocial: 'Cooperativa Ficticia Ñandú', nombreComercial: 'Activo',
  tipoOrganizacion: 'Tipo personalizado QA', segmento: 2, numeroResolucionSeps: 'QA-001', fechaConstitucion: '2000-01-15',
  representanteLegal: 'Persona Ficticia Ñ', identificacionRepresentante: '1710034065', telefono: '022000000', email: null,
  sitioWeb: 'https://example.invalid', estado: 'A', fechaRegistro: '2026-12-15T10:00:00-05:00', modificadoPor: 1,
}

async function simularEntidad(page: Page, modo: 'consulta' | 'edicion' | 'ausente' = 'consulta') {
  await page.addInitScript(() => localStorage.setItem('enquocoop-language', 'es'))
  const external: string[] = []
  const navigations: string[] = []
  page.on('request', request => { if (request.isNavigationRequest() && request.resourceType() === 'document' && request.frame() === page.mainFrame()) navigations.push(request.url()) })
  await page.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.origin === 'http://127.0.0.1:5176' && ['GET', 'HEAD'].includes(route.request().method())) return route.continue()
    external.push(url.origin + url.pathname)
    return route.abort()
  })
  const mutations: unknown[] = []
  const unexpected: string[] = []
  let actual = { ...entidadQA }
  await page.route('**/api/v1/**', async route => {
    const req = route.request()
    const path = new URL(req.url()).pathname
    if (path === '/api/v1/auth/refresh' && req.method() === 'POST') return route.fulfill({ status: 204 })
    if (req.method() !== 'GET') {
      mutations.push(req.postDataJSON())
      if (modo === 'edicion' && path === '/api/v1/organizacion/entidad' && req.method() === 'PATCH') {
        if (mutations.length === 1) return route.fulfill({ status: 503, json: { detail: 'Fallo ficticio de prueba' } })
        actual = { ...actual, ...req.postDataJSON() }
        return route.fulfill({ json: actual })
      }
      unexpected.push(req.method() + ' ' + path)
      return route.fulfill({ status: 405, json: { code: 'ESCRITURA_REAL_BLOQUEADA' } })
    }
    if (path === '/api/v1/auth/me') return route.fulfill({ json: { idUsuario: 'qa-entidad', nombre: 'Personal QA', email: 'qa@example.invalid', roles: [modo === 'consulta' ? 'ASESOR' : 'ADMIN'], permisos: modo === 'consulta' ? [] : ['organizacionEditar'], idOrganizacion: null, idAgencia: '001' } })
    if (path === '/api/v1/auth/agencias') {
      const agencia = { idAgencia: '001', codigo: 'QA', nombre: 'Matriz QA', tipoAgencia: 'Matriz', provincia: 'Pichincha', ciudad: 'Quito', estado: 'A', principal: true }
      return route.fulfill({ json: { idAgencia: '001', idAgenciaPrincipal: '001', agenciasAsignadas: [agencia], agenciasPermitidas: [agencia], requiereSeleccionAgencia: false, alcanceGlobal: true, agenciaEsMatriz: true } })
    }
    if (path === '/api/v1/organizacion/entidad') return modo === 'ausente'
      ? route.fulfill({ status: 404, json: { codigo: 'ENTIDAD_NO_ENCONTRADA', detail: 'No existe la cooperativa ficticia' } })
      : route.fulfill({ json: actual })
    return route.fulfill({ status: 404, json: { code: 'RUTA_AJENA_AL_ESCENARIO' } })
  })
  return { mutations, unexpected, external, navigations }
}

test('ficha de consulta conserva datos propios y permisos ES EN ES', async ({ page }) => {
  const api = await simularEntidad(page)
  await page.goto('/organizacion/entidad')
  const main = page.getByRole('main')
  await expect(main.getByRole('heading', { name: 'Datos de la cooperativa', exact: true })).toBeVisible()
  await expect(main.getByRole('button', { name: 'Editar datos', exact: true })).toHaveCount(0)
  await switchLanguage(page, 'en')
  await expect(main.getByRole('heading', { name: 'Credit union details', exact: true })).toBeVisible()
  await expect(main.getByText('Cooperativa Ficticia Ñandú', { exact: true }).first()).toBeVisible()
  await expect(main.getByText('Activo', { exact: true })).toBeVisible()
  await expect(main.getByText('Tipo personalizado QA', { exact: true })).toBeVisible()
  await expect(main.getByText('1790000000001', { exact: true })).toBeVisible()
  await expect(main.getByRole('button', { name: 'Edit details', exact: true })).toHaveCount(0)
  await switchLanguage(page, 'es')
  await expect(main.getByRole('heading', { name: 'Datos de la cooperativa', exact: true })).toBeVisible()
  expect(api.mutations).toEqual([])
  expect(api.external).toEqual([])
  expect(api.navigations).toHaveLength(1)
})

test('edición y descarte abiertos conservan borrador, validación y avisos', async ({ page }, testInfo) => {
  const api = await simularEntidad(page, 'edicion')
  await page.goto('/organizacion/entidad')
  const main = page.getByRole('main')
  await main.getByRole('button', { name: 'Editar datos', exact: true }).click()
  await main.locator('#entidad-nombreComercial').fill('Borrador exacto QA ñ / 123')
  await main.locator('#entidad-razonSocial').fill('')
  await main.getByRole('button', { name: 'Guardar cambios', exact: true }).click()
  const validation = main.locator('#entidad-razonSocial-error')
  await expect(validation).toBeVisible()
  const errorEs = await validation.textContent()
  await switchLanguage(page, 'en')
  await expect(main.locator('#entidad-nombreComercial')).toHaveValue('Borrador exacto QA ñ / 123')
  await expect(validation).not.toHaveText(errorEs!)
  await main.getByRole('button', { name: 'Cancel', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await switchLanguage(page, 'es')
  await expect(dialog.getByRole('heading')).toContainText('¿Descartar los cambios?')
  await switchLanguage(page, 'en')
  await dialog.getByRole('button', { name: 'Keep editing', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await expect(main.locator('#entidad-nombreComercial')).toHaveValue('Borrador exacto QA ñ / 123')
  await main.locator('#entidad-razonSocial').fill(entidadQA.razonSocial)
  await main.getByRole('button', { name: 'Save changes', exact: true }).click()
  await expect(main.getByRole('alert')).toBeVisible()
  await expect(main.locator('#entidad-nombreComercial')).toHaveValue('Borrador exacto QA ñ / 123')
  const errorEn = await main.getByRole('alert').textContent()
  await switchLanguage(page, 'es')
  await expect(main.getByRole('alert')).not.toHaveText(errorEn!)
  await switchLanguage(page, 'en')
  await page.screenshot({ path: testInfo.outputPath('entidad-edicion-english.png'), fullPage: true })
  await main.getByRole('button', { name: 'Save changes', exact: true }).click()
  await expect(main.locator('#entidad-nombreComercial')).toHaveCount(0)
  const success = main.getByRole('status')
  await expect(success).toBeVisible()
  const successEn = await success.textContent()
  await switchLanguage(page, 'es')
  await expect(success).not.toHaveText(successEn!)
  await expect(main.getByText('Borrador exacto QA ñ / 123', { exact: true })).toBeVisible()
  expect(api.mutations).toEqual([{ nombreComercial: 'Borrador exacto QA ñ / 123' }, { nombreComercial: 'Borrador exacto QA ñ / 123' }])
  expect(api.unexpected).toEqual([])
  expect(api.external).toEqual([])
  expect(api.navigations).toHaveLength(1)
})

test('alta ausente mantiene valores y validación sin crear datos', async ({ page }) => {
  const api = await simularEntidad(page, 'ausente')
  await page.goto('/organizacion/entidad')
  const main = page.getByRole('main')
  await main.getByRole('button', { name: 'Crear cooperativa', exact: true }).click()
  await main.getByRole('button', { name: 'Crear cooperativa', exact: true }).click()
  await expect(main.locator('#entidad-razonSocial-error')).toBeVisible()
  const errorEs = await main.locator('#entidad-razonSocial-error').textContent()
  await main.locator('#entidad-nombreComercial').fill('Nuevo nombre QA ñ')
  await switchLanguage(page, 'en')
  await expect(main.locator('#entidad-razonSocial-error')).not.toHaveText(errorEs!)
  await expect(main.locator('#entidad-nombreComercial')).toHaveValue('Nuevo nombre QA ñ')
  await expect(main.locator('#entidad-tipoOrganizacion')).toHaveValue('Cooperativa de Ahorro y Credito')
  await switchLanguage(page, 'es')
  await expect(main.locator('#entidad-nombreComercial')).toHaveValue('Nuevo nombre QA ñ')
  expect(api.mutations).toEqual([])
  expect(api.external).toEqual([])
  expect(api.navigations).toHaveLength(1)
})

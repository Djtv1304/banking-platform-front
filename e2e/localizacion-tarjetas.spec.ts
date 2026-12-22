import { expect, test, type Page } from '@playwright/test'
import { switchLanguage } from './helpers/idioma-simulado'

const agency = { idAgencia: '001', codigo: 'QA', nombre: 'Agencia propia ñ', estado: 'A', principal: true }
const card = {
  idTarjeta: 321, idCuenta: 10, idCliente: 2, idProducto: 4,
  tipoTarjeta: 'Debito', nombreTarjeta: 'PERSONA PROPIA Ñ', numeroEnmascarado: '5000 00** **** 1234',
  estadoActual: 'Activa', esExtension: false, idTarjetaTitular: null, pinAsignado: true,
  fechaSolicitud: '2026-11-25', fechaResolucion: '2026-11-25T20:00:00Z',
  fechaEmision: '2026-11-25', fechaExpiracion: '2031-11-25',
  sobreDescargadoEn: '2026-11-25T20:00:00Z', envio: null,
}
const account = { idCuenta: 10, idProducto: 4, idAgencia: '001', tipoCuenta: 'Ahorro', numeroCuenta: '1000000010', estado: 'ACTIVA' }
const client = { idCliente: 2, identificacion: 'QA1234', tipoCliente: 'Natural', nombres: 'Persona propia', apellidos: 'Ñ', estado: 'Activo' }

async function prepare(page: Page) {
  const writes: string[] = []
  const fixtures: Record<string, unknown> = {
    '/auth/me': { idUsuario: 'tarjetas-qa', nombre: 'Operador QA', email: 'qa@example.invalid', roles: ['ADMIN'], permisos: ['tar-consultar', 'tar-estado', 'tar-pin'], idOrganizacion: null, idAgencia: '001' },
    '/auth/agencias': { idAgencia: '001', agenciasAsignadas: [agency], agenciasPermitidas: [agency], requiereSeleccionAgencia: false, alcanceGlobal: true },
    '/catalogos/agencias': [agency],
    '/aprobaciones/accesos': { puedeVer: true, puedeSolicitar: false, pendientesParaMi: 0, diasResaltar: 30 },
    '/tarjetas': { items: [card], total: 1 },
    '/tarjetas/por-renovar': { items: [card], total: 1 },
    '/tarjetas/321': card,
    '/tarjetas/321/historial': { items: [], total: 0 },
    '/cuentas': { items: [account], total: 1 },
    '/productos': [],
  }
  await page.addInitScript(() => { if (!localStorage.getItem('enquocoop-language')) localStorage.setItem('enquocoop-language', 'es') })
  await page.route('**/*', async route => {
    const req = route.request()
    const url = new URL(req.url())
    if (url.origin !== 'http://127.0.0.1:5176') return route.abort('blockedbyclient')
    if (!url.pathname.startsWith('/api/')) return route.continue()
    const resource = url.pathname.replace(/^\/api\/v1/, '')
    if (req.method() === 'POST' && resource === '/auth/refresh') return route.fulfill({ status: 204 })
    if (req.method() === 'POST' && resource === '/clientes/busqueda') return route.fulfill({ json: { items: [client], total: 1 } })
    if (req.method() !== 'GET' || resource.endsWith('/sobre-pin')) {
      writes.push(req.method() + ' ' + resource)
      return route.fulfill({ status: 405, json: { code: 'ESCRITURA_PROHIBIDA_EN_PRUEBA' } })
    }
    if (Object.hasOwn(fixtures, resource)) return route.fulfill({ json: fixtures[resource] })
    return route.fulfill({ status: 404, json: { code: 'RUTA_AJENA_AL_ESCENARIO' } })
  })
  return writes
}

test.use({ actionTimeout: 10_000 })

test('Tarjetas: consulta, detalle y cambio de estado sin recargar ni perder filtros y borrador', async ({ page }) => {
  test.setTimeout(90_000)
  const writes = await prepare(page)
  await page.goto('/tarjetas')
  const heading = page.getByRole('main').getByRole('heading', { level: 1 })
  await expect(heading).toHaveText('Consultar tarjetas')
  await page.locator('#idCliente').fill('2')
  await page.locator('#estado').selectOption('Activa')
  await switchLanguage(page, 'en')
  await expect(heading).toHaveText('Find cards')
  await expect(page.locator('#idCliente')).toHaveValue('2')
  await expect(page.locator('#estado')).toHaveValue('Activa')
  await expect(page.getByText(card.nombreTarjeta, { exact: true })).toBeVisible()
  await switchLanguage(page, 'es')
  await expect(page.locator('#idCliente')).toHaveValue('2')
  await page.getByRole('link', { name: card.numeroEnmascarado }).click()
  await expect(heading).toHaveText(card.numeroEnmascarado)
  await switchLanguage(page, 'en')
  await expect(page.getByRole('heading', { name: 'Card information' })).toBeVisible()
  await switchLanguage(page, 'es')
  await page.getByRole('button', { name: 'Bloquear', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('heading')).toContainText('Bloquear')
  await dialog.locator('#bloqueo-causa').click()
  await page.getByRole('option', { name: 'Otra' }).click()
  await dialog.locator('#bloqueo-detalle').fill('Borrador exacto ñ')
  await switchLanguage(page, 'en')
  await expect(dialog.getByRole('heading')).toContainText('Block')
  await expect(dialog.locator('#bloqueo-causa')).toHaveText('Other')
  await expect(dialog.locator('#bloqueo-detalle')).toHaveValue('Borrador exacto ñ')
  await switchLanguage(page, 'es')
  await expect(dialog.locator('#bloqueo-causa')).toHaveText('Otra')
  await expect(dialog.locator('#bloqueo-detalle')).toHaveValue('Borrador exacto ñ')
  await dialog.getByRole('button', { name: 'Volver' }).click()
  await expect(writes).toEqual([])
})

test('Tarjetas: solicitud cambia idioma y conserva la búsqueda, cuenta y nombre impreso', async ({ page }) => {
  test.setTimeout(90_000)
  const writes = await prepare(page)
  await page.goto('/solicitar-tarjeta')
  const heading = page.getByRole('main').getByRole('heading', { level: 1 })
  await expect(heading).toHaveText('Solicitar tarjeta')
  await page.getByLabel('Tipo de documento').selectOption('P')
  await page.locator('#identificacion').fill(client.identificacion)
  await page.getByRole('button', { name: 'Buscar', exact: true }).click()
  await page.locator('label').filter({ hasText: account.numeroCuenta }).click()
  await expect(page.locator('input[name="idCuenta"]')).toBeChecked()
  await page.locator('#nombreTarjeta').fill('NOMBRE PROPIO Ñ')
  await switchLanguage(page, 'en')
  await expect(heading).toHaveText('Request card')
  await expect(page.locator('#identificacion')).toHaveValue(client.identificacion)
  await expect(page.locator('input[name="idCuenta"]')).toBeChecked()
  await expect(page.locator('#nombreTarjeta')).toHaveValue('NOMBRE PROPIO Ñ')
  await switchLanguage(page, 'es')
  await expect(heading).toHaveText('Solicitar tarjeta')
  await expect(page.locator('#nombreTarjeta')).toHaveValue('NOMBRE PROPIO Ñ')
  await expect(writes).toEqual([])
})


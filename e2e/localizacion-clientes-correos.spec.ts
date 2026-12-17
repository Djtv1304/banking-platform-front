import { expect, test, type Page } from '@playwright/test'
import { switchLanguage } from './helpers/idioma-simulado'

const base = '/api/v1/clientes/42/emails'
const sec = 'a***@example.invalid', prim = 'p***@example.invalid'
const ui = (page: Page) => page.locator('section[aria-labelledby="titulo-correos-cliente"]')
async function escenario(page: Page, modo: string) {
  await page.addInitScript(() => localStorage.setItem('enquocoop-language', 'es'))
  let verificado = false
  let lista = [
    { idClienteEmail: 5, email: sec, etiqueta: 'Activo', verificado: false, fechaVerificacion: null as string | null, fechaCreacion: '2026-11-06T10:00:00Z' },
    { idClienteEmail: 6, email: 'b***@example.invalid', etiqueta: 'Guardar', verificado: true, fechaVerificacion: '2026-11-06T10:00:00Z', fechaCreacion: '2026-11-06T10:00:00Z' },
  ]
  const writes: { method: string; path: string; body: unknown }[] = [], blocked: string[] = [], documents: string[] = []
  page.on('request', req => { if (req.isNavigationRequest() && req.resourceType() === 'document' && req.frame() === page.mainFrame()) documents.push(req.url()) })
  await page.route('**/*', route => { const req = route.request(); if (new URL(req.url()).origin === 'http://127.0.0.1:5176' && ['GET', 'HEAD'].includes(req.method())) return route.continue(); blocked.push(req.method() + ' ' + req.url()); return route.abort() })
  await page.route('**/api/v1/**', async route => {
    const req = route.request(), path = new URL(req.url()).pathname, method = req.method()
    if (path === '/api/v1/auth/refresh' && method === 'POST') return route.fulfill({ status: 204 })
    if (path === '/api/v1/auth/me') return route.fulfill({ json: { idUsuario: 'qa-correos', nombre: 'Personal QA', email: 'qa@example.invalid', roles: ['ASESOR'], permisos: [], autorizacion: { activa: true, version: 'a'.repeat(64), funciones: ['clientes.consultar', 'clientes.correos.consultar', ...(modo === 'lectura' ? [] : ['clientes.correos.gestionar'])], rutas: [] }, idOrganizacion: null, idAgencia: '001' } })
    if (path === '/api/v1/auth/agencias') { const agencia = { idAgencia: '001', codigo: 'QA', nombre: 'Matriz QA', tipoAgencia: 'Matriz', provincia: 'Pichincha', ciudad: 'Quito', estado: 'A', principal: true }; return route.fulfill({ json: { idAgencia: '001', idAgenciaPrincipal: '001', agenciasAsignadas: [agencia], agenciasPermitidas: [agencia], requiereSeleccionAgencia: false, alcanceGlobal: false, agenciaEsMatriz: true } }) }
    if (method !== 'GET') {
      const permitido = (modo === 'alta' && path === base && method === 'POST') || (modo === 'secundario' && path === base + '/5/verificacion' && method === 'POST') || (modo === 'principal' && path === '/api/v1/clientes/42/email/verificacion' && method === 'POST') || (modo === 'baja' && path === base + '/5' && method === 'DELETE')
      if (!permitido) { blocked.push(method + ' ' + path); return route.fulfill({ status: 405, json: {} }) }
      const body = req.postData() ? req.postDataJSON() : null
      writes.push({ method, path, body })
      if (modo === 'alta') {
        if (writes.length === 1) return route.fulfill({ status: 400, json: { codigo: 'EXTERNO_QA', detail: 'Activo' } })
        const nuevo = { idClienteEmail: 7, email: 'n***@example.invalid', etiqueta: body.etiqueta, verificado: false, fechaVerificacion: null, fechaCreacion: '2026-11-06T10:00:00Z' }
        lista.push(nuevo); return route.fulfill({ status: 201, json: nuevo })
      }
      if (modo === 'baja') { lista = lista.filter(c => c.idClienteEmail !== 5); return route.fulfill({ status: 204 }) }
      if (modo === 'principal') { verificado = true; return route.fulfill({ json: { emailVerificado: true, fechaEmailVerificado: '2026-12-16T10:00:00Z' } }) }
      lista = lista.map(c => c.idClienteEmail === 5 ? { ...c, verificado: true, fechaVerificacion: '2026-12-16T10:00:00Z' } : c)
      return route.fulfill({ json: lista[0] })
    }
    if (path === '/api/v1/catalogos/agencias') return route.fulfill({ json: [] })
    if (path === base) return route.fulfill({ json: lista })
    if (path === '/api/v1/clientes/42') return route.fulfill({ json: { idCliente: 42, identificacion: '******4065', tipoDocumento: 'C', tipoCliente: 'Natural', nombres: 'Ana QA', apellidos: 'Prueba', razonSocial: null, estado: modo === 'bloqueado' ? 'Bloqueado' : 'Activo', email: prim, emailVerificado: verificado, telefonoCelular: '******4567', telefonoConvencional: null, nombreComercial: null, estadoCivil: 'Soltero', idActividadEconomica: null, fechaNacimiento: null, fechaNacimientoEnmascarada: '2000', fechaRegistro: '2026-11-06T10:00:00Z', direcciones: [], idAgenciaRegistro: '001' } })
    return route.fulfill({ status: 404, json: { code: 'RUTA_AJENA_AL_ESCENARIO' } })
  })
  await page.goto('/clientes-busqueda/42#ficha-contacto')
  await expect(ui(page).getByText(sec, { exact: false }).first()).toBeVisible()
  return { writes, blocked, documents }
}
async function borrador(page: Page) {
  await ui(page).locator('#correo-nuevo-42').fill('Nuevo.QA@Example.invalid')
  await ui(page).locator('#etiqueta-nueva-42').fill('Etiqueta propia ñ')
}
async function conserva(page: Page) {
  await expect(ui(page).locator('#correo-nuevo-42')).toHaveValue('Nuevo.QA@Example.invalid')
  await expect(ui(page).locator('#etiqueta-nueva-42')).toHaveValue('Etiqueta propia ñ')
}
test('alta conserva borrador, validación, error externo y aviso reactivo', async ({ page }) => {
  const api = await escenario(page, 'alta')
  await ui(page).getByRole('button', { name: 'Agregar correo', exact: true }).click()
  await expect(ui(page).getByRole('alert')).toContainText('Revisa los datos')
  await switchLanguage(page, 'en')
  await expect(ui(page).getByRole('alert')).toContainText('Review the information')
  await borrador(page)
  await switchLanguage(page, 'es'); await conserva(page)
  await ui(page).getByRole('button', { name: 'Agregar correo', exact: true }).click()
  await expect(ui(page).getByRole('alert')).toHaveText('Activo')
  await switchLanguage(page, 'en'); await conserva(page)
  await expect(ui(page).getByRole('alert')).toHaveText('Activo')
  await ui(page).getByRole('button', { name: 'Add email', exact: true }).click()
  await expect(ui(page).getByRole('status')).toHaveText('Secondary email added.')
  await expect(ui(page).locator('#correo-nuevo-42')).toHaveValue('')
  await switchLanguage(page, 'es')
  await expect(ui(page).getByRole('status')).toHaveText('Correo secundario agregado.')
  expect(api.writes).toEqual(Array.from({ length: 2 }, () => ({ method: 'POST', path: base, body: { email: 'nuevo.qa@example.invalid', etiqueta: 'Etiqueta propia ñ' } })))
  expect(api.blocked).toEqual([]); expect(api.documents).toHaveLength(1)
})
for (const modo of ['secundario', 'principal', 'baja']) test('confirmación ' + modo + ' conserva selección y borrador ES EN ES', async ({ page }, info) => {
  const api = await escenario(page, modo)
  await borrador(page)
  const card = ui(page).getByRole('listitem').filter({ hasText: sec })
  await (modo === 'principal' ? ui(page).getByRole('button', { name: 'Marcar como verificado el correo principal ' + prim, exact: true }) : card.getByRole('button', { name: (modo === 'baja' ? 'Quitar el correo ' : 'Marcar como verificado el correo ') + sec, exact: true })).click()
  await switchLanguage(page, 'en'); await conserva(page)
  if (modo === 'baja') await expect(card).toContainText('Remove ' + sec + '?')
  else await expect(ui(page).getByText(/^The system does not send emails/)).toBeVisible()
  await expect(card).toContainText('Activo')
  if (modo === 'secundario') await page.screenshot({ path: info.outputPath('correos-english.png'), fullPage: true })
  expect(api.writes).toEqual([])
  await switchLanguage(page, 'es'); await conserva(page)
  await ui(page).getByRole('button', { name: modo === 'baja' ? 'Sí, quitar' : 'Confirmar verificación', exact: true }).click()
  const es = modo === 'baja' ? 'Correo secundario quitado.' : modo === 'principal' ? 'Correo principal marcado como verificado por el personal.' : 'Correo secundario marcado como verificado por el personal.'
  const en = modo === 'baja' ? 'Secondary email removed.' : modo === 'principal' ? 'Primary email marked as verified by staff.' : 'Secondary email marked as verified by staff.'
  await expect(ui(page).getByRole('status')).toHaveText(es)
  await switchLanguage(page, 'en'); await conserva(page)
  await expect(ui(page).getByRole('status')).toHaveText(en)
  await switchLanguage(page, 'es'); await conserva(page)
  expect(api.writes).toEqual([{ method: modo === 'baja' ? 'DELETE' : 'POST', path: modo === 'principal' ? '/api/v1/clientes/42/email/verificacion' : base + (modo === 'baja' ? '/5' : '/5/verificacion'), body: null }])
  expect(api.blocked).toEqual([]); expect(api.documents).toHaveLength(1)
})
for (const modo of ['lectura', 'bloqueado']) test('restricciones ' + modo + ' conservan máscaras y etiquetas propias', async ({ page }) => {
  const api = await escenario(page, modo)
  for (const idioma of ['en', 'es'] as const) {
    await switchLanguage(page, idioma)
    await expect(ui(page)).toContainText(sec)
    await expect(ui(page).getByRole('listitem').filter({ hasText: sec })).toContainText('Activo')
    await expect(ui(page).getByRole('button')).toHaveCount(0)
    await expect(ui(page).locator('#correo-nuevo-42')).toHaveCount(0)
  }
  expect(api.writes).toEqual([]); expect(api.blocked).toEqual([]); expect(api.documents).toHaveLength(1)
})
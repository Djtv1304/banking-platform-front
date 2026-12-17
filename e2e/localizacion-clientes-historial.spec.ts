import { expect, test, type Page } from '@playwright/test'
import { switchLanguage } from './helpers/idioma-simulado'

const registros = (page: Page) => page.locator('section').filter({ has: page.getByRole('heading', { name: /^(Historial de cambios|Change history)$/ }) })
const auditoria = (page: Page) => page.locator('section').filter({ has: page.getByRole('heading', { name: /^(Historial de auditoría|Audit history)$/ }) })
async function entorno(page: Page, modo: string) {
  await page.addInitScript(() => localStorage.setItem('enquocoop-language', 'es'))
  const reads: string[] = [], blocked: string[] = [], documents: string[] = []
  let fallo = modo === 'error'
  page.on('request', req => { if (req.isNavigationRequest() && req.resourceType() === 'document' && req.frame() === page.mainFrame()) documents.push(req.url()) })
  await page.route('**/*', route => { const req = route.request(); if (new URL(req.url()).origin === 'http://127.0.0.1:5176' && ['GET', 'HEAD'].includes(req.method())) return route.continue(); blocked.push(req.method() + ' ' + req.url()); return route.abort() })
  await page.route('**/api/v1/**', async route => {
    const req = route.request(), url = new URL(req.url()), path = url.pathname
    if (path === '/api/v1/auth/refresh' && req.method() === 'POST') return route.fulfill({ status: 204 })
    if (req.method() !== 'GET') { blocked.push(req.method() + ' ' + path); return route.fulfill({ status: 405, json: {} }) }
    reads.push(path + url.search)
    if (path === '/api/v1/auth/me') return route.fulfill({ json: { idUsuario: 'qa-historial', nombre: 'Personal QA', email: 'qa@example.invalid', roles: ['SUPERVISOR'], permisos: [], autorizacion: { activa: true, version: 'a'.repeat(64), funciones: modo === 'denegado' ? [] : modo === 'restringido' ? ['clientes.verHistorial'] : ['clientes.consultar', 'clientes.verHistorial'], rutas: [] }, idOrganizacion: null, idAgencia: '001' } })
    if (path === '/api/v1/auth/agencias') { const agencia = { idAgencia: '001', codigo: 'QA', nombre: 'Matriz QA', tipoAgencia: 'Matriz', provincia: 'Pichincha', ciudad: 'Quito', estado: 'A', principal: true }; return route.fulfill({ json: { idAgencia: '001', idAgenciaPrincipal: '001', agenciasAsignadas: [agencia], agenciasPermitidas: [agencia], requiereSeleccionAgencia: false, alcanceGlobal: false, agenciaEsMatriz: true } }) }
    if (path === '/api/v1/catalogos/agencias') return route.fulfill({ json: [] })
    if (path === '/api/v1/clientes/42/historial') {
      if (fallo) return route.fulfill({ status: 400, json: { codigo: 'EXTERNO_QA', detail: 'Activo' } })
      const pageNum = Number(url.searchParams.get('page') ?? 1)
      const item = { idHistorial: pageNum, tipoOperacion: 'OPERACION_PROPIA_QA', campoModificado: 'campoPropio', valorAnterior: 'Activo', valorNuevo: 'Guardar', modificadoPor: 7, direccionIP: '192.0.2.42', fechaModificacion: '2026-12-15T23:59:03.123456-05:00', observaciones: 'Motivo propio ñ', idSolicitud: 321 }
      const items = modo === 'vacio' ? [] : pageNum === 2 ? [{ ...item, idHistorial: 99, observaciones: 'Motivo página 2 ñ' }] : [item, { ...item, idHistorial: 2, valorNuevo: null, observaciones: JSON.stringify({ v: 1, valorNuevo: false, motivo: 'Motivo legado ñ' }) }, { ...item, idHistorial: 3, valorNuevo: null, valorAnterior: null, observaciones: 'Texto legado libre ñ', idSolicitud: null }]
      return route.fulfill({ json: { items, total: modo === 'vacio' ? 0 : 21, page: pageNum, pageSize: 20 } })
    }
    if (path === '/api/v1/auditoria/objetivos/Clientes.Cliente/42/eventos') {
      const pageNum = Number(url.searchParams.get('page') ?? 1)
      return route.fulfill({ json: { items: [{ id: pageNum, idEvento: 'QA-evento', codigoEvento: 'CODIGO_PROPIO_QA', modulo: 'Clientes', severidad: 'Informativo', fechaHoraUtc: '2026-12-15T23:59:00Z', fechaHoraLocal: '2026-12-15T18:59:00', usuario: 7, nombreUsuario: 'Nombre Activo ñ', agencia: '001', canal: 'QA', origen: 'QA', resultado: 'Exitoso', tipoObjetivo: 'Clientes.Cliente', idObjetivo: '42', correlacion: null, descripcion: 'Descripción propia ñ', formatoAnterior: false }], total: 11, page: pageNum, pageSize: 10 } })
    }
    if (path === '/api/v1/clientes/42') return route.fulfill({ json: { idCliente: 42, identificacion: '******4065', tipoDocumento: 'C', tipoCliente: 'Natural', nombres: 'Ana QA', apellidos: 'Prueba', razonSocial: null, estado: 'Activo', motivoEstado: 'Motivo propio Activo ñ', email: 'a***@example.invalid', emailVerificado: false, telefonoCelular: '******4567', telefonoConvencional: null, nombreComercial: null, estadoCivil: 'Soltero', idActividadEconomica: null, fechaNacimiento: null, fechaNacimientoEnmascarada: '2000', fechaRegistro: '2025-01-15T10:00:00Z', direcciones: [], idAgenciaRegistro: '001' } })
    return route.fulfill({ status: 404, json: { code: 'RUTA_AJENA_AL_ESCENARIO' } })
  })
  await page.goto('/clientes-busqueda/42')
  if (!['restringido', 'denegado'].includes(modo)) await page.getByRole('button', { name: 'Ver historial', exact: true }).click()
  return { reads, blocked, documents, recuperar: () => { fallo = false } }
}
function aislado(api: Awaited<ReturnType<typeof entorno>>) { expect(api.blocked).toEqual([]); expect(api.documents).toHaveLength(1) }

test('diálogo conserva cliente, valores originales, motivo y página al alternar', async ({ page }, info) => {
  const api = await entorno(page, 'normal')
  const tabla = registros(page)
  await expect(tabla.getByRole('cell', { name: /Motivo legado ñ/ })).toBeVisible()
  await expect(tabla.getByRole('cell', { name: 'false', exact: true })).toBeVisible()
  await expect(tabla.getByText('Texto legado libre ñ', { exact: true })).toBeVisible()
  await tabla.getByRole('button', { name: 'Siguiente', exact: true }).click()
  await expect(tabla).toContainText('Motivo página 2 ñ')
  await switchLanguage(page, 'en')
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'Client history', exact: true })).toBeVisible()
  await expect(tabla).toContainText('Page 2 of 2 · 21 results')
  await expect(tabla).toContainText('Motivo página 2 ñ')
  await expect(tabla.getByRole('cell', { name: 'Activo', exact: true })).toBeVisible()
  await expect(tabla.getByRole('cell', { name: 'Guardar', exact: true })).toBeVisible()
  await expect(tabla).toContainText('OPERACION_PROPIA_QA')
  await expect(tabla).toContainText('campoPropio')
  await expect(tabla.locator('time')).toHaveAttribute('datetime', '2026-12-15T23:59:03.123456-05:00')
  await expect(tabla.locator('time')).toContainText('Dec 15, 2026 23:59:03.123456-05:00')
  await expect(tabla.getByRole('link')).toHaveAttribute('href', '/aprobaciones/321')
  await expect(page.getByRole('dialog')).toContainText('#42')
  await page.screenshot({ path: info.outputPath('historial-pagina-english.png'), fullPage: true })
  await switchLanguage(page, 'es')
  await expect(tabla).toContainText('Página 2 de 2 · 21 resultados')
  await expect(tabla).toContainText('Motivo página 2 ñ')
  expect(api.reads.filter(r => r.startsWith('/api/v1/clientes/42/historial')).length).toBe(2)
  aislado(api)
})
test('acceso restringido sigue idioma y conserva paginación independiente de auditoría', async ({ page }) => {
  const api = await entorno(page, 'restringido')
  await expect(registros(page)).toContainText('Motivo propio ñ')
  await expect(auditoria(page)).toContainText('Descripción propia ñ')
  await switchLanguage(page, 'en')
  await expect(auditoria(page).getByRole('heading', { name: 'Audit history', exact: true })).toBeVisible()
  await auditoria(page).getByRole('button', { name: 'Next', exact: true }).click()
  await expect(auditoria(page)).toContainText('page 2 of 2')
  await expect(registros(page)).toContainText('Page 1 of 2 · 21 results')
  await expect(auditoria(page)).toContainText('Nombre Activo ñ')
  await switchLanguage(page, 'es')
  await expect(auditoria(page)).toContainText('página 2 de 2')
  expect(api.reads.some(r => r === '/api/v1/clientes/42')).toBe(false)
  aislado(api)
})
test('error externo literal y reintento ES EN ES conserva cliente', async ({ page }) => {
  const api = await entorno(page, 'error')
  await expect(registros(page).getByRole('alert')).toContainText('Activo')
  await switchLanguage(page, 'en')
  await expect(registros(page).getByRole('alert')).toContainText('Activo')
  api.recuperar()
  await registros(page).getByRole('button', { name: 'Retry', exact: true }).click()
  await expect(registros(page)).toContainText('Motivo propio ñ')
  await switchLanguage(page, 'es')
  await expect(registros(page)).toContainText('Texto legado libre ñ')
  await expect(page.getByRole('dialog')).toContainText('#42')
  aislado(api)
})
test('vacío y paginación sin resultados siguen ES EN ES', async ({ page }) => {
  const api = await entorno(page, 'vacio')
  await expect(registros(page).getByRole('status')).toBeVisible()
  await switchLanguage(page, 'en')
  await expect(registros(page)).toContainText('Page 1 of 1 · 0 results')
  await expect(registros(page).getByRole('button', { name: 'Previous', exact: true })).toBeDisabled()
  await expect(registros(page).getByRole('button', { name: 'Next', exact: true })).toBeDisabled()
  await switchLanguage(page, 'es')
  await expect(registros(page)).toContainText('Todavía no hay cambios registrados.')
  aislado(api)
})
test('sin permiso no solicita ni muestra historial', async ({ page }) => {
  const api = await entorno(page, 'denegado')
  for (const idioma of ['en', 'es'] as const) {
    await switchLanguage(page, idioma)
    await expect(page.getByRole('button', { name: /^(Ver historial|View history)$/ })).toHaveCount(0)
    await expect(registros(page)).toHaveCount(0)
    await expect(auditoria(page)).toHaveCount(0)
  }
  expect(api.reads.some(r => r.includes('/historial') || r.includes('/auditoria/objetivos'))).toBe(false)
  aislado(api)
})
import { expect, test, type Page } from '@playwright/test'
import { switchLanguage } from './helpers/idioma-simulado'

const archivosBase = '/api/v1/clientes/42/archivos', documentosBase = '/api/v1/clientes/42/documentos'
const nombre = 'Activo ñ.png', clase = 'Clase propia ñ'
const documento = { idDocumento: 2, tipoDocumento: 'QA', nombreTipo: 'Documento propio ñ', numero: '******DOC-2', codigoPaisEmision: 'ECU', fechaEmision: '2025-01-15', fechaVencimiento: '2028-11-30', principal: false, tipoActivo: true, permitePrincipal: true, estado: 'VIGENTE', version: 'v2' }
const panel = (page: Page) => page.getByRole('tabpanel')
async function preparar(page: Page, modo: string, area = 'archivos') {
  await page.addInitScript(() => localStorage.setItem('enquocoop-language', 'es'))
  const archivo = { idArchivo: 9, claseDocumento: 'QA', nombreOriginal: nombre, tipoContenido: 'image/png', tamanoBytes: 70, estadoAnalisis: 'Limpio', version: 2, reemplazado: false, idArchivoAnterior: 8, fechaSubida: '2026-11-30T20:00:00Z' }
  const clases = [{ codigo: 'QA', nombre: clase, obligatorioNatural: false, obligatorioJuridico: false }]
  const lista = [archivo, { ...archivo, idArchivo: 10, nombreOriginal: 'rechazado.pdf', tipoContenido: 'application/pdf', estadoAnalisis: 'Rechazado' }, { ...archivo, idArchivo: 11, nombreOriginal: 'pendiente.pdf', tipoContenido: 'application/pdf', estadoAnalisis: 'Pendiente' }, { ...archivo, idArchivo: 8, version: 1, nombreOriginal: 'Anterior ñ.png', reemplazado: true, idArchivoAnterior: null }]
  const writes: { method: string; path: string; body: string | null }[] = [], blocked: string[] = [], documents: string[] = [], reads: string[] = []
  let aperturas = 0
  page.on('request', req => { if (req.isNavigationRequest() && req.resourceType() === 'document' && req.frame() === page.mainFrame()) documents.push(req.url()) })
  await page.route('**/*', route => { const req = route.request(); if (new URL(req.url()).origin === 'http://127.0.0.1:5176' && ['GET', 'HEAD'].includes(req.method())) return route.continue(); blocked.push(req.method() + ' ' + req.url()); return route.abort() })
  await page.route('**/api/v1/**', async route => {
    const req = route.request(), path = new URL(req.url()).pathname, method = req.method()
    if (path === '/api/v1/auth/refresh' && method === 'POST') return route.fulfill({ status: 204 })
    if (path === '/api/v1/auth/me') {
      const funciones = ['clientes.consultar', ...(modo === 'lectura' ? [] : ['clientes.editar']), ...(modo === 'solo-subir' ? [] : ['clientes.archivos.consultar']), ...(modo === 'lectura' ? [] : ['clientes.archivos.gestionar'])]
      return route.fulfill({ json: { idUsuario: 'qa-archivos', nombre: 'Personal QA', email: 'qa@example.invalid', roles: ['ASESOR'], permisos: [], autorizacion: { activa: true, version: 'a'.repeat(64), funciones, rutas: [] }, idOrganizacion: null, idAgencia: '001' } })
    }
    if (path === '/api/v1/auth/agencias') { const agencia = { idAgencia: '001', codigo: 'QA', nombre: 'Matriz QA', tipoAgencia: 'Matriz', provincia: 'Pichincha', ciudad: 'Quito', estado: 'A', principal: true }; return route.fulfill({ json: { idAgencia: '001', idAgenciaPrincipal: '001', agenciasAsignadas: [agencia], agenciasPermitidas: [agencia], requiereSeleccionAgencia: false, alcanceGlobal: false, agenciaEsMatriz: true } }) }
    if (method !== 'GET') {
      const permitido = (modo === 'reemplazo' && path === archivosBase && method === 'POST') || (modo === 'agregar' && path === documentosBase && method === 'POST') || (modo === 'acciones' && path === documentosBase + '/2/principal' && method === 'PUT')
      if (!permitido) { blocked.push(method + ' ' + path); return route.fulfill({ status: 405, json: {} }) }
      writes.push({ method, path, body: req.postData() })
      if (modo === 'acciones') return route.fulfill({ status: 202, json: { idSolicitud: 321, estado: 'Pendiente', requiereAprobacion: true } })
      if (writes.length === 1) return route.fulfill({ status: 400, json: { codigo: 'EXTERNO_QA', detail: 'Activo' } })
      if (modo === 'agregar') return route.fulfill({ status: 201, json: { ...documento, idDocumento: 3 } })
      return route.fulfill({ status: 201, json: { ...archivo, idArchivo: 12, version: 3, idArchivoAnterior: 9 } })
    }
    reads.push(path)
    if (path === '/api/v1/catalogos/agencias') return route.fulfill({ json: [] })
    if (path === '/api/v1/catalogos/paises') return route.fulfill({ json: [{ codigoPais: 'ECU', codigoNumerico: '218', nombrePais: 'Ecuador' }] })
    if (path === '/api/v1/catalogos/tipos-documento') return route.fulfill({ json: [{ codigo: 'QA', nombre: 'Documento propio ñ', algoritmo: 'NINGUNO', patronCaracteres: 'ALFANUMERICO', longitudMinima: 1, longitudMaxima: 20, aplicaNatural: true, aplicaJuridico: true, digitoVerificadorBloquea: false, requierePais: true, requiereVencimiento: false, permitePrincipal: true, accionAlVencer: 'Avisar', activo: true, version: 'v1' }] })
    if (path === documentosBase) return route.fulfill({ json: [documento, { ...documento, idDocumento: 4, numero: '******DOC-4', estado: 'ANULADO', permitePrincipal: false }] })
    if (path === archivosBase + '/clases') return route.fulfill({ json: { clases, maxBytes: 100 } })
    if (path === archivosBase) return route.fulfill({ json: { clases, maxBytes: 100, archivos: lista } })
    if (path === archivosBase + '/9/contenido') {
      if (++aperturas === 1) return route.fulfill({ status: 503, json: { code: 'ALMACENAMIENTO_NO_DISPONIBLE' } })
      return route.fulfill({ contentType: 'image/png', headers: { 'content-disposition': 'attachment; filename="qa.png"' }, body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j5WQAAAAASUVORK5CYII=', 'base64') })
    }
    if (path === '/api/v1/clientes/42') return route.fulfill({ json: { idCliente: 42, identificacion: '******4065', tipoDocumento: 'C', tipoCliente: 'Natural', nombres: 'Ana QA', apellidos: 'Prueba', razonSocial: null, estado: 'Activo', email: 'a***@example.invalid', emailVerificado: false, telefonoCelular: '******4567', telefonoConvencional: null, nombreComercial: null, estadoCivil: 'Soltero', idActividadEconomica: null, fechaNacimiento: null, fechaNacimientoEnmascarada: '2000', fechaRegistro: '2026-11-06T10:00:00Z', direcciones: [], idAgenciaRegistro: '001' } })
    return route.fulfill({ status: 404, json: { code: 'RUTA_AJENA_AL_ESCENARIO' } })
  })
  await page.goto('/clientes-busqueda/42#ficha-' + area)
  return { writes, blocked, documents, reads }
}
function sinReales(api: Awaited<ReturnType<typeof preparar>>) { expect(api.blocked).toEqual([]); expect(api.documents).toHaveLength(1) }
async function archivoSeleccionado(page: Page, esperado: string) { expect(await page.locator('#cliente-archivo').evaluate((el: HTMLInputElement) => el.files?.[0]?.name)).toBe(esperado); await expect(page.locator('#archivo-clase')).toHaveValue('QA') }

test('archivo: conserva reemplazo, File, clase y validación sin recargar', async ({ page }) => {
  const api = await preparar(page, 'reemplazo')
  const card = panel(page).getByRole('listitem').filter({ hasText: nombre })
  await card.getByRole('button', { name: 'Reemplazar', exact: true }).click()
  await page.locator('#cliente-archivo').setInputFiles({ name: 'Borrador ñ.png', mimeType: 'image/png', buffer: Buffer.alloc(101) })
  await panel(page).getByRole('button', { name: 'Guardar nueva versión', exact: true }).click()
  await expect(panel(page).getByRole('alert')).toContainText('100')
  await switchLanguage(page, 'en'); await archivoSeleccionado(page, 'Borrador ñ.png')
  await expect(panel(page).getByRole('alert')).toHaveText('The file must contain data and be no larger than 100 bytes.')
  await expect(page.locator('#archivo-clase')).toContainText(clase)
  await expect(panel(page)).toContainText(nombre)
  await switchLanguage(page, 'es'); await archivoSeleccionado(page, 'Borrador ñ.png')
  expect(api.writes).toEqual([])
  await page.locator('#cliente-archivo').setInputFiles({ name: 'Borrador ñ.png', mimeType: 'image/png', buffer: Buffer.from('archivo ficticio QA') })
  await panel(page).getByRole('button', { name: 'Guardar nueva versión', exact: true }).click()
  await expect(panel(page).getByRole('alert')).toHaveText('Activo')
  await switchLanguage(page, 'en'); await archivoSeleccionado(page, 'Borrador ñ.png')
  await expect(panel(page).getByRole('alert')).toHaveText('Activo')
  await panel(page).getByRole('button', { name: 'Save new version', exact: true }).click()
  await expect(panel(page).getByRole('status').filter({ hasText: 'The file was saved.' })).toHaveText('The file was saved.')
  await switchLanguage(page, 'es')
  await expect(panel(page).getByRole('status')).toHaveText('El archivo quedó guardado.')
  expect(api.writes).toHaveLength(2)
  for (const write of api.writes) { expect(write.path).toBe(archivosBase); expect(write.body).toContain('name="claseDocumento"'); expect(write.body).toContain('QA'); expect(write.body).toContain('name="reemplazarIdArchivo"'); expect(write.body).toContain('9'); expect(write.body).toContain('archivo ficticio QA') }
  expect(await page.locator('#cliente-archivo').evaluate((el: HTMLInputElement) => el.files?.length)).toBe(0)
  sinReales(api)
})
test('archivo: error de almacenamiento, estados y vista ficticia ES EN ES', async ({ page }, info) => {
  const api = await preparar(page, 'lectura')
  const card = panel(page).getByRole('listitem').filter({ hasText: nombre })
  for (const n of ['rechazado.pdf', 'pendiente.pdf']) await expect(panel(page).getByRole('listitem').filter({ hasText: n }).getByRole('button')).toHaveCount(0)
  await card.getByRole('button', { name: 'Ver', exact: true }).click()
  await expect(panel(page).getByRole('alert')).toContainText('No se pudo abrir')
  await switchLanguage(page, 'en')
  await expect(panel(page).getByRole('alert')).toHaveText('The file could not be opened right now. Try again later.')
  await expect(panel(page).getByRole('listitem').filter({ hasText: 'rechazado.pdf' })).toContainText('Rejected')
  await expect(panel(page).getByRole('listitem').filter({ hasText: 'pendiente.pdf' })).toContainText('Pending')
  await expect(panel(page).getByRole('listitem').filter({ hasText: 'Anterior ñ.png' })).toContainText('Version 1 (previous)')
  await card.getByRole('button', { name: 'View', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('img', { name: nombre })).toBeVisible()
  await switchLanguage(page, 'es')
  await expect(dialog.getByRole('heading', { name: 'Vista del archivo', exact: true })).toBeVisible()
  await switchLanguage(page, 'en')
  await expect(dialog.getByRole('img', { name: nombre })).toBeVisible()
  await page.screenshot({ path: info.outputPath('archivos-vista-english.png'), fullPage: true })
  await page.keyboard.press('Escape')
  await switchLanguage(page, 'es')
  expect(api.writes).toEqual([]); sinReales(api)
})
test('archivo: permiso solo de carga no revela listado ni contenido', async ({ page }) => {
  const api = await preparar(page, 'solo-subir')
  await expect(page.locator('#cliente-archivo')).toBeVisible()
  await page.locator('#archivo-clase').selectOption('QA')
  await page.locator('#cliente-archivo').setInputFiles({ name: 'Solo borrador.png', mimeType: 'image/png', buffer: Buffer.from('QA') })
  await switchLanguage(page, 'en'); await archivoSeleccionado(page, 'Solo borrador.png')
  await expect(panel(page).getByRole('list')).toHaveCount(0)
  await switchLanguage(page, 'es'); await archivoSeleccionado(page, 'Solo borrador.png')
  expect(api.reads).not.toContain(archivosBase)
  expect(api.writes).toEqual([]); sinReales(api)
})
test('documento: tipo, país, fecha, número y motivo conservados en diálogo abierto', async ({ page }, info) => {
  const api = await preparar(page, 'agregar', 'documentos')
  await panel(page).getByRole('button', { name: 'Agregar documento', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.locator('#gestion-documento-tipo').click()
  await page.getByRole('option', { name: 'Documento propio ñ', exact: true }).click()
  await dialog.locator('#gestion-documento-emisor').click()
  await page.getByRole('option', { name: 'Ecuador', exact: true }).click()
  await dialog.locator('#gestion-documento-numero').fill('QA123')
  await dialog.locator('#gestion-documento-motivo').fill('Motivo propio ñ')
  await dialog.locator('#gestion-documento-emision').fill('15')
  await dialog.locator('#gestion-documento-emision-mes').selectOption('01')
  await dialog.locator('#gestion-documento-emision-anio').fill('2025')
  await switchLanguage(page, 'en')
  await expect(dialog.getByRole('heading', { name: 'Add document', exact: true })).toBeVisible()
  await expect(dialog.locator('#gestion-documento-tipo')).toHaveText('Documento propio ñ')
  await expect(dialog.locator('#gestion-documento-emisor')).toHaveText('Ecuador')
  await expect(dialog.locator('#gestion-documento-numero')).toHaveValue('QA123')
  await expect(dialog.locator('#gestion-documento-motivo')).toHaveValue('Motivo propio ñ')
  await expect(dialog.locator('#gestion-documento-emision-mes')).toHaveValue('01')
  await expect(dialog.locator('#gestion-documento-emision-anio')).toHaveValue('2025')
  await page.screenshot({ path: info.outputPath('documentos-borrador-english.png'), fullPage: true })
  await switchLanguage(page, 'es')
  await dialog.getByRole('button', { name: 'Confirmar', exact: true }).click()
  await expect(dialog.getByRole('alert')).toHaveText('Activo')
  await switchLanguage(page, 'en')
  await expect(dialog.getByRole('alert')).toHaveText('Activo')
  await dialog.getByRole('button', { name: 'Confirm', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  expect(api.writes.map(w => JSON.parse(w.body!))).toEqual(Array.from({ length: 2 }, () => ({ tipoDocumento: 'QA', numero: 'QA123', codigoPaisEmision: 'ECU', motivo: 'Motivo propio ñ', fechaEmision: '2025-01-15', fechaVencimiento: null })))
  sinReales(api)
})
test('documento: acciones conservan documento y motivo; solicitud queda pendiente', async ({ page }) => {
  const api = await preparar(page, 'acciones', 'documentos')
  const card = panel(page).getByRole('article').filter({ hasText: documento.numero })
  const acciones = [
    ['Renovar o completar', 'Renew or complete details'],
    ['Marcar error', 'Flag identification for correction'],
    ['Anular', 'Void record'],
    ['Reemplazar y anular principal erróneo', 'Request correction of primary document'],
    ['Solicitar como principal', 'Request as primary'],
  ]
  for (const [boton, titulo] of acciones) {
    await card.getByRole('button', { name: boton, exact: true }).click()
    const dialog = page.getByRole('dialog')
    await dialog.locator('#gestion-documento-motivo').fill('Motivo conservado ñ')
    await switchLanguage(page, 'en')
    await expect(dialog.getByRole('heading', { name: titulo, exact: true })).toBeVisible()
    await expect(dialog).toContainText(documento.numero)
    await expect(dialog.locator('#gestion-documento-motivo')).toHaveValue('Motivo conservado ñ')
    await switchLanguage(page, 'es')
    await expect(dialog.locator('#gestion-documento-motivo')).toHaveValue('Motivo conservado ñ')
    if (boton === 'Solicitar como principal') await dialog.getByRole('button', { name: 'Confirmar', exact: true }).click()
    else await dialog.getByRole('button', { name: 'Cancelar', exact: true }).click()
    await expect(dialog).toHaveCount(0)
  }
  await expect(panel(page)).toContainText('Solicitud #321 pendiente de aprobación.')
  await switchLanguage(page, 'en')
  await expect(panel(page)).toContainText('#321')
  await expect(panel(page)).not.toContainText('pendiente de aprobación')
  expect(api.writes).toHaveLength(1)
  expect(JSON.parse(api.writes[0].body!)).toEqual({ version: 'v2', motivo: 'Motivo conservado ñ', anularAnterior: false })
  sinReales(api)
})
test('documentos y archivos: solo consulta conserva contenido sin habilitar edición', async ({ page }) => {
  const api = await preparar(page, 'lectura', 'documentos')
  for (const idioma of ['en', 'es'] as const) {
    await switchLanguage(page, idioma)
    await expect(panel(page)).toContainText('Documento propio ñ')
    await expect(panel(page)).toContainText(documento.numero)
    await expect(panel(page).getByRole('button')).toHaveCount(0)
  }
  await page.getByRole('tab', { name: 'Archivos', exact: true }).click()
  await switchLanguage(page, 'en')
  await expect(page.locator('#cliente-archivo')).toHaveCount(0)
  await expect(panel(page).getByRole('button', { name: /Replace|Upload|Save/ })).toHaveCount(0)
  expect(api.writes).toEqual([]); sinReales(api)
})
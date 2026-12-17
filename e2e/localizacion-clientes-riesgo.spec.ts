import { expect, test, type Page } from '@playwright/test'
import { switchLanguage } from './helpers/idioma-simulado'

test.use({ locale: 'es-EC' })
const observaciones = 'Borrador exacto ñ / 123'
const motivo = 'Reevaluación solicitada QA ñ / 123'
async function riesgo(page: Page, modo: 'historial' | 'evaluar' | 'solicitud' | 'lectura' | 'error' = 'historial') {
  await page.addInitScript(() => localStorage.setItem('enquocoop-language', 'es'))
  const writes: { path: string; body: unknown }[] = [], blocked: string[] = [], documents: string[] = []
  const actual = { idEvaluacion: 7, idCliente: 42, fechaEvaluacion: '2026-12-16T10:00:00-05:00', evaluador: 9, esVigente: true, vigenteHasta: '2099-01-01', idSolicitud: null, nivelRiesgoLAFT: 'Bajo', esPEP: false, resultadoEvaluacion: 'Aprobado', tieneAntecedentes: true, idTipoAntecedente: 1, antecedentes: [1], observaciones: 'Activo' }
  const anterior = { ...actual, idEvaluacion: 6, esVigente: false, nivelRiesgoLAFT: 'Medio', resultadoEvaluacion: 'Observado', observaciones: 'Guardar', fechaEvaluacion: '2026-12-01T10:00:00' }
  let registrada = false
  page.on('request', req => { if (req.isNavigationRequest() && req.resourceType() === 'document' && req.frame() === page.mainFrame()) documents.push(req.url()) })
  await page.route('**/*', route => { const req = route.request(); if (new URL(req.url()).origin === 'http://127.0.0.1:5176' && ['GET', 'HEAD'].includes(req.method())) return route.continue(); blocked.push(req.method() + ' ' + req.url()); return route.abort() })
  await page.route('**/api/v1/**', async route => {
    const req = route.request(), url = new URL(req.url()), path = url.pathname
    if (path === '/api/v1/auth/refresh' && req.method() === 'POST') return route.fulfill({ status: 204 })
    if (path === '/api/v1/auth/me') return route.fulfill({ json: { idUsuario: 'qa-riesgo', nombre: 'Personal QA', email: 'qa@example.invalid', roles: ['ASESOR'], permisos: [], autorizacion: { activa: true, version: 'a'.repeat(64), funciones: ['clientes.riesgo.consultar', ...(modo === 'lectura' ? [] : ['clientes.consultar', 'clientes.riesgo.evaluar'])], rutas: [] }, idOrganizacion: null, idAgencia: '001' } })
    if (path === '/api/v1/auth/agencias') { const agencia = { idAgencia: '001', codigo: 'QA', nombre: 'Matriz QA', tipoAgencia: 'Matriz', provincia: 'Pichincha', ciudad: 'Quito', estado: 'A', principal: true }; return route.fulfill({ json: { idAgencia: '001', idAgenciaPrincipal: '001', agenciasAsignadas: [agencia], agenciasPermitidas: [agencia], requiereSeleccionAgencia: false, alcanceGlobal: false, agenciaEsMatriz: true } }) }
    if (path === '/api/v1/clientes/42') return route.fulfill({ json: { idCliente: 42, identificacion: '******4065', tipoDocumento: 'C', tipoCliente: 'Natural', nombres: 'Ana QA', apellidos: 'Prueba', razonSocial: null, estado: 'Activo', email: 'a***@example.invalid', telefonoCelular: '******4567', telefonoConvencional: null, nombreComercial: null, estadoCivil: 'Soltero', idActividadEconomica: null, fechaNacimiento: null, fechaNacimientoEnmascarada: '2000', fechaRegistro: '2026-11-06T10:00:00Z', direcciones: [], emailVerificado: false, idAgenciaRegistro: '001' } })
    if (path === '/api/v1/catalogos/agencias') return route.fulfill({ json: [] })
    if (path === '/api/v1/catalogos/tipos-antecedente') return route.fulfill({ json: [
      { idTipoAntecedente: 1, nombre: 'Activo', categoria: 'EnRevision', grupoCoip: 'Guardar', puedeImpedirVinculacion: false },
      { idTipoAntecedente: 2, nombre: 'Antecedente propio ñ', categoria: 'Alto', grupoCoip: null, puedeImpedirVinculacion: false },
    ] })
    const base = '/api/v1/clientes/42/evaluaciones-riesgo'
    if (path === base && req.method() === 'POST') { writes.push({ path, body: req.postDataJSON() }); registrada = true; return route.fulfill({ status: 201, json: { ...actual, idEvaluacion: 8, observaciones, estadoCliente: 'Activo' } }) }
    if (path === base + '/reevaluaciones' && req.method() === 'POST') { writes.push({ path, body: req.postDataJSON() }); return route.fulfill({ status: 202, json: { idSolicitud: 42, estado: 'Pendiente', requiereAprobacion: true } }) }
    if (req.method() !== 'GET') { blocked.push(req.method() + ' ' + path); return route.fulfill({ status: 405, json: { code: 'ESCRITURA_BLOQUEADA' } }) }
    if (path === base) return modo === 'error' ? route.fulfill({ status: 500, json: { codigo: 'EXTERNO_QA', detail: 'Error propio de proveedor QA' } }) : route.fulfill({ json: registrada ? [{ ...actual, idEvaluacion: 8, observaciones }, { ...actual, esVigente: false }, anterior] : [actual, anterior] })
    if (path === base + '/estado') return route.fulfill({ json: { puedeEvaluar: modo === 'evaluar' && !registrada, motivo: modo === 'evaluar' && !registrada ? 'REEVALUACION_AUTORIZADA' : 'REQUIERE_REEVALUACION', idApertura: modo === 'evaluar' ? 10 : null } })
    return route.fulfill({ status: 404, json: { code: 'RUTA_AJENA_AL_ESCENARIO' } })
  })
  return { writes, blocked, documents }
}
const seccion = (page: Page) => page.locator('section[aria-labelledby="riesgo-titulo"]')

test('consulta e historial conservan cliente, evaluaciones y datos propios ES EN ES', async ({ page }) => {
  const api = await riesgo(page)
  await page.goto('/clientes-busqueda/42#riesgo-titulo')
  const riesgoUI = seccion(page)
  await expect(riesgoUI.getByRole('heading', { name: 'Evaluación de riesgo', exact: true })).toBeVisible()
  await riesgoUI.getByRole('button', { name: 'Ver historial de riesgo (2)', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('heading', { name: /Evaluación #7/ })).toBeVisible()
  await switchLanguage(page, 'en')
  await expect(dialog.getByRole('heading', { name: 'Risk history', exact: true })).toBeVisible()
  await expect(dialog.getByRole('heading', { name: /Assessment #7/ })).toBeVisible()
  await expect(dialog.getByRole('heading', { name: /Assessment #6/ })).toBeVisible()
  await expect(dialog.locator('dd.whitespace-pre-wrap').first()).toHaveText('Activo')
  await expect(dialog.locator('dd.whitespace-pre-wrap').last()).toHaveText('Guardar')
  await expect(page).toHaveURL(/clientes-busqueda\/42#riesgo-titulo$/)
  await switchLanguage(page, 'es')
  await expect(dialog.getByRole('heading', { name: /Evaluación #7/ })).toBeVisible()
  expect(api.writes).toEqual([]); expect(api.blocked).toEqual([]); expect(api.documents).toHaveLength(1)
})

test('evaluación conserva PEP, antecedentes y observaciones con confirmación abierta', async ({ page }, testInfo) => {
  const api = await riesgo(page, 'evaluar')
  await page.goto('/clientes-busqueda/42#riesgo-titulo')
  await seccion(page).getByRole('button', { name: 'Realizar reevaluación', exact: true }).click()
  const dialog = page.locator('[role="dialog"]').first()
  await dialog.getByRole('button', { name: 'Revisar y enviar', exact: true }).click()
  await expect(dialog.locator('#riesgo-pep-error')).toHaveText('Indica si es una persona expuesta políticamente.')
  await switchLanguage(page, 'en')
  await expect(dialog.locator('#riesgo-pep-error')).toHaveText('Indicate whether the client is a politically exposed person.')
  await dialog.locator('input[name="riesgo-pep"][value="no"]').check()
  await dialog.locator('#riesgo-antecedente-1').check()
  await dialog.locator('#riesgo-observaciones').fill(observaciones)
  await expect(dialog.getByText('Guardar', { exact: true })).toBeVisible()
  await expect(dialog.getByText('Activo', { exact: true })).toBeVisible()
  await switchLanguage(page, 'es')
  await expect(dialog.locator('#riesgo-observaciones')).toHaveValue(observaciones)
  await expect(dialog.locator('#riesgo-antecedente-1')).toBeChecked()
  await dialog.getByRole('button', { name: 'Revisar y enviar', exact: true }).click()
  const confirmacion = page.getByRole('dialog').last()
  await expect(confirmacion.getByRole('heading', { name: 'Confirmar la evaluación', exact: true })).toBeVisible()
  await switchLanguage(page, 'en')
  await expect(confirmacion.getByRole('heading', { name: 'Confirm assessment', exact: true })).toBeVisible()
  await expect(confirmacion.getByText('Activo', { exact: true })).toBeVisible()
  await expect(dialog.locator('#riesgo-observaciones')).toHaveValue(observaciones)
  await page.screenshot({ path: testInfo.outputPath('riesgo-confirmacion-english.png'), fullPage: true })
  await switchLanguage(page, 'es')
  await expect(confirmacion.getByRole('heading', { name: 'Confirmar la evaluación', exact: true })).toBeVisible()
  await confirmacion.getByRole('button', { name: 'Enviar reevaluación', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await switchLanguage(page, 'en')
  await expect(seccion(page).getByRole('status')).toHaveText('Result: Approved. The client can be registered (status: Active).')
  expect(api.writes).toEqual([{ path: '/api/v1/clientes/42/evaluaciones-riesgo', body: { esPEP: false, antecedentes: [1], observaciones } }])
  expect(api.blocked).toEqual([]); expect(api.documents).toHaveLength(1)
})

test('solicitud de reevaluación conserva motivo y validación sin autorizarla', async ({ page }) => {
  const api = await riesgo(page, 'solicitud')
  await page.goto('/clientes-busqueda/42#riesgo-titulo')
  await seccion(page).getByRole('button', { name: 'Solicitar reevaluación', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Solicitar reevaluación', exact: true }).click()
  await expect(dialog.getByRole('alert')).toHaveText('Explica el motivo (10 caracteres o más).')
  await switchLanguage(page, 'en')
  await expect(dialog.getByRole('alert')).toHaveText('Explain the reason (10 or more characters).')
  await dialog.locator('#riesgo-reevaluacion-motivo').fill(motivo)
  await switchLanguage(page, 'es')
  await expect(dialog.locator('#riesgo-reevaluacion-motivo')).toHaveValue(motivo)
  await switchLanguage(page, 'en')
  await expect(dialog.locator('#riesgo-reevaluacion-motivo')).toHaveValue(motivo)
  await dialog.getByRole('button', { name: 'Request reassessment', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await expect(seccion(page).locator('a[href="/aprobaciones/42"]').first()).toBeVisible()
  await expect(seccion(page).getByRole('button', { name: 'Perform reassessment', exact: true })).toHaveCount(0)
  expect(api.writes).toEqual([{ path: '/api/v1/clientes/42/evaluaciones-riesgo/reevaluaciones', body: { motivo } }])
  expect(api.blocked).toEqual([]); expect(api.documents).toHaveLength(1)
})

test('consulta limitada de riesgo sigue idioma sin habilitar evaluación', async ({ page }) => {
  const api = await riesgo(page, 'lectura')
  await page.goto('/clientes-busqueda/42')
  const riesgoUI = seccion(page)
  await expect(riesgoUI.getByRole('heading', { name: 'Evaluación de riesgo', exact: true })).toBeVisible()
  await switchLanguage(page, 'en')
  await expect(riesgoUI.getByRole('heading', { name: 'Risk assessment', exact: true })).toBeVisible()
  await expect(riesgoUI.getByRole('button', { name: /Perform|Evaluate|Request reassessment/ })).toHaveCount(0)
  await riesgoUI.getByRole('button', { name: 'View risk history (2)', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('heading', { name: /Assessment #7/ })).toBeVisible()
  await switchLanguage(page, 'es')
  await expect(dialog.getByRole('heading', { name: 'Historial de riesgo', exact: true })).toBeVisible()
  expect(api.writes).toEqual([]); expect(api.blocked).toEqual([]); expect(api.documents).toHaveLength(1)
})

test('fallo de historial conserva cliente y error externo literal al alternar', async ({ page }) => {
  const api = await riesgo(page, 'error')
  await page.goto('/clientes-busqueda/42#riesgo-titulo')
  const riesgoUI = seccion(page)
  await expect(riesgoUI.getByRole('button', { name: 'Reintentar historial', exact: true })).toBeVisible()
  await switchLanguage(page, 'en')
  await expect(riesgoUI.getByText('Error propio de proveedor QA', { exact: true })).toBeVisible()
  await expect(riesgoUI.getByRole('button', { name: 'Retry history', exact: true })).toBeVisible()
  await switchLanguage(page, 'es')
  await expect(page).toHaveURL(/clientes-busqueda\/42#riesgo-titulo$/)
  expect(api.writes).toEqual([]); expect(api.blocked).toEqual([]); expect(api.documents).toHaveLength(1)
})

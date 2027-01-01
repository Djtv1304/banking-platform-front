import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { switchLanguage } from './helpers/idioma-simulado'

test.use({ locale: 'es-EC' })
const motivo = 'Borrador exacto ñ / 123'
const csv = 'idSolicitud,estado\n77,Rechazada\n'
async function aprobaciones(page: Page, modo: 'bandeja' | 'rechazar' | 'aprobar' | 'cancelar' | 'auditor' = 'bandeja') {
  await page.addInitScript(() => localStorage.setItem('enquocoop-language', 'es'))
  const queries: URL[] = [], reads: { path: string; url: string; body: Record<string, unknown> }[] = [], writes: { path: string; body: unknown }[] = [], blocked: string[] = [], documents: string[] = []
  let estado = modo === 'bandeja' ? 'Rechazada' : 'Pendiente'
  const actor = { sujeto: 'qa-solicitante', nombre: 'Nombre propio Activo', idInterno: 7 }
  const solicitud = () => ({ idSolicitud: 77, codigoTransaccion: 'QA-OPERACION', tipoObjetivo: 'Objeto personalizado QA', idObjetivo: 'COD-QA', idAgencia: '002', estado, fechaSolicitud: '2026-12-16T10:00:00-05:00', solicitante: actor, resolutor: estado === 'Pendiente' ? null : actor, fechaResolucion: estado === 'Pendiente' ? null : '2026-12-16T11:00:00-05:00', comentario: estado === 'Pendiente' ? null : motivo, codigoError: null, puedeAprobar: estado === 'Pendiente' && modo === 'aprobar', puedeRechazar: estado === 'Pendiente' && modo === 'rechazar', puedeCancelar: estado === 'Pendiente' && modo === 'cancelar' })
  page.on('request', req => { if (req.isNavigationRequest() && req.resourceType() === 'document' && req.frame() === page.mainFrame()) documents.push(req.url()) })
  await page.route('**/*', route => {
    const req = route.request()
    if (new URL(req.url()).origin === test.info().project.use.baseURL && ['GET', 'HEAD'].includes(req.method())) return route.continue()
    blocked.push(req.method() + ' ' + req.url()); return route.abort()
  })
  await page.route('**/api/v1/**', async route => {
    const req = route.request(), url = new URL(req.url()), path = url.pathname
    if (path === '/api/v1/auth/refresh' && req.method() === 'POST') return route.fulfill({ status: 204 })
    if (path === '/api/v1/auth/me') return route.fulfill({ json: { idUsuario: 'qa-aprobaciones', nombre: 'Personal QA', email: 'qa@example.invalid', roles: [modo === 'auditor' ? 'AUDITOR' : 'ADMIN'], permisos: modo === 'auditor' ? [] : ['org-exportar'], idOrganizacion: null, idAgencia: '001' } })
    if (path === '/api/v1/auth/agencias') {
      const agencia = { idAgencia: '001', codigo: 'QA', nombre: 'Matriz QA', tipoAgencia: 'Matriz', provincia: 'Pichincha', ciudad: 'Quito', estado: 'A', principal: true }
      return route.fulfill({ json: { idAgencia: '001', idAgenciaPrincipal: '001', agenciasAsignadas: [agencia], agenciasPermitidas: [agencia], requiereSeleccionAgencia: false, alcanceGlobal: true, agenciaEsMatriz: true } })
    }
    if (path === '/api/v1/aprobaciones/accesos') return route.fulfill({ json: { puedeVer: true, puedeSolicitar: true, pendientesParaMi: 1, diasResaltar: 12 } })
    if (path === '/api/v1/aprobaciones/notificaciones') return route.fulfill({ json: { items: [], total: 0 } })
    if (path === '/api/v1/aprobaciones/historial/busqueda' && req.method() === 'POST') {
      const body = req.postDataJSON(); reads.push({ path, url: req.url(), body })
      return route.fulfill({ json: { items: [{ ...solicitud(), aprobador: actor, antiguedadDias: 5, vencida: false, resultadoEjecucion: 'Resultado externo Activo', comentario: 'Comentario propio ñ' }], total: 41, page: body.page, pageSize: 20, diasAlerta: 12 } })
    }
    if (path === '/api/v1/aprobaciones/indicadores' && req.method() === 'POST') {
      const body = req.postDataJSON(); reads.push({ path, url: req.url(), body })
      return route.fulfill({ json: { anio: body.anio, mes: body.mes, agencia: body.agencia ?? null, total: 3, porOperacion: [{ codigoTransaccion: 'QA-OPERACION', total: 3, aprobadas: 1, rechazadas: 1, pendientes: 1, canceladas: 0 }], porcentajeAprobadas: 33.3, porcentajeRechazadas: 33.3, medianaResolucionHoras: 1.5, resueltasPorRelevo: 0 } })
    }
    if (req.method() === 'POST' && path === `/api/v1/aprobaciones/77/${modo}` && ['aprobar', 'rechazar', 'cancelar'].includes(modo)) {
      writes.push({ path, body: req.postDataJSON() }); estado = modo === 'aprobar' ? 'Ejecutada' : modo === 'rechazar' ? 'Rechazada' : 'Cancelada'
      return route.fulfill({ json: { idSolicitud: 77, estado } })
    }
    if (req.method() !== 'GET') { blocked.push(req.method() + ' ' + path); return route.fulfill({ status: 405, json: { code: 'ESCRITURA_BLOQUEADA' } }) }
    if (path === '/api/v1/aprobaciones') {
      queries.push(url)
      if (url.searchParams.get('formato') === 'csv') return route.fulfill({ contentType: 'text/csv; charset=utf-8', body: csv })
      return route.fulfill({ json: { items: [solicitud()], total: 25, page: Number(url.searchParams.get('page') || 1), pageSize: 20, pendientesParaMi: 1, diasResaltar: 12 } })
    }
    if (path === '/api/v1/aprobaciones/77') return route.fulfill({ json: { ...solicitud(), antes: { nota: 'Activo' }, despues: { nota: 'Guardar' }, eventos: [{ estadoAnterior: null, estadoNuevo: 'Pendiente', responsable: actor, comentario: 'Comentario propio ñ', fechaEvento: '2026-12-16T10:00:00-05:00' }] } })
    return route.fulfill({ status: 404, json: { code: 'RUTA_AJENA_AL_ESCENARIO' } })
  })
  return { queries, reads, writes, blocked, documents }
}

test('bandeja conserva estado, página, CSV y solicitud elegida ES EN ES', async ({ page }) => {
  const api = await aprobaciones(page)
  await page.goto('/aprobaciones')
  const main = page.getByRole('main')
  await main.getByRole('button', { name: 'Resueltas', exact: true }).click()
  await main.getByRole('combobox', { name: /^Estado del historial/ }).selectOption('Rechazada')
  await main.getByRole('button', { name: 'Siguiente', exact: true }).click()
  await expect.poll(() => api.queries.at(-1)?.searchParams.get('page')).toBe('2')
  await switchLanguage(page, 'en')
  await expect(main.getByRole('heading', { name: 'Approvals', exact: true })).toBeVisible()
  await expect(main.getByRole('combobox', { name: /^History status/ })).toHaveValue('Rechazada')
  await expect(main.getByRole('button', { name: 'Resolved', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(main.getByRole('button', { name: 'Next', exact: true })).toBeDisabled()
  const downloading = page.waitForEvent('download')
  await main.getByRole('button', { name: 'Export page as CSV', exact: true }).click()
  const download = await downloading
  expect(download.suggestedFilename()).toBe('aprobaciones.csv')
  expect(await readFile((await download.path())!, 'utf8')).toBe(csv)
  expect(api.queries.at(-1)?.searchParams.get('estado')).toBe('Rechazada')
  expect(api.queries.at(-1)?.searchParams.get('bandeja')).toBe('resueltas')
  expect(api.queries.at(-1)?.searchParams.get('page')).toBe('2')
  await switchLanguage(page, 'es')
  await main.getByRole('link', { name: '#77', exact: true }).click()
  await switchLanguage(page, 'en')
  await expect(page).toHaveURL(/\/aprobaciones\/77$/)
  await expect(main.getByRole('heading', { name: 'Request #77', exact: true })).toBeVisible()
  await expect(main.getByText('Guardar', { exact: true })).toBeVisible()
  await expect(main.getByText('Activo', { exact: true })).toBeVisible()
  await switchLanguage(page, 'es')
  expect(api.writes).toEqual([]); expect(api.blocked).toEqual([]); expect(api.documents).toHaveLength(1)
})

test('una exportación se lee por su nombre y deja la huella en el detalle, sin desbordar', async ({ page }) => {
  await aprobaciones(page)
  const huella = '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f0'
  const solicitud = {
    idSolicitud: 77, codigoTransaccion: 'SEG-EXPORTAR', tipoObjetivo: 'Exportacion', idObjetivo: huella, idAgencia: '001', estado: 'Pendiente',
    fechaSolicitud: '2026-12-16T10:00:00-05:00', solicitante: { sujeto: 'qa', nombre: 'Personal QA', idInterno: 7 }, resolutor: null, fechaResolucion: null,
    comentario: null, codigoError: null, puedeAprobar: false, puedeRechazar: false, puedeCancelar: false,
  }
  await page.route('**/api/v1/aprobaciones?**', route => route.fulfill({ json: { items: [solicitud], total: 1, page: 1, pageSize: 20, pendientesParaMi: 0, diasResaltar: 12 } }))
  await page.route('**/api/v1/aprobaciones/notificaciones**', route => route.fulfill({ json: { items: [solicitud], total: 1 } }))
  await page.route('**/api/v1/aprobaciones/historial/busqueda', route => route.fulfill({ json: {
    items: [{ ...solicitud, aprobador: null, antiguedadDias: 1, vencida: false, resultadoEjecucion: null }], total: 1, page: 1, pageSize: 20, diasAlerta: 12,
  } }))
  await page.route('**/api/v1/aprobaciones/77', route => route.fulfill({ json: {
    ...solicitud, antes: {}, despues: { recurso: 'bitacora-auditoria', formato: 'CSV', filas: 1250, acumulado: 0, huella }, eventos: [],
  } }))
  const sinDesborde = () => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)
  const main = page.getByRole('main')
  await page.goto('/aprobaciones')
  await expect(main.getByRole('cell', { name: 'Exportación de datos', exact: true })).toBeVisible()
  await expect(main).not.toContainText(huella)
  await page.screenshot({ path: test.info().outputPath('exportacion-lista.png') })
  await page.getByRole('button', { name: /^Notificaciones/ }).click()
  await expect(page.getByRole('menu')).toContainText('Exportación de datos')
  await expect(page.getByRole('menu')).not.toContainText(huella)
  await page.keyboard.press('Escape')
  await page.goto('/aprobaciones?bandeja=historial')
  await expect(main.getByRole('cell', { name: 'Exportación de datos', exact: true })).toBeVisible()
  await expect(main).not.toContainText(huella)
  await page.goto('/aprobaciones/77')
  for (const width of [1280, 375]) {
    await page.setViewportSize({ width, height: 800 })
    await expect(main.locator('header')).toContainText('Exportación de datos · Bitácora de auditoría · CSV')
    await expect(main.getByText(huella, { exact: true })).toHaveCount(1)
    expect(await sinDesborde()).toBe(true)
    const comparacion = main.getByRole('region', { name: 'Cambio propuesto' })
    await expect(comparacion.locator('dt')).toHaveText(['Tipo de exportación', 'Formato', 'Filas', 'Filas exportadas recientemente', 'Identificador técnico'])
    expect(await comparacion.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
    await page.screenshot({ path: test.info().outputPath(`exportacion-${width}.png`), fullPage: true })
  }
})

test('la bandeja muestra el código de soporte cuando falla la exportación CSV', async ({ page }) => {
  await aprobaciones(page)
  await page.route('**/api/v1/aprobaciones?*formato=csv', route => route.fulfill({
    status: 503, json: { code: 'EXPORTACION_NO_DISPONIBLE', detail: 'La exportación no está disponible.', traceId: 'qa-csv-77' },
  }))
  await page.goto('/aprobaciones')
  await page.getByRole('button', { name: 'Exportar página CSV' }).click()
  const error = page.getByRole('alert').filter({ hasText: 'qa-csv-77' })
  await expect(error).toContainText('La exportación no está disponible.')
  await expect(error.getByRole('button', { name: 'Copiar' })).toBeVisible()
})

for (const accion of ['rechazar', 'aprobar', 'cancelar'] as const) test(`diálogo ${accion} conserva motivo y solicitud, con permisos intactos`, async ({ page }, testInfo) => {
  const api = await aprobaciones(page, accion)
  await page.goto('/aprobaciones/77')
  const main = page.getByRole('main')
  const es = { rechazar: 'Rechazar', aprobar: 'Aprobar', cancelar: 'Cancelar solicitud' }[accion]
  const en = { rechazar: 'Reject', aprobar: 'Approve', cancelar: 'Cancel request' }[accion]
  await main.getByRole('button', { name: es, exact: true }).click()
  const dialog = page.getByRole('dialog')
  if (accion === 'rechazar') {
    await dialog.getByRole('button', { name: es, exact: true }).click()
    await expect(dialog.getByRole('alert')).toHaveText('Escribe el motivo del rechazo.')
    await switchLanguage(page, 'en')
    await expect(dialog.getByRole('alert')).toHaveText('Enter the reason for rejection.')
    await switchLanguage(page, 'es')
    await expect(dialog.getByRole('alert')).toHaveText('Escribe el motivo del rechazo.')
  }
  await dialog.locator('#comentario-aprobacion').fill(motivo)
  await switchLanguage(page, 'en')
  await expect(dialog.getByRole('heading', { name: en, exact: true })).toBeVisible()
  await expect(dialog.locator('#comentario-aprobacion')).toHaveValue(motivo)
  await expect(page).toHaveURL(/\/aprobaciones\/77$/)
  if (accion === 'rechazar') await page.screenshot({ path: testInfo.outputPath('rechazo-english.png'), fullPage: true })
  await switchLanguage(page, 'es')
  await expect(dialog.locator('#comentario-aprobacion')).toHaveValue(motivo)
  await switchLanguage(page, 'en')
  await dialog.getByRole('button', { name: en, exact: true }).click()
  await expect(dialog).toHaveCount(0)
  const estadoEn = { rechazar: 'Rejected', aprobar: 'Executed', cancelar: 'Cancelled' }[accion]
  await expect(main.locator('header').getByText(estadoEn, { exact: true })).toBeVisible()
  await expect(main.getByRole('button', { name: en, exact: true })).toHaveCount(0)
  await switchLanguage(page, 'es')
  await expect(main.getByRole('heading', { name: 'Solicitud #77', exact: true })).toBeVisible()
  expect(api.writes).toEqual([{ path: `/api/v1/aprobaciones/77/${accion}`, body: { comentario: motivo } }])
  expect(api.blocked).toEqual([]); expect(api.documents).toHaveLength(1)
})

test('historial conserva filtros aplicados y borrador, página e indicadores sin escritura', async ({ page }) => {
  const api = await aprobaciones(page, 'auditor')
  await page.goto('/aprobaciones')
  const main = page.getByRole('main')
  await main.getByRole('button', { name: 'Historial', exact: true }).click()
  await main.locator('#hist-estado').selectOption('Rechazada')
  await main.locator('#hist-operacion').fill('QA-OPERACION')
  await main.locator('#hist-agencia').fill('002')
  await main.locator('#hist-solicitante').fill('17')
  await main.locator('#hist-aprobador').fill('23')
  await main.locator('#hist-desde').fill('2026-12-01')
  await main.locator('#hist-hasta').fill('2026-12-16')
  await main.getByRole('button', { name: 'Buscar', exact: true }).click()
  await expect.poll(() => api.reads.filter(r => r.path.endsWith('/historial/busqueda')).at(-1)?.body.operacion).toBe('QA-OPERACION')
  await main.getByRole('button', { name: 'Siguiente', exact: true }).click()
  await expect.poll(() => api.reads.filter(r => r.path.endsWith('/historial/busqueda')).at(-1)?.body.page).toBe(2)
  await main.locator('#hist-operacion').fill('Borrador propio ñ')
  await main.locator('#ind-mes').selectOption('12')
  await main.locator('#ind-anio').fill('2026')
  await main.locator('#ind-agencia').fill('002')
  await main.getByRole('button', { name: 'Consultar indicadores', exact: true }).click()
  await expect.poll(() => api.reads.filter(r => r.path.endsWith('/indicadores')).at(-1)?.body.agencia).toBe('002')
  await switchLanguage(page, 'en')
  await expect(main.locator('#hist-operacion')).toHaveValue('Borrador propio ñ')
  await expect(main.locator('#hist-estado')).toHaveValue('Rechazada')
  await expect(main.locator('#hist-agencia')).toHaveValue('002')
  await expect(main.locator('#ind-mes option:checked')).toHaveText('December')
  await expect(main.getByRole('button', { name: /Approve|Reject|Cancel request/ })).toHaveCount(0)
  await switchLanguage(page, 'es')
  await expect(main.locator('#ind-mes option:checked')).toHaveText('Diciembre')
  await expect(main.locator('#hist-operacion')).toHaveValue('Borrador propio ñ')
  const consulta = api.reads.filter(r => r.path.endsWith('/historial/busqueda')).at(-1)!
  expect(consulta.body).toMatchObject({ estado: 'Rechazada', operacion: 'QA-OPERACION', agencia: '002', solicitante: 17, aprobador: 23, page: 2, pageSize: 20 })
  expect(new URL(consulta.url).search).toBe('')
  expect(api.writes).toEqual([]); expect(api.blocked).toEqual([]); expect(api.documents).toHaveLength(1)
})

const FALLIDA = 'SOLICITUD_DESACTUALIZADA'
async function aprobadaSinAplicar(page: Page, { codigoError = FALLIDA as string | null, solicitante = 'qa-solicitante', roles = ['ADMIN'], rechazo = '' } = {}) {
  await aprobaciones(page)
  const cierres: unknown[] = []
  let estado = 'Aprobada'
  const actor = { sujeto: solicitante, nombre: 'Persona QA', idInterno: 7 }
  await page.route('**/api/v1/auth/me', route => route.fulfill({ json: { idUsuario: 'qa-aprobaciones', nombre: 'Personal QA', email: 'qa@example.invalid', roles, permisos: [], idOrganizacion: null, idAgencia: '001' } }))
  await page.route('**/api/v1/aprobaciones/77', route => route.fulfill({ json: { idSolicitud: 77, codigoTransaccion: 'QA-OPERACION', tipoObjetivo: 'Objeto QA', idObjetivo: 'COD-QA', idAgencia: '002', estado, fechaSolicitud: '2026-12-16T10:00:00-05:00', solicitante: actor, resolutor: actor, fechaResolucion: '2026-12-16T11:00:00-05:00', comentario: null, codigoError, puedeAprobar: false, puedeRechazar: false, puedeCancelar: false, antes: { nota: 'A' }, despues: { nota: 'B' }, eventos: [] } }))
  await page.route('**/api/v1/aprobaciones/77/cerrar-fallida', route => {
    cierres.push(route.request().postDataJSON())
    if (rechazo) return route.fulfill({ status: rechazo === 'SIN_PERMISO' ? 403 : 409, json: { code: rechazo, detail: 'Detalle del servidor' } })
    estado = 'Fallida'
    return route.fulfill({ json: { idSolicitud: 77, estado } })
  })
  await page.goto('/aprobaciones/77')
  const main = page.getByRole('main')
  await expect(main.getByRole('heading', { name: 'Solicitud #77', exact: true })).toBeVisible()
  return { main, cierres, cerrar: main.getByRole('button', { name: 'Cerrar sin aplicar', exact: true }) }
}

test('cierra con motivo una aprobada que no se pudo aplicar', async ({ page }) => {
  const { main, cierres, cerrar } = await aprobadaSinAplicar(page)
  await cerrar.click()
  const dialogo = page.getByRole('dialog')
  await dialogo.getByRole('button', { name: 'Cerrar sin aplicar', exact: true }).click()
  await expect(dialogo.getByRole('alert')).toHaveText('Escribe un comentario.')
  expect(cierres).toEqual([])
  await dialogo.locator('#comentario-aprobacion').fill(motivo)
  await dialogo.getByRole('button', { name: 'Cerrar sin aplicar', exact: true }).click()
  await expect(dialogo).toHaveCount(0)
  await expect(main.locator('header').getByText('Fallida', { exact: true })).toBeVisible()
  await expect(cerrar).toHaveCount(0)
  expect(cierres).toEqual([{ comentario: motivo }])
})

for (const [rechazo, texto] of [['APROBACION_APLICADA', 'El cambio ya se aplicó.'], ['SIN_PERMISO', 'Debe cerrarla otra persona']] as const) test(`si el servidor no la cierra (${rechazo}) explica la causa`, async ({ page }) => {
  const { main, cerrar } = await aprobadaSinAplicar(page, { rechazo })
  await cerrar.click()
  const dialogo = page.getByRole('dialog')
  await dialogo.locator('#comentario-aprobacion').fill(motivo)
  await dialogo.getByRole('button', { name: 'Cerrar sin aplicar', exact: true }).click()
  await expect(dialogo).toHaveCount(0)
  await expect(main.getByText(texto)).toBeVisible()
  await expect(main.locator('header').getByText('Aprobada', { exact: true })).toBeVisible()
})

for (const [caso, opciones] of [['sin intentos fallidos', { codigoError: null }], ['para quien la solicitó', { solicitante: 'qa-aprobaciones' }], ['para auditoría', { roles: ['AUDITOR'] }]] as const) test(`no ofrece cerrar la aprobada ${caso}`, async ({ page }) => {
  const { cerrar } = await aprobadaSinAplicar(page, { ...opciones, roles: 'roles' in opciones ? [...opciones.roles] : undefined })
  await expect(cerrar).toHaveCount(0)
})

test('Política de acceso · solo otra persona con permiso puede aprobar', async ({ page }) => {
  const api = await aprobaciones(page, 'aprobar')
  let idUsuario = 'qa-solicitante'
  let permisos = ['parametros:aprobar']
  await page.route('**/api/v1/auth/me', route => route.fulfill({ json: {
    idUsuario, nombre: 'Personal QA', email: 'qa@example.invalid', roles: ['ADMIN'], permisos,
    idOrganizacion: null, idAgencia: '001',
  } }))
  await page.route('**/api/v1/aprobaciones/77', route => route.fulfill({ json: {
    idSolicitud: 77, codigoTransaccion: 'PAR-EDITAR', tipoObjetivo: 'Parametro', idObjetivo: 'SEG_INTENTOS_MAX',
    idAgencia: null, estado: api.writes.length ? 'Ejecutada' : 'Pendiente', fechaSolicitud: '2026-12-16T10:00:00-05:00',
    solicitante: { sujeto: 'qa-solicitante', nombre: 'Solicitante QA', idInterno: 7 },
    resolutor: null, fechaResolucion: null, comentario: null, codigoError: null,
    puedeAprobar: !api.writes.length, puedeRechazar: !api.writes.length, puedeCancelar: false,
    antes: { valor: '6' }, despues: { valor: '5', vigenciaDesde: '2099-01-01' }, eventos: [],
  } }))
  const main = page.getByRole('main')
  for (const propio of [true, false]) {
    idUsuario = propio ? 'qa-solicitante' : 'qa-aprobador'
    permisos = propio ? ['parametros:aprobar'] : []
    await page.goto('/aprobaciones/77')
    await expect(main.getByText('Intentos fallidos', { exact: false })).toBeVisible()
    await expect(main.getByRole('button', { name: /^(Aprobar|Rechazar)$/ })).toHaveCount(0)
  }
  permisos = ['parametros:aprobar']
  await page.reload()
  await main.getByRole('button', { name: 'Aprobar', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Aprobar', exact: true }).click()
  await expect(main.locator('header').getByText('Ejecutada')).toBeVisible()
  expect(api.writes).toHaveLength(1)
})

for (const caso of [
  { clave: 'SEG_INTENTOS_MAX', fecha: '2021-03-01', previo: '2', nuevo: '3', inicio: '2021-01-01' },
  { clave: 'SEG_BLOQUEO_MIN', fecha: '2099-04-01', previo: '45', nuevo: '60', inicio: '2099-01-01' },
  { clave: 'SEG_DESUSO_DIAS', fecha: '2099-05-01', previo: '', nuevo: '80', inicio: '' },
  { clave: 'SES_INACTIVIDAD_MIN', fecha: '2099-06-01', previo: '10', nuevo: '15', inicio: '2098-12-01' },
]) test('SEG-I04 · comparación de ' + caso.clave, async ({ page }) => {
  const api = await aprobaciones(page)
  const historica = caso.fecha.startsWith('2021')
  const valores = caso.previo ? [
    { valor: caso.previo, vigenciaDesde: caso.inicio, vigenciaHasta: historica ? '2021-03-01' : null },
    { valor: '1', vigenciaDesde: '2020-01-01', vigenciaHasta: '2020-12-31' },
  ] : []
  await page.route('**/api/v1/aprobaciones/77', route => route.fulfill({ json: {
    idSolicitud: 77, codigoTransaccion: 'PAR-EDITAR', tipoObjetivo: 'Parametro', idObjetivo: caso.clave,
    idAgencia: null, estado: historica ? 'Ejecutada' : 'Pendiente',
    fechaSolicitud: historica ? '2021-02-15T10:00:00Z' : '2026-12-16T10:00:00Z',
    solicitante: { sujeto: 'qa', nombre: null, idInterno: 7 }, resolutor: null, fechaResolucion: null,
    comentario: null, codigoError: null, puedeAprobar: false, puedeRechazar: false, puedeCancelar: false,
    antes: { clave: caso.clave, valores }, despues: { clave: caso.clave, valor: caso.nuevo, vigenciaDesde: caso.fecha }, eventos: [],
  } }))
  await page.goto('/aprobaciones/77')
  const cambios = page.getByRole('region', { name: 'Cambio propuesto' })
  const panel = cambios.locator('dl')
  await expect(panel.locator('dt')).toHaveText(['Antes', 'Después'])
  await expect(panel.locator('dd').first()).toContainText(caso.previo || 'Sin valor anterior vigente')
  await expect(panel.locator('div').last().locator('dd').first()).toContainText(caso.nuevo)
  await expect(panel.locator('time').last()).toHaveAttribute('datetime', caso.fecha)
  await expect(cambios.locator('table')).toHaveCount(0)
  if (caso.previo) {
    await expect(panel.locator('time').first()).toHaveAttribute('datetime', caso.inicio)
    await cambios.locator('summary').click()
    await expect(cambios.locator('li')).toHaveCount(2)
  } else {
    await expect(cambios.locator('details')).toHaveCount(0)
  }
  expect(await cambios.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
  expect(api.writes).toEqual([])
})

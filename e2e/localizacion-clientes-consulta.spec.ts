import { expect, test, type Page } from '@playwright/test'
import { switchLanguage } from './helpers/idioma-simulado'

test.use({ locale: 'es-EC' })
async function clientes(page: Page, modo: 'normal' | 'juridico' | 'cajero' | 'error' | 'personal' | 'sin-personal' = 'normal') {
  await page.addInitScript(() => localStorage.setItem('enquocoop-language', 'es'))
  const id = modo === 'juridico' ? 43 : 42
  const ficha = { idCliente: id, identificacion: '******4065', tipoDocumento: modo === 'juridico' ? 'R' : 'C', tipoCliente: modo === 'juridico' ? 'Juridico' : 'Natural', nombres: modo === 'juridico' ? '' : 'Ana QA', apellidos: modo === 'juridico' ? null : 'Prueba', razonSocial: modo === 'juridico' ? 'Empresa Activo QA' : null, estado: modo === 'cajero' ? 'Guardar' : 'Activo', email: 'a***@example.invalid', telefonoCelular: '******4567', telefonoConvencional: null, nombreComercial: modo === 'juridico' ? 'Activo' : null, estadoCivil: modo === 'juridico' ? null : 'Soltero', idActividadEconomica: null, fechaNacimiento: null, fechaNacimientoEnmascarada: modo === 'juridico' ? null : '2000', fechaConstitucion: modo === 'juridico' ? '2000-01-15' : null, fechaRegistro: '2026-11-06T10:00:00Z', direcciones: [], emailVerificado: false, idAgenciaRegistro: '001' }
  const queries: { url: string; body: Record<string, unknown> }[] = [], writes: { path: string; body: unknown }[] = [], blocked: string[] = [], documents: string[] = []
  page.on('request', req => { if (req.isNavigationRequest() && req.resourceType() === 'document' && req.frame() === page.mainFrame()) documents.push(req.url()) })
  await page.route('**/*', route => { const req = route.request(); if (new URL(req.url()).origin === 'http://127.0.0.1:5176' && ['GET', 'HEAD'].includes(req.method())) return route.continue(); blocked.push(req.method() + ' ' + req.url()); return route.abort() })
  await page.route('**/api/v1/**', async route => {
    const req = route.request(), url = new URL(req.url()), path = url.pathname
    if (path === '/api/v1/auth/refresh' && req.method() === 'POST') return route.fulfill({ status: 204 })
    if (path === '/api/v1/auth/me') return route.fulfill({ json: { idUsuario: 'qa-clientes', nombre: 'Personal QA', email: 'qa@example.invalid', roles: [modo === 'cajero' ? 'CAJERO' : 'ASESOR'], permisos: [], autorizacion: { activa: true, version: 'a'.repeat(64), funciones: ['clientes.consultar', ...(modo === 'cajero' ? [] : ['clientes.editar']), ...(modo === 'personal' ? ['clientes.verSensible'] : [])], rutas: [] }, idOrganizacion: ['personal', 'sin-personal'].includes(modo) ? 'org-qa' : null, idAgencia: '001' } })
    if (path === '/api/v1/auth/agencias') {
      const agencia = { idAgencia: '001', codigo: 'QA', nombre: 'Matriz QA', tipoAgencia: 'Matriz', provincia: 'Pichincha', ciudad: 'Quito', estado: 'A', principal: true }
      return route.fulfill({ json: { idAgencia: '001', idAgenciaPrincipal: '001', agenciasAsignadas: [agencia], agenciasPermitidas: [agencia], requiereSeleccionAgencia: false, alcanceGlobal: false, agenciaEsMatriz: true } })
    }
    if (path === '/api/v1/catalogos/agencias') return route.fulfill({ json: [{ idAgencia: '001', codigo: 'QA', nombre: 'Matriz QA', tipoAgencia: 'Matriz', estado: 'A', principal: true, provincia: 'Pichincha', ciudad: 'Quito' }] })
    if (path === '/api/v1/catalogos/actividades-economicas') return route.fulfill({ json: [{ idActividadEconomica: 1, descripcion: 'Actividad personalizada ñ', areaActividad: 'Sector QA' }] })
    if (path === '/api/v1/clientes/busqueda' && req.method() === 'POST') { const body = req.postDataJSON(); queries.push({ url: req.url(), body }); return route.fulfill({ json: { items: [ficha], page: body.page, pageSize: 20, total: 25 } }) }
    if (['personal', 'sin-personal'].includes(modo) && path === `/api/v1/clientes/${id}/campos-adicionales`) return route.fulfill({ json: [] })
    const personales = `/api/v1/clientes/${id}/campos-adicionales/personales`
    if (modo === 'personal' && path.startsWith(personales)) {
      if (path === personales && req.method() === 'GET') return route.fulfill({ json: [
        { clave: 'referencia', etiqueta: 'Referencia privada QA', valor: null, obligatorio: true, editable: true, tipo: 'TEXTO' },
      ] })
      writes.push({ path, body: req.postDataJSON() })
      if (req.method() === 'PUT') return route.fulfill({ status: 204 })
      if (path.endsWith('/desafio')) return route.fulfill({ json: { requiereCodigo: true, idDesafio: 'reto', comprobante: 'firma', expiraEn: '2027-01-01T00:00:00Z' } })
      return route.fulfill({ json: { valor: 'Valor sintético revelado' } })
    }
    if (path === `/api/v1/clientes/${id}` && req.method() === 'PATCH') {
      writes.push({ path, body: req.postDataJSON() })
      if (writes.length === 1) return route.fulfill({ status: 400, json: { codigo: 'EXTERNO_QA', detail: 'Activo' } })
      return route.fulfill({ json: ficha })
    }
    if (req.method() !== 'GET') { blocked.push(req.method() + ' ' + path); return route.fulfill({ status: 405, json: { code: 'ESCRITURA_BLOQUEADA' } }) }
    if (path === `/api/v1/clientes/${id}`) return modo === 'error' ? route.fulfill({ status: 500, json: { codigo: 'EXTERNO_QA', detail: 'Fallo externo QA' } }) : route.fulfill({ json: ficha })
    if (path === `/api/v1/clientes/${id}/archivos`) return route.fulfill({ json: { archivos: [], clases: [], maxBytes: 1000000 } })
    return route.fulfill({ status: 404, json: { code: 'RUTA_AJENA_AL_ESCENARIO' } })
  })
  return { queries, writes, blocked, documents }
}

test('guarda un campo personal y revela su valor solo tras MFA', async ({ page }) => {
  const api = await clientes(page, 'personal')
  await page.goto('/clientes-busqueda/42')
  await page.getByText('Campos adicionales', { exact: true }).click()
  const panel = page.getByRole('region', { name: 'Campos personales adicionales' })
  await expect(panel).toBeVisible()
  await expect(panel.getByText('Valor sintético revelado')).toBeHidden()
  await panel.getByLabel('Referencia privada QA', { exact: true }).fill('Valor nuevo QA')
  await panel.getByRole('button', { name: 'Guardar campos personales' }).click()
  await expect(panel.getByText('Guardamos los campos personales.')).toBeVisible()
  expect(api.writes.at(-1)?.body).toEqual({ valores: { referencia: 'Valor nuevo QA' } })
  await expect(panel.getByLabel('Referencia privada QA', { exact: true })).toHaveValue('')
  const traceId = '3a31454c-da47-4d91-86c2-f42ba73d02e4'
  await page.route('**/api/v1/clientes/42/campos-adicionales/personales/revelacion/desafio', async route => {
    await route.fulfill({ status: 503, json: { code: 'MFA_NO_DISPONIBLE', traceId } })
  }, { times: 1 })
  await panel.getByRole('button', { name: 'Mostrar valor completo: Referencia privada QA' }).click()
  await expect(panel.getByText(traceId, { exact: true })).toBeVisible()
  await panel.getByRole('button', { name: 'Pedir un código nuevo' }).click()
  await expect(panel.getByText(traceId, { exact: true })).toBeHidden()
  await expect(panel.getByText('Valor sintético revelado')).toBeHidden()
  await panel.getByLabel('Código de verificación').fill('123456')
  await panel.getByRole('button', { name: 'Ver valor completo', exact: true }).click()
  await expect(panel.getByText('Valor sintético revelado')).toBeVisible()
  expect(api.writes.at(-1)?.body).toMatchObject({ clave: 'referencia', idDesafio: 'reto', codigo: '123456' })
  await panel.getByRole('button', { name: 'Ocultar', exact: true }).click()
  await expect(panel.getByText('Valor sintético revelado')).toBeHidden()
  expect(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).not.toContain('Valor sintético revelado')
})

test('oculta los campos personales cuando la función no está habilitada', async ({ page }) => {
  const consultas: string[] = []
  page.on('request', request => {
    if (request.url().includes('/campos-adicionales/personales')) consultas.push(request.url())
  })
  await clientes(page, 'sin-personal')
  await page.goto('/clientes-busqueda/42')
  await page.getByText('Campos adicionales', { exact: true }).click()
  await expect(page.getByText('No hay campos adicionales visibles.')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Campos personales adicionales' })).toHaveCount(0)
  expect(consultas).toHaveLength(0)
})

test('búsqueda conserva filtros, orden, página y cliente al alternar y volver de ficha', async ({ page }) => {
  const api = await clientes(page)
  await page.goto('/clientes-busqueda')
  const main = page.getByRole('main')
  await main.locator('#clientes-nombre').fill('Ana')
  await main.locator('#clientes-estado').selectOption('Activo')
  await main.locator('#clientes-agencia').selectOption('001')
  await main.locator('#clientes-tipo').selectOption('Natural')
  await main.locator('#clientes-orden').selectOption('apellidos,asc')
  await expect.poll(() => api.queries.at(-1)?.body.nombre).toBe('Ana')
  await main.getByRole('button', { name: 'Siguiente', exact: true }).click()
  await expect.poll(() => api.queries.at(-1)?.body.page).toBe(2)
  await switchLanguage(page, 'en')
  await expect(main.locator('#clientes-nombre')).toHaveValue('Ana')
  await expect(main.locator('#clientes-estado')).toHaveValue('Activo')
  await expect(main.locator('#clientes-tipo')).toHaveValue('Natural')
  await expect(main.locator('#clientes-agencia')).toHaveValue('001')
  await expect(main.locator('#clientes-orden')).toHaveValue('apellidos,asc')
  await expect(main.getByRole('button', { name: 'Next', exact: true })).toBeDisabled()
  await switchLanguage(page, 'es')
  await main.getByRole('link', { name: 'Ana QA Prueba', exact: true }).click()
  await switchLanguage(page, 'en')
  await expect(page).toHaveURL(/\/clientes-busqueda\/42$/)
  await expect(main.getByRole('heading', { name: 'Ana QA Prueba', exact: true })).toBeVisible()
  await expect(main.getByText('******4065', { exact: true })).toBeVisible()
  await main.getByRole('link', { name: 'Back to search', exact: true }).click()
  await expect(main.locator('#clientes-nombre')).toHaveValue('Ana')
  await expect(main.locator('#clientes-orden')).toHaveValue('apellidos,asc')
  await expect(main.getByRole('button', { name: 'Next', exact: true })).toBeDisabled()
  await switchLanguage(page, 'es')
  expect(api.queries.at(-1)?.body).toMatchObject({ nombre: 'Ana', estado: 'Activo', idAgenciaRegistro: '001', tipoCliente: 'Natural', sort: 'apellidos,asc', page: 2 })
  expect(new URL(api.queries.at(-1)!.url).search).toBe('')
  expect(api.writes).toEqual([]); expect(api.blocked).toEqual([]); expect(api.documents).toHaveLength(1)
})

test('edición natural conserva identidad y contacto, error externo y borrador independiente', async ({ page }, testInfo) => {
  const api = await clientes(page)
  await page.goto('/clientes-busqueda/42')
  await page.getByRole('button', { name: 'Editar datos de identidad', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.locator('#editar-nombres').fill('Ana Borrador exacto ñ')
  await dialog.locator('#editar-telefonoCelular').fill('0991234567')
  await switchLanguage(page, 'en')
  await expect(dialog.getByRole('heading', { name: 'Edit client details', exact: true })).toBeVisible()
  await expect(dialog.locator('#editar-nombres')).toHaveValue('Ana Borrador exacto ñ')
  await expect(dialog.locator('#editar-telefonoCelular')).toHaveValue('0991234567')
  await expect(page).toHaveURL(/\/clientes-busqueda\/42$/)
  await switchLanguage(page, 'es')
  await expect(dialog.locator('#editar-nombres')).toHaveValue('Ana Borrador exacto ñ')
  await dialog.getByRole('button', { name: 'Guardar cambios', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('Activo')
  await switchLanguage(page, 'en')
  await expect(dialog.getByRole('alert')).toContainText('Activo')
  await expect(dialog.locator('#editar-telefonoCelular')).toHaveValue('0991234567')
  await page.screenshot({ path: testInfo.outputPath('cliente-edicion-english.png'), fullPage: true })
  await dialog.getByRole('button', { name: 'Save changes', exact: true }).click()
  await expect(dialog.getByText('Details saved.', { exact: true })).toBeVisible()
  await expect(dialog.locator('#editar-nombres')).toHaveValue('Ana Borrador exacto ñ')
  await switchLanguage(page, 'es')
  await expect(dialog.getByText('Datos guardados.', { exact: true })).toBeVisible()
  expect(api.writes).toEqual([{ path: '/api/v1/clientes/42', body: { telefonoCelular: '0991234567' } }, { path: '/api/v1/clientes/42', body: { telefonoCelular: '0991234567' } }])
  expect(api.blocked).toEqual([]); expect(api.documents).toHaveLength(1)
})

test('ficha jurídica conserva razón social y datos propios con formulario abierto', async ({ page }) => {
  const api = await clientes(page, 'juridico')
  await page.goto('/clientes-busqueda/43')
  await page.getByRole('button', { name: 'Editar datos de identidad', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.locator('#editar-nombreComercial')).toHaveValue('Activo')
  await dialog.locator('#editar-razonSocial').fill('Razón social borrador ñ')
  await dialog.locator('#editar-nombreComercial').fill('Comercial borrador ñ')
  await dialog.locator('#editar-grupo-actividad').selectOption('Sector QA')
  await dialog.locator('#editar-actividad').selectOption('1')
  await switchLanguage(page, 'en')
  await expect(dialog.locator('#editar-razonSocial')).toHaveValue('Razón social borrador ñ')
  await expect(dialog.locator('#editar-nombreComercial')).toHaveValue('Comercial borrador ñ')
  await expect(dialog.locator('#editar-actividad option:checked')).toHaveText('Actividad personalizada ñ')
  await switchLanguage(page, 'es')
  await expect(dialog.locator('#editar-grupo-actividad')).toHaveValue('Sector QA')
  await expect(dialog.locator('#editar-actividad')).toHaveValue('1')
  await expect(dialog.locator('#editar-razonSocial')).toHaveValue('Razón social borrador ñ')
  expect(api.writes).toEqual([]); expect(api.blocked).toEqual([]); expect(api.documents).toHaveLength(1)
})

test('cajero conserva ficha reducida, máscaras y estado desconocido literal', async ({ page }) => {
  const api = await clientes(page, 'cajero')
  await page.goto('/clientes-busqueda/42')
  const main = page.getByRole('main')
  await expect(main.getByRole('heading', { name: 'Ana QA Prueba', exact: true })).toBeVisible()
  await switchLanguage(page, 'en')
  await expect(main.getByText('******4065', { exact: true })).toBeVisible()
  await expect(main.getByText('Guardar', { exact: true })).toBeVisible()
  await expect(main.getByRole('button', { name: /Edit identity|Edit client/ })).toHaveCount(0)
  await expect(main.getByRole('tab', { name: /Risk|Riesgo/ })).toHaveCount(0)
  await main.getByRole('link', { name: 'Back to search', exact: true }).click()
  await main.locator('#clientes-nombre').fill('Ana')
  await expect(main.getByRole('cell', { name: 'Guardar', exact: true })).toBeVisible()
  await switchLanguage(page, 'es')
  await expect(main.getByRole('cell', { name: 'Guardar', exact: true })).toBeVisible()
  await expect(main.getByRole('button', { name: /Editar datos/ })).toHaveCount(0)
  expect(api.writes).toEqual([]); expect(api.blocked).toEqual([]); expect(api.documents).toHaveLength(1)
})

test('fallo de consulta conserva referencia y cliente al traducir recuperación', async ({ page }) => {
  const api = await clientes(page, 'error')
  await page.goto('/clientes-busqueda/42')
  const main = page.getByRole('main')
  await expect(main.getByRole('button', { name: 'Reintentar', exact: true })).toBeVisible()
  await switchLanguage(page, 'en')
  await expect(main.getByRole('button', { name: 'Retry', exact: true })).toBeVisible()
  await expect(page).toHaveURL(/\/clientes-busqueda\/42$/)
  await switchLanguage(page, 'es')
  await expect(main.getByRole('button', { name: 'Reintentar', exact: true })).toBeVisible()
  expect(api.writes).toEqual([]); expect(api.blocked).toEqual([]); expect(api.documents).toHaveLength(1)
})

test('une dos fichas: compara, explica lo que lo impide, cambia cuál queda y pasa a aprobación', async ({ page }, info) => {
  await clientes(page)
  const nada = { cuentas: 0, tarjetas: 0, creditos: 0, solicitudes: 0, garantias: 0, documentos: 1, relaciones: 0, autorizaciones: 0 }
  const fichas = {
    42: { idCliente: 42, tipoCliente: 'Natural', nombre: 'Ana QA Prueba', tipoDocumento: 'CED', documento: '******4065', estado: 'Activo', idAgenciaRegistro: '001', fechaRegistro: '2026-11-06T10:00:00Z', cantidades: { ...nada, cuentas: 2 } },
    55: { idCliente: 55, tipoCliente: 'Natural', nombre: 'Anna QA Prueba', tipoDocumento: 'PAS', documento: '****567', estado: 'Inactivo', idAgenciaRegistro: null, fechaRegistro: '2026-12-01T10:00:00Z', cantidades: nada },
  }
  const solicitudes: unknown[] = []
  await page.route('**/api/v1/clientes/busqueda', route => route.fulfill({ json: { page: 1, pageSize: 50, total: 2, items: [
    { idCliente: 42, identificacion: '******4065', tipoCliente: 'Natural', nombres: 'Ana QA', apellidos: 'Prueba', estado: 'Activo' },
    { idCliente: 55, identificacion: '****567', tipoCliente: 'Natural', nombres: 'Anna QA', apellidos: 'Prueba', estado: 'Inactivo' },
  ] } }))
  await page.route(/\/clientes\/(42|55)\/fusion\/(42|55)$/, route => {
    const [repetida, principal] = new URL(route.request().url()).pathname.match(/\d+/g)!.slice(1).map(Number) as (42 | 55)[]
    return route.fulfill({ json: {
      repetida: fichas[repetida], principal: fichas[principal], estadoResultante: fichas[principal].estado, reevaluarRiesgo: true,
      impedimentos: principal === 55 ? [{ codigo: 'PRINCIPAL_MENOS_ACTIVA', mensaje: 'Elija como principal la ficha que está activa.' }] : [],
    } })
  })
  await page.route('**/api/v1/clientes/55/fusion', route => {
    solicitudes.push(route.request().postDataJSON())
    return route.fulfill({ status: 202, json: { idSolicitud: 91, estado: 'Pendiente', requiereAprobacion: true } })
  })
  await page.goto('/clientes-busqueda/42')
  await page.getByRole('button', { name: 'Unir con otra ficha' }).click()
  const dialogo = page.getByRole('dialog')
  await dialogo.getByLabel('¿Con qué ficha se une?').fill('prueba')
  const elegir = dialogo.getByLabel('Ficha encontrada')
  // La ficha abierta no se ofrece para unirla consigo misma
  await expect(elegir.getByRole('option')).toHaveText([/Anna QA Prueba/])
  await elegir.selectOption('55')
  await expect(dialogo.getByText('La ficha #55 se cierra y todo lo suyo pasa a la #42. No se puede deshacer.')).toBeVisible()
  const enviar = dialogo.getByRole('button', { name: 'Enviar a aprobación' })
  await expect(enviar).toBeDisabled()
  await page.screenshot({ path: info.outputPath('union-lista.png') })
  await dialogo.getByRole('radio', { name: /Anna QA Prueba/ }).check()
  await expect(dialogo.getByText('Elige que quede la ficha que está activa.')).toBeVisible()
  await expect(dialogo.getByLabel('Motivo')).toHaveCount(0)
  await page.screenshot({ path: info.outputPath('union-impedida.png') })
  await dialogo.getByRole('radio', { name: /Ana QA Prueba/ }).check()
  await dialogo.getByLabel('Motivo').fill('PRUEBA misma persona')
  await enviar.click()
  await expect(dialogo).toHaveCount(0)
  await expect(page.getByText('Solicitud #91 pendiente de aprobación. El cambio aún no se aplica.')).toBeVisible()
  expect(solicitudes).toEqual([{ idClientePrincipal: 42, motivo: 'PRUEBA misma persona' }])
})

import { expect, test, type Page } from '@playwright/test'
import { switchLanguage } from './helpers/idioma-simulado'

test.use({ locale: 'es-EC' })
const clave = 'VIGENCIA_QA'
const descripcion = 'Descripción personalizada ñ'
const agencias = [
  { idAgencia: '001', codigo: 'MATRIZ-QA', nombre: 'Matriz QA', tipoAgencia: 'Matriz', provincia: 'Pichincha', ciudad: 'Quito', estado: 'A', principal: true },
  { idAgencia: '002', codigo: 'SUC-QA', nombre: 'Sucursal QA', tipoAgencia: 'Sucursal', provincia: 'Pichincha', ciudad: 'Quito', estado: 'A', principal: false },
]
async function parametros(page: Page, auditoria = false) {
  await page.addInitScript(() => localStorage.setItem('enquocoop-language', 'es'))
  const queries: URL[] = [], writes: { method: string; path: string; body?: unknown; search: string }[] = [], blocked: string[] = [], documents: string[] = []
  let cancelled = false
  page.on('request', req => { if (req.isNavigationRequest() && req.resourceType() === 'document' && req.frame() === page.mainFrame()) documents.push(req.url()) })
  await page.route('**/*', route => {
    const req = route.request()
    if (new URL(req.url()).origin === 'http://127.0.0.1:5176' && ['GET', 'HEAD'].includes(req.method())) return route.continue()
    blocked.push(req.method() + ' ' + req.url()); return route.abort()
  })
  await page.route('**/api/v1/**', async route => {
    const req = route.request(), url = new URL(req.url()), path = url.pathname
    if (path === '/api/v1/auth/refresh' && req.method() === 'POST') return route.fulfill({ status: 204 })
    if (path === '/api/v1/auth/me') return route.fulfill({ json: { idUsuario: 'qa-parametros', nombre: 'Personal QA', email: 'qa@example.invalid', roles: [auditoria ? 'AUDITOR' : 'ADMIN'], permisos: [], idOrganizacion: null, idAgencia: '001' } })
    if (path === '/api/v1/auth/agencias') return route.fulfill({ json: { idAgencia: '001', idAgenciaPrincipal: '001', agenciasAsignadas: agencias, agenciasPermitidas: agencias, requiereSeleccionAgencia: false, alcanceGlobal: true, agenciaEsMatriz: true } })
    if (path === '/api/v1/organizacion/agencias') return route.fulfill({ json: agencias.map(a => ({ ...a, idCiudad: 17, telefono: null, direccion: null, fechaCreacion: '2026-12-15' })) })
    if (req.method() === 'POST' && path === `/api/v1/parametros/${clave}/valores`) {
      const body = req.postDataJSON(); writes.push({ method: 'POST', path, body, search: url.search })
      return body.idAgencia === '001'
        ? route.fulfill({ status: 202, json: { idSolicitud: 42, estado: 'Pendiente', requiereAprobacion: true } })
        : route.fulfill({ status: 201, json: { idParametroValor: 9, estado: 'Registrado' } })
    }
    if (req.method() === 'DELETE' && path === `/api/v1/parametros/${clave}/valores/3`) { writes.push({ method: 'DELETE', path, search: url.search }); cancelled = true; return route.fulfill({ status: 204 }) }
    if (req.method() !== 'GET') { blocked.push(req.method() + ' ' + path); return route.fulfill({ status: 405, json: { code: 'ESCRITURA_BLOQUEADA' } }) }
    const base = auditoria ? '/api/v1/seguridad/historial-parametros' : '/api/v1/parametros'
    if (path === base || path === `${base}/${clave}`) {
      queries.push(url)
      const idAgencia = url.searchParams.get('idAgencia') || null
      const valor = { idParametroValor: 1, idAgencia, valor: idAgencia ? '14' : '6', vigenciaDesde: '2026-01-01', vigenciaHasta: null, estado: 'A', creadoPor: null, responsable: 'Responsable ficticio ñ', fechaCreacion: '2026-12-01T10:00:00-05:00' }
      const futuro = { ...valor, idParametroValor: 3, idAgencia: '002', valor: '18', vigenciaDesde: '2099-01-01' }
      const item = { clave, modulo: 'Modulo QA ñ', descripcion, tipoDato: 'Entero', unidad: 'meses personalizados', minimo: '0', maximo: '20', puedeEditar: true, valoresPermitidos: null, esSensible: false, admiteAgencia: true, estado: 'A', valorActual: valor, proximoValor: cancelled ? null : futuro, valoresProgramados: cancelled ? [] : [futuro], historial: [valor], agenciaConsultada: idAgencia, fechaConsulta: '2026-12-15' }
      return route.fulfill({ json: path === base ? { items: [item], total: 25, page: Number(url.searchParams.get('page') || 1), pageSize: 20, modulos: ['Modulo QA ñ'] } : item })
    }
    return route.fulfill({ status: 404, json: { code: 'RUTA_AJENA_AL_ESCENARIO' } })
  })
  return { queries, writes, blocked, documents }
}

test('listado conserva agencia, búsqueda, módulo, estado y página; detalle conserva alcance', async ({ page }) => {
  const api = await parametros(page)
  await page.goto('/parametros?idAgencia=002')
  const main = page.getByRole('main')
  await main.getByLabel('Buscar parámetro', { exact: false }).fill('QA')
  await main.getByRole('combobox', { name: /^Módulo/ }).selectOption('Modulo QA ñ')
  await main.getByRole('combobox', { name: /^Estado/ }).selectOption('A')
  await expect.poll(() => api.queries.filter(u => u.pathname === '/api/v1/parametros').at(-1)?.searchParams.get('buscar')).toBe('QA')
  await main.getByRole('button', { name: 'Siguiente', exact: true }).click()
  await expect.poll(() => api.queries.filter(u => u.pathname === '/api/v1/parametros').at(-1)?.searchParams.get('page')).toBe('2')
  await switchLanguage(page, 'en')
  await expect(main.getByRole('heading', { name: 'Parameters', exact: true })).toBeVisible()
  await expect(main.getByRole('combobox', { name: /^Query scope/ })).toHaveValue('002')
  await expect(main.getByRole('textbox', { name: 'Search parameter' })).toHaveValue('QA')
  await expect(main.getByRole('combobox', { name: /^Status/ })).toHaveValue('A')
  await expect(main.getByRole('combobox', { name: /^Module/ })).toHaveValue('Modulo QA ñ')
  await expect(main.getByRole('cell', { name: descripcion, exact: false })).toBeVisible()
  await expect(main.getByRole('button', { name: 'Next', exact: true })).toBeDisabled()
  await switchLanguage(page, 'es')
  await expect(main.getByRole('combobox', { name: /^Alcance de consulta/ })).toHaveValue('002')
  await main.getByRole('link', { name: 'Ver detalle', exact: true }).click()
  await expect(page).toHaveURL(/idAgencia=002$/)
  await expect(main.getByRole('heading', { name: descripcion, exact: true })).toBeVisible()
  await main.getByRole('link', { name: 'Volver a parámetros', exact: true }).click()
  await main.getByRole('combobox', { name: /^Alcance de consulta/ }).selectOption('')
  await main.getByRole('link', { name: 'Ver detalle', exact: true }).click()
  await expect(page).toHaveURL(/idAgencia=$/)
  await main.getByRole('link', { name: 'Volver a parámetros', exact: true }).click()
  await expect(main.getByRole('combobox', { name: /^Alcance de consulta/ })).toHaveValue('')
  expect(api.writes).toEqual([]); expect(api.blocked).toEqual([]); expect(api.documents).toHaveLength(1)
})

test('programación conserva borrador, fecha, validación y agencias con diálogo abierto', async ({ page }, testInfo) => {
  const api = await parametros(page)
  await page.goto(`/parametros/${clave}?idAgencia=002`)
  const main = page.getByRole('main')
  await main.getByRole('button', { name: 'Programar valor', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.locator('input[name="valor"]').fill('malo')
  await dialog.locator('input[name="vigenciaDesde"]').fill('2099-01-01')
  await dialog.getByRole('radio', { name: /^Varias agencias/ }).check()
  await dialog.getByRole('checkbox').first().check()
  await dialog.getByRole('button', { name: 'Guardar valor', exact: true }).click()
  const errorEs = 'Ingresa un número válido para el tipo; hasta cuatro decimales.'
  await expect(dialog.getByRole('alert')).toHaveText(errorEs)
  await switchLanguage(page, 'en')
  await expect(dialog.getByRole('heading', { name: 'Schedule value', exact: true })).toBeVisible()
  await expect(dialog.locator('input[name="valor"]')).toHaveValue('malo')
  await expect(dialog.locator('input[name="vigenciaDesde"]')).toHaveValue('2099-01-01')
  await expect(dialog.getByRole('alert')).toHaveText('Enter a valid number for the type; up to four decimal places.')
  await expect(dialog.getByRole('radio', { name: /^Multiple branches/ })).toBeChecked()
  for (const checkbox of await dialog.getByRole('checkbox').all()) await expect(checkbox).toBeChecked()
  await switchLanguage(page, 'es')
  await expect(dialog.locator('input[name="valor"]')).toHaveValue('malo')
  await expect(dialog.getByRole('alert')).toHaveText(errorEs)
  await dialog.locator('input[name="valor"]').fill('12')
  await switchLanguage(page, 'en')
  await page.screenshot({ path: testInfo.outputPath('programacion-english.png'), fullPage: true })
  await dialog.getByRole('button', { name: 'Save value', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await expect(main.locator('a[href="/aprobaciones/42"]').first()).toBeVisible()
  expect(api.writes.map(w => w.body)).toEqual([{ valor: '12', vigenciaDesde: '2099-01-01', idAgencia: '002' }, { valor: '12', vigenciaDesde: '2099-01-01', idAgencia: '001' }])
  await switchLanguage(page, 'es')
  await expect(page).toHaveURL(/idAgencia=002$/)
  expect(api.blocked).toEqual([]); expect(api.documents).toHaveLength(1)
})

test('cancelación abierta cambia idioma conservando valor y aviso posterior', async ({ page }) => {
  const api = await parametros(page)
  await page.goto(`/parametros/${clave}?idAgencia=002`)
  const main = page.getByRole('main')
  await main.getByRole('button', { name: 'Cancelar programación', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('18')
  await switchLanguage(page, 'en')
  await expect(dialog.getByRole('heading')).toContainText('Cancel future value')
  await expect(dialog).toContainText('18')
  await switchLanguage(page, 'es')
  await dialog.getByRole('button', { name: 'Confirmar cancelación', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await expect(main.getByText('Programación cancelada. Se conserva la continuidad del valor anterior.', { exact: true })).toBeVisible()
  await switchLanguage(page, 'en')
  await expect(main.getByText('Scheduled change cancelled. The previous value remains in effect.', { exact: true })).toBeVisible()
  expect(api.writes).toEqual([{ method: 'DELETE', path: `/api/v1/parametros/${clave}/valores/3`, search: '?idAgencia=002' }])
  expect(api.blocked).toEqual([]); expect(api.documents).toHaveLength(1)
})

test('historial auditoría comparte idioma y conserva alcance sin acciones de escritura', async ({ page }) => {
  const api = await parametros(page, true)
  await page.goto('/organizacion/historial-parametros?idAgencia=002')
  const main = page.getByRole('main')
  await switchLanguage(page, 'en')
  await expect(main.getByRole('combobox', { name: /^Query scope/ })).toHaveValue('002')
  await main.getByRole('link', { name: 'View details', exact: true }).click()
  await expect(page).toHaveURL(/historial-parametros\/VIGENCIA_QA\?idAgencia=002$/)
  await expect(main.getByRole('heading', { name: descripcion, exact: true })).toBeVisible()
  await expect(main.getByRole('button', { name: /Schedule value|Cancel/ })).toHaveCount(0)
  await switchLanguage(page, 'es')
  await expect(main.getByRole('button', { name: /Programar valor|Cancelar/ })).toHaveCount(0)
  expect(api.writes).toEqual([]); expect(api.blocked).toEqual([]); expect(api.documents).toHaveLength(1)
})

test('Políticas de acceso · conserva el valor vigente y envía una propuesta global', async ({ page }, info) => {
  await parametros(page)
  const envios: unknown[] = []
  await page.route('**/api/v1/usuarios/acceso/politica', route => route.fulfill({ json: {
    intentos: 5, minutosBloqueo: 30, diasSinUso: 90, minutosInactividad: 15,
  } }))
  await page.route(url => url.pathname.startsWith('/api/v1/parametros/SEG_INTENTOS_MAX'), route => {
    if (route.request().method() === 'POST') {
      envios.push(route.request().postDataJSON())
      return route.fulfill({ status: 202, json: { idSolicitud: 98, estado: 'Pendiente', requiereAprobacion: true } })
    }
    return route.fulfill({ json: {
      clave: 'SEG_INTENTOS_MAX', modulo: 'Seguridad', descripcion: 'Intentos', tipoDato: 'Entero',
      unidad: null, minimo: '1', maximo: '6', puedeEditar: true, valoresPermitidos: null, esSensible: true,
      admiteAgencia: false, estado: 'A', valorActual: null, proximoValor: null, valoresProgramados: [],
      historial: [], agenciaConsultada: null, fechaConsulta: '2026-12-29',
    } })
  })
  await page.goto('/parametros')
  await page.getByRole('button', { name: 'Políticas de acceso' }).click()
  const valor = page.getByRole('spinbutton', { name: 'Nuevo valor' })
  await expect(valor).toHaveValue('5')
  const enviar = page.getByRole('button', { name: 'Solicitar aprobación' })
  await valor.fill('7')
  await expect(enviar).toBeDisabled()
  await valor.fill('6')
  await page.getByLabel('Vigencia desde', { exact: true }).fill('2099-01-01')
  if (process.env.REVISION_ACCESO) {
    await page.setViewportSize({ width: 1366, height: 920 })
    await page.screenshot({ path: info.outputPath('politica.png') })
    await page.setViewportSize({ width: 390, height: 844 })
    await page.getByRole('button', { name: 'Contraer menú' }).click()
    await page.evaluate(() => {
      document.documentElement.classList.add('dark')
      document.documentElement.style.colorScheme = 'dark'
    })
    await page.setViewportSize({ width: 390, height: 1550 })
    await page.screenshot({ path: info.outputPath('politica-movil.png'), fullPage: true })
  }
  await enviar.click()
  await expect(page.getByRole('link', { name: 'Ver solicitud' })).toHaveAttribute('href', '/aprobaciones/98')
  await expect(page.getByRole('button', { name: /Intentos fallidos/ })).toContainText('5')
  expect(envios).toEqual([{ valor: '6', vigenciaDesde: '2099-01-01' }])
  await switchLanguage(page, 'en')
  await expect(page.getByRole('heading', { name: 'Current policy' })).toBeVisible()
})

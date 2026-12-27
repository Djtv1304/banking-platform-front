import { expect, test, type Page } from '@playwright/test'
import { switchLanguage } from './helpers/idioma-simulado'

const agencia = { idAgencia: '001', codigo: 'Matriz QA', nombre: 'Matriz QA', estado: 'A', principal: true }
const otra = { idAgencia: '002', codigo: 'Norte QA', nombre: 'Norte QA', estado: 'A', principal: false }
const caja = { idCajaFisica: 18, idAgencia: '001', codigoCaja: 'VENT-QA', estado: true, limiteEfectivoCaja: 8000, montoMinimoApertura: 5000 }
const jornada = { idJornadaCaja: 55, idUsuario: 4, idCajaFisica: 18, idAgencia: '001', estado: 'ABIERTA', fechaHoraApertura: '2026-12-14T08:30:00-05:00', fechaHoraCierre: null, dineroInicial: 0 }
const denominacion = { idDenominacion: 1, tipoPieza: 'Billete', valor: 100, descripcion: 'Billete propio' }
const boveda = { idBoveda: 4, codigoBoveda: 'BOV-QA', tipoBoveda: 'Principal', idAgencia: '001', estado: 'A', denominaciones: [{ idDenominacion: 1, cantidadActual: 100 }] }
const detalle = 'Texto propio de la cooperativa ñ'
const campo = (nombre: string, etiqueta: string, editable = true) => ({ nombre, etiqueta, tipo: 'texto', editable, nulo: false })
const catalogo = { clave: 'tipos-movimiento-caja', nombre: 'Tipos de movimiento de caja', descripcion: 'Motivos de ingreso y egreso de efectivo. La naturaleza no se edita.', permiteCrear: true, permiteEliminar: true, ambito: 'general', campos: [campo('codigo', 'Código', false), campo('descripcion', 'Descripción'), campo('naturaleza', 'Naturaleza', false)], camposAlta: [] }

async function preparar(page: Page, roles = ['ADMIN', 'SUPERVISOR']) {
  const escrituras: string[] = []
  const jornadasConsultadas: Array<string | null> = []
  const fixtures: Record<string, unknown> = {
    '/auth/me': { idUsuario: 'supervision-qa', nombre: 'Supervisión QA', email: 'qa@example.invalid', roles, permisos: ['prd-consultar', 'prd-editar'], idOrganizacion: null, idAgencia: '001' },
    '/auth/agencias': { idAgencia: '001', idAgenciaPrincipal: '001', agenciaEsMatriz: true, agenciasAsignadas: [agencia, otra], agenciasPermitidas: [agencia, otra], requiereSeleccionAgencia: false, alcanceGlobal: roles.includes('ADMIN'), accesoTodasAgencias: roles.includes('ADMIN') },
    '/catalogos/agencias': [agencia, otra],
    '/catalogos/denominaciones': [denominacion],
    '/catalogos/administracion': [catalogo],
    '/catalogos/administracion/tipos-movimiento-caja': [{ id: '1', estado: 'A', codigo: 'PERSONAL-QA', descripcion: detalle, naturaleza: 'I' }],
    '/caja/cajas-fisicas': [caja],
    '/caja/jornadas': { items: [jornada], total: 1, page: 1, pageSize: 20 },
    '/caja/jornadas/55/solicitudes-dotacion': [{ idSolicitud: 31, idJornada: 55, idBoveda: 4, autorizadoPor: 9, fechaSolicitud: '2026-12-14T08:40:00-05:00', tipoDotacion: 'INICIAL', desglose: [{ idDenominacion: 1, cantidad: 50 }], monto: 5000, observacion: detalle, estado: 'PENDIENTE', asignadaAMi: true }],
    '/caja/jornadas/55/solicitudes-devolucion': [],
    '/caja/jornadas/55/cuadre': { idCuadreCaja: 55, idJornadaCaja: 55, saldoInicial: 5000, saldoEsperado: 5000, saldoFinalFisico: 4995, diferenciaDinero: -5, estadoCuadre: 'FALTANTE', idAutorizadoPor: null, observaciones: detalle },
    '/caja/agencias/001/fin-de-dia': { idAgencia: '001', fecha: '2026-12-09', idFechaContable: 340, diaCerrado: false, listo: false, puntos: [{ codigo: 'QA', nombre: detalle, estado: 'FALLIDO', cantidad: 1, detalle, pendientes: [{ tipo: 'JORNADA', id: 55 }] }] },
    '/boveda/bovedas': [boveda],
    '/aprobaciones/accesos': { puedeVer: false, puedeSolicitar: false, pendientesParaMi: 0, diasResaltar: 5 },
    '/aprobaciones/notificaciones': { items: [], total: 0 },
    '/institucion': { nombre: 'Cooperativa QA', sitioWeb: null, logoUrl: null, origen: 'ENTORNO' },
  }
  await page.addInitScript(() => { if (!localStorage.getItem('enquocoop-language')) localStorage.setItem('enquocoop-language', 'es') })
  await page.route('**/*', async route => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.origin !== 'http://127.0.0.1:5176') return route.abort('blockedbyclient')
    if (!url.pathname.startsWith('/api/')) return route.continue()
    const recurso = url.pathname.replace(/^\/api\/v1/, '')
    if (request.method() === 'POST' && recurso === '/auth/refresh') return route.fulfill({ status: 204 })
    if (request.method() !== 'GET') {
      escrituras.push(request.method() + ' ' + recurso)
      return route.fulfill({ status: 405, json: { code: 'ESCRITURA_PROHIBIDA_EN_PRUEBA' } })
    }
    if (recurso === '/caja/jornadas') jornadasConsultadas.push(url.searchParams.get('idAgencia'))
    if (Object.hasOwn(fixtures, recurso)) return route.fulfill({ json: fixtures[recurso] })
    return route.fulfill({ status: 404, json: { code: 'RUTA_AJENA_AL_ESCENARIO' } })
  })
  return { escrituras, jornadasConsultadas }
}

test('Tipos de movimiento, cajas físicas y detalle conservan datos y borradores al alternar idioma', async ({ page }) => {
  test.setTimeout(90_000)
  const { escrituras } = await preparar(page)
  await page.goto('/caja/tipos-movimiento')
  const main = page.getByRole('main')
  await expect(main.getByRole('heading', { name: 'Tipos de movimiento de caja' })).toBeVisible()
  await expect(main.getByText(detalle)).toBeVisible()
  const original = await page.evaluateHandle(() => document)
  await switchLanguage(page, 'en')
  await expect(main.getByRole('heading', { name: 'Cash movement types', level: 1 })).toBeVisible()
  await expect(main.getByText('Inflow', { exact: true })).toBeVisible()
  await expect(main.getByText(detalle)).toBeVisible()
  await switchLanguage(page, 'es')
  expect(await page.evaluate(doc => doc === document, original)).toBe(true)

  await page.goto('/caja/cajas-fisicas')
  await expect(main.getByRole('heading', { name: 'Cajas físicas' })).toBeVisible()
  await main.locator('#caja-codigo').fill('VENT')
  await main.locator('#caja-filtro-agencia').selectOption('001')
  await switchLanguage(page, 'en')
  await expect(main.getByRole('heading', { name: 'Cash drawers' })).toBeVisible()
  await expect(main.locator('#caja-codigo')).toHaveValue('VENT')
  await expect(main.locator('#caja-filtro-agencia')).toHaveValue('001')
  await switchLanguage(page, 'es')
  await main.getByRole('link', { name: 'Ver detalle' }).click()
  await expect(main.getByRole('heading', { name: 'Caja VENT-QA' })).toBeVisible()
  await main.getByRole('button', { name: 'Solicitar cambio de límite' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.locator('#nuevo-limite').fill('20')
  await dialog.getByRole('button', { name: 'Enviar a aprobación' }).click()
  await expect(dialog.getByText('El límite debe cubrir la dotación mínima de apertura.')).toBeVisible()
  const borrador = await dialog.locator('#nuevo-limite').inputValue()
  await switchLanguage(page, 'en')
  await expect(dialog.getByRole('heading', { name: 'Request limit change' })).toBeVisible()
  await expect(dialog.getByText('The limit must cover the minimum opening cash allocation.')).toBeVisible()
  await expect(dialog.locator('#nuevo-limite')).toHaveValue(borrador)
  await switchLanguage(page, 'es')
  await expect(dialog.locator('#nuevo-limite')).toHaveValue(borrador)
  await dialog.getByRole('button', { name: 'Volver' }).click()
  expect(escrituras).toEqual([])
})

test('Jornadas y fin de día mantienen el filtro, los enlaces y contenido de servicio, sin escrituras', async ({ page }) => {
  const { escrituras } = await preparar(page)
  await page.goto('/caja/jornadas')
  const main = page.getByRole('main')
  await expect(main.getByRole('heading', { name: 'Jornadas de caja' })).toBeVisible()
  await main.locator('#jornada-estado').selectOption('ABIERTA')
  await main.locator('#jornada-desde').fill('2026-12-14')
  await switchLanguage(page, 'en')
  await expect(main.getByRole('heading', { name: 'Cash sessions' })).toBeVisible()
  await expect(main.locator('#jornada-estado')).toHaveValue('ABIERTA')
  await expect(main.locator('#jornada-desde')).toHaveValue('2026-12-14')
  await switchLanguage(page, 'es')
  await page.goto('/caja/fin-de-dia')
  await expect(main.getByRole('heading', { name: 'Fin de día' })).toBeVisible()
  await expect(main.getByRole('heading', { name: detalle })).toBeVisible()
  await switchLanguage(page, 'en')
  await expect(main.getByRole('heading', { name: 'End of day' })).toBeVisible()
  await expect(main.getByRole('heading', { name: detalle })).toBeVisible()
  await expect(main.getByRole('link', { name: 'Shift 55' })).toHaveAttribute('href', '/caja/cierres')
  await switchLanguage(page, 'es')
  expect(escrituras).toEqual([])
})

test('Supervisor: dotación y cierre, filtro de agencia y borrador de rechazo ES/EN/ES', async ({ page }) => {
  const { escrituras, jornadasConsultadas } = await preparar(page, ['SUPERVISOR'])
  await page.goto('/caja/dotaciones')
  const main = page.getByRole('main')
  await expect(main.getByRole('heading', { name: 'Dotaciones y devoluciones por confirmar' })).toBeVisible()
  await expect(main.getByText(detalle, { exact: false })).toBeVisible()
  await switchLanguage(page, 'en')
  await expect(main.getByRole('heading', { name: 'Cash allocations and returns awaiting confirmation' })).toBeVisible()
  await main.getByRole('button', { name: 'Reject', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('heading', { name: 'Reject cash allocation' })).toBeVisible()
  const borrador = dialog.locator('textarea')
  await borrador.fill('Motivo propio ñ')
  await switchLanguage(page, 'es')
  await expect(dialog.getByRole('heading', { name: 'Rechazar dotación' })).toBeVisible()
  await expect(borrador).toHaveValue('Motivo propio ñ')
  await dialog.getByRole('button', { name: 'Cancelar', exact: true }).click()
  await page.goto('/caja/cierres')
  await expect(main.getByRole('heading', { name: 'Cierres por confirmar' })).toBeVisible()
  await switchLanguage(page, 'en')
  await expect(main.getByRole('heading', { name: 'Closures awaiting confirmation' })).toBeVisible()
  await main.getByRole('button', { name: 'Authorize discrepancy' }).click()
  await expect(dialog.getByRole('heading', { name: 'Authorize discrepancy' })).toBeVisible()
  await switchLanguage(page, 'es')
  await expect(dialog.getByRole('heading', { name: 'Autorizar diferencia' })).toBeVisible()
  await dialog.getByRole('button', { name: 'Cancelar', exact: true }).click()
  expect(jornadasConsultadas).not.toHaveLength(0)
  expect(jornadasConsultadas.every(id => id === '001')).toBe(true)
  expect(escrituras).toEqual([])
})

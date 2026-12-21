import { expect, test, type Page } from '@playwright/test'
import { switchLanguage } from './helpers/idioma-simulado'
import { autorizadosQa, comprobante, cuentaQa, respuestaVentanilla } from './ventanilla-simulada'

const nombre = 'Titular propio ñ'
const cuenta = { ...cuentaQa, nombreTitular: nombre, estado: 'ACTIVA' }
const certificado = { ...cuenta, numeroCuenta: '1000000502', idCuenta: 502, tipoCuenta: 'CERTIFICADO_APORTACION', codigoTipoProducto: 'CERTIFICADO_APORTACION', estado: 'PendienteDeposito' }
const banco = {
  idJornadaCaja: 55, idUsuario: 4, idCajaFisica: 2, idAgencia: '001', estado: 'ABIERTA',
  fechaHoraApertura: new Date().toISOString(), fechaHoraCierre: null, dineroInicial: 0,
  observacion: 'Nota propia ñ / 123', montoMinimoApertura: 20,
}

async function preparar(page: Page, transferir = true, conComprobante = false) {
  const bloqueadas: string[] = []
  const consultas: string[] = []
  let solicitudesComprobante = 0
  const fixtures: Record<string, unknown> = {
    '/auth/me': { idUsuario: 'cajero_qa', nombre: 'Cajero QA', email: 'cajero@example.invalid', roles: ['CAJERO'], permisos: transferir ? ['caj-transferir'] : [], idOrganizacion: null, idAgencia: '001' },
    '/caja/jornadas/actual': banco,
    '/caja/cajas-fisicas': [{ idCajaFisica: 2, idAgencia: '001', codigoCaja: 'VENT-QA', estado: true, limiteEfectivoCaja: 8000, montoMinimoApertura: 20 }],
    '/caja/jornadas/55/dotaciones': [{ idDotacionCaja: 1, idJornadaCaja: 55, tipoDotacion: 'INICIAL', monto: 20, estado: 'CONFIRMADA' }],
    '/caja/jornadas/55/movimientos': {
      items: conComprobante ? [{ idMovimientoCaja: 1, idTransaccion: comprobante.idTransaccion, codigoTipoMovimiento: 'DEPOSITO', naturaleza: 'I', monto: comprobante.monto, observacion: 'Movimiento propio ñ' }] : [],
      page: 1, pageSize: 10, total: conComprobante ? 1 : 0,
    },
    '/caja/jornadas/55/solicitudes-dotacion': [],
    '/caja/jornadas/55/autorizadores-dotacion': [{ idUsuario: 9, nombreCompleto: 'Supervisora propia ñ' }],
    '/boveda/bovedas': [{ idBoveda: 4, codigoBoveda: 'BOV-QA', tipoBoveda: 'Principal', idAgencia: '001', estado: 'A', denominaciones: [{ idDenominacion: 2, cantidadActual: 200 }] }],
    '/cuentas/501': cuenta,
    '/cuentas/502': certificado,
    '/cuentas/501/autorizados': autorizadosQa,
    '/cuentas/502/autorizados': [],
    '/caja/cuentas/502/certificados': { estado: 'PendienteDeposito', minimoPrimerAporte: 20, montoAdicionalPermitido: 80, redencionPorPagar: null },
    '/catalogos/tipos-movimiento-caja': [],
    '/catalogos/agencias': [],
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
    // Las búsquedas son POST de consulta en el frontend. Se resuelven únicamente en memoria.
    if (request.method() === 'POST' && recurso === '/cuentas/busqueda') {
      consultas.push(recurso)
      const encontrada = request.postDataJSON().numeroCuenta === certificado.numeroCuenta ? certificado : cuenta
      return route.fulfill({ json: { items: [encontrada], total: 1, page: 1, pageSize: 2 } })
    }
    if (request.method() === 'POST' && recurso === '/caja/cuentas-destino/consulta') {
      consultas.push(recurso)
      return route.fulfill({ json: { titularEnmascarado: 'Destino propio ñ' } })
    }
    if (request.method() !== 'GET') {
      bloqueadas.push(request.method() + ' ' + recurso)
      return route.fulfill({ status: 405, json: { code: 'ESCRITURA_PROHIBIDA_EN_PRUEBA' } })
    }
    if (recurso === `/transacciones/${comprobante.idTransaccion}/comprobante`) {
      solicitudesComprobante += 1
      return route.fulfill({ status: 404, json: { code: 'COMPROBANTE_NO_DISPONIBLE' } })
    }
    if (recurso === '/caja/jornadas/55/cuadre') return route.fulfill({ status: 404, json: { code: 'CUADRE_NO_ENCONTRADO' } })
    if (Object.hasOwn(fixtures, recurso)) return route.fulfill({ json: fixtures[recurso] })
    const comun = respuestaVentanilla(recurso)
    if (comun !== undefined) return route.fulfill({ json: comun })
    return route.fulfill({ status: 404, json: { code: 'RUTA_AJENA_AL_ESCENARIO' } })
  })
  return { bloqueadas, consultas, solicitudesComprobante: () => solicitudesComprobante }
}

async function buscar(page: Page, id: string, numero: string) {
  await page.locator(`#${id}-numero-cuenta`).fill(numero)
  await page.getByRole('button', { name: 'Buscar cuenta', exact: true }).click()
  await expect(page.getByText(nombre, { exact: true }).first()).toBeVisible()
}

test('Mi ventanilla: encabezado ES/EN y borrador de dotación con estado simulado', async ({ page }) => {
  test.setTimeout(90_000)
  const { bloqueadas } = await preparar(page)
  await page.goto('/caja')
  const original = await page.evaluateHandle(() => document)
  const main = page.getByRole('main')
  await expect(main.getByRole('heading', { name: 'Mi ventanilla', exact: true })).toBeVisible()
  await expect(main.getByText('Nota propia ñ / 123', { exact: false })).toBeVisible()
  await switchLanguage(page, 'en')
  await expect(main.getByRole('heading', { name: 'My teller station', exact: true })).toBeVisible()
  await expect(main.getByRole('link', { name: 'Record transfer', exact: true })).toBeVisible()
  await main.getByRole('button', { name: 'Request cash allocation', exact: true }).click()
  const modal = page.getByRole('dialog')
  await expect(modal.getByRole('heading', { name: 'Request cash allocation', exact: true })).toBeVisible()
  await modal.locator('#dot-observacion').fill('Borrador propio ñ')
  await modal.getByRole('button', { name: 'Send request' }).click()
  await expect(modal.getByText('Choose the vault that provides the cash.')).toBeVisible()
  await switchLanguage(page, 'es') // El helper identifica explícitamente la simulación de estado en un modal.
  await expect(modal.getByRole('heading', { name: 'Solicitar dotación', exact: true })).toBeVisible()
  await expect(modal.getByText('Elige la bóveda que entrega el efectivo.')).toBeVisible()
  await expect(modal.locator('#dot-observacion')).toHaveValue('Borrador propio ñ')
  await modal.getByRole('button', { name: 'Cancelar', exact: true }).click()
  await expect(modal).not.toBeVisible()
  await expect(main.getByText('Nota propia ñ / 123', { exact: false })).toBeVisible()
  expect(await page.evaluate(d => d === document, original)).toBe(true)
  expect(bloqueadas).toEqual([])
})

test('Depósitos, aportes, retiros, transferencias: búsqueda y borrador en ambos idiomas', async ({ page }) => {
  test.setTimeout(120_000)
  const { bloqueadas, consultas } = await preparar(page)
  await page.goto('/caja/depositos')
  await buscar(page, 'deposito', cuenta.numeroCuenta)
  await page.locator('#deposito-declaracion').fill('Declaración propia ñ / 123')
  await page.getByRole('button', { name: 'Revisar depósito', exact: true }).click()
  await expect(page.getByText('Ingresa un monto mayor que cero.')).toBeVisible()
  const original = await page.evaluateHandle(() => document)
  await switchLanguage(page, 'en')
  await expect(page.getByRole('heading', { name: 'Record deposit', exact: true })).toBeVisible()
  await expect(page.getByText('Enter an amount greater than zero.')).toBeVisible()
  await expect(page.locator('#deposito-declaracion')).toHaveValue('Declaración propia ñ / 123')
  await expect(page.locator('#deposito-numero-cuenta')).toHaveValue(cuenta.numeroCuenta)
  await expect(page.getByText(nombre, { exact: true }).first()).toBeVisible()
  await switchLanguage(page, 'es')
  await expect(page.getByText('Ingresa un monto mayor que cero.')).toBeVisible()
  expect(await page.evaluate(d => d === document, original)).toBe(true)

  await page.goto('/caja/aportes')
  await buscar(page, 'deposito', certificado.numeroCuenta)
  await expect(page.getByLabel('Monto del aporte')).toBeVisible()
  await switchLanguage(page, 'en')
  await expect(page.getByRole('heading', { name: 'Record contribution', exact: true })).toBeVisible()
  await expect(page.getByLabel('Contribution amount')).toBeVisible()
  await expect(page.locator('#deposito-numero-cuenta')).toHaveValue(certificado.numeroCuenta)
  await switchLanguage(page, 'es')

  await page.goto('/caja/retiros')
  await buscar(page, 'retiro', cuenta.numeroCuenta)
  await expect(page.getByLabel('Monto del retiro')).toBeVisible()
  await switchLanguage(page, 'en')
  await expect(page.getByRole('heading', { name: 'Record withdrawal', exact: true })).toBeVisible()
  await expect(page.getByLabel('Withdrawal amount')).toBeVisible()
  await switchLanguage(page, 'es')

  await page.goto('/caja/transferencias')
  await buscar(page, 'transferencia', cuenta.numeroCuenta)
  await page.locator('#transferencia-destino').fill('1000000510')
  await page.getByRole('button', { name: 'Consultar cuenta' }).click()
  await expect(page.getByText('Destino propio ñ')).toBeVisible()
  await switchLanguage(page, 'en')
  await expect(page.getByRole('heading', { name: 'Record transfer', exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Transfer details', exact: true })).toBeVisible()
  await expect(page.locator('#transferencia-destino')).toHaveValue('1000000510')
  await expect(page.getByText('Destino propio ñ')).toBeVisible()
  await switchLanguage(page, 'es')
  expect(consultas.filter(ruta => ruta === '/cuentas/busqueda')).toHaveLength(4)
  expect(consultas).toContain('/caja/cuentas-destino/consulta')
  expect(bloqueadas).toEqual([])
})

test('El idioma no concede el permiso de transferencias', async ({ page }) => {
  const { bloqueadas } = await preparar(page, false)
  await page.goto('/caja')
  await expect(page.getByRole('heading', { name: 'Mi ventanilla', exact: true })).toBeVisible()
  await expect(page.getByRole('main').getByRole('link', { name: 'Registrar transferencia' })).toHaveCount(0)
  await switchLanguage(page, 'en')
  await expect(page.getByRole('main').getByRole('link', { name: 'Record transfer' })).toHaveCount(0)
  await page.goto('/caja/transferencias')
  await expect(page.getByText('Your profile does not allow internal transfers.')).toBeVisible()
  expect(bloqueadas).toEqual([])
})

test('El error de comprobante sigue el idioma sin repetir la solicitud', async ({ page }) => {
  test.setTimeout(90_000)
  const { bloqueadas, solicitudesComprobante } = await preparar(page, true, true)
  await page.goto('/caja')
  const main = page.getByRole('main')
  const original = await page.evaluateHandle(() => document)
  await expect(main.getByText('Movimiento propio ñ')).toBeVisible()
  await main.getByRole('button', { name: /Comprobante de/i }).click()
  await expect(main.getByRole('alert').filter({ hasText: 'Esta operación no tiene comprobante.' })).toBeVisible()
  await switchLanguage(page, 'en')
  await expect(main.getByRole('alert').filter({ hasText: 'This transaction has no receipt.' })).toBeVisible()
  await expect(main.getByText('Movimiento propio ñ')).toBeVisible()
  await switchLanguage(page, 'es')
  await expect(main.getByRole('alert').filter({ hasText: 'Esta operación no tiene comprobante.' })).toBeVisible()
  await expect(main.getByText('Nota propia ñ / 123', { exact: false })).toBeVisible()
  expect(await page.evaluate(d => d === document, original)).toBe(true)
  expect(solicitudesComprobante()).toBe(1)
  expect(bloqueadas).toEqual([])
})
